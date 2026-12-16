import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Footprints,
  RotateCcw,
  RefreshCw,
  User,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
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
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);

  return (
    <div className="flex flex-col items-center">
      {/* Sleek top-center Hide / Unhide arrow toggle */}
      <button
        type="button"
        onClick={() => setIsCollapsed((c) => !c)}
        aria-label={isCollapsed ? 'Show 3D camera controls' : 'Hide 3D camera controls'}
        title={isCollapsed ? 'Show camera controls' : 'Hide camera controls'}
        className={`flex items-center justify-center border border-zinc-800 bg-zinc-950/95 transition-all duration-200 cursor-pointer active:scale-95 ${
          isCollapsed
            ? 'h-8 rounded-full px-4 text-zinc-200 shadow-xl hover:border-purple-500/60 hover:bg-zinc-900 hover:text-white'
            : 'h-5 rounded-t-xl border-b-0 px-3.5 text-zinc-400 hover:bg-zinc-900 hover:text-white'
        }`}
      >
        {isCollapsed ? (
          <ChevronUp size={16} strokeWidth={2.4} />
        ) : (
          <ChevronDown size={14} strokeWidth={2.4} />
        )}
      </button>

      {/* Smoothly collapsible floating toolbar */}
      <div
        className={`grid transition-all duration-300 ease-out ${
          isCollapsed
            ? 'grid-rows-[0fr] opacity-0 pointer-events-none'
            : 'grid-rows-[1fr] opacity-100'
        }`}
      >
        <div className="overflow-hidden">
          <div className="flex max-w-[calc(100vw-16px)] flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-zinc-800 bg-zinc-950/92 px-2.5 py-2 shadow-2xl">
      {/* Camera View Presets */}
      <div className="flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 p-0.5">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onSelectPreset(p.id)}
            className={`min-h-[38px] rounded-lg px-2.5 sm:px-3 py-1.5 text-sm font-semibold transition cursor-pointer whitespace-nowrap active:scale-95 ${
              activePreset === p.id
                ? 'bg-purple-600 text-[#F9FAFB] shadow-sm'
                : 'text-zinc-200 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Zoom Controls */}
      <div className="flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 p-0.5">
        <button
          type="button"
          onClick={onZoomIn}
          className="flex h-[38px] items-center justify-center gap-1 rounded-lg px-2.5 text-zinc-200 hover:bg-zinc-800 hover:text-white transition cursor-pointer active:scale-95"
          title="Zoom In (+)"
          aria-label="Zoom In"
        >
          <ZoomIn size={15} strokeWidth={2.2} />
          <span className="text-xs font-bold leading-none">+</span>
        </button>
        <button
          type="button"
          onClick={onZoomOut}
          className="flex h-[38px] items-center justify-center gap-1 rounded-lg px-2.5 text-zinc-200 hover:bg-zinc-800 hover:text-white transition cursor-pointer active:scale-95"
          title="Zoom Out (-)"
          aria-label="Zoom Out"
        >
          <ZoomOut size={15} strokeWidth={2.2} />
          <span className="text-xs font-bold leading-none">-</span>
        </button>
      </div>

      {/* Walk Toggle */}
      <button
        type="button"
        onClick={onToggleWalk}
        className={`flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-semibold transition cursor-pointer whitespace-nowrap active:scale-95 ${
          isWalking
            ? 'border-emerald-400/70 bg-emerald-600 text-[#F9FAFB] shadow-sm'
            : 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 hover:text-white'
        }`}
      >
        {isWalking ? <Footprints size={15} /> : <User size={15} />}
        <span>{isWalking ? 'Walking' : 'Walk'}</span>
      </button>

      {/* Auto-360° Spin */}
      <button
        type="button"
        onClick={onToggleAutoSpin}
        className={`flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-semibold transition cursor-pointer whitespace-nowrap active:scale-95 ${
          isAutoSpin
            ? 'border-purple-400/70 bg-purple-600 text-[#F9FAFB] shadow-sm'
            : 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 hover:text-white'
        }`}
      >
        <RefreshCw size={14} className={isAutoSpin ? 'animate-spin' : ''} />
        <span>360°</span>
      </button>

      {/* Reset */}
      <button
        type="button"
        onClick={onReset}
        className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm font-semibold text-zinc-200 hover:bg-zinc-800 hover:text-white transition cursor-pointer whitespace-nowrap active:scale-95"
        title="Reset camera view & static standing pose"
      >
        <RotateCcw size={14} />
        <span>Reset</span>
      </button>
          </div>
        </div>
      </div>
    </div>
  );
};
