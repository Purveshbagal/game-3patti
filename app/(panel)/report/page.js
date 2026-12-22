import { Dates, Tile, day, periodLabel } from '@/components/Summary';
import { Table } from '@/components/Tables';
import { ROLE_LABEL } from '@/lib/access';
import { requireAuth } from '@/lib/auth';
import { num } from '@/lib/format';
import { CHILD, collection, ownGiven, ownTaken } from '@/lib/users';

// Report = points transferred (collection) minus withdrawals, per user directly under
// this login, each including everyone under them. Below 0 = more withdrawal than transfer.
const Net = ({ value }) => <span className={value < 0 ? 'neg' : ''}>{value < 0 ? `-${num(-value)}` : num(value)}</span>;

export default async function Report({ searchParams }) {
  const me = await requireAuth('/report');
  const sp = await searchParams;
  const from = day(sp.from);
  const to = day(sp.to);
  const child = CHILD[me.role];
  const rows = child ? await collection({ parentId: me.userId, from, to }) : [];
  const own = { given: await ownGiven({ userId: me.userId, from, to }), taken: await ownTaken({ userId: me.userId, from, to }) };
  const given = rows.reduce((a, r) => a + r.total, own.given);
  const taken = rows.reduce((a, r) => a + r.w_total, own.taken);
  const label = child && ROLE_LABEL[child];
  return (
    <>
      <div className="page-head">
        <div><h1>Report</h1><p className="sub">Transferred points minus withdrawal{child ? `, for every ${label} and the users under them` : ''}</p></div>
        <Dates from={from} to={to} />
      </div>
      <div className="tiles">
        <Tile label="Transferred" value={num(given)} sub={periodLabel(from, to)} icon="transfer" />
        <Tile label="Withdrawal" value={num(taken)} sub={periodLabel(from, to)} icon="withdraw" />
        <Tile label="Balance" value={<Net value={given - taken} />} sub="Transferred - withdrawal" icon="report" tone={given - taken < 0 ? 'warn' : ''} />
      </div>
      <section className="card"><h2>{child ? `${label} report` : 'My report'}</h2>
        <Table head={['Name', 'Login ID', '#Transferred', '#Withdrawal', '#Balance']} empty={`No ${label} users`}>
          {[
            ...(own.given || own.taken || !child ? [
              <tr key="me">
                <td><b>{me.role === 'ADMIN' ? 'Admin' : 'Me'}</b> <span className="muted">(direct)</span></td>
                <td>{me.userId ? <code>{me.username}</code> : ''}</td>
                <td className="r">{num(own.given)}</td><td className="r">{num(own.taken)}</td><td className="r"><strong><Net value={own.given - own.taken} /></strong></td>
              </tr>,
            ] : []),
            ...rows.map((r) => (
              <tr key={r.id}>
                <td><span className="person"><span className="avatar">{r.name.trim().charAt(0).toUpperCase()}</span>{r.name}</span>
                  {!r.active && <> <span className="tag bad">Inactive</span></>}</td>
                <td><code>{r.username}</code></td>
                <td className="r">{num(r.total)}</td><td className="r">{num(r.w_total)}</td><td className="r"><strong><Net value={r.total - r.w_total} /></strong></td>
              </tr>
            )),
          ]}
        </Table>
      </section>
    </>
  );
}
