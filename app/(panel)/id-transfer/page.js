import ActionForm from '@/components/ActionForm';
import Modal from '@/components/Modal';
import RecipientSelect from '@/components/RecipientSelect';
import { Table } from '@/components/Tables';
import { ROLE_LABEL } from '@/lib/access';
import { requireAuth } from '@/lib/auth';
import { num } from '@/lib/format';
import { CHILD, availableCount, receivedBatches, recipients, sentBatches } from '@/lib/users';
import { sendIds } from '../../actions';

const Status = ({ b }) => (b.status === 'pending'
  ? <span className="tag warn">Not collected</span>
  : <span className="tag good">Collected</span>);

export default async function IdTransfer() {
  const me = await requireAuth('/id-transfer');
  const admin = me.role === 'ADMIN';
  const to = admin ? 'user' : ROLE_LABEL[CHILD[me.role]];
  const users = await recipients(me);
  const available = await availableCount(me.userId);
  const sent = await sentBatches(me.userId);
  const received = admin ? [] : await receivedBatches(me.userId);
  return (
    <>
      <div className="page-head">
        <div><h1>{admin ? 'Transfer ID' : 'ID Transfer'}</h1><p className="sub">Send IDs to {admin ? 'any SM, AM or Master' : `an ${to}`}. They show in their ID page after they tap Collect.</p></div>
        <Modal label="+ Transfer" title={`Transfer ID to ${to}`}>
          <p className="total">Available to send <strong>{num(available)} IDs</strong></p>
          {!users.length && <p className="muted">No active {to} users {admin ? 'yet' : 'under you'}.</p>}
          <ActionForm action={sendIds} submit="Send">
            {admin ? <RecipientSelect users={users} /> : (
              <label>{to}
                <select name="to_user" required defaultValue="">
                  <option value="" disabled>Select {to}</option>
                  {users.map((u) => <option key={u.id} value={u.id}>{u.name} – {u.username}</option>)}
                </select>
              </label>
            )}
            <label>ID qty<input name="qty" type="number" min="1" max={Math.max(1, available)} step="1" required /></label>
          </ActionForm>
        </Modal>
      </div>
      <section className="card"><h2>Sent</h2>
        <Table head={['Date', 'To', '#IDs', 'Status', 'Collected on']} empty="Nothing sent yet">
          {sent.map((b) => (
            <tr key={b.id}>
              <td className="nowrap">{b.at}</td>
              <td>{b.to_name} <small className="muted">{b.to_login}</small>{admin && <> <span className="tag">{ROLE_LABEL[b.to_role]}</span></>}</td>
              <td className="r">{num(b.qty)}</td><td><Status b={b} /></td><td className="nowrap">{b.collected ?? '–'}</td>
            </tr>
          ))}
        </Table>
      </section>
      {!admin && (
        <section className="card"><h2>Received</h2>
          <Table head={['Date', 'From', '#IDs', 'Status', 'Collected on']} empty="Nothing received yet">
            {received.map((b) => (
              <tr key={b.id}>
                <td className="nowrap">{b.at}</td><td>{b.from_name}</td>
                <td className="r">{num(b.qty)}</td><td><Status b={b} /></td><td className="nowrap">{b.collected ?? '–'}</td>
              </tr>
            ))}
          </Table>
        </section>
      )}
    </>
  );
}
