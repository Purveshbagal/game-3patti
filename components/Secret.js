'use client';
import { useState } from 'react';

export default function Secret({ value }) {
  const [show, setShow] = useState(false);
  return (
    <span className="secret">
      <code>{show ? value : '••••••'}</code>
      <button type="button" className="link" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
    </span>
  );
}
