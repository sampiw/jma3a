import React from "react";

export function Hez23DIcon({ className = "w-12 h-12" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <defs>
        {/* Moroccan Café Emerald Backdrop */}
        <linearGradient
          id="hez2Bg"
          x1="4"
          y1="4"
          x2="60"
          y2="60"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#059669" />
          <stop offset="52%" stopColor="#064e3b" />
          <stop offset="100%" stopColor="#1c120b" />
        </linearGradient>

        {/* Warm Gold Radial Glow */}
        <radialGradient
          id="hez2Glow"
          cx="32"
          cy="34"
          r="24"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#064e3b" stopOpacity="0" />
        </radialGradient>

        {/* Crimson Fiery +2 Pill */}
        <linearGradient
          id="hez2Fire"
          x1="0"
          y1="0"
          x2="1"
          y2="1"
        >
          <stop offset="0%" stopColor="#fb923c" />
          <stop offset="55%" stopColor="#ef4444" />
          <stop offset="100%" stopColor="#991b1b" />
        </linearGradient>

        {/* Parchment Carta Face */}
        <linearGradient
          id="hez2Ivory"
          x1="12"
          y1="10"
          x2="50"
          y2="54"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#fffdf7" />
          <stop offset="100%" stopColor="#fde68a" />
        </linearGradient>

        {/* Moroccan Gold Coin */}
        <radialGradient id="hez2Coin" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="55%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </radialGradient>
      </defs>

      {/* Rounded Moroccan Tile Frame */}
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="16"
        fill="url(#hez2Bg)"
        stroke="#fbbf24"
        strokeWidth="2.4"
      />
      <circle cx="32" cy="34" r="24" fill="url(#hez2Glow)" />

      {/* Back Card: Wild 7 Carta (tilted left) */}
      <g transform="translate(10, 14) rotate(-14 13 20)">
        <rect
          x="1"
          y="1"
          width="25"
          height="37"
          rx="4.5"
          fill="url(#hez2Ivory)"
          stroke="#7c3aed"
          strokeWidth="1.5"
        />
        <text
          x="7.5"
          y="12"
          fill="#7c3aed"
          fontSize="9"
          fontWeight="900"
          fontFamily="system-ui, sans-serif"
          textAnchor="middle"
        >
          7
        </text>
        <path
          d="M13.5 14L15.4 18.4L20 20.2L15.4 22L13.5 26.5L11.6 22L7 20.2L11.6 18.4L13.5 14Z"
          fill="#7c3aed"
        />
      </g>

      {/* Front Card: Iconic Moroccan "2 Dheb" Carta (tilted right) */}
      <g transform="translate(24, 12) rotate(10 15 21)">
        <rect
          x="1"
          y="1"
          width="29"
          height="41"
          rx="5"
          fill="url(#hez2Ivory)"
          stroke="#dc2626"
          strokeWidth="1.8"
        />
        <rect
          x="4"
          y="4"
          width="23"
          height="35"
          rx="2.8"
          fill="none"
          stroke="#d97706"
          strokeWidth="0.9"
          strokeOpacity="0.65"
        />

        <text
          x="8.5"
          y="13"
          fill="#b45309"
          fontSize="9.5"
          fontWeight="900"
          fontFamily="system-ui, sans-serif"
          textAnchor="middle"
        >
          2
        </text>

        {/* Gold Coin Top */}
        <circle
          cx="15.5"
          cy="14.5"
          r="4.2"
          fill="url(#hez2Coin)"
          stroke="#78350f"
          strokeWidth="0.9"
        />

        {/* Gold Coin Bottom */}
        <circle
          cx="15.5"
          cy="30.5"
          r="4.2"
          fill="url(#hez2Coin)"
          stroke="#78350f"
          strokeWidth="0.9"
        />

        {/* Fiery Center +2 Medallion */}
        <circle
          cx="15.5"
          cy="22.5"
          r="6.6"
          fill="url(#hez2Fire)"
          stroke="#fef08a"
          strokeWidth="1.3"
        />
        <text
          x="15.5"
          y="25.2"
          fill="#ffffff"
          fontSize="7.4"
          fontWeight="900"
          fontFamily="system-ui, sans-serif"
          textAnchor="middle"
        >
          +2
        </text>
      </g>

      {/* Top-Right Spark Star */}
      <path
        d="M50 11L51.2 13.8L54 15L51.2 16.2L50 19L48.8 16.2L46 15L48.8 13.8L50 11Z"
        fill="#fef08a"
      />
    </svg>
  );
}
