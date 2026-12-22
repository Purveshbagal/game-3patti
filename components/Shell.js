'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ROLE_LABEL } from '@/lib/access';
import { Icon } from './icons';

const ITEMS = {
  '/': ['Dashboard', 'dashboard'],
  '/users': ['User', 'users'],
  '/create-id': ['Create ID', 'id'],
  '/id-transfer': ['ID Transfer', 'send'],
  '/ids': ['ID', 'list'],
  '/cards': ['Card', 'cards'],
  '/transfer': ['Point Transfer', 'transfer'],
  '/point-transfer': ['Point Transfer', 'transfer'],
  '/collection': ['Collection', 'wallet'],
  '/withdrawal': ['Withdrawal', 'withdraw'],
  '/payments': ['Payment In', 'payin'],
  '/pending': ['Pending Payments', 'clock'],
  '/change-password': ['Change Password', 'lock'],
  '/report': ['Report', 'report'],
  '/settings': ['Setting', 'settings'],
};

const ADMIN_GROUPS = [
  ['Main', ['/', '/users', '/create-id', '/id-transfer', '/ids', '/cards']],
  ['Transactions', ['/transfer', '/collection', '/withdrawal', '/report', '/payments', '/pending']],
  ['System', ['/settings']],
];

// allowed: the pages this login may open. SM / AM / Master get one list in their own order.
// badges: { href: count }; blink: hrefs whose badge should blink.
export default function Shell({ name, user, role, admin, allowed, badges = {}, blink = [], logout, children }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);

  const isActive = (href) => (href === '/' ? path === '/' : path.startsWith(href));
  const label = (href) => (href === '/id-transfer' && role === 'ADMIN' ? 'Transfer ID' : ITEMS[href][0]);
  const groups = (role === 'ADMIN' ? ADMIN_GROUPS : [['Menu', allowed]])
    .map(([title, links]) => [title, links.filter((href) => (href === '/settings' ? admin : allowed.includes(href)))])
    .filter(([, links]) => links.length);
  const current = groups.flatMap((g) => g[1]).find(isActive);
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

  return (
    <div className="shell">
      <aside className={`sidebar${open ? ' open' : ''}`}>
        <div className="brand">
          <span className="logo"><Icon name="shield" /></span>
          <span>{name}</span>
        </div>
        {groups.map(([title, links]) => (
          <nav key={title} className="nav-group" aria-label={title}>
            <div className="nav-title">{title}</div>
            {links.map((href) => {
              const active = isActive(href);
              return (
                <Link key={href} href={href} className={active ? 'active' : ''} aria-current={active ? 'page' : undefined}>
                  <Icon name={ITEMS[href][1]} />
                  {label(href)}
                  {badges[href] > 0 && <span className={`badge${blink.includes(href) ? ' blink' : ''}`}>{badges[href]}</span>}
                </Link>
              );
            })}
          </nav>
        ))}
        <form action={logout} className="side-foot">
          <button className="logout"><Icon name="logout" />Logout</button>
        </form>
      </aside>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}

      <div className="main">
        <header className="topbar">
          <button type="button" className="menu" aria-label="Open menu" onClick={() => setOpen(true)}><Icon name="menu" /></button>
          <div className="crumb">{ROLE_LABEL[role]} Panel<span>/</span><b>{current && label(current)}</b></div>
          <div className="top-right">
            <span className="today" suppressHydrationWarning><Icon name="calendar" />{today}</span>
            <div className="user">
              <span className="avatar">{user.charAt(0).toUpperCase()}</span>
              <div><b>{user}</b><small>{admin ? 'Administrator' : role === 'ADMIN' ? 'Staff' : ROLE_LABEL[role]}</small></div>
            </div>
          </div>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
