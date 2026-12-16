import React from 'react';
import { SIZE_OPTIONS, SizeCode } from './types';

interface SizeSelectorProps {
  selectedSize: SizeCode;
  onChange: (size: SizeCode) => void;
}

const COMPACT_SIZES: SizeCode[] = ['XS', 'S', 'M', 'L', 'XL'];

export const SizeSelector: React.FC<SizeSelectorProps> = ({ selectedSize, onChange }) => {
  const sizeItems = SIZE_OPTIONS.filter((opt) => COMPACT_SIZES.includes(opt.id));

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
          Size | سائز
        </span>
        <span className="text-xs font-semibold text-purple-300">{selectedSize}</span>
      </div>

      <div className="grid grid-cols-5 gap-1.5">
        {sizeItems.map((opt) => {
          const active = selectedSize === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              className={`min-h-[36px] rounded-lg border text-xs font-bold transition cursor-pointer ${
                active
                  ? 'border-purple-400 bg-purple-600 text-[#F9FAFB] shadow-sm'
                  : 'border-zinc-800 bg-zinc-950/70 text-zinc-200 hover:border-zinc-700 hover:bg-zinc-800'
              }`}
            >
              {opt.id}
            </button>
          );
        })}
      </div>
    </div>
  );
};

