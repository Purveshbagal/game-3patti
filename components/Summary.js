import { Icon } from './icons';

// A 'YYYY-MM-DD' date from the URL, or null.
export const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) ? String(v) : null);
export const periodLabel = (from, to) => (from || to ? `${from ?? 'start'} to ${to ?? 'today'}` : 'All time');

export function Tile({ label, value, sub, icon, tone = '' }) {
  return (
    <div className="tile">
      <span className={`tile-icon ${tone}`}><Icon name={icon} /></span>
      <div><span className="tile-label">{label}</span><strong>{value}</strong><small>{sub}</small></div>
    </div>
  );
}

// From / to date filter; submits as ?from=&to=.
export function Dates({ from, to }) {
  return (
    <form className="search dates">
      <input type="date" name="from" defaultValue={from ?? ''} aria-label="From date" />
      <input type="date" name="to" defaultValue={to ?? ''} aria-label="To date" />
      <button className="btn ghost">Show</button>
    </form>
  );
}
