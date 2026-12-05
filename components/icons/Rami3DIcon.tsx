import React from "react";

export function Rami3DIcon({ className = "w-12 h-12" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <defs>
        <linearGradient id="ramiEmeraldTile" x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0f766e" />
          <stop offset="52%" stopColor="#064e3b" />
          <stop offset="100%" stopColor="#1c120b" />
        </linearGradient>

        <linearGradient id="ramiGoldBadge" x1="16" y1="36" x2="48" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="55%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>

        <linearGradient id="ramiJokerCard" x1="22" y1="8" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#faf5ff" />
          <stop offset="100%" stopColor="#ddd6fe" />
        </linearGradient>

        <linearGradient id="ramiIvoryCard" x1="8" y1="10" x2="36" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fffef8" />
          <stop offset="100%" stopColor="#fde68a" />
        </linearGradient>
      </defs>

      {/* Rounded Moroccan Café Tile */}
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="16"
        fill="url(#ramiEmeraldTile)"
        stroke="#fbbf24"
        strokeWidth="2.4"
      />

      {/* Left Card: Ace of Spades */}
      <g transform="translate(8, 12) rotate(-14 12 18)">
        <rect
          x="1"
          y="1"
          width="22"
          height="32"
          rx="4"
          fill="url(#ramiIvoryCard)"
          stroke="#d97706"
          strokeWidth="1.2"
        />
        <text
          x="7"
          y="11"
          fill="#0f172a"
          fontSize="8.5"
          fontWeight="900"
          fontFamily="system-ui, sans-serif"
          textAnchor="middle"
        >
          A
        </text>
        <text
          x="12"
          y="23"
          fill="#0f172a"
          fontSize="13"
          fontFamily="system-ui, sans-serif"
          textAnchor="middle"
        >
          ♠
        </text>
      </g>

      {/* Right Card: King of Hearts */}
      <g transform="translate(33, 12) rotate(14 12 18)">
        <rect
          x="1"
          y="1"
          width="22"
          height="32"
          rx="4"
          fill="url(#ramiIvoryCard)"
          stroke="#d97706"
          strokeWidth="1.2"
        />
        <text
          x="7"
          y="11"
          fill="#dc2626"
          fontSize="8.5"
          fontWeight="900"
          fontFamily="system-ui, sans-serif"
          textAnchor="middle"
        >
          K
        </text>
        <text
          x="12"
          y="23"
          fill="#dc2626"
          fontSize="13"
          fontFamily="system-ui, sans-serif"
          textAnchor="middle"
        >
          ♥
        </text>
      </g>

      {/* Center Card: Moroccan Star Joker */}
      <g transform="translate(20, 8)">
        <rect
          x="1"
          y="1"
          width="23"
          height="34"
          rx="4.2"
          fill="url(#ramiJokerCard)"
          stroke="#9333ea"
          strokeWidth="1.5"
        />
        <path
          d="M12.5 9L14.6 14.2L20 16.3L14.6 18.4L12.5 23.6L10.4 18.4L5 16.3L10.4 14.2L12.5 9Z"
          fill="#f59e0b"
          stroke="#6b21a8"
          strokeWidth="1"
        />
        <circle cx="12.5" cy="16.3" r="2.6" fill="#6b21a8" />
        <text
          x="12.5"
          y="30.5"
          fill="#6b21a8"
          fontSize="5.4"
          fontWeight="900"
          fontFamily="system-ui, sans-serif"
          textAnchor="middle"
        >
          JOKER
        </text>
      </g>

      {/* Iconic Golden Moroccan "71" Medallion Pill */}
      <rect
        x="15"
        y="40"
        width="34"
        height="16"
        rx="8"
        fill="url(#ramiGoldBadge)"
        stroke="#78350f"
        strokeWidth="1.5"
      />
      <text
        x="32"
        y="51.6"
        fill="#451a03"
        fontSize="11.5"
        fontWeight="900"
        fontFamily="system-ui, sans-serif"
        textAnchor="middle"
      >
        71
      </text>
    </svg>
  );
}
