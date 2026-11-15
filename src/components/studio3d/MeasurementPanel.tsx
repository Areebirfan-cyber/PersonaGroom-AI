import React from 'react';
import { RotateCcw, Sliders } from 'lucide-react';
import { BodyMeasurements, MEASUREMENT_LIMITS } from './types';

interface MeasurementPanelProps {
  measurements: BodyMeasurements;
  onChangeMeasurement: (key: keyof BodyMeasurements, value: number) => void;
  onResetMeasurements: () => void;
}

const MEASUREMENT_KEYS: (keyof BodyMeasurements)[] = [
  'heightCm',
  'shoulderCm',
  'chestCm',
  'waistCm',
  'hipCm',
  'sleeveCm',
  'trouserCm',
];

export const MeasurementPanel: React.FC<MeasurementPanelProps> = ({
  measurements,
  onChangeMeasurement,
  onResetMeasurements,
}) => {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-300">
          <Sliders size={13} className="text-purple-400" />
          <span>Body Measurements</span>
        </span>
        <button
          type="button"
          onClick={onResetMeasurements}
          className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] font-medium text-zinc-400 hover:text-white transition cursor-pointer"
          title="Reset to default avatar proportions"
        >
          <RotateCcw size={11} />
          <span>Reset</span>
        </button>
      </div>

      <div className="space-y-2.5">
        {MEASUREMENT_KEYS.map((key) => {
          const meta = MEASUREMENT_LIMITS[key];
          const val = measurements[key];
          return (
            <div key={key} className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <label htmlFor={`measure-${key}`} className="font-medium text-zinc-300">
                  {meta.label}
                </label>
                <span className="font-mono font-semibold text-purple-300">
                  {val} {meta.unit}
                </span>
              </div>
              <input
                id={`measure-${key}`}
                type="range"
                min={meta.min}
                max={meta.max}
                step={meta.step}
                value={val}
                onChange={(e) => onChangeMeasurement(key, parseFloat(e.target.value))}
                className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-zinc-800 accent-purple-500 touch-pan-x"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};
