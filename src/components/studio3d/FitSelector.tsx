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
        <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
          Fit | فٹنگ
        </span>
        <span className="text-xs font-medium text-emerald-400">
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
                  ? 'border-purple-500 bg-purple-600/25 text-[#F9FAFB] shadow-sm'
                  : 'border-zinc-800 bg-zinc-950/60 text-zinc-200 hover:border-zinc-700 hover:bg-zinc-900'
              }`}
            >
              <div className="text-xs font-bold">{fit.label}</div>
              <div className="mt-0.5 text-[11px] text-zinc-400">{fit.easeDesc}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

