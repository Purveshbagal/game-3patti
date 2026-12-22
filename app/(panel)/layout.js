import Shell from '@/components/Shell';
import { requireAuth } from '@/lib/auth';
import { getSettings, listCustomers } from '@/lib/db';
import { receivedBatches } from '@/lib/users';
import { logout } from '../actions';

export default async function PanelLayout({ children }) {
  const me = await requireAuth();
  const badges = {};
  if (me.perms.includes('/pending')) badges['/pending'] = (await listCustomers()).filter((c) => c.due > 0).length;
  // IDs sent to this user and not collected yet: blinking count on ID.
  if (me.userId) badges['/ids'] = (await receivedBatches(me.userId, 'pending')).reduce((a, b) => a + b.qty, 0);
  return (
    <Shell
      name={(await getSettings()).business_name}
      user={me.name}
      role={me.role}
      admin={me.admin}
      allowed={me.perms}
      badges={badges}
      blink={['/ids']}
      logout={logout}
    >
      {children}
    </Shell>
  );
}
