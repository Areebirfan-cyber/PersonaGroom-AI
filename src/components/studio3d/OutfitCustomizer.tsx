import React, { useState } from 'react';
import { Bookmark, ChevronDown, ChevronRight, Layers, Palette, RotateCcw, Scissors, UserRound } from 'lucide-react';
import {
  AvatarExpression,
  BodyMeasurements,
  EXPRESSION_OPTIONS,
  FABRIC_SPECS,
  FabricType,
  FitType,
  HAIR_COLOR_PRESETS,
  SKIN_TONE_TINT_PRESETS,
  SizeCode,
} from './types';
import { FabricSelector } from './FabricSelector';
import { ColorSelector } from './ColorSelector';
import { SizeSelector } from './SizeSelector';
import { FitSelector } from './FitSelector';
import { MeasurementPanel } from './MeasurementPanel';

export interface SavedStudioLookSummary {
  id: string;
  title: string;
  gender: 'male' | 'female';
  upperColor: string;
  lowerColor: string;
  fabric: FabricType;
}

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
  onResetColors?: () => void;
  outfitMode?: 'original' | 'modular';
  onChangeOutfitMode?: (mode: 'original' | 'modular') => void;
  hairColor?: string;
  onChangeHairColor?: (hex: string) => void;
  skinToneTint?: string;
  onChangeSkinToneTint?: (hex: string) => void;
  expression?: AvatarExpression;
  onChangeExpression?: (expr: AvatarExpression) => void;
  savedLooks?: SavedStudioLookSummary[];
  onRestoreLook?: (id: string) => void;
  onDeleteLook?: (id: string) => void;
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
  onResetColors,
  outfitMode = 'original',
  onChangeOutfitMode,
  hairColor = '#ffffff',
  onChangeHairColor,
  skinToneTint = '#ffffff',
  onChangeSkinToneTint,
  expression = 'neutral',
  onChangeExpression,
  savedLooks,
  onRestoreLook,
  onDeleteLook,
  size,
  onChangeSize,
  fit,
  onChangeFit,
  measurements,
  onChangeMeasurement,
  onResetMeasurements,
}) => {
  const [openSection, setOpenSection] = useState<'fabric' | 'color' | 'fit-size' | 'appearance' | 'saved' | null>('fabric');

  const toggleSection = (section: 'fabric' | 'color' | 'fit-size' | 'appearance' | 'saved') => {
    setOpenSection((prev) => (prev === section ? null : section));
  };

  const activeFabricLabel = FABRIC_SPECS[fabric]?.label || 'Fabric';
  const fitShortLabel =
    fit === 'slim' ? 'Slim' : fit === 'relaxed' ? 'Relaxed' : fit === 'oversized' ? 'Oversized' : 'Regular';

  return (
    <div className="space-y-2.5">
      {/* 1. Fabric | کپڑا (Default Open) */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-zinc-900/45 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
        <button
          type="button"
          onClick={() => toggleSection('fabric')}
          aria-expanded={openSection === 'fabric'}
          className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors duration-200 cursor-pointer ${
            openSection === 'fabric'
              ? 'bg-white/[0.04] text-[#FAF6F0] border-b border-white/[0.08]'
              : 'text-[#FAF6F0]/88 hover:bg-white/[0.05]'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Layers size={15} className="text-[#DEC07A] shrink-0" />
            <span className="text-[13px] font-semibold truncate">Fabric | کپڑا</span>
          </span>
          <span className="flex items-center gap-2 shrink-0">
            <span className="max-w-[92px] truncate text-xs font-medium text-[#B8B2A8]">
              {activeFabricLabel}
            </span>
            {openSection === 'fabric' ? (
              <ChevronDown size={15} className="text-[#DEC07A]" />
            ) : (
              <ChevronRight size={15} className="text-[#B8B2A8]" />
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
      <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-zinc-900/45 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
        <button
          type="button"
          onClick={() => toggleSection('color')}
          aria-expanded={openSection === 'color'}
          className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors duration-200 cursor-pointer ${
            openSection === 'color'
              ? 'bg-white/[0.04] text-[#FAF6F0] border-b border-white/[0.08]'
              : 'text-[#FAF6F0]/88 hover:bg-white/[0.05]'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Palette size={15} className="text-[#DEC07A] shrink-0" />
            <span className="text-[13px] font-semibold truncate">Color | رنگ</span>
          </span>
          <span className="flex items-center gap-2 shrink-0">
            <span className="flex items-center gap-1">
              <span
                className="h-3 w-3 rounded-full border border-white/35"
                style={{ backgroundColor: upperColor }}
              />
              {hasSeparateBottom && (
                <span
                  className="h-3 w-3 rounded-full border border-white/35"
                  style={{ backgroundColor: lowerColor }}
                />
              )}
              <span
                className="h-3 w-3 rounded-full border border-white/35"
                style={{ backgroundColor: shoeColor }}
              />
            </span>
            {openSection === 'color' ? (
              <ChevronDown size={15} className="text-[#DEC07A]" />
            ) : (
              <ChevronRight size={15} className="text-[#B8B2A8]" />
            )}
          </span>
        </button>

        {openSection === 'color' && (
          <div className="space-y-2.5 p-2.5">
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
            {onResetColors && (
              <button
                type="button"
                onClick={onResetColors}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#D6B36A]/25 bg-white/[0.04] px-2.5 py-1.5 text-xs font-semibold text-[#FAF6F0]/85 hover:border-[#D6B36A]/50 hover:bg-white/[0.08] transition cursor-pointer"
              >
                <RotateCcw size={12} className="text-[#D6B36A]" />
                <span>Reset Garment Colors</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* 3. Appearance | شکل و صورت (Real Rocketbox Face, Hair, Skin & Outfit Mode) */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-zinc-900/45 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
        <button
          type="button"
          onClick={() => toggleSection('appearance')}
          aria-expanded={openSection === 'appearance'}
          className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors duration-200 cursor-pointer ${
            openSection === 'appearance'
              ? 'bg-white/[0.04] text-[#FAF6F0] border-b border-white/[0.08]'
              : 'text-[#FAF6F0]/88 hover:bg-white/[0.05]'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <UserRound size={15} className="text-[#DEC07A] shrink-0" />
            <span className="text-[13px] font-semibold truncate">Appearance | شکل</span>
          </span>
          <span className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-medium text-[#B8B2A8] capitalize">
              {outfitMode === 'original' ? 'Suit' : 'Custom'}
            </span>
            {openSection === 'appearance' ? (
              <ChevronDown size={15} className="text-[#DEC07A]" />
            ) : (
              <ChevronRight size={15} className="text-[#B8B2A8]" />
            )}
          </span>
        </button>

        {openSection === 'appearance' && (
          <div className="space-y-3 p-2.5">
            {onChangeOutfitMode && (
              <div>
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#A8A39B]">
                  Outfit Mode
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeOutfitMode('original')}
                    className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      outfitMode === 'original'
                        ? 'border-[#D6B36A] bg-[#D6B36A]/20 text-[#FAF6F0]'
                        : 'border-white/10 bg-white/[0.03] text-[#A8A39B] hover:text-[#FAF6F0]'
                    }`}
                  >
                    Original Suit
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeOutfitMode('modular')}
                    className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      outfitMode === 'modular'
                        ? 'border-[#D6B36A] bg-[#D6B36A]/20 text-[#FAF6F0]'
                        : 'border-white/10 bg-white/[0.03] text-[#A8A39B] hover:text-[#FAF6F0]'
                    }`}
                  >
                    Custom Outfit
                  </button>
                </div>
              </div>
            )}

            {onChangeHairColor && (
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-[#A8A39B]">
                  <span>Hair Color</span>
                  <input
                    type="color"
                    value={hairColor}
                    onChange={(e) => onChangeHairColor(e.target.value)}
                    className="h-4 w-6 cursor-pointer rounded border border-white/20 bg-transparent"
                    title="Custom hair color"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {HAIR_COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => onChangeHairColor(preset.hex)}
                      title={preset.name}
                      style={{ backgroundColor: preset.hex }}
                      className={`h-6 w-6 rounded-full border transition-all duration-200 cursor-pointer ${
                        hairColor.toLowerCase() === preset.hex.toLowerCase()
                          ? 'scale-105 border-[#FAF6F0] ring-2 ring-[#DEC07A] ring-offset-2 ring-offset-[#15171d]'
                          : 'border-white/25 hover:border-white/60 hover:scale-110'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}

            {onChangeSkinToneTint && (
              <div>
                <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-[#B8B2A8]">
                  Skin Tone
                </div>
                <div className="flex flex-wrap gap-2">
                  {SKIN_TONE_TINT_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => onChangeSkinToneTint(preset.hex)}
                      title={preset.name}
                      style={{ backgroundColor: preset.hex }}
                      className={`h-6 w-6 rounded-full border transition-all duration-200 cursor-pointer ${
                        skinToneTint.toLowerCase() === preset.hex.toLowerCase()
                          ? 'scale-105 border-[#FAF6F0] ring-2 ring-[#DEC07A] ring-offset-2 ring-offset-[#15171d]'
                          : 'border-white/25 hover:border-white/60 hover:scale-110'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}

            {onChangeExpression && (
              <div>
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#A8A39B]">
                  Expression
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {EXPRESSION_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeExpression(opt.id)}
                      className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        expression === opt.id
                          ? 'border-[#D6B36A] bg-[#D6B36A]/20 text-[#FAF6F0]'
                          : 'border-white/10 bg-white/[0.03] text-[#A8A39B] hover:text-[#FAF6F0]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4. Fit & Size | فٹنگ اور سائز */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-zinc-900/45 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
        <button
          type="button"
          onClick={() => toggleSection('fit-size')}
          aria-expanded={openSection === 'fit-size'}
          className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors duration-200 cursor-pointer ${
            openSection === 'fit-size'
              ? 'bg-white/[0.04] text-[#FAF6F0] border-b border-white/[0.08]'
              : 'text-[#FAF6F0]/88 hover:bg-white/[0.05]'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Scissors size={15} className="text-[#DEC07A] shrink-0" />
            <span className="text-[13px] font-semibold truncate">Fit &amp; Size | فٹنگ اور سائز</span>
          </span>
          <span className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-medium text-[#B8B2A8] tabular-nums">
              {fitShortLabel} &middot; {size}
            </span>
            {openSection === 'fit-size' ? (
              <ChevronDown size={15} className="text-[#DEC07A]" />
            ) : (
              <ChevronRight size={15} className="text-[#B8B2A8]" />
            )}
          </span>
        </button>

        {openSection === 'fit-size' && (
          <div className="space-y-3.5 p-3">
            <FitSelector selectedFit={fit} onChange={onChangeFit} />
            <div className="border-t border-white/[0.08] pt-3">
              <SizeSelector selectedSize={size} onChange={onChangeSize} />
            </div>
            {measurements && onChangeMeasurement && onResetMeasurements && (
              <div className="border-t border-white/[0.08] pt-3">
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

      {/* 5. Saved Outfits (Restore) */}
      {savedLooks && savedLooks.length > 0 && onRestoreLook && (
        <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-zinc-900/45 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
          <button
            type="button"
            onClick={() => toggleSection('saved')}
            aria-expanded={openSection === 'saved'}
            className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors duration-200 cursor-pointer ${
              openSection === 'saved'
                ? 'bg-white/[0.04] text-[#FAF6F0] border-b border-white/[0.08]'
                : 'text-[#FAF6F0]/88 hover:bg-white/[0.05]'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <Bookmark size={15} className="text-[#DEC07A] shrink-0" />
              <span className="text-[13px] font-semibold truncate">Saved Outfits</span>
            </span>
            <span className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-medium tabular-nums text-[#B8B2A8]">
                {savedLooks.length}
              </span>
              {openSection === 'saved' ? (
                <ChevronDown size={15} className="text-[#DEC07A]" />
              ) : (
                <ChevronRight size={15} className="text-[#B8B2A8]" />
              )}
            </span>
          </button>

          {openSection === 'saved' && (
            <div className="space-y-1.5 p-2.5 max-h-48 overflow-y-auto">
              {savedLooks.map((look) => (
                <div
                  key={look.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/30"
                      style={{ backgroundColor: look.upperColor }}
                    />
                    <span className="truncate text-xs font-semibold text-[#FAF6F0]">
                      {look.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRestoreLook(look.id)}
                      className="rounded border border-[#D6B36A]/40 bg-[#D6B36A]/15 px-2 py-0.5 text-[11px] font-semibold text-[#FAF6F0] hover:bg-[#D6B36A]/25 transition cursor-pointer"
                    >
                      Load
                    </button>
                    {onDeleteLook && (
                      <button
                        type="button"
                        onClick={() => onDeleteLook(look.id)}
                        className="rounded border border-white/10 px-1.5 py-0.5 text-[11px] text-[#A8A39B] hover:text-rose-300 transition cursor-pointer"
                        title="Remove saved outfit"
                      >
                        ×
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

