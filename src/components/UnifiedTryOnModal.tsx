import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Shirt,
  Download,
  Chrome,
  ExternalLink,
  CheckCircle2,
  Wand2,
  Pin,
  MousePointerClick,
} from 'lucide-react';
import { Gender, Language, StylingAdvice } from '../types';
import { triggerHaptic } from '../lib/haptics';
import { generateImageWithFailover } from '../services/freeImageGen';

export interface TryOnOutfitPrefill {
  imageUrl?: string | null;
  description?: string;
  title?: string;
  advice?: Partial<StylingAdvice>;
  nonce?: number;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  gender: Gender;
  prefillOutfit?: TryOnOutfitPrefill | null;
}

const ANYWEAR_STORE_URL =
  'https://chromewebstore.google.com/detail/anywear-live-virtual-try/hijnklblgecbdlhjiofhlhjpndpifejh';
const ANYWEAR_READY_STORAGE_KEY = 'pg_anywear_ready_v1';

const TRYON_READY_PRESETS = [
  'Ivory raw silk sherwani with subtle gold collar embroidery on clean studio mannequin',
  'Deep royal emerald velvet lehenga choli with antique zardozi work, full outfit view',
  'Charcoal tailored prince coat with crisp white kurta shalwar, full outfit photography',
];

export const UnifiedTryOnModal: React.FC<Props> = ({
  isOpen,
  onClose,
  gender,
  prefillOutfit,
}) => {
  const [isAnywearReady, setIsAnywearReady] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ANYWEAR_READY_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [isMobileDevice, setIsMobileDevice] = useState<boolean>(false);
  const [anywearOutfitPrompt, setAnywearOutfitPrompt] = useState<string>('');
  const [anywearGenerating, setAnywearGenerating] = useState<boolean>(false);
  const [anywearGeneratedUrl, setAnywearGeneratedUrl] = useState<string | null>(null);
  const [anywearGenError, setAnywearGenError] = useState<string | null>(null);

  const mountedRef = useRef<boolean>(false);
  const lastHandledNonceRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Detect mobile viewport/device for helpful Chrome Extension note
  useEffect(() => {
    const checkViewport = () => {
      const mobileUa =
        typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
      const narrow = typeof window !== 'undefined' && window.innerWidth < 768;
      setIsMobileDevice(mobileUa || narrow);
    };
    checkViewport();
    window.addEventListener('resize', checkViewport);
    return () => window.removeEventListener('resize', checkViewport);
  }, []);

  // Pre-fill outfit description if launched from a chat outfit card's Try On Me action
  useEffect(() => {
    if (!isOpen || !prefillOutfit) return;
    if (prefillOutfit.nonce !== undefined && prefillOutfit.nonce === lastHandledNonceRef.current) {
      return;
    }
    lastHandledNonceRef.current = prefillOutfit.nonce;
    if (prefillOutfit.description) {
      setAnywearOutfitPrompt(prefillOutfit.description);
    }
    if (prefillOutfit.imageUrl) {
      setAnywearGeneratedUrl(prefillOutfit.imageUrl);
    }
  }, [isOpen, prefillOutfit]);

  const toggleAnywearReady = () => {
    setIsAnywearReady((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(ANYWEAR_READY_STORAGE_KEY, next ? 'true' : 'false');
      } catch {
        // ignore storage errors
      }
      return next;
    });
    triggerHaptic('light');
  };

  const handleGenerateAnywearOutfit = async () => {
    const clean = anywearOutfitPrompt.trim() || TRYON_READY_PRESETS[0];
    setAnywearGenerating(true);
    setAnywearGenError(null);
    triggerHaptic('light');
    try {
      const res = await generateImageWithFailover(
        `${clean}, full front view garment editorial studio photograph on clean background`,
        {
          gender,
          stylePreference: 'traditional',
        }
      );
      if (!mountedRef.current) return;
      setAnywearGeneratedUrl(res.imageUrl);
      triggerHaptic('imageReady');
    } catch (err: any) {
      if (!mountedRef.current) return;
      setAnywearGenError(
        err?.message || 'Atelier studio is busy for a moment—please tap Generate again in a few seconds'
      );
      triggerHaptic('error');
    } finally {
      if (mountedRef.current) {
        setAnywearGenerating(false);
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Anywear Chrome Extension Companion Setup"
    >
      <div className="liquid-glass-card relative flex w-full max-w-5xl max-h-[94vh] flex-col overflow-hidden rounded-3xl border border-border/80 bg-popover/95 text-foreground shadow-2xl">
        {/* Top Studio Header (Focused Directly on Anywear Chrome Extension Companion) */}
        <div className="border-b border-border/70 px-4 py-3.5 sm:px-6 bg-card/70 backdrop-blur-xl">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-primary/35 bg-primary/15 text-primary">
                <Shirt size={19} strokeWidth={1.8} />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-base sm:text-lg font-bold tracking-tight truncate">
                    Live &amp; Photo Try-On Hub
                  </h2>
                  {isAnywearReady && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-500">
                      <CheckCircle2 size={11} />
                      <span>Anywear Extension Ready</span>
                    </span>
                  )}
                </div>
                <p className="text-[11px] sm:text-xs text-muted-foreground truncate">
                  Guided Anywear Chrome Extension companion
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-2xl border border-border/70 bg-secondary/75 p-2 text-muted-foreground hover:text-foreground hover:border-primary/40 transition cursor-pointer shrink-0"
              aria-label="Close Anywear Extension Setup"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Main Scrollable Body — Direct Anywear Chrome Extension Setup */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="space-y-5">
            {/* Companion Banner + Interactive Setup Checklist Toggle */}
            <div className="rounded-2xl border border-border/80 bg-card/80 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-base sm:text-lg font-bold text-foreground">
                    Anywear: Live Virtual Try-On Companion
                  </h3>
                  {isAnywearReady && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-500">
                      <CheckCircle2 size={12} />
                      <span>Anywear Extension Ready</span>
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed max-w-2xl">
                  Hover over any unobstructed outfit photo across PersonaGroomAI Chat on Desktop Chrome to try garments on live using your Anywear profile.
                </p>
              </div>

              {/* Interactive Setup Checklist Toggle */}
              <button
                type="button"
                role="switch"
                aria-checked={isAnywearReady}
                onClick={toggleAnywearReady}
                className={`inline-flex items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-xs font-semibold transition cursor-pointer shrink-0 ${
                  isAnywearReady
                    ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-500 shadow-sm'
                    : 'border-border bg-secondary/75 text-foreground hover:border-primary/50'
                }`}
              >
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-md border transition ${
                    isAnywearReady
                      ? 'border-emerald-500 bg-emerald-500 text-white'
                      : 'border-border bg-background/80 text-transparent'
                  }`}
                >
                  <CheckCircle2 size={13} />
                </span>
                <span>I&apos;ve Installed &amp; Set Up Anywear</span>
              </button>
            </div>

            {/* Mobile Friendly Note when viewed on mobile / narrow viewport */}
            {isMobileDevice && (
              <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3">
                <p className="text-xs font-medium text-foreground leading-relaxed">
                  Chrome extensions work on Desktop Chrome—open PersonaGroomAI on Desktop Chrome to hover and try outfits on live with Anywear.
                </p>
              </div>
            )}

            {/* 3-Step Extension Setup Wizard */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Step 1: Install Extension */}
              <div className="rounded-2xl border border-border/75 bg-card/75 p-4 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                      1
                    </span>
                    <Chrome size={16} className="text-primary" />
                  </div>
                  <h4 className="text-sm font-bold text-foreground">Install Extension</h4>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Add the official <strong>Anywear: Live Virtual Try-On</strong> extension to Desktop Google Chrome from the Chrome Web Store.
                  </p>
                </div>

                <a
                  href={ANYWEAR_STORE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-primary px-3.5 py-2.5 text-xs font-bold text-primary-foreground shadow-sm hover:opacity-95 transition"
                >
                  <span>Get Anywear on Chrome Web Store</span>
                  <ExternalLink size={13} />
                </a>
              </div>

              {/* Step 2: Complete Extension Profile */}
              <div className="rounded-2xl border border-border/75 bg-card/75 p-4 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                      2
                    </span>
                    <Pin size={16} className="text-primary" />
                  </div>
                  <h4 className="text-sm font-bold text-foreground">Complete Extension Profile</h4>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Click Chrome&apos;s puzzle icon, pin the <strong>Anywear (&ldquo;A&rdquo;)</strong> icon to your toolbar, open it, and upload your base portrait photo once.
                  </p>
                </div>

                <div className="rounded-xl border border-border/70 bg-secondary/50 px-3 py-2 text-[11px] text-muted-foreground">
                  Tip: A clear, front-facing photo gives the cleanest garment alignment.
                </div>
              </div>

              {/* Step 3: Live Hover Try-On */}
              <div className="rounded-2xl border border-border/75 bg-card/75 p-4 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                      3
                    </span>
                    <MousePointerClick size={16} className="text-primary" />
                  </div>
                  <h4 className="text-sm font-bold text-foreground">Live Hover Try-On Inside PersonaGroomAI</h4>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Every outfit visual in Chat and the preview box below renders as an unobstructed <code className="text-primary font-semibold">&lt;img&gt;</code> so Anywear detects it automatically on hover.
                  </p>
                </div>

                <div className="rounded-xl border border-border/70 bg-secondary/50 px-3 py-2 text-[11px] text-muted-foreground">
                  Hover any outfit below or in Chat to see the Anywear Try-On button.
                </div>
              </div>
            </div>

            {/* Generate Try-On Ready Outfit Box (Unobstructed <img> for Anywear hover detection) */}
            <section className="rounded-2xl border border-border/80 bg-card/80 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-foreground flex items-center gap-2">
                    <Wand2 size={15} className="text-primary" />
                    <span>Generate Try-On Ready Outfit</span>
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Create an unobstructed, high-resolution garment image right here for instant Anywear hover try-on.
                  </p>
                </div>
              </div>

              {/* Quick Presets */}
              <div className="flex flex-wrap gap-1.5">
                {TRYON_READY_PRESETS.map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setAnywearOutfitPrompt(preset)}
                    className="rounded-full border border-border/80 bg-secondary/65 px-3 py-1 text-[11px] font-medium text-foreground hover:border-primary/50 hover:text-primary transition cursor-pointer text-left"
                  >
                    {preset.split(',')[0]}
                  </button>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={anywearOutfitPrompt}
                  onChange={(e) => setAnywearOutfitPrompt(e.target.value)}
                  placeholder="Describe any Pakistani outfit (e.g., Sage green chikankari kurta with ivory shalwar)..."
                  className="flex-1 rounded-2xl border border-border/80 bg-background/80 px-4 py-2.5 text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleGenerateAnywearOutfit}
                  disabled={anywearGenerating}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-primary px-5 py-2.5 text-xs sm:text-sm font-bold text-primary-foreground shadow-sm hover:opacity-95 transition cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <Wand2 size={15} className={anywearGenerating ? 'animate-spin' : ''} />
                  <span>{anywearGenerating ? 'Crafting outfit...' : 'Generate Try-On Ready Outfit'}</span>
                </button>
              </div>

              {anywearGenError && (
                <p className="text-xs font-medium text-amber-500">{anywearGenError}</p>
              )}

              {anywearGenerating ? (
                <div className="relative overflow-hidden rounded-2xl border border-primary/30 bg-secondary/50 min-h-[260px] flex flex-col items-center justify-center gap-2.5 p-6 text-center">
                  <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.8s_infinite] bg-gradient-to-r from-transparent via-primary/12 to-transparent" />
                  <Shirt size={24} className="text-primary animate-pulse relative z-10" />
                  <p className="text-xs sm:text-sm font-semibold text-foreground relative z-10">
                    Crafting try-on ready outfit...
                  </p>
                </div>
              ) : anywearGeneratedUrl ? (
                <div className="space-y-2.5">
                  {/* Clean unobstructed <img> container (zero pointer-events overlays) */}
                  <div className="rounded-2xl border border-border/80 bg-secondary/35 p-3 flex items-center justify-center">
                    <img
                      src={anywearGeneratedUrl}
                      alt={anywearOutfitPrompt || 'Try-on ready Pakistani outfit'}
                      className="max-h-[420px] w-auto max-w-full rounded-xl object-contain"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-muted-foreground">
                      Hover over the outfit image above to trigger Anywear extension try-on.
                    </span>
                    <a
                      href={anywearGeneratedUrl}
                      download="personagroom-tryon-ready-outfit.jpg"
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary px-3 py-1 text-xs font-semibold text-foreground hover:border-primary/45 transition"
                    >
                      <Download size={12} />
                      <span>Download</span>
                    </a>
                  </div>
                </div>
              ) : null}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
