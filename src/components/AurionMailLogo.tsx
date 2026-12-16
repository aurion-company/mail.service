"use client";

import React from "react";

interface AurionMailLogoProps {
  compact?: boolean;
  className?: string;
}

function generateRingDots(
  cx: number,
  cy: number,
  radius: number,
  count: number,
  dotRadius: number,
  gapStartDeg: number,
  gapEndDeg: number
) {
  const dots: { x: number; y: number; r: number; key: string }[] = [];
  for (let i = 0; i < count; i++) {
    const deg = (i * 360) / count;
    // Normaliza ângulo para [-180, 180]
    const norm = deg > 180 ? deg - 360 : deg;
    if (norm >= gapStartDeg && norm <= gapEndDeg) continue;
    const rad = (deg * Math.PI) / 180;
    dots.push({
      x: Number((cx + radius * Math.cos(rad)).toFixed(2)),
      y: Number((cy + radius * Math.sin(rad)).toFixed(2)),
      r: dotRadius,
      key: `${radius}-${i}`,
    });
  }
  return dots;
}

export function AurionMailLogo({ compact = false, className = "" }: AurionMailLogoProps) {
  const cx = 64;
  const cy = 64;

  // 3 anéis concêntricos com abertura no quadrante superior direito (onde o swoosh atravessa)
  const outerDots = generateRingDots(cx, cy, 56, 36, 3.0, -30, -2);
  const midDots = generateRingDots(cx, cy, 48, 30, 2.5, -32, 0);
  const innerDots = generateRingDots(cx, cy, 40, 24, 1.9, -35, 3);

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        viewBox="0 0 142 128"
        className={compact ? "h-9 w-auto shrink-0" : "h-14 w-auto shrink-0"}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="AurionMail"
      >
        <defs>
          <linearGradient id="aurion-dots-grad" x1="10" y1="10" x2="115" y2="115" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#8C0052" />
            <stop offset="55%" stopColor="#6D0042" />
            <stop offset="100%" stopColor="#2B0022" />
          </linearGradient>
          <linearGradient id="aurion-a-grad" x1="30" y1="92" x2="128" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#9A005B" />
            <stop offset="48%" stopColor="#69003F" />
            <stop offset="82%" stopColor="#2A001E" />
            <stop offset="100%" stopColor="#0D000A" />
          </linearGradient>
        </defs>

        {/* Anéis de pontos */}
        <g fill="url(#aurion-dots-grad)">
          {outerDots.map((d) => (
            <circle key={d.key} cx={d.x} cy={d.y} r={d.r} />
          ))}
          {midDots.map((d) => (
            <circle key={d.key} cx={d.x} cy={d.y} r={d.r} />
          ))}
          {innerDots.map((d) => (
            <circle key={d.key} cx={d.x} cy={d.y} r={d.r} />
          ))}
        </g>

        {/* Letra A estilizada (perna esquerda + ápice + parte superior direita) */}
        <path
          d="M64 26 L30 92 L46 92 L64 54 L70 66 L80 61 L64 26 Z"
          fill="url(#aurion-a-grad)"
        />
        {/* Base da perna direita do A abaixo do swoosh */}
        <path
          d="M75 74 L85 92 L99 92 L85 68 Z"
          fill="url(#aurion-a-grad)"
        />
        {/* Swoosh curvo cortando o A e saindo pela abertura dos pontos */}
        <path
          d="M44 92 C60 72, 86 55, 134 40 C98 46, 67 60, 44 82 Z"
          fill="url(#aurion-a-grad)"
        />
      </svg>

      <div className="flex flex-col leading-none">
        <span
          className={`font-extrabold tracking-[0.12em] text-[#341E55] dark:text-white ${
            compact ? "text-sm" : "text-xl"
          }`}
        >
          AURION CO.
        </span>
        <span
          className={`font-bold tracking-[0.34em] uppercase text-[#8C0052] dark:text-fuchsia-400 ${
            compact ? "text-[9px] mt-0.5" : "text-[11px] mt-1"
          }`}
        >
          MAIL
        </span>
      </div>
    </div>
  );
}
