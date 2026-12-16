import React from 'react';
import { AvatarGender } from './types';

interface AvatarSelectorProps {
  gender: AvatarGender;
  onChange: (gender: AvatarGender) => void;
}

export const AvatarSelector: React.FC<AvatarSelectorProps> = ({ gender, onChange }) => {
  return (
    <div
      role="group"
      aria-label="Select Avatar Gender"
      className="inline-flex items-center rounded-xl border border-zinc-700/80 bg-zinc-900 p-1 shadow-inner"
    >
      <button
        type="button"
        onClick={() => onChange('male')}
        className={`min-h-[38px] rounded-lg px-4 py-1.5 text-sm font-semibold tracking-wide transition cursor-pointer whitespace-nowrap ${
          gender === 'male'
            ? 'bg-purple-600 text-[#F9FAFB] shadow-sm'
            : 'text-zinc-300 hover:text-white hover:bg-zinc-800/80'
        }`}
      >
        Male
      </button>
      <span className="px-0.5 text-zinc-600 select-none text-sm">|</span>
      <button
        type="button"
        onClick={() => onChange('female')}
        className={`min-h-[38px] rounded-lg px-4 py-1.5 text-sm font-semibold tracking-wide transition cursor-pointer whitespace-nowrap ${
          gender === 'female'
            ? 'bg-purple-600 text-[#F9FAFB] shadow-sm'
            : 'text-zinc-300 hover:text-white hover:bg-zinc-800/80'
        }`}
      >
        Female
      </button>
    </div>
  );
};
