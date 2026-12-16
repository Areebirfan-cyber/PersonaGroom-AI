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
            className={`flex flex-col items-start rounded-xl border px-2 py-2 text-left transition cursor-pointer ${
              active
                ? 'border-purple-500 bg-purple-600/25 text-[#F9FAFB] shadow-sm'
                : 'border-zinc-800 bg-zinc-950/60 text-zinc-200 hover:border-zinc-700 hover:bg-zinc-900'
            }`}
          >
            <span className="text-xs font-bold leading-tight">{spec.label}</span>
            <span className="mt-1 text-[11px] leading-tight text-zinc-400 line-clamp-2">
              {spec.urduNote}
            </span>
          </button>
        );
      })}
    </div>
  );
};

