import React from 'react';
import { AvatarGender } from './types';

interface AvatarSelectorProps {
  gender: AvatarGender;
  onChange: (gender: AvatarGender) => void;
}

export const AvatarSelector: React.FC<AvatarSelectorProps> = ({ gender, onChange }) => {
  const isFemale = gender === 'female';

  return (
    <div
      role="group"
      aria-label="Select Avatar Gender"
      className="relative grid w-[164px] lg:w-[186px] shrink-0 grid-cols-2 items-center rounded-full border border-white/[0.09] bg-zinc-900/45 p-1 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_10px_28px_-14px_rgba(0,0,0,0.65)]"
    >
      {/* Animated sliding champagne-gold active pill */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full bg-gradient-to-b from-[#EFE0B4] via-[#DEC07A] to-[#C29945] shadow-[0_4px_14px_-2px_rgba(222,192,122,0.45),inset_0_1px_0_rgba(255,255,255,0.55)] transition-transform duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isFemale ? 'translate-x-full' : 'translate-x-0'
        }`}
      />
      <button
        type="button"
        onClick={() => onChange('male')}
        aria-pressed={!isFemale}
        className={`relative z-10 min-h-[30px] lg:min-h-[32px] rounded-full px-3 py-1 text-xs lg:text-sm font-semibold tracking-wide transition-colors duration-200 cursor-pointer whitespace-nowrap ${
          !isFemale
            ? 'text-[#0B0C10]'
            : 'text-[#FAF6F0]/78 hover:text-[#FAF6F0]'
        }`}
      >
        Male
      </button>
      <button
        type="button"
        onClick={() => onChange('female')}
        aria-pressed={isFemale}
        className={`relative z-10 min-h-[30px] lg:min-h-[32px] rounded-full px-3 py-1 text-xs lg:text-sm font-semibold tracking-wide transition-colors duration-200 cursor-pointer whitespace-nowrap ${
          isFemale
            ? 'text-[#0B0C10]'
            : 'text-[#FAF6F0]/78 hover:text-[#FAF6F0]'
        }`}
      >
        Female
      </button>
    </div>
  );
};
