import React from "react";

export function Kenz3DIcon({ className = "w-12 h-12" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <defs>
        {/* Luxury Moroccan Royal Emerald-Burgundy Velvet Tile */}
        <linearGradient id="kenzVelvetBg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0f766e" />
          <stop offset="48%" stopColor="#064e3b" />
          <stop offset="100%" stopColor="#1e1b4b" />
        </linearGradient>

        {/* Golden Souk Halo */}
        <radialGradient id="kenzAura" cx="32" cy="30" r="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fde047" stopOpacity="0.45" />
          <stop offset="60%" stopColor="#10b981" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#022c22" stopOpacity="0" />
        </radialGradient>

        {/* Center Hero Emerald Jewel */}
        <linearGradient id="kenzEmeraldMain" x1="20" y1="14" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#a7f3d0" />
          <stop offset="40%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#065f46" />
        </linearGradient>

        {/* Ruby Side Gem */}
        <linearGradient id="kenzRuby" x1="10" y1="34" x2="24" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fca5a5" />
          <stop offset="48%" stopColor="#ef4444" />
          <stop offset="100%" stopColor="#7f1d1d" />
        </linearGradient>

        {/* Sapphire Side Gem */}
        <linearGradient id="kenzSapphire" x1="40" y1="34" x2="54" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#93c5fd" />
          <stop offset="48%" stopColor="#2563eb" />
          <stop offset="100%" stopColor="#1e3a8a" />
        </linearGradient>

        {/* Royal Gold Crown & Bezel */}
        <linearGradient id="kenzGold" x1="16" y1="8" x2="48" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="45%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
      </defs>

      {/* Rounded Luxury Bazaar Tile Frame */}
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="16"
        fill="url(#kenzVelvetBg)"
        stroke="url(#kenzGold)"
        strokeWidth="2.5"
      />

      {/* Inner Golden Filigree Arch */}
      <rect
        x="8"
        y="8"
        width="48"
        height="48"
        rx="12"
        stroke="#fbbf24"
        strokeOpacity="0.28"
        strokeWidth="1"
      />

      <circle cx="32" cy="31" r="22" fill="url(#kenzAura)" />

      {/* Royal Brass Crown Crest atop the Jewel */}
      <path
        d="M23 19L25.5 12.5L29.5 16L32 10.5L34.5 16L38.5 12.5L41 19H23Z"
        fill="url(#kenzGold)"
        stroke="#78350f"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="10" r="1.4" fill="#ffffff" />

      {/* Left Ruby Faceted Token */}
      <g transform="translate(9, 34)">
        <circle cx="9" cy="11" r="8.5" fill="#450a0a" stroke="#fbbf24" strokeWidth="1.4" />
        <polygon
          points="9,4.2 14.8,11 9,17.8 3.2,11"
          fill="url(#kenzRuby)"
          stroke="#fecaca"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
        <polygon points="9,4.2 12.2,9.8 9,11.6 5.8,9.8" fill="#ffffff" fillOpacity="0.45" />
      </g>

      {/* Right Sapphire Faceted Token */}
      <g transform="translate(37, 34)">
        <circle cx="9" cy="11" r="8.5" fill="#172554" stroke="#fbbf24" strokeWidth="1.4" />
        <polygon
          points="9,4.2 14.8,11 9,17.8 3.2,11"
          fill="url(#kenzSapphire)"
          stroke="#bfdbfe"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
        <polygon points="9,4.2 12.2,9.8 9,11.6 5.8,9.8" fill="#ffffff" fillOpacity="0.45" />
      </g>

      {/* Center Hero Faceted Emerald Jewel */}
      <g>
        <ellipse cx="32" cy="49.5" rx="13" ry="3.2" fill="#020617" fillOpacity="0.48" />
        {/* Gold Octagonal Bezel */}
        <polygon
          points="32,19 45,27 45,40 32,48 19,40 19,27"
          fill="url(#kenzGold)"
          stroke="#78350f"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        {/* Emerald Gemstone Body */}
        <polygon
          points="32,21.4 42.6,28 42.6,39 32,45.6 21.4,39 21.4,28"
          fill="url(#kenzEmeraldMain)"
          stroke="#d1fae5"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
        {/* Inner Facet Table */}
        <polygon
          points="32,25.5 38.2,29.5 38.2,37.2 32,41.2 25.8,37.2 25.8,29.5"
          fill="#34d399"
          fillOpacity="0.45"
          stroke="#ecfdf5"
          strokeWidth="0.8"
        />
        {/* Specular Light Glint */}
        <polygon
          points="32,21.4 38.2,29.5 32,32.5 25.8,29.5"
          fill="#ffffff"
          fillOpacity="0.42"
        />
      </g>

      {/* Moroccan 4-point Sparkle Accents */}
      <path
        d="M14 14L15 16.5L17.5 17.5L15 18.5L14 21L13 18.5L10.5 17.5L13 16.5L14 14Z"
        fill="#fef08a"
      />
      <path
        d="M50.5 15L51.3 17L53.3 17.8L51.3 18.6L50.5 20.6L49.7 18.6L47.7 17.8L49.7 17L50.5 15Z"
        fill="#a7f3d0"
      />
    </svg>
  );
}
