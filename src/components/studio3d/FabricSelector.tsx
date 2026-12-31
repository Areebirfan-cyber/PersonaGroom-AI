import React from 'react';
import { FABRIC_SPECS, FabricType } from './types';

interface FabricSelectorProps {
  selectedFabric: FabricType;
  onChange: (fabric: FabricType) => void;
}

const FABRIC_LIST: FabricType[] = [
  'cotton',
  'polyester',
  'linen',
  'wool',
  'silk',
  'satin',
  'velvet',
  'denim',
  'chiffon',
];

export const FabricSelector: React.FC<FabricSelectorProps> = ({
  selectedFabric,
  onChange,
}) => {
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {FABRIC_LIST.map((fabId) => {
        const spec = FABRIC_SPECS[fabId];
        const active = selectedFabric === fabId;
        return (
          <button
            key={fabId}
            type="button"
            onClick={() => onChange(fabId)}
            className={`flex flex-col items-start rounded-xl border px-2.5 py-2 text-left transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 cursor-pointer ${
              active
                ? 'border-[#DEC07A]/60 bg-[#DEC07A]/[0.14] text-[#FAF6F0] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_6px_16px_-10px_rgba(222,192,122,0.5)]'
                : 'border-white/[0.08] bg-white/[0.03] text-[#FAF6F0]/88 hover:border-white/[0.18] hover:bg-white/[0.06]'
            }`}
          >
            <span className="text-xs font-semibold leading-tight tracking-wide">{spec.label}</span>
            <span dir="rtl" className="mt-1 text-[11px] leading-snug text-[#B8B2A8] line-clamp-2">
              {spec.urduNote}
            </span>
          </button>
        );
      })}
    </div>
  );
};

