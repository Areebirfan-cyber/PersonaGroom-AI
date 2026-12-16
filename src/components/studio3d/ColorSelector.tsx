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
      {/* 4 Bilingual Target Pills */}
      <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/70 p-1">
        <button
          type="button"
          onClick={() => setTargetLayer('upper')}
          className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition cursor-pointer ${
            effectiveLayer === 'upper'
              ? 'bg-purple-600 text-[#F9FAFB] shadow-sm'
              : 'text-zinc-300 hover:bg-zinc-900 hover:text-white'
          }`}
        >
          Top | قمیض
        </button>
        <button
          type="button"
          disabled={!hasSeparateBottom}
          onClick={() => setTargetLayer('lower')}
          className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
            !hasSeparateBottom
              ? 'text-zinc-600 cursor-not-allowed'
              : effectiveLayer === 'lower'
              ? 'bg-purple-600 text-[#F9FAFB] shadow-sm cursor-pointer'
              : 'text-zinc-300 hover:bg-zinc-900 hover:text-white cursor-pointer'
          }`}
        >
          Bottom | شلوار/پینٹ
        </button>
        <button
          type="button"
          onClick={() => setTargetLayer('shoes')}
          className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition cursor-pointer ${
            effectiveLayer === 'shoes'
              ? 'bg-purple-600 text-[#F9FAFB] shadow-sm'
              : 'text-zinc-300 hover:bg-zinc-900 hover:text-white'
          }`}
        >
          Shoes | جوتے
        </button>
        <button
          type="button"
          onClick={() => setTargetLayer('accessory')}
          className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition cursor-pointer ${
            effectiveLayer === 'accessory'
              ? 'bg-purple-600 text-[#F9FAFB] shadow-sm'
              : 'text-zinc-300 hover:bg-zinc-900 hover:text-white'
          }`}
        >
          Accessory | لوازمات
        </button>
      </div>

      {/* 12 Color Swatches */}
      <div className="grid grid-cols-6 gap-2">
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
              className={`h-7 w-full rounded-lg border-2 transition cursor-pointer ${
                isSelected
                  ? 'border-white ring-2 ring-purple-500 scale-105 shadow-md'
                  : 'border-zinc-700 hover:border-zinc-400'
              }`}
            />
          );
        })}
      </div>

      {/* Custom Color Picker + Hex Field */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3 py-1.5">
        <span className="text-xs font-medium text-zinc-300">Custom | خاص رنگ</span>
        <div className="flex items-center gap-2">
          <label className="relative flex h-6 w-6 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-zinc-700 bg-black">
            <input
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(activeHex) ? activeHex : '#14171f'}
              onChange={(e) => applyColor(e.target.value)}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              aria-label="Custom Color Picker"
            />
            <span
              className="h-3.5 w-3.5 rounded-sm border border-white/30"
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
            className="w-20 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs font-mono text-white focus:border-purple-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Human Skin Tone */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <span className="text-xs font-medium text-zinc-300">Skin | رنگت</span>
        <div className="flex items-center gap-1.5">
          {MANNEQUIN_TONE_PRESETS.map((tone) => (
            <button
              key={tone.hex}
              type="button"
              onClick={() => onChangeMannequinTone(tone.hex)}
              title={tone.name}
              style={{ backgroundColor: tone.hex }}
              className={`h-5 w-5 rounded-full border transition cursor-pointer ${
                mannequinToneHex.toLowerCase() === tone.hex.toLowerCase()
                  ? 'border-white scale-110 ring-1 ring-emerald-400'
                  : 'border-zinc-700 opacity-85 hover:opacity-100'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

