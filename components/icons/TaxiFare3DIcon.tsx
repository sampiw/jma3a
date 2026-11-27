import React from "react";

export function TaxiFare3DIcon({ className = "w-12 h-12" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <defs>
        <linearGradient id="tf_bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0f172a" />
          <stop offset="55%" stopColor="#7c2d12" />
          <stop offset="100%" stopColor="#064e3b" />
        </linearGradient>
        <linearGradient id="tf_taxi" x1="12" y1="30" x2="52" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ef4444" />
          <stop offset="100%" stopColor="#b91c1c" />
        </linearGradient>
        <linearGradient id="tf_arrow" x1="32" y1="4" x2="32" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="100%" stopColor="#10b981" />
        </linearGradient>
      </defs>

      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#tf_bg)" stroke="#facc15" strokeWidth="2.5" />

      {/* Twin-Center Downtown Skyline */}
      <rect x="10" y="16" width="8" height="22" rx="1.5" fill="#334155" />
      <rect x="20" y="12" width="9" height="26" rx="1.5" fill="#475569" />
      <rect x="44" y="15" width="9" height="23" rx="1.5" fill="#334155" />

      {/* Crazy-Taxi 3D Overhead Compass Arrow */}
      <path
        d="M32 6 L40 16 L35 15 L35 21 L29 21 L29 15 L24 16 Z"
        fill="url(#tf_arrow)"
        stroke="#064e3b"
        strokeWidth="1.2"
      />

      {/* Asphalt Avenue */}
      <path d="M6 48 L58 48 L58 58 C58 59.5 56.5 60 54 60 L10 60 C7.5 60 6 59.5 6 58 Z" fill="#1e293b" />
      <line x1="12" y1="53" x2="24" y2="53" stroke="#facc15" strokeWidth="2" strokeLinecap="round" />
      <line x1="38" y1="53" x2="50" y2="53" stroke="#facc15" strokeWidth="2" strokeLinecap="round" />

      {/* Drifting Moroccan Petit Taxi */}
      <g transform="rotate(-5 32 40)">
        {/* Taxi Sign */}
        <rect x="26" y="25" width="12" height="4.5" rx="1.5" fill="#fef08a" stroke="#d97706" strokeWidth="1" />
        {/* Cabin */}
        <path d="M18 36 L23 29 H41 L46 36 Z" fill="url(#tf_taxi)" />
        <path d="M24 31 H39.5 L42.5 35.5 H20.5 Z" fill="#7dd3fc" />
        {/* Body */}
        <rect x="13" y="35.5" width="38" height="10" rx="4" fill="url(#tf_taxi)" stroke="#fca5a5" strokeWidth="1" />
        {/* Headlights & Grill */}
        <rect x="47" y="37.5" width="4" height="3.2" rx="1" fill="#fef08a" />
        <rect x="13" y="37.5" width="3" height="3.2" rx="1" fill="#fb7185" />
        {/* Wheels */}
        <circle cx="21" cy="46" r="4.5" fill="#0f172a" stroke="#cbd5e1" strokeWidth="1.8" />
        <circle cx="43" cy="46" r="4.5" fill="#0f172a" stroke="#cbd5e1" strokeWidth="1.8" />
      </g>

      {/* Gold VIP Coin Spark */}
      <circle cx="51" cy="24" r="5.5" fill="#facc15" stroke="#fef08a" strokeWidth="1.4" />
      <text x="51" y="26.5" textAnchor="middle" fontSize="6.5" fontWeight="900" fill="#78350f">
        DH
      </text>
    </svg>
  );
}
