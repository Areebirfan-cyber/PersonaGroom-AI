import React, { useState, useRef } from 'react';
import {
  Sparkles,
  X,
  Upload,
  RefreshCw,
  Image as ImageIcon,
  Wand2,
  Download,
  Check,
  AlertCircle,
  Eye,
  RotateCcw,
} from 'lucide-react';
import { Gender, StylePreference } from '../types';
import { useAuth } from '../context/AuthContext';
import { saveGeneratedImageToFirestore } from '../lib/firestoreData';
import { editImageWithFailover, generateImageWithFailover } from '../services/freeImageGen';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  gender: Gender;
  stylePreference: StylePreference;
  onApplyImageToLook?: (imageUrl: string) => void;
}

// ==========================================
// Color Mapping & Parsing (Tab 2 Photo Recoloring)
// ==========================================

// Roman Urdu + additional words for Tab 2 photo recoloring
const RECOLOR_TARGETS: Array<{ regex: RegExp; hue: number; sat: number; isMonochrome?: 'black' | 'white' }> = [
  { regex: /\b(midnight blue|royal blue|navy|neela|blue|asmani)\b/i, hue: 220, sat: 0.78 },
  { regex: /\b(emerald|green|hara|sabz)\b/i, hue: 160, sat: 0.85 },
  { regex: /\bmaroon\b/i, hue: 350, sat: 0.65 },
  { regex: /\b(red|ruby|laal|surkh)\b/i, hue: 355, sat: 0.82 },
  { regex: /\b(pink|peach|gulabi)\b/i, hue: 335, sat: 0.82 },
  { regex: /\b(ivory|white|cream|safed|chitta)\b/i, hue: 210, sat: 0.05, isMonochrome: 'white' },
  { regex: /\b(black|kala|kaala|siyah)\b/i, hue: 0, sat: 0.05, isMonochrome: 'black' },
  { regex: /\b(grey|gray|surmai)\b/i, hue: 215, sat: 0.10 },
  { regex: /\b(mustard|gold|peela|zard|yellow)\b/i, hue: 45, sat: 0.80 },
  { regex: /\b(purple|jamni|violet)\b/i, hue: 265, sat: 0.72 },
];


// ==========================================
// TAB 2: In-Browser Canvas Recolor Engine
// ==========================================
function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }
  return [h, s, l];
}

function hue2rgb(p: number, q: number, t: number): number {
  if (t < 0) t += 1;
  if (t > 1) t -= 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 1 / 2) return q;
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
  return p;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  let r: number, g: number, b: number;
  if (s === 0) {
    r = g = b = l;
  } else {
    h = ((h % 360) + 360) % 360;
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h / 360 + 1 / 3);
    g = hue2rgb(p, q, h / 360);
    b = hue2rgb(p, q, h / 360 - 1 / 3);
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

