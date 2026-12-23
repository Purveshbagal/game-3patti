import { Dates, Tile, day, periodLabel } from '@/components/Summary';
import { Table } from '@/components/Tables';
import { ROLE_LABEL } from '@/lib/access';
import { requireAuth } from '@/lib/auth';
import { num } from '@/lib/format';
import { CHILD, collection, givenList, ownGiven } from '@/lib/users';

// Collection = points given to IDs. Each level sees the users directly under it:
// Admin -> each SM, SM -> each AM, AM -> each Master. A row's total is the points
// that user gave directly plus everything given by the users under them.
export default async function Collection({ searchParams }) {
  const me = await requireAuth('/collection');
  const sp = await searchParams;
  const from = day(sp.from);
  const to = day(sp.to);
  const period = periodLabel(from, to);
  const own = await ownGiven({ userId: me.userId, from, to });
  const child = CHILD[me.role];

  if (!child) {
    // Master: own transfers only.
    const rows = await givenList({ userId: me.userId, from, to });
    return (
      <>
        <div className="page-head"><div><h1>Collection</h1><p className="sub">Points you transferred to your IDs</p></div><Dates from={from} to={to} /></div>
        <div className="tiles"><Tile label="My collection" value={num(own)} sub={period} icon="wallet" /></div>
        <section className="card"><h2>Transfers</h2>
          <Table head={['Date', 'ID', '#Points']} empty="No transfers">
            {rows.filter((t) => t.status === 'pending' || t.status === 'received').map((t) => (
              <tr key={t.id}><td className="nowrap">{t.at}</td><td><code>{t.username}</code></td><td className="r">{num(t.points)}</td></tr>
            ))}
          </Table>
        </section>
      </>
    );
  }

  const label = ROLE_LABEL[child];
  const rows = await collection({ parentId: me.userId, from, to });
  const team = rows.reduce((a, r) => a + r.total, 0);
  const below = child !== 'MASTER'; // SM / AM rows also have points from users under them
  return (
    <>
      <div className="page-head">
        <div><h1>Collection</h1><p className="sub">Points transferred by every {label}{below ? ' and the users under them' : ''}</p></div>
        <Dates from={from} to={to} />
      </div>
      <div className="tiles">
        <Tile label={`Total collection (all ${label})`} value={num(team)} sub={period} icon="wallet" />
        <Tile label={me.role === 'ADMIN' ? 'Admin direct transfer' : 'My direct transfer'} value={num(own)} sub={period} icon="transfer" />
      </div>
      <section className="card"><h2>{label} collection</h2>
        <Table head={below ? [label, 'Login ID', '#Direct transfer', `#From ${ROLE_LABEL[CHILD[child]]}`, '#Total collection'] : [label, 'Login ID', '#Collection']}
          empty={`No ${label} users`}>
          {rows.map((r) => (
            <tr key={r.id}>
              <td><span className="person"><span className="avatar">{r.name.trim().charAt(0).toUpperCase()}</span>{r.name}</span>
                {!r.active && <> <span className="tag bad">Inactive</span></>}</td>
              <td><code>{r.username}</code></td>
              {below && <><td className="r">{num(r.direct)}</td><td className="r">{num(r.total - r.direct)}</td></>}
              <td className="r"><strong>{num(r.total)}</strong></td>
            </tr>
          ))}
        </Table>
      </section>
    </>
  );
}
