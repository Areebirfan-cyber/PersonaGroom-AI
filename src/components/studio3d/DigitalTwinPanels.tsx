import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Mic,
  Palette,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import { WardrobeItem } from '../../types';
import {
  FaceTwinState,
  PatternType3D,
  ProductAnalysisResult,
  ProductCustomizationOverrides,
} from './studioActions';

const SKIN_TONE_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'Fair', hex: '#eed2c0' },
  { label: 'Light Warm', hex: '#e2bc9c' },
  { label: 'Wheatish', hex: '#cf9f7a' },
  { label: 'Olive', hex: '#b6835c' },
  { label: 'Caramel', hex: '#946240' },
  { label: 'Deep', hex: '#6c4228' },
];

const PATTERN_OPTIONS: Array<{ id: PatternType3D; label: string }> = [
  { id: 'solid', label: 'Solid' },
  { id: 'striped', label: 'Striped' },
  { id: 'plaid', label: 'Plaid' },
  { id: 'floral', label: 'Floral' },
  { id: 'embroidered', label: 'Embroider' },
  { id: 'textured', label: 'Weave' },
];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

/* -------------------------------------------------------------------------- */
/* 1. Personal Face & Skin Twin Card (Right Atelier Panel)                    */
/* -------------------------------------------------------------------------- */

interface FaceTwinControlCardProps {
  faceTwinState: FaceTwinState;
  skinToneHex?: string;
  isAnalyzingFace: boolean;
  faceError: string | null;
  onToggleConsent: (accepted: boolean) => void;
  onUploadPrimaryFace: (dataUrl: string) => void;
  onRemoveFaceTwin: () => void;
  onOpenRealFaceTryOn?: () => void;
  onChangeSkinToneHex: (hex?: string) => void;
}

