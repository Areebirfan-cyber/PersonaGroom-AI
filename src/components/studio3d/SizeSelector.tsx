import React from 'react';
import { Ruler } from 'lucide-react';
import { SIZE_OPTIONS, SizeCode } from './types';

interface SizeSelectorProps {
  selectedSize: SizeCode;
  onChange: (size: SizeCode) => void;
}

export const SizeSelector: React.FC<SizeSelectorProps> = ({ selectedSize, onChange }) => {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-300">
          <Ruler size={13} className="text-purple-400" />
          <span>Garment Size</span>
        </span>
        <span className="text-[11px] font-semibold text-purple-300">{selectedSize}</span>
      </div>

      <div className="grid grid-cols-6 gap-1.5">
        {SIZE_OPTIONS.map((opt) => {
          const active = selectedSize === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              className={`min-h-[34px] rounded-lg border text-xs font-bold transition cursor-pointer ${
                active
                  ? 'border-purple-400 bg-purple-600 text-white shadow-sm'
                  : 'border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-800'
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
