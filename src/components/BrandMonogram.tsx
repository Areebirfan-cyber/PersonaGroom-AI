import React from 'react';

interface BrandMonogramProps {
  className?: string;
  svgClassName?: string;
}

/**
 * Custom luxury Pakistani Couture & AI brand crest emblem combining a Royal Mughal arch,
 * tailored Sherwani/Bandhgala collar V, couture placket dots, and a 4-point AI sparkle.
 */
export const BrandMonogram: React.FC<BrandMonogramProps> = ({
  className = 'w-12 h-12',
  svgClassName = 'w-12 h-12 drop-shadow-sm',
}) => {
  return (
    <div
      className={`shrink-0 flex items-center justify-center ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className={svgClassName}>
        <defs>
          <linearGradient id="pgObsidianBg" x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1e1e22" />
            <stop offset="50%" stopColor="#121215" />
            <stop offset="100%" stopColor="#09090b" />
          </linearGradient>
          <linearGradient id="pgChampagneGold" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="40%" stopColor="#e8c574" />
            <stop offset="75%" stopColor="#d4af37" />
            <stop offset="100%" stopColor="#92400e" />
          </linearGradient>
        </defs>
        {/* Deep Obsidian Luxury Seal With Champagne Gold Rim */}
        <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#pgObsidianBg)" stroke="url(#pgChampagneGold)" strokeWidth="2" />
        {/* Inner Couture Hairline Frame */}
        <rect x="7" y="7" width="50" height="50" rx="12" stroke="url(#pgChampagneGold)" strokeWidth="0.75" strokeOpacity="0.65" />
        {/* Royal 4-Point AI Sparkle Star */}
        <path d="M32 11.5L33.5 14.8L36.8 16.3L33.5 17.8L32 21.1L30.5 17.8L27.2 16.3L30.5 14.8L32 11.5Z" fill="url(#pgChampagneGold)" />
        {/* Classic Luxury Serif PG Monogram */}
        <text
          x="32"
          y="40.5"
          textAnchor="middle"
          fill="url(#pgChampagneGold)"
          fontFamily="Georgia, 'Times New Roman', serif"
          fontWeight="700"
          fontSize="23.5"
          letterSpacing="-0.8"
        >
          PG
        </text>
        {/* Couture Stitch Accent Line & Gold Studs */}
        <path d="M20 46H44" stroke="url(#pgChampagneGold)" strokeWidth="1.2" strokeLinecap="round" />
        <circle cx="32" cy="50" r="1.3" fill="#e8c574" />
        <circle cx="26.5" cy="50" r="0.9" fill="#e8c574" fillOpacity="0.8" />
        <circle cx="37.5" cy="50" r="0.9" fill="#e8c574" fillOpacity="0.8" />
      </svg>
    </div>
  );
};
