import { randomInt } from 'node:crypto';
import { all, get, IST } from './db';

// Chain: Admin -> SM -> AM -> Master. CHILD[role] = the role that role manages.
export const CHILD = { ADMIN: 'SM', SM: 'AM', AM: 'MASTER', MASTER: null };
export const PARENT = { SM: null, AM: 'SM', MASTER: 'AM' };
const PREFIX = { SM: 'SM', AM: 'AM', MASTER: 'MS' };

// A login ID nobody uses yet (users, staff logins or the admin): prefix + 5 digits.
export async function newLoginId(role) {
  for (;;) {
    const name = `${PREFIX[role] ?? 'US'}${String(randomInt(0, 100_000)).padStart(5, '0')}`;
    const used = await get(
      `SELECT 1 AS x FROM users WHERE username = ?1 UNION ALL SELECT 1 FROM staff WHERE username = ?1
       UNION ALL SELECT 1 FROM admin WHERE username = ?1 COLLATE NOCASE`, name);
    if (!used) return name;
  }
}

// 8 characters, without look-alike letters (0/O, 1/l/I).
export function newLoginPassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from({ length: 8 }, () => chars[randomInt(0, chars.length)]).join('');
}

// Users with their parent's name and ID counts.
// in_hand: collected and still with them. sold: received, then sent further down.
const USER_COLS = `u.*, datetime(u.created_at, ${IST}) AS at, p.name AS parent_name, p.username AS parent_login,
  (SELECT COUNT(*) FROM game_ids g JOIN id_transfers t ON t.id = g.transfer_id
    WHERE g.owner_id = u.id AND t.status = 'collected') AS in_hand,
  (SELECT COUNT(*) FROM id_transfer_items i JOIN id_transfers t ON t.id = i.transfer_id
    JOIN game_ids g ON g.id = i.game_id WHERE t.to_user = u.id AND t.status = 'collected' AND g.owner_id IS NOT u.id) AS sold,
  (SELECT COUNT(*) FROM users k WHERE k.parent_id = u.id) AS children`;

// role: only this designation. parentId: only users directly under this user.
export const listUsers = ({ role = null, parentId = null } = {}) =>
  all(
    `SELECT ${USER_COLS} FROM users u LEFT JOIN users p ON p.id = u.parent_id
     WHERE (?1 IS NULL OR u.role = ?1) AND (?2 IS NULL OR u.parent_id = ?2)
     ORDER BY u.id DESC`,
    role, parentId
  );

// Active users the given login can send IDs to: the admin can send to any SM, AM or
// Master; an SM only to its AMs, an AM only to its Masters.
export const recipients = (me) =>
  all(
    `SELECT id, name, username, role FROM users
     WHERE active = 1 AND (?1 IS NULL OR (role = ?2 AND parent_id = ?1)) ORDER BY name COLLATE NOCASE`,
    me.userId ?? null, CHILD[me.role]
  );

// IDs the login can send on: the admin's unsent stock, or a user's collected IDs. Blocked IDs stay.
const AVAILABLE = `FROM game_ids g LEFT JOIN id_transfers t ON t.id = g.transfer_id
  WHERE g.active = 1 AND (CASE WHEN ?1 IS NULL THEN g.owner_id IS NULL AND g.customer_id IS NULL
    ELSE g.owner_id = ?1 AND t.status = 'collected' END)`;

export const availableIds = async (userId, limit) =>
  (await all(`SELECT g.id ${AVAILABLE} ORDER BY g.id LIMIT ?2`, userId, limit)).map((r) => r.id);

export const availableCount = async (userId) =>
  (await get(`SELECT COUNT(*) AS n ${AVAILABLE}`, userId)).n;

// Batches sent by (from_user IS userId; null = admin) or to a user.
const BATCH_COLS = `t.*, datetime(t.created_at, ${IST}) AS at, datetime(t.collected_at, ${IST}) AS collected,
  COALESCE(f.name, 'Admin') AS from_name, f.username AS from_login, r.name AS to_name, r.username AS to_login, r.role AS to_role`;
const BATCH_JOIN = 'FROM id_transfers t LEFT JOIN users f ON f.id = t.from_user LEFT JOIN users r ON r.id = t.to_user';

export const sentBatches = (userId) =>
  all(`SELECT ${BATCH_COLS} ${BATCH_JOIN} WHERE t.from_user IS ? ORDER BY t.id DESC LIMIT 500`, userId);

export const receivedBatches = (userId, status = null) =>
  all(`SELECT ${BATCH_COLS} ${BATCH_JOIN} WHERE t.to_user = ?1 AND (?2 IS NULL OR t.status = ?2) ORDER BY t.id DESC LIMIT 500`,
    userId, status);

// Every ID a user has collected. sold = 1 once they sent it further down.
export const myIds = (userId) =>
  all(
    `SELECT g.id, g.username, g.password, g.active, datetime(t.collected_at, ${IST}) AS received,
       COALESCE(f.name, 'Admin') AS from_name, g.owner_id IS NOT ?1 AS sold, o.name AS now_with, o.role AS now_role
     FROM id_transfer_items i JOIN id_transfers t ON t.id = i.transfer_id JOIN game_ids g ON g.id = i.game_id
     LEFT JOIN users f ON f.id = t.from_user LEFT JOIN users o ON o.id = g.owner_id
     WHERE t.to_user = ?1 AND t.status = 'collected' ORDER BY t.id DESC, g.id`,
    userId
  );

