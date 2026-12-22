// Game API logic: login with IDs created in the admin panel, balances,
// receiving admin points, player transfers and server-side rounds.
import { createHash, randomBytes } from 'node:crypto';
import { IST, all, batch, get, idPoints, run, tx } from './db';
import { DEAL_MS, getDraw, syncDraws } from './draws';

export class ApiError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
const fail = (msg, status) => { throw new ApiError(msg, status); };

const sha = (s) => createHash('sha256').update(s).digest('hex');
const SESSION_MS = 24 * 60 * 60 * 1000;
// A player who opens the game with less betting time left than this waits for the next round.
const MIN_JOIN_MS = 8_000;

const str = (v, label, max = 100) => {
  const s = String(v ?? '').trim();
  if (!s) fail(`${label} is required`);
  if (s.length > max) fail(`${label} is too long`);
  return s;
};
const points = (v) => {
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n <= 0 || n > 1e9) fail('Enter points greater than 0');
  return n;
};

/* ---------- Sessions ---------- */
const attempts = (globalThis.__gameAttempts ??= new Map());

export async function login(body) {
  const username = str(body.username, 'Account number');
  const key = username.toLowerCase();
  const a = attempts.get(key) ?? { count: 0, until: 0 };
  if (Date.now() < a.until) fail('Too many wrong attempts. Try again after 1 minute.', 429);
  const g = await get('SELECT * FROM game_ids WHERE username = ?', username);
  if (!g || g.password !== String(body.password ?? '')) {
    if (++a.count >= 5) Object.assign(a, { count: 0, until: Date.now() + 60_000 });
    attempts.set(key, a);
    fail('Invalid account number or password.', 401);
  }
  if (!g.active) fail('This ID is blocked. Contact admin.', 403);
  attempts.delete(key);
  const token = randomBytes(32).toString('hex');
  await batch([
    ['DELETE FROM game_sessions WHERE expires_at < ?', Date.now()],
    ['INSERT INTO game_sessions VALUES (?, ?, ?)', sha(token), g.id, Date.now() + SESSION_MS],
  ]);
  return { token, ...(await state(g.id)) };
}

export async function auth(request) {
  const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) fail('Please login again.', 401);
  const g = await get(
    `SELECT g.* FROM game_sessions s JOIN game_ids g ON g.id = s.game_id
     WHERE s.token_hash = ? AND s.expires_at > ?`, sha(token), Date.now());
  if (!g) fail('Session expired. Please login again.', 401);
  if (!g.active) fail('This ID is blocked. Contact admin.', 403);
  return { me: g, tokenHash: sha(token) };
}

export async function logout({ tokenHash }) {
  await run('DELETE FROM game_sessions WHERE token_hash = ?', tokenHash);
  return {};
}

/* ---------- Lobby state ---------- */
export async function state(gameId) {
  await settleStale(gameId);
  const g = await get(
    `SELECT g.username, datetime(g.created_at, ${IST}) AS since, COALESCE(c.name, u.name, '') AS customer
     FROM game_ids g LEFT JOIN customers c ON c.id = g.customer_id LEFT JOIN users u ON u.id = g.owner_id
     WHERE g.id = ?`, gameId);
  const incoming = [
    ...(await all(`SELECT 'a' || id AS id, 'ADMIN' AS account, points AS amt FROM transfers
            WHERE game_id = ? AND type = 'give' AND status = 'pending' ORDER BY id`, gameId)),
    ...(await all(`SELECT 'p' || p.id AS id, g.username AS account, p.points AS amt
            FROM player_transfers p JOIN game_ids g ON g.id = p.from_id
            WHERE p.to_id = ? AND p.status = 'pending' ORDER BY p.id`, gameId)),
  ];
  const outgoing = await all(
    `SELECT 'p' || p.id AS id, g.username AS account, p.points AS amt
     FROM player_transfers p JOIN game_ids g ON g.id = p.to_id
     WHERE p.from_id = ? AND p.status = 'pending' ORDER BY p.id`, gameId);
  const last10 = (await all(`SELECT digit FROM game_rounds WHERE game_id = ? AND status = 'settled' AND stake > 0
                      ORDER BY id DESC LIMIT 10`, gameId)).map((r) => r.digit).join('');
  return {
    username: g.username,
    customer: g.customer,
    since: g.since.slice(0, 10),
    points: await idPoints(gameId),
    incoming,
    outgoing,
    last10,
  };
}