async function recolorOutfitPhotoOnCanvas(
  base64Image: string,
  targetRule: { hue: number; sat: number; isMonochrome?: 'black' | 'white' }
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        // Constrain max size for swift responsiveness
        const maxDim = 1200;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        canvas.width = w;
        canvas.height = h;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas 2D context not available'));
          return;
        }

        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;

        // 1) Sample 4 corner pixels for background detection
        const cornerSamples: Array<[number, number, number]> = [];
        const samplePixel = (x: number, y: number) => {
          const idx = (y * w + x) * 4;
          return [data[idx], data[idx + 1], data[idx + 2]] as [number, number, number];
        };
        cornerSamples.push(samplePixel(2, 2));
        cornerSamples.push(samplePixel(Math.max(0, w - 3), 2));
        cornerSamples.push(samplePixel(2, Math.max(0, h - 3)));
        cornerSamples.push(samplePixel(Math.max(0, w - 3), Math.max(0, h - 3)));

        const isBgPixel = (r: number, g: number, b: number) => {
          for (const [cr, cg, cb] of cornerSamples) {
            const dist = Math.hypot(r - cr, g - cg, b - cb);
            if (dist < 38) return true;
          }
          return false;
        };

        // 2) Find dominant hue among non-background pixels
        // (ignoring near-white lit > 0.88, near-black lit < 0.12, low saturation sat < 0.15)
        const hueBins = new Float32Array(36);
        for (let y = 0; y < h; y += 3) {
          for (let x = 0; x < w; x += 3) {
            const idx = (y * w + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const a = data[idx + 3];
            if (a < 50 || isBgPixel(r, g, b)) continue;

            const [hue, sat, lit] = rgbToHsl(r, g, b);
            if (lit > 0.88 || lit < 0.12 || sat < 0.15) continue;

            const bin = Math.floor(hue / 10) % 36;
            hueBins[bin]++;
          }
        }

        let maxBin = 0;
        let maxCount = 0;
        for (let i = 0; i < 36; i++) {
          if (hueBins[i] > maxCount) {
            maxCount = hueBins[i];
            maxBin = i;
          }
        }
        const dominantHue = maxBin * 10 + 5;

        // 3) Rotate hue within ~40° hue distance, keeping lightness and texture
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a < 50 || isBgPixel(r, g, b)) continue;

          const [hue, sat, lit] = rgbToHsl(r, g, b);

          let hueDiff = Math.abs(hue - dominantHue);
          if (hueDiff > 180) hueDiff = 360 - hueDiff;

          if (hueDiff <= 40) {
            let newHue = targetRule.hue;
            let newSat = targetRule.sat;
            let newLit = lit;

            if (targetRule.isMonochrome === 'black') {
              newSat = 0.05;
              newLit = lit * 0.35;
            } else if (targetRule.isMonochrome === 'white') {
              newSat = 0.05;
              newLit = 0.5 + lit * 0.45;
            }

            const [nr, ng, nb] = hslToRgb(newHue, newSat, newLit);
            data[i] = nr;
            data[i + 1] = ng;
            data[i + 2] = nb;
          }
        }

        ctx.putImageData(imgData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Failed to load image on canvas'));
    img.src = base64Image;
  });
}

