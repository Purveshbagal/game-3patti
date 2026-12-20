'use client';
import { useState } from 'react';
import ActionForm from './ActionForm';
import { money, num } from '@/lib/format';

export default function TransferForm({ action, ids, defaultRate }) {
  const [amount, setAmount] = useState(0);
  const update = (e) => {
    const f = e.target.form;
    setAmount(Math.round(Number(f.points.value) * Number(f.rate.value) * 100) || 0);
  };
  return (
    <ActionForm action={action} submit="Transfer" onDone={() => setAmount(0)}>
      <label>ID
        <select name="game_id" required defaultValue="">
          <option value="" disabled>Select ID</option>
          {ids.map((g) => <option key={g.id} value={g.id}>{g.username} – {g.customer} ({num(g.points)} pts{g.pending > 0 ? `, ${num(g.pending)} not received` : ''})</option>)}
        </select>
      </label>
      <label>Type
        <select name="type" defaultValue="give">
          <option value="give">Give points (to customer)</option>
          <option value="take">Take back points (from customer)</option>
        </select>
      </label>
      <label>Points<input name="points" type="number" min="1" step="1" required onInput={update} /></label>
      <label>Rate (₹ per point)<input name="rate" type="number" min="0" step="any" required defaultValue={defaultRate} onInput={update} /></label>
      <label>Note<input name="note" maxLength={500} /></label>
      <p className="total">Amount <strong>{money(amount)}</strong></p>
    </ActionForm>
  );
}
