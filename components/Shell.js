'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Icon } from './icons';

const GROUPS = [
  ['Main', [['/', 'Dashboard', 'dashboard'], ['/customers', 'Customer', 'users'], ['/create-id', 'Create ID', 'id'], ['/cards', 'Card', 'cards']]],
  ['Transactions', [['/transfer', 'Point Transfer', 'transfer'], ['/payments', 'Payment In', 'payin'], ['/pending', 'Pending Payments', 'clock']]],
  ['System', [['/settings', 'Setting', 'settings']]],
];

export default function Shell({ name, user, admin, allowed, pending, logout, children }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);

  const isActive = (href) => (href === '/' ? path === '/' : path.startsWith(href));
  // Staff logins only see the pages they were given; Setting is admin only.
  const groups = GROUPS
    .map(([title, links]) => [title, links.filter(([href]) => (href === '/settings' ? admin : allowed.includes(href)))])
    .filter(([, links]) => links.length);
  const current = groups.flatMap((g) => g[1]).find(([href]) => isActive(href));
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
            {links.map(([href, label, icon]) => {
              const active = isActive(href);
              return (
                <Link key={href} href={href} className={active ? 'active' : ''} aria-current={active ? 'page' : undefined}>
                  <Icon name={icon} />
                  {label}
                  {href === '/pending' && pending > 0 && <span className="badge">{pending}</span>}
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
          <div className="crumb">Admin Panel<span>/</span><b>{current?.[1]}</b></div>
          <div className="top-right">
            <span className="today" suppressHydrationWarning><Icon name="calendar" />{today}</span>
            <div className="user">
              <span className="avatar">{user.charAt(0).toUpperCase()}</span>
              <div><b>{user}</b><small>{admin ? 'Administrator' : 'Staff'}</small></div>
            </div>
          </div>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
