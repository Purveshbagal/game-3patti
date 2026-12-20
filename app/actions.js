'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { get, run, tx, idPoints, newIdUsername } from '@/lib/db';
import { PAGE_PATHS } from '@/lib/access';
import { allowed, createSession, currentUser, destroySession } from '@/lib/auth';
import { cardKey, getDraw, parseCard } from '@/lib/draws';
import { hashPassword, verifyPassword } from '@/lib/password';

class UserError extends Error {}
const fail = (msg) => { throw new UserError(msg); };

const text = (fd, key, label) => {
  const v = String(fd.get(key) ?? '').trim();
  if (label && !v) fail(`${label} is required`);
  if (v.length > 500) fail(`${label || key} is too long`);
  return v;
};
const rowId = (fd, key = 'id', label = 'Record') => {
  const n = Number(fd.get(key));
  if (!Number.isSafeInteger(n) || n <= 0) fail(`${label} is required`);
  return n;
};
const mobileNo = (fd) => {
  const m = text(fd, 'mobile', 'Mobile').replace(/[\s-]/g, '');
  if (!/^\+?\d{10,15}$/.test(m)) fail('Enter a valid mobile number');
  return m;
};

const NO_ACCESS = 'You do not have access to this';

// Checks login and page access, runs the work, and turns expected errors into form messages.
// page: the sidebar path this action belongs to, or 'admin' for admin-only.
async function act(page, success, work) {
  const user = await currentUser();
  if (!user) redirect('/login');
  if (!allowed(user, page)) return { error: NO_ACCESS };
  try {
    work();
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    if (/UNIQUE.*mobile/.test(e.message)) return { error: 'This mobile number already exists' };
    if (/UNIQUE.*username/.test(e.message)) return { error: 'This ID username already exists' };
    if (/FOREIGN KEY/.test(e.message)) return { error: 'Not allowed: linked records exist, or the record was not found' };
    console.error(e);
    return { error: 'Something went wrong. Nothing was saved.' };
  }
  revalidatePath('/', 'layout');
  return { ok: success };
}

/* ---------- Login ---------- */
const attempts = (globalThis.__attempts ??= { count: 0, until: 0 });

export async function login(_, fd) {
  if (Date.now() < attempts.until) return { error: 'Too many wrong attempts. Try again after 1 minute.' };
  const username = String(fd.get('username') ?? '').trim();
  const password = String(fd.get('password') ?? '');
  const admin = get('SELECT * FROM admin WHERE id = 1');
  // Main admin first, then staff logins made in Setting > Give access.
  const staff = username === admin.username ? null : get('SELECT * FROM staff WHERE username = ?', username);
  const ok = staff
    ? verifyPassword(password, staff.password_hash)
    : verifyPassword(password, admin.password_hash) && username === admin.username;
  if (!ok) {
    if (++attempts.count >= 5) {
      attempts.count = 0;
      attempts.until = Date.now() + 60_000;
    }
    return { error: 'Wrong username or password' };
  }
  attempts.count = 0;
  if (staff && !staff.active) return { error: 'This login is blocked' };
  await createSession(staff?.id ?? null);
  redirect(staff ? PAGE_PATHS.find((p) => JSON.parse(staff.perms).includes(p)) ?? '/' : '/');
}

export async function logout() {
  await destroySession();
  redirect('/login');
}

/* ---------- Customers ---------- */
export async function addCustomer(_, fd) {
  return act('/customers', 'Customer added', () =>
    run('INSERT INTO customers (name, mobile, address, city) VALUES (?, ?, ?, ?)',
      text(fd, 'name', 'Name'), mobileNo(fd), text(fd, 'address'), text(fd, 'city')));
}

export async function updateCustomer(_, fd) {
  return act('/customers', 'Customer updated', () =>
    run('UPDATE customers SET name = ?, mobile = ?, address = ?, city = ? WHERE id = ?',
      text(fd, 'name', 'Name'), mobileNo(fd), text(fd, 'address'), text(fd, 'city'), rowId(fd)));
}

