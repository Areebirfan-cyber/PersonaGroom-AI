import React from 'react';
import { Minus, Plus, RotateCcw, Ruler } from 'lucide-react';
import {
  BodyMeasurements,
  INCH_MEASUREMENT_META,
  WEIGHT_MEASUREMENT_META,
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
  const currentWeightKg = Math.min(
    WEIGHT_MEASUREMENT_META.maxKg,
    Math.max(WEIGHT_MEASUREMENT_META.minKg, Math.round(measurements.weightKg ?? 65))
  );

  const updateWeight = (nextKg: number) => {
    const clamped = Math.min(
      WEIGHT_MEASUREMENT_META.maxKg,
      Math.max(WEIGHT_MEASUREMENT_META.minKg, Math.round(nextKg))
    );
    onChangeMeasurement('weightKg', clamped);
  };

  const renderInchCard = (meta: (typeof INCH_MEASUREMENT_META)[number]) => {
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
        className="rounded-lg border border-[#D6B36A]/20 bg-white/[0.04] px-2.5 py-2 space-y-1.5"
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <label htmlFor={`measure-${meta.key}`} className="font-semibold text-[#FAF6F0]/90">
            {meta.label}
          </label>
          <span className="font-mono font-bold text-[#DFC07A] tabular-nums">{formattedVal}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => updateInches(currentIn - meta.stepIn)}
            disabled={currentIn <= meta.minIn}
            aria-label={`Decrease ${meta.label}`}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#D6B36A]/22 bg-white/[0.05] text-[#FAF6F0]/85 hover:border-[#D6B36A]/50 hover:text-[#FAF6F0] disabled:opacity-40 transition cursor-pointer"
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
            className="h-2 flex-1 cursor-pointer appearance-none rounded-lg bg-white/15 accent-[#D6B36A] touch-pan-x"
          />

          <button
            type="button"
            onClick={() => updateInches(currentIn + meta.stepIn)}
            disabled={currentIn >= meta.maxIn}
            aria-label={`Increase ${meta.label}`}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#D6B36A]/22 bg-white/[0.05] text-[#FAF6F0]/85 hover:border-[#D6B36A]/50 hover:text-[#FAF6F0] disabled:opacity-40 transition cursor-pointer"
          >
            <Plus size={12} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#A8A39B]">
          <Ruler size={13} className="text-[#D6B36A] shrink-0" />
          <span>Body Size (in / kg)</span>
        </span>
        <button
          type="button"
          onClick={onResetMeasurements}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#A8A39B] hover:text-[#DFC07A] transition cursor-pointer"
          title="Reset measurements to default"
        >
          <RotateCcw size={11} />
          <span>Reset | ری سیٹ</span>
        </button>
      </div>

      <div className="space-y-2.5">
        {renderInchCard(INCH_MEASUREMENT_META[0])}

        <div className="rounded-lg border border-[#D6B36A]/20 bg-white/[0.04] px-2.5 py-2 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <label htmlFor="measure-weightKg" className="font-semibold text-[#FAF6F0]/90">
              {WEIGHT_MEASUREMENT_META.label}
            </label>
            <span className="font-mono font-bold text-[#DFC07A] tabular-nums">
              {currentWeightKg} kg
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => updateWeight(currentWeightKg - WEIGHT_MEASUREMENT_META.stepKg)}
              disabled={currentWeightKg <= WEIGHT_MEASUREMENT_META.minKg}
              aria-label={`Decrease ${WEIGHT_MEASUREMENT_META.label}`}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#D6B36A]/22 bg-white/[0.05] text-[#FAF6F0]/85 hover:border-[#D6B36A]/50 hover:text-[#FAF6F0] disabled:opacity-40 transition cursor-pointer"
            >
              <Minus size={12} />
            </button>

            <input
              id="measure-weightKg"
              type="range"
              min={WEIGHT_MEASUREMENT_META.minKg}
              max={WEIGHT_MEASUREMENT_META.maxKg}
              step={WEIGHT_MEASUREMENT_META.stepKg}
              value={currentWeightKg}
              onChange={(e) => updateWeight(parseFloat(e.target.value))}
              className="h-2 flex-1 cursor-pointer appearance-none rounded-lg bg-white/15 accent-[#D6B36A] touch-pan-x"
            />

            <button
              type="button"
              onClick={() => updateWeight(currentWeightKg + WEIGHT_MEASUREMENT_META.stepKg)}
              disabled={currentWeightKg >= WEIGHT_MEASUREMENT_META.maxKg}
              aria-label={`Increase ${WEIGHT_MEASUREMENT_META.label}`}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#D6B36A]/22 bg-white/[0.05] text-[#FAF6F0]/85 hover:border-[#D6B36A]/50 hover:text-[#FAF6F0] disabled:opacity-40 transition cursor-pointer"
            >
              <Plus size={12} />
            </button>
          </div>
        </div>

        {INCH_MEASUREMENT_META.slice(1).map(renderInchCard)}
      </div>
    </div>
  );
};
