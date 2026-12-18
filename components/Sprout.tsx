// Blank State logosu: şövalede boş bir tuval.
export default function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M7 22 11 4M17 22 13 4M12 18v4" stroke="#b07f50" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="5" y="3" width="14" height="12" rx="1" fill="#fbfaf6" stroke="#1d2a44" strokeWidth="1.6" />
      <path d="M4 16h16" stroke="#d7ad81" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M8 11.5c2-1.6 4.5-2.2 8-2" stroke="#2e7d4f" strokeWidth="1.4" strokeLinecap="round" strokeDasharray="1.6 1.6" />
    </svg>
  );
}