export async function deleteCustomer(_, fd) {
  // Removes the customer with all their IDs, point history and payments.
  const result = await act('/customers', 'Customer deleted', () => tx(() => {
    const id = rowId(fd);
    get('SELECT id FROM customers WHERE id = ?', id) ?? fail('Customer not found');
    const mine = 'SELECT id FROM game_ids WHERE customer_id = ?1';
    // Points sent to or received from another customer's ID would change that player's balance.
    if (get(`SELECT 1 AS x FROM player_transfers
      WHERE (from_id IN (${mine}) AND to_id NOT IN (${mine})) OR (to_id IN (${mine}) AND from_id NOT IN (${mine}))`, id)) {
      fail('Cannot delete: this customer has player transfers with other customers');
    }
    run(`DELETE FROM player_transfers WHERE from_id IN (${mine}) OR to_id IN (${mine})`, id);
    run(`DELETE FROM transfers WHERE game_id IN (${mine})`, id);
    run('DELETE FROM game_ids WHERE customer_id = ?', id); // game sessions and rounds go with it
    run('DELETE FROM payments WHERE customer_id = ?', id);
    run('DELETE FROM customers WHERE id = ?', id);
  }));
  if (result.ok) redirect('/customers');
  return result;
}

/* ---------- Game IDs ---------- */
export async function createId(_, fd) {
  return act('/create-id', 'ID created', () =>
    run('INSERT INTO game_ids (customer_id, username, password) VALUES (?, ?, ?)',
      rowId(fd, 'customer_id', 'Customer'), text(fd, 'username') || newIdUsername(), text(fd, 'password', 'ID password')));
}

// Changing the password or blocking an ID logs it out of the game.
export async function changeIdPassword(_, fd) {
  return act('/create-id', 'Password changed', () => tx(() => {
    const id = rowId(fd);
    run('UPDATE game_ids SET password = ? WHERE id = ?', text(fd, 'password', 'Password'), id);
    run('DELETE FROM game_sessions WHERE game_id = ?', id);
  }));
}

export async function toggleId(_, fd) {
  return act('/create-id', '', () => tx(() => {
    const id = rowId(fd);
    run('UPDATE game_ids SET active = 1 - active WHERE id = ?', id);
    run('DELETE FROM game_sessions WHERE game_id = ?', id);
  }));
}

export async function deleteId(_, fd) {
  return act('/create-id', '', () => run('DELETE FROM game_ids WHERE id = ?', rowId(fd)));
}

/* ---------- Point transfer ---------- */
export async function transferPoints(_, fd) {
  return act('/transfer', 'Points transferred', () => tx(() => {
    const gameId = rowId(fd, 'game_id', 'ID');
    const type = fd.get('type');
    const points = Number(fd.get('points'));
    const rate = Number(text(fd, 'rate', 'Rate'));
    if (type !== 'give' && type !== 'take') fail('Select a transfer type');
    if (!Number.isInteger(points) || points <= 0 || points > 1e9) fail('Points must be a whole number above 0');
    if (!Number.isFinite(rate) || rate < 0 || rate > 1e5) fail('Enter a valid rate');
    const id = get('SELECT active FROM game_ids WHERE id = ?', gameId) ?? fail('ID not found');
    if (!id.active) fail('This ID is blocked');
    if (type === 'take' && idPoints(gameId) < points) fail(`Not enough points. Balance: ${idPoints(gameId)}`);
    // 'give' reaches the ID only when the player taps RECEIVE in the game; 'take' is immediate.
    run(`INSERT INTO transfers (game_id, type, points, rate, amount, note, status, done_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, CASE WHEN ?7 = 'received' THEN datetime('now') END)`,
      gameId, type, points, rate, Math.round(points * rate * 100), text(fd, 'note'), type === 'give' ? 'pending' : 'received');
  }));
}

export async function deleteTransfer(_, fd) {
  return act('/transfer', '', () => tx(() => {
    const t = get('SELECT * FROM transfers WHERE id = ?', rowId(fd)) ?? fail('Transfer not found');
    if (t.type === 'give' && t.status === 'received' && idPoints(t.game_id) < t.points) fail('Cannot delete: balance would go below 0');
    run('DELETE FROM transfers WHERE id = ?', t.id);
  }));
}

/* ---------- Payments ---------- */
export async function addPayment(_, fd) {
  return act('/payments', 'Payment saved', () => {
    const amount = Math.round(Number(fd.get('amount')) * 100);
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 1e13) fail('Enter a valid amount');
    run('INSERT INTO payments (customer_id, amount, mode, note) VALUES (?, ?, ?, ?)',
      rowId(fd, 'customer_id', 'Customer'), amount, text(fd, 'mode', 'Mode'), text(fd, 'note'));
  });
}

export async function deletePayment(_, fd) {
  return act('/payments', '', () => run('DELETE FROM payments WHERE id = ?', rowId(fd)));
}

