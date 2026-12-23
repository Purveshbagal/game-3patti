import DataTable from '@/components/DataTable';
import ReportShell, { Section } from '@/components/ReportShell';
import { day } from '@/components/Summary';
import { requireAuth } from '@/lib/auth';
import { addDays, gamingByMember, givenTransfers, revenueWeeks, todayIST, weekStart, withdrawalsReceived } from '@/lib/reports';
import { gamingRows, receivedRows, revenueRows, sentRows } from '@/lib/reportRows';

// Everything for one week (Monday to Sunday by default) in one place.
export default async function WeeklyReport({ searchParams }) {
  const me = await requireAuth('/report');
  const sp = await searchParams;
  const from = day(sp.from) ?? weekStart(todayIST());
  const to = day(sp.to) ?? addDays(from, 6);
  const q = { userId: me.userId, from, to };
  const given = await givenTransfers(q);
  const status = (...s) => given.filter((t) => s.includes(t.status));
  const sections = [
    ['Point Transferred', sentRows(status('pending', 'received'))],
    ['Point Received', receivedRows(await withdrawalsReceived(q))],
    ['Point Reject', sentRows(status('rejected'), 'Rejected Time')],
    ['Point Cancel', sentRows(status('cancelled'), 'Cancelled Time')],
    ['Gaming Report', gamingRows(await gamingByMember(q))],
    ['Revenue Report', revenueRows(await revenueWeeks(q))],
  ];
  return (
    <ReportShell path="/report/weekly" title="Weekly Details Report" fields={['from', 'to']} values={{ from, to }} button="Search">
      {sections.map(([title, t]) => (
        <Section key={title} title={title} count={t.rows.length}><DataTable {...t} /></Section>
      ))}
    </ReportShell>
  );
}
