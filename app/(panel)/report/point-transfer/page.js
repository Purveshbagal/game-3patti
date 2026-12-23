import DataTable from '@/components/DataTable';
import ReportShell, { Section } from '@/components/ReportShell';
import { day } from '@/components/Summary';
import { requireAuth } from '@/lib/auth';
import { addDays, givenTransfers, todayIST, withdrawalsReceived, withdrawalsWaiting } from '@/lib/reports';
import { receivedRows, sentRows, waitingRows } from '@/lib/reportRows';

// Points this login gave to IDs (by status) and withdrawals coming to it. Default: last 7 days.
export default async function PointTransferReport({ searchParams }) {
  const me = await requireAuth('/report');
  const sp = await searchParams;
  const to = day(sp.to) ?? todayIST();
  const from = day(sp.from) ?? addDays(to, -6);
  const member = String(sp.member ?? '').trim() || null;
  const q = { userId: me.userId, from, to, member };
  const given = await givenTransfers(q);
  const status = (...s) => given.filter((t) => s.includes(t.status));
  const sections = [
    ['Point Transferred', sentRows(status('pending', 'received'))],
    ['Points Transferred But yet to be Received', sentRows(status('pending'))],
    ['Points Received', receivedRows(await withdrawalsReceived(q))],
    ['Points yet to be Received', waitingRows(await withdrawalsWaiting(q))],
    ['Points Rejected', sentRows(status('rejected'), 'Rejected Time')],
    ['Points Cancelled', sentRows(status('cancelled'), 'Cancelled Time')],
  ];
  return (
    <ReportShell path="/report/point-transfer" title="Point Transfer" fields={['from', 'to', 'member']} values={{ from, to, member }}>
      {sections.map(([title, t], i) => (
        <Section key={title} title={title} count={t.rows.length} open={i === 0}><DataTable {...t} /></Section>
      ))}
    </ReportShell>
  );
}
