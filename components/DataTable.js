'use client';
import { useState } from 'react';

const SIZES = [10, 25, 50, 100];

// Table with Sr. No., an optional Total row and paging (« ‹ page / pages Go › », records per page).
// columns: [label, key, 'r' for right-aligned]; rows: plain objects; total: { key: value }.
export default function DataTable({ columns, rows, total, empty = 'No Record Found', size: first = 10 }) {
  const [size, setSize] = useState(first);
  const [page, setPage] = useState(1);
  const [typed, setTyped] = useState('1');
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const go = (n) => {
    const p = Math.min(pages, Math.max(1, Number(n) || 1));
    setPage(p);
    setTyped(String(p));
  };
  if (!rows.length) return <p className="none">{empty}</p>;
  const start = (page - 1) * size;
  return (
    <div className="dt">
      <div className="table-wrap">
        <table>
          <thead><tr><th className="r">Sr. No.</th>{columns.map(([label, , align]) => <th key={label} className={align ?? ''}>{label}</th>)}</tr></thead>
          <tbody>
            {rows.slice(start, start + size).map((row, i) => (
              <tr key={row.id ?? start + i}>
                <td className="r">{start + i + 1}</td>
                {columns.map(([label, key, align]) => <td key={label} className={align ?? ''}>{row[key]}</td>)}
              </tr>
            ))}
            {total && (
              <tr className="total-row">
                <td>Total</td>
                {columns.map(([label, key, align]) => <td key={label} className={align ?? ''}>{total[key] ?? ''}</td>)}
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="pager">
        <button type="button" className="btn small" onClick={() => go(1)} disabled={page === 1} aria-label="First page">«</button>
        <button type="button" className="btn small" onClick={() => go(page - 1)} disabled={page === 1} aria-label="Previous page">‹</button>
        <span className="pager-go">
          <input value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go(typed)} inputMode="numeric" aria-label="Page" />
          <span>/ {pages}</span>
          <button type="button" className="btn small" onClick={() => go(typed)}>Go</button>
        </span>
        <select value={size} onChange={(e) => { setSize(Number(e.target.value)); setPage(1); setTyped('1'); }} aria-label="Records per page">
          {SIZES.map((n) => <option key={n} value={n}>{n} Records</option>)}
        </select>
        <button type="button" className="btn small" onClick={() => go(page + 1)} disabled={page === pages} aria-label="Next page">›</button>
        <button type="button" className="btn small" onClick={() => go(pages)} disabled={page === pages} aria-label="Last page">»</button>
      </div>
    </div>
  );
}
