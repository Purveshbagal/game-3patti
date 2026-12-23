'use client';
import { useEffect, useRef, useState } from 'react';
import { ROLE_LABEL } from '@/lib/access';

// Admin's Transfer ID: pick a designation, then any user of it. Sends "to_user".
export default function RecipientSelect({ users }) {
  const ref = useRef(null);
  const [role, setRole] = useState('SM');
  const list = users.filter((u) => u.role === role);

  // The form clears itself after sending: go back to SM.
  useEffect(() => {
    const form = ref.current.closest('form');
    const onReset = () => setRole('SM');
    form?.addEventListener('reset', onReset);
    return () => form?.removeEventListener('reset', onReset);
  }, []);

  return (
    <>
      <label ref={ref}>Designation
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          {['SM', 'AM', 'MASTER'].map((r) => (
            <option key={r} value={r}>{ROLE_LABEL[r]} ({users.filter((u) => u.role === r).length})</option>
          ))}
        </select>
      </label>
      <label>{ROLE_LABEL[role]}
        <select key={role} name="to_user" required defaultValue="">
          <option value="" disabled>{list.length ? `Select ${ROLE_LABEL[role]}` : `No active ${ROLE_LABEL[role]}`}</option>
          {list.map((u) => <option key={u.id} value={u.id}>{u.name} – {u.username}</option>)}
        </select>
      </label>
    </>
  );
}
