import React, { useState } from 'react';
import { Palette } from 'lucide-react';
import { COLOR_PRESETS, MANNEQUIN_TONE_PRESETS } from './types';

interface ColorSelectorProps {
  upperColor: string;
  lowerColor: string;
  mannequinToneHex: string;
  hasSeparateBottom: boolean;
  onChangeUpper: (hex: string) => void;
  onChangeLower: (hex: string) => void;
  onChangeMannequinTone: (hex: string) => void;
}

export const ColorSelector: React.FC<ColorSelectorProps> = ({
  upperColor,
  lowerColor,
  mannequinToneHex,
  hasSeparateBottom,
  onChangeUpper,
  onChangeLower,
  onChangeMannequinTone,
}) => {
  const [targetLayer, setTargetLayer] = useState<'upper' | 'lower'>('upper');
  const activeHex = targetLayer === 'upper' ? upperColor : lowerColor;
  const applyColor = (hex: string) => {
    if (targetLayer === 'upper') {
      onChangeUpper(hex);
    } else {
      onChangeLower(hex);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-300">
          <Palette size={13} className="text-purple-400" />
          <span>Colorway</span>
        </span>

        {hasSeparateBottom && (
          <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-900 p-0.5">
            <button
              type="button"
              onClick={() => setTargetLayer('upper')}
              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition cursor-pointer ${
                targetLayer === 'upper'
                  ? 'bg-purple-600 text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Main
            </button>
            <button
              type="button"
              onClick={() => setTargetLayer('lower')}
              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition cursor-pointer ${
                targetLayer === 'lower'
                  ? 'bg-purple-600 text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Lower / Trim
            </button>
          </div>
        )}
      </div>

      {/* 12 Requested Color Presets */}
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
              className={`h-8 w-full rounded-lg border-2 transition cursor-pointer ${
                isSelected
                  ? 'border-white ring-2 ring-purple-500 scale-105 shadow-md'
                  : 'border-zinc-700 hover:border-zinc-400'
              }`}
            />
          );
        })}
      </div>

      {/* Custom Color Picker + Hex Field */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 px-2.5 py-2">
        <span className="text-xs font-medium text-zinc-400">Custom Color</span>
        <div className="flex items-center gap-2">
          <label className="relative flex h-7 w-7 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-zinc-700 bg-black">
            <input
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(activeHex) ? activeHex : '#14171f'}
              onChange={(e) => applyColor(e.target.value)}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              aria-label="Custom Color Picker"
            />
            <span
              className="h-4 w-4 rounded-sm border border-white/30"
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
      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="text-[11px] font-medium text-zinc-400">Skin Tone</span>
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
