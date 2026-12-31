import React, { useState } from 'react';
import { COLOR_PRESETS, MANNEQUIN_TONE_PRESETS } from './types';

interface ColorSelectorProps {
  upperColor: string;
  lowerColor: string;
  shoeColor: string;
  accessoryColor: string;
  mannequinToneHex: string;
  hasSeparateBottom: boolean;
  onChangeUpper: (hex: string) => void;
  onChangeLower: (hex: string) => void;
  onChangeShoeColor: (hex: string) => void;
  onChangeAccessoryColor: (hex: string) => void;
  onChangeMannequinTone: (hex: string) => void;
}

export const ColorSelector: React.FC<ColorSelectorProps> = ({
  upperColor,
  lowerColor,
  shoeColor,
  accessoryColor,
  mannequinToneHex,
  hasSeparateBottom,
  onChangeUpper,
  onChangeLower,
  onChangeShoeColor,
  onChangeAccessoryColor,
  onChangeMannequinTone,
}) => {
  const [targetLayer, setTargetLayer] = useState<'upper' | 'lower' | 'shoes' | 'accessory'>('upper');
  const effectiveLayer = !hasSeparateBottom && targetLayer === 'lower' ? 'upper' : targetLayer;
  const activeHex =
    effectiveLayer === 'upper'
      ? upperColor
      : effectiveLayer === 'lower'
      ? lowerColor
      : effectiveLayer === 'shoes'
      ? shoeColor
      : accessoryColor;

  const applyColor = (hex: string) => {
    if (effectiveLayer === 'upper') {
      onChangeUpper(hex);
    } else if (effectiveLayer === 'lower') {
      onChangeLower(hex);
    } else if (effectiveLayer === 'shoes') {
      onChangeShoeColor(hex);
    } else {
      onChangeAccessoryColor(hex);
    }
  };

  return (
    <div className="space-y-3">
      {/* 4 Bilingual Target Controls */}
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/25 p-1 ring-1 ring-inset ring-white/[0.07]">
        <button
          type="button"
          onClick={() => setTargetLayer('upper')}
          className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition-all duration-200 cursor-pointer ${
            effectiveLayer === 'upper'
              ? 'bg-gradient-to-b from-[#EFE0B4] via-[#DEC07A] to-[#C29945] text-[#0B0C10] shadow-[0_2px_10px_-2px_rgba(222,192,122,0.4)]'
              : 'text-[#FAF6F0]/78 hover:bg-white/[0.06] hover:text-[#FAF6F0]'
          }`}
        >
          Top | قمیض
        </button>
        <button
          type="button"
          disabled={!hasSeparateBottom}
          onClick={() => setTargetLayer('lower')}
          className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition-all duration-200 ${
            !hasSeparateBottom
              ? 'text-[#FAF6F0]/30 cursor-not-allowed'
              : effectiveLayer === 'lower'
              ? 'bg-gradient-to-b from-[#EFE0B4] via-[#DEC07A] to-[#C29945] text-[#0B0C10] shadow-[0_2px_10px_-2px_rgba(222,192,122,0.4)] cursor-pointer'
              : 'text-[#FAF6F0]/78 hover:bg-white/[0.06] hover:text-[#FAF6F0] cursor-pointer'
          }`}
        >
          Bottom | شلوار/پینٹ
        </button>
        <button
          type="button"
          onClick={() => setTargetLayer('shoes')}
          className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition-all duration-200 cursor-pointer ${
            effectiveLayer === 'shoes'
              ? 'bg-gradient-to-b from-[#EFE0B4] via-[#DEC07A] to-[#C29945] text-[#0B0C10] shadow-[0_2px_10px_-2px_rgba(222,192,122,0.4)]'
              : 'text-[#FAF6F0]/78 hover:bg-white/[0.06] hover:text-[#FAF6F0]'
          }`}
        >
          Shoes | جوتے
        </button>
        <button
          type="button"
          onClick={() => setTargetLayer('accessory')}
          className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition-all duration-200 cursor-pointer ${
            effectiveLayer === 'accessory'
              ? 'bg-gradient-to-b from-[#EFE0B4] via-[#DEC07A] to-[#C29945] text-[#0B0C10] shadow-[0_2px_10px_-2px_rgba(222,192,122,0.4)]'
              : 'text-[#FAF6F0]/78 hover:bg-white/[0.06] hover:text-[#FAF6F0]'
          }`}
        >
          Accessory | لوازمات
        </button>
      </div>

      {/* 12 Bespoke Circular Color Swatches */}
      <div className="grid grid-cols-6 gap-2.5 justify-items-center py-0.5">
        {COLOR_PRESETS.map((preset) => {
          const isSelected = activeHex.toLowerCase() === preset.hex.toLowerCase();
          return (
            <button
              key={preset.name}
              type="button"
              onClick={() => applyColor(preset.hex)}
              title={preset.name}
              aria-label={preset.name}
              style={{ backgroundColor: preset.hex }}
              className={`h-7 w-7 rounded-full border transition-all duration-200 cursor-pointer ${
                isSelected
                  ? 'border-[#FAF6F0] ring-2 ring-[#DEC07A] ring-offset-2 ring-offset-[#15171d] scale-105 shadow-md'
                  : 'border-white/25 hover:border-white/60 hover:scale-110'
              }`}
            />
          );
        })}
      </div>

      {/* Custom Color Picker + Hex Field */}
      <div className="flex items-center justify-between gap-2 border-t border-white/[0.08] pt-2.5">
        <span className="text-xs font-medium text-[#FAF6F0]/88">Custom | خاص رنگ</span>
        <div className="flex items-center gap-2">
          <label className="relative flex h-6 w-6 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-white/25 ring-1 ring-inset ring-white/10 transition hover:scale-105">
            <input
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(activeHex) ? activeHex : '#141518'}
              onChange={(e) => applyColor(e.target.value)}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              aria-label="Custom Color Picker"
            />
            <span
              className="h-full w-full rounded-full"
              style={{ backgroundColor: activeHex }}
            />
          </label>
          <input
            type="text"
            value={activeHex}
            maxLength={7}
            onChange={(e) => {
              const v = e.target.value;
              if (/^#[0-9a-fA-F]{0,6}$/.test(v)) applyColor(v);
            }}
            className="w-[78px] rounded-lg border border-white/[0.10] bg-black/25 px-2 py-1 text-center text-xs font-mono tabular-nums text-[#FAF6F0] focus:border-[#DEC07A]/60 focus:outline-none"
          />
        </div>
      </div>

      {/* Human Skin Tone */}
      <div className="flex items-center justify-between gap-2 border-t border-white/[0.08] pt-2.5">
        <span className="text-xs font-medium text-[#FAF6F0]/88">Skin | رنگت</span>
        <div className="flex items-center gap-2">
          {MANNEQUIN_TONE_PRESETS.map((tone) => (
            <button
              key={tone.hex}
              type="button"
              onClick={() => onChangeMannequinTone(tone.hex)}
              title={tone.name}
              style={{ backgroundColor: tone.hex }}
              className={`h-5 w-5 rounded-full border transition-all duration-200 cursor-pointer ${
                mannequinToneHex.toLowerCase() === tone.hex.toLowerCase()
                  ? 'border-[#FAF6F0] scale-110 ring-2 ring-[#DEC07A] ring-offset-2 ring-offset-[#15171d]'
                  : 'border-white/25 opacity-90 hover:opacity-100 hover:scale-110'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

