export function Shuttle({ className = "shuttle" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 3 L8 14 L16 14 Z" fill="#0E1116" />
      <circle
        cx="12"
        cy="18"
        r="3.4"
        fill="#2347F0"
        stroke="#0E1116"
        strokeWidth="1.2"
      />
      <path
        d="M9 6 L7 13 M12 4 L12 13 M15 6 L17 13"
        stroke="#0E1116"
        strokeWidth="1"
        strokeLinecap="round"
      />
    </svg>
  );
}
