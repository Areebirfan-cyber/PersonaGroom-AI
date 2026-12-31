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
        <span className="text-xs font-bold uppercase tracking-wider text-[#A8A39B]">
          Size | سائز
        </span>
        <span className="text-xs font-semibold text-[#DFC07A]">{selectedSize}</span>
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
                  ? 'border-[#D6B36A] bg-[#D6B36A] text-[#090A0D] shadow-sm'
                  : 'border-[#D6B36A]/18 bg-white/[0.04] text-[#FAF6F0]/85 hover:border-[#D6B36A]/42 hover:bg-white/[0.07]'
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

