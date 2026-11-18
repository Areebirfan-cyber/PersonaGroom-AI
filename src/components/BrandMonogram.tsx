import React from 'react';

interface BrandMonogramProps {
  className?: string;
}

/**
 * Bespoke luxury atelier monogram combining a tailored diamond-lapel crest
 * with a crisp 4-point couture spark in 1.75px vector stroke.
 */
export const BrandMonogram: React.FC<BrandMonogramProps> = ({ className = 'w-10 h-10' }) => {
  return (
    <div
      className={`relative shrink-0 flex items-center justify-center rounded-xl border border-primary/35 bg-gradient-to-br from-primary/20 via-primary/8 to-transparent shadow-sm backdrop-blur-md ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-6 h-6 text-primary"
      >
        {/* Outer Architectural Atelier Diamond Crest */}
        <path
          d="M18 3.5L31.5 17.5L18 32.5L4.5 17.5L18 3.5Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
          strokeOpacity="0.88"
        />
        {/* Inner Tailored Sherwani / Band Collar Lapel V-Lines */}
        <path
          d="M11.5 11.2L18 20.8L24.5 11.2"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Crisp Bespoke 4-Point AI Spark at Crest Center */}
        <path
          d="M18 8.2L19.15 11.35L22.3 12.5L19.15 13.65L18 16.8L16.85 13.65L13.7 12.5L16.85 11.35L18 8.2Z"
          fill="currentColor"
        />
        {/* Subtle Stitch Horizon Mark */}
        <path
          d="M15.2 25.5H20.8"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeOpacity="0.7"
        />
      </svg>
    </div>
  );
};
