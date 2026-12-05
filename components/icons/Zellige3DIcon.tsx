"use client";

import React from "react";

export function Zellige3DIcon({ className = "w-14 h-14" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Zellige 3D Royal Mosaic"
    >
      <defs>
        <linearGradient id="zelBg" x1="0" y1="0" x2="120" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1e1b4b" />
          <stop offset="50%" stopColor="#0f172a" />
          <stop offset="100%" stopColor="#451a03" />
        </linearGradient>
        <linearGradient id="zelGold" x1="15" y1="15" x2="105" y2="105" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
        <linearGradient id="zelCobalt" x1="20" y1="20" x2="100" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="50%" stopColor="#1d4ed8" />
          <stop offset="100%" stopColor="#1e3a8a" />
        </linearGradient>
        <linearGradient id="zelEmerald" x1="100" y1="20" x2="20" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
      </defs>

      {/* Rounded carved cedar & brass tile frame */}
      <rect x="6" y="6" width="108" height="108" rx="24" fill="url(#zelBg)" stroke="url(#zelGold)" strokeWidth="4" />

      {/* 4 corner terracotta & emerald accent diamonds */}
      <polygon points="24,18 32,26 24,34 16,26" fill="#dc2626" stroke="#fde047" strokeWidth="1.5" />
      <polygon points="96,18 104,26 96,34 88,26" fill="#059669" stroke="#fde047" strokeWidth="1.5" />
      <polygon points="24,86 32,94 24,102 16,94" fill="#059669" stroke="#fde047" strokeWidth="1.5" />
      <polygon points="96,86 104,94 96,102 88,94" fill="#dc2626" stroke="#fde047" strokeWidth="1.5" />

      {/* 8-point Moroccan Khatam Star (two overlapping rotated squares) */}
      <rect
        x="30"
        y="30"
        width="60"
        height="60"
        rx="4"
        fill="url(#zelCobalt)"
        stroke="url(#zelGold)"
        strokeWidth="3"
      />
      <rect
        x="30"
        y="30"
        width="60"
        height="60"
        rx="4"
        transform="rotate(45 60 60)"
        fill="url(#zelEmerald)"
        fillOpacity="0.88"
        stroke="url(#zelGold)"
        strokeWidth="3"
      />

      {/* Inner jewel star */}
      <polygon
        points="60,30 68,48 88,48 72,60 88,72 68,72 60,90 52,72 32,72 48,60 32,48 52,48"
        fill="#fef9c3"
        stroke="#d97706"
        strokeWidth="2"
      />
      <circle cx="60" cy="60" r="11" fill="url(#zelCobalt)" stroke="#fef08a" strokeWidth="2.5" />
      <circle cx="60" cy="60" r="4" fill="#fde047" />
    </svg>
  );
}
