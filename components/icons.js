const PATHS = {
  dashboard: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  id: 'M3 5h18v14H3zM7 15h4M7 11h2M15 9a2 2 0 1 0 0 4 2 2 0 0 0 0-4',
  transfer: 'M17 3l4 4-4 4M21 7H3M7 21l-4-4 4-4M3 17h18',
  payin: 'M12 3v12M7 10l5 5 5-5M4 21h16',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3 2',
  settings: 'M4 6h10M18 6h2M4 12h2M10 12h10M4 18h8M16 18h4M16 4v4M8 10v4M14 16v4',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  menu: 'M4 6h16M4 12h16M4 18h16',
  calendar: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4',
  shield: 'M12 2.5l8 3v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6zM8.5 12l2.5 2.5 4.5-5',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0',
  cards: 'M4 7.5l7-2 3.5 12.5-7 2zM14.5 4.5l5 1.5-3 11M9 11.5l1 1.5',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4M12 15v2',
  list: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  send: 'M22 2L11 13M22 2l-7 20-4-9-9-4z',
  wallet: 'M3 7h18v13H3zM3 7l3-4h12l3 4M16 13.5h2',
  withdraw: 'M12 21V9M7 14l5-5 5 5M4 3h16',
  report: 'M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h8M9 9h2',
};

export function Icon({ name, className = 'i' }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path d={PATHS[name]} />
    </svg>
  );
}
