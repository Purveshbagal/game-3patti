import RowAction from '@/components/RowAction';
import { Dates, Tile, day, periodLabel } from '@/components/Summary';
import { Table } from '@/components/Tables';
import { ROLE_LABEL } from '@/lib/access';
import { requireAuth } from '@/lib/auth';
import { num } from '@/lib/format';
import { PARENT, heldWithdrawals, withdrawalsByFrom } from '@/lib/users';
import { sendWithdrawalUp } from '../../actions';

// Players send points from the game to a Master / AM / SM login ID. Each level sends
// them one step up (Master -> AM -> SM -> Admin). Every level sees who sent it to them:
// Master: the game ID, AM: the Master's ID, SM: the AM's ID, Admin: the SM's ID.
const FROM = { MASTER: 'Game ID', AM: 'From ID', SM: 'From ID', ADMIN: 'From ID' };

export default async function Withdrawal({ searchParams }) {
  const me = await requireAuth('/withdrawal');
  const sp = await searchParams;
  const from = day(sp.from);
  const to = day(sp.to);
  const admin = me.role === 'ADMIN';
  const up = admin ? null : ROLE_LABEL[PARENT[me.role] ?? 'ADMIN'];
  const rows = await heldWithdrawals({ userId: me.userId, from, to });
  const byFrom = await withdrawalsByFrom({ userId: me.userId, from, to });
  const total = byFrom.reduce((a, r) => a + r.points, 0);
  const waiting = rows.filter((r) => !r.sent);
  const waitingPts = waiting.reduce((a, r) => a + r.points, 0);
  return (
    <>
      <div className="page-head">
        <div><h1>Withdrawal</h1><p className="sub">{admin ? 'Withdrawals sent up by every SM' : `Points players withdrew to you or users under you. Send them to ${up}.`}</p></div>
        <Dates from={from} to={to} />
      </div>
      <div className="tiles">
        <Tile label="Total withdrawal" value={num(total)} sub={periodLabel(from, to)} icon="withdraw" />
        {!admin && <Tile label={`Waiting to send to ${up}`} value={num(waitingPts)} sub={`${waiting.length} withdrawals`} icon="clock" tone={waiting.length ? 'warn' : ''} />}
      </div>
      <section className="card"><h2>By {FROM[me.role] === 'Game ID' ? 'game ID' : 'user ID'}</h2>
        <Table head={[FROM[me.role], '#Withdrawals', '#Withdrawal amount']} empty="No withdrawals">
          {byFrom.map((r) => (
            <tr key={r.from_id}>
              <td><code>{r.from_id}</code>{r.from_name && <> <span className="muted">{r.from_name}</span></>}</td>
              <td className="r">{num(r.n)}</td><td className="r"><strong>{num(r.points)}</strong></td>
            </tr>
          ))}
        </Table>
      </section>
      <section className="card">
        <div className="bar"><h2>All withdrawals</h2>
          {!admin && waiting.length > 0 && <RowAction action={sendWithdrawalUp} id="all" label={`Send all to ${up} (${num(waitingPts)})`} confirm={`Send ${waiting.length} withdrawals to ${up}?`} />}
        </div>
        <Table head={['Date', FROM[me.role], ...(me.role === 'MASTER' ? [] : ['Game ID']), '#Points', admin ? '' : 'Status']} empty="No withdrawals">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="nowrap">{r.at}</td><td><code>{r.from_id}</code></td>
              {me.role !== 'MASTER' && <td className="muted">{r.game}</td>}
              <td className="r">{num(r.points)}</td>
              <td>{!admin && (r.sent
                ? <span className="tag good">Sent to {up} · {r.sent}</span>
                : <RowAction action={sendWithdrawalUp} id={r.id} label={`Send to ${up}`} />)}</td>
            </tr>
          ))}
        </Table>
      </section>
    </>
  );
}
