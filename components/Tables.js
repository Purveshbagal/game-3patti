import { money, num } from '@/lib/format';
import { deletePayment, deleteTransfer } from '@/app/actions';
import { can } from '@/lib/auth';
import RowAction from './RowAction';

export function Table({ head, empty, children }) {
  return (
    <div className="table-wrap">
      <table>
        <thead><tr>{head.map((h, i) => <th key={i} className={h.startsWith('#') ? 'r' : ''}>{h.replace('#', '')}</th>)}</tr></thead>
        <tbody>{children.length ? children : <tr><td colSpan={head.length} className="empty">{empty}</td></tr>}</tbody>
      </table>
    </div>
  );
}

// Delete buttons show only for logins with access to that page.
export async function Transfers({ rows }) {
  const canDelete = await can('/transfer');
  return (
    <Table head={['Date', 'ID', 'Customer', 'Type', '#Points', '#Rate', '#Amount', 'Note', '']} empty="No transfers yet">
      {rows.map((t) => (
        <tr key={t.id}>
          <td className="nowrap">{t.at}</td><td>{t.username}</td><td>{t.customer}</td>
          <td><span className={`tag ${t.type === 'give' ? 'good' : 'warn'}`}>{t.type === 'give' ? 'Given' : 'Taken back'}</span>{' '}
            {t.status !== 'received' && <span className={`tag ${{ pending: 'warn', rejected: 'bad' }[t.status] ?? ''}`}>{{ pending: 'Waiting for receive', rejected: 'Rejected', cancelled: 'Cancelled' }[t.status]}</span>}</td>
          <td className="r">{num(t.points)}</td><td className="r">{t.rate}</td><td className="r">{money(t.amount)}</td>
          <td>{t.note}</td>
          <td>{canDelete && <RowAction action={deleteTransfer} id={t.id} label="Delete" danger confirm="Delete this transfer? Points and pending amount will be reversed." />}</td>
        </tr>
      ))}
    </Table>
  );
}

export async function Payments({ rows }) {
  const canDelete = await can('/payments');
  return (
    <Table head={['Date', 'Customer', 'Mode', '#Amount', 'Note', '']} empty="No payments yet">
      {rows.map((p) => (
        <tr key={p.id}>
          <td className="nowrap">{p.at}</td><td>{p.customer}</td><td>{p.mode}</td>
          <td className="r">{money(p.amount)}</td><td>{p.note}</td>
          <td>{canDelete && <RowAction action={deletePayment} id={p.id} label="Delete" danger confirm="Delete this payment? The pending amount will increase." />}</td>
        </tr>
      ))}
    </Table>
  );
}

export function Due({ value }) {
  if (value > 0) return <span className="tag bad">{money(value)} pending</span>;
  if (value < 0) return <span className="tag good">{money(-value)} advance</span>;
  return <span className="tag">Clear</span>;
}
