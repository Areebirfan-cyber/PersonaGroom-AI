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
    spec.fabric,
    spec.colorName,
    spec.primaryColorHex,
    spec.secondaryColorHex,
    spec.gender,
    spec.seedKey,
    refreshNonce,
  ]);

  const candidates: OutfitImageCandidate[] = useMemo(() => {
    if (visual?.candidates && visual.candidates.length > 0) {
      return visual.candidates;
    }
    return [{ url: initialSvg, sourceLayer: 'svg_fallback' }];
  }, [visual, initialSvg]);

  const activeCandidate = candidates[Math.min(candidateIdx, candidates.length - 1)] || {
    url: initialSvg,
    sourceLayer: 'svg_fallback' as const,
  };
  const displaySrc = activeCandidate.url || visual?.fallbackSvgUrl || initialSvg;
  const activeLayer = activeCandidate.sourceLayer;
  const primaryHex = visual?.primaryHex || spec.primaryColorHex || '#0F4C3A';
  const secondaryHex = visual?.secondaryHex || spec.secondaryColorHex || '#F4EFE6';
  const fabricLabel = visual?.fabricLabel || spec.fabric || 'Cotton / Silk';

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
        designs: 'مزید ڈیزائن دیکھیں',
        sourceGemini: 'اسٹائل تصویر',
        sourceStudio: 'لباس کا نمونہ',
        sourceRef: 'حوالہ تصویر',
        sourceConcept: 'رنگ اور کپڑے کا انداز',
      }
    : isRomanLang
    ? {
        loading: 'تصویر بن رہی ہے... | Creating image...',
        refresh: 'Nayi Tasveer',
        designs: 'Mazeed Designs Dekhein',
        sourceGemini: 'Style Tasveer',
        sourceStudio: 'Kapray ka Design',
        sourceRef: 'Reference Photo',
        sourceConcept: 'Rang aur Kapray ka Andaaz',
      }
    : {
        loading: 'تصویر بن رہی ہے... | Creating image...',
        refresh: 'New Image',
        designs: 'View Real Designs',
        sourceGemini: 'Studio Look',
        sourceStudio: 'Outfit Preview',
        sourceRef: 'Reference Photo',
        sourceConcept: 'Color & Fabric Concept',
      };

  const advanceToNextTier = () => {
    setIsImgLoaded(false);
    setCandidateIdx((prev) => {
      if (prev + 1 < candidates.length) {
        return prev + 1;
      }
      return candidates.length - 1;
    });
  };

  const handleRefreshImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    setRefreshNonce((prev) => prev + 1);
  };

  const sourceLabel =
    activeLayer === 'gemini'
      ? uiText.sourceGemini
      : activeLayer === 'openverse'
      ? uiText.sourceRef
      : uiText.sourceConcept;

  return (
    <div className="w-full overflow-hidden rounded-xl">
      <div className="w-full h-44 rounded-xl overflow-hidden relative bg-black/5 mb-2.5">
        {(isLoading || !isImgLoaded) && activeLayer !== 'svg_fallback' && (
          <div className="absolute inset-0 z-10 overflow-hidden bg-slate-900/75 animate-pulse flex items-center justify-center">
            <div className="h-full w-full bg-gradient-to-r from-transparent via-white/10 to-transparent" />
            <span className="absolute text-sm font-medium text-white/90 px-3 text-center">
              {uiText.loading}
            </span>
          </div>
        )}

        <img
          src={displaySrc}
          alt={spec.title || spec.garment || 'Pakistani outfit visual preview'}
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
            if (activeLayer !== 'svg_fallback' && (img.naturalWidth < 32 || img.naturalHeight < 32)) {
              advanceToNextTier();
              return;
            }
            setIsImgLoaded(true);
          }}
          onError={() => {
            if (activeLayer !== 'svg_fallback') {
              advanceToNextTier();
            } else {
              setIsImgLoaded(true);
            }
          }}
          className={`w-full h-44 rounded-xl ${
            activeLayer === 'svg_fallback' ? 'object-contain bg-slate-950/90' : 'object-cover object-top'
          } transition duration-300 ${onOpenLightbox ? 'cursor-pointer hover:scale-[1.02]' : ''}`}
        />

        {/* Top-Right Single-Language Refresh Button */}
        <button
          type="button"
          onClick={handleRefreshImage}
          title={uiText.refresh}
          aria-label={uiText.refresh}
          className="absolute top-2 right-2 z-20 inline-flex items-center gap-1 rounded-full border border-white/25 bg-black/70 px-2.5 py-1 text-sm font-semibold text-white backdrop-blur-sm hover:bg-black/85 transition cursor-pointer"
        >
          <RefreshCw size={12} className={isLoading ? 'animate-spin' : ''} />
          <span>{uiText.refresh}</span>
        </button>

        {/* Compact Color & Fabric Tag in Full Single-Card Mode */}
        {!compact && (
          <div className="pointer-events-none absolute bottom-2 left-2 right-2 z-20 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/70 px-2.5 py-1 text-sm font-semibold text-white backdrop-blur-sm truncate">
              <span
                className="h-2.5 w-2.5 rounded-full border border-white/60 shrink-0"
                style={{ backgroundColor: primaryHex }}
              />
              <span
                className="h-2.5 w-2.5 rounded-full border border-white/60 shrink-0"
                style={{ backgroundColor: secondaryHex }}
              />
              <span className="truncate">{fabricLabel}</span>
            </span>
          </div>
        )}
      </div>

      {!compact && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 pt-1 pb-0.5 text-sm"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="text-sm font-medium text-muted-foreground">{sourceLabel}</span>
          <a
            href={marketUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-primary/35 bg-primary/10 px-3 py-1 text-sm font-semibold text-primary hover:bg-primary/20 transition"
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
