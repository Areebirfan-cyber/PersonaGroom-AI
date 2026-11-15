import React from 'react';
import { Layers } from 'lucide-react';
import { FABRIC_SPECS, FabricType } from './types';

interface FabricSelectorProps {
  selectedFabric: FabricType;
  onChange: (fabric: FabricType) => void;
}

const FABRIC_LIST: FabricType[] = [
  'wool',
  'cotton',
  'denim',
  'silk',
  'linen',
  'polyester',
  'velvet',
  'leather',
  'satin',
];

export const FabricSelector: React.FC<FabricSelectorProps> = ({
  selectedFabric,
  onChange,
}) => {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-300">
          <Layers size={13} className="text-purple-400" />
          <span>Fabric Material</span>
        </span>
        <span className="text-[11px] font-medium text-zinc-400">
          {FABRIC_SPECS[selectedFabric].weightGsm}
        </span>
      </div>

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
                  ? 'border-purple-500 bg-purple-600/25 text-white shadow-sm'
                  : 'border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900'
              }`}
            >
              <span className="text-xs font-semibold leading-tight">{spec.label}</span>
              <span className="mt-0.5 text-[10px] text-zinc-400 line-clamp-1">
                {spec.finish}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
