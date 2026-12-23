import { num, repDate } from './format';

// Ready-to-show rows and totals for the report tables (DataTable takes plain values).
const sum = (rows, key = 'points') => rows.reduce((a, r) => a + r[key], 0);
const amount = (n) => num(Math.round(n * 100) / 100);

export const sentRows = (rows, doneLabel) => ({
  columns: [['Transferred To', 'member'], ['Type', 'type'], ['Amount', 'amount', 'r'], ['Transfer Time', 'at'],
    ...(doneLabel ? [[doneLabel, 'done']] : [])],
  rows: rows.map((t) => ({ id: t.id, member: t.member, type: 'P', amount: num(t.points), at: repDate(t.at), done: repDate(t.done) })),
  total: { amount: num(sum(rows)) },
});

export const receivedRows = (rows) => ({
  columns: [['Received From', 'member'], ['Type', 'type'], ['Amount', 'amount', 'r'], ['Receive Time', 'at']],
  rows: rows.map((w) => ({ id: w.id, member: w.member, type: w.kind === 'MASTER' ? 'Master' : w.kind, amount: num(w.points), at: repDate(w.at) })),
  total: { amount: num(sum(rows)) },
});

export const waitingRows = (rows) => ({
  columns: [['Member', 'member'], ['Now With', 'holder'], ['Amount', 'amount', 'r'], ['Withdraw Time', 'at']],
  rows: rows.map((w) => ({ id: w.id, member: w.member, holder: `${w.holder} (${w.holder_role === 'MASTER' ? 'Master' : w.holder_role})`, amount: num(w.points), at: repDate(w.at) })),
  total: { amount: num(sum(rows)) },
});

export const gamingRows = (rows) => ({
  columns: [['Member', 'member'], ['Bet', 'bet', 'r'], ['Win', 'win', 'r'], ['Profit', 'profit', 'r']],
  rows: rows.map((g) => ({ id: g.member, member: g.member, bet: num(g.bet), win: num(g.win), profit: num(g.profit) })),
  total: { bet: num(sum(rows, 'bet')), win: num(sum(rows, 'win')), profit: num(sum(rows, 'profit')) },
});

export const revenueRows = (weeks) => ({
  columns: [['From Date', 'from'], ['To Date', 'to'], ['Bet', 'bet', 'r'], ['Win', 'win', 'r'], ['Profit', 'profit', 'r'],
    ['Rev %', 'rate', 'r'], ['Revenue', 'revenue', 'r']],
  rows: weeks.map((w) => ({ id: w.from, from: repDate(w.from), to: repDate(w.to), bet: num(w.bet), win: num(w.win),
    profit: num(w.profit), rate: w.rate, revenue: amount(w.revenue) })),
  total: weeks.length ? {
    from: repDate(weeks.at(-1).from), to: repDate(weeks[0].to), bet: num(sum(weeks, 'bet')), win: num(sum(weeks, 'win')),
    profit: num(sum(weeks, 'profit')), rate: weeks[0].rate, revenue: amount(sum(weeks, 'revenue')),
  } : undefined,
});
