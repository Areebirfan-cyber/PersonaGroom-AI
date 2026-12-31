import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, RefreshCw, Search } from 'lucide-react';
import {
  buildGarmentSvgDataUri,
  buildRealMarketDesignsUrl,
  generateOrFetchOutfitImage,
  OutfitImageCandidate,
  OutfitVisualResult,
  OutfitVisualSpec,
} from '../services/freeImageGen';
import { Language } from '../types';

interface Props {
  spec: OutfitVisualSpec;
  onOpenLightbox?: (src: string, caption: string) => void;
  compact?: boolean;
  language?: Language;
}

export const OutfitVisualCardImage: React.FC<Props> = ({
  spec,
  onOpenLightbox,
  compact = false,
  language = 'en',
}) => {
  const initialSvg = useMemo(
    () => buildGarmentSvgDataUri(spec),
    [
      spec.garment,
      spec.title,
      spec.fabric,
      spec.primaryColorHex,
      spec.secondaryColorHex,
      spec.gender,
    ]
  );
  const marketUrl = useMemo(
    () => buildRealMarketDesignsUrl(spec),
    [spec.searchQuery, spec.colorName, spec.fabric, spec.garment, spec.title]
  );

  const [visual, setVisual] = useState<OutfitVisualResult | null>(null);
  const [candidateIdx, setCandidateIdx] = useState<number>(0);
  const [refreshNonce, setRefreshNonce] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isImgLoaded, setIsImgLoaded] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setIsImgLoaded(false);
    setCandidateIdx(0);

    generateOrFetchOutfitImage(spec, {
      preferredTierIndex: 0,
      refreshNonce,
      bypassCache: refreshNonce > 0,
    })
      .then((res) => {
        if (!active) return;
        setVisual(res);
        setCandidateIdx(0);
        setIsLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setVisual(null);
        setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    spec.garment,
    spec.title,
    spec.bottom,
    spec.fabric,
    spec.colorName,
    spec.primaryColorHex,
    spec.secondaryColorHex,
    spec.footwear,
    spec.accessories,
    spec.occasion,
    spec.gender,
    spec.seedKey,
    spec.pregeneratedImageUrl,
    refreshNonce,
  ]);

  const candidates: OutfitImageCandidate[] = useMemo(() => {
    if (visual?.candidates && visual.candidates.length > 0) {
      return visual.candidates.filter((c) => Boolean(c.url));
    }
    return [];
  }, [visual]);

  const activeCandidate = candidates[Math.min(candidateIdx, Math.max(0, candidates.length - 1))];
  const displaySrc = activeCandidate?.url || '';
  const activeLayer = activeCandidate?.sourceLayer || 'svg_fallback';
  const primaryHex = visual?.primaryHex || spec.primaryColorHex || '#0F4C3A';
  const secondaryHex = visual?.secondaryHex || spec.secondaryColorHex || '#F4EFE6';
  const fabricLabel = visual?.fabricLabel || spec.fabric || '';
  const hasRealImage = Boolean(displaySrc);

  const isUrLang =
    language === 'ur' ||
    language === 'punjabi' ||
    language === 'sindhi' ||
    language === 'pashto' ||
    language === 'balochi' ||
    language === 'saraiki' ||
    language === 'hindko' ||
    language === 'kashmiri' ||
    language === 'brahui' ||
    language === 'shina' ||
    language === 'balti';
  const isRomanLang = language === 'roman';

  const uiText = isUrLang
    ? {
        loading: 'تصویر بن رہی ہے... | Creating image...',
        refresh: 'نئی تصویر',
        retry: 'دوبارہ کوشش کریں',
        unavailable: 'ابھی تصویر تیار نہیں ہو سکی — نیچے ڈیزائن دیکھیں',
        designs: 'فوٹوز دیکھیں',
        sourceGemini: 'اسٹائل تصویر',
        sourceStudio: 'لباس کا نمونہ',
        sourceRef: 'حوالہ تصویر',
        sourceConcept: 'رنگ اور کپڑے کا انداز',
      }
    : isRomanLang
    ? {
        loading: 'تصویر بن رہی ہے... | Creating image...',
        refresh: 'Nayi Tasveer',
        retry: 'Dobara Koshish Karein',
        unavailable: 'Live preview busy hai — neeche Photos Dekhein ya Retry karein',
        designs: 'Photos Dekhein',
        sourceGemini: 'Style Tasveer',
        sourceStudio: 'Kapray ka Design',
        sourceRef: 'Reference Photo',
        sourceConcept: 'Rang aur Kapray ka Andaaz',
      }
    : {
        loading: 'Creating image...',
        refresh: 'New Image',
        retry: 'Retry Image',
        unavailable: 'Preview busy right now — view photos below or retry',
        designs: 'Photos Dekhein',
        sourceGemini: 'Studio Look',
        sourceStudio: 'Outfit Preview',
        sourceRef: 'Reference Photo',
        sourceConcept: 'Preview',
      };

  const advanceToNextTier = () => {
    setIsImgLoaded(false);
    setCandidateIdx((prev) => {
      if (prev + 1 < candidates.length) {
        return prev + 1;
      }
      return candidates.length;
    });
  };

  const handleRefreshImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isLoading) return;
    setRefreshNonce((prev) => prev + 1);
  };

  const sourceLabel =
    activeLayer === 'gemini' || activeLayer === 'cloudflare'
      ? uiText.sourceGemini
      : activeLayer === 'openverse'
      ? uiText.sourceRef
      : uiText.sourceConcept;

  const showErrorFallback = !isLoading && (!hasRealImage || candidateIdx >= candidates.length);

  return (
    <div className={`w-full ${compact ? '' : 'max-w-[340px] mx-auto'}`}>
      <div
        className={`group/img relative w-full ${
          showErrorFallback || isLoading || !isImgLoaded ? 'h-60' : 'max-h-72'
        } overflow-hidden rounded-[18px] border border-border/80 bg-secondary/45 shadow-[0_12px_28px_-14px_rgba(0,0,0,0.4)] transition-all duration-300 hover:border-primary/50 ${
          compact ? 'mb-1' : 'mb-1.5'
        } flex items-center justify-center`}
      >
        {isLoading && (
          <div className="atelier-loading-shimmer absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-secondary/75 backdrop-blur-sm">
            <span className="atelier-icon-well h-9 w-9 rounded-full flex items-center justify-center text-primary">
              <RefreshCw size={15} className="animate-spin" />
            </span>
            <span className="text-xs font-semibold tracking-wide text-foreground/85 px-4 text-center">
              {uiText.loading}
            </span>
          </div>
        )}

        {showErrorFallback ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 px-4 text-center bg-secondary/45">
            <span className="text-xs sm:text-sm font-medium text-muted-foreground">
              {uiText.unavailable}
            </span>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleRefreshImage}
                disabled={isLoading}
                className="atelier-btn-press liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-primary/40 px-3.5 py-1 text-xs font-semibold text-primary hover:bg-primary/15 disabled:opacity-50 transition cursor-pointer"
              >
                <RefreshCw size={12} />
                <span>{uiText.retry}</span>
              </button>
              <a
                href={marketUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="atelier-btn-press liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-1 text-xs font-semibold text-foreground hover:border-primary/45 hover:text-primary transition"
              >
                <Search size={12} />
                <span>{uiText.designs}</span>
                <ExternalLink size={10} />
              </a>
            </div>
          </div>
        ) : hasRealImage ? (
          <>
            {!isImgLoaded && (
              <div className="atelier-loading-shimmer absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-secondary/75 backdrop-blur-sm">
                <span className="atelier-icon-well h-9 w-9 rounded-full flex items-center justify-center text-primary">
                  <RefreshCw size={15} className="animate-spin" />
                </span>
                <span className="text-xs font-semibold tracking-wide text-foreground/85 px-4 text-center">
                  {uiText.loading}
                </span>
              </div>
            )}
            <img
              src={displaySrc}
              alt={spec.title || spec.garment || 'Outfit preview'}
              referrerPolicy="no-referrer"
              loading="lazy"
              onClick={(e) => {
                if (onOpenLightbox) {
                  e.stopPropagation();
                  onOpenLightbox(displaySrc, spec.title || spec.garment || uiText.sourceStudio);
                }
              }}
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth < 32 || img.naturalHeight < 32) {
                  advanceToNextTier();
                  return;
                }
                setIsImgLoaded(true);
              }}
              onError={() => {
                advanceToNextTier();
              }}
              className={`max-h-72 w-auto max-w-full object-contain mx-auto transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                onOpenLightbox ? 'cursor-pointer group-hover/img:scale-[1.02]' : ''
              }`}
            />
            {/* Subtle bottom vignette for legibility */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/45 via-black/10 to-transparent" />
          </>
        ) : null}

        {/* Top-Right Single-Language Refresh / Regenerate Button */}
        {!showErrorFallback && (
          <button
            type="button"
            onClick={handleRefreshImage}
            disabled={isLoading}
            title={uiText.refresh}
            aria-label={uiText.refresh}
            className="atelier-btn-press absolute top-2.5 right-2.5 z-20 inline-flex items-center gap-1.5 rounded-full border border-[#D6B36A]/40 bg-[#090A0D]/76 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-[#FAF6F0] backdrop-blur-md shadow-lg hover:bg-[#090A0D]/92 hover:border-[#D6B36A]/70 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
          >
            <RefreshCw size={11} className={isLoading ? 'animate-spin text-[#D6B36A]' : 'text-[#D6B36A]'} />
            <span>{uiText.refresh}</span>
          </button>
        )}

        {/* Refined Color & Fabric Pill */}
        {!compact && hasRealImage && !showErrorFallback && fabricLabel && (
          <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-20 flex items-center justify-between gap-2">
            <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#D6B36A]/30 bg-[#090A0D]/76 px-3 py-1 text-xs font-semibold text-[#FAF6F0] backdrop-blur-md shadow-md">
              <span
                className="h-2.5 w-2.5 rounded-full border border-[#FAF6F0]/70 shrink-0"
                style={{ backgroundColor: primaryHex }}
              />
              <span
                className="h-2.5 w-2.5 rounded-full border border-[#FAF6F0]/70 shrink-0"
                style={{ backgroundColor: secondaryHex }}
              />
              <span className="truncate">{fabricLabel}</span>
            </span>
          </div>
        )}
      </div>

      {!compact && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-sm"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            {showErrorFallback ? '' : sourceLabel}
          </span>
          <a
            href={marketUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="atelier-btn-press liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-primary/40 px-3.5 py-1 text-xs font-semibold text-primary hover:bg-primary/15 transition"
          >
            <Search size={12} />
            <span>{uiText.designs}</span>
            <ExternalLink size={10} />
          </a>
        </div>
      )}
    </div>
  );
};

export const OutfitImageCard = OutfitVisualCardImage;
