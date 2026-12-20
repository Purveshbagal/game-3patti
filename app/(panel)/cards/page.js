import ActionForm from '@/components/ActionForm';
import { AutoRefresh, Countdown } from '@/components/Live';
import { Table } from '@/components/Tables';
import { requireAuth } from '@/lib/auth';
import { all } from '@/lib/db';
import { RANKS, SUITS, cardDigit, cardKey, syncDraws } from '@/lib/draws';
import { num } from '@/lib/format';
import { setDrawCard } from '../../actions';

const time = (ms) => new Date(ms).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Kolkata' });

function Card({ card, picked }) {
  if (!card) return <span className="pc back">?</span>;
  const red = card.suit === 1 || card.suit === 2;
  return <span className={`pc${red ? ' red' : ''}${picked ? ' picked' : ''}`}>{card.rank}{SUITS[card.suit]}</span>;
}

// The 3 cards in table order; the hidden place shows the admin's card (if chosen) or "?".
function Cards({ d }) {
  return (
    <span className="pcs">
      {d.cards.map((c, i) => <Card key={i} card={i === d.hidden && !c ? d.pick : c} picked={i === d.hidden} />)}
    </span>
  );
}

function PickForm({ d }) {
  const open = d.cards.filter(Boolean);
  const sum = open.reduce((a, c) => a + cardDigit(c.rank), 0);
  const taken = open.map(cardKey);
  return (
    <ActionForm action={setDrawCard} submit="Save" keep className="inline" buttonClass="btn small">
      <input type="hidden" name="id" value={d.id} />
      <select name="card" defaultValue={d.pick ? cardKey(d.pick) : ''} aria-label="Hidden card" className="pick">
        <option value="">Random card</option>
        {SUITS.map((s, suit) => (
          <optgroup key={suit} label={s}>
            {RANKS.filter((rank) => !taken.includes(`${rank}-${suit}`)).map((rank) => (
              <option key={rank} value={`${rank}-${suit}`}>{rank}{s} → number {(sum + cardDigit(rank)) % 10}</option>
            ))}
          </optgroup>
        ))}
      </select>
    </ActionForm>
  );
}

// Points bet on each number 0-9 in a round, by all players.
function Bets({ bets }) {
  return (
    <div className="digits">
      {bets.map((b, i) => (
        <div key={i} className={b ? 'on' : ''}><b>{i}</b><span>{num(b)}</span><small>pays {num(b * 9)}</small></div>
      ))}
    </div>
  );
}

export default async function CardPage() {
  await requireAuth('/cards');
  const slot = await syncDraws();
  const draws = (await all('SELECT * FROM draws WHERE id >= ? ORDER BY id DESC LIMIT 30', slot - 20)).map((d) => ({
    ...d, cards: JSON.parse(d.cards), pick: d.pick ? JSON.parse(d.pick) : null,
  }));
  const bets = {};
  for (const r of await all('SELECT draw_id, bets, stake, win FROM game_rounds WHERE draw_id >= ?', slot - 20)) {
    const b = (bets[r.draw_id] ??= { digits: Array(10).fill(0), stake: 0, win: 0, players: 0 });
    JSON.parse(r.bets).forEach((v, i) => { b.digits[i] += v; });
    b.stake += r.stake;
    b.win += r.win;
    if (r.stake > 0) b.players++;
  }
  const none = { digits: Array(10).fill(0), stake: 0, win: 0, players: 0 };
  const now = Date.now();
  const current = draws.find((d) => d.id === slot);
  const betting = current && current.digit === null && now < current.bet_until;
  const next = draws.filter((d) => d.id > slot).reverse();
  const done = draws.filter((d) => d.digit !== null);
  const cb = bets[slot] ?? none;

  return (
    <>
      <AutoRefresh />
      <div className="page-head">
        <div><h1>Card</h1><p className="sub">Choose the hidden card for each round. If you choose none, a random card is drawn when betting closes.</p></div>
      </div>

      <section className="card">
        <div className="bar">
          <h2>Current round · {time(current.open_at)}</h2>
          {betting
            ? <span className="tag warn">Betting closes in <Countdown until={current.bet_until} /></span>
            : <span className="tag">Closed · next round in <Countdown until={next[0].open_at} /></span>}
        </div>
        <div className="round-now">
          <Cards d={current} />
          <div className="round-info">
            {current.digit !== null
              ? <p>Winning number <strong className="big">{current.digit}</strong> · hidden card by {current.by_admin ? 'admin' : 'random draw'}</p>
              : <PickForm d={current} />}
            <p className="muted">{cb.players} player{cb.players === 1 ? '' : 's'} · {num(cb.stake)} points bet{current.digit !== null && ` · ${num(cb.win)} points won`}</p>
          </div>
        </div>
        <Bets bets={cb.digits} />
      </section>

      <section className="card">
        <div className="bar"><h2>Next rounds</h2><span className="muted">Open cards are already dealt; choose the hidden card</span></div>
        <Table head={['Starts at', 'Cards', 'Hidden card', 'Choose hidden card']} empty="No rounds">
          {next.map((d) => (
            <tr key={d.id}>
              <td className="nowrap">{time(d.open_at)}</td>
              <td><Cards d={d} /></td>
              <td>{d.pick ? <span className="tag good">Admin: {d.pick.rank}{SUITS[d.pick.suit]}</span> : <span className="tag">Random</span>}</td>
              <td><PickForm d={d} /></td>
            </tr>
          ))}
        </Table>
      </section>

      <section className="card">
        <h2>Last rounds</h2>
        <Table head={['Time', 'Cards', 'Number', 'Hidden card', '#Players', '#Bet', '#Won']} empty="No rounds played yet">
          {done.map((d) => {
            const b = bets[d.id] ?? none;
            return (
              <tr key={d.id}>
                <td className="nowrap">{time(d.open_at)}</td>
                <td><Cards d={d} /></td>
                <td><strong>{d.digit}</strong></td>
                <td>{d.by_admin ? <span className="tag good">Admin</span> : <span className="tag">Random</span>}</td>
                <td className="r">{b.players}</td><td className="r">{num(b.stake)}</td><td className="r">{num(b.win)}</td>
              </tr>
            );
          })}
        </Table>
      </section>
    </>
  );
}
