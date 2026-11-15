import React from 'react';
import { Footprints, RotateCcw, RefreshCw, User, ZoomIn, ZoomOut } from 'lucide-react';
import { CameraPreset } from './types';

interface CameraControlsProps {
  activePreset: CameraPreset;
  onSelectPreset: (preset: CameraPreset) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  isWalking: boolean;
  onToggleWalk: () => void;
  isAutoSpin: boolean;
  onToggleAutoSpin: () => void;
  onReset: () => void;
}

const PRESETS: { id: CameraPreset; label: string }[] = [
  { id: 'front', label: 'Front' },
  { id: 'side', label: 'Side' },
  { id: 'back', label: 'Back' },
  { id: 'three-quarter', label: '3/4 View' },
];

export const CameraControls: React.FC<CameraControlsProps> = ({
  activePreset,
  onSelectPreset,
  onZoomIn,
  onZoomOut,
  isWalking,
  onToggleWalk,
  isAutoSpin,
  onToggleAutoSpin,
  onReset,
}) => {
  return (
    <div className="flex max-w-[calc(100vw-16px)] flex-wrap items-center justify-center gap-1 sm:gap-1.5 rounded-2xl border border-zinc-800 bg-zinc-950/92 px-2 py-1.5 shadow-2xl">
      {/* Camera View Presets */}
      <div className="flex items-center gap-0.5 rounded-xl border border-zinc-800 bg-zinc-900 p-0.5">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onSelectPreset(p.id)}
            className={`min-h-[34px] rounded-lg px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold transition cursor-pointer whitespace-nowrap active:scale-95 ${
              activePreset === p.id
                ? 'bg-purple-600 text-white shadow-sm'
                : 'text-zinc-300 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Zoom Controls */}
      <div className="flex items-center gap-0.5 rounded-xl border border-zinc-800 bg-zinc-900 p-0.5">
        <button
          type="button"
          onClick={onZoomIn}
          className="flex h-[34px] w-[34px] items-center justify-center rounded-lg text-zinc-300 hover:bg-zinc-800 hover:text-white transition cursor-pointer active:scale-95"
          title="Zoom In"
          aria-label="Zoom In"
        >
          <ZoomIn size={15} />
        </button>
        <button
          type="button"
          onClick={onZoomOut}
          className="flex h-[34px] w-[34px] items-center justify-center rounded-lg text-zinc-300 hover:bg-zinc-800 hover:text-white transition cursor-pointer active:scale-95"
          title="Zoom Out"
          aria-label="Zoom Out"
        >
          <ZoomOut size={15} />
        </button>
      </div>

      {/* Walk Toggle */}
      <button
        type="button"
        onClick={onToggleWalk}
        className={`flex min-h-[34px] items-center gap-1 rounded-xl border px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-semibold transition cursor-pointer whitespace-nowrap active:scale-95 ${
          isWalking
            ? 'border-emerald-400/70 bg-emerald-600 text-white shadow-sm'
            : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white'
        }`}
      >
        {isWalking ? <Footprints size={14} /> : <User size={14} />}
        <span>{isWalking ? 'Walking' : 'Walk'}</span>
      </button>

      {/* Auto-360° Spin */}
      <button
        type="button"
        onClick={onToggleAutoSpin}
        className={`flex min-h-[34px] items-center gap-1 rounded-xl border px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-semibold transition cursor-pointer whitespace-nowrap active:scale-95 ${
          isAutoSpin
            ? 'border-purple-400/70 bg-purple-600 text-white shadow-sm'
            : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white'
        }`}
      >
        <RefreshCw size={13} className={isAutoSpin ? 'animate-spin' : ''} />
        <span>360°</span>
      </button>

      {/* Reset */}
      <button
        type="button"
        onClick={onReset}
        className="flex min-h-[34px] items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] sm:text-xs font-semibold text-zinc-300 hover:bg-zinc-800 hover:text-white transition cursor-pointer whitespace-nowrap active:scale-95"
        title="Reset camera view & static standing pose"
      >
        <RotateCcw size={13} />
        <span>Reset</span>
      </button>
    </div>
  );
};
