'use client';
import { useEffect, useRef, useState } from 'react';
import { num } from '@/lib/format';

// Dropdown of IDs with a search box. Sends the picked ID as game_id.
export default function IdPicker({ ids }) {
  const ref = useRef(null);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState(null);
  // Search by ID, or by who holds it when the list has that (admin's list).
  const list = ids.filter((g) => `${g.username} ${g.customer ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()));

  // The form clears itself after saving; close when clicking outside.
  useEffect(() => {
    const form = ref.current.closest('form');
    const onReset = () => { setPicked(null); setQ(''); };
    const onClick = (e) => { if (!ref.current.contains(e.target)) ref.current.open = false; };
    form?.addEventListener('reset', onReset);
    document.addEventListener('click', onClick);
    return () => {
      form?.removeEventListener('reset', onReset);
      document.removeEventListener('click', onClick);
    };
  }, []);

  function choose(g) {
    setPicked(g);
    setQ('');
    ref.current.open = false;
  }

  return (
    <details ref={ref} className="multi" onToggle={(e) => e.currentTarget.open && e.currentTarget.querySelector('input[type=search]')?.focus()}>
      <summary className={picked ? '' : 'placeholder'}>{picked ? `${picked.username} (${num(picked.points)} pts)` : 'Select ID'}</summary>
      <div className="multi-list">
        <div className="multi-tools">
          <input type="search" placeholder={ids.some((g) => g.customer) ? 'Search ID or name' : 'Search ID'} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search ID"
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (list[0]) choose(list[0]); } }} />
        </div>
        {list.slice(0, 200).map((g) => (
          <button type="button" key={g.id} className={`option${picked?.id === g.id ? ' on' : ''}`} onClick={() => choose(g)}>
            <span>{g.username}{g.customer && <small> {g.customer}</small>}</span><small>{num(g.points)} pts{g.pending > 0 ? ` · ${num(g.pending)} not received` : ''}</small>
          </button>
        ))}
        {!list.length && <p className="muted none">No ID found</p>}
      </div>
      <input type="hidden" name="game_id" value={picked?.id ?? ''} />
    </details>
  );
}
