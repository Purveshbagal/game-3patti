import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 32).toString('hex')}`;
}

export function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(scryptSync(password, salt, 32), Buffer.from(hash, 'hex'));
}

// For passwords kept as plain text (panel users): compare without leaking timing.
const digest = (s) => createHash('sha256').update(String(s)).digest();
export const samePassword = (a, b) => timingSafeEqual(digest(a), digest(b));