/* ---------- Card (hidden card of a round) ---------- */
// card = 'rank-suit', or empty to let the round draw a random card.
export async function setDrawCard(_, fd) {
  const raw = String(fd.get('card') ?? '');
  return act('/cards', raw ? 'Hidden card set' : 'Set to random', () => tx(() => {
    const d = getDraw(rowId(fd, 'id', 'Round')) ?? fail('Round not found');
    if (d.digit !== null || Date.now() >= d.bet_until) fail('This round is already closed');
    let pick = null;
    if (raw) {
      const card = parseCard(raw) ?? fail('Choose a valid card');
      if (JSON.parse(d.cards).some((c) => c && cardKey(c) === cardKey(card))) fail('This card is already open in this round');
      pick = JSON.stringify(card);
    }
    run('UPDATE draws SET pick = ? WHERE id = ?', pick, d.id);
  }));
}

/* ---------- Settings ---------- */
export async function saveSettings(_, fd) {
  return act('admin', 'Settings saved', () => tx(() => {
    const name = text(fd, 'business_name', 'Business name');
    const rate = Number(text(fd, 'default_rate', 'Default rate'));
    if (!Number.isFinite(rate) || rate < 0 || rate > 1e5) fail('Enter a valid rate');
    run("UPDATE settings SET value = ? WHERE key = 'business_name'", name);
    run("UPDATE settings SET value = ? WHERE key = 'default_rate'", String(rate));
  }));
}

export async function changeLogin(_, fd) {
  const result = await act('admin', 'Login changed', () => tx(() => {
    const admin = get('SELECT * FROM admin WHERE id = 1');
    const next = String(fd.get('new_password') ?? '');
    if (!verifyPassword(String(fd.get('current_password') ?? ''), admin.password_hash)) fail('Current password is wrong');
    if (next.length < 6) fail('New password must be at least 6 characters');
    if (next !== fd.get('confirm_password')) fail('New passwords do not match');
    const username = text(fd, 'username', 'Username');
    if (get('SELECT 1 AS x FROM staff WHERE username = ?', username)) fail('A staff login already uses this username');
    run('UPDATE admin SET username = ?, password_hash = ? WHERE id = 1', username, hashPassword(next));
    run('DELETE FROM sessions WHERE staff_id IS NULL'); // log out every admin device
  }));
  if (result.ok) await createSession(); // keep this one logged in
  return result;
}

/* ---------- Give access (staff logins, admin only) ---------- */
const perms = (fd) => {
  const list = PAGE_PATHS.filter((p) => fd.getAll('perms').includes(p));
  if (!list.length) fail('Select at least one option');
  return JSON.stringify(list);
};
const newPassword = (fd) => {
  const p = String(fd.get('password') ?? '');
  if (p.length < 6) fail('Password must be at least 6 characters');
  if (p.length > 100) fail('Password is too long');
  return p;
};

export async function addStaff(_, fd) {
  return act('admin', 'Access given', () => {
    const username = text(fd, 'username', 'Username');
    if (username.length > 60) fail('Username is too long');
    if (username.toLowerCase() === get('SELECT username FROM admin WHERE id = 1').username.toLowerCase()
      || get('SELECT 1 AS x FROM staff WHERE username = ?', username)) fail('This username already exists');
    run('INSERT INTO staff (username, password_hash, perms) VALUES (?, ?, ?)', username, hashPassword(newPassword(fd)), perms(fd));
  });
}

// Access changes apply on the staff's next click; no need to log them out.
export async function updateStaffAccess(_, fd) {
  return act('admin', 'Access updated', () => run('UPDATE staff SET perms = ? WHERE id = ?', perms(fd), rowId(fd)));
}

export async function changeStaffPassword(_, fd) {
  return act('admin', 'Password changed', () => tx(() => {
    const id = rowId(fd);
    run('UPDATE staff SET password_hash = ? WHERE id = ?', hashPassword(newPassword(fd)), id);
    run('DELETE FROM sessions WHERE staff_id = ?', id);
  }));
}

export async function toggleStaff(_, fd) {
  return act('admin', '', () => tx(() => {
    const id = rowId(fd);
    run('UPDATE staff SET active = 1 - active WHERE id = ?', id);
    run('DELETE FROM sessions WHERE staff_id = ?', id);
  }));
}

export async function deleteStaff(_, fd) {
  return act('admin', '', () => tx(() => {
    const id = rowId(fd);
    run('DELETE FROM sessions WHERE staff_id = ?', id);
    run('DELETE FROM staff WHERE id = ?', id);
  }));
}
