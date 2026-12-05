import React from "react";

export function Ronda3DIcon({ className = "w-12 h-12" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <defs>
        {/* Deep Moroccan Café Emerald Felt Backdrop */}
        <linearGradient id="rondaEmeraldBg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10b981" />
          <stop offset="50%" stopColor="#065f46" />
          <stop offset="100%" stopColor="#022c22" />
        </linearGradient>

        {/* Warm Brass Glow */}
        <radialGradient id="rondaGoldGlow" cx="32" cy="34" r="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fde047" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#064e3b" stopOpacity="0" />
        </radialGradient>

        {/* Moroccan Gold Dinar Coin */}
        <radialGradient id="rondaCoin" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="55%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </radialGradient>

        {/* Crimson Carta Back */}
        <linearGradient id="rondaBackCard" x1="12" y1="14" x2="32" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#dc2626" />
          <stop offset="100%" stopColor="#7f1d1d" />
        </linearGradient>

        {/* Warm Ivory Carta Front */}
        <linearGradient id="rondaIvory" x1="24" y1="12" x2="52" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fffdf7" />
          <stop offset="100%" stopColor="#fde68a" />
        </linearGradient>
      </defs>

      {/* Rounded Moroccan Tile Frame */}
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="16"
        fill="url(#rondaEmeraldBg)"
        stroke="#fbbf24"
        strokeWidth="2.4"
      />

      <circle cx="32" cy="34" r="23" fill="url(#rondaGoldGlow)" />

      {/* Back Card (Royal Crimson & Gold Moroccan Carta Back, tilted left) */}
      <g transform="translate(11, 14) rotate(-14 14 20)">
        <rect
          x="1"
          y="1"
          width="26"
          height="38"
          rx="4.5"
          fill="#fffbeb"
          stroke="#b45309"
          strokeWidth="1.2"
        />
        <rect
          x="3.8"
          y="3.8"
          width="20.4"
          height="32.4"
          rx="2.6"
          fill="url(#rondaBackCard)"
          stroke="#fbbf24"
          strokeWidth="1"
        />
        {/* 8-point star on card back */}
        <path
          d="M14 13L15.8 17.2L20 19L15.8 20.8L14 25L12.2 20.8L8 19L12.2 17.2L14 13Z"
          fill="#fbbf24"
        />
      </g>

      {/* Front Card (Authentic Moroccan Gold Coin "1 Dheb / As" Carta, tilted right) */}
      <g transform="translate(26, 13) rotate(11 14 20)">
        <rect
          x="1"
          y="1"
          width="28"
          height="40"
          rx="4.8"
          fill="url(#rondaIvory)"
          stroke="#d97706"
          strokeWidth="1.5"
        />
        <rect
          x="4"
          y="4"
          width="22"
          height="34"
          rx="2.6"
          fill="none"
          stroke="#d97706"
          strokeWidth="0.9"
          strokeOpacity="0.7"
        />

        {/* Corner numeral 7 (Iconic Moroccan 7 Dheb!) */}
        <text
          x="8.2"
          y="12.5"
          fill="#b45309"
          fontSize="8.5"
          fontWeight="900"
          fontFamily="system-ui, sans-serif"
          textAnchor="middle"
        >
          7
        </text>

        {/* Central Moroccan Gold Coin Emblem */}
        <circle
          cx="15"
          cy="22"
          r="7.4"
          fill="url(#rondaCoin)"
          stroke="#78350f"
          strokeWidth="1.1"
        />
        <path
          d="M15 17.2L16.3 20.3L19.5 21.6L16.3 22.9L15 26L13.7 22.9L10.5 21.6L13.7 20.3L15 17.2Z"
          fill="#92400e"
        />
        <circle cx="15" cy="21.6" r="1.5" fill="#fef08a" />
      </g>

      {/* Sparkling Golden Moroccan Star Accent (Top-Left) */}
      <path
        d="M14 10L15.1 12.6L17.7 13.7L15.1 14.8L14 17.4L12.9 14.8L10.3 13.7L12.9 12.6L14 10Z"
        fill="#fef08a"
      />
    </svg>
  );
}
