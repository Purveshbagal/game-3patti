'use client';
import { useState, useTransition } from 'react';

// Active / Inactive picker that saves as soon as it changes.
export default function StatusSelect({ action, id, active }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  function change(e) {
    const fd = new FormData();
    fd.set('id', id);
    fd.set('active', e.target.value);
    start(async () => setError((await action(null, fd))?.error ?? ''));
  }
  return (
    <>
      <select className={`status ${active ? 'good' : 'bad'}`} value={active ? '1' : '0'} disabled={pending} onChange={change} aria-label="Status">
        <option value="1">Active</option>
        <option value="0">Inactive</option>
      </select>
      {error && <small className="msg error">{error}</small>}
    </>
  );
}
