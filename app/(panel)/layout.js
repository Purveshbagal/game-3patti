import Shell from '@/components/Shell';
import { requireAuth } from '@/lib/auth';
import { getSettings, listCustomers } from '@/lib/db';
import { logout } from '../actions';

export default async function PanelLayout({ children }) {
  const me = await requireAuth();
  return (
    <Shell
      name={(await getSettings()).business_name}
      user={me.username}
      admin={me.admin}
      allowed={me.perms}
      pending={(await listCustomers()).filter((c) => c.due > 0).length}
      logout={logout}
    >
      {children}
    </Shell>
  );
}
