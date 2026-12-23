'use client';
import { useState } from 'react';
import ActionForm from './ActionForm';

const UNDER = { AM: ['SM', 'SM'], MASTER: ['AM', 'AM'] };

// Create user. AM goes under an SM, Master under an AM.
// loginIds / password: suggested values made on the server, one login ID per designation.
export default function UserForm({ action, parents, loginIds, password }) {
  const [role, setRole] = useState('SM');
  const under = UNDER[role];
  const choices = under ? parents.filter((p) => p.role === under[0]) : [];
  return (
    <ActionForm action={action} submit="Save" onDone={() => setRole('SM')}>
      <label>Name<input name="name" required maxLength={100} /></label>
      <label>Number<input name="mobile" type="tel" required /></label>
      <label>Address<input name="address" maxLength={300} /></label>
      <label>Designation
        <select name="role" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="SM">SM</option>
          <option value="AM">AM</option>
          <option value="MASTER">Master</option>
        </select>
      </label>
      {under && (
        <label>Under {under[1]}
          <select key={role} name="parent_id" required defaultValue="">
            <option value="" disabled>{choices.length ? `Select ${under[1]}` : `Create an ${under[1]} first`}</option>
            {choices.map((p) => <option key={p.id} value={p.id}>{p.name} – {p.username}</option>)}
          </select>
        </label>
      )}
      <label>Revenue %<input name="rev_percent" type="number" min="0" max="100" step="any" defaultValue="0" /></label>
      <label>Login ID<input key={loginIds[role]} name="username" required maxLength={30} autoComplete="off" defaultValue={loginIds[role]} /></label>
      <label>Password<input key={password} name="password" required maxLength={50} autoComplete="off" defaultValue={password} /></label>
    </ActionForm>
  );
}
