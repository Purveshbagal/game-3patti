import Link from 'next/link';

export const REPORTS = [
  ['/report', 'Summary'],
  ['/report/revenue', 'Revenue'],
  ['/report/point-transfer', 'Point Transfer'],
  ['/report/daily', 'Daily Status'],
  ['/report/weekly', 'Weekly Details'],
  ['/report/draws', 'Draw Details'],
];

// Report page: sub-menu, then one panel with the title, the filter form and the results.
// fields: which inputs the filter has ('from', 'to', 'member', 'day'); values: their current values.
export default function ReportShell({ path, title, extra, fields = [], values = {}, button = 'Show Details', children }) {
  const input = (name, label, type = 'date') => fields.includes(name) && (
    <label key={name}>{label}<input type={type} name={name} defaultValue={values[name] ?? ''} placeholder={type === 'text' ? 'Game ID' : undefined} /></label>
  );
  return (
    <>
      <nav className="rep-nav" aria-label="Reports">
        {REPORTS.map(([href, label]) => <Link key={href} href={href} className={href === path ? 'on' : ''}>{label}</Link>)}
      </nav>
      <section className="card rep">
        <div className="bar"><h2>{title}</h2>{extra}</div>
        {fields.length > 0 && (
          <form className="rep-form">
            {input('day', 'Select Date :')}
            {input('from', 'From Date :')}
            {input('to', 'To Date :')}
            {input('member', 'Member ID :', 'text')}
            <button className="btn">{button}</button>
          </form>
        )}
        {children}
      </section>
    </>
  );
}

// Collapsible section, like the report's Point Transferred / Points Received rows.
export function Section({ title, count, open, children }) {
  return (
    <details className="acc" open={open}>
      <summary>{title}{count !== undefined && <small>{count}</small>}</summary>
      <div className="acc-body">{children}</div>
    </details>
  );
}
