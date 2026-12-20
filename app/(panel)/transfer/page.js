import Modal from '@/components/Modal';
import { Transfers } from '@/components/Tables';
import TransferForm from '@/components/TransferForm';
import { requireAuth } from '@/lib/auth';
import { getSettings, listIds, listTransfers } from '@/lib/db';
import { transferPoints } from '../../actions';

export default async function Transfer() {
  await requireAuth('/transfer');
  const ids = (await listIds()).filter((g) => g.active).map(({ id, username, customer, points, pending }) => ({ id, username, customer, points, pending }));
  return (
    <>
      <div className="page-head"><div><h1>Point Transfer</h1><p className="sub">Give points to an ID or take them back. Given points reach the ID when the player taps RECEIVE in the game.</p></div>
        <Modal label="+ New transfer" title="New transfer">
          {!ids.length && <p className="muted">Create an ID first.</p>}
          <TransferForm action={transferPoints} ids={ids} defaultRate={(await getSettings()).default_rate} />
        </Modal>
      </div>
      <section className="card"><h2>Last 200 transfers</h2><Transfers rows={await listTransfers()} /></section>
    </>
  );
}
