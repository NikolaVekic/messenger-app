export default function Logo({ size = 22, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Messenger"
    >
      <defs>
        <linearGradient id="logo-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0a84ff" />
          <stop offset="100%" stopColor="#0050d0" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill="url(#logo-bg)" />
      <path
        d="M 18 22 C 18 17 21 14 26 14 L 38 14 C 43 14 46 17 46 22 L 46 32 C 46 37 43 40 38 40 L 30 40 L 22 47 L 22 40 C 19 39 18 36 18 32 Z"
        fill="#ffffff"
      />
      <circle cx="26" cy="27" r="2.4" fill="#0a84ff" />
      <circle cx="32" cy="27" r="2.4" fill="#0a84ff" />
      <circle cx="38" cy="27" r="2.4" fill="#0a84ff" />
    </svg>
  );
}
