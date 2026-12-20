// Sidebar pages that a staff login can be given. Setting is admin only.
export const PAGES = [
  ['/', 'Dashboard'],
  ['/customers', 'Customer'],
  ['/create-id', 'Create ID'],
  ['/cards', 'Card'],
  ['/transfer', 'Point Transfer'],
  ['/payments', 'Payment In'],
  ['/pending', 'Pending Payments'],
];
export const PAGE_PATHS = PAGES.map(([p]) => p);
export const pageLabel = (path) => PAGES.find(([p]) => p === path)?.[1] ?? path;
