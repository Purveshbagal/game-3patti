import ReportShell from '@/components/ReportShell';
import { day } from '@/components/Summary';
import { Table } from '@/components/Tables';
import { requireAuth } from '@/lib/auth';
import { num, repDate } from '@/lib/format';
import { dailyStatus, todayIST } from '@/lib/reports';

// One day at a glance: transfers by status, withdrawals and the game.
export default async function DailyStatus({ searchParams }) {
  const me = await requireAuth('/report');
  const d = day((await searchParams).day) ?? todayIST();
  const s = await dailyStatus({ userId: me.userId, day: d });
  const g = s.game;
  return (
    <ReportShell path="/report/daily" title="Daily Status" fields={['day']} values={{ day: d }}>
      <h3 className="rep-sub">{repDate(d)}</h3>
      <Table head={['Points', '#Count', '#Points']} empty="">
        {s.rows.map((r) => <tr key={r.label}><td>{r.label}</td><td className="r">{num(r.count)}</td><td className="r">{num(r.points)}</td></tr>)}
      </Table>
      <h3 className="rep-sub">Game</h3>
      <Table head={['Total Bet', '#Total Win', '#Profit', '#Rev %', '#Revenue']} empty="">
        {[<tr key="g"><td className="r">{num(g.bet)}</td><td className="r">{num(g.win)}</td><td className="r">{num(g.profit)}</td>
          <td className="r">{g.rate}</td><td className="r"><strong>{num(g.revenue)}</strong></td></tr>]}
      </Table>
    </ReportShell>
  );
}
