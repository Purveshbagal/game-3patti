import Link from 'next/link';
import { notFound } from 'next/navigation';
import ActionForm from '@/components/ActionForm';
import CustomerFields from '@/components/CustomerFields';
import Modal from '@/components/Modal';
import RowAction from '@/components/RowAction';
import { Due, Payments, Table, Transfers } from '@/components/Tables';
import { can, requireAuth } from '@/lib/auth';
import { listCustomers, listIds, listPayments, listTransfers } from '@/lib/db';
import { num } from '@/lib/format';
import { deleteCustomer, updateCustomer } from '../../../actions';

export default async function Customer({ params }) {
  await requireAuth('/customers');
  const id = Number((await params).id);
  const c = (await listCustomers()).find((x) => x.id === id);
  if (!c) notFound();
  return (
    <>
      <div className="page-head">
        <div><h1>{c.name}</h1><p className="sub">Customer since {c.created_at.slice(0, 10)} <Due value={c.due} /></p></div>
        <div className="inline">
          <Modal label="Edit customer" buttonClass="btn ghost">
            <ActionForm action={updateCustomer} submit="Save" keep>
              <input type="hidden" name="id" value={id} /><CustomerFields c={c} />
            </ActionForm>
          </Modal>
          {await can('/payments') && <Link className="btn" href={`/payments?customer=${id}`}>Receive payment</Link>}
        </div>
      </div>
      <section className="card"><h2>Details</h2>
        <dl className="details"><dt>Mobile</dt><dd>{c.mobile}</dd><dt>Address</dt><dd>{c.address || '–'}</dd><dt>City</dt><dd>{c.city || '–'}</dd></dl>
        <RowAction action={deleteCustomer} id={id} label="Delete customer" danger confirm={`Delete ${c.name}?\n\nAll IDs, point transfers and payments of this customer will also be deleted. This cannot be undone.`} />
      </section>
      <section className="card"><h2>IDs</h2>
        <Table head={['ID', '#Points', 'Status']} empty="No IDs yet">
          {(await listIds(id)).map((g) => (
            <tr key={g.id}><td>{g.username}</td><td className="r">{num(g.points)}{g.pending > 0 && <><br /><small className="muted">+{num(g.pending)} not received</small></>}</td>
              <td><span className={`tag ${g.active ? 'good' : 'bad'}`}>{g.active ? 'Active' : 'Blocked'}</span></td></tr>
          ))}
        </Table>
      </section>
      <section className="card"><h2>Transfers</h2><Transfers rows={await listTransfers({ customerId: id, limit: -1 })} /></section>
      <section className="card"><h2>Payments</h2><Payments rows={await listPayments({ customerId: id, limit: -1 })} /></section>
    </>
  );
}
