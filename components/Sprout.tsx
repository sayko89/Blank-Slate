export default function Sprout({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 21V11" stroke="#1d2a44" strokeWidth="2" strokeLinecap="round" />
      <path d="M12 12C12 7.5 8.5 5 4 5c0 4.5 3.5 7 8 7Z" fill="#2e7d4f" />
      <path d="M12 10c0-3.6 2.8-6 6.5-6 0 3.6-2.8 6-6.5 6Z" fill="#2e7d4f" opacity=".7" />
    </svg>
  );
}
