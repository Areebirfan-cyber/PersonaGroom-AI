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
    <div className="flex w-full flex-col items-center">
      {/* Sleek top-center Hide / Unhide toggle (Desktop) */}
      <button
        type="button"
        onClick={() => setIsCollapsed((c) => !c)}
        aria-label={isCollapsed ? 'Show 3D camera controls' : 'Hide 3D camera controls'}
        title={isCollapsed ? 'Show camera controls' : 'Hide camera controls'}
        className={`hidden lg:flex items-center justify-center border border-white/[0.09] bg-zinc-900/45 backdrop-blur-2xl transition-all duration-200 cursor-pointer active:scale-95 ${
          isCollapsed
            ? 'h-7 rounded-full px-3.5 text-[#FAF6F0] shadow-xl hover:border-[#DEC07A]/45 hover:bg-zinc-900/65'
            : 'h-4.5 rounded-t-xl border-b-0 px-3 text-[#A8A39B] hover:bg-white/[0.06] hover:text-[#FAF6F0]'
        }`}
      >
        {isCollapsed ? (
          <ChevronUp size={14} strokeWidth={2.2} />
        ) : (
          <ChevronDown size={13} strokeWidth={2.2} />
        )}
      </button>

      {/* Single unified floating frosted-glass pill dock */}
      <div
        className={`grid w-full lg:w-auto justify-items-center transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isCollapsed
            ? 'lg:grid-rows-[0fr] lg:opacity-0 lg:pointer-events-none grid-rows-[1fr] opacity-100'
            : 'grid-rows-[1fr] opacity-100'
        }`}
      >
        <div className="flex w-full lg:w-auto justify-center overflow-hidden">
          <div className="flex flex-row flex-nowrap items-center justify-start lg:justify-center gap-1 overflow-x-auto lg:overflow-visible max-w-[96%] lg:max-w-[calc(100vw-24px)] rounded-full border border-white/[0.09] bg-zinc-900/45 backdrop-blur-2xl px-1.5 py-1 shadow-[0_20px_50px_-16px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.08)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {/* Camera View Presets */}
            <div className="flex shrink-0 items-center gap-0.5">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectPreset(p.id)}
                  className={`${
                    p.id === 'side' || p.id === 'three-quarter' ? 'hidden sm:inline-flex' : 'inline-flex'
                  } items-center justify-center shrink-0 h-[30px] lg:h-[32px] rounded-full px-3 py-1 text-xs font-semibold tracking-wide transition-all duration-200 cursor-pointer whitespace-nowrap active:scale-95 ${
                    activePreset === p.id
                      ? 'bg-gradient-to-b from-[#EFE0B4] via-[#DEC07A] to-[#C29945] text-[#0B0C10] shadow-[0_4px_12px_-2px_rgba(222,192,122,0.45),inset_0_1px_0_rgba(255,255,255,0.5)]'
                      : 'text-[#FAF6F0]/80 hover:bg-white/[0.08] hover:text-[#FAF6F0]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <span aria-hidden="true" className="mx-1 h-4 w-px shrink-0 bg-white/[0.10]" />

            {/* Zoom Controls */}
            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                onClick={onZoomIn}
                className="flex shrink-0 h-[30px] lg:h-[32px] w-[30px] lg:w-[32px] items-center justify-center rounded-full text-[#FAF6F0]/80 hover:bg-white/[0.08] hover:text-[#FAF6F0] transition-all duration-200 cursor-pointer active:scale-95"
                title="Zoom In (+)"
                aria-label="Zoom In"
              >
                <ZoomIn size={14} strokeWidth={2} />
              </button>
              <button
                type="button"
                onClick={onZoomOut}
                className="flex shrink-0 h-[30px] lg:h-[32px] w-[30px] lg:w-[32px] items-center justify-center rounded-full text-[#FAF6F0]/80 hover:bg-white/[0.08] hover:text-[#FAF6F0] transition-all duration-200 cursor-pointer active:scale-95"
                title="Zoom Out (-)"
                aria-label="Zoom Out"
              >
                <ZoomOut size={14} strokeWidth={2} />
              </button>
            </div>

            <span aria-hidden="true" className="mx-1 h-4 w-px shrink-0 bg-white/[0.10]" />

            {/* Walk Toggle */}
            <button
              type="button"
              onClick={onToggleWalk}
              className={`flex shrink-0 h-[30px] lg:h-[32px] items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold tracking-wide transition-all duration-200 cursor-pointer whitespace-nowrap active:scale-95 ${
                isWalking
                  ? 'bg-gradient-to-b from-[#EFE0B4] via-[#DEC07A] to-[#C29945] text-[#0B0C10] shadow-[0_4px_12px_-2px_rgba(222,192,122,0.45),inset_0_1px_0_rgba(255,255,255,0.5)]'
                  : 'text-[#FAF6F0]/82 hover:bg-white/[0.08] hover:text-[#FAF6F0]'
              }`}
            >
              {isWalking ? <Footprints size={14} strokeWidth={2} /> : <User size={14} strokeWidth={2} />}
              <span>{isWalking ? 'Walking' : 'Walk'}</span>
            </button>

            {/* Auto-360° Spin */}
            <button
              type="button"
              onClick={onToggleAutoSpin}
              className={`flex shrink-0 h-[30px] lg:h-[32px] items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold tracking-wide transition-all duration-200 cursor-pointer whitespace-nowrap active:scale-95 ${
                isAutoSpin
                  ? 'bg-gradient-to-b from-[#EFE0B4] via-[#DEC07A] to-[#C29945] text-[#0B0C10] shadow-[0_4px_12px_-2px_rgba(222,192,122,0.45),inset_0_1px_0_rgba(255,255,255,0.5)]'
                  : 'text-[#FAF6F0]/82 hover:bg-white/[0.08] hover:text-[#FAF6F0]'
              }`}
            >
              <RefreshCw size={14} strokeWidth={2} className={isAutoSpin ? 'animate-spin' : ''} />
              <span>360°</span>
            </button>

            <span aria-hidden="true" className="mx-1 h-4 w-px shrink-0 bg-white/[0.10]" />

            {/* Reset */}
            <button
              type="button"
              onClick={onReset}
              className="flex shrink-0 h-[30px] lg:h-[32px] items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold tracking-wide text-[#FAF6F0]/82 hover:bg-white/[0.08] hover:text-[#FAF6F0] transition-all duration-200 cursor-pointer whitespace-nowrap active:scale-95"
              title="Reset camera view & static standing pose"
            >
              <RotateCcw size={14} strokeWidth={2} />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
