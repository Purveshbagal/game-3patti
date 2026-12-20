// Shared rounds ("dav"): every player plays the same round at the same time.
// A round's 2 open cards are dealt ahead of time so the admin can see them on
// the Card page and choose the hidden card. When betting closes, the hidden
// card is the admin's choice, or a random card if the admin chose none.
import { randomInt } from 'node:crypto';
import { all, batch, get, run } from './db';

// Must match the Flutter game: 2.5 s deal + 60 s betting, then lock (1.3 s),
// result (5.5 s) and the 12 s shuffle before the next deal.
export const DEAL_MS = 2_500;
export const BET_MS = 60_000;
export const CYCLE_MS = 82_000;
// Rounds dealt ahead, so the admin can pick cards for the next ones.
export const AHEAD = 10;

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
export const SUITS = ['♠', '♥', '♦', '♣']; // same order as the game: spades, hearts, diamonds, clubs
export const cardDigit = (rank) => (rank === 'A' ? 1 : rank === '10' ? 0 : Number(rank));
export const cardKey = (c) => `${c.rank}-${c.suit}`;

export function deck() {
  const d = [];
  for (let suit = 0; suit < 4; suit++) for (const rank of RANKS) d.push({ rank, suit });
  return d;
}

export const parseCard = (key) => {
  const m = /^(A|[2-9]|10)-([0-3])$/.exec(String(key ?? ''));
  return m ? { rank: m[1], suit: Number(m[2]) } : null;
};

function newDraw(slot) {
  const d = deck();
  const hidden = randomInt(3);
  const cards = [0, 1, 2].map((i) => (i === hidden ? null : d.splice(randomInt(d.length), 1)[0]));
  const openAt = slot * CYCLE_MS;
  return ['INSERT OR IGNORE INTO draws (id, cards, hidden, open_at, bet_until) VALUES (?, ?, ?, ?, ?)',
    slot, JSON.stringify(cards), hidden, openAt, openAt + DEAL_MS + BET_MS];
}

async function close(d) {
  const cards = JSON.parse(d.cards);
  const open = cards.filter(Boolean).map(cardKey);
  let card = d.pick ? JSON.parse(d.pick) : null;
  const byAdmin = !!card && !open.includes(cardKey(card));
  if (!byAdmin) {
    const rest = deck().filter((c) => !open.includes(cardKey(c)));
    card = rest[randomInt(rest.length)];
  }
  cards[d.hidden] = card;
  const digit = cards.reduce((a, c) => a + cardDigit(c.rank), 0) % 10;
  const json = JSON.stringify(cards);
  // One atomic batch. Bets are settled from the saved round, so if another request
  // closed it first (with its own random card), its card is the one used.
  await batch([
    ['UPDATE draws SET cards = ?, digit = ?, by_admin = ? WHERE id = ? AND digit IS NULL', json, digit, byAdmin ? 1 : 0, d.id],
    // win = 9x the bet on the winning digit
    [`UPDATE game_rounds SET status = 'settled', cards = w.cards, hidden = w.hidden, digit = w.digit,
        win = json_extract(game_rounds.bets, '$[' || w.digit || ']') * 9
      FROM (SELECT cards, hidden, digit FROM draws WHERE id = ?1) w
      WHERE game_rounds.draw_id = ?1 AND game_rounds.status = 'open'`, d.id],
  ]);
}

// Deals the current and next rounds if missing, and closes rounds whose betting is over.
// Returns the current round number.
export async function syncDraws() {
  const now = Date.now();
  const slot = Math.floor(now / CYCLE_MS);
  // Usually all rounds exist already: one query, no writes.
  const have = new Set((await all('SELECT id FROM draws WHERE id BETWEEN ? AND ?', slot, slot + AHEAD)).map((d) => d.id));
  const missing = [];
  for (let s = slot; s <= slot + AHEAD; s++) if (!have.has(s)) missing.push(newDraw(s));
  if (missing.length && (await batch(missing)).some(Boolean)) {
    // Once per new round: drop old rounds nobody played.
    await run(`DELETE FROM draws WHERE bet_until < ? AND id NOT IN (SELECT draw_id FROM game_rounds WHERE draw_id IS NOT NULL)`,
      now - 2 * 24 * 60 * 60 * 1000);
  }
  for (const d of await all('SELECT * FROM draws WHERE digit IS NULL AND bet_until <= ? ORDER BY id', now)) await close(d);
  return slot;
}

export const getDraw = (id) => get('SELECT * FROM draws WHERE id = ?', id);
