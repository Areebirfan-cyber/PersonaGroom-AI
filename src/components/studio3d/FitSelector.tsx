import React from 'react';
import { Scissors } from 'lucide-react';
import { FIT_OPTIONS, FitType } from './types';

interface FitSelectorProps {
  selectedFit: FitType;
  onChange: (fit: FitType) => void;
}

export const FitSelector: React.FC<FitSelectorProps> = ({ selectedFit, onChange }) => {
  const activeSpec = FIT_OPTIONS.find((f) => f.id === selectedFit);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-300">
          <Scissors size={13} className="text-purple-400" />
          <span>Tailoring Fit</span>
        </span>
        <span className="text-[11px] font-medium text-emerald-400">
          {activeSpec?.label}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {FIT_OPTIONS.map((fit) => {
          const active = selectedFit === fit.id;
          return (
            <button
              key={fit.id}
              type="button"
              onClick={() => onChange(fit.id)}
              className={`min-h-[36px] rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                active
                  ? 'border-purple-500 bg-purple-600/25 text-white'
                  : 'border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900'
              }`}
            >
              {fit.label}
            </button>
          );
        })}
      </div>

      {activeSpec && (
        <p className="text-[11px] text-zinc-400 leading-snug">{activeSpec.easeDesc}</p>
      )}
    </div>
  );
};