/* ---------- Collection: points given to IDs, added up the chain ---------- */
// from / to: India dates 'YYYY-MM-DD' or null. Rejected and cancelled transfers do not count.
const GIVEN_WHERE = `type = 'give' AND status IN ('pending', 'received')
  AND (?2 IS NULL OR date(created_at, ${IST}) >= ?2) AND (?3 IS NULL OR date(created_at, ${IST}) <= ?3)`;

const W_WHERE = `(?2 IS NULL OR date(created_at, ${IST}) >= ?2) AND (?3 IS NULL OR date(created_at, ${IST}) <= ?3)`;

// One row per user directly under parentId (null = the SMs under the admin).
// direct: points the user gave themselves. total: direct + everyone under them.
// w_direct / w_total: the same for withdrawals players sent to that user (or anyone under them).
export const collection = ({ parentId = null, from = null, to = null }) =>
  all(
    `WITH RECURSIVE tree(root, id) AS (
       SELECT id, id FROM users WHERE (?1 IS NULL AND role = 'SM') OR parent_id = ?1
       UNION ALL SELECT t.root, u.id FROM tree t JOIN users u ON u.parent_id = t.id
     ), given AS (
       SELECT by_user, SUM(points) AS p FROM transfers WHERE by_user IS NOT NULL AND ${GIVEN_WHERE} GROUP BY by_user
     ), taken AS (
       SELECT first_user, SUM(points) AS p FROM withdrawals WHERE ${W_WHERE} GROUP BY first_user
     )
     SELECT u.id, u.name, u.username, u.role, u.active,
       COALESCE(SUM(CASE WHEN t.id = t.root THEN g.p END), 0) AS direct, COALESCE(SUM(g.p), 0) AS total,
       COALESCE(SUM(CASE WHEN t.id = t.root THEN w.p END), 0) AS w_direct, COALESCE(SUM(w.p), 0) AS w_total
     FROM tree t JOIN users u ON u.id = t.root
     LEFT JOIN given g ON g.by_user = t.id LEFT JOIN taken w ON w.first_user = t.id
     GROUP BY u.id ORDER BY total DESC, u.name COLLATE NOCASE`,
    parentId, from, to
  );

// Points given by one login itself (userId null = the admin).
export const ownGiven = async ({ userId = null, from = null, to = null }) =>
  (await get(`SELECT COALESCE(SUM(points), 0) AS p FROM transfers WHERE by_user IS ?1 AND ${GIVEN_WHERE}`, userId, from, to)).p;

// A user's own point transfers, newest first.
export const givenList = ({ userId, from = null, to = null }) =>
  all(
    `SELECT t.*, datetime(t.created_at, ${IST}) AS at, g.username FROM transfers t JOIN game_ids g ON g.id = t.game_id
     WHERE t.by_user = ?1 AND (?2 IS NULL OR date(t.created_at, ${IST}) >= ?2) AND (?3 IS NULL OR date(t.created_at, ${IST}) <= ?3)
     ORDER BY t.id DESC LIMIT 1000`,
    userId, from, to
  );

// Withdrawals players sent to this user themselves (not through users under them).
export const ownTaken = async ({ userId, from = null, to = null }) =>
  userId == null ? 0
    : (await get(`SELECT COALESCE(SUM(points), 0) AS p FROM withdrawals WHERE first_user = ?1 AND ${W_WHERE}`, userId, from, to)).p;

/* ---------- Withdrawal page ---------- */
// Withdrawals that reached a level (userId null = the admin). from_id: the game ID for the
// first level, else the login ID of the user below who sent it up. sent: when it went further up.
const HOPS = `FROM withdrawal_hops h JOIN withdrawals w ON w.id = h.withdrawal_id JOIN game_ids g ON g.id = w.game_id
  LEFT JOIN users f ON f.id = h.from_user
  WHERE h.holder IS ?1 AND (?2 IS NULL OR date(h.arrived_at, ${IST}) >= ?2) AND (?3 IS NULL OR date(h.arrived_at, ${IST}) <= ?3)`;

export const heldWithdrawals = ({ userId, from = null, to = null }) =>
  all(
    `SELECT h.id, w.points, g.username AS game, COALESCE(f.username, g.username) AS from_id, f.name AS from_name,
       datetime(h.arrived_at, ${IST}) AS at, datetime(h.sent_at, ${IST}) AS sent
     ${HOPS} ORDER BY h.sent_at IS NOT NULL, h.id DESC LIMIT 1000`,
    userId, from, to
  );

// Totals per sender (game ID, or the user below), largest first.
export const withdrawalsByFrom = ({ userId, from = null, to = null }) =>
  all(
    `SELECT COALESCE(f.username, g.username) AS from_id, f.name AS from_name, COUNT(*) AS n, SUM(w.points) AS points
     ${HOPS} GROUP BY 1 ORDER BY points DESC`,
    userId, from, to
  );
