import Link from 'next/link';
import { Icon } from '@/components/icons';
import { Payments, Transfers } from '@/components/Tables';
import { requireAuth } from '@/lib/auth';
import { IST, get, listCustomers, listIds, listPayments, listTransfers } from '@/lib/db';
import { money, num } from '@/lib/format';

export default async function Dashboard() {
  const me = await requireAuth('/');
  const customers = await listCustomers();
  const ids = await listIds();
  const owing = customers.filter((c) => c.due > 0);
  const sum = (rows, key) => rows.reduce((a, r) => a + r[key], 0);
  const today = (await get(`SELECT COALESCE(SUM(amount), 0) AS v FROM payments WHERE date(created_at, ${IST}) = date('now', ${IST})`)).v;
  const tiles = [
    ['Pending payments', money(sum(owing, 'due')), `${owing.length} customers`, '/pending', 'clock', 'warn'],
    ['Payment in today', money(today), `Total ${money(sum(customers, 'paid'))}`, '/payments', 'payin'],
    ['Points with customers', num(sum(ids, 'points')), 'Current balance', '/transfer', 'transfer'],
    ['Customers', num(customers.length), 'Total', '/customers', 'users'],
    ['Active IDs', num(ids.filter((g) => g.active).length), `${ids.length} total`, '/create-id', 'id'],
  ];
  return (
    <>
      <div className="page-head">
        <div><h1>Dashboard</h1><p className="sub">Overview of customers, points and payments</p></div>
      </div>
      <div className="tiles">
        {tiles.filter((t) => me.perms.includes(t[3])).map(([label, value, sub, href, icon, tone = '']) => (
          <Link key={label} href={href} className="tile">
            <span className={`tile-icon ${tone}`}><Icon name={icon} /></span>
            <div><span className="tile-label">{label}</span><strong>{value}</strong><small>{sub}</small></div>
          </Link>
        ))}
      </div>
      <section className="card">
        <div className="bar"><h2>Recent transfers</h2><Link href="/transfer">View all</Link></div>
        <Transfers rows={await listTransfers({ limit: 5 })} />
      </section>
      <section className="card">
        <div className="bar"><h2>Recent payments</h2><Link href="/payments">View all</Link></div>
        <Payments rows={await listPayments({ limit: 5 })} />
      </section>
    </>
  );
}
