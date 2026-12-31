import React from 'react';
import { Theme } from '../types';

interface AtelierBackdropProps {
  theme?: Theme;
}

export const AtelierBackdrop: React.FC<AtelierBackdropProps> = ({ theme = 'light' }) => {
  const isDark = theme === 'dark';

  return (
    <div aria-hidden="true" className="atelier-backdrop">
      <div className="atelier-orb atelier-orb-1" />
      <div className="atelier-orb atelier-orb-2" />
      <div className="atelier-orb atelier-orb-3" />

      {/* Flowing Layered Silk & Satin Drapery Atmosphere */}
      <svg
        className="absolute inset-0 h-full w-full pointer-events-none select-none"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="silkBurgundy" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={isDark ? '#2A0A14' : '#3C0E1B'} stopOpacity={isDark ? '0.88' : '0.96'} />
            <stop offset="48%" stopColor={isDark ? '#581528' : '#6B1D2F'} stopOpacity={isDark ? '0.78' : '0.94'} />
            <stop offset="100%" stopColor={isDark ? '#7B253B' : '#8F3147'} stopOpacity={isDark ? '0.45' : '0.78'} />
          </linearGradient>

          <linearGradient id="silkChampagne" x1="0%" y1="50%" x2="100%" y2="20%">
            <stop offset="0%" stopColor={isDark ? '#6D5224' : '#B98E44'} stopOpacity={isDark ? '0.45' : '0.72'} />
            <stop offset="45%" stopColor={isDark ? '#D6B36A' : '#E5C883'} stopOpacity={isDark ? '0.52' : '0.82'} />
            <stop offset="100%" stopColor={isDark ? '#F5DFAA' : '#FAF0DA'} stopOpacity={isDark ? '0.26' : '0.68'} />
          </linearGradient>

          <linearGradient id="silkIvoryShear" x1="10%" y1="0%" x2="90%" y2="100%">
            <stop offset="0%" stopColor={isDark ? '#FFFFFF' : '#FFFDF9'} stopOpacity={isDark ? '0.075' : '0.72'} />
            <stop offset="55%" stopColor={isDark ? '#D6B36A' : '#EFE0C6'} stopOpacity={isDark ? '0.055' : '0.42'} />
            <stop offset="100%" stopColor={isDark ? '#141518' : '#E2C9A2'} stopOpacity={isDark ? '0.02' : '0.22'} />
          </linearGradient>

          <linearGradient id="goldFilament" x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#D6B36A" stopOpacity="0" />
            <stop offset="35%" stopColor="#DFC07A" stopOpacity={isDark ? '0.55' : '0.68'} />
            <stop offset="68%" stopColor="#FFF0C7" stopOpacity={isDark ? '0.42' : '0.72'} />
            <stop offset="100%" stopColor="#D6B36A" stopOpacity="0" />
          </linearGradient>

          <radialGradient id="archHaze" cx="88%" cy="42%" r="36%">
            <stop offset="0%" stopColor={isDark ? '#D6B36A' : '#B58E58'} stopOpacity={isDark ? '0.08' : '0.13'} />
            <stop offset="65%" stopColor={isDark ? '#6B1D2F' : '#8A6B4A'} stopOpacity={isDark ? '0.04' : '0.06'} />
            <stop offset="100%" stopColor="transparent" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Subtle Architectural Arch Silhouette Hint on Right (Pakistani Heritage Depth) */}
        <g opacity={isDark ? 0.16 : 0.28}>
          <rect x="1080" y="120" width="360" height="720" fill="url(#archHaze)" />
          <path
            d="M1260 190 C1230 220 1200 245 1192 295 L1192 540 L1328 540 L1328 295 C1320 245 1290 220 1260 190 Z"
            fill={isDark ? 'rgba(214,179,106,0.035)' : 'rgba(138,107,74,0.065)'}
          />
          <path
            d="M1135 280 C1115 300 1098 318 1092 355 L1092 540 L1178 540 L1178 355 C1172 318 1155 300 1135 280 Z"
            fill={isDark ? 'rgba(214,179,106,0.025)' : 'rgba(138,107,74,0.045)'}
          />
          <path
            d="M1385 270 C1365 290 1348 308 1342 345 L1342 540 L1428 540 L1428 345 C1422 308 1405 290 1385 270 Z"
            fill={isDark ? 'rgba(214,179,106,0.025)' : 'rgba(138,107,74,0.045)'}
          />
          <circle
            cx="1260"
            cy="178"
            r="6"
            fill={isDark ? 'rgba(214,179,106,0.12)' : 'rgba(138,107,74,0.14)'}
          />
        </g>

        {/* Upper Flowing Pearl / Obsidian Silk Ribbon */}
        <path
          d="M-80 230 C190 95 450 285 780 185 C1060 100 1245 14 1520 96 L1520 -40 L-80 -40 Z"
          fill="url(#silkIvoryShear)"
        />
        <path
          d="M-60 285 C240 165 560 330 920 200 C1185 105 1335 45 1520 125"
          stroke="url(#goldFilament)"
          strokeWidth="1.8"
          fill="none"
        />

        {/* Mid-Canvas Sweep Silk Wave */}
        <path
          d="M120 900 C360 720 680 650 990 545 C1210 470 1345 350 1520 245 L1520 900 Z"
          fill="url(#silkIvoryShear)"
        />

        {/* Signature Sweeping Champagne Gold Silk Fold (Bottom Span) */}
        <path
          d="M-60 720 C175 615 390 775 685 785 C965 795 1170 645 1520 690 L1520 920 L-60 920 Z"
          fill="url(#silkChampagne)"
        />

        {/* Signature Deep Velvet Burgundy Silk Fold (Lower Left & Lower Right Anchor) */}
        <path
          d="M-70 435 C75 565 255 685 520 790 C695 858 845 880 1015 920 L-70 920 Z"
          fill="url(#silkBurgundy)"
        />
        <path
          d="M930 855 C1120 780 1280 635 1520 555 L1520 920 L840 920 Z"
          fill="url(#silkBurgundy)"
          opacity={isDark ? 0.62 : 0.85}
        />

        {/* Luminous Silk Crease Highlights */}
        <path
          d="M-50 470 C95 600 285 715 545 805 C715 865 880 878 1085 832 C1260 792 1385 682 1520 618"
          stroke="url(#goldFilament)"
          strokeWidth="2.2"
          fill="none"
        />
        <path
          d="M350 865 C640 760 960 660 1500 505"
          stroke="url(#goldFilament)"
          strokeWidth="1.25"
          opacity="0.7"
          fill="none"
        />
      </svg>
    </div>
  );
};
