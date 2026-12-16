import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Layers, Palette, Scissors } from 'lucide-react';
import { BodyMeasurements, FABRIC_SPECS, FabricType, FitType, SizeCode } from './types';
import { FabricSelector } from './FabricSelector';
import { ColorSelector } from './ColorSelector';
import { SizeSelector } from './SizeSelector';
import { FitSelector } from './FitSelector';
import { MeasurementPanel } from './MeasurementPanel';

interface OutfitCustomizerProps {
  fabric: FabricType;
  onChangeFabric: (fabric: FabricType) => void;
  upperColor: string;
  lowerColor: string;
  shoeColor: string;
  accessoryColor: string;
  mannequinToneHex: string;
  hasSeparateBottom: boolean;
  onChangeUpperColor: (hex: string) => void;
  onChangeLowerColor: (hex: string) => void;
  onChangeShoeColor: (hex: string) => void;
  onChangeAccessoryColor: (hex: string) => void;
  onChangeMannequinTone: (hex: string) => void;
  size: SizeCode;
  onChangeSize: (size: SizeCode) => void;
  fit: FitType;
  onChangeFit: (fit: FitType) => void;
  measurements?: BodyMeasurements;
  onChangeMeasurement?: (key: keyof BodyMeasurements, value: number) => void;
  onResetMeasurements?: () => void;
}

export const OutfitCustomizer: React.FC<OutfitCustomizerProps> = ({
  fabric,
  onChangeFabric,
  upperColor,
  lowerColor,
  shoeColor,
  accessoryColor,
  mannequinToneHex,
  hasSeparateBottom,
  onChangeUpperColor,
  onChangeLowerColor,
  onChangeShoeColor,
  onChangeAccessoryColor,
  onChangeMannequinTone,
  size,
  onChangeSize,
  fit,
  onChangeFit,
  measurements,
  onChangeMeasurement,
  onResetMeasurements,
}) => {
  const [openSection, setOpenSection] = useState<'fabric' | 'color' | 'fit-size' | null>('fabric');

  const toggleSection = (section: 'fabric' | 'color' | 'fit-size') => {
    setOpenSection((prev) => (prev === section ? null : section));
  };

  const activeFabricLabel = FABRIC_SPECS[fabric]?.label || 'Fabric';
  const fitShortLabel =
    fit === 'slim' ? 'Slim' : fit === 'relaxed' ? 'Relaxed' : fit === 'oversized' ? 'Oversized' : 'Regular';

  return (
    <div className="space-y-2.5">
      {/* 1. Fabric | کپڑا (Default Open) */}
      <div className="overflow-hidden rounded-xl border border-zinc-800/90 bg-zinc-900/50">
        <button
          type="button"
          onClick={() => toggleSection('fabric')}
          aria-expanded={openSection === 'fabric'}
          className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition cursor-pointer ${
            openSection === 'fabric'
              ? 'bg-purple-600/15 text-[#F9FAFB] border-b border-zinc-800/80'
              : 'text-zinc-200 hover:bg-zinc-900'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Layers size={16} className="text-purple-400 shrink-0" />
            <span className="text-sm font-bold truncate">Fabric | کپڑا</span>
          </span>
          <span className="flex items-center gap-1.5 shrink-0">
            <span className="max-w-[92px] truncate rounded-md bg-zinc-800 px-1.5 py-0.5 text-xs font-semibold text-zinc-200">
              {activeFabricLabel}
            </span>
            {openSection === 'fabric' ? (
              <ChevronDown size={15} className="text-zinc-300" />
            ) : (
              <ChevronRight size={15} className="text-zinc-400" />
            )}
          </span>
        </button>

        {openSection === 'fabric' && (
          <div className="p-2.5">
            <FabricSelector selectedFabric={fabric} onChange={onChangeFabric} />
          </div>
        )}
      </div>

      {/* 2. Color | رنگ */}
      <div className="overflow-hidden rounded-xl border border-zinc-800/90 bg-zinc-900/50">
        <button
          type="button"
          onClick={() => toggleSection('color')}
          aria-expanded={openSection === 'color'}
          className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition cursor-pointer ${
            openSection === 'color'
              ? 'bg-amber-500/15 text-[#F9FAFB] border-b border-zinc-800/80'
              : 'text-zinc-200 hover:bg-zinc-900'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Palette size={16} className="text-amber-300 shrink-0" />
            <span className="text-sm font-bold truncate">Color | رنگ</span>
          </span>
          <span className="flex items-center gap-1.5 shrink-0">
            <span className="flex items-center gap-1 rounded-md bg-zinc-800 px-1.5 py-0.5">
              <span
                className="h-3 w-3 rounded-full border border-white/30"
                style={{ backgroundColor: upperColor }}
              />
              {hasSeparateBottom && (
                <span
                  className="h-3 w-3 rounded-full border border-white/30"
                  style={{ backgroundColor: lowerColor }}
                />
              )}
              <span
                className="h-3 w-3 rounded-full border border-white/30"
                style={{ backgroundColor: shoeColor }}
              />
            </span>
            {openSection === 'color' ? (
              <ChevronDown size={15} className="text-zinc-300" />
            ) : (
              <ChevronRight size={15} className="text-zinc-400" />
            )}
          </span>
        </button>

        {openSection === 'color' && (
          <div className="p-2.5">
            <ColorSelector
              upperColor={upperColor}
              lowerColor={lowerColor}
              shoeColor={shoeColor}
              accessoryColor={accessoryColor}
              mannequinToneHex={mannequinToneHex}
              hasSeparateBottom={hasSeparateBottom}
              onChangeUpper={onChangeUpperColor}
              onChangeLower={onChangeLowerColor}
              onChangeShoeColor={onChangeShoeColor}
              onChangeAccessoryColor={onChangeAccessoryColor}
              onChangeMannequinTone={onChangeMannequinTone}
            />
          </div>
        )}
      </div>

      {/* 3. Fit & Size | فٹنگ اور سائز */}
      <div className="overflow-hidden rounded-xl border border-zinc-800/90 bg-zinc-900/50">
        <button
          type="button"
          onClick={() => toggleSection('fit-size')}
          aria-expanded={openSection === 'fit-size'}
          className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition cursor-pointer ${
            openSection === 'fit-size'
              ? 'bg-emerald-500/15 text-[#F9FAFB] border-b border-zinc-800/80'
              : 'text-zinc-200 hover:bg-zinc-900'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Scissors size={16} className="text-emerald-300 shrink-0" />
            <span className="text-sm font-bold truncate">Fit &amp; Size | فٹنگ اور سائز</span>
          </span>
          <span className="flex items-center gap-1.5 shrink-0">
            <span className="rounded-md bg-zinc-800 px-1.5 py-0.5 text-xs font-semibold text-emerald-300">
              {fitShortLabel} &bull; {size}
            </span>
            {openSection === 'fit-size' ? (
              <ChevronDown size={15} className="text-zinc-300" />
            ) : (
              <ChevronRight size={15} className="text-zinc-400" />
            )}
          </span>
        </button>

        {openSection === 'fit-size' && (
          <div className="space-y-3.5 p-2.5">
            <FitSelector selectedFit={fit} onChange={onChangeFit} />
            <div className="border-t border-zinc-800/80 pt-3">
              <SizeSelector selectedSize={size} onChange={onChangeSize} />
            </div>
            {measurements && onChangeMeasurement && onResetMeasurements && (
              <div className="border-t border-zinc-800/80 pt-3">
                <MeasurementPanel
                  measurements={measurements}
                  onChangeMeasurement={onChangeMeasurement}
                  onResetMeasurements={onResetMeasurements}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

