import React from "react";

export function Qasr3DIcon({ className = "w-12 h-12" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <defs>
        <linearGradient id="qasrBg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#312e81" />
          <stop offset="50%" stopColor="#1e1b4b" />
          <stop offset="100%" stopColor="#090d1a" />
        </linearGradient>

        <radialGradient id="qasrPortalGlow" cx="32" cy="18" r="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" stopOpacity="0.95" />
          <stop offset="55%" stopColor="#f59e0b" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
        </radialGradient>

        <linearGradient id="qasrGold" x1="20" y1="8" x2="44" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="50%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>

        <linearGradient id="qasrBoard" x1="12" y1="30" x2="52" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#e7d3b3" />
          <stop offset="100%" stopColor="#9a7b4f" />
        </linearGradient>

        <linearGradient id="qasrCedar" x1="14" y1="32" x2="46" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#c26d35" />
          <stop offset="100%" stopColor="#6c3110" />
        </linearGradient>

        <linearGradient id="qasrPawn" x1="26" y1="30" x2="38" y2="49" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#67e8f9" />
          <stop offset="55%" stopColor="#06b6d4" />
          <stop offset="100%" stopColor="#0e7490" />
        </linearGradient>
      </defs>

      {/* Deep Desert Twilight Framed Tile */}
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="16"
        fill="url(#qasrBg)"
        stroke="#fbbf24"
        strokeWidth="2.3"
      />

      {/* Starry Twilight Sparkles */}
      <circle cx="14" cy="13" r="1.1" fill="#fef08a" />
      <circle cx="50" cy="14" r="1.2" fill="#a5f3fc" />
      <circle cx="19" cy="19" r="0.8" fill="#fde68a" fillOpacity="0.7" />
      <circle cx="47" cy="21" r="0.9" fill="#fde68a" fillOpacity="0.8" />

      {/* Golden Gate Portal Radiance */}
      <circle cx="32" cy="19" r="16" fill="url(#qasrPortalGlow)" />

      {/* Glowing Moroccan Horseshoe Goal Gate Arch */}
      <path
        d="M22.5 29V18.5C22.5 13.3 26.8 9.2 32 9.2C37.2 9.2 41.5 13.3 41.5 18.5V29H38V18.8C38 15.4 35.3 12.8 32 12.8C28.7 12.8 26 15.4 26 18.8V29H22.5Z"
        fill="url(#qasrGold)"
        stroke="#78350f"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      {/* Glowing Energy Interior */}
      <path
        d="M26.5 28.5V19C26.5 15.8 29 13.4 32 13.4C35 13.4 37.5 15.8 37.5 19V28.5H26.5Z"
        fill="#fef08a"
        fillOpacity="0.55"
      />
      {/* Gate Crown Diamond */}
      <path d="M32 6.2L34.3 9.2L32 11.4L29.7 9.2L32 6.2Z" fill="#fef9c3" stroke="#b45309" strokeWidth="0.7" />

      {/* Isometric 3D Palace Maze Plinth */}
      <polygon
        points="32,27 54,39 32,53 10,39"
        fill="url(#qasrBoard)"
        stroke="#fbbf24"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* Extruded Obsidian Plinth Side */}
      <path d="M10 39V43.5L32 57.5V53L10 39Z" fill="#0f172a" stroke="#b45309" strokeWidth="0.8" />
      <path d="M54 39V43.5L32 57.5V53L54 39Z" fill="#1e293b" stroke="#b45309" strokeWidth="0.8" />

      {/* Checkerboard Obsidian Inlay Tiles */}
      <polygon points="32,31.2 39.2,35.4 32,39.6 24.8,35.4" fill="#1e293b" />
      <polygon points="24.2,35.8 31.2,40 24.2,44.2 17.2,40" fill="#1e293b" />
      <polygon points="39.8,35.8 46.8,40 39.8,44.2 32.8,40" fill="#1e293b" />
      <polygon points="32,40.4 39.2,44.6 32,48.8 24.8,44.6" fill="#1e293b" />

      {/* Glowing Holographic Shortest Path Chevron */}
      <path
        d="M32 45L32 23"
        stroke="#34d399"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeDasharray="3 2.5"
      />

      {/* 3D Cedarwood & Brass Maze Wall (Left Barrier) */}
      <path
        d="M15.5 36.8L25.5 31L27.5 32.2V37.2L17.5 43L15.5 41.8V36.8Z"
        fill="url(#qasrCedar)"
        stroke="#fde68a"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      {/* 3D Cedarwood & Brass Maze Wall (Right Barrier) */}
      <path
        d="M38 35.5L48.5 41.5V46.5L46.5 47.7L36 41.7V36.7L38 35.5Z"
        fill="url(#qasrCedar)"
        stroke="#fde68a"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />

      {/* Sculpted Royal Turquoise Pawn Figurine */}
      <ellipse cx="32" cy="45.8" rx="5.2" ry="2.3" fill="#0f172a" fillOpacity="0.55" />
      <path
        d="M28.2 45.4C28.2 43.2 29.8 41.6 30.2 38.6H33.8C34.2 41.6 35.8 43.2 35.8 45.4H28.2Z"
        fill="url(#qasrPawn)"
        stroke="#fef08a"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      {/* Glowing Crystal Pawn Crown */}
      <circle cx="32" cy="36.2" r="2.9" fill="#67e8f9" stroke="#ffffff" strokeWidth="0.9" />
    </svg>
  );
}
