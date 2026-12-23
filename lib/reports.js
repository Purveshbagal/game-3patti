import { IST, all, get } from './db';

// Report data for one login. me.userId null = the admin (and staff), who sees everything.
// from / to are India dates 'YYYY-MM-DD'; every list is limited to that range.

export const todayIST = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
export const addDays = (day, n) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
// Monday of the week the day is in (weeks run Monday to Sunday).
export const weekStart = (day) => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));

const inRange = (col) => `date(${col}, ${IST}) BETWEEN ?2 AND ?3`;

// The user and every user under them (all users for the admin).
const SUB = `WITH RECURSIVE sub(id) AS (
  SELECT id FROM users WHERE ?1 IS NULL OR id = ?1
  UNION SELECT u.id FROM users u JOIN sub s ON u.parent_id = s.id)`;
// Game IDs that count for this login: held by them or anyone under them (admin: all).
const MY_IDS = `(?1 IS NULL OR g.owner_id IN (SELECT id FROM sub))`;

/* ---------- Point transfers this login gave to IDs ---------- */
// status: 'pending' | 'received' | 'rejected' | 'cancelled'. member: one game ID, or null.
export const givenTransfers = ({ userId, from, to, member = null }) =>
  all(
    `SELECT t.id, g.username AS member, t.points, t.status,
       datetime(t.created_at, ${IST}) AS at, datetime(t.done_at, ${IST}) AS done
     FROM transfers t JOIN game_ids g ON g.id = t.game_id
     WHERE t.by_user IS ?1 AND t.type = 'give' AND ${inRange('t.created_at')}
       AND (?4 IS NULL OR g.username = ?4 COLLATE NOCASE)
     ORDER BY t.id DESC`,
    userId, from, to, member
  );

/* ---------- Withdrawals ---------- */
// Received: reached this login, from a player (first level) or from the user below.
export const withdrawalsReceived = ({ userId, from, to, member = null }) =>
  all(
    `SELECT h.id, COALESCE(f.username, g.username) AS member, CASE WHEN f.id IS NULL THEN 'P' ELSE f.role END AS kind,
       w.points, datetime(h.arrived_at, ${IST}) AS at, datetime(h.sent_at, ${IST}) AS sent
     FROM withdrawal_hops h JOIN withdrawals w ON w.id = h.withdrawal_id JOIN game_ids g ON g.id = w.game_id
     LEFT JOIN users f ON f.id = h.from_user
     WHERE h.holder IS ?1 AND ${inRange('h.arrived_at')}
       AND (?4 IS NULL OR g.username = ?4 COLLATE NOCASE OR f.username = ?4 COLLATE NOCASE)
     ORDER BY h.id DESC`,
    userId, from, to, member
  );

// Yet to be received: players' withdrawals still held by users under this login (not sent up yet).
export const withdrawalsWaiting = ({ userId, from, to, member = null }) =>
  all(
    `${SUB}
     SELECT w.id, g.username AS member, u.username AS holder, u.role AS holder_role, w.points,
       datetime(w.created_at, ${IST}) AS at
     FROM withdrawals w JOIN game_ids g ON g.id = w.game_id JOIN users u ON u.id = w.at_user
     WHERE w.at_user IN (SELECT id FROM sub) AND w.at_user IS NOT ?1 AND ${inRange('w.created_at')}
       AND (?4 IS NULL OR g.username = ?4 COLLATE NOCASE)
     ORDER BY w.id DESC`,
    userId, from, to, member
  );

/* ---------- Game ---------- */
// Per game ID: bets, wins and profit (bets - wins) of settled rounds.
export const gamingByMember = ({ userId, from, to }) =>
  all(
    `${SUB}
     SELECT g.username AS member, SUM(r.stake) AS bet, SUM(r.win) AS win, SUM(r.stake - r.win) AS profit
     FROM game_rounds r JOIN game_ids g ON g.id = r.game_id
     WHERE r.status = 'settled' AND r.stake > 0 AND ${MY_IDS} AND ${inRange('r.created_at')}
     GROUP BY g.id ORDER BY profit DESC`,
    userId, from, to
  );

const gameDays = ({ userId, from, to }) =>
  all(
    `${SUB}
     SELECT date(r.created_at, ${IST}) AS day, SUM(r.stake) AS bet, SUM(r.win) AS win
     FROM game_rounds r JOIN game_ids g ON g.id = r.game_id
     WHERE r.status = 'settled' AND r.stake > 0 AND ${MY_IDS} AND ${inRange('r.created_at')}
     GROUP BY day`,
    userId, from, to
  );

// Revenue % of a login: the user's own setting; the admin gets the whole profit.
export const revPercent = async (userId) =>
  userId == null ? 100 : (await get('SELECT rev_percent FROM users WHERE id = ?', userId))?.rev_percent ?? 0;

// One row per week (Monday to Sunday) that touches from..to, newest first.
export async function revenueWeeks({ userId, from, to }) {
  const rate = await revPercent(userId);
  const first = weekStart(from);
  const days = await gameDays({ userId, from: first, to: addDays(weekStart(to), 6) });
  const weeks = [];
  for (let start = weekStart(to); start >= first; start = addDays(start, -7)) {
    const end = addDays(start, 6);
    const inWeek = days.filter((d) => d.day >= start && d.day <= end);
    const bet = inWeek.reduce((a, d) => a + d.bet, 0);
    const win = inWeek.reduce((a, d) => a + d.win, 0);
    const profit = bet - win;
    weeks.push({ from: start, to: end, bet, win, profit, rate, revenue: Math.round(profit * rate) / 100 });
  }
  return weeks;
}

/* ---------- Daily status ---------- */
export async function dailyStatus({ userId, day }) {
  const given = await givenTransfers({ userId, from: day, to: day });
  const sum = (rows) => rows.reduce((a, r) => a + r.points, 0);
  const by = (status) => given.filter((t) => t.status === status);
  const received = await withdrawalsReceived({ userId, from: day, to: day });
  const game = (await gameDays({ userId, from: day, to: day }))[0] ?? { bet: 0, win: 0 };
  const rate = await revPercent(userId);
  const profit = game.bet - game.win;
  return {
    rows: [
      ['Points transferred', given.filter((t) => t.status === 'pending' || t.status === 'received')],
      ['Received by players', by('received')],
      ['Not received yet', by('pending')],
      ['Rejected by players', by('rejected')],
      ['Cancelled', by('cancelled')],
      ['Withdrawal received', received],
    ].map(([label, rows]) => ({ label, count: rows.length, points: sum(rows) })),
    game: { bet: game.bet, win: game.win, profit, rate, revenue: Math.round(profit * rate) / 100 },
  };
}

/* ---------- Draws ---------- */
// Closed rounds of the day, newest first, with the total bet and win of this login's IDs.
export const drawsOn = ({ userId, day }) =>
  all(
    `${SUB}
     SELECT d.id, d.digit, datetime(d.bet_until / 1000, 'unixepoch', ${IST}) AS at,
       COALESCE((SELECT SUM(r.stake) FROM game_rounds r JOIN game_ids g ON g.id = r.game_id
         WHERE r.draw_id = d.id AND ${MY_IDS}), 0) AS bet,
       COALESCE((SELECT SUM(r.win) FROM game_rounds r JOIN game_ids g ON g.id = r.game_id
         WHERE r.draw_id = d.id AND ${MY_IDS}), 0) AS win
     FROM draws d
     WHERE d.digit IS NOT NULL AND date(d.bet_until / 1000, 'unixepoch', ${IST}) BETWEEN ?2 AND ?3
     ORDER BY d.id DESC`,
    userId, day, day
  );