const splitIds = (ids) => {
  if (!Array.isArray(ids) || !ids.length) fail('Select at least one transfer.');
  const admin = [], player = [];
  for (const raw of ids.slice(0, 500)) {
    const m = /^([ap])(\d+)$/.exec(String(raw));
    if (m) (m[1] === 'a' ? admin : player).push(Number(m[2]));
  }
  return { admin, player };
};

export function receive({ me }, body) {
  return tx(async () => {
    const { admin, player } = splitIds(body.ids);
    let sum = 0;
    for (const id of admin) {
      const t = await get(`SELECT points FROM transfers WHERE id = ? AND game_id = ? AND type = 'give' AND status = 'pending'`, id, me.id);
      if (!t) continue;
      await run(`UPDATE transfers SET status = 'received', done_at = datetime('now') WHERE id = ?`, id);
      sum += t.points;
    }
    for (const id of player) {
      const t = await get(`SELECT points FROM player_transfers WHERE id = ? AND to_id = ? AND status = 'pending'`, id, me.id);
      if (!t) continue;
      await run(`UPDATE player_transfers SET status = 'received', done_at = datetime('now') WHERE id = ?`, id);
      sum += t.points;
    }
    return { received: sum, ...(await state(me.id)) };
  });
}

export function reject({ me }, body) {
  return tx(async () => {
    const { admin, player } = splitIds(body.ids);
    let n = 0;
    for (const id of admin) {
      n += Number((await run(`UPDATE transfers SET status = 'rejected', done_at = datetime('now')
                       WHERE id = ? AND game_id = ? AND type = 'give' AND status = 'pending'`, id, me.id)).changes);
    }
    for (const id of player) {
      n += Number((await run(`UPDATE player_transfers SET status = 'rejected', done_at = datetime('now')
                       WHERE id = ? AND to_id = ? AND status = 'pending'`, id, me.id)).changes);
    }
    return { rejected: n, ...(await state(me.id)) };
  });
}

export function cancelSent({ me }, body) {
  return tx(async () => {
    const { player } = splitIds(body.ids);
    let sum = 0;
    for (const id of player) {
      const t = await get(`SELECT points FROM player_transfers WHERE id = ? AND from_id = ? AND status = 'pending'`, id, me.id);
      if (!t) continue;
      await run(`UPDATE player_transfers SET status = 'cancelled', done_at = datetime('now') WHERE id = ?`, id);
      sum += t.points;
    }
    return { returned: sum, ...(await state(me.id)) };
  });
}

// To another game ID: a player transfer. To a Master / AM / SM login ID: a withdrawal,
// which leaves the balance at once and goes up the chain from the panel's Withdrawal page.
export function send({ me }, body) {
  return tx(async () => {
    const name = str(body.to, 'To Account');
    const to = await get('SELECT id, active FROM game_ids WHERE username = ?', name);
    if (!to) return withdraw(me, name, body);
    if (to.id === me.id) fail('You cannot send points to yourself.');
    if (!to.active) fail('That account is blocked.');
    const amt = points(body.points);
    if (amt > await idPoints(me.id)) fail('Not enough points.');
    if (String(body.password ?? '') !== me.password) fail('Wrong password.');
    await run('INSERT INTO player_transfers (from_id, to_id, points) VALUES (?, ?, ?)', me.id, to.id, amt);
    return state(me.id);
  });
}

async function withdraw(me, name, body) {
  const u = (await get('SELECT id, active FROM users WHERE username = ?', name)) ?? fail('Account not found.');
  if (!u.active) fail('That account is blocked.');
  const amt = points(body.points);
  if (amt > await idPoints(me.id)) fail('Not enough points.');
  if (String(body.password ?? '') !== me.password) fail('Wrong password.');
  const { lastInsertRowid: id } = await run(
    'INSERT INTO withdrawals (game_id, points, first_user, at_user) VALUES (?, ?, ?, ?)', me.id, amt, u.id, u.id);
  await run('INSERT INTO withdrawal_hops (withdrawal_id, holder) VALUES (?, ?)', id, u.id);
  return state(me.id);
}

export async function changePassword({ me, tokenHash }, body) {
  if (String(body.old ?? '') !== me.password) fail('Old password is wrong.');
  const next = String(body.new ?? '');
  if (next.length < 4) fail('New password: at least 4 characters.');
  if (next.length > 100) fail('New password is too long.');
  await batch([
    ['UPDATE game_ids SET password = ? WHERE id = ?', next, me.id],
    ['DELETE FROM game_sessions WHERE game_id = ? AND token_hash != ?', me.id, tokenHash],
  ]);
  return {};
}

