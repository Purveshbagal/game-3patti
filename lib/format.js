export const money = (paise) =>
  (paise / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
export const num = (n) => n.toLocaleString('en-IN');
// A UTC time from the database ('YYYY-MM-DD HH:MM:SS') shown in India time.
export const istTime = (utc) =>
  new Date(`${utc.replace(' ', 'T')}Z`).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'short', timeStyle: 'short' });
