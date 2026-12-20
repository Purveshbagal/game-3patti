export const money = (paise) =>
  (paise / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
export const num = (n) => n.toLocaleString('en-IN');