/* ---------- Rounds (Patti Target) ---------- */
// Rounds are shared by all players (see lib/draws.js). game_rounds keeps each
// player's bets on a round; it is settled when the round closes.

// Closes rounds whose betting time is over, e.g. when the app was closed mid-round.
async function settleStale(gameId) {
  await syncDraws();
  // Older rounds that were dealt per player.
  for (const r of await all(`SELECT id FROM game_rounds WHERE game_id = ? AND draw_id IS NULL AND status = 'open' AND bet_until < ?`, gameId, Date.now())) {
    await settle(r.id);
  }
}

async function settle(roundId) {
  const r = await get('SELECT * FROM game_rounds WHERE id = ?', roundId);
  if (r.status !== 'open' || Date.now() < r.bet_until) return r;
  if (r.draw_id != null) {
    await syncDraws();
    return get('SELECT * FROM game_rounds WHERE id = ?', roundId);
  }
  const win = JSON.parse(r.bets)[r.digit] * 9;
  await run(`UPDATE game_rounds SET status = 'settled', win = ? WHERE id = ?`, win, r.id);
  return { ...r, win, status: 'settled' };
}

async function openRound(me, roundId) {
  const r = (await get('SELECT * FROM game_rounds WHERE id = ? AND game_id = ?', Number(roundId), me.id)) ?? fail('Round not found.');
  if (r.status !== 'open' || Date.now() >= r.bet_until) fail('Betting is closed.');
  return r;
}

// Joins the round now on the table. Too late to join: { wait } ms until the next deal.
export function startRound({ me }) {
  return tx(async () => {
    await settleStale(me.id);
    // Unused rounds hold no points; keep the table small.
    await run(`DELETE FROM game_rounds WHERE game_id = ? AND status = 'settled' AND stake = 0`, me.id);
    const slot = await syncDraws();
    const d = await getDraw(slot);
    const now = Date.now();
    if (d.bet_until - now < DEAL_MS + MIN_JOIN_MS) {
      return { wait: (await getDraw(slot + 1)).open_at - now, points: await idPoints(me.id) };
    }
    await run(`INSERT OR IGNORE INTO game_rounds (game_id, draw_id, cards, hidden, digit, bet_until)
         VALUES (?, ?, '[]', ?, -1, ?)`, me.id, d.id, d.hidden, d.bet_until);
    const r = await get('SELECT id FROM game_rounds WHERE game_id = ? AND draw_id = ?', me.id, d.id);
    // The hidden card is not sent (or even decided) until betting closes.
    return {
      round: r.id,
      hidden: d.hidden,
      cards: JSON.parse(d.cards),
      betLeft: d.bet_until - now,
      points: await idPoints(me.id),
    };
  });
}

export function bet({ me }, body) {
  return tx(async () => {
    const r = await openRound(me, body.round);
    const add = body.bets;
    if (!Array.isArray(add) || add.length !== 10 || !add.every((v) => Number.isSafeInteger(v) && v >= 0)) fail('Invalid bet.');
    const sum = add.reduce((a, b) => a + b, 0);
    if (sum <= 0 || sum > 1e9) fail('Place a bet first.');
    if (sum > await idPoints(me.id)) fail('Not enough points.');
    const bets = JSON.parse(r.bets).map((v, i) => v + add[i]);
    await run('UPDATE game_rounds SET bets = ?, stake = stake + ? WHERE id = ?', JSON.stringify(bets), sum, r.id);
    return { points: await idPoints(me.id) };
  });
}

export function cancelBets({ me }, body) {
  return tx(async () => {
    const r = await openRound(me, body.round);
    await run(`UPDATE game_rounds SET bets = '[0,0,0,0,0,0,0,0,0,0]', stake = 0 WHERE id = ?`, r.id);
    return { refunded: r.stake, points: await idPoints(me.id) };
  });
}

export function reveal({ me }, body) {
  return tx(async () => {
    const r0 = (await get('SELECT id, bet_until FROM game_rounds WHERE id = ? AND game_id = ?', Number(body.round), me.id)) ?? fail('Round not found.');
    if (Date.now() < r0.bet_until) fail('Result is not ready yet.', 425);
    const r = await settle(r0.id);
    const cards = JSON.parse(r.cards);
    return { card: cards[r.hidden], digit: r.digit, win: r.win, points: await idPoints(me.id) };
  });
}
