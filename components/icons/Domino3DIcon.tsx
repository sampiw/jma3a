import React from "react";

export function Domino3DIcon({
  className = "w-12 h-12",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <defs>
        {/* Moroccan Zellige Emerald & Walnut Café Backdrop */}
        <linearGradient
          id="dominoBg"
          x1="4"
          y1="4"
          x2="60"
          y2="60"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#0f766e" />
          <stop offset="50%" stopColor="#064e3b" />
          <stop offset="100%" stopColor="#1c130d" />
        </linearGradient>

        {/* Warm Brass Glow */}
        <radialGradient
          id="dominoGlow"
          cx="32"
          cy="34"
          r="24"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#fde047" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#064e3b" stopOpacity="0" />
        </radialGradient>

        {/* Warm Polished Ivory Tile Face */}
        <linearGradient
          id="dominoIvory"
          x1="0"
          y1="0"
          x2="28"
          y2="46"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#fffef8" />
          <stop offset="60%" stopColor="#f8efd9" />
          <stop offset="100%" stopColor="#e5d3b3" />
        </linearGradient>
      </defs>

      {/* Rounded Moroccan Tile Frame */}
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="16"
        fill="url(#dominoBg)"
        stroke="#f59e0b"
        strokeWidth="2.4"
      />
      <circle cx="32" cy="34" r="23" fill="url(#dominoGlow)" />

      {/* Back Tilted Ebony & Gold Domino Tile */}
      <g transform="translate(10, 14) rotate(-16 12 20)">
        <rect
          x="1"
          y="1"
          width="23"
          height="40"
          rx="4.5"
          fill="#1c1410"
          stroke="#d97706"
          strokeWidth="1.4"
        />
        <rect
          x="3.5"
          y="3.5"
          width="18"
          height="35"
          rx="2.8"
          fill="#2b1c12"
          stroke="#fbbf24"
          strokeWidth="0.9"
          strokeOpacity="0.7"
        />
        <path
          d="M12.5 14L14.2 18.2L18.5 20L14.2 21.8L12.5 26L10.8 21.8L6.5 20L10.8 18.2L12.5 14Z"
          fill="#fbbf24"
        />
      </g>

      {/* Front Iconic Ivory Moroccan Domino [6|4] with Brass Spinner Rivet */}
      <g transform="translate(27, 11) rotate(10 13 21)">
        {/* Ebony 3D side extrusion shadow */}
        <rect
          x="2.2"
          y="2.5"
          width="25"
          height="42"
          rx="5"
          fill="#1c1410"
        />
        {/* Ivory face */}
        <rect
          x="0.5"
          y="0.5"
          width="25"
          height="42"
          rx="5"
          fill="url(#dominoIvory)"
          stroke="#b45309"
          strokeWidth="1.5"
        />
        {/* Brass Center Divider Bar + Spinner Rivet */}
        <rect x="4" y="20.6" width="18" height="2" rx="1" fill="#d97706" />
        <circle
          cx="13"
          cy="21.6"
          r="2.1"
          fill="#fbbf24"
          stroke="#78350f"
          strokeWidth="0.8"
        />

        {/* Top Half: 6 Pips */}
        <circle cx="8" cy="7" r="1.9" fill="#18181b" />
        <circle cx="18" cy="7" r="1.9" fill="#18181b" />
        <circle cx="8" cy="12" r="1.9" fill="#18181b" />
        <circle cx="18" cy="12" r="1.9" fill="#18181b" />
        <circle cx="8" cy="17" r="1.9" fill="#18181b" />
        <circle cx="18" cy="17" r="1.9" fill="#18181b" />

        {/* Bottom Half: 4 Pips (Crimson/Bronze Accent) */}
        <circle cx="8.5" cy="28" r="2.1" fill="#991b1b" />
        <circle cx="17.5" cy="28" r="2.1" fill="#991b1b" />
        <circle cx="8.5" cy="36" r="2.1" fill="#991b1b" />
        <circle cx="17.5" cy="36" r="2.1" fill="#991b1b" />
      </g>

      {/* Golden Moroccan Sparkle */}
      <path
        d="M15 9.5L16 12L18.5 13L16 14L15 16.5L14 14L11.5 13L14 12L15 9.5Z"
        fill="#fef08a"
      />
    </svg>
  );
}
