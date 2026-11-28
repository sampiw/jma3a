import React from "react";

export function Qafila3DIcon({ className = "w-12 h-12" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <defs>
        {/* Glowing Moroccan Turquoise Ocean Backdrop */}
        <linearGradient id="qafilaOceanBg" x1="6" y1="5" x2="58" y2="59" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="46%" stopColor="#0e7490" />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>

        {/* Ocean Coastal Shimmer Halo */}
        <radialGradient id="qafilaWaterGlow" cx="32" cy="40" r="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.55" />
          <stop offset="65%" stopColor="#06b6d4" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#083344" stopOpacity="0" />
        </radialGradient>

        {/* Sculpted Terracotta Clay Hex */}
        <linearGradient id="qafilaTerracotta" x1="12" y1="28" x2="31" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fb923c" />
          <stop offset="55%" stopColor="#ea580c" />
          <stop offset="100%" stopColor="#9a3412" />
        </linearGradient>

        {/* Lush Atlas Emerald Cedar Hex */}
        <linearGradient id="qafilaEmerald" x1="33" y1="28" x2="52" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="55%" stopColor="#059669" />
          <stop offset="100%" stopColor="#065f46" />
        </linearGradient>

        {/* Golden Saffron Desert Hex */}
        <linearGradient id="qafilaSaffron" x1="22" y1="36" x2="42" y2="51" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="55%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>

        {/* Upper Atlas Plateau Hex */}
        <linearGradient id="qafilaAtlasTop" x1="22" y1="21" x2="42" y2="35" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fdba74" />
          <stop offset="52%" stopColor="#d97706" />
          <stop offset="100%" stopColor="#92400e" />
        </linearGradient>

        {/* Royal Gold Kasbah Gradient */}
        <linearGradient id="qafilaGold" x1="22" y1="10" x2="43" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="45%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>

        {/* Royal Kasbah Shaded Side */}
        <linearGradient id="qafilaGoldShade" x1="32" y1="16" x2="44" y2="33" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#78350f" />
        </linearGradient>
      </defs>

      {/* Luxury Zellige Framed Turquoise Ocean Tile */}
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="16"
        fill="url(#qafilaOceanBg)"
        stroke="#fbbf24"
        strokeWidth="2.4"
      />

      {/* Subtle Inner Turquoise Water Glow */}
      <ellipse cx="32" cy="40" rx="23" ry="15" fill="url(#qafilaWaterGlow)" />

      {/* Stylized Glowing Ocean Wave Arcs */}
      <path
        d="M9 43C12 41.2 15.5 41.2 18.5 43M45.5 43C48.5 41.2 52 41.2 55 43"
        stroke="#67e8f9"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeOpacity="0.8"
      />
      <path
        d="M14 52.5C18 50.8 22 50.8 26 52.5M38 52.5C42 50.8 46 50.8 50 52.5"
        stroke="#a5f3fc"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeOpacity="0.65"
      />
      <path
        d="M25 55.8C29.5 54.4 34.5 54.4 39 55.8"
        stroke="#67e8f9"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeOpacity="0.55"
      />

      {/* 3D Extruded Sandstone Island Cliff Base (Depth under Hex Cluster) */}
      <path
        d="M11 39.5V43.8L21.5 49.4V45.2L11 39.5Z"
        fill="#7c2d12"
      />
      <path
        d="M21.5 45.2V49.4L32 54.4V50.2L21.5 45.2Z"
        fill="#9a3412"
      />
      <path
        d="M32 50.2V54.4L42.5 49.4V45.2L32 50.2Z"
        fill="#78350f"
      />
      <path
        d="M42.5 45.2V49.4L53 43.8V39.5L42.5 45.2Z"
        fill="#064e3b"
      />

      {/* Back-Top Atlas Plateau Hex */}
      <polygon
        points="32,22 42.5,27.2 42.5,33.8 32,39 21.5,33.8 21.5,27.2"
        fill="url(#qafilaAtlasTop)"
        stroke="#fef3c7"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />

      {/* Left Sculpted Terracotta Hex */}
      <polygon
        points="21.5,28.8 32,34 32,40.4 21.5,45.4 11,40.2 11,33.8"
        fill="url(#qafilaTerracotta)"
        stroke="#fed7aa"
        strokeWidth="0.95"
        strokeLinejoin="round"
      />

      {/* Right Lush Atlas Emerald Hex */}
      <polygon
        points="42.5,28.8 53,33.8 53,40.2 42.5,45.4 32,40.4 32,34"
        fill="url(#qafilaEmerald)"
        stroke="#a7f3d0"
        strokeWidth="0.95"
        strokeLinejoin="round"
      />

      {/* Front-Center Golden Saffron Desert Hex */}
      <polygon
        points="32,34.4 42.5,39.4 42.5,45.2 32,50.2 21.5,45.2 21.5,39.4"
        fill="url(#qafilaSaffron)"
        stroke="#fef08a"
        strokeWidth="1"
        strokeLinejoin="round"
      />

      {/* Glowing Caravan Roads Tracing Hex Borders */}
      <path
        d="M21.5 39.4L32 34.4L42.5 39.4L42.5 45.2"
        stroke="#fef08a"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity="0.45"
      />
      <path
        d="M21.5 39.4L32 34.4L42.5 39.4L42.5 45.2"
        stroke="#ffffff"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Caravan Road Outpost Nodes */}
      <circle cx="21.5" cy="39.4" r="2.1" fill="#fef08a" stroke="#9a3412" strokeWidth="1" />
      <circle cx="32" cy="34.4" r="2.3" fill="#ffffff" stroke="#d97706" strokeWidth="1.1" />
      <circle cx="42.5" cy="39.4" r="2.1" fill="#fef08a" stroke="#065f46" strokeWidth="1" />

      {/* Golden Royal Kasbah Citadel Perched on the Island */}
      <g>
        {/* Soft Citadel Contact Shadow */}
        <ellipse cx="32" cy="31.8" rx="11.5" ry="3.2" fill="#451a03" fillOpacity="0.42" />

        {/* Left Kasbah Corner Tower */}
        <path
          d="M21 30.8V19.6L22.5 18.2L24 19.6L25.5 18.2L27 19.6V30.8H21Z"
          fill="url(#qafilaGold)"
          stroke="#78350f"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />

        {/* Right Kasbah Corner Tower */}
        <path
          d="M37 30.8V19.6L38.5 18.2L40 19.6L41.5 18.2L43 19.6V30.8H37Z"
          fill="url(#qafilaGoldShade)"
          stroke="#78350f"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />

        {/* Central Royal Kasbah Keep */}
        <path
          d="M25.5 31.6V17.4L27.5 15.6L29.5 17.4L32 14.8L34.5 17.4L36.5 15.6L38.5 17.4V31.6H25.5Z"
          fill="url(#qafilaGold)"
          stroke="#78350f"
          strokeWidth="1"
          strokeLinejoin="round"
        />

        {/* Golden Crown Spire Finial */}
        <path
          d="M32 10.6L33.5 14.4H30.5L32 10.6Z"
          fill="#fef9c3"
          stroke="#b45309"
          strokeWidth="0.7"
        />
        <circle cx="32" cy="10.2" r="1.2" fill="#ffffff" />

        {/* Iconic Moroccan Horseshoe Gate Arch */}
        <path
          d="M29.2 31.6V26.3C29.2 24.5 30.4 23.2 32 23.2C33.6 23.2 34.8 24.5 34.8 26.3V31.6H29.2Z"
          fill="#0f172a"
          stroke="#fef08a"
          strokeWidth="0.9"
        />
        {/* Warm Lantern Glow inside Arch */}
        <circle cx="32" cy="27.2" r="1.15" fill="#fbbf24" />

        {/* Tower Slit Windows */}
        <rect x="23.2" y="22.4" width="1.6" height="3.2" rx="0.8" fill="#78350f" />
        <rect x="39.2" y="22.4" width="1.6" height="3.2" rx="0.8" fill="#451a03" />
      </g>

      {/* Tiny Floating Moroccan 8-Point Star Sparkle (Top-Left) */}
      <path
        d="M14.5 11.2L15.6 13.7L18.1 14.8L15.6 15.9L14.5 18.4L13.4 15.9L10.9 14.8L13.4 13.7L14.5 11.2Z"
        fill="#fef08a"
        stroke="#ffffff"
        strokeWidth="0.6"
        strokeLinejoin="round"
      />
      <circle cx="19.8" cy="11.4" r="1" fill="#a5f3fc" />

      {/* Tiny Floating Isometric Ivory Caravan Die Accent (Top-Right) */}
      <g transform="translate(45.5, 9.5) rotate(14)">
        <rect
          x="0.5"
          y="0.5"
          width="11"
          height="11"
          rx="2.6"
          fill="#fffbeb"
          stroke="#f59e0b"
          strokeWidth="1.25"
        />
        <circle cx="3.6" cy="3.6" r="1.05" fill="#dc2626" />
        <circle cx="6" cy="6" r="1.1" fill="#dc2626" />
        <circle cx="8.4" cy="8.4" r="1.05" fill="#dc2626" />
        <circle cx="8.4" cy="3.6" r="0.95" fill="#0f172a" />
        <circle cx="3.6" cy="8.4" r="0.95" fill="#0f172a" />
      </g>
    </svg>
  );
}
