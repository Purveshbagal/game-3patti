import ActionForm from '@/components/ActionForm';
import Modal from '@/components/Modal';
import RowAction from '@/components/RowAction';
import Secret from '@/components/Secret';
import { Table } from '@/components/Tables';
import { requireAuth } from '@/lib/auth';
import { all, listIds, newIdUsername } from '@/lib/db';
import { num } from '@/lib/format';
import { changeIdPassword, createId, deleteId, toggleId } from '../../actions';

export default async function CreateId() {
  await requireAuth('/create-id');
  const customers = await all('SELECT id, name, mobile FROM customers ORDER BY name COLLATE NOCASE');
  const suggested = await newIdUsername();
  return (
    <>
      <div className="page-head"><div><h1>Create ID</h1><p className="sub">Create and manage customer IDs</p></div>
        <Modal label="+ Create ID" title="Create ID">
          {!customers.length && <p className="muted">Add a customer first.</p>}
          <ActionForm action={createId} submit="Create ID">
            <label>Customer
              <select name="customer_id" required defaultValue="">
                <option value="" disabled>Select customer</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name} – {c.mobile}</option>)}
              </select>
            </label>
            <label>ID username<input name="username" key={suggested} defaultValue={suggested}maxLength={100} autoComplete="off" /></label>
            <label>ID password<input name="password" required maxLength={100} autoComplete="off" /></label>
          </ActionForm>
        </Modal>
      </div>
      <section className="card"><h2>All IDs</h2>
        <Table head={['ID', 'Password', 'Customer', '#Points', 'Status', '']} empty="No IDs yet">
          {(await listIds()).map((g) => (
            <tr key={g.id}>
              <td>{g.username}</td>
              <td><Secret value={g.password} />
                <Modal label="Change" title={`Change password: ${g.username}`} buttonClass="link">
                  <ActionForm action={changeIdPassword} submit="Save">
                    <input type="hidden" name="id" value={g.id} />
                    <label>New password<input name="password" required maxLength={100} autoComplete="off" /></label>
                  </ActionForm>
                </Modal>
              </td>
              <td>{g.customer}</td><td className="r">{num(g.points)}{g.pending > 0 && <><br /><small className="muted">+{num(g.pending)} not received</small></>}</td>
              <td><span className={`tag ${g.active ? 'good' : 'bad'}`}>{g.active ? 'Active' : 'Blocked'}</span></td>
              <td><div className="actions">
                <RowAction action={toggleId} id={g.id} label={g.active ? 'Block' : 'Activate'} />
                <RowAction action={deleteId} id={g.id} label="Delete" danger confirm={`Delete ID ${g.username}?`} />
              </div></td>
            </tr>
          ))}
        </Table>
      </section>
    </>
  );
}
