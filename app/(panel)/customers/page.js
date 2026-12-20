import Link from 'next/link';
import ActionForm from '@/components/ActionForm';
import CustomerFields from '@/components/CustomerFields';
import Modal from '@/components/Modal';
import RowAction from '@/components/RowAction';
import { Due, Table } from '@/components/Tables';
import { requireAuth } from '@/lib/auth';
import { listCustomers } from '@/lib/db';
import { addCustomer, deleteCustomer } from '../../actions';

export default async function Customers({ searchParams }) {
  await requireAuth('/customers');
  const q = String((await searchParams).q ?? '').trim();
  const rows = (await listCustomers()).filter((c) => `${c.name} ${c.mobile} ${c.city}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <div className="page-head"><div><h1>Customer</h1><p className="sub">Add and manage your customers</p></div>
        <Modal label="+ Add customer" title="Add customer">
          <ActionForm action={addCustomer} submit="Add"><CustomerFields /></ActionForm>
        </Modal>
      </div>
      <section className="card">
        <div className="bar"><h2>All customers</h2>
          <form className="search"><input name="q" type="search" placeholder="Search name, mobile or city" aria-label="Search" defaultValue={q} /><button className="btn ghost">Search</button></form>
        </div>
        <Table head={['Name', 'Mobile', 'Address', 'City', '#IDs', 'Payment', '']} empty={q ? 'No match found' : 'No customers yet'}>
          {rows.map((c) => (
            <tr key={c.id}>
              <td><span className="person"><span className="avatar">{c.name.trim().charAt(0).toUpperCase()}</span>{c.name}</span></td><td>{c.mobile}</td><td>{c.address}</td><td>{c.city}</td><td className="r">{c.ids}</td>
              <td><Due value={c.due} /></td>
              <td><div className="actions">
                <Link className="btn small ghost" href={`/customers/${c.id}`}>Open</Link>
                <RowAction action={deleteCustomer} id={c.id} label="Delete" danger confirm={`Delete ${c.name}?\n\nAll IDs, point transfers and payments of this customer will also be deleted. This cannot be undone.`} />
              </div></td>
            </tr>
          ))}
        </Table>
      </section>
    </>
  );
}
