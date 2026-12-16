import React from 'react';
import { Minus, Plus, RotateCcw, Ruler } from 'lucide-react';
import {
  BodyMeasurements,
  INCH_MEASUREMENT_META,
  cmToInches,
  formatFeetInches,
  inchesToCm,
} from './types';

interface MeasurementPanelProps {
  measurements: BodyMeasurements;
  onChangeMeasurement: (key: keyof BodyMeasurements, value: number) => void;
  onResetMeasurements: () => void;
}

export const MeasurementPanel: React.FC<MeasurementPanelProps> = ({
  measurements,
  onChangeMeasurement,
  onResetMeasurements,
}) => {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-400">
          <Ruler size={13} className="text-emerald-300 shrink-0" />
          <span>Body Size (in)</span>
        </span>
        <button
          type="button"
          onClick={onResetMeasurements}
          className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-300 hover:text-emerald-300 transition cursor-pointer"
          title="Reset measurements to default"
        >
          <RotateCcw size={11} />
          <span>Reset | ری سیٹ</span>
        </button>
      </div>

      <div className="space-y-2.5">
        {INCH_MEASUREMENT_META.map((meta) => {
          const currentIn = Math.min(
            meta.maxIn,
            Math.max(meta.minIn, cmToInches(measurements[meta.key], meta.stepIn))
          );

          const updateInches = (nextIn: number) => {
            const clamped = Math.min(
              meta.maxIn,
              Math.max(meta.minIn, Number(nextIn.toFixed(1)))
            );
            onChangeMeasurement(meta.key, inchesToCm(clamped));
          };

          const formattedVal = meta.isHeight
            ? `${Math.round(currentIn)} in (${formatFeetInches(currentIn)})`
            : `${Number.isInteger(currentIn) ? currentIn : currentIn.toFixed(1)} in`;

          return (
            <div
              key={meta.key}
              className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-2.5 py-2 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <label htmlFor={`measure-${meta.key}`} className="font-semibold text-zinc-200">
                  {meta.label}
                </label>
                <span className="font-mono font-bold text-emerald-300">{formattedVal}</span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => updateInches(currentIn - meta.stepIn)}
                  disabled={currentIn <= meta.minIn}
                  aria-label={`Decrease ${meta.label}`}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-white disabled:opacity-40 transition cursor-pointer"
                >
                  <Minus size={12} />
                </button>

                <input
                  id={`measure-${meta.key}`}
                  type="range"
                  min={meta.minIn}
                  max={meta.maxIn}
                  step={meta.stepIn}
                  value={currentIn}
                  onChange={(e) => updateInches(parseFloat(e.target.value))}
                  className="h-2 flex-1 cursor-pointer appearance-none rounded-lg bg-zinc-800 accent-emerald-400 touch-pan-x"
                />

                <button
                  type="button"
                  onClick={() => updateInches(currentIn + meta.stepIn)}
                  disabled={currentIn >= meta.maxIn}
                  aria-label={`Increase ${meta.label}`}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-white disabled:opacity-40 transition cursor-pointer"
                >
                  <Plus size={12} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
