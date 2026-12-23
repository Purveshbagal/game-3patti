'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ROLE_LABEL } from '@/lib/access';
import Logo from './Logo';

const LABELS = {
  '/': 'Dashboard',
  '/users': 'User',
  '/create-id': 'Create ID',
  '/id-transfer': 'ID Transfer',
  '/ids': 'ID',
  '/cards': 'Card',
  '/transfer': 'Point Transfer',
  '/point-transfer': 'Point Transfer',
  '/collection': 'Collection',
  '/withdrawal': 'Withdrawal',
  '/payments': 'Payment In',
  '/pending': 'Pending Payments',
  '/change-password': 'Change Password',
  '/report': 'Report',
  '/settings': 'Setting',
};

const ADMIN_ORDER = ['/', '/users', '/create-id', '/id-transfer', '/ids', '/cards', '/transfer',
  '/collection', '/withdrawal', '/report', '/payments', '/pending', '/settings'];

// Header with logo and welcome note, then the menu as rows of links (the open page
// is the highlighted tab), the page, and a footer.
// allowed: the pages this login may open. SM / AM / Master get them in their own order.
// badges: { href: count }; blink: hrefs whose badge should blink.
export default function Shell({ name, user, role, admin, allowed, badges = {}, blink = [], logout, children }) {
  const path = usePathname();
  const isActive = (href) => (href === '/' ? path === '/' : path.startsWith(href));
  const label = (href) => (href === '/id-transfer' && role === 'ADMIN' ? 'Transfer ID' : LABELS[href]);
  const links = (role === 'ADMIN' ? ADMIN_ORDER : allowed)
    .filter((href) => (href === '/settings' ? admin : allowed.includes(href)));

  return (
    <div className="g-shell">
      <header className="g-head">
        <div className="g-welcome">
          Welcome <i>{user}</i>
          <small>{admin ? 'Administrator' : role === 'ADMIN' ? 'Staff' : ROLE_LABEL[role]}</small>
        </div>
        <div className="g-brand"><Logo /><span>{name}</span></div>
      </header>

      <nav className="g-menu" aria-label="Menu">
        {links.map((href) => {
          const active = isActive(href);
          return (
            <Link key={href} href={href} className={active ? 'on' : ''} aria-current={active ? 'page' : undefined}>
              {label(href)}
              {badges[href] > 0 && <span className={`badge${blink.includes(href) ? ' blink' : ''}`}>{badges[href]}</span>}
            </Link>
          );
        })}
        <form action={logout}><button className="g-logout">LogOut</button></form>
      </nav>

      <main className="g-content">{children}</main>

      <footer className="g-foot">
        <span>All rights reserved ©</span>
        <span suppressHydrationWarning>Copyright {new Date().getFullYear()}.</span>
      </footer>
    </div>
  );
}
