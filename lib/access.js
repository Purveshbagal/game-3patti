// Admin side sidebar pages. A staff login can be given some of them; Setting is admin only.
export const PAGES = [
  ['/', 'Dashboard'],
  ['/users', 'User'],
  ['/create-id', 'Create ID'],
  ['/id-transfer', 'Transfer ID'],
  ['/ids', 'ID'],
  ['/cards', 'Card'],
  ['/transfer', 'Point Transfer'],
  ['/collection', 'Collection'],
  ['/withdrawal', 'Withdrawal'],
  ['/report', 'Report'],
  ['/payments', 'Payment In'],
  ['/pending', 'Pending Payments'],
];
export const PAGE_PATHS = PAGES.map(([p]) => p);
export const pageLabel = (path) => PAGES.find(([p]) => p === path)?.[1] ?? path;

// Panel users' sidebars, in this order. AM is the same as SM without Change Password.
const SM = ['/', '/users', '/ids', '/id-transfer', '/collection', '/withdrawal', '/point-transfer', '/change-password', '/report'];
export const ROLE_PAGES = {
  SM,
  AM: SM.filter((p) => p !== '/change-password'),
  MASTER: ['/', '/ids', '/point-transfer', '/collection', '/withdrawal', '/report'],
};

export const ROLE_LABEL = { ADMIN: 'Admin', SM: 'SM', AM: 'AM', MASTER: 'Master' };
