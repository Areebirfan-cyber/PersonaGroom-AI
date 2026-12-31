import React from 'react';
import { FIT_OPTIONS, FitType } from './types';

interface FitSelectorProps {
  selectedFit: FitType;
  onChange: (fit: FitType) => void;
}

const COMPACT_FITS: FitType[] = ['slim', 'regular', 'relaxed'];

export const FitSelector: React.FC<FitSelectorProps> = ({ selectedFit, onChange }) => {
  const fitItems = FIT_OPTIONS.filter((f) => COMPACT_FITS.includes(f.id));
  const activeSpec = FIT_OPTIONS.find((f) => f.id === selectedFit);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-[#A8A39B]">
          Fit | فٹنگ
        </span>
        <span className="text-xs font-medium text-[#DFC07A]">
          {activeSpec?.label}
        </span>
      </div>

      <div className="space-y-1.5">
        {fitItems.map((fit) => {
          const active = selectedFit === fit.id;
          return (
            <button
              key={fit.id}
              type="button"
              onClick={() => onChange(fit.id)}
              className={`w-full rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                active
                  ? 'border-[#D6B36A]/55 bg-[#D6B36A]/[0.14] text-[#FAF6F0] shadow-sm'
                  : 'border-[#D6B36A]/18 bg-white/[0.04] text-[#FAF6F0]/85 hover:border-[#D6B36A]/40 hover:bg-white/[0.07]'
              }`}
            >
              <div className="text-xs font-bold">{fit.label}</div>
              <div className="mt-0.5 text-[11px] text-[#A8A39B]">{fit.easeDesc}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

