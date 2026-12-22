import Link from 'next/link';
import { Icon } from '@/components/icons';
import { Payments, Transfers } from '@/components/Tables';
import { ROLE_LABEL } from '@/lib/access';
import { requireAuth } from '@/lib/auth';
import { IST, get, listCustomers, listIds, listPayments, listTransfers } from '@/lib/db';
import { money, num } from '@/lib/format';
import { CHILD, listUsers, myIds, receivedBatches } from '@/lib/users';

function Tiles({ tiles }) {
  return (
    <div className="tiles">
      {tiles.map(([label, value, sub, href, icon, tone = '']) => (
        <Link key={label} href={href} className="tile">
          <span className={`tile-icon ${tone}`}><Icon name={icon} /></span>
          <div><span className="tile-label">{label}</span><strong>{value}</strong><small>{sub}</small></div>
        </Link>
      ))}
    </div>
  );
}

export default async function Dashboard() {
  const me = await requireAuth('/');
  return me.role === 'ADMIN' ? <AdminDashboard me={me} /> : <UserDashboard me={me} />;
}

async function AdminDashboard({ me }) {
  const customers = await listCustomers();
  const ids = await listIds();
  const users = await listUsers();
  const owing = customers.filter((c) => c.due > 0);
  const sum = (rows, key) => rows.reduce((a, r) => a + r[key], 0);
  const count = (role) => users.filter((u) => u.role === role).length;
  const stock = ids.filter((g) => g.owner_id == null && g.customer_id == null).length;
  const today = (await get(`SELECT COALESCE(SUM(amount), 0) AS v FROM payments WHERE date(created_at, ${IST}) = date('now', ${IST})`)).v;
  const tiles = [
    ['Users', num(users.length), `SM ${count('SM')} · AM ${count('AM')} · Master ${count('MASTER')}`, '/users', 'users'],
    ['IDs not sent', num(stock), `${num(ids.length)} total`, '/create-id', 'id'],
    ['IDs sold', num(ids.length - stock), 'Sent to users', '/ids', 'list'],
    ['Points with IDs', num(sum(ids, 'points')), 'Current balance', '/transfer', 'transfer'],
    ['Pending payments', money(sum(owing, 'due')), `${owing.length} customers`, '/pending', 'clock', 'warn'],
    ['Payment in today', money(today), `Total ${money(sum(customers, 'paid'))}`, '/payments', 'payin'],
  ];
  return (
    <>
      <div className="page-head"><div><h1>Dashboard</h1><p className="sub">Overview of users, IDs, points and payments</p></div></div>
      <Tiles tiles={tiles.filter((t) => me.perms.includes(t[3]))} />
      {me.perms.includes('/transfer') && (
        <section className="card">
          <div className="bar"><h2>Recent transfers</h2><Link href="/transfer">View all</Link></div>
          <Transfers rows={await listTransfers({ limit: 5 })} />
        </section>
      )}
      {me.perms.includes('/payments') && (
        <section className="card">
          <div className="bar"><h2>Recent payments</h2><Link href="/payments">View all</Link></div>
          <Payments rows={await listPayments({ limit: 5 })} />
        </section>
      )}
    </>
  );
}

async function UserDashboard({ me }) {
  const ids = await myIds(me.userId);
  const sold = ids.filter((g) => g.sold).length;
  const waiting = (await receivedBatches(me.userId, 'pending')).reduce((a, b) => a + b.qty, 0);
  const child = CHILD[me.role];
  const tiles = [
    ['IDs in hand', num(ids.length - sold), 'Not sold', '/ids', 'list'],
    ['IDs sold', num(sold), `${num(ids.length)} received`, '/ids', 'send'],
    ['To collect', num(waiting), waiting ? 'Open ID to collect' : 'Nothing waiting', '/ids', 'payin', waiting ? 'warn' : ''],
  ];
  if (child) tiles.push([`${ROLE_LABEL[child]} users`, num((await listUsers({ parentId: me.userId })).length), 'Under you', '/users', 'users']);
  return (
    <>
      <div className="page-head"><div><h1>Dashboard</h1><p className="sub">Welcome, {me.name} ({ROLE_LABEL[me.role]})</p></div></div>
      <Tiles tiles={tiles.filter((t) => me.perms.includes(t[3]))} />
    </>
  );
}