export const FaceTwinControlCard: React.FC<FaceTwinControlCardProps> = ({
  faceTwinState,
  skinToneHex,
  isAnalyzingFace,
  faceError,
  onToggleConsent,
  onUploadPrimaryFace,
  onRemoveFaceTwin,
  onOpenRealFaceTryOn,
  onChangeSkinToneHex,
}) => {
  const primaryRef = useRef<HTMLInputElement>(null);

  const handleFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
    cb: (dataUrl: string) => void
  ) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const url = await readFileAsDataUrl(f);
    if (url) cb(url);
  };

  const detectedHex =
    skinToneHex || faceTwinState.analysis?.skinToneHex || '#d4a37e';

  return (
    <div className="mb-3 rounded-2xl border border-white/[0.09] bg-zinc-900/45 backdrop-blur-2xl p-3.5 space-y-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-xs font-semibold tracking-wide text-[#FAF6F0]">
          <UserCheck size={14} className="text-[#DEC07A] shrink-0" />
          <span>Face &amp; Skin Twin</span>
        </span>
        {faceTwinState.enabled && !isAnalyzingFace && (
          <span className="text-[11px] font-semibold text-[#DEC07A]">
            Matched
          </span>
        )}
      </div>

      {/* Consent Gate */}
      <label className="flex items-start gap-2 border-t border-white/[0.07] pt-2.5 cursor-pointer">
        <input
          type="checkbox"
          checked={faceTwinState.consentAccepted}
          onChange={(e) => onToggleConsent(e.target.checked)}
          className="mt-0.5 accent-[#DEC07A]"
        />
        <span className="text-[11px] leading-relaxed text-[#B8B2A8]">
          <ShieldCheck size={11} className="inline mr-1 text-[#DEC07A]" />
          I consent to analyze my photo in memory only for 3D preview (not saved on server).
        </span>
      </label>

      <input
        ref={primaryRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(e) => handleFile(e, onUploadPrimaryFace)}
      />

      {/* Upload CTA shown before a photo is loaded */}
      {!faceTwinState.photoDataUrl && (
        <button
          type="button"
          disabled={!faceTwinState.consentAccepted || isAnalyzingFace}
          onClick={() => primaryRef.current?.click()}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#DEC07A]/35 bg-[#DEC07A]/[0.10] px-3 py-2 text-[11px] font-semibold text-[#FAF6F0] hover:border-[#DEC07A]/60 hover:bg-[#DEC07A]/[0.18] hover:-translate-y-0.5 disabled:opacity-45 disabled:hover:translate-y-0 transition-all duration-200 cursor-pointer"
        >
          <Upload size={12} className="text-[#DEC07A]" />
          <span>{isAnalyzingFace ? 'Analyzing & fitting face...' : 'Upload Face Photo'}</span>
        </button>
      )}

      {/* Sleek Processing Chip */}
      {isAnalyzingFace && (
        <div className="flex items-center gap-2 rounded-lg border border-[#DEC07A]/30 bg-[#DEC07A]/[0.08] px-2.5 py-2 text-[11px] text-[#FAF6F0]">
          <Sparkles size={12} className="animate-pulse text-[#DEC07A] shrink-0" />
          <span>Matching skin tone &amp; undertone...</span>
        </div>
      )}

      {faceError && (
        <div className="flex items-start gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2 py-1.5 text-[11px] text-amber-200">
          <AlertCircle size={12} className="mt-0.5 shrink-0" />
          <span>{faceError}</span>
        </div>
      )}

      {/* Compact Skin-Tone Matched Result Card */}
      {faceTwinState.photoDataUrl && !isAnalyzingFace && (
        <div className="space-y-2.5 rounded-xl border border-[#D6B36A]/20 bg-[#090A0D]/55 p-2.5">
          <div className="flex items-center gap-2.5">
            <img
              src={faceTwinState.photoDataUrl}
              alt="Uploaded photo preview"
              className="h-12 w-12 rounded-lg object-cover border border-[#D6B36A]/40 bg-zinc-950 shrink-0"
            />
            <div className="min-w-0 flex-1 space-y-1 text-[11px]">
              <p className="font-semibold text-[#FAF6F0] truncate">
                {faceTwinState.enabled ? 'Skin Tone Matched' : 'Photo Ready'}
              </p>
              {faceTwinState.analysis ? (
                <div className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-white/[0.10] bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-[#C9C3B8]">
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-white/30 shrink-0"
                    style={{ backgroundColor: detectedHex }}
                  />
                  <span className="truncate capitalize">
                    {faceTwinState.analysis.skinUndertone} &bull; {faceTwinState.analysis.skinToneHex}
                  </span>
                </div>
              ) : (
                <p className="text-[10px] text-[#A8A39B] truncate">Tone matched</p>
              )}
            </div>
          </div>

          {faceTwinState.analysis?.needsFollowUp && faceTwinState.analysis.followUpQuestion && (
            <p className="text-[11px] text-amber-200 leading-snug">
              {faceTwinState.analysis.followUpQuestion}
            </p>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={!faceTwinState.consentAccepted || isAnalyzingFace}
              onClick={() => primaryRef.current?.click()}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-[#FAF6F0] hover:bg-white/[0.12] disabled:opacity-45 transition cursor-pointer"
            >
              <Upload size={11} className="text-[#DEC07A]" />
              <span>Change Photo</span>
            </button>
            <button
              type="button"
              onClick={onRemoveFaceTwin}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/20 transition cursor-pointer"
            >
              <Trash2 size={11} />
              <span>Remove</span>
            </button>
          </div>

          {onOpenRealFaceTryOn && (
            <button
              type="button"
              onClick={onOpenRealFaceTryOn}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#DEC07A]/40 bg-[#DEC07A]/[0.12] px-2.5 py-1.5 text-[11px] font-semibold text-[#EFE0B4] hover:border-[#DEC07A]/70 hover:bg-[#DEC07A]/[0.20] transition cursor-pointer"
            >
              <Sparkles size={11} className="text-[#DEC07A]" />
              <span>Real Face Try-On</span>
            </button>
          )}
        </div>
      )}

      {/* Manual Skin Tone Picker (bespoke even circular swatches) */}
      <div className="space-y-2 pt-2.5 border-t border-white/[0.07]">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-[#FAF6F0]/90">Skin Tone Match</span>
          <div className="flex items-center gap-2">
            {skinToneHex && (
              <button
                type="button"
                onClick={() => onChangeSkinToneHex(undefined)}
                className="text-[11px] font-medium text-[#DEC07A] hover:underline cursor-pointer"
              >
                Original
              </button>
            )}
            <label className="relative flex h-5 w-5 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-white/25 transition hover:scale-105" title="Custom skin tone">
              <input
                type="color"
                aria-label="Custom skin tone"
                value={skinToneHex || '#cf9f7a'}
                onChange={(e) => onChangeSkinToneHex(e.target.value)}
                className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
              />
              <span className="h-full w-full rounded-full" style={{ backgroundColor: skinToneHex || '#cf9f7a' }} />
            </label>
          </div>
        </div>
        <div className="flex items-center justify-between gap-1.5 py-0.5">
          {SKIN_TONE_PRESETS.map((p) => {
            const active = skinToneHex?.toLowerCase() === p.hex.toLowerCase();
            return (
              <button
                key={p.hex}
                type="button"
                title={p.label}
                aria-label={`Skin tone ${p.label}`}
                onClick={() => onChangeSkinToneHex(p.hex)}
                style={{ backgroundColor: p.hex }}
                className={`h-6 w-6 rounded-full border transition-all duration-200 cursor-pointer ${
                  active
                    ? 'border-[#FAF6F0] ring-2 ring-[#DEC07A] ring-offset-2 ring-offset-[#15171d] scale-105'
                    : 'border-white/25 hover:border-white/60 hover:scale-110'
                }`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. Personal Product Upload & Wardrobe Sync (Left Wardrobe Panel)           */
/* -------------------------------------------------------------------------- */

interface ProductTwinPanelProps {
  wardrobeItems: WardrobeItem[];
  isAnalyzingProduct: boolean;
  lastProductPreview: { imageUrl: string; analysis: ProductAnalysisResult } | null;
  onUploadProductPhoto: (dataUrl: string, fileName: string) => void;
  onApplyProductPreview: (analysis: ProductAnalysisResult, imageUrl: string) => void;
  onSaveProductPreviewToWardrobe: (analysis: ProductAnalysisResult, imageUrl: string) => void;
  onClearProductPreview: () => void;
  onTryOnWardrobeItem: (item: WardrobeItem) => void;
  onDeleteWardrobeItem?: (itemId: string) => void;
}

export const ProductTwinPanel: React.FC<ProductTwinPanelProps> = ({
  wardrobeItems,
  isAnalyzingProduct,
  lastProductPreview,
  onUploadProductPhoto,
  onApplyProductPreview,
  onSaveProductPreviewToWardrobe,
  onClearProductPreview,
  onTryOnWardrobeItem,
  onDeleteWardrobeItem,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const dataUrl = await readFileAsDataUrl(f);
    if (dataUrl) onUploadProductPhoto(dataUrl, f.name);
  };

  return (
    <div className="mb-3 rounded-2xl border border-white/[0.09] bg-zinc-900/45 backdrop-blur-2xl p-3.5 space-y-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-xs font-semibold tracking-wide text-[#FAF6F0]">
          <Sparkles size={13} className="text-[#DEC07A] shrink-0" />
          <span>Personal Wardrobe</span>
        </span>
        <span className="text-[11px] tabular-nums text-[#B8B2A8]">
          {wardrobeItems.length} saved
        </span>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={handleFile}
      />
      <button
        type="button"
        disabled={isAnalyzingProduct}
        onClick={() => inputRef.current?.click()}
        className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-[#DEC07A]/35 bg-[#DEC07A]/[0.10] px-3 py-2 text-[11px] font-semibold text-[#FAF6F0] hover:border-[#DEC07A]/60 hover:bg-[#DEC07A]/[0.18] hover:-translate-y-0.5 disabled:opacity-50 disabled:hover:translate-y-0 transition-all duration-200 cursor-pointer"
      >
        <Upload size={12} className="text-[#DEC07A]" />
        <span>
          {isAnalyzingProduct ? 'Analyzing Product...' : 'Upload Shoe / Watch / Item'}
        </span>
      </button>

      {lastProductPreview && (
        <div className="rounded-lg border border-[#D6B36A]/30 bg-[#090A0D]/70 p-2 space-y-1.5">
          <div className="flex items-start gap-2">
            <img
              src={lastProductPreview.imageUrl}
              alt={lastProductPreview.analysis.detectedLabel}
              className="h-12 w-12 rounded-md object-cover border border-white/20 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-1">
                <p className="text-[11px] font-bold text-[#FAF6F0] truncate">
                  {lastProductPreview.analysis.detectedLabel}
                </p>
                <button
                  type="button"
                  onClick={onClearProductPreview}
                  className="text-[#A8A39B] hover:text-[#FAF6F0] cursor-pointer text-[10px]"
                  title="Dismiss preview"
                >
                  ×
                </button>
              </div>
              <p className="text-[10px] text-[#A8A39B] capitalize">
                {lastProductPreview.analysis.productCategory} &bull;{' '}
                {lastProductPreview.analysis.patternType}
              </p>
              <div className="mt-1 flex items-center gap-1">
                <span
                  className="h-3 w-3 rounded-full border border-white/30"
                  style={{ backgroundColor: lastProductPreview.analysis.primaryColorHex }}
                />
                <span
                  className="h-3 w-3 rounded-full border border-white/30"
                  style={{ backgroundColor: lastProductPreview.analysis.accentColorHex }}
                />
              </div>
            </div>
          </div>

          {!lastProductPreview.analysis.canMapCleanlyTo3D && (
            <p className="rounded border border-amber-500/35 bg-amber-500/10 px-2 py-1 text-[10px] leading-snug text-amber-200">
              {lastProductPreview.analysis.honestPreviewNote ||
                'Shown as 2D reference card because it cannot be cleanly reconstructed in 3D.'}
            </p>
          )}

          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              disabled={!lastProductPreview.analysis.canMapCleanlyTo3D}
              onClick={() =>
                onApplyProductPreview(lastProductPreview.analysis, lastProductPreview.imageUrl)
              }
              className="rounded-md bg-[#D6B36A] px-2 py-1 text-[10px] font-bold text-[#090A0D] hover:bg-[#DFC07A] disabled:opacity-35 transition cursor-pointer"
            >
              Try on 3D
            </button>
            <button
              type="button"
              onClick={() =>
                onSaveProductPreviewToWardrobe(
                  lastProductPreview.analysis,
                  lastProductPreview.imageUrl
                )
              }
              className="rounded-md border border-white/15 bg-white/[0.06] px-2 py-1 text-[10px] font-semibold text-[#FAF6F0] hover:bg-white/12 transition cursor-pointer"
            >
              Save Item
            </button>
          </div>
        </div>
      )}

      {wardrobeItems.length > 0 && (
        <div className="max-h-40 overflow-y-auto space-y-1 pr-0.5">
          {wardrobeItems.slice(0, 12).map((item) => {
            const unmappable = item.productMeta?.canMapCleanlyTo3D === false;
            return (
              <div
                key={item.id}
                className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#090A0D]/55 p-1.5"
              >
                {item.imageDataUrl ? (
                  <img
                    src={item.imageDataUrl}
                    alt={item.title}
                    className="h-8 w-8 rounded object-cover border border-white/15 shrink-0"
                  />
                ) : (
                  <span
                    className="h-8 w-8 rounded border border-white/20 shrink-0"
                    style={{ backgroundColor: item.colorHex || '#2c3e50' }}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-[#FAF6F0] truncate">
                    {item.title}
                  </p>
                  <p className="text-[10px] text-[#A8A39B] capitalize truncate">
                    {unmappable ? '2D reference only' : item.category}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onTryOnWardrobeItem(item)}
                  className="rounded-md border border-[#D6B36A]/35 bg-[#D6B36A]/10 px-1.5 py-1 text-[10px] font-bold text-[#DFC07A] hover:bg-[#D6B36A]/20 cursor-pointer shrink-0"
                  title={unmappable ? 'View 2D reference note' : 'Try on 3D Avatar'}
                >
                  {unmappable ? '2D' : 'Try'}
                </button>
                {onDeleteWardrobeItem && (
                  <button
                    type="button"
                    onClick={() => onDeleteWardrobeItem(item.id)}
                    className="text-[#A8A39B] hover:text-rose-300 cursor-pointer shrink-0"
                    title="Delete saved item"
                  >
                    <Trash2 size={11} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. Independent Color, Pattern & Finish Designer (Right Atelier Panel)      */
/* -------------------------------------------------------------------------- */

interface ProductColorDesignerProps {
  patternType: PatternType3D;
  selectedAccessoryIds: string[];
  overrides: ProductCustomizationOverrides;
  shoeColor: string;
  onChangePattern: (pattern: PatternType3D) => void;
  onChangeOverride: (patch: Partial<ProductCustomizationOverrides>) => void;
  onSaveVariant: () => void;
}

const ColorSwatchRow: React.FC<{
  label: string;
  value: string;
  onChange: (hex: string) => void;
}> = ({ label, value, onChange }) => {
  const safeHex = /^#[0-9a-f]{6}$/i.test(value) ? value : '#d4af37';
  return (
    <label className="flex items-center justify-between gap-2 py-0.5 text-[11.5px] text-[#B8B2A8] hover:text-[#FAF6F0] transition-colors cursor-pointer">
      <span>{label}</span>
      <span className="flex items-center gap-2">
        <span className="font-mono tabular-nums text-[10.5px] uppercase text-[#FAF6F0]/82">{safeHex}</span>
        <span className="relative flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/30 ring-1 ring-inset ring-white/10 transition-transform duration-150 hover:scale-110">
          <input
            type="color"
            value={safeHex}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
          />
          <span className="h-full w-full rounded-full" style={{ backgroundColor: safeHex }} />
        </span>
      </span>
    </label>
  );
};

export const ProductColorDesigner: React.FC<ProductColorDesignerProps> = ({
  patternType,
  selectedAccessoryIds,
  overrides,
  shoeColor,
  onChangePattern,
  onChangeOverride,
  onSaveVariant,
}) => {
  const hasWatch = selectedAccessoryIds.some((id) => id.includes('watch'));
  const hasGlasses = selectedAccessoryIds.some(
    (id) => id.includes('sunglasses') || id.includes('eyeglasses')
  );
  const hasBag = selectedAccessoryIds.some(
    (id) => id.includes('bag') || id.includes('clutch')
  );
  const hasBelt = selectedAccessoryIds.some(
    (id) => id.includes('belt') || id.includes('kamarband')
  );
  const hasJewelry = selectedAccessoryIds.some(
    (id) =>
      id.includes('jhumka') ||
      id.includes('necklace') ||
      id.includes('chain') ||
      id.includes('bangles') ||
      id.includes('bracelet') ||
      id.includes('ring') ||
      id.includes('tikka')
  );

  return (
    <div className="mb-3 rounded-2xl border border-white/[0.09] bg-zinc-900/45 backdrop-blur-2xl p-3.5 space-y-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-xs font-semibold tracking-wide text-[#FAF6F0]">
          <Palette size={13} className="text-[#DEC07A] shrink-0" />
          <span>Patterns &amp; Item Colors</span>
        </span>
        <button
          type="button"
          onClick={onSaveVariant}
          className="inline-flex items-center gap-1 rounded-full border border-[#DEC07A]/35 bg-[#DEC07A]/[0.10] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#EFE0B4] hover:border-[#DEC07A]/60 hover:bg-[#DEC07A]/[0.20] transition-all duration-200 cursor-pointer"
          title="Save current variation"
        >
          <Save size={10} />
          <span>Save Var</span>
        </button>
      </div>

      {/* Garment Pattern Selector */}
      <div className="grid grid-cols-3 gap-1.5">
        {PATTERN_OPTIONS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onChangePattern(p.id)}
            className={`rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 cursor-pointer ${
              patternType === p.id
                ? 'border-[#DEC07A]/65 bg-[#DEC07A]/[0.16] text-[#FAF6F0] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_4px_14px_-8px_rgba(222,192,122,0.55)]'
                : 'border-white/[0.08] bg-white/[0.03] text-[#B8B2A8] hover:border-white/[0.20] hover:text-[#FAF6F0]'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="space-y-1.5 pt-2.5 border-t border-white/[0.07]">
        <ColorSwatchRow
          label="Shoe Sole"
          value={overrides.shoeSoleHex || '#f1f5f9'}
          onChange={(hex) => onChangeOverride({ shoeSoleHex: hex })}
        />
        <ColorSwatchRow
          label="Shoe Accent"
          value={overrides.shoeAccentHex || shoeColor || '#d4af37'}
          onChange={(hex) => onChangeOverride({ shoeAccentHex: hex })}
        />

        {hasWatch && (
          <>
            <ColorSwatchRow
              label="Watch Strap"
              value={overrides.watchStrapHex || '#3b2416'}
              onChange={(hex) => onChangeOverride({ watchStrapHex: hex })}
            />
            <ColorSwatchRow
              label="Watch Case"
              value={overrides.watchCaseHex || '#dce2ea'}
              onChange={(hex) => onChangeOverride({ watchCaseHex: hex })}
            />
            <ColorSwatchRow
              label="Watch Dial"
              value={overrides.watchDialHex || '#11161f'}
              onChange={(hex) => onChangeOverride({ watchDialHex: hex })}
            />
          </>
        )}

        {hasGlasses && (
          <>
            <ColorSwatchRow
              label="Frame Color"
              value={overrides.glassesFrameHex || '#d4af37'}
              onChange={(hex) => onChangeOverride({ glassesFrameHex: hex })}
            />
            <ColorSwatchRow
              label="Lens Tint"
              value={overrides.glassesLensHex || '#0e1116'}
              onChange={(hex) => onChangeOverride({ glassesLensHex: hex })}
            />
          </>
        )}

        {hasBag && (
          <>
            <ColorSwatchRow
              label="Bag Body"
              value={overrides.bagPrimaryHex || '#3b2416'}
              onChange={(hex) => onChangeOverride({ bagPrimaryHex: hex })}
            />
            <ColorSwatchRow
              label="Bag Hardware"
              value={overrides.bagAccentHex || '#e5c158'}
              onChange={(hex) => onChangeOverride({ bagAccentHex: hex })}
            />
          </>
        )}

        {hasBelt && (
          <>
            <ColorSwatchRow
              label="Belt Strap"
              value={overrides.beltStrapHex || '#1b1412'}
              onChange={(hex) => onChangeOverride({ beltStrapHex: hex })}
            />
            <ColorSwatchRow
              label="Belt Buckle"
              value={overrides.beltBuckleHex || '#e5c158'}
              onChange={(hex) => onChangeOverride({ beltBuckleHex: hex })}
            />
          </>
        )}

        {hasJewelry && (
          <>
            <ColorSwatchRow
              label="Jewelry Metal"
              value={overrides.jewelryMetalHex || '#e5c158'}
              onChange={(hex) => onChangeOverride({ jewelryMetalHex: hex })}
            />
            <ColorSwatchRow
              label="Stone Accent"
              value={overrides.jewelryStoneHex || '#0f766e'}
              onChange={(hex) => onChangeOverride({ jewelryStoneHex: hex })}
            />
          </>
        )}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. AI Stylist Prompt Bar + Voice Trigger (Center Bottom Viewport)          */
/* -------------------------------------------------------------------------- */

interface StudioPromptBarProps {
  isRunning: boolean;
  reply: string | null;
  onDismissReply: () => void;
  onSubmitPrompt: (prompt: string) => void;
  onOpenVoice?: () => void;
}

export const StudioPromptBar: React.FC<StudioPromptBarProps> = ({
  isRunning,
  reply,
  onDismissReply,
  onSubmitPrompt,
  onOpenVoice,
}) => {
  const [text, setText] = useState('');
  const [isExpanded, setIsExpanded] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = text.trim();
    if (!q || isRunning) return;
    onSubmitPrompt(q);
    setText('');
  };

  return (
    <div className="pointer-events-auto w-full max-w-xl mx-auto flex flex-col items-center gap-1.5">
      {reply && (
        <div className="w-full flex items-start justify-between gap-3 rounded-2xl border border-white/[0.11] bg-zinc-900/65 backdrop-blur-2xl px-4 py-2.5 text-xs text-[#FAF6F0] shadow-[0_16px_38px_-14px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.09)]">
          <span className="leading-relaxed">{reply}</span>
          <button
            type="button"
            onClick={onDismissReply}
            className="text-[#B8B2A8] hover:text-[#FAF6F0] cursor-pointer shrink-0 transition"
            aria-label="Dismiss message"
          >
            ×
          </button>
        </div>
      )}

      {!isExpanded ? (
        <button
          type="button"
          onClick={() => setIsExpanded(true)}
          aria-expanded={false}
          aria-label="Show Style Command bar"
          className="flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-zinc-900/55 backdrop-blur-2xl px-3.5 py-1.5 text-[11px] font-semibold tracking-wide text-[#FAF6F0] shadow-[0_12px_30px_-10px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.10)] hover:border-[#DEC07A]/55 hover:bg-zinc-900/75 transition-all duration-200 cursor-pointer"
        >
          <Sparkles size={12} className="text-[#DEC07A] shrink-0" />
          <span>Style Command</span>
          <ChevronUp size={13} className="text-[#B8B2A8] shrink-0" />
        </button>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="w-full flex items-center gap-2 rounded-full border border-white/[0.11] bg-zinc-900/50 backdrop-blur-2xl pl-2 pr-1.5 py-1.5 shadow-[0_22px_54px_-16px_rgba(0,0,0,0.84),inset_0_1px_0_rgba(255,255,255,0.10)] transition-all duration-200 focus-within:border-[#DEC07A]/60 focus-within:bg-zinc-900/65 focus-within:ring-2 focus-within:ring-[#DEC07A]/20"
        >
          <button
            type="button"
            onClick={() => setIsExpanded(false)}
            aria-expanded={true}
            aria-label="Hide Style Command bar"
            title="Hide Style Command"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.04] text-[#B8B2A8] hover:border-white/[0.20] hover:bg-white/[0.10] hover:text-[#FAF6F0] transition-all duration-200 cursor-pointer"
          >
            <ChevronDown size={14} />
          </button>
          <input
            type="text"
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={isRunning}
            placeholder="Style command: black kurta, brown watch, sneakers..."
            className="flex-1 min-w-0 bg-transparent py-1 text-xs sm:text-sm text-[#FAF6F0] placeholder:text-[#B8B2A8]/80 outline-none"
          />
          {onOpenVoice && (
            <button
              type="button"
              onClick={onOpenVoice}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/[0.10] bg-white/[0.06] text-[#EFE0B4] hover:border-[#DEC07A]/50 hover:bg-[#DEC07A]/16 transition-all duration-200 cursor-pointer"
              title="Live Voice Styling"
              aria-label="Live Voice Styling"
            >
              <Mic size={14} />
            </button>
          )}
          <button
            type="submit"
            disabled={!text.trim() || isRunning}
            className="atelier-cta-sheen flex h-8 items-center gap-1.5 rounded-full bg-gradient-to-b from-[#EFE0B4] via-[#DEC07A] to-[#C29945] px-4 text-xs font-bold tracking-wide text-[#0B0C10] shadow-[0_6px_18px_-4px_rgba(222,192,122,0.5),inset_0_1px_0_rgba(255,255,255,0.55)] hover:shadow-[0_8px_24px_-4px_rgba(222,192,122,0.65)] hover:brightness-105 disabled:opacity-45 disabled:shadow-none transition-all duration-200 cursor-pointer shrink-0 active:scale-95"
          >
            <Send size={13} />
            <span className="hidden sm:inline">{isRunning ? '...' : 'Apply'}</span>
          </button>
        </form>
      )}
    </div>
  );
};
