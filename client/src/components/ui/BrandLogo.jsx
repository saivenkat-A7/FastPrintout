export function BrandLogo({ size = 38, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="fpBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
        <linearGradient id="fpFold" x1="38" y1="10" x2="50" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#DBEAFE" />
          <stop offset="100%" stopColor="#93C5FD" />
        </linearGradient>
      </defs>

      {/* Rounded blue badge container */}
      <rect width="64" height="64" rx="16" fill="url(#fpBg)" />

      {/* Back stacked paper sheet for depth */}
      <rect
        x="11"
        y="15"
        width="34"
        height="40"
        rx="6"
        transform="rotate(-7 11 15)"
        fill="#60A5FA"
        fillOpacity="0.48"
      />

      {/* Main crisp white folded paper sheet */}
      <path
        d="M17 14C17 11.7909 18.7909 10 21 10H38.5L50 21.5V48C50 51.3137 47.3137 54 44 54H21C18.7909 54 17 52.2091 17 50V14Z"
        fill="#FFFFFF"
      />

      {/* Folded corner */}
      <path d="M38.5 10V18.5C38.5 20.1569 39.8431 21.5 41.5 21.5H50L38.5 10Z" fill="url(#fpFold)" />

      {/* Subtle accent ink line under monogram */}
      <rect x="23" y="45" width="21" height="2.6" rx="1.3" fill="#BFDBFE" />

      {/* Crisp Fp monogram */}
      <text
        x="33.5"
        y="38.5"
        textAnchor="middle"
        fontFamily="'Plus Jakarta Sans', 'Inter', system-ui, sans-serif"
        fontSize="20.5"
        fontWeight="800"
        letterSpacing="-0.8"
        fill="#1D4ED8"
      >
        Fp
      </text>
    </svg>
  )
}
