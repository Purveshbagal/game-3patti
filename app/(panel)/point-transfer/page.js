import ActionForm from '@/components/ActionForm';
import IdPicker from '@/components/IdPicker';
import Modal from '@/components/Modal';
import RowAction from '@/components/RowAction';
import { Table } from '@/components/Tables';
import { requireAuth } from '@/lib/auth';
import { listIds } from '@/lib/db';
import { num } from '@/lib/format';
import { givenList } from '@/lib/users';
import { cancelGive, givePoints } from '../../actions';

const STATUS = { pending: ['warn', 'Waiting for receive'], received: ['good', 'Received'], rejected: ['bad', 'Rejected'], cancelled: ['', 'Cancelled'] };

// SM / AM / Master give points to the IDs they hold.
export default async function PointTransfer() {
  const me = await requireAuth('/point-transfer');
  const ids = (await listIds({ ownerId: me.userId }))
    .filter((g) => g.active && !g.in_transit)
    .map(({ id, username, points, pending }) => ({ id, username, points, pending }));
  const rows = await givenList({ userId: me.userId });
  return (
    <>
      <div className="page-head">
        <div><h1>Point Transfer</h1><p className="sub">Give points to your IDs. They reach the ID when the player taps RECEIVE in the game.</p></div>
        <Modal label="+ Transfer" title="Point transfer">
          {!ids.length && <p className="muted">No IDs with you. Collect IDs first.</p>}
          <ActionForm action={givePoints} submit="Transfer">
            <div className="label">ID<IdPicker ids={ids} /></div>
            <label>Points<input name="points" type="number" min="1" step="1" required /></label>
          </ActionForm>
        </Modal>
      </div>
      <section className="card">
        <div className="bar"><h2>My transfers</h2><strong>{num(rows.filter((t) => t.status === 'pending' || t.status === 'received').reduce((a, t) => a + t.points, 0))} pts</strong></div>
        <Table head={['Date', 'ID', '#Points', 'Status', '']} empty="No transfers yet">
          {rows.map((t) => (
            <tr key={t.id}>
              <td className="nowrap">{t.at}</td><td><code>{t.username}</code></td><td className="r">{num(t.points)}</td>
              <td><span className={`tag ${STATUS[t.status][0]}`}>{STATUS[t.status][1]}</span></td>
              <td>{t.status === 'pending' && <RowAction action={cancelGive} id={t.id} label="Cancel" danger confirm={`Cancel ${t.points} points to ${t.username}?`} />}</td>
            </tr>
          ))}
        </Table>
      </section>
    </>
  );
}
