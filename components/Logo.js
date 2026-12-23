// Report sheet with a coloured bar chart in front.
export default function Logo({ size = 46 }) {
  return (
    <svg className="g-logo" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path d="M14 4h20l8 8v28H14z" fill="#eef2f4" stroke="#9aa4aa" strokeWidth="1" />
      <path d="M34 4v8h8" fill="#cfd6da" stroke="#9aa4aa" strokeWidth="1" />
      <path d="M19 12h14M19 16h18M19 20h18" stroke="#b7c0c5" strokeWidth="1.4" />
      <rect x="4" y="28" width="7" height="16" rx="1" fill="#e53935" />
      <rect x="12" y="20" width="7" height="24" rx="1" fill="#fb8c00" />
      <rect x="20" y="24" width="7" height="20" rx="1" fill="#43a047" />
      <rect x="28" y="14" width="7" height="30" rx="1" fill="#1e88e5" />
    </svg>
  );
}
