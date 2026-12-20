import Link from 'next/link';
import { Table } from '@/components/Tables';
import { can, requireAuth } from '@/lib/auth';
import { listCustomers } from '@/lib/db';
import { money } from '@/lib/format';

export default async function Pending() {
  await requireAuth('/pending');
  const canPay = await can('/payments');
  const customers = await listCustomers();
  const owing = customers.filter((c) => c.due > 0).sort((a, b) => b.due - a.due);
  const advance = customers.filter((c) => c.due < 0).sort((a, b) => a.due - b.due);
  return (
    <>
      <div className="page-head"><div><h1>Pending Payments</h1><p className="sub">Customers who still have to pay</p></div></div>
      <section className="card">
        <div className="bar"><h2>Customers who have to pay</h2><strong>{money(owing.reduce((a, c) => a + c.due, 0))}</strong></div>
        <Table head={['Customer', 'Mobile', '#Points amount', '#Paid', '#Pending', '']} empty="No pending payments">
          {owing.map((c) => (
            <tr key={c.id}>
              <td><Link href={`/customers/${c.id}`}><span className="person"><span className="avatar">{c.name.trim().charAt(0).toUpperCase()}</span>{c.name}</span></Link></td><td>{c.mobile}</td>
              <td className="r">{money(c.billed)}</td><td className="r">{money(c.paid)}</td><td className="r"><strong>{money(c.due)}</strong></td>
              <td>{canPay && <Link className="btn small" href={`/payments?customer=${c.id}`}>Receive</Link>}</td>
            </tr>
          ))}
        </Table>
      </section>
      {advance.length > 0 && (
        <section className="card"><h2>Advance (customer paid extra)</h2>
          <Table head={['Customer', 'Mobile', '#Advance']} empty="">
            {advance.map((c) => (
              <tr key={c.id}><td><Link href={`/customers/${c.id}`}><span className="person"><span className="avatar">{c.name.trim().charAt(0).toUpperCase()}</span>{c.name}</span></Link></td><td>{c.mobile}</td><td className="r">{money(-c.due)}</td></tr>
            ))}
          </Table>
        </section>
      )}
    </>
  );
}
