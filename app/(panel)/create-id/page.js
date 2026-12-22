import ActionForm from '@/components/ActionForm';
import Modal from '@/components/Modal';
import RowAction from '@/components/RowAction';
import { Table } from '@/components/Tables';
import { requireAuth } from '@/lib/auth';
import { listIds } from '@/lib/db';
import { istTime, num } from '@/lib/format';
import { changeIdPassword, deleteId, generateIds, toggleId } from '../../actions';

// IDs the admin has made and not sent yet. Sent IDs move to the ID page.
export default async function CreateId() {
  await requireAuth('/create-id');
  const ids = await listIds({ pool: true });
  return (
    <>
      <div className="page-head"><div><h1>Create ID</h1><p className="sub">IDs here are ready to send from Transfer ID</p></div>
        <Modal label="+ Create" title="Create ID">
          <ActionForm action={generateIds} submit="Generate">
            <label>No. of IDs<input name="count" type="number" min="1" max="500" step="1" required /></label>
          </ActionForm>
        </Modal>
      </div>
      <section className="card"><h2>Not sent ({num(ids.length)})</h2>
        <Table head={['Created', 'ID', 'Password', 'Status', '']} empty="No IDs. Click + Create to make some.">
          {ids.map((g) => (
            <tr key={g.id}>
              <td className="nowrap">{istTime(g.created_at)}</td>
              <td><code>{g.username}</code></td>
              <td><code>{g.password}</code>{' '}
                <Modal label="Change" title={`Change password: ${g.username}`} buttonClass="link">
                  <ActionForm action={changeIdPassword} submit="Save">
                    <input type="hidden" name="id" value={g.id} />
                    <label>New password<input name="password" required maxLength={100} autoComplete="off" /></label>
                  </ActionForm>
                </Modal>
              </td>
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

