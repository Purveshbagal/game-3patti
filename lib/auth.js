import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { PAGE_PATHS, ROLE_PAGES } from './access';
import { batch, get, run } from './db';

const COOKIE = 'session';
const MAX_AGE = 60 * 60 * 24 * 7; // 7 days
const sha = (s) => createHash('sha256').update(s).digest('hex');

// No ids = the main admin. staffId = a staff login, userId = an SM / AM / Master.
export async function createSession({ staffId = null, userId = null } = {}) {
  const token = randomBytes(32).toString('hex');
  await batch([
    ['DELETE FROM sessions WHERE expires_at < ?', Date.now()],
    ['INSERT INTO sessions (token_hash, expires_at, staff_id, user_id) VALUES (?, ?, ?, ?)', sha(token), Date.now() + MAX_AGE * 1000, staffId, userId],
  ]);
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: MAX_AGE });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await run('DELETE FROM sessions WHERE token_hash = ?', sha(token));
  jar.delete(COOKIE);
}

// { admin, role, userId, username, name, perms } of the logged in user, or null.
// role: 'ADMIN' for the admin and staff logins (they work on the admin side), else SM / AM / MASTER.
// Access and active status are read on every request, so changes apply at once.
export async function currentUser() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const s = await get('SELECT staff_id, user_id FROM sessions WHERE token_hash = ? AND expires_at > ?', sha(token), Date.now());
  if (!s) return null;
  if (s.user_id != null) {
    const u = await get('SELECT * FROM users WHERE id = ? AND active = 1', s.user_id);
    return u && { admin: false, role: u.role, userId: u.id, username: u.username, name: u.name, perms: ROLE_PAGES[u.role] };
  }
  if (s.staff_id == null) {
    const { username } = await get('SELECT username FROM admin WHERE id = 1');
    return { admin: true, role: 'ADMIN', userId: null, username, name: username, perms: PAGE_PATHS };
  }
  const staff = await get('SELECT * FROM staff WHERE id = ? AND active = 1', s.staff_id);
  const perms = staff ? PAGE_PATHS.filter((p) => JSON.parse(staff.perms).includes(p)) : [];
  return perms.length ? { admin: false, role: 'ADMIN', userId: null, username: staff.username, name: staff.username, perms } : null;
}

export const isLoggedIn = async () => !!(await currentUser());

// page: a sidebar path ('/customers'), 'admin' for admin-only, or nothing for any login.
export const allowed = (user, page) => !page || (page === 'admin' ? user.admin : user.perms.includes(page));

// Every page and every server action must call this.
export async function requireAuth(page) {
  const user = await currentUser();
  if (!user) redirect('/login');
  if (!allowed(user, page)) redirect(user.perms[0]);
  return user;
}

// For showing buttons that need another page's access.
export async function can(page) {
  const user = await currentUser();
  return !!user && allowed(user, page);
}
