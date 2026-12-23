import DataTable from '@/components/DataTable';
import ReportShell from '@/components/ReportShell';
import { day } from '@/components/Summary';
import { requireAuth } from '@/lib/auth';
import { addDays, revPercent, revenueWeeks, todayIST, weekStart } from '@/lib/reports';
import { revenueRows } from '@/lib/reportRows';

// Week by week: game profit of the IDs under this login and its share (Rev %). Default: last 8 weeks.
export default async function RevenueReport({ searchParams }) {
  const me = await requireAuth('/report');
  const sp = await searchParams;
  const to = day(sp.to) ?? todayIST();
  const from = day(sp.from) ?? addDays(weekStart(to), -49);
  const rate = await revPercent(me.userId);
  return (
    <ReportShell path="/report/revenue" title="Revenue" fields={['from', 'to']} values={{ from, to }} button="Search"
      extra={<span className="rep-note">Rev %: {rate}</span>}>
      <DataTable {...revenueRows(await revenueWeeks({ userId: me.userId, from, to }))} />
    </ReportShell>
  );
}