// ==========================================
// Main Component
// ==========================================
export const ImageStudioModal: React.FC<Props> = ({
  isOpen,
  onClose,
  gender,
  stylePreference,
  onApplyImageToLook,
}) => {
  const { user } = useAuth();
  const [mode, setMode] = useState<'create' | 'edit'>('create');
  const [prompt, setPrompt] = useState('');
  const [editInstruction, setEditInstruction] = useState('');
  const [baseImage, setBaseImage] = useState<string | null>(null);

  const [resultImage, setResultImage] = useState<string | null>(null);
  const [beforeAfterMode, setBeforeAfterMode] = useState<'after' | 'before'>('after');
  const [isGenerating, setIsGenerating] = useState(false);
  const [savedToCloud, setSavedToCloud] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleTabChange = (newMode: 'create' | 'edit') => {
    setMode(newMode);
    setResultImage(null);
    setErrorMessage(null);
    setNoticeMessage(null);
    setSavedToCloud(false);
  };

  const handleGenerate = async () => {
    setErrorMessage(null);
    setNoticeMessage(null);
    setResultImage(null);
    setSavedToCloud(false);
    setIsGenerating(true);

    try {
      if (mode === 'create') {
        if (!prompt.trim()) {
          setErrorMessage('Please enter a description for your look.');
          setIsGenerating(false);
          return;
        }

        const generated = await generateImageWithFailover(prompt.trim(), {
          gender,
          stylePreference,
        });
        setResultImage(generated.imageUrl);

        if (user) {
          try {
            await saveGeneratedImageToFirestore(user.uid, {
              id: 'img_' + Date.now(),
              userId: user.uid,
              prompt: prompt.trim(),
              imageUrl: generated.imageUrl,
              modelUsed: 'studio',
              createdAt: new Date().toISOString(),
            });
            setSavedToCloud(true);
          } catch {
            // Silent cloud gallery skip
          }
        }
      } else {
        // Tab 2: Edit Existing Outfit Image
        if (!baseImage) {
          setErrorMessage('Please upload a reference outfit photo first.');
          setIsGenerating(false);
          return;
        }
        if (!editInstruction.trim()) {
          setErrorMessage('Please write your edit instruction.');
          setIsGenerating(false);
          return;
        }

        const lowerInstr = editInstruction.toLowerCase();
        const nonColorKeywords = [
          'embroidery',
          'zardozi',
          'tilla',
          'cut',
          'pattern',
          'lace',
          'gota',
          'design',
          'style',
          'collar',
          'pocket',
          'fabric',
          'darzi',
          'shawl',
          'sleeve',
          'waistcoat',
          'dupatta',
        ];
        const hasNonColorKeyword = nonColorKeywords.some((kw) => lowerInstr.includes(kw));

        let matchedTarget: { hue: number; sat: number; isMonochrome?: 'black' | 'white' } | null = null;
        for (const target of RECOLOR_TARGETS) {
          if (target.regex.test(lowerInstr)) {
            matchedTarget = target;
            break;
          }
        }

        let editedImageUrl: string | null = null;
        try {
          const aiEdited = await editImageWithFailover(baseImage, editInstruction.trim(), {
            gender,
            stylePreference,
          });
          editedImageUrl = aiEdited.imageUrl;
        } catch {
          // If Priority 1 is momentarily cooling down and user requested a pure color change, apply local canvas recolor
          if (matchedTarget && !hasNonColorKeyword) {
            editedImageUrl = await recolorOutfitPhotoOnCanvas(baseImage, matchedTarget);
          }
        }

        if (!editedImageUrl) {
          setErrorMessage('Atelier studio is busy for a moment—please tap Generate again in a few seconds');
          setIsGenerating(false);
          return;
        }

        setResultImage(editedImageUrl);
        setBeforeAfterMode('after');

        if (user) {
          try {
            await saveGeneratedImageToFirestore(user.uid, {
              id: 'img_' + Date.now(),
              userId: user.uid,
              prompt: 'Edited outfit photo',
              editInstruction: editInstruction.trim(),
              imageUrl: editedImageUrl,
              modelUsed: 'studio',
              createdAt: new Date().toISOString(),
            });
            setSavedToCloud(true);
          } catch {
            // Silent cloud gallery skip
          }
        }
      }
    } catch (err: any) {
      setErrorMessage(
        err?.message || 'Atelier studio is busy for a moment—please tap Generate again in a few seconds'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setBaseImage(String(reader.result));
      setResultImage(null);
      setErrorMessage(null);
      setNoticeMessage(null);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative flex max-h-[92vh] w-full max-w-3xl flex-col rounded-2xl border border-purple-500/30 bg-slate-900 text-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/80 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-600/30 border border-purple-500/40 text-purple-300">
              <Wand2 size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-lg font-bold text-white">Image Studio</h3>
                <span className="rounded-full bg-purple-500/20 px-2.5 py-0.5 text-[10px] font-semibold text-purple-300 border border-purple-500/30">
                  Bespoke Atelier
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {mode === 'create'
                  ? 'Bespoke Pakistani couture visualization from your description'
                  : 'Restyle colors, embroidery, fabric, or accessories on your uploaded outfit'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Studio Mode Selector */}
        <div className="flex border-b border-slate-800 bg-slate-950/40 px-6 py-2.5 gap-2">
          <button
            onClick={() => handleTabChange('create')}
            className={`flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
              mode === 'create'
                ? 'bg-purple-600 text-white border border-purple-400 shadow-sm'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Sparkles size={13} />
            <span>Create from Text Prompt</span>
          </button>

          <button
            onClick={() => handleTabChange('edit')}
            className={`flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
              mode === 'edit'
                ? 'bg-purple-600 text-white border border-purple-400 shadow-sm'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <ImageIcon size={13} />
            <span>Edit Existing Outfit Image</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {mode === 'create' ? (
            <div className="space-y-3">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                Describe the Pakistani Look you want to preview:
              </label>
              <textarea
                value={prompt}
                onChange={(e) => {
                  setPrompt(e.target.value);
                  setErrorMessage(null);
                }}
                rows={3}
                placeholder="e.g. Royal midnight blue velvet sherwani with ivory churidar, gold buttons, and mandarin collar."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-white placeholder:text-slate-500 focus:border-purple-500 outline-none"
              />
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Royal Midnight Blue Velvet Sherwani with Gold Buttons and Ivory Churidar',
                  'Emerald Green Raw Silk Kurta with Shalwar and Gold Tilla Trim',
                  'Maroon Bridal Lehenga with Gold Flared Kalis and Antique Gota',
                  'Ruby Red Sherwani with Gold Placket',
                ].map((sug, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      setPrompt(sug);
                      setErrorMessage(null);
                    }}
                    className="rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300 transition cursor-pointer"
                  >
                    + {sug}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Upload Image Slot */}
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                    Reference Outfit Photo:
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={handleFileChange}
                  />
                  {baseImage ? (
                    <div className="relative overflow-hidden rounded-xl border border-slate-700 bg-slate-950 h-44 flex items-center justify-center">
                      <img src={baseImage} alt="Reference" className="h-full w-full object-contain" />
                      <button
                        onClick={() => {
                          setBaseImage(null);
                          setResultImage(null);
                        }}
                        className="absolute top-2 right-2 rounded-full bg-slate-900/90 p-1 text-slate-300 hover:text-white"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-700 bg-slate-950/60 p-6 text-slate-400 hover:border-purple-500 hover:text-purple-300 w-full h-44 transition cursor-pointer"
                    >
                      <Upload size={22} />
                      <span className="text-xs font-medium">Upload photo of outfit</span>
                    </button>
                  )}
                </div>

                {/* Edit Instruction Box */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                    Edit Instruction:
                  </label>
                  <textarea
                    value={editInstruction}
                    onChange={(e) => {
                      setEditInstruction(e.target.value);
                      setErrorMessage(null);
                      setNoticeMessage(null);
                    }}
                    rows={5}
                    placeholder="e.g. Change color to emerald green, add subtle gold tilla embroidery on the collar, or drape a velvet shawl."
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-white placeholder:text-slate-500 focus:border-purple-500 outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Sleek Atelier Busy / Error Message Banner */}
          {errorMessage && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-slate-950/90 px-4 py-3 text-xs text-amber-100 shadow-inner">
              <div className="flex items-center gap-2.5">
                <Sparkles size={15} className="text-amber-300 shrink-0" />
                <span>{errorMessage}</span>
              </div>
              <button
                onClick={handleGenerate}
                className="flex items-center gap-1 rounded-lg bg-purple-600/80 hover:bg-purple-500 px-3 py-1 text-[11px] font-semibold text-white transition cursor-pointer shrink-0"
              >
                <RotateCcw size={12} />
                <span>Generate Again</span>
              </button>
            </div>
          )}

          {/* Friendly Edit Notice */}
          {noticeMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-950/40 p-3 text-xs text-amber-200">
              <AlertCircle size={16} className="text-amber-400 shrink-0" />
              <span>{noticeMessage}</span>
            </div>
          )}

          {/* Action Trigger */}
          <div className="flex items-center justify-between pt-2">
            <span className="text-[11px] text-slate-400">
              {mode === 'create'
                ? 'High-resolution bespoke outfit visual crafted to your prompt'
                : 'Preserves your outfit silhouette while applying your bespoke edits'}
            </span>
            <button
              onClick={handleGenerate}
              disabled={isGenerating || (mode === 'create' ? !prompt.trim() : !editInstruction.trim() || !baseImage)}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 px-6 py-2.5 text-xs font-bold text-white shadow-lg transition hover:opacity-95 disabled:opacity-40 cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <RefreshCw size={14} className="animate-spin" />
                  <span>Crafting your look...</span>
                </>
              ) : (
                <>
                  <Wand2 size={14} />
                  <span>{mode === 'create' ? 'Generate Look' : 'Apply Outfit Edit'}</span>
                </>
              )}
            </button>
          </div>

          {/* Smooth Luxury Shimmer Loader while silent failover & image preloading runs */}
          {isGenerating && !resultImage && (
            <div
              className="mt-4 pt-4 border-t border-slate-800 space-y-3"
              aria-busy="true"
              aria-label="Crafting your look"
            >
              <div className="relative overflow-hidden rounded-2xl border border-purple-500/30 bg-slate-950/90 min-h-[320px] flex flex-col items-center justify-center p-6 text-center">
                <div className="absolute inset-0 bg-gradient-to-r from-slate-950 via-purple-900/20 to-slate-950 animate-pulse" />
                <div className="relative z-10 flex flex-col items-center gap-3">
                  <div className="h-12 w-12 rounded-2xl bg-purple-500/15 border border-purple-400/30 flex items-center justify-center">
                    <Sparkles size={20} className="text-purple-300 animate-pulse" />
                  </div>
                  <p className="text-sm font-semibold text-white tracking-wide">
                    Crafting your look...
                  </p>
                  <div className="h-1.5 w-44 overflow-hidden rounded-full bg-slate-800">
                    <div className="h-full w-2/3 animate-pulse rounded-full bg-gradient-to-r from-purple-500 via-amber-300 to-purple-500" />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Generated Result Showcase */}
          {resultImage && (
            <div className="mt-4 pt-4 border-t border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
                  <Sparkles size={13} />
                  <span>{mode === 'create' ? 'Bespoke Studio Look:' : 'Recolored Outfit:'}</span>
                </span>
                <div className="flex items-center gap-3">
                  {savedToCloud && (
                    <span className="flex items-center gap-1 text-[11px] text-emerald-400">
                      <Check size={12} />
                      <span>Saved to gallery</span>
                    </span>
                  )}

                  {/* Tab 2: Before / After Toggle */}
                  {mode === 'edit' && baseImage && (
                    <div className="flex items-center rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-[11px]">
                      <button
                        onClick={() => setBeforeAfterMode('before')}
                        className={`px-2.5 py-1 rounded cursor-pointer transition ${
                          beforeAfterMode === 'before' ? 'bg-purple-600 text-white font-bold' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Before
                      </button>
                      <button
                        onClick={() => setBeforeAfterMode('after')}
                        className={`px-2.5 py-1 rounded cursor-pointer transition ${
                          beforeAfterMode === 'after' ? 'bg-purple-600 text-white font-bold' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        After
                      </button>
                    </div>
                  )}

                  {/* Download Button */}
                  <a
                    href={mode === 'edit' && beforeAfterMode === 'before' ? baseImage! : resultImage}
                    download={mode === 'create' ? 'personagroom-look.png' : 'personagroom-recolored.png'}
                    className="flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2.5 py-1 text-xs text-slate-200 transition"
                  >
                    <Download size={12} />
                    <span>Download</span>
                  </a>
                </div>
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-purple-500/40 bg-slate-950 shadow-2xl flex items-center justify-center p-2 min-h-[300px]">
                <img
                  src={mode === 'edit' && beforeAfterMode === 'before' ? baseImage! : resultImage}
                  alt={mode === 'create' ? 'Style preview' : 'Recolored look'}
                  className="max-h-[400px] w-auto max-w-full object-contain rounded-xl"
                />

                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/80 p-3 backdrop-blur-sm">
                  <span className="text-xs text-slate-200 truncate max-w-[70%]">
                    {mode === 'create' ? prompt : editInstruction}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleGenerate}
                      className="flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2.5 py-1 text-xs text-slate-200 transition cursor-pointer"
                    >
                      <RotateCcw size={12} />
                      <span>Retry</span>
                    </button>
                    {onApplyImageToLook && (
                      <button
                        onClick={() => {
                          onApplyImageToLook(resultImage);
                          onClose();
                        }}
                        className="rounded-lg bg-purple-600 px-3 py-1 text-xs font-semibold text-white hover:bg-purple-500 transition cursor-pointer"
                      >
                        Attach to Consultation
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
