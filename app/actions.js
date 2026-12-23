'use server';

import { randomInt } from 'node:crypto';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { all, batch, get, getSettings, run, tx, idPoints, newIdUsernames } from '@/lib/db';
import { PAGE_PATHS, ROLE_LABEL } from '@/lib/access';
import { allowed, createSession, currentUser, destroySession } from '@/lib/auth';
import { cardKey, getDraw, parseCard } from '@/lib/draws';
import { hashPassword, samePassword, verifyPassword } from '@/lib/password';
import { CHILD, PARENT, availableIds } from '@/lib/users';
import { checkCaptcha, newCaptcha } from '@/lib/captcha';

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
// work gets the logged in user.
async function act(page, success, work) {
  const user = await currentUser();
  if (!user) redirect('/login');
  if (!allowed(user, page)) return { error: NO_ACCESS };
  try {
    await work(user);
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

// Every failed try returns a new captcha with the error.
export async function login(_, fd) {
  const failed = async (error) => ({ error, captcha: await newCaptcha() });
  if (Date.now() < attempts.until) return failed('Too many wrong attempts. Try again after 1 minute.');
  const wrongCaptcha = await checkCaptcha(fd.get('captcha_token'), fd.get('captcha'));
  if (wrongCaptcha) return failed(wrongCaptcha);
  const username = String(fd.get('username') ?? '').trim();
  const password = String(fd.get('password') ?? '');
  const admin = await get('SELECT * FROM admin WHERE id = 1');
  // Main admin first, then staff logins made in Setting > Give access, then SM / AM / Master users.
  const staff = username === admin.username ? null : await get('SELECT * FROM staff WHERE username = ?', username);
  const user = username === admin.username || staff ? null : await get('SELECT * FROM users WHERE username = ?', username);
  const ok = staff ? verifyPassword(password, staff.password_hash)
    : user ? samePassword(password, user.password)
    : verifyPassword(password, admin.password_hash) && username === admin.username;
  if (!ok) {
    if (++attempts.count >= 5) {
      attempts.count = 0;
      attempts.until = Date.now() + 60_000;
    }
    return failed('Wrong username or password');
  }
  attempts.count = 0;
  if (staff && !staff.active) return failed('This login is blocked');
  if (user && !user.active) return failed('This login is inactive. Contact admin.');
  await createSession({ staffId: staff?.id, userId: user?.id });
  redirect(staff ? PAGE_PATHS.find((p) => JSON.parse(staff.perms).includes(p)) ?? '/' : '/');
}

// New captcha picture for the login page's refresh button.
export async function refreshCaptcha() {
  return newCaptcha();
}

export async function logout() {
  await destroySession();
  redirect('/login');
}

/* ---------- Game IDs ---------- */
// Makes count IDs with random usernames and passwords. They stay with the admin until sent.
export async function generateIds(_, fd) {
  const count = Number(fd.get('count'));
  return act('/create-id', `${count} IDs created`, async () => {
    if (!Number.isInteger(count) || count < 1 || count > 500) fail('No. of IDs must be from 1 to 500');
    const names = await newIdUsernames(count);
    await batch(names.map((name) => [
      'INSERT INTO game_ids (username, password) VALUES (?, ?)', name, String(randomInt(0, 1_000_000)).padStart(6, '0'),
    ]));
  });
}

// Changing the password or blocking an ID logs it out of the game.
export async function changeIdPassword(_, fd) {
  return act('/create-id', 'Password changed', () => {
    const id = rowId(fd);
    return batch([
      ['UPDATE game_ids SET password = ? WHERE id = ?', text(fd, 'password', 'Password'), id],
      ['DELETE FROM game_sessions WHERE game_id = ?', id],
    ]);
  });
}

export async function toggleId(_, fd) {
  return act('/create-id', '', () => {
    const id = rowId(fd);
    return batch([
      ['UPDATE game_ids SET active = 1 - active WHERE id = ?', id],
      ['DELETE FROM game_sessions WHERE game_id = ?', id],
    ]);
  });
}

export async function deleteId(_, fd) {
  // An ID with point history cannot be deleted (it would change balances and dues).
  return act('/create-id', '', () => tx(async () => {
    const id = rowId(fd);
    if (await get(`SELECT 1 AS x FROM transfers WHERE game_id = ?1
      UNION ALL SELECT 1 FROM player_transfers WHERE from_id = ?1 OR to_id = ?1
      UNION ALL SELECT 1 FROM id_transfer_items WHERE game_id = ?1 LIMIT 1`, id)) {
      fail('Not allowed: linked records exist, or the record was not found');
    }
    await batch([
      ['DELETE FROM game_sessions WHERE game_id = ?', id],
      ['DELETE FROM game_rounds WHERE game_id = ?', id],
      ['DELETE FROM game_ids WHERE id = ?', id],
    ]);
  }));
}

/* ---------- Point transfer ---------- */
export async function transferPoints(_, fd) {
  return act('/transfer', 'Points transferred', () => tx(async () => {
    const gameId = rowId(fd, 'game_id', 'ID');
    const type = fd.get('type');
    const points = Number(fd.get('points'));
    const rate = Number(text(fd, 'rate', 'Rate'));
    if (type !== 'give' && type !== 'take') fail('Select a transfer type');
    if (!Number.isInteger(points) || points <= 0 || points > 1e9) fail('Points must be a whole number above 0');
    if (!Number.isFinite(rate) || rate < 0 || rate > 1e5) fail('Enter a valid rate');
    const id = (await get('SELECT active FROM game_ids WHERE id = ?', gameId)) ?? fail('ID not found');
    if (!id.active) fail('This ID is blocked');
    const balance = type === 'take' ? await idPoints(gameId) : 0;
    if (type === 'take' && balance < points) fail(`Not enough points. Balance: ${balance}`);
    // 'give' reaches the ID only when the player taps RECEIVE in the game; 'take' is immediate.
    await run(`INSERT INTO transfers (game_id, type, points, rate, amount, note, status, done_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, CASE WHEN ?7 = 'received' THEN datetime('now') END)`,
      gameId, type, points, rate, Math.round(points * rate * 100), text(fd, 'note'), type === 'give' ? 'pending' : 'received');
  }));
}

export async function deleteTransfer(_, fd) {
  return act('/transfer', '', () => tx(async () => {
    const t = (await get('SELECT * FROM transfers WHERE id = ?', rowId(fd))) ?? fail('Transfer not found');
    if (t.type === 'give' && t.status === 'received' && await idPoints(t.game_id) < t.points) fail('Cannot delete: balance would go below 0');
    await run('DELETE FROM transfers WHERE id = ?', t.id);
  }));
}

/* ---------- Payments ---------- */
export async function addPayment(_, fd) {
  return act('/payments', 'Payment saved', async () => {
    const amount = Math.round(Number(fd.get('amount')) * 100);
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 1e13) fail('Enter a valid amount');
    const customerId = rowId(fd, 'customer_id', 'Customer');
    const mode = text(fd, 'mode', 'Mode');
    (await get('SELECT 1 AS x FROM customers WHERE id = ?', customerId)) ?? fail('Customer not found');
    await run('INSERT INTO payments (customer_id, amount, mode, note) VALUES (?, ?, ?, ?)', customerId, amount, mode, text(fd, 'note'));
  });
}

export async function deletePayment(_, fd) {
  return act('/payments', '', () => run('DELETE FROM payments WHERE id = ?', rowId(fd)));
}

/* ---------- Card (hidden card of a round) ---------- */
// card = 'rank-suit', or empty to let the round draw a random card.
export async function setDrawCard(_, fd) {
  const raw = String(fd.get('card') ?? '');
  return act('/cards', raw ? 'Hidden card set' : 'Set to random', () => tx(async () => {
    const d = (await getDraw(rowId(fd, 'id', 'Round'))) ?? fail('Round not found');
    if (d.digit !== null || Date.now() >= d.bet_until) fail('This round is already closed');
    let pick = null;
    if (raw) {
      const card = parseCard(raw) ?? fail('Choose a valid card');
      if (JSON.parse(d.cards).some((c) => c && cardKey(c) === cardKey(card))) fail('This card is already open in this round');
      pick = JSON.stringify(card);
    }
    await run('UPDATE draws SET pick = ? WHERE id = ?', pick, d.id);
  }));
}

/* ---------- Settings ---------- */
export async function saveSettings(_, fd) {
  return act('admin', 'Settings saved', () => {
    const name = text(fd, 'business_name', 'Business name');
    const rate = Number(text(fd, 'default_rate', 'Default rate'));
    if (!Number.isFinite(rate) || rate < 0 || rate > 1e5) fail('Enter a valid rate');
    return batch([
      ["UPDATE settings SET value = ? WHERE key = 'business_name'", name],
      ["UPDATE settings SET value = ? WHERE key = 'default_rate'", String(rate)],
    ]);
  });
}

export async function changeLogin(_, fd) {
  const result = await act('admin', 'Login changed', () => tx(async () => {
    const admin = await get('SELECT * FROM admin WHERE id = 1');
    const next = String(fd.get('new_password') ?? '');
    if (!verifyPassword(String(fd.get('current_password') ?? ''), admin.password_hash)) fail('Current password is wrong');
    if (next.length < 6) fail('New password must be at least 6 characters');
    if (next !== fd.get('confirm_password')) fail('New passwords do not match');
    const username = text(fd, 'username', 'Username');
    if (await get('SELECT 1 AS x FROM staff WHERE username = ?', username)) fail('A staff login already uses this username');
    await run('UPDATE admin SET username = ?, password_hash = ? WHERE id = 1', username, hashPassword(next));
    await run('DELETE FROM sessions WHERE staff_id IS NULL AND user_id IS NULL'); // log out every admin device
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
  return act('admin', 'Access given', async () => {
    const username = text(fd, 'username', 'Username');
    if (username.length > 60) fail('Username is too long');
    const password = newPassword(fd);
    const list = perms(fd);
    if (username.toLowerCase() === (await get('SELECT username FROM admin WHERE id = 1')).username.toLowerCase()
      || await get('SELECT 1 AS x FROM staff WHERE username = ?', username)) fail('This username already exists');
    await run('INSERT INTO staff (username, password_hash, perms) VALUES (?, ?, ?)', username, hashPassword(password), list);
  });
}

// Access changes apply on the staff's next click; no need to log them out.
export async function updateStaffAccess(_, fd) {
  return act('admin', 'Access updated', () => run('UPDATE staff SET perms = ? WHERE id = ?', perms(fd), rowId(fd)));
}

export async function changeStaffPassword(_, fd) {
  return act('admin', 'Password changed', () => {
    const id = rowId(fd);
    return batch([
      ['UPDATE staff SET password_hash = ? WHERE id = ?', hashPassword(newPassword(fd)), id],
      ['DELETE FROM sessions WHERE staff_id = ?', id],
    ]);
  });
}

export async function toggleStaff(_, fd) {
  return act('admin', '', () => {
    const id = rowId(fd);
    return batch([
      ['UPDATE staff SET active = 1 - active WHERE id = ?', id],
      ['DELETE FROM sessions WHERE staff_id = ?', id],
    ]);
  });
}

export async function deleteStaff(_, fd) {
  return act('admin', '', () => {
    const id = rowId(fd);
    return batch([
      ['DELETE FROM sessions WHERE staff_id = ?', id],
      ['DELETE FROM staff WHERE id = ?', id],
    ]);
  });
}

/* ---------- Users (SM / AM / Master), made by the admin ---------- */
const adminOnly = (me) => { if (me.role !== 'ADMIN') fail(NO_ACCESS); };

const userFields = (fd) => {
  const password = text(fd, 'password', 'Password');
  if (password.length < 4 || password.length > 50) fail('Password must be 4 to 50 characters');
  const rev = Number(fd.get('rev_percent') || 0);
  if (!Number.isFinite(rev) || rev < 0 || rev > 100) fail('Revenue % must be from 0 to 100');
  return { name: text(fd, 'name', 'Name'), mobile: mobileNo(fd), address: text(fd, 'address'), password, rev };
};

export async function addUser(_, fd) {
  return act('/users', 'User created', async (me) => {
    adminOnly(me);
    const role = String(fd.get('role') ?? '');
    if (!(role in PARENT)) fail('Select a designation');
    const f = userFields(fd);
    let parentId = null;
    if (PARENT[role]) {
      const label = ROLE_LABEL[PARENT[role]];
      parentId = rowId(fd, 'parent_id', `Under ${label}`);
      (await get('SELECT 1 AS x FROM users WHERE id = ? AND role = ?', parentId, PARENT[role])) ?? fail(`${label} not found`);
    }
    const username = text(fd, 'username', 'Login ID');
    if (!/^[A-Za-z0-9_.-]{3,30}$/.test(username)) fail('Login ID: 3 to 30 letters or digits, no spaces');
    if (await get(`SELECT 1 AS x FROM users WHERE username = ?1 UNION ALL SELECT 1 FROM staff WHERE username = ?1
      UNION ALL SELECT 1 FROM admin WHERE username = ?1 COLLATE NOCASE`, username)) fail('This login ID already exists');
    await run(`INSERT INTO users (name, mobile, address, role, parent_id, username, password, rev_percent)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, f.name, f.mobile, f.address, role, parentId, username, f.password, f.rev);
  });
}

// A new password logs the user out everywhere.
export async function updateUser(_, fd) {
  return act('/users', 'User updated', async (me) => {
    adminOnly(me);
    const id = rowId(fd);
    const f = userFields(fd);
    const u = (await get('SELECT password FROM users WHERE id = ?', id)) ?? fail('User not found');
    await batch([
      ['UPDATE users SET name = ?, mobile = ?, address = ?, password = ?, rev_percent = ? WHERE id = ?',
        f.name, f.mobile, f.address, f.password, f.rev, id],
      ...(u.password === f.password ? [] : [['DELETE FROM sessions WHERE user_id = ?', id]]),
    ]);
  });
}

// active = '1' or '0'. An inactive user is logged out and cannot log in.
export async function setUserActive(_, fd) {
  return act('/users', '', async (me) => {
    adminOnly(me);
    const id = rowId(fd);
    const on = fd.get('active') === '1' ? 1 : 0;
    await batch([
      ['UPDATE users SET active = ? WHERE id = ?', on, id],
      ...(on ? [] : [['DELETE FROM sessions WHERE user_id = ?', id]]),
    ]);
  });
}

// Only a user with no users under them and no ID history can be deleted (the history would lose its name).
export async function deleteUser(_, fd) {
  return act('/users', 'User deleted', (me) => tx(async () => {
    adminOnly(me);
    const id = rowId(fd);
    if (await get(`SELECT 1 AS x FROM users WHERE parent_id = ?1
      UNION ALL SELECT 1 FROM id_transfers WHERE to_user = ?1 OR from_user = ?1
      UNION ALL SELECT 1 FROM transfers WHERE by_user = ?1
      UNION ALL SELECT 1 FROM withdrawal_hops WHERE holder = ?1 OR from_user = ?1 LIMIT 1`, id)) {
      fail('Cannot delete: this user has users under them or ID history. Make them inactive instead.');
    }
    await batch([
      ['DELETE FROM sessions WHERE user_id = ?', id],
      ['DELETE FROM users WHERE id = ?', id],
    ]);
  }));
}

/* ---------- ID transfer down the chain ---------- */
// Admin -> any user; SM -> its AMs; AM -> its Masters. The oldest IDs go first; they leave the sender at once
// and reach the receiver when they tap Collect.
export async function sendIds(_, fd) {
  return act('/id-transfer', 'IDs sent', (me) => tx(async () => {
    // The admin may send to any user; SM / AM only to users directly under them.
    if (!CHILD[me.role]) fail(NO_ACCESS);
    const toId = rowId(fd, 'to_user', 'User');
    const qty = Number(fd.get('qty'));
    if (!Number.isInteger(qty) || qty < 1 || qty > 10_000) fail('Enter a valid number of IDs');
    const to = (await get('SELECT * FROM users WHERE id = ?', toId)) ?? fail('User not found');
    if (me.userId && (to.parent_id !== me.userId || to.role !== CHILD[me.role])) fail('User not found');
    if (!to.active) fail('This user is inactive');
    const ids = await availableIds(me.userId, qty);
    if (ids.length < qty) fail(`Only ${ids.length} IDs available`);
    const { lastInsertRowid: batchId } = await run(
      'INSERT INTO id_transfers (from_user, to_user, qty) VALUES (?, ?, ?)', me.userId, toId, qty);
    const list = ids.join(','); // numbers from the database
    await batch([
      [`INSERT INTO id_transfer_items (transfer_id, game_id) SELECT ?, id FROM game_ids WHERE id IN (${list})`, batchId],
      [`UPDATE game_ids SET owner_id = ?, transfer_id = ? WHERE id IN (${list})`, toId, batchId],
    ]);
  }));
}

export async function collectIds(_, fd) {
  return act('/ids', 'IDs collected', async (me) => {
    if (!me.userId) fail(NO_ACCESS);
    const { changes } = await run(
      `UPDATE id_transfers SET status = 'collected', collected_at = datetime('now')
       WHERE id = ? AND to_user = ? AND status = 'pending'`, rowId(fd), me.userId);
    if (!changes) fail('Already collected');
  });
}

/* ---------- Point transfer by SM / AM / Master ---------- */
// To one of the IDs the user holds. Like the admin's, the points reach the ID when
// the player taps RECEIVE in the game. Counted in Collection up the chain.
export async function givePoints(_, fd) {
  return act('/point-transfer', 'Points transferred', async (me) => {
    if (!me.userId) fail(NO_ACCESS);
    const gameId = rowId(fd, 'game_id', 'ID');
    const points = Number(fd.get('points'));
    if (!Number.isInteger(points) || points <= 0 || points > 1e9) fail('Points must be a whole number above 0');
    const g = (await get(`SELECT g.active FROM game_ids g JOIN id_transfers t ON t.id = g.transfer_id
      WHERE g.id = ? AND g.owner_id = ? AND t.status = 'collected'`, gameId, me.userId)) ?? fail('ID not found');
    if (!g.active) fail('This ID is blocked');
    const rate = Number((await getSettings()).default_rate) || 0;
    await run(`INSERT INTO transfers (game_id, type, points, rate, amount, status, by_user) VALUES (?, 'give', ?, ?, ?, 'pending', ?)`,
      gameId, points, rate, Math.round(points * rate * 100), me.userId);
  });
}

// Takes back a transfer the player has not received yet (shows as Cancelled in reports).
export async function cancelGive(_, fd) {
  return act('/point-transfer', 'Transfer cancelled', async (me) => {
    if (!me.userId) fail(NO_ACCESS);
    const { changes } = await run(`UPDATE transfers SET status = 'cancelled', done_at = datetime('now')
      WHERE id = ? AND by_user = ? AND type = 'give' AND status = 'pending'`, rowId(fd), me.userId);
    if (!changes) fail('Already received or rejected; cannot cancel');
  });
}

/* ---------- Withdrawal: send up one level ---------- */
// id = one withdrawal at this level, or 'all'. Master -> AM -> SM -> Admin.
export async function sendWithdrawalUp(_, fd) {
  return act('/withdrawal', 'Sent', (me) => tx(async () => {
    if (!me.userId) fail(NO_ACCESS);
    const every = fd.get('id') === 'all' ? 1 : 0;
    const up = (await get('SELECT parent_id FROM users WHERE id = ?', me.userId)).parent_id; // null = admin
    if (me.role !== 'SM' && up == null) fail('No user above you');
    const hops = await all(`SELECT id, withdrawal_id FROM withdrawal_hops
      WHERE holder = ? AND sent_at IS NULL AND (? = 1 OR id = ?)`, me.userId, every, Number(fd.get('id')) || 0);
    if (!hops.length) fail('Nothing to send');
    await batch(hops.flatMap((h) => [
      [`UPDATE withdrawal_hops SET sent_at = datetime('now') WHERE id = ?`, h.id],
      ['INSERT INTO withdrawal_hops (withdrawal_id, holder, from_user) VALUES (?, ?, ?)', h.withdrawal_id, up, me.userId],
      ['UPDATE withdrawals SET at_user = ? WHERE id = ?', up, h.withdrawal_id],
    ]));
  }));
}

/* ---------- Own password (SM) ---------- */
export async function changeMyPassword(_, fd) {
  let userId = null;
  const result = await act('/change-password', 'Password changed', async (me) => {
    if (!me.userId) fail(NO_ACCESS);
    userId = me.userId;
    const u = await get('SELECT password FROM users WHERE id = ?', me.userId);
    const next = String(fd.get('new_password') ?? '');
    if (!samePassword(String(fd.get('current_password') ?? ''), u.password)) fail('Current password is wrong');
    if (next.length < 4 || next.length > 50) fail('New password must be 4 to 50 characters');
    if (next !== fd.get('confirm_password')) fail('New passwords do not match');
    await batch([
      ['UPDATE users SET password = ? WHERE id = ?', next, me.userId],
      ['DELETE FROM sessions WHERE user_id = ?', me.userId], // log out every device
    ]);
  });
  if (result.ok) await createSession({ userId }); // keep this one logged in
  return result;
}
