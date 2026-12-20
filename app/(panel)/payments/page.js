import ActionForm from '@/components/ActionForm';
import Modal from '@/components/Modal';
import { Payments } from '@/components/Tables';
import { requireAuth } from '@/lib/auth';
import { listCustomers, listPayments } from '@/lib/db';
import { money } from '@/lib/format';
import { addPayment } from '../../actions';

export default async function PaymentIn({ searchParams }) {
  await requireAuth('/payments');
  const customers = (await listCustomers()).sort((a, b) => a.name.localeCompare(b.name));
  const wanted = Number((await searchParams).customer);
  const picked = customers.find((c) => c.id === wanted);
  return (
    <>
      <div className="page-head"><div><h1>Payment In</h1><p className="sub">Record payments received from customers</p></div>
        <Modal label="+ Add payment" title="Add payment" defaultOpen={!!picked}>
          <ActionForm key={picked?.id ?? 'new'} action={addPayment} submit="Save payment">
            <label>Customer
              <select name="customer_id" required defaultValue={picked?.id ?? ''}>
                <option value="" disabled>Select customer</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}{c.due > 0 ? ` (${money(c.due)} pending)` : ''}</option>)}
              </select>
            </label>
            <label>Amount (₹)<input name="amount" type="number" min="0.01" step="0.01" required defaultValue={picked?.due > 0 ? picked.due / 100 : ''} /></label>
            <label>Mode
              <select name="mode"><option>Cash</option><option>UPI</option><option>Bank</option><option>Other</option></select>
            </label>
            <label>Note / Ref no.<input name="note" maxLength={500} /></label>
          </ActionForm>
        </Modal>
      </div>
      <section className="card"><h2>Last 200 payments</h2><Payments rows={await listPayments()} /></section>
    </>
  );
}
