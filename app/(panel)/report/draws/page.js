import DataTable from '@/components/DataTable';
import ReportShell from '@/components/ReportShell';
import { day } from '@/components/Summary';
import { requireAuth } from '@/lib/auth';
import { num, repDate } from '@/lib/format';
import { drawsOn, todayIST } from '@/lib/reports';

// Closed rounds of a day: winning number and time, with the bet and win of this login's IDs.
export default async function DrawDetails({ searchParams }) {
  const me = await requireAuth('/report');
  const d = day((await searchParams).day) ?? todayIST();
  const rows = (await drawsOn({ userId: me.userId, day: d })).map((r) => ({
    id: r.id, digit: r.digit, at: repDate(r.at), bet: num(r.bet), win: num(r.win),
  }));
  return (
    <ReportShell path="/report/draws" title="Draw Details" fields={['day']} values={{ day: d }}>
      <DataTable columns={[['Winning No.', 'digit', 'r'], ['Draw Time', 'at'], ['Bet', 'bet', 'r'], ['Win', 'win', 'r']]} rows={rows} />
    </ReportShell>
  );
}
