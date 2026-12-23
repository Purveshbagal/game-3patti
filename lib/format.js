export const money = (paise) =>
  (paise / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
export const num = (n) => n.toLocaleString('en-IN');
// A UTC time from the database ('YYYY-MM-DD HH:MM:SS') shown in India time.
export const istTime = (utc) =>
  new Date(`${utc.replace(' ', 'T')}Z`).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'short', timeStyle: 'short' });

// Report dates like '17-DEC-2026' and '17-DEC-2026 22:12:31' from 'YYYY-MM-DD[ HH:MM:SS]'.
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
export const repDate = (s) => {
  if (!s) return '–';
  const [y, m, d] = s.slice(0, 10).split('-');
  return `${d}-${MONTHS[Number(m) - 1]}-${y}${s.length > 10 ? s.slice(10) : ''}`;
};
