import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdirSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import path from 'node:path';
import { createClient } from '@libsql/client';
import { hashPassword } from './password';

// Where the data lives:
// - TURSO_DATABASE_URL (+ TURSO_AUTH_TOKEN): online database, needed on Vercel.
// - otherwise a local SQLite file in DATA_DIR (default ./data).
function client() {
  if (process.env.TURSO_DATABASE_URL) {
    return createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
  }
  if (process.env.VERCEL) {
    throw new Error('TURSO_DATABASE_URL is not set. Vercel cannot keep a local database file.');
  }
  const dir = process.env.DATA_DIR || path.join(process.cwd(), 'data');
  mkdirSync(dir, { recursive: true });
  return createClient({ url: `file:${path.join(dir, 'app.db').replaceAll('\\', '/')}` });
}

const columnsOf = async (db, table) =>
  (await db.execute(`PRAGMA table_info(${table})`)).rows.map((c) => c.name);

// Money is stored in paise (integer). Point balances and dues are always
// calculated from the transfers/payments tables, never stored separately.
// Links between tables are checked in code (lib/db callers), because an online
// database does not keep PRAGMA foreign_keys on between requests.
async function open() {
  const db = client();
  await db.executeMultiple(`
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS admin (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      username TEXT NOT NULL,
      password_hash TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      mobile TEXT NOT NULL UNIQUE,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS game_ids (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS transfers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      game_id INTEGER NOT NULL REFERENCES game_ids(id),
      type TEXT NOT NULL CHECK (type IN ('give', 'take')),
      points INTEGER NOT NULL CHECK (points > 0),
      rate REAL NOT NULL CHECK (rate >= 0),
      amount INTEGER NOT NULL CHECK (amount >= 0),
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      amount INTEGER NOT NULL CHECK (amount > 0),
      mode TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_ids_customer ON game_ids(customer_id);
    CREATE INDEX IF NOT EXISTS idx_transfers_game ON transfers(game_id);
    CREATE INDEX IF NOT EXISTS idx_payments_customer ON payments(customer_id);
    INSERT OR IGNORE INTO settings VALUES ('business_name', 'Points Admin'), ('default_rate', '1');
  `);
  // Columns added after the first version
  const columns = await columnsOf(db, 'customers');
  for (const name of ['address', 'city']) {
    if (!columns.includes(name)) await db.execute(`ALTER TABLE customers ADD COLUMN ${name} TEXT NOT NULL DEFAULT ''`);
  }
  // Admin "give" waits as 'pending' until the player taps RECEIVE in the game.
  if (!(await columnsOf(db, 'transfers')).includes('status')) {
    await db.execute(`ALTER TABLE transfers ADD COLUMN status TEXT NOT NULL DEFAULT 'received'`);
    await db.execute(`ALTER TABLE transfers ADD COLUMN done_at TEXT`);
  }
  await db.executeMultiple(`
    CREATE TABLE IF NOT EXISTS game_sessions (
      token_hash TEXT PRIMARY KEY,
      game_id INTEGER NOT NULL REFERENCES game_ids(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    -- One row per dealt round. Cards are decided here, the client only sees the hidden card after betting closes.
    CREATE TABLE IF NOT EXISTS game_rounds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      game_id INTEGER NOT NULL REFERENCES game_ids(id) ON DELETE CASCADE,
      cards TEXT NOT NULL,
      hidden INTEGER NOT NULL,
      digit INTEGER NOT NULL,
      bets TEXT NOT NULL DEFAULT '[0,0,0,0,0,0,0,0,0,0]',
      stake INTEGER NOT NULL DEFAULT 0 CHECK (stake >= 0),
      win INTEGER NOT NULL DEFAULT 0 CHECK (win >= 0),
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'settled')),
      bet_until INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    -- Player to player transfers from the game lobby.
    CREATE TABLE IF NOT EXISTS player_transfers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_id INTEGER NOT NULL REFERENCES game_ids(id),
      to_id INTEGER NOT NULL REFERENCES game_ids(id),
      points INTEGER NOT NULL CHECK (points > 0),
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'received', 'rejected', 'cancelled')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      done_at TEXT
    );
    -- Shared rounds: id is the round's time slot (open_at / cycle). cards has null at
    -- the hidden place until betting closes; pick is the admin's hidden card (null = random).
    CREATE TABLE IF NOT EXISTS draws (
      id INTEGER PRIMARY KEY,
      cards TEXT NOT NULL,
      hidden INTEGER NOT NULL,
      pick TEXT,
      digit INTEGER,
      by_admin INTEGER NOT NULL DEFAULT 0,
      open_at INTEGER NOT NULL,
      bet_until INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_rounds_game ON game_rounds(game_id, status);
    CREATE INDEX IF NOT EXISTS idx_pt_from ON player_transfers(from_id, status);
    CREATE INDEX IF NOT EXISTS idx_pt_to ON player_transfers(to_id, status);
  `);
  // A player's bets on a shared round (older rows were dealt per player and have no draw).
  if (!(await columnsOf(db, 'game_rounds')).includes('draw_id')) {
    await db.execute('ALTER TABLE game_rounds ADD COLUMN draw_id INTEGER');
  }
  // Extra logins with access to only some sidebar pages (perms = JSON array of paths).
  await db.executeMultiple(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_rounds_player_draw ON game_rounds(game_id, draw_id);
    CREATE INDEX IF NOT EXISTS idx_rounds_draw ON game_rounds(draw_id, status);
    CREATE TABLE IF NOT EXISTS staff (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      perms TEXT NOT NULL DEFAULT '[]',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  // staff_id NULL = the main admin's session.
  if (!(await columnsOf(db, 'sessions')).includes('staff_id')) {
    await db.execute('ALTER TABLE sessions ADD COLUMN staff_id INTEGER');
  }
  // First run only: default login admin / 123456
  await db.execute({ sql: 'INSERT OR IGNORE INTO admin VALUES (1, ?, ?)', args: ['admin', hashPassword('123456')] });
  return db;
}

// One connection per server instance. A failed start is not cached, so the next request retries.
const conn = () =>
  (globalThis.__db ??= open().catch((e) => {
    globalThis.__db = undefined;
    throw e;
  }));

// Inside tx() every query goes to that transaction.
const current = new AsyncLocalStorage();
const target = async () => current.getStore() ?? (await conn());

// Rows are copied to plain objects so they can be passed to client components.
const plain = (rs) => rs.rows.map((r) => Object.fromEntries(rs.columns.map((c, i) => [c, r[i]])));
const exec = async (sql, args) => (await target()).execute({ sql, args });

export const all = async (sql, ...p) => plain(await exec(sql, p));
export const get = async (sql, ...p) => (await all(sql, ...p))[0];
export const run = async (sql, ...p) => {
  const rs = await exec(sql, p);
  return { changes: rs.rowsAffected, lastInsertRowid: Number(rs.lastInsertRowid ?? 0) };
};
// Several writes in one round trip: [[sql, ...params], ...]. Returns rows changed by each.
export async function batch(list) {
  const stmts = list.map(([sql, ...args]) => ({ sql, args }));
  const t = current.getStore();
  const results = t ? await t.batch(stmts) : await (await conn()).batch(stmts, 'write');
  return results.map((rs) => rs.rowsAffected);
}

// Runs fn in one write transaction: all of it is saved, or none of it.
export async function tx(fn) {
  if (current.getStore()) return fn(); // already inside one
  const t = await (await conn()).transaction('write');
  try {
    const result = await current.run(t, fn);
    await t.commit();
    return result;
  } catch (e) {
    await t.rollback().catch(() => {});
    throw e;
  } finally {
    t.close();
  }
}

// Dates are stored in UTC; the business runs on India time (Vercel's servers run on UTC).
export const IST = "'+330 minutes'";

export const getSettings = async () =>
  Object.fromEntries((await all('SELECT key, value FROM settings')).map((r) => [r.key, r.value]));

// Balance of an ID: admin points the player has received, minus taken back,
// plus game results, plus/minus player transfers. Points sent to another
// player leave at once; incoming ones count only after RECEIVE.
const POINTS = `(COALESCE((SELECT SUM(CASE t.type WHEN 'give' THEN t.points ELSE -t.points END)
    FROM transfers t WHERE t.game_id = g.id AND t.status = 'received'), 0)
  + COALESCE((SELECT SUM(r.win - r.stake) FROM game_rounds r WHERE r.game_id = g.id), 0)
  - COALESCE((SELECT SUM(p.points) FROM player_transfers p WHERE p.from_id = g.id AND p.status IN ('pending', 'received')), 0)
  + COALESCE((SELECT SUM(p.points) FROM player_transfers p WHERE p.to_id = g.id AND p.status = 'received'), 0))`;
const PENDING = `COALESCE((SELECT SUM(t.points) FROM transfers t
  WHERE t.game_id = g.id AND t.type = 'give' AND t.status = 'pending'), 0)`;

export const listIds = (customerId = null) =>
  all(
    `SELECT g.*, c.name AS customer, ${POINTS} AS points, ${PENDING} AS pending
     FROM game_ids g JOIN customers c ON c.id = g.customer_id
     WHERE ?1 IS NULL OR g.customer_id = ?1 ORDER BY g.id DESC`,
    customerId
  );

// New ID username: "RK00" + 6 random digits (10 chars), not already in use.
export async function newIdUsername() {
  for (;;) {
    const name = `RK00${String(randomInt(0, 1_000_000)).padStart(6, '0')}`;
    if (!(await get('SELECT 1 AS x FROM game_ids WHERE username = ?', name))) return name;
  }
}

export const idPoints = async (id) =>
  (await get(`SELECT ${POINTS} AS points FROM game_ids g WHERE g.id = ?`, id))?.points ?? 0;

// due > 0: customer has to pay. due < 0: customer has an advance.
export const listCustomers = () =>
  all(`
    SELECT x.*, x.billed - x.paid AS due FROM (
      SELECT c.*,
        (SELECT COUNT(*) FROM game_ids g WHERE g.customer_id = c.id) AS ids,
        COALESCE((SELECT SUM(CASE t.type WHEN 'give' THEN t.amount ELSE -t.amount END)
          FROM transfers t JOIN game_ids g ON g.id = t.game_id
          WHERE g.customer_id = c.id AND t.status = 'received'), 0) AS billed,
        COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.customer_id = c.id), 0) AS paid
      FROM customers c
    ) x ORDER BY x.id DESC`);

export const listTransfers = ({ customerId = null, limit = 200 } = {}) =>
  all(
    `SELECT t.*, datetime(t.created_at, ${IST}) AS at, g.username, c.name AS customer
     FROM transfers t JOIN game_ids g ON g.id = t.game_id JOIN customers c ON c.id = g.customer_id
     WHERE ?1 IS NULL OR c.id = ?1 ORDER BY t.id DESC LIMIT ?2`,
    customerId, limit
  );

export const listPayments = ({ customerId = null, limit = 200 } = {}) =>
  all(
    `SELECT p.*, datetime(p.created_at, ${IST}) AS at, c.name AS customer
     FROM payments p JOIN customers c ON c.id = p.customer_id
     WHERE ?1 IS NULL OR c.id = ?1 ORDER BY p.id DESC LIMIT ?2`,
    customerId, limit
  );
