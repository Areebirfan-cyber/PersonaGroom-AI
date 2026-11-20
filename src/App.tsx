import React, { useState, useEffect, useRef, useMemo } from 'react';
import confetti from 'canvas-confetti';
import {
  Theme,
  Language,
  Gender,
  AgeGroup,
  CategoryId,
  ChatMessage,
  StylingAdvice,
  ResponseType,
  SavedLook,
  StylePreference,
  StyleSelection,
  SkinToneId,
  BudgetTierId,
  AdaptiveProfileField,
  Season,
  AdviceRating,
  UserLearningProfile,
  UserStyleMemory,
  UploadedImageAttachment,
  WardrobeItem,
  CuratedOutfitOption,
  LiveCameraOutfitAnalysis,
  SavedTryOnLook,
} from './types';
import {
  SKIN_TONE_OPTIONS,
  BUDGET_TIER_OPTIONS,
  GENDER_QUICK_OPTIONS,
  STYLE_QUICK_OPTIONS,
  getSkinToneLabel,
  getBudgetTierLabel,
  getStyleSelectionLabel,
  detectPromptLanguage,
  extractProfileUpdatesFromPrompt,
  shouldRequestProfileClarification,
  buildAdaptiveIntakeAdvice,
} from './utils/adaptiveProfile';
import {
  CATEGORIES,
  AGE_GROUPS,
  STYLE_PREFERENCES,
  UI_TRANSLATIONS,
  detectCategory,
  getFallbackAdvice,
  resolveLookImage,
  resolveEffectiveGender,
  calculateLearningProfile,
} from './data/fashionKnowledge';
import {
  MAX_CHAT_IMAGES,
  processImageFiles,
  normalizeDataUrlToAttachment,
  compressDataUrlForFirestore,
} from './lib/imageUpload';
import { triggerHaptic, hapticsService } from './lib/haptics';
import { LookbookModal } from './components/LookbookModal';
import { DigitalWardrobeModal } from './components/DigitalWardrobeModal';
import { DarziSpecModal } from './components/DarziSpecModal';
import { ColorStudioModal } from './components/ColorStudioModal';
import { BudgetPlannerModal } from './components/BudgetPlannerModal';
import { AdviceRatingCard } from './components/AdviceRatingCard';
import { QuickFeedbackBar } from './components/QuickFeedbackBar';
import { StylistMemoryModal } from './components/StylistMemoryModal';
import { ImageLightboxModal } from './components/ImageLightboxModal';
import { ThreeFashionRunwayModal } from './components/ThreeFashionRunwayModal';
import { GeminiChatbotModal } from './components/GeminiChatbotModal';
import { ImageStudioModal } from './components/ImageStudioModal';
import { LiveVoiceModal } from './components/LiveVoiceModal';
import { LiveCameraStylistModal } from './components/LiveCameraStylistModal';
import { VirtualTryOnModal } from './components/VirtualTryOnModal';
import { AuthModal } from './components/AuthModal';
import { LandingPage, AuthIntentTab } from './components/LandingPage';
import { WeeklyTrendsPanel } from './components/WeeklyTrendsPanel';
import {
  executeConsultWithFailover,
  executeLiveCameraAnalysisWithFailover,
} from './services/chatFailover';
import { generateImageWithFailover } from './services/freeImageGen';
import { useAuth } from './context/AuthContext';
import {
  saveLookToFirestore,
  deleteLookFromFirestore,
  fetchSavedLooksFromFirestore,
  saveRatingToFirestore,
  fetchRatingsFromFirestore,
  saveUserProfileToFirestore,
  fetchUserProfileFromFirestore,
  saveChatSessionToFirestore,
  fetchChatSessionFromFirestore,
  saveWardrobeItemToFirestore,
  deleteWardrobeItemFromFirestore,
  fetchWardrobeItemsFromFirestore,
  normalizeWardrobeItemForStorage,
  saveLiveStylistAnalysisToFirestore,
  saveTryOnLookToFirestore,
  fetchTryOnLooksFromFirestore,
  deleteTryOnLookFromFirestore,
} from './lib/firestoreData';
import { sanitizeInput } from './lib/security';
import {
  Mic,
  MicOff,
  Paperclip,
  Send,
  Volume2,
  X,
  Bookmark,
  BookmarkCheck,
  Scissors,
  Palette,
  DollarSign,
  Sparkles,
  BookOpen,
  Share2,
  Check,
  Bot,
  RefreshCw,
  Eye,
  Camera,
  Brain,
  SlidersHorizontal,
  Maximize2,
  Menu,
  Box,
  Radio,
  Wand2,
  Database,
  Search,
  ExternalLink,
  MessageCircle,
  MapPin,
  RotateCcw,
  ShieldCheck,
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Shirt,
  Info,
  CheckCircle2,
  Compass,
  Watch,
  Layers,
  Calendar,
  Award,
  Cloud,
  LogOut,
} from 'lucide-react';
import { BrandMonogram } from './components/BrandMonogram';
import { StudioIcon, StudioIconKey } from './components/StudioIcon';

interface CulturalStyleTipsData {
  title: string;
  culturalNote: string;
  tips: string[];
  source?: string;
}

const styleTipsClientCache = new Map<string, CulturalStyleTipsData>();

interface FailSafeImageCardProps {
  primarySrc: string;
  fallbackSrc: string;
  localFallbackSrc?: string;
  caption: string;
  isAiGen: boolean;
  isGenerating: boolean;
  category?: CategoryId;
  gender?: Gender;
  language?: Language;
  season?: Season;
  stylePreference?: StylePreference;
  onOpenLightbox: () => void;
  onRegenerate: () => void;
}

const FailSafeImageCard: React.FC<FailSafeImageCardProps> = ({
  primarySrc,
  fallbackSrc,
  caption,
  isAiGen,
  isGenerating,
  category = 'festive',
  gender = 'men',
  language = 'roman',
  season = 'festive',
  stylePreference = 'traditional',
  onOpenLightbox,
  onRegenerate,
}) => {
  const [currentSrc, setCurrentSrc] = useState(primarySrc);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [styleTips, setStyleTips] = useState<CulturalStyleTipsData | null>(null);
  const [isLoadingTips, setIsLoadingTips] = useState(false);
  const [isTipsExpanded, setIsTipsExpanded] = useState(true);
  const [hasEntered, setHasEntered] = useState(false);

  useEffect(() => {
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setHasEntered(true);
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, []);

  useEffect(() => {
    setCurrentSrc(primarySrc);
    setIsLoaded(false);
    setHasError(false);
  }, [primarySrc]);

  const fetchCulturalTips = async (forceRefresh = false, signal?: AbortSignal) => {
    const cacheKey = `${category}|${gender}|${language}|${season}|${stylePreference}`;
    if (!forceRefresh) {
      const cached = styleTipsClientCache.get(cacheKey);
      if (cached) {
        setStyleTips(cached);
        return;
      }
    }

    setIsLoadingTips(true);
    try {
      const res = await fetch('/api/agent/style-tips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          category,
          gender,
          language,
          season,
          stylePreference,
          caption,
          forceRefresh,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: CulturalStyleTipsData = await res.json();
      if (data?.tips && data.tips.length > 0) {
        styleTipsClientCache.set(cacheKey, data);
        setStyleTips(data);
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      const fallbackAdvice = getFallbackAdvice('', gender, 'uni', language, category, stylePreference);
      const localTips: CulturalStyleTipsData = {
        title: 'Style Tips',
        culturalNote:
          fallbackAdvice.color ||
          'Curated Pakistani cultural styling notes balanced to your outfit category and season.',
        tips: [
          fallbackAdvice.fabricRecommendation,
          fallbackAdvice.darziTip,
          fallbackAdvice.footwear,
        ].filter((item): item is string => Boolean(item && item.trim())),
        source: 'cultural-kb',
      };
      setStyleTips(localTips);
    } finally {
      setIsLoadingTips(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    fetchCulturalTips(false, controller.signal);
    return () => controller.abort();
  }, [category, gender, language, season, stylePreference]);

  const handleError = () => {
    if (fallbackSrc && currentSrc !== fallbackSrc) {
      setCurrentSrc(fallbackSrc);
    } else {
      setHasError(true);
    }
  };

  if (hasError || !currentSrc) return null;

  const isUr = language === 'ur';

  return (
    <div
      className={`space-y-2 transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none motion-reduce:opacity-100 motion-reduce:translate-y-0 motion-reduce:scale-100 ${
        hasEntered ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-3 scale-[0.985]'
      }`}
    >
      <figure
        onClick={onOpenLightbox}
        className="group relative cursor-pointer overflow-hidden rounded-xl border border-border bg-secondary/20 shadow-xs transition duration-300 hover:border-primary/60 min-h-[16rem]"
      >
        {!isLoaded && !isGenerating && (
          <div className="absolute inset-0 bg-secondary/60 animate-pulse flex flex-col items-center justify-center gap-2 z-10 backdrop-blur-xs">
            <RefreshCw size={24} className="animate-spin text-primary" />
            <span className="text-[11px] font-medium text-muted-foreground tracking-wide">
              Loading Style Visual...
            </span>
          </div>
        )}

        <img
          src={currentSrc}
          alt={caption}
          loading="lazy"
          onLoad={(e) => {
            const img = e.currentTarget;
            // Refusal detection: if width is 0 or tiny placeholder
            if (img.naturalWidth === 0 || img.naturalWidth < 10) {
              handleError();
            } else {
              setIsLoaded(true);
            }
          }}
          onError={handleError}
          className={`h-64 sm:h-72 w-full object-cover transition duration-500 group-hover:scale-103 ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />

        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition duration-200 flex items-center justify-center gap-2 z-20">
          <span className="rounded-full bg-black/75 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md flex items-center gap-1.5 shadow-lg">
            <Maximize2 size={13} /> Click for Full View & Zoom
          </span>
        </div>

        {isAiGen && (
          <div className="absolute top-2.5 left-2.5 rounded-full bg-primary/95 text-primary-foreground px-2.5 py-1 text-[10px] font-bold tracking-wide backdrop-blur-md shadow-md flex items-center gap-1.5 border border-white/20 z-20">
            <Sparkles size={11} className="text-amber-300" />
            <span>Bespoke Studio Look</span>
          </div>
        )}

        {isGenerating && (
          <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-md flex flex-col items-center justify-center gap-2.5 p-4 text-center z-30">
            <RefreshCw size={26} className="animate-spin text-primary" />
            <span className="text-xs font-bold text-white tracking-wide">
              Crafting your look...
            </span>
          </div>
        )}

        <figcaption className="bg-secondary/90 px-3.5 py-2 text-[11px] uppercase tracking-wider text-muted-foreground flex items-center justify-between">
          <span className="font-semibold text-foreground flex items-center gap-1 truncate max-w-[70%]">
            {caption}
          </span>
          <span className="text-[10px] text-primary flex items-center gap-1 shrink-0 font-medium">
            <Maximize2 size={11} /> Full Screen
          </span>
        </figcaption>
      </figure>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
        <button
          type="button"
          onClick={onRegenerate}
          disabled={isGenerating}
          className="flex items-center gap-1.5 text-[11px] font-semibold text-primary hover:underline transition disabled:opacity-50 cursor-pointer"
        >
          <Sparkles size={13} className={isGenerating ? 'animate-spin' : ''} />
          <span>
            {isGenerating
              ? 'Crafting your look...'
              : isAiGen
              ? 'Regenerate Studio Look'
              : 'Generate Studio Visual'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenLightbox}
          className="text-[11px] text-muted-foreground hover:text-foreground flex items-center gap-1 cursor-pointer"
        >
          <Maximize2 size={12} />
          <span>Open in Fullscreen</span>
        </button>
      </div>

      {/* Contextual Cultural Style Tips Section */}
      <section
        dir={isUr ? 'rtl' : 'ltr'}
        className={`rounded-xl border border-primary/20 bg-secondary/35 px-3.5 py-2.5 space-y-2 ${
          isUr ? 'font-urdu text-right' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setIsTipsExpanded((v) => !v)}
            className="flex items-center gap-1.5 text-left cursor-pointer group"
          >
            <BookOpen size={13} className="text-primary shrink-0" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-primary group-hover:underline">
              Style Tips
            </span>
            <span className="rounded-md bg-primary/12 border border-primary/25 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-primary">
              {CATEGORIES.find((c) => c.id === category)?.label || category}
            </span>
          </button>

          <button
            type="button"
            onClick={() => fetchCulturalTips(true)}
            disabled={isLoadingTips}
            title="Refresh Cultural Style Tips"
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground hover:text-primary hover:bg-secondary/70 transition disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw size={11} className={isLoadingTips ? 'animate-spin text-primary' : ''} />
            <span>{isLoadingTips ? 'Loading...' : 'Refresh'}</span>
          </button>
        </div>

        {isTipsExpanded && (
          isLoadingTips && !styleTips ? (
            <div className="space-y-1.5 py-1 animate-pulse">
              <div className="h-2.5 w-4/5 rounded bg-muted-foreground/20" />
              <div className="h-2.5 w-full rounded bg-muted-foreground/15" />
              <div className="h-2.5 w-3/4 rounded bg-muted-foreground/15" />
            </div>
          ) : styleTips ? (
            <div className="space-y-1.5">
              {styleTips.culturalNote && (
                <p className="text-[11px] font-medium text-muted-foreground leading-relaxed">
                  {styleTips.culturalNote}
                </p>
              )}
              <ul className="space-y-1 text-xs text-foreground/95">
                {styleTips.tips.map((tip, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                    <span className="leading-relaxed">{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null
        )}
      </section>
    </div>
  );
};

const SEASON_TIPS: Record<
  Season,
  { title: string; iconKey: StudioIconKey; fabrics: string; styling: string }
> = {
  summer: {
    title: 'Summer Season',
    iconKey: 'sun',
    fabrics: 'Egyptian Cotton, Pure Lawn, Linen, Mulmul, Light Chiffon',
    styling: 'Pastel & earthy hues, unlined soft collars, relaxed cuts, light citrus/floral attars.',
  },
  winter: {
    title: 'Winter Season',
    iconKey: 'snowflake',
    fabrics: 'Kashmiri Pashmina, Italian Wool, Velvet, Karandi, Marina',
    styling: 'Rich jewel tones (emerald, deep maroon, navy), structured waistcoats, warm amber/oud notes.',
  },
  monsoon: {
    title: 'Monsoon Season',
    iconKey: 'cloud_rain',
    fabrics: 'Treated Wash & Wear, Quick-Dry Poly-Cotton Blend, Rayon',
    styling: 'Darker mud-resistant hems, anti-humidity wrinkle-free silhouettes, fresh aquatic/vetiver accords.',
  },
  festive: {
    title: 'Festive Season',
    iconKey: 'sparkles',
    fabrics: 'Pure Raw Silk, Banarsi Brocade, Jamawar, Organza, Tissue',
    styling: 'Intricate zari & tilla work, gold plackets, regal embroidery, royal sandalwood/oriental attars.',
  },
};

const KNOWN_LOOK_PALETTES: Array<{ pattern: RegExp; hex: string; label: string }> = [
  { pattern: /\bivory|off-white|cream|champagne\b/i, hex: '#F3EAD8', label: 'Ivory' },
  { pattern: /\bemerald|bottle green|forest green\b/i, hex: '#0F766E', label: 'Emerald' },
  { pattern: /\bmaroon|burgundy|oxblood|wine\b/i, hex: '#7F1D1D', label: 'Maroon' },
  { pattern: /\bnavy|midnight blue\b/i, hex: '#1E3A8A', label: 'Navy' },
  { pattern: /\bsage|olive|pistachio|mint\b/i, hex: '#6B8E23', label: 'Sage' },
  { pattern: /\bcharcoal|slate|graphite\b/i, hex: '#334155', label: 'Charcoal' },
  { pattern: /\bblack|jet|onyx|obsidian\b/i, hex: '#18181B', label: 'Jet Black' },
  { pattern: /\bgold|tilla|zari|champagne gold|amber\b/i, hex: '#D4AF37', label: 'Antique Gold' },
  { pattern: /\brust|terracotta|burnt orange|copper\b/i, hex: '#B45309', label: 'Terracotta' },
  { pattern: /\brose|crimson|blush|magenta|ruby\b/i, hex: '#BE123C', label: 'Crimson Rose' },
  { pattern: /\bplum|purple|aubergine|violet\b/i, hex: '#581C87', label: 'Royal Plum' },
  { pattern: /\bbeige|sand|camel|khaki|fawn|taupe\b/i, hex: '#C2A88B', label: 'Sand Beige' },
  { pattern: /\bteal|turquoise|firozi\b/i, hex: '#0D9488', label: 'Teal' },
  { pattern: /\bwhite|crisp white\b/i, hex: '#F8FAFC', label: 'Crisp White' },
];

interface ParsedLookOption {
  index: number;
  title: string;
  summary: string;
  details: string[];
  budget?: string;
  colors: Array<{ hex: string; label: string }>;
}

function parseMultiOptionLooks(
  intro: string | undefined,
  baseAdvice: StylingAdvice
): { preamble: string; options: ParsedLookOption[] } | null {
  if (!intro || intro.trim().length < 80) return null;

  const headingRegex =
    /(?:^|\n)\s*(?:#{1,4}\s*)?(?:\*\*)?(?:(?:Option|Look|Style|Outfit)\s*(?:#|No\.?\s*)?([1-6A-D])(?:\s*[:\-–—]|\*\*)|([1-6])[.)]\s+\*\*([^*\n]{4,70})\*\*)/gi;

  const matches: Array<{ start: number; bodyStart: number; rawTitle: string }> = [];
  let match: RegExpExecArray | null;
  while ((match = headingRegex.exec(intro)) !== null) {
    const start = match.index + (intro[match.index] === '\n' ? 1 : 0);
    const bodyStart = headingRegex.lastIndex;
    const rawLine = intro.slice(start, intro.indexOf('\n', start) === -1 ? undefined : intro.indexOf('\n', start));
    const cleanedTitle = rawLine
      .replace(/^#{1,4}\s*/, '')
      .replace(/^\*\*|\*\*$/g, '')
      .replace(/\*\*/g, '')
      .trim();
    matches.push({ start, bodyStart, rawTitle: cleanedTitle });
  }

  if (matches.length < 2) return null;

  const preamble = intro.slice(0, matches[0].start).trim();
  const options: ParsedLookOption[] = matches.map((m, idx) => {
    const nextStart = idx + 1 < matches.length ? matches[idx + 1].start : intro.length;
    const sectionText = intro.slice(m.bodyStart, nextStart).trim();
    const lines = sectionText
      .split('\n')
      .map((l) => l.replace(/^[-•*]\s*/, '').replace(/\*\*/g, '').trim())
      .filter(Boolean);

    const budgetMatch =
      sectionText.match(/(?:PKR|Rs\.?)\s*[\d,]+(?:\s*[-–to]+\s*(?:PKR|Rs\.?)?\s*[\d,]+)?/i) ||
      m.rawTitle.match(/(?:PKR|Rs\.?)\s*[\d,]+(?:\s*[-–to]+\s*(?:PKR|Rs\.?)?\s*[\d,]+)?/i);

    const matchedPalettes: Array<{ hex: string; label: string }> = [];
    for (const p of KNOWN_LOOK_PALETTES) {
      if (p.pattern.test(`${m.rawTitle} ${sectionText}`) && matchedPalettes.length < 4) {
        matchedPalettes.push({ hex: p.hex, label: p.label });
      }
    }
    if (matchedPalettes.length === 0 && baseAdvice.colorHexes?.length) {
      baseAdvice.colorHexes.slice(0, 4).forEach((hex) => {
        matchedPalettes.push({ hex, label: hex.toUpperCase() });
      });
    }

    const titleParts = m.rawTitle.split(/[:–—-]/);
    const cleanHeading =
      titleParts.length > 1 && /^(option|look|style|outfit|\d+)/i.test(titleParts[0].trim())
        ? `${titleParts[0].trim()} · ${titleParts.slice(1).join(':').trim()}`
        : m.rawTitle;

    return {
      index: idx + 1,
      title: cleanHeading,
      summary: lines[0] || '',
      details: lines.slice(1, 5),
      budget: budgetMatch?.[0] || baseAdvice.estimatedBudgetPkr,
      colors: matchedPalettes,
    };
  });

  return options.length >= 2 ? { preamble, options } : null;
}

export default function App() {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem('persona_theme') || localStorage.getItem('personagroom_theme');
      return (saved as Theme) || 'dark';
    } catch {
      return 'dark';
    }
  });
  const [language, setLanguage] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('persona_lang');
      return (saved as Language) || 'roman';
    } catch {
      return 'roman';
    }
  });
  const [gender, setGender] = useState<Gender>(() => {
    try {
      const saved = localStorage.getItem('persona_gender_v2');
      return (saved as Gender) || 'auto';
    } catch {
      return 'auto';
    }
  });
  const [ageGroup, setAgeGroup] = useState<AgeGroup>(() => {
    try {
      const saved = localStorage.getItem('persona_age_v2');
      return (saved as AgeGroup) || 'auto';
    } catch {
      return 'auto';
    }
  });
  useEffect(() => {
    try {
      localStorage.removeItem('persona_api_key');
    } catch {
      // ignore
    }
  }, []);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [styleSelection, setStyleSelection] = useState<StyleSelection>(() => {
    try {
      const saved = localStorage.getItem('personagroom_style_selection_v2');
      if (
        saved === 'auto' ||
        saved === 'traditional' ||
        saved === 'minimalist' ||
        saved === 'fusion' ||
        saved === 'luxury'
      ) {
        return saved;
      }
      return 'auto';
    } catch {
      return 'auto';
    }
  });
  const stylePreference: StylePreference =
    styleSelection === 'auto' ? 'traditional' : styleSelection;

  const [skinTone, setSkinTone] = useState<SkinToneId>(() => {
    try {
      const saved = localStorage.getItem('personagroom_skin_tone_v2');
      if (
        saved === 'auto' ||
        saved === 'fair_cool' ||
        saved === 'wheatish_medium' ||
        saved === 'warm_olive' ||
        saved === 'deep_dusky'
      ) {
        return saved;
      }
      return 'auto';
    } catch {
      return 'auto';
    }
  });

  const [budgetTier, setBudgetTier] = useState<BudgetTierId>(() => {
    try {
      const saved = localStorage.getItem('personagroom_budget_tier_v2');
      if (
        saved === 'auto' ||
        saved === 'under_5k' ||
        saved === '5k_15k' ||
        saved === '15k_35k' ||
        saved === 'luxury_35k'
      ) {
        return saved;
      }
      return 'auto';
    } catch {
      return 'auto';
    }
  });

  const [season, setSeason] = useState<Season>(() => {
    try {
      const saved = localStorage.getItem('personagroom_season');
      return (saved as Season) || 'festive';
    } catch {
      return 'festive';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('personagroom_season', season);
    } catch (e) {
      console.error(e);
    }
  }, [season]);

  // Save settings to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('persona_theme', theme);
      localStorage.setItem('personagroom_theme', theme);
    } catch (e) {
      console.error(e);
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem('persona_lang', language);
    } catch (e) {
      console.error(e);
    }
  }, [language]);

  useEffect(() => {
    try {
      localStorage.setItem('persona_gender_v2', gender);
    } catch (e) {
      console.error(e);
    }
  }, [gender]);

  useEffect(() => {
    try {
      localStorage.setItem('persona_age_v2', ageGroup);
    } catch (e) {
      console.error(e);
    }
  }, [ageGroup]);

  const [selectedOptionByMsgId, setSelectedOptionByMsgId] = useState<Record<string, number>>({});
  const [expandAllOptionsByMsgId, setExpandAllOptionsByMsgId] = useState<Record<string, boolean>>({});
  const [inputPrompt, setInputPrompt] = useState<string>('');
  const [attachedImages, setAttachedImages] = useState<UploadedImageAttachment[]>([]);
  const [replacingImageIdx, setReplacingImageIdx] = useState<number | null>(null);
  const [isConsulting, setIsConsulting] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [activeSpeechIndex, setActiveSpeechIndex] = useState<number | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem('persona_chat_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Save chat history to localStorage
  useEffect(() => {
    try {
      if (messages.length > 0) {
        localStorage.setItem('persona_chat_history', JSON.stringify(messages.slice(-20)));
      }
    } catch (e) {
      console.error(e);
    }
  }, [messages]);

  const handleClearChat = () => {
    setMessages([]);
    localStorage.removeItem('persona_chat_history');
    setToastMessage('Chat history cleared.');
    setTimeout(() => setToastMessage(null), 2500);
  };
  const [savedLooks, setSavedLooks] = useState<SavedLook[]>(() => {
    try {
      const stored = localStorage.getItem('personagroom_saved_looks');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  // User ratings & continuous learning feedback history
  const [ratings, setRatings] = useState<AdviceRating[]>(() => {
    try {
      const stored = localStorage.getItem('personagroom_ratings');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });
  const [userStyleMemory, setUserStyleMemory] = useState<UserStyleMemory>(() => {
    try {
      const stored = localStorage.getItem('userStyleMemory');
      if (stored) {
        const parsed = JSON.parse(stored);
        return {
          liked: Array.isArray(parsed?.liked) ? parsed.liked : [],
          disliked: Array.isArray(parsed?.disliked) ? parsed.disliked : [],
          corrections: Array.isArray(parsed?.corrections) ? parsed.corrections : [],
          updatedAt: parsed?.updatedAt,
        };
      }
    } catch {}
    return { liked: [], disliked: [], corrections: [] };
  });
  const [isStylistMemoryOpen, setIsStylistMemoryOpen] = useState(false);

  // Persist userStyleMemory to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('userStyleMemory', JSON.stringify(userStyleMemory));
    } catch (e) {
      console.error(e);
    }
  }, [userStyleMemory]);

  // Compute live agent learning profile based on stored user ratings
  const learningProfile = useMemo<UserLearningProfile>(() => {
    return calculateLearningProfile(ratings);
  }, [ratings]);

  // Modals state
  const [isLookbookOpen, setIsLookbookOpen] = useState(false);
  const [isWardrobeOpen, setIsWardrobeOpen] = useState(false);
  const [wardrobeItems, setWardrobeItems] = useState<WardrobeItem[]>(() => {
    try {
      const stored = localStorage.getItem('personagroom_digital_wardrobe');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });
  const [useWardrobeMode, setUseWardrobeMode] = useState<boolean>(true);
  const [isDarziOpen, setIsDarziOpen] = useState(false);
  const [activeDarziLook, setActiveDarziLook] = useState<
    { title: string; advice: StylingAdvice; gender?: string } | undefined
  >(undefined);
  const [isColorStudioOpen, setIsColorStudioOpen] = useState(false);
  const [isBudgetPlannerOpen, setIsBudgetPlannerOpen] = useState(false);

  // Studio Feature Modal States
  const [is3dRunwayOpen, setIs3dRunwayOpen] = useState(false);
  const [runwayLookContext, setRunwayLookContext] = useState<{
    colorHex?: string;
    title?: string;
    gender?: Gender;
    garmentHint?: string;
    fabricHint?: string;
  } | null>(null);
  const [isGeminiChatbotOpen, setIsGeminiChatbotOpen] = useState(false);
  const [isImageStudioOpen, setIsImageStudioOpen] = useState(false);
  const [isLiveVoiceOpen, setIsLiveVoiceOpen] = useState(false);
  const [isLiveCameraOpen, setIsLiveCameraOpen] = useState(false);
  const [isTryOnOpen, setIsTryOnOpen] = useState(false);
  const [tryOnInitialPhoto, setTryOnInitialPhoto] = useState<string | null>(null);
  const [tryOnInitialOutfitId, setTryOnInitialOutfitId] = useState<string | null>(null);
  const [tryOnAiAlternatives, setTryOnAiAlternatives] = useState<LiveCameraOutfitAnalysis['alternativeOutfitIdeas']>([]);
  const [savedTryOnLooks, setSavedTryOnLooks] = useState<SavedTryOnLook[]>([]);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<AuthIntentTab>('signin');
  const [authContextNotice, setAuthContextNotice] = useState<string | null>(null);
  const [pendingLandingPrompt, setPendingLandingPrompt] = useState<string | null>(null);
  const [savingLiveAnalysisId, setSavingLiveAnalysisId] = useState<string | null>(null);
  const [savedLiveAnalysisIds, setSavedLiveAnalysisIds] = useState<Record<string, boolean>>({});
  const [consultingStatusText, setConsultingStatusText] = useState<string>(
    'Crafting your look...'
  );
  const liveCaptureCacheRef = useRef<Map<string, string>>(new Map());

  const open3dRunway = (
    colorHex?: string,
    title?: string,
    lookGender?: Gender,
    garmentHint?: string,
    fabricHint?: string
  ) => {
    setRunwayLookContext(
      colorHex || title || lookGender || garmentHint || fabricHint
        ? { colorHex, title, gender: lookGender, garmentHint, fabricHint }
        : null
    );
    setIs3dRunwayOpen(true);
    triggerHaptic('light');
  };
  const {
    user,
    guestUser,
    currentUser,
    isAuthenticated,
    loading: authLoading,
    userProfile,
    signOut,
    syncProfilePreferences,
  } = useAuth();
  const activeUserId = user?.uid || guestUser?.uid || null;

  const openAuthFromLanding = (
    tab: AuthIntentTab = 'signin',
    contextNotice?: string,
    pendingPrompt?: string
  ) => {
    setAuthModalTab(tab);
    setAuthContextNotice(contextNotice || null);
    setPendingLandingPrompt(pendingPrompt || null);
    setIsAuthModalOpen(true);
    triggerHaptic('light');
  };

  const handleStudioSignOut = async () => {
    try {
      setIsMobileSidebarOpen(false);
      setIsAuthModalOpen(false);
      setPendingLandingPrompt(null);
      setAuthContextNotice(null);
      await signOut();
    } catch (err) {
      console.error('Sign out failed:', err);
    }
  };

  // Real-time restore of state when user logs in or page refreshes (F5)
  useEffect(() => {
    if (!activeUserId) return;

    // 1. Restore User Profile
    fetchUserProfileFromFirestore(activeUserId)
      .then((prof) => {
        if (prof) {
          if (prof.theme && prof.theme !== theme) setTheme(prof.theme);
          if (prof.preferredGender && prof.preferredGender !== gender) setGender(prof.preferredGender);
          if (prof.ageGroup && prof.ageGroup !== ageGroup) setAgeGroup(prof.ageGroup);
          if (prof.language && prof.language !== language) setLanguage(prof.language);
          if (prof.stylePreference && prof.stylePreference !== styleSelection)
            setStyleSelection(prof.stylePreference);
        }
      })
      .catch((e) => console.warn('Could not sync user profile:', e));

    // 2. Restore Saved Looks & Wardrobe
    fetchSavedLooksFromFirestore(activeUserId)
      .then((cloudLooks) => {
        if (cloudLooks && cloudLooks.length > 0) {
          setSavedLooks((prev) => {
            const map = new Map(prev.map((l) => [l.id, l]));
            cloudLooks.forEach((l) => map.set(l.id, l));
            return Array.from(map.values());
          });
        }
      })
      .catch((e) => console.warn('Could not sync looks from database:', e));

    // 3. Restore Ratings
    fetchRatingsFromFirestore(activeUserId)
      .then((cloudRatings) => {
        if (cloudRatings && cloudRatings.length > 0) {
          setRatings((prev) => {
            const map = new Map(prev.map((r) => [r.id, r]));
            cloudRatings.forEach((r) => map.set(r.id, r));
            return Array.from(map.values());
          });
        }
      })
      .catch((e) => console.warn('Could not sync ratings from database:', e));

    // 4. Restore Chat Messages Session on F5
    fetchChatSessionFromFirestore(activeUserId)
      .then((cloudMsgs) => {
        if (cloudMsgs && cloudMsgs.length > 1) {
          setMessages(cloudMsgs);
        }
      })
      .catch((e) => console.warn('Could not sync chat session:', e));

    // 5. Restore Digital Wardrobe Items
    fetchWardrobeItemsFromFirestore(activeUserId)
      .then((cloudWardrobe) => {
        if (cloudWardrobe && cloudWardrobe.length > 0) {
          setWardrobeItems((prev) => {
            const map = new Map(prev.map((w) => [w.id, w]));
            cloudWardrobe.forEach((w) => map.set(w.id, w));
            return Array.from(map.values()).sort(
              (a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime()
            );
          });
        }
      })
      .catch((e) => console.warn('Could not sync digital wardrobe:', e));

    // 6. Restore Virtual Try-On Saved Looks
    fetchTryOnLooksFromFirestore(activeUserId)
      .then((cloudTryOns) => {
        if (cloudTryOns && cloudTryOns.length > 0) {
          setSavedTryOnLooks((prev) => {
            const map = new Map(prev.map((t) => [t.id, t]));
            cloudTryOns.forEach((t) => map.set(t.id, t));
            return Array.from(map.values()).sort(
              (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
          });
        }
      })
      .catch((e) => console.warn('Could not sync try-on looks:', e));
  }, [activeUserId]);

  // Persist Digital Wardrobe locally
  useEffect(() => {
    try {
      localStorage.setItem('personagroom_digital_wardrobe', JSON.stringify(wardrobeItems));
    } catch (e) {
      console.warn('Wardrobe localStorage quota warning:', e);
    }
  }, [wardrobeItems]);

  // Real-time Auto-Sync chat session on every new message generated
  useEffect(() => {
    if (!activeUserId || messages.length <= 1) return;
    saveChatSessionToFirestore(activeUserId, messages);
  }, [messages, activeUserId]);

  // Lightbox Modal state
  const [activeLightboxImage, setActiveLightboxImage] = useState<{
    src: string;
    caption: string;
    advice?: StylingAdvice;
    gender?: Gender;
    msgId?: string | number;
  } | null>(null);

  // AI Image generation state
  const [generatingImageMsgId, setGeneratingImageMsgId] = useState<string | number | null>(null);
  const [loadedImages, setLoadedImages] = useState<Record<string, boolean>>({});

  // Natural Voice TTS state
  const [playingAudioMsgId, setPlayingAudioMsgId] = useState<string | number | null>(null);
  const [isGeneratingTts, setIsGeneratingTts] = useState<boolean>(false);
  const [ttsUnavailable, setTtsUnavailable] = useState<boolean>(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Mobile layout & interactive swipe-to-close drawer state (rAF + EMA velocity physics)
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);
  const [isSwipingSidebar, setIsSwipingSidebar] = useState<boolean>(false);
  const sidebarRef = useRef<HTMLElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const sidebarRafRef = useRef<number | null>(null);
  const sidebarTouchRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    prevX: number;
    prevTime: number;
    lastMoveTime: number;
    emaVelocityX: number;
    lockAxis: 'horizontal' | 'vertical' | null;
    drawerWidth: number;
    lastDeltaX: number;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    prevX: 0,
    prevTime: 0,
    lastMoveTime: 0,
    emaVelocityX: 0,
    lockAxis: null,
    drawerWidth: 320,
    lastDeltaX: 0,
  });

  const resetSidebarDragStyles = () => {
    if (sidebarRafRef.current !== null) {
      cancelAnimationFrame(sidebarRafRef.current);
      sidebarRafRef.current = null;
    }
    if (sidebarRef.current) {
      sidebarRef.current.style.transform = '';
      sidebarRef.current.style.willChange = '';
      sidebarRef.current.style.touchAction = '';
    }
    if (backdropRef.current) {
      backdropRef.current.style.opacity = '';
    }
  };

  useEffect(() => {
    if (!isMobileSidebarOpen) {
      resetSidebarDragStyles();
      setIsSwipingSidebar(false);
      sidebarTouchRef.current.active = false;
      sidebarTouchRef.current.lockAxis = null;
      sidebarTouchRef.current.emaVelocityX = 0;
      sidebarTouchRef.current.lastDeltaX = 0;
    }
  }, [isMobileSidebarOpen]);

  useEffect(() => {
    return () => {
      if (sidebarRafRef.current !== null) {
        cancelAnimationFrame(sidebarRafRef.current);
      }
    };
  }, []);

  const handleSidebarTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (!isMobileSidebarOpen || typeof window === 'undefined' || window.innerWidth >= 768) return;
    if (e.touches.length !== 1) return;
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('input[type="range"]')) return;

    const touch = e.touches[0];
    const now = performance.now();
    const width = sidebarRef.current?.getBoundingClientRect().width || 320;

    if (sidebarRafRef.current !== null) {
      cancelAnimationFrame(sidebarRafRef.current);
      sidebarRafRef.current = null;
    }

    sidebarTouchRef.current = {
      active: true,
      startX: touch.clientX,
      startY: touch.clientY,
      prevX: touch.clientX,
      prevTime: now,
      lastMoveTime: now,
      emaVelocityX: 0,
      lockAxis: null,
      drawerWidth: width,
      lastDeltaX: 0,
    };
  };

  const handleSidebarTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    const state = sidebarTouchRef.current;
    if (!state.active || e.touches.length !== 1) return;

    const touch = e.touches[0];
    const now = performance.now();
    const deltaX = touch.clientX - state.startX;
    const deltaY = touch.clientY - state.startY;

    const dt = now - state.prevTime;
    if (dt >= 4) {
      const instVx = (touch.clientX - state.prevX) / dt;
      state.emaVelocityX =
        state.prevX === state.startX ? instVx : 0.65 * instVx + 0.35 * state.emaVelocityX;
      state.prevX = touch.clientX;
      state.prevTime = now;
      state.lastMoveTime = now;
    }

    if (!state.lockAxis) {
      // 10px radial deadzone + strict horizontal ratio so vertical sidebar scrolling stays untouched
      if (Math.hypot(deltaX, deltaY) < 10) return;
      if (deltaX < 0 && Math.abs(deltaX) > Math.abs(deltaY) * 1.35) {
        state.lockAxis = 'horizontal';
        if (sidebarRef.current) {
          sidebarRef.current.style.willChange = 'transform';
          sidebarRef.current.style.touchAction = 'none';
        }
        setIsSwipingSidebar(true);
      } else {
        state.lockAxis = 'vertical';
        state.active = false;
        return;
      }
    }

    if (state.lockAxis === 'horizontal') {
      const clampedOffset = Math.max(-state.drawerWidth, Math.min(0, deltaX));
      state.lastDeltaX = clampedOffset;

      if (sidebarRafRef.current === null) {
        sidebarRafRef.current = requestAnimationFrame(() => {
          sidebarRafRef.current = null;
          const offset = sidebarTouchRef.current.lastDeltaX;
          const width = Math.max(sidebarTouchRef.current.drawerWidth || 320, 220);
          if (sidebarRef.current) {
            sidebarRef.current.style.transform = `translate3d(${offset}px, 0, 0)`;
          }
          if (backdropRef.current) {
            backdropRef.current.style.opacity = String(
              Math.max(0.08, 1 - Math.abs(offset) / width)
            );
          }
        });
      }
    }
  };

  const handleSidebarTouchEnd = () => {
    const state = sidebarTouchRef.current;
    if (!state.active && state.lockAxis !== 'horizontal') return;

    const wasHorizontal = state.lockAxis === 'horizontal';
    state.active = false;
    state.lockAxis = null;

    if (!wasHorizontal) return;

    const idleMs = performance.now() - state.lastMoveTime;
    // Decay instantaneous release velocity to 0 if finger paused before lifting
    const releaseVx = idleMs > 90 ? 0 : state.emaVelocityX;
    const distanceThreshold = Math.min(state.drawerWidth * 0.35, 110);
    const projectedOffset = state.lastDeltaX + releaseVx * 135;

    const activelyReversingRight = releaseVx >= 0.25;
    const shouldClose =
      !activelyReversingRight &&
      (Math.abs(state.lastDeltaX) >= distanceThreshold ||
        (state.lastDeltaX <= -28 && releaseVx <= -0.45) ||
        projectedOffset <= -state.drawerWidth * 0.48);

    resetSidebarDragStyles();
    setIsSwipingSidebar(false);

    if (shouldClose) {
      triggerHaptic('light');
      setIsMobileSidebarOpen(false);
    }
  };

  const [copiedId, setCopiedId] = useState<string | number | null>(null);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceFileInputRef = useRef<HTMLInputElement | null>(null);
  const speechRecognitionRef = useRef<any>(null);

  const isUrdu = language === 'ur';
  const t = UI_TRANSLATIONS[language];

  // Save looks to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('personagroom_saved_looks', JSON.stringify(savedLooks));
    } catch (e) {
      console.error(e);
    }
  }, [savedLooks]);

  // Save ratings to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('personagroom_ratings', JSON.stringify(ratings));
    } catch (e) {
      console.error(e);
    }
  }, [ratings]);

  // Handle saving rating from advice card
  const handleSaveRating = async (rating: AdviceRating) => {
    setRatings((prev) => {
      const idx = prev.findIndex((r) => String(r.messageId) === String(rating.messageId));
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = rating;
        return next;
      }
      return [...prev, rating];
    });

    // Confetti celebration if 5-star rating!
    if (rating.score === 5) {
      try {
        confetti({ particleCount: 35, spread: 60, origin: { y: 0.8 } });
      } catch {}
    }

    // Sync with backend feedback endpoint for agent learning
    try {
      await fetch('/api/agent/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating }),
      });
    } catch (err) {
      console.warn('Could not sync feedback to server:', err);
    }

    // Sync rating insights into persistent userStyleMemory
    setUserStyleMemory((prev) => {
      const summary = [rating.adviceHighlights?.top, rating.adviceHighlights?.color, rating.adviceHighlights?.fabric]
        .filter(Boolean)
        .join(' · ')
        .slice(0, 120);
      const nextLiked =
        rating.score >= 4 && summary
          ? Array.from(new Set([...prev.liked, summary])).slice(-12)
          : prev.liked;
      const nextDisliked =
        rating.score <= 2 && summary
          ? Array.from(new Set([...prev.disliked, summary])).slice(-12)
          : prev.disliked;
      const nextCorrections = rating.comment?.trim()
        ? Array.from(new Set([...prev.corrections, rating.comment.trim()])).slice(-15)
        : prev.corrections;
      return {
        liked: nextLiked,
        disliked: nextDisliked,
        corrections: nextCorrections,
        updatedAt: new Date().toISOString(),
      };
    });

    // Persist to Firestore cloud database or LocalStorage vault
    if (activeUserId) {
      saveRatingToFirestore(activeUserId, rating);
    }
  };

  const handleQuickFeedback = ({
    messageId,
    sentiment,
    correction,
    advice,
  }: {
    messageId: string | number;
    sentiment: 'up' | 'down' | null;
    correction: string;
    advice: StylingAdvice;
  }) => {
    const snippet = (
      advice.top ||
      advice.specificTopic ||
      advice.intro ||
      'Styling recommendation'
    )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 110);

    setUserStyleMemory((prev) => {
      const nextLiked =
        sentiment === 'up' && snippet
          ? Array.from(new Set([...prev.liked, snippet])).slice(-12)
          : prev.liked;
      const nextDisliked =
        sentiment === 'down' && snippet
          ? Array.from(new Set([...prev.disliked, snippet])).slice(-12)
          : prev.disliked;
      const nextCorrections = correction
        ? Array.from(new Set([...prev.corrections, correction])).slice(-15)
        : prev.corrections;
      return {
        liked: nextLiked,
        disliked: nextDisliked,
        corrections: nextCorrections,
        updatedAt: new Date().toISOString(),
      };
    });

    if (sentiment || correction) {
      const score = sentiment === 'up' ? 5 : sentiment === 'down' ? 1 : 3;
      handleSaveRating({
        id: `quick_${messageId}`,
        messageId,
        score,
        sentiment: sentiment === 'up' ? 'positive' : sentiment === 'down' ? 'negative' : 'neutral',
        tags: [],
        comment: correction || undefined,
        category: advice.category || 'casual',
        stylePreference,
        adviceHighlights: {
          top: advice.top || advice.specificTopic || undefined,
          bottom: advice.bottom || undefined,
          color: advice.color || undefined,
          fabric: advice.fabricRecommendation || undefined,
        },
        createdAt: new Date().toISOString(),
      });
    }
  };

  const handleResetStylistMemory = async () => {
    setRatings([]);
    setUserStyleMemory({ liked: [], disliked: [], corrections: [] });
    localStorage.removeItem('personagroom_ratings');
    localStorage.removeItem('userStyleMemory');
    try {
      await fetch('/api/agent/feedback', { method: 'DELETE' });
    } catch {}
  };

  // Save styleSelection, skinTone & budgetTier to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('personagroom_style_selection_v2', styleSelection);
      localStorage.setItem('personagroom_style_preference', stylePreference);
    } catch (e) {
      console.error(e);
    }
  }, [styleSelection, stylePreference]);

  useEffect(() => {
    try {
      localStorage.setItem('personagroom_skin_tone_v2', skinTone);
    } catch (e) {
      console.error(e);
    }
  }, [skinTone]);

  useEffect(() => {
    try {
      localStorage.setItem('personagroom_budget_tier_v2', budgetTier);
    } catch (e) {
      console.error(e);
    }
  }, [budgetTier]);

  // Scroll to bottom on new message
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isConsulting]);

  const [findingPlacesMsgId, setFindingPlacesMsgId] = useState<string | number | null>(null);

  const handleFindPlacesForAdvice = async (advice: StylingAdvice, msgId: string | number) => {
    if (findingPlacesMsgId === msgId) return;
    setFindingPlacesMsgId(msgId);
    try {
      let userLocation: { latitude: number; longitude: number } | undefined;
      if (typeof navigator !== 'undefined' && navigator.geolocation) {
        try {
          const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
            navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 2500 })
          );
          userLocation = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
        } catch {
          // Optional geolocation
        }
      }
      const query = advice.marketLocations || advice.englishOutfitQuery || advice.top || 'Pakistani clothing boutique tailor';
      const resp = await fetch('/api/agent/places', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, gender, userLocation }),
      });
      const data = await resp.json();
      if (Array.isArray(data.places) && data.places.length > 0) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId && m.advice
              ? { ...m, advice: { ...m.advice, mapsSources: data.places } }
              : m
          )
        );
        hapticsService.trigger('light');
      } else {
        const directUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId && m.advice
              ? {
                  ...m,
                  advice: {
                    ...m.advice,
                    mapsSources: [{ title: `Search Google Maps: ${query.slice(0, 55)}`, url: directUrl }],
                  },
                }
              : m
          )
        );
      }
    } catch {
      setToastMessage('Unable to fetch verified Google Maps places right now.');
      setTimeout(() => setToastMessage(null), 3500);
    } finally {
      setFindingPlacesMsgId(null);
    }
  };

  const handleSaveWardrobeItem = async (item: WardrobeItem) => {
    const cleanItem = normalizeWardrobeItemForStorage(activeUserId || 'local', item);
    setWardrobeItems((prev) => {
      const filtered = prev.filter((w) => w.id !== cleanItem.id);
      return [cleanItem, ...filtered];
    });
    if (activeUserId) {
      await saveWardrobeItemToFirestore(activeUserId, cleanItem);
    }
    triggerHaptic('light');
    setToastMessage(`Saved "${cleanItem.title}" to Digital Wardrobe`);
    setTimeout(() => setToastMessage(null), 2600);
  };

  const handleDeleteWardrobeItem = async (itemId: string) => {
    setWardrobeItems((prev) => prev.filter((w) => w.id !== itemId));
    if (activeUserId) {
      await deleteWardrobeItemFromFirestore(activeUserId, itemId);
    }
    triggerHaptic('light');
  };

  const handleStyleWardrobeItem = (item: WardrobeItem) => {
    setIsWardrobeOpen(false);
    setUseWardrobeMode(true);
    const promptText =
      language === 'ur'
        ? `میری ڈیجیٹل الماری میں موجود "${item.title}" (${item.colorName}, ${item.fabric}) کو بنیاد بنا کر ایک مکمل اور شاندار لباس تیار کریں اور بتائیں کہ میری الماری کی کن چیزوں یا کن نئی چیزوں کے ساتھ یہ بہترین لگے گا۔`
        : language === 'hi'
        ? `मेरी डिजिटल अलमारी में मौजूद "${item.title}" (${item.colorName}, ${item.fabric}) को ध्यान में रखकर पूरा आउटफिट स्टाइल करें और बताएं कि यह मेरी अलमारी के किन कपड़ों के साथ सबसे अच्छा लगेगा।`
        : language === 'roman'
        ? `Meri Digital Wardrobe mein maujood "${item.title}" (${item.colorName}, ${item.fabric}) ko base bana kar ek complete outfit style karein. Meri wardrobe ki doosri cheezon aur complimentary footwear/accessories ke sath exact pairing detail mein batayein.`
        : `Style a complete outfit around "${item.title}" (${item.colorName}, ${item.fabric}) from my Digital Wardrobe. Prioritize pairing it with other pieces I already own in my closet and recommend complementary footwear and grooming details.`;

    handleSend(promptText, undefined, {
      inlineImages: item.imageDataUrl ? [item.imageDataUrl] : undefined,
      forceWardrobePriority: true,
      skipClarification: true,
    });
  };

  const handleStyleFromWardrobe = () => {
    setIsWardrobeOpen(false);
    setUseWardrobeMode(true);
    const promptText =
      language === 'ur'
        ? `میری ڈیجیٹل الماری میں موجود کپڑوں کو ملا کر آج کے موسم اور میرے انداز کے مطابق ایک بہترین مکمل لباس تجویز کریں۔`
        : language === 'hi'
        ? `मेरी डिजिटल अलमारी के कपड़ों को मिक्स एंड मैच करके मौसम और मेरे स्टाइल के हिसाब से एक शानदार पूरा आउटफिट सुझाएं।`
        : language === 'roman'
        ? `Meri Digital Wardrobe mein jo kapray aur footwear maujood hain, unko mix & match kar ke mere style mood aur ${season} season ke mutabiq ek behtareen complete outfit suggest karein.`
        : `Mix and match items already in my Digital Wardrobe to curate a complete outfit tailored to ${season} weather and my ${stylePreference} style preference.`;

    handleSend(promptText, undefined, { forceWardrobePriority: true, skipClarification: true });
  };

  const handleSend = async (
    userPromptText?: string,
    forcedCategory?: CategoryId,
    extraOptions?: {
      inlineImages?: string[];
      forceWardrobePriority?: boolean;
      skipClarification?: boolean;
      hideUserMessage?: boolean;
      overrideProfile?: {
        gender?: Gender;
        skinTone?: SkinToneId;
        budgetTier?: BudgetTierId;
        styleSelection?: StyleSelection;
        language?: Language;
        season?: Season;
      };
    }
  ) => {
    const rawPrompt = sanitizeInput((userPromptText ?? inputPrompt).trim());
    const extraImages = extraOptions?.inlineImages || [];
    if (!rawPrompt && attachedImages.length === 0 && extraImages.length === 0) return;
    if (isConsulting) return;

    const imageUrls = [...extraImages, ...attachedImages.map((item) => item.dataUrl)].slice(0, MAX_CHAT_IMAGES);
    const effectivePrompt =
      rawPrompt ||
      (imageUrls.length > 1
        ? `Please inspect and compare my ${imageUrls.length} attached photos carefully (outfits, colors, fit, hairstyle/grooming) and give tailored recommendations.`
        : 'Please inspect my attached photo carefully (my outfit fit, collar, hairstyle, beard, and colors) and give me tailored styling & grooming feedback.');

    // 1. Auto-detect user message language & sync sidebar language
    const langCheck = detectPromptLanguage(effectivePrompt, language);
    const effectiveLanguage: Language =
      extraOptions?.overrideProfile?.language ||
      (langCheck.confident ? langCheck.language : language);
    if (langCheck.confident && effectiveLanguage !== language && !extraOptions?.overrideProfile?.language) {
      setLanguage(effectiveLanguage);
    }

    // 2. Auto-extract explicit profile details & sync sidebar selectors in real time
    const extracted = extractProfileUpdatesFromPrompt(effectivePrompt);
    if (extracted.gender) setGender(extracted.gender);
    if (extracted.skinTone) setSkinTone(extracted.skinTone);
    if (extracted.budgetTier) setBudgetTier(extracted.budgetTier);
    if (extracted.styleSelection) setStyleSelection(extracted.styleSelection);
    if (extracted.season) setSeason(extracted.season);

    const resolvedGender: Gender = extraOptions?.overrideProfile?.gender || extracted.gender || gender;
    const resolvedSkinTone: SkinToneId = extraOptions?.overrideProfile?.skinTone || extracted.skinTone || skinTone;
    const resolvedBudgetTier: BudgetTierId = extraOptions?.overrideProfile?.budgetTier || extracted.budgetTier || budgetTier;
    const resolvedStyleSelection: StyleSelection =
      extraOptions?.overrideProfile?.styleSelection || extracted.styleSelection || styleSelection;
    const resolvedStylePreference: StylePreference =
      resolvedStyleSelection === 'auto' ? 'traditional' : resolvedStyleSelection;
    const resolvedSeason: Season = extraOptions?.overrideProfile?.season || extracted.season || season;

    // 3. Check if replying to an active incomplete intake card
    const activePendingIntakeMsg = [...messages]
      .reverse()
      .find((m) => m.role === 'bot' && m.advice?.adaptiveIntake && !m.advice.adaptiveIntake.completed);

    let finalConsultPrompt = effectivePrompt;
    let effectiveCategory = forcedCategory || detectCategory(effectivePrompt);

    if (activePendingIntakeMsg?.advice?.adaptiveIntake && !extraOptions?.skipClarification && imageUrls.length === 0) {
      const intake = activePendingIntakeMsg.advice.adaptiveIntake;
      const mergedGender = (extracted.gender || intake.selectedGender || resolvedGender) as Gender;
      const mergedSkinTone = (extracted.skinTone || intake.selectedSkinTone || resolvedSkinTone) as SkinToneId;
      const mergedBudget = (extracted.budgetTier || intake.selectedBudgetTier || resolvedBudgetTier) as BudgetTierId;
      const mergedStyleSel = (extracted.styleSelection || intake.selectedStyleSelection || resolvedStyleSelection) as StyleSelection;

      if (mergedGender !== 'auto') setGender(mergedGender);
      if (mergedSkinTone !== 'auto') setSkinTone(mergedSkinTone);
      if (mergedBudget !== 'auto') setBudgetTier(mergedBudget);
      if (mergedStyleSel !== 'auto') setStyleSelection(mergedStyleSel);

      finalConsultPrompt = `${intake.originalPrompt} (${effectivePrompt})`;
      effectiveCategory = forcedCategory || detectCategory(finalConsultPrompt);

      setMessages((prev) =>
        prev.map((m) =>
          m.id === activePendingIntakeMsg.id && m.advice?.adaptiveIntake
            ? {
                ...m,
                advice: {
                  ...m.advice,
                  adaptiveIntake: {
                    ...m.advice.adaptiveIntake,
                    selectedGender:
                      mergedGender === 'men' || mergedGender === 'women'
                        ? mergedGender
                        : m.advice.adaptiveIntake.selectedGender,
                    selectedSkinTone:
                      mergedSkinTone !== 'auto' ? mergedSkinTone : m.advice.adaptiveIntake.selectedSkinTone,
                    selectedBudgetTier:
                      mergedBudget !== 'auto' ? mergedBudget : m.advice.adaptiveIntake.selectedBudgetTier,
                    selectedStyleSelection:
                      mergedStyleSel !== 'auto' ? mergedStyleSel : m.advice.adaptiveIntake.selectedStyleSelection,
                    completed: true,
                  },
                },
              }
            : m
        )
      );
    } else if (!extraOptions?.skipClarification) {
      const hasExistingOutfitContext = messages.some(
        (m) =>
          m.role === 'bot' &&
          (m.advice?.responseType === 'outfit_recommendation' ||
            (m.advice?.curatedOptions && m.advice.curatedOptions.length > 0))
      );

      const missingFields = shouldRequestProfileClarification({
        prompt: effectivePrompt,
        imageCount: imageUrls.length,
        gender: resolvedGender,
        skinTone: resolvedSkinTone,
        budgetTier: resolvedBudgetTier,
        styleSelection: resolvedStyleSelection,
        hasExistingOutfitContext,
      });

      if (missingFields && missingFields.length > 0) {
        const intakeUserMsg: ChatMessage = {
          id: Date.now(),
          role: 'user',
          text: rawPrompt,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        const intakeBotMsg: ChatMessage = {
          id: Date.now() + 1,
          role: 'bot',
          advice: buildAdaptiveIntakeAdvice({
            language: effectiveLanguage,
            originalPrompt: effectivePrompt,
            missingFields,
            detectedCategory: effectiveCategory,
            selectedGender:
              resolvedGender === 'men' || resolvedGender === 'women' ? resolvedGender : undefined,
            selectedSkinTone: resolvedSkinTone !== 'auto' ? resolvedSkinTone : undefined,
            selectedBudgetTier: resolvedBudgetTier !== 'auto' ? resolvedBudgetTier : undefined,
            selectedStyleSelection: resolvedStyleSelection !== 'auto' ? resolvedStyleSelection : undefined,
          }),
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };

        setMessages((prev) => [...prev, intakeUserMsg, intakeBotMsg]);
        setInputPrompt('');
        setAttachedImages([]);
        triggerHaptic('light');
        return;
      }
    }

    if (!extraOptions?.hideUserMessage) {
      const newUserMsg: ChatMessage = {
        id: Date.now(),
        role: 'user',
        text:
          rawPrompt ||
          (imageUrls.length > 1
            ? `Uploaded ${imageUrls.length} photos for fashion & grooming feedback`
            : 'Uploaded photo for fashion & grooming feedback'),
        image: imageUrls[0] || undefined,
        images: imageUrls.length > 0 ? imageUrls : undefined,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, newUserMsg]);
    }

    setInputPrompt('');
    setAttachedImages([]);
    setIsConsulting(true);

    try {
      // Build conversation history for multi-turn context
      const conversationHistory = messages.slice(-8).map((m) => ({
        role: m.role,
        text:
          m.text ||
          (m.advice
            ? [
                m.advice.intro,
                m.advice.photoObservations?.length ? `Observations: ${m.advice.photoObservations.join('; ')}` : '',
                m.advice.groomingTips?.length ? `Tips: ${m.advice.groomingTips.join('; ')}` : '',
                m.advice.top ? `Top: ${m.advice.top}` : '',
                m.advice.bottom ? `Bottom: ${m.advice.bottom}` : '',
                m.advice.footwear ? `Footwear: ${m.advice.footwear}` : '',
                m.advice.fabricRecommendation ? `Fabric: ${m.advice.fabricRecommendation}` : '',
                m.advice.darziTip ? `Darzi Cut: ${m.advice.darziTip}` : '',
                m.advice.color ? `Color Logic: ${m.advice.color}` : '',
                m.advice.followUpQuestion || '',
              ]
                .filter(Boolean)
                .join(' ')
            : ''),
      }));

      const activeWardrobePriority = extraOptions?.forceWardrobePriority ?? useWardrobeMode;
      const compactWardrobePayload =
        activeWardrobePriority && wardrobeItems.length > 0
          ? wardrobeItems.slice(0, 40).map((w) => ({
              id: w.id,
              title: w.title,
              category: w.category,
              colorName: w.colorName,
              colorHex: w.colorHex,
              fabric: w.fabric,
              seasons: w.seasons,
              occasions: w.occasions,
              notes: w.notes,
            }))
          : [];

      const activeConsultGender =
        activePendingIntakeMsg?.advice?.adaptiveIntake?.selectedGender ||
        extracted.gender ||
        resolvedGender;
      const activeConsultSkinTone =
        activePendingIntakeMsg?.advice?.adaptiveIntake?.selectedSkinTone ||
        extracted.skinTone ||
        resolvedSkinTone;
      const activeConsultBudgetTier =
        activePendingIntakeMsg?.advice?.adaptiveIntake?.selectedBudgetTier ||
        extracted.budgetTier ||
        resolvedBudgetTier;
      const activeConsultStylePref =
        activePendingIntakeMsg?.advice?.adaptiveIntake?.selectedStyleSelection ||
        extracted.styleSelection ||
        resolvedStylePreference;

      // Execute silent 3-step failover chain without exposing model names or fallback states
      const adviceData = await executeConsultWithFailover({
        prompt: finalConsultPrompt,
        gender: activeConsultGender,
        ageGroup,
        language: effectiveLanguage,
        category: effectiveCategory,
        stylePreference: activeConsultStylePref,
        season: resolvedSeason,
        skinTone: activeConsultSkinTone,
        budgetTier: activeConsultBudgetTier,
        image: imageUrls[0] || undefined,
        images: imageUrls.length > 0 ? imageUrls : undefined,
        history: conversationHistory,
        learningProfile,
        userStyleMemory,
        wardrobeItems: compactWardrobePayload,
        wardrobePriority: activeWardrobePriority,
      });

      adviceData.category = adviceData.category || effectiveCategory;

      const botMsgId = Date.now() + 1;
      setMessages((prev) => [
        ...prev,
        {
          id: botMsgId,
          role: 'bot',
          advice: adviceData,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      hapticsService.onAiResponse(adviceData.responseType);
    } catch (err: any) {
      if (err?.status === 400 && err?.message) {
        setToastMessage(err.message);
        setTimeout(() => setToastMessage(null), 4000);
        return;
      }

      // Silently provide offline cultural guidance without exposing fallback/error notices
      await new Promise((resolve) => setTimeout(resolve, 350));
      const fallbackAdvice = getFallbackAdvice(
        finalConsultPrompt,
        resolvedGender,
        ageGroup,
        effectiveLanguage,
        effectiveCategory,
        resolvedStylePreference,
        learningProfile
      );
      const fallbackMsgId = Date.now() + 1;
      setMessages((prev) => [
        ...prev,
        {
          id: fallbackMsgId,
          role: 'bot',
          advice: fallbackAdvice,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      triggerHaptic('light');
    } finally {
      setIsConsulting(false);
    }
  };

  const handleSelectAdaptiveChip = (
    msgId: string | number,
    field: AdaptiveProfileField,
    value: string
  ) => {
    if (isConsulting) return;
    const targetMsg = messages.find((m) => String(m.id) === String(msgId));
    const currentIntake = targetMsg?.advice?.adaptiveIntake;
    if (!currentIntake || currentIntake.completed) return;

    const nextGender =
      field === 'gender'
        ? (value as 'men' | 'women')
        : currentIntake.selectedGender ?? (gender === 'men' || gender === 'women' ? gender : undefined);
    const nextSkinTone =
      field === 'skinTone'
        ? (value as Exclude<SkinToneId, 'auto'>)
        : currentIntake.selectedSkinTone ?? (skinTone !== 'auto' ? skinTone : undefined);
    const nextBudgetTier =
      field === 'budgetTier'
        ? (value as Exclude<BudgetTierId, 'auto'>)
        : currentIntake.selectedBudgetTier ?? (budgetTier !== 'auto' ? budgetTier : undefined);
    const nextStyleSelection =
      field === 'styleSelection'
        ? (value as StylePreference)
        : currentIntake.selectedStyleSelection ?? (styleSelection !== 'auto' ? styleSelection : undefined);

    if (field === 'gender') setGender(value as Gender);
    if (field === 'skinTone') setSkinTone(value as SkinToneId);
    if (field === 'budgetTier') setBudgetTier(value as BudgetTierId);
    if (field === 'styleSelection') setStyleSelection(value as StyleSelection);
    triggerHaptic('light');

    const allMissingFilled = currentIntake.missingFields.every((f) => {
      if (f === 'gender') return Boolean(nextGender);
      if (f === 'skinTone') return Boolean(nextSkinTone);
      if (f === 'budgetTier') return Boolean(nextBudgetTier);
      if (f === 'styleSelection') return Boolean(nextStyleSelection);
      return true;
    });

    setMessages((prev) =>
      prev.map((m) =>
        String(m.id) === String(msgId) && m.advice?.adaptiveIntake
          ? {
              ...m,
              advice: {
                ...m.advice,
                adaptiveIntake: {
                  ...m.advice.adaptiveIntake,
                  selectedGender: nextGender,
                  selectedSkinTone: nextSkinTone,
                  selectedBudgetTier: nextBudgetTier,
                  selectedStyleSelection: nextStyleSelection,
                  completed: allMissingFilled ? true : m.advice.adaptiveIntake.completed,
                },
              },
            }
          : m
      )
    );

    if (allMissingFilled) {
      const summaryTags = [
        nextGender ? `Gender: ${nextGender}` : '',
        nextSkinTone ? `Skin Tone: ${getSkinToneLabel(nextSkinTone)}` : '',
        nextBudgetTier ? `Budget: ${getBudgetTierLabel(nextBudgetTier)}` : '',
        nextStyleSelection ? `Style: ${getStyleSelectionLabel(nextStyleSelection)}` : '',
      ].filter(Boolean);
      const combinedPrompt = `${currentIntake.originalPrompt} (${summaryTags.join(', ')})`;

      handleSend(combinedPrompt, targetMsg?.advice?.category, {
        skipClarification: true,
        hideUserMessage: true,
        overrideProfile: {
          gender: (nextGender || gender) as Gender,
          skinTone: (nextSkinTone || skinTone) as SkinToneId,
          budgetTier: (nextBudgetTier || budgetTier) as BudgetTierId,
          styleSelection: (nextStyleSelection || styleSelection) as StyleSelection,
          language,
          season,
        },
      });
    }
  };

  const handleSubmitAdaptiveIntake = (msgId: string | number) => {
    if (isConsulting) return;
    const targetMsg = messages.find((m) => String(m.id) === String(msgId));
    const currentIntake = targetMsg?.advice?.adaptiveIntake;
    if (!currentIntake || currentIntake.completed) return;

    const finalGender = (currentIntake.selectedGender || gender) as Gender;
    const finalSkin = (currentIntake.selectedSkinTone || skinTone) as SkinToneId;
    const finalBudget = (currentIntake.selectedBudgetTier || budgetTier) as BudgetTierId;
    const finalStyleSel = (currentIntake.selectedStyleSelection || styleSelection) as StyleSelection;

    setMessages((prev) =>
      prev.map((m) =>
        String(m.id) === String(msgId) && m.advice?.adaptiveIntake
          ? {
              ...m,
              advice: {
                ...m.advice,
                adaptiveIntake: {
                  ...m.advice.adaptiveIntake,
                  completed: true,
                },
              },
            }
          : m
      )
    );

    const summaryTags = [
      finalGender !== 'auto' ? `Gender: ${finalGender}` : '',
      finalSkin !== 'auto' ? `Skin Tone: ${getSkinToneLabel(finalSkin)}` : '',
      finalBudget !== 'auto' ? `Budget: ${getBudgetTierLabel(finalBudget)}` : '',
      finalStyleSel !== 'auto' ? `Style: ${getStyleSelectionLabel(finalStyleSel)}` : '',
    ].filter(Boolean);

    const combinedPrompt =
      summaryTags.length > 0
        ? `${currentIntake.originalPrompt} (${summaryTags.join(', ')})`
        : currentIntake.originalPrompt;

    handleSend(combinedPrompt, targetMsg?.advice?.category, {
      skipClarification: true,
      hideUserMessage: true,
      overrideProfile: {
        gender: finalGender,
        skinTone: finalSkin,
        budgetTier: finalBudget,
        styleSelection: finalStyleSel,
        language,
        season,
      },
    });
  };

  const handleRunLiveCameraAnalysis = async (
    capturedDataUrl: string,
    options?: { skipUserEcho?: boolean; failedErrorMsgId?: string | number }
  ) => {
    if (!capturedDataUrl || isConsulting) return;

    const captureLabel =
      language === 'ur'
        ? 'لائیو کیمرہ اسٹائلسٹ کے لیے تصویر کیپچر کی گئی'
        : language === 'hi'
        ? 'लाइव कैमरा स्टाइलिस्ट के लिए आउटफिट फोटो कैप्चर की गई'
        : language === 'roman'
        ? 'Live Camera Stylist ke liye full outfit photo capture ki gayi'
        : 'Live Camera Stylist — Full Outfit Capture for AI Analysis';

    if (!options?.skipUserEcho) {
      const userMsg: ChatMessage = {
        id: Date.now(),
        role: 'user',
        text: captureLabel,
        image: capturedDataUrl,
        images: [capturedDataUrl],
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, userMsg]);
    } else if (options.failedErrorMsgId !== undefined) {
      setMessages((prev) => prev.filter((m) => m.id !== options.failedErrorMsgId));
    }

    setConsultingStatusText(
      language === 'ur'
        ? 'آپ کا اسٹائل تجزیہ تیار کیا جا رہا ہے...'
        : 'Crafting your look...'
    );
    setIsConsulting(true);

    try {
      const compactWardrobePayload =
        useWardrobeMode && wardrobeItems.length > 0
          ? wardrobeItems.slice(0, 30).map((w) => ({
              id: w.id,
              title: w.title,
              category: w.category,
              colorName: w.colorName,
              colorHex: w.colorHex,
              fabric: w.fabric,
            }))
          : [];

      const analysis = await executeLiveCameraAnalysisWithFailover({
        base64Image: capturedDataUrl,
        gender,
        ageGroup,
        language,
        season,
        stylePreference,
        wardrobeItems: compactWardrobePayload,
      });

      const analysisId = analysis.id || `live_${Date.now()}`;
      analysis.id = analysisId;
      liveCaptureCacheRef.current.set(analysisId, capturedDataUrl);

      const detectedCat = detectCategory(
        `${analysis.summary} ${analysis.visibleClothingItems?.map((v) => v.item).join(' ') || ''}`
      );

      const topAlt = analysis.alternativeOutfitIdeas?.[0];
      const adviceData: StylingAdvice = {
        responseType: 'grooming_audit',
        intro: analysis.summary,
        top: topAlt?.top || analysis.visibleClothingItems?.[0]?.item || '',
        bottom: topAlt?.bottom || analysis.visibleClothingItems?.[1]?.item || '',
        footwear: topAlt?.footwear || '',
        accessories:
          analysis.matchingAccessories
            ?.slice(0, 3)
            .map((a) => `${a.category}: ${a.item}`)
            .join(' · ') || '',
        color: analysis.colorAnalysis?.paletteAssessment || '',
        colorHexes:
          analysis.colorAnalysis?.dominantColors?.map((c) => c.hex).filter(Boolean) || ['#0f766e'],
        estimatedBudgetPkr: topAlt?.estimatedBudgetPkr || '',
        category: detectedCat,
        topicLabel: 'Live Camera Stylist Report',
        liveCameraAnalysis: analysis,
        followUpSuggestions: [
          'Compare my alternative outfit ideas side by side',
          topAlt ? `Build a Darzi slip for "${topAlt.title}"` : 'Create a Darzi slip for my best alternative look',
          'Suggest matching accessories & watches under PKR 10,000',
        ],
      };

      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'bot',
          advice: adviceData,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      hapticsService.onAiResponse('outfit_recommendation');
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'bot',
          isError: true,
          failedPrompt: '__LIVE_CAMERA_ANALYZE__',
          image: capturedDataUrl,
          error:
            err?.message ||
            'Unable to complete your outfit analysis right now. Please tap Retry.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      triggerHaptic('error');
    } finally {
      setIsConsulting(false);
      setConsultingStatusText('Crafting your look...');
    }
  };

  const handleSaveLiveAnalysisToCloud = async (analysis: LiveCameraOutfitAnalysis) => {
    const analysisId = analysis.id || `live_${Date.now()}`;
    if (savingLiveAnalysisId === analysisId) return;
    setSavingLiveAnalysisId(analysisId);
    try {
      const rawCapture = liveCaptureCacheRef.current.get(analysisId);
      let compressedThumb: string | undefined;
      if (rawCapture) {
        compressedThumb = await compressDataUrlForFirestore(rawCapture);
      }
      await saveLiveStylistAnalysisToFirestore(activeUserId || 'guest_local', { ...analysis, id: analysisId }, {
        thumbnailDataUrl: compressedThumb,
        gender,
        season,
        language,
      });
      setSavedLiveAnalysisIds((prev) => ({ ...prev, [analysisId]: true }));
      triggerHaptic('outfitReady');
      setToastMessage('Live Camera AI analysis saved to your cloud profile');
      setTimeout(() => setToastMessage(null), 3200);
    } catch (err: any) {
      triggerHaptic('error');
      setToastMessage(err?.message || 'Could not save live analysis to cloud');
      setTimeout(() => setToastMessage(null), 3500);
    } finally {
      setSavingLiveAnalysisId(null);
    }
  };

  const openVirtualTryOn = (
    photoOverride?: string | null,
    outfitIdOverride?: string | null,
    aiAlternativesOverride?: LiveCameraOutfitAnalysis['alternativeOutfitIdeas']
  ) => {
    const latestAttached = attachedImages[attachedImages.length - 1]?.dataUrl;
    const latestLiveCap = Array.from(liveCaptureCacheRef.current.values()).pop();
    const resolvedPhoto = photoOverride || latestLiveCap || latestAttached || tryOnInitialPhoto || null;
    if (resolvedPhoto) setTryOnInitialPhoto(resolvedPhoto);
    if (outfitIdOverride) setTryOnInitialOutfitId(outfitIdOverride);
    if (aiAlternativesOverride && aiAlternativesOverride.length > 0) {
      setTryOnAiAlternatives(aiAlternativesOverride);
    }
    setIsTryOnOpen(true);
    triggerHaptic('light');
  };

  const handleSaveTryOnLook = async (look: SavedTryOnLook, alsoSaveToLookbook?: SavedLook) => {
    const uid = activeUserId || 'guest_local';
    const saved = await saveTryOnLookToFirestore(uid, look);
    setSavedTryOnLooks((prev) => [saved, ...prev.filter((item) => item.id !== saved.id)]);
    if (alsoSaveToLookbook) {
      setSavedLooks((prev) => [alsoSaveToLookbook, ...prev.filter((l) => l.id !== alsoSaveToLookbook.id)]);
      if (activeUserId) {
        await saveLookToFirestore(activeUserId, alsoSaveToLookbook);
      }
    }
    setToastMessage('Virtual Try-On look saved to Lookbook & Gallery');
    setTimeout(() => setToastMessage(null), 3200);
  };

  const handleDeleteTryOnLook = async (tryOnId: string) => {
    setSavedTryOnLooks((prev) => prev.filter((item) => item.id !== tryOnId));
    if (activeUserId) {
      await deleteTryOnLookFromFirestore(activeUserId, tryOnId);
    }
    triggerHaptic('light');
  };

  const handleVoiceInput = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setToastMessage('Voice typing unsupported on this browser');
      setTimeout(() => setToastMessage(null), 3500);
      return;
    }

    if (isListening) {
      speechRecognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = language === 'en' ? 'en-US' : language === 'hi' ? 'hi-IN' : 'ur-PK';
    recognition.interimResults = false;

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setInputPrompt((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };

    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);

    speechRecognitionRef.current = recognition;
    recognition.start();
    setIsListening(true);
  };

  // Natural Voice Text-To-Speech with AI Voice & Regional Fallback
  const handlePlayNaturalVoice = async (advice: StylingAdvice, msgId: string | number) => {
    // If currently playing this specific message, toggle pause/stop
    if (playingAudioMsgId === msgId) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setPlayingAudioMsgId(null);
      setIsGeneratingTts(false);
      return;
    }

    // Stop any existing playback
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    setPlayingAudioMsgId(msgId);
    setIsGeneratingTts(true);

    const isSpecific = advice.isSpecificAdvice || (!advice.top && !advice.bottom);
    let spokenText = advice.intro;
    if (isSpecific) {
      if (advice.footwear && advice.footwear !== 'N/A') spokenText += `. ${t.footwear}: ${advice.footwear}`;
      if (advice.accessories && advice.accessories !== 'N/A') spokenText += `. ${advice.accessories}`;
      if (advice.color && advice.color !== 'N/A') spokenText += `. ${t.colorLogic}: ${advice.color}`;
      if (advice.styleTips && advice.styleTips.length > 0) {
        spokenText += `. Style tips: ${advice.styleTips.join('. ')}`;
      }
    } else {
      spokenText = `${advice.intro}. ${advice.top ? t.topWear + ': ' + advice.top + '.' : ''} ${advice.bottom ? t.bottomWear + ': ' + advice.bottom + '.' : ''} ${advice.footwear ? t.footwear + ': ' + advice.footwear + '.' : ''} ${advice.accessories || ''}. ${advice.color ? t.colorLogic + ': ' + advice.color + '.' : ''} ${advice.fabricRecommendation ? t.fabricLabel + ': ' + advice.fabricRecommendation : ''}`;
    }

    try {
      // Call natural AI voice TTS endpoint
      const res = await fetch('/api/agent/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: spokenText,
          language,
          voiceGender: gender === 'women' ? 'female' : 'male',
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.audioUrl) {
          const audio = new Audio(data.audioUrl);
          audioRef.current = audio;
          setIsGeneratingTts(false);

          audio.onended = () => {
            setPlayingAudioMsgId(null);
            audioRef.current = null;
          };
          audio.onerror = () => {
            setPlayingAudioMsgId(null);
            audioRef.current = null;
            setTtsUnavailable(true);
          };

          await audio.play();
          return;
        }
      }
      // If TTS returned no audioUrl or error, mark TTS unavailable and hide button
      setTtsUnavailable(true);
    } catch (e) {
      console.warn('AI natural TTS failed, hiding audio button:', e);
      setTtsUnavailable(true);
    } finally {
      setIsGeneratingTts(false);
      setPlayingAudioMsgId(null);
    }
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(spokenText);
      const voices = window.speechSynthesis.getVoices();
      const regionalVoice =
        voices.find((v) => v.lang.startsWith(language === 'hi' ? 'hi' : 'ur')) ||
        voices.find((v) => v.lang.includes('PK') || v.lang.includes('IN')) ||
        voices.find((v) => v.name.toLowerCase().includes('natural') || v.name.toLowerCase().includes('neural'));

      if (regionalVoice) {
        utterance.voice = regionalVoice;
      }
      utterance.lang = language === 'en' ? 'en-GB' : language === 'hi' ? 'hi-IN' : 'ur-PK';
      utterance.rate = 0.92;
      utterance.pitch = 1.05;

      utterance.onend = () => setPlayingAudioMsgId(null);
      utterance.onerror = () => setPlayingAudioMsgId(null);

      window.speechSynthesis.speak(utterance);
    } else {
      setPlayingAudioMsgId(null);
    }
  };

  // Silent Free Image Generation for Lookbook Cards
  const handleGenerateAiLook = async (advice: StylingAdvice, msgId: string | number, userPrompt?: string) => {
    setGeneratingImageMsgId(msgId);
    setLoadedImages((prev) => ({ ...prev, [String(msgId)]: false }));
    try {
      const generated = await generateImageWithFailover(userPrompt || advice.top || 'Pakistani couture look', {
        gender,
        stylePreference,
        advice,
      });

      setMessages((prev) =>
        prev.map((m) => {
          if (String(m.id) === String(msgId) && m.advice) {
            return {
              ...m,
              advice: {
                ...m.advice,
                customAiImageUrl: generated.imageUrl,
                fallbackImageUrl: generated.imageUrl,
                customAiImageCaption: generated.caption,
                isAiGenerated: true,
                imageGenerationStatus: 'generated',
                imageGenerationNote: undefined,
              },
            };
          }
          return m;
        })
      );

      if (activeLightboxImage && activeLightboxImage.msgId === msgId) {
        setActiveLightboxImage((prev) =>
          prev ? { ...prev, src: generated.imageUrl, caption: generated.caption || prev.caption } : null
        );
      }

      hapticsService.trigger('imageReady');

      try {
        confetti({
          particleCount: 35,
          spread: 60,
          origin: { y: 0.7 },
          colors: ['#D4AF37', '#1C3F3A', '#800020'],
        });
      } catch {}
    } catch {
      setMessages((prev) =>
        prev.map((m) =>
          String(m.id) === String(msgId) && m.advice
            ? {
                ...m,
                advice: {
                  ...m.advice,
                  imageGenerationStatus: 'failed',
                  imageGenerationNote: 'Atelier studio is busy for a moment—please tap Generate again in a few seconds',
                },
              }
            : m
        )
      );
    } finally {
      setGeneratingImageMsgId(null);
    }
  };

  const resolveAdviceGender = (advice: StylingAdvice): 'men' | 'women' | 'unisex' => {
    if (gender !== 'auto') return gender;
    const ctxGender = (advice.detectedContext?.gender || '').toLowerCase();
    if (ctxGender.includes('women') || ctxGender.includes('female')) return 'women';
    return resolveEffectiveGender(`${advice.intro || ''} ${advice.top || ''} ${advice.specificTopic || ''}`, gender);
  };

  const toggleSaveLook = (advice: StylingAdvice) => {
    const exists = savedLooks.some(
      (l) => l.advice.top === advice.top && l.advice.bottom === advice.bottom
    );

    if (exists) {
      const targetLook = savedLooks.find(
        (l) => l.advice.top === advice.top && l.advice.bottom === advice.bottom
      );
      if (activeUserId && targetLook) {
        deleteLookFromFirestore(activeUserId, targetLook.id);
      }
      setSavedLooks((prev) =>
        prev.filter((l) => !(l.advice.top === advice.top && l.advice.bottom === advice.bottom))
      );
    } else {
      const catObj = CATEGORIES.find((c) => c.id === advice.category);
      const effGender = resolveAdviceGender(advice);
      const newLook: SavedLook = {
        id: 'look_' + Date.now(),
        title: `${advice.specificTopic || catObj?.label || 'Custom Look'} · ${effGender === 'women' ? 'Womenswear' : 'Menswear'}`,
        advice,
        gender: effGender,
        ageGroup,
        savedAt: new Date().toISOString(),
      };
      setSavedLooks((prev) => [newLook, ...prev]);

      if (activeUserId) {
        saveLookToFirestore(activeUserId, newLook);
      }

      // Festive confetti trigger
      try {
        confetti({
          particleCount: 40,
          spread: 60,
          origin: { y: 0.8 },
          colors: ['#D4AF37', '#1C3F3A', '#800020', '#FFFFFF'],
        });
      } catch {
        // no-op
      }
    }
  };

  const isLookSaved = (advice: StylingAdvice) => {
    return savedLooks.some(
      (l) => l.advice.top === advice.top && l.advice.bottom === advice.bottom
    );
  };

  const handleOpenDarziFromAdvice = (advice: StylingAdvice) => {
    const catObj = CATEGORIES.find((c) => c.id === advice.category);
    const effGender = resolveAdviceGender(advice);
    setActiveDarziLook({
      title: `${advice.specificTopic || catObj?.label || 'Curated Outfit'} · Tailor Specification`,
      advice,
      gender: effGender,
    });
    setIsDarziOpen(true);
  };

  const handleCopyText = (advice: StylingAdvice, id: string | number) => {
    const isSpecific = advice.isSpecificAdvice || (!advice.top && !advice.bottom);
    let summary = `PersonaGroom AI Styling\n${advice.intro}\n`;
    if (isSpecific) {
      if (advice.footwear && advice.footwear !== 'N/A') summary += `Footwear: ${advice.footwear}\n`;
      if (advice.accessories && advice.accessories !== 'N/A') summary += `Accessories/Grooming: ${advice.accessories}\n`;
      if (advice.color && advice.color !== 'N/A') summary += `Color Palette: ${advice.color}\n`;
      if (advice.styleTips && advice.styleTips.length > 0) {
        summary += `\nKey Tips:\n${advice.styleTips.map((tip, i) => `${i + 1}. ${tip}`).join('\n')}\n`;
      }
    } else {
      if (advice.top && advice.top !== 'N/A') summary += `Top: ${advice.top}\n`;
      if (advice.bottom && advice.bottom !== 'N/A') summary += `Bottom: ${advice.bottom}\n`;
      if (advice.footwear && advice.footwear !== 'N/A') summary += `Footwear: ${advice.footwear}\n`;
      if (advice.accessories && advice.accessories !== 'N/A') summary += `Accessories: ${advice.accessories}\n`;
      if (advice.color && advice.color !== 'N/A') summary += `Color Logic: ${advice.color}\n`;
      if (advice.fabricRecommendation && advice.fabricRecommendation !== 'N/A') summary += `Fabric: ${advice.fabricRecommendation}\n`;
      if (advice.darziTip && advice.darziTip !== 'N/A') summary += `Stitching Cut: ${advice.darziTip}\n`;
    }

    navigator.clipboard.writeText(summary.trim());
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  useEffect(() => {
    if (isAuthenticated && pendingLandingPrompt && !isConsulting) {
      const promptToRun = pendingLandingPrompt;
      setPendingLandingPrompt(null);
      setAuthContextNotice(null);
      setIsAuthModalOpen(false);
      const timer = setTimeout(() => {
        handleSend(promptToRun);
      }, 180);
      return () => clearTimeout(timer);
    }
  }, [isAuthenticated, pendingLandingPrompt, isConsulting]);

  if (!isAuthenticated) {
    return (
      <div className={`theme-${theme} relative min-h-[100dvh] w-full bg-background font-sans text-foreground`}>
        <LandingPage onOpenAuth={openAuthFromLanding} />
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => {
            setIsAuthModalOpen(false);
            setAuthContextNotice(null);
          }}
          isCompulsory={false}
          initialTab={authModalTab}
          contextNotice={authContextNotice}
        />
      </div>
    );
  }

  return (
    <div className={`theme-${theme} relative flex h-[100dvh] w-full flex-col bg-background font-sans text-foreground md:flex-row overflow-hidden`}>
      {/* Mobile Sidebar Backdrop (supports tap or left swipe-to-close anywhere on screen) */}
      {isMobileSidebarOpen && (
        <div
          ref={backdropRef}
          className={`fixed inset-0 z-40 bg-black/65 backdrop-blur-xs md:hidden ${
            isSwipingSidebar ? '' : 'transition-opacity duration-200'
          }`}
          onClick={() => setIsMobileSidebarOpen(false)}
          onTouchStart={handleSidebarTouchStart}
          onTouchMove={handleSidebarTouchMove}
          onTouchEnd={handleSidebarTouchEnd}
          onTouchCancel={handleSidebarTouchEnd}
        />
      )}

      {/* Sidebar Controls (Interactive swipe-to-close drawer on mobile, fixed docked panel on desktop) */}
      <aside
        ref={sidebarRef}
        id="sidebar"
        onTouchStart={handleSidebarTouchStart}
        onTouchMove={handleSidebarTouchMove}
        onTouchEnd={handleSidebarTouchEnd}
        onTouchCancel={handleSidebarTouchEnd}
        className={`
          liquid-glass-sidebar fixed inset-y-0 left-0 z-50 flex h-full w-[86%] max-w-[344px] flex-col justify-between overflow-y-auto overscroll-contain touch-pan-y p-5 shadow-2xl
          ${isSwipingSidebar ? 'transition-none' : 'transition-transform duration-300 ease-out'}
          md:static md:w-[336px] md:h-full md:translate-x-0 md:border-r md:border-border md:shadow-none
          ${isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
        `}
      >
        <div className="space-y-5">
          {/* Bespoke Atelier Brand Monogram & Header */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <BrandMonogram className="w-10 h-10" />
              <div className="min-w-0">
                <h1 className="font-display text-2xl font-bold leading-none tracking-tight text-foreground truncate">
                  Persona<span className="bg-gradient-brand bg-clip-text text-transparent">Groom</span>{' '}
                  <span className="text-primary font-semibold">AI</span>
                </h1>
                <p className="mt-1 text-[11px] text-muted-foreground font-medium tracking-wide truncate">
                  Pakistani Couture &amp; Grooming Atelier
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(false)}
              className="rounded-xl p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground md:hidden cursor-pointer shrink-0"
              aria-label="Close sidebar"
            >
              <X size={18} />
            </button>
          </div>

          {/* Specialized Pakistani Modules + Live Camera Stylist + Lookbook & Digital Wardrobe */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            {/* Live Camera Stylist */}
            <button
              type="button"
              onClick={() => {
                setIsMobileSidebarOpen(false);
                setIsLiveCameraOpen(true);
                triggerHaptic('light');
              }}
              className="liquid-glass-tool-btn col-span-2 flex items-center justify-between gap-2 rounded-2xl border-primary/35 bg-primary/10 p-2 text-left text-xs font-semibold text-foreground cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl border border-primary/35 bg-primary/15 flex items-center justify-center text-primary shrink-0">
                  <Camera size={16} strokeWidth={1.75} />
                </span>
                <span className="leading-tight truncate">Live Camera Stylist</span>
              </div>
              <span className="rounded-full bg-primary/18 border border-primary/30 text-primary px-2 py-0.5 text-[10px] font-bold shrink-0">
                Live
              </span>
            </button>

            {/* 0b. Virtual Outfit Try-On Studio */}
            <button
              type="button"
              onClick={() => {
                setIsMobileSidebarOpen(false);
                openVirtualTryOn();
              }}
              className="liquid-glass-tool-btn col-span-2 flex items-center justify-between gap-2 rounded-2xl border-primary/30 bg-primary/8 p-2 text-left text-xs font-semibold text-foreground cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl border border-primary/30 bg-primary/12 flex items-center justify-center text-primary shrink-0">
                  <Shirt size={16} strokeWidth={1.75} />
                </span>
                <span className="leading-tight truncate">Virtual Outfit Try-On</span>
              </div>
              <span className="rounded-full bg-primary/18 border border-primary/30 text-primary px-2 py-0.5 text-[10px] font-bold shrink-0">
                Try On
              </span>
            </button>

            {/* 1. 3D Runway Studio */}
            <button
              type="button"
              onClick={() => {
                setIsMobileSidebarOpen(false);
                open3dRunway();
              }}
              className="liquid-glass-tool-btn flex items-center gap-2.5 rounded-2xl p-2 text-left text-xs font-semibold text-foreground cursor-pointer"
            >
              <span className="w-9 h-9 rounded-xl border border-primary/30 bg-primary/12 flex items-center justify-center text-primary shrink-0">
                <Box size={16} strokeWidth={1.75} />
              </span>
              <span className="leading-tight truncate">3D Runway</span>
            </button>

            {/* 2. Trends Chat */}
            <button
              type="button"
              onClick={() => {
                setIsMobileSidebarOpen(false);
                setIsGeminiChatbotOpen(true);
              }}
              className="liquid-glass-tool-btn flex items-center gap-2.5 rounded-2xl p-2 text-left text-xs font-semibold text-foreground cursor-pointer"
            >
              <span className="w-9 h-9 rounded-xl border border-border bg-secondary/75 flex items-center justify-center text-primary shrink-0">
                <Search size={16} strokeWidth={1.75} />
              </span>
              <span className="leading-tight truncate">Trends Chat</span>
            </button>

            {/* 3. Image Studio & Lookbook */}
            <button
              type="button"
              onClick={() => {
                setIsMobileSidebarOpen(false);
                setIsImageStudioOpen(true);
              }}
              className="liquid-glass-tool-btn flex items-center gap-2.5 rounded-2xl p-2 text-left text-xs font-semibold text-foreground cursor-pointer"
            >
              <span className="w-9 h-9 rounded-xl border border-border bg-secondary/75 flex items-center justify-center text-primary shrink-0">
                <Wand2 size={16} strokeWidth={1.75} />
              </span>
              <span className="leading-tight truncate">Image Studio</span>
            </button>

            {/* 4. Live Voice */}
            <button
              type="button"
              onClick={() => {
                setIsMobileSidebarOpen(false);
                setIsLiveVoiceOpen(true);
              }}
              className="liquid-glass-tool-btn flex items-center gap-2.5 rounded-2xl p-2 text-left text-xs font-semibold text-foreground cursor-pointer"
            >
              <span className="w-9 h-9 rounded-xl border border-border bg-secondary/75 flex items-center justify-center text-primary shrink-0">
                <Radio size={16} strokeWidth={1.75} />
              </span>
              <span className="leading-tight truncate">Live Voice</span>
            </button>

            {/* 5. Color Studio */}
            <button
              type="button"
              onClick={() => {
                setIsMobileSidebarOpen(false);
                setIsColorStudioOpen(true);
              }}
              className="liquid-glass-tool-btn flex items-center gap-2.5 rounded-2xl p-2 text-left text-xs font-semibold text-foreground cursor-pointer"
            >
              <span className="w-9 h-9 rounded-xl border border-border bg-secondary/75 flex items-center justify-center text-primary shrink-0">
                <Palette size={16} strokeWidth={1.75} />
              </span>
              <span className="leading-tight truncate">Color Studio</span>
            </button>

            {/* 6. Budget Planner */}
            <button
              type="button"
              onClick={() => {
                setIsMobileSidebarOpen(false);
                setIsBudgetPlannerOpen(true);
              }}
              className="liquid-glass-tool-btn flex items-center gap-2.5 rounded-2xl p-2 text-left text-xs font-semibold text-foreground cursor-pointer"
            >
              <span className="w-9 h-9 rounded-xl border border-border bg-secondary/75 flex items-center justify-center text-primary shrink-0">
                <DollarSign size={16} strokeWidth={1.75} />
              </span>
              <span className="leading-tight truncate">Budget Planner</span>
            </button>

            {/* 7. Darzi Slip (درزی) */}
            <button
              type="button"
              onClick={() => {
                setIsMobileSidebarOpen(false);
                if (savedLooks.length > 0) {
                  handleOpenDarziFromAdvice(savedLooks[0].advice);
                } else {
                  handleOpenDarziFromAdvice(
                    getFallbackAdvice('Festive Eid look', gender, ageGroup, language, 'festive')
                  );
                }
              }}
              className={`liquid-glass-tool-btn flex items-center gap-2.5 rounded-2xl p-2 text-left text-xs font-semibold text-foreground cursor-pointer ${
                gender !== 'men' ? 'col-span-1' : 'col-span-2'
              }`}
            >
              <span className="w-9 h-9 rounded-xl border border-border bg-secondary/75 flex items-center justify-center text-primary shrink-0">
                <Scissors size={16} strokeWidth={1.75} />
              </span>
              <span className="leading-tight truncate">Darzi Slip (درزی)</span>
            </button>

            {/* 8. Zewarat & Ornaments */}
            {gender !== 'men' && (
              <button
                type="button"
                onClick={() => {
                  setIsMobileSidebarOpen(false);
                  handleSend(
                    'Recommend authentic Pakistani jewelry, bridal sets, Kundan, Polki, Chandbali Jhumkas, Matha Patti, or royal accessories for formal festive wear',
                    'jewelry',
                    { skipClarification: true }
                  );
                }}
                className="liquid-glass-tool-btn col-span-1 flex items-center gap-2.5 rounded-2xl p-2 text-left text-xs font-semibold text-foreground cursor-pointer"
              >
                <span className="w-9 h-9 rounded-xl border border-border bg-secondary/75 flex items-center justify-center text-primary shrink-0">
                  <StudioIcon name="gem" size={16} strokeWidth={1.75} />
                </span>
                <span className="leading-tight truncate">Zewarat &amp; Jewelry</span>
              </button>
            )}

            {/* 9. Hair, Grooming & Etiquette Coaching */}
            <button
              type="button"
              onClick={() => {
                setIsMobileSidebarOpen(false);
                handleSend(
                  'Recommend tailored Pakistani haircut styling, beard grooming, signature Oud attar fragrance, and royal formal etiquette coaching for my age group and look',
                  'grooming',
                  { skipClarification: true }
                );
              }}
              className="liquid-glass-tool-btn col-span-2 flex items-center gap-2.5 rounded-2xl p-2 text-left text-xs font-semibold text-foreground cursor-pointer"
            >
              <span className="w-9 h-9 rounded-xl border border-border bg-secondary/75 flex items-center justify-center text-primary shrink-0">
                <Sparkles size={16} strokeWidth={1.75} />
              </span>
              <span className="leading-tight truncate">Hair, Grooming &amp; Etiquette Coaching</span>
            </button>

            {/* Lookbook Drawer */}
            <button
              type="button"
              onClick={() => {
                setIsMobileSidebarOpen(false);
                setIsLookbookOpen(true);
              }}
              className="liquid-glass-tool-btn col-span-2 flex items-center justify-between gap-2 rounded-2xl p-2 text-left text-xs font-semibold text-foreground cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl border border-border bg-secondary/75 flex items-center justify-center text-primary shrink-0">
                  <BookOpen size={16} strokeWidth={1.75} />
                </span>
                <span className="truncate">Saved Lookbook Collection</span>
              </div>
              {savedLooks.length > 0 && (
                <span className="rounded-full bg-primary/18 border border-primary/30 text-primary px-2 py-0.5 text-[10px] font-bold tabular-nums shrink-0">
                  {savedLooks.length}
                </span>
              )}
            </button>

            {/* Digital Wardrobe Snapshots Drawer */}
            <button
              type="button"
              onClick={() => {
                setIsMobileSidebarOpen(false);
                setIsWardrobeOpen(true);
              }}
              className="liquid-glass-tool-btn col-span-2 flex items-center justify-between gap-2 rounded-2xl border-primary/35 bg-primary/10 p-2 text-left text-xs font-semibold text-foreground cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl border border-primary/35 bg-primary/15 flex items-center justify-center text-primary shrink-0">
                  <Shirt size={16} strokeWidth={1.75} />
                </span>
                <span className="truncate">Digital Wardrobe</span>
              </div>
              <span className="rounded-full bg-primary/20 text-primary px-2 py-0.5 text-[10px] font-bold tabular-nums shrink-0">
                {wardrobeItems.length} {wardrobeItems.length === 1 ? 'piece' : 'pieces'}
              </span>
            </button>

            {/* Studio Auth & Cloud Sync Banner */}
            <button
              type="button"
              onClick={() => {
                setIsMobileSidebarOpen(false);
                setIsAuthModalOpen(true);
              }}
              className="liquid-glass-tool-btn col-span-2 flex items-center justify-between gap-2 rounded-2xl p-2 text-left text-xs font-semibold text-foreground cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl border border-border bg-secondary/75 flex items-center justify-center shrink-0">
                  <Database
                    size={16}
                    strokeWidth={1.75}
                    className={isAuthenticated ? 'text-emerald-500' : 'text-primary'}
                  />
                </span>
                <span className="truncate">
                  {user
                    ? `Cloud: ${user.displayName?.split(' ')[0] || 'Synced'}`
                    : guestUser
                    ? `Guest: ${guestUser.displayName.split(' ')[0]}`
                    : 'Studio Account'}
                </span>
              </div>
              {user ? (
                <span className="rounded-full bg-emerald-500/18 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 text-[10px] font-bold shrink-0">
                  Synced
                </span>
              ) : guestUser ? (
                <span className="rounded-full bg-amber-500/18 border border-amber-500/30 text-amber-600 dark:text-amber-300 px-2 py-0.5 text-[10px] font-bold shrink-0">
                  Guest
                </span>
              ) : (
                <span className="rounded-full bg-primary/18 border border-primary/30 text-primary px-2 py-0.5 text-[10px] font-bold shrink-0">
                  Sign In
                </span>
              )}
            </button>

            {/* Clean Direct Sign Out Button returning user to Public Landing Page */}
            <button
              type="button"
              onClick={handleStudioSignOut}
              className="liquid-glass-tool-btn col-span-2 flex items-center justify-between gap-2 rounded-2xl border-rose-500/25 bg-rose-500/8 p-2 text-left text-xs font-semibold text-rose-600 dark:text-rose-300 hover:border-rose-500/45 hover:bg-rose-500/14 transition cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl border border-rose-500/25 bg-rose-500/12 flex items-center justify-center shrink-0">
                  <LogOut size={15} strokeWidth={1.75} />
                </span>
                <span className="truncate">Sign Out</span>
              </div>
              <span className="text-[10px] font-medium opacity-80 shrink-0 pr-1">Exit Studio</span>
            </button>
          </div>

          {/* Configuration Selectors */}
          <div className="space-y-4 pt-2 border-t border-border/80">
            {/* UI Theme */}
            <div>
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                Visual Theme
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'emerald', label: 'Emerald' },
                  { id: 'dark', label: 'Dark' },
                  { id: 'light', label: 'Light' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTheme(item.id as Theme)}
                    className={`rounded-full border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      theme === item.id
                        ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                        : 'border-border bg-card/70 text-foreground hover:border-primary/45'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Language Engine */}
            <div>
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                Language Engine
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'roman', label: 'Roman Urdu' },
                  { id: 'en', label: 'English' },
                  { id: 'ur', label: 'اردو' },
                  { id: 'hi', label: 'हिन्दी (Hindi)' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLanguage(item.id as Language)}
                    className={`rounded-full border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      language === item.id
                        ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                        : 'border-border bg-card/70 text-foreground hover:border-primary/45'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Target Gender */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                  Target Gender
                </p>
                {gender === 'auto' && (
                  <span className="text-[10px] font-semibold text-primary">Smart Context</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'auto', label: 'Auto-Detect', icon: true },
                  { id: 'men', label: 'Men', icon: false },
                  { id: 'women', label: 'Women', icon: false },
                  { id: 'unisex', label: 'Unisex', icon: false },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setGender(item.id as Gender)}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      gender === item.id
                        ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                        : 'border-border bg-card/70 text-foreground hover:border-primary/45'
                    }`}
                  >
                    {item.icon && <Compass size={12} strokeWidth={1.75} />}
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Target Age Group */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                  Target Age Group
                </p>
                {ageGroup === 'auto' && (
                  <span className="text-[10px] font-semibold text-primary">Smart Context</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setAgeGroup('auto')}
                  className={`col-span-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition flex items-center justify-between cursor-pointer ${
                    ageGroup === 'auto'
                      ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                      : 'border-border bg-card/70 text-foreground hover:border-primary/45'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Compass size={12} strokeWidth={1.75} />
                    <span>Auto-Detect</span>
                  </span>
                  <span className="text-[10px] font-normal opacity-80">Adapts from prompt</span>
                </button>
                {AGE_GROUPS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAgeGroup(item.id)}
                    className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition text-left cursor-pointer ${
                      ageGroup === item.id
                        ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                        : 'border-border bg-card/70 text-foreground hover:border-primary/45'
                    }`}
                  >
                    <span className="block">{item.label}</span>
                    <span className="block text-[10px] font-normal opacity-75">{item.sub} yrs</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Skin Tone & Undertone */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                  Skin Tone
                </p>
                <span className="text-[10px] font-semibold text-primary">
                  {getSkinToneLabel(skinTone)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setSkinTone('auto')}
                  className={`col-span-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition flex items-center justify-between cursor-pointer ${
                    skinTone === 'auto'
                      ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                      : 'border-border bg-card/70 text-foreground hover:border-primary/45'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Compass size={12} strokeWidth={1.75} />
                    <span>Auto-Detect</span>
                  </span>
                  <span className="text-[10px] font-normal opacity-80">Adapts from prompt</span>
                </button>
                {SKIN_TONE_OPTIONS.map((tone) => {
                  const isActive = skinTone === tone.id;
                  return (
                    <button
                      key={tone.id}
                      type="button"
                      onClick={() => setSkinTone(tone.id)}
                      className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition text-left cursor-pointer ${
                        isActive
                          ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                          : 'border-border bg-card/70 text-foreground hover:border-primary/45'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-black/20 shrink-0"
                          style={{ backgroundColor: tone.swatch }}
                        />
                        <span className="truncate">{tone.label}</span>
                      </div>
                      <span
                        className={`block text-[10px] font-normal mt-0.5 truncate ${
                          isActive ? 'opacity-85' : 'text-muted-foreground'
                        }`}
                      >
                        {tone.sub}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Budget (PKR) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                  Budget (PKR)
                </p>
                <span className="text-[10px] font-semibold text-primary">
                  {getBudgetTierLabel(budgetTier)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setBudgetTier('auto')}
                  className={`col-span-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition flex items-center justify-between cursor-pointer ${
                    budgetTier === 'auto'
                      ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                      : 'border-border bg-card/70 text-foreground hover:border-primary/45'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Compass size={12} strokeWidth={1.75} />
                    <span>Auto-Detect</span>
                  </span>
                  <span className="text-[10px] font-normal opacity-80">Adapts from prompt</span>
                </button>
                {BUDGET_TIER_OPTIONS.map((b) => {
                  const isActive = budgetTier === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBudgetTier(b.id)}
                      className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition text-left cursor-pointer ${
                        isActive
                          ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                          : 'border-border bg-card/70 text-foreground hover:border-primary/45'
                      }`}
                    >
                      <span className="block truncate">{b.label}</span>
                      <span
                        className={`block text-[10px] font-normal mt-0.5 truncate ${
                          isActive ? 'opacity-85' : 'text-muted-foreground'
                        }`}
                      >
                        {b.sub}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Style Preferences Settings Section */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                  {t.stylePreferenceLabel || 'Style Preferences'}
                </p>
                <span className="text-[10px] font-semibold text-primary">
                  {getStyleSelectionLabel(styleSelection)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setStyleSelection('auto')}
                  className={`col-span-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition flex items-center justify-between cursor-pointer ${
                    styleSelection === 'auto'
                      ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                      : 'border-border bg-card/70 text-foreground hover:border-primary/45'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Compass size={12} strokeWidth={1.75} />
                    <span>Auto-Detect</span>
                  </span>
                  <span className="text-[10px] font-normal opacity-80">Adapts from prompt</span>
                </button>
                {STYLE_PREFERENCES.map((pref) => {
                  const isActive = styleSelection === pref.id;
                  return (
                    <button
                      key={pref.id}
                      type="button"
                      onClick={() => setStyleSelection(pref.id)}
                      title={pref.vibe}
                      className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition text-left cursor-pointer ${
                        isActive
                          ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                          : 'border-border bg-card/70 hover:border-primary/45 text-foreground'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <StudioIcon name={pref.iconKey} size={13} strokeWidth={1.75} />
                        <span className="truncate">{pref.label}</span>
                      </div>
                      <span
                        className={`block text-[10px] font-normal mt-0.5 truncate ${
                          isActive ? 'opacity-85' : 'text-muted-foreground'
                        }`}
                      >
                        {pref.sub}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Seasonal Filter Settings Section */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                  Seasonal Filter
                </p>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-primary capitalize">
                  <StudioIcon name={SEASON_TIPS[season].iconKey} size={11} strokeWidth={1.75} />
                  <span>{season}</span>
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {([
                  { id: 'summer', label: 'Summer', sub: 'Lawn & Cotton', iconKey: 'sun' },
                  { id: 'winter', label: 'Winter', sub: 'Velvet & Marina', iconKey: 'snowflake' },
                  { id: 'monsoon', label: 'Monsoon', sub: 'Wash & Wear', iconKey: 'cloud_rain' },
                  { id: 'festive', label: 'Festive', sub: 'Raw Silk & Banarsi', iconKey: 'sparkles' },
                ] as const).map((s) => {
                  const isActive = season === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSeason(s.id as Season)}
                      className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition text-left cursor-pointer ${
                        isActive
                          ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                          : 'border-border bg-card/70 hover:border-primary/45 text-foreground'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <StudioIcon name={s.iconKey} size={13} strokeWidth={1.75} />
                        <span className="truncate">{s.label}</span>
                      </div>
                      <span
                        className={`block text-[10px] font-normal mt-0.5 truncate ${
                          isActive ? 'opacity-85' : 'text-muted-foreground'
                        }`}
                      >
                        {s.sub}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Specific Fabric & Styling Tips Tailored to Chosen Season */}
              <div className="mt-2 rounded-xl border border-border bg-card/60 p-2.5 space-y-1.5 text-[11px]">
                <div className="flex items-center gap-1.5 font-bold text-xs text-foreground">
                  <StudioIcon name={SEASON_TIPS[season].iconKey} size={13} className="text-primary" />
                  <span>{SEASON_TIPS[season].title} Tips</span>
                </div>
                <div className="space-y-1 text-[10px] leading-relaxed">
                  <p className="text-muted-foreground">
                    <span className="font-semibold text-foreground">Fabrics: </span>
                    {SEASON_TIPS[season].fabrics}
                  </p>
                  <p className="text-muted-foreground">
                    <span className="font-semibold text-foreground">Styling: </span>
                    {SEASON_TIPS[season].styling}
                  </p>
                </div>
              </div>
            </div>

            {/* Weekly Pakistani Wedding & Seasonal Fashion Trends (Google Search Grounded) */}
            <WeeklyTrendsPanel
              season={season}
              gender={gender}
              onConsultTrend={({ category, trend }) => {
                setIsMobileSidebarOpen(false);
                triggerHaptic('light');
                const trendPrompt = `Curate a complete Pakistani ${
                  category === 'wedding' ? 'wedding couture' : `${season} seasonal`
                } outfit centered around this week's trending shade "${trend.name}" (${trend.hex}) crafted in ${trend.fabric} for ${trend.occasion}, including matching shoes, grooming/makeup, Oud pairing (${trend.pairing}), and Darzi details.`;
                handleSend(trendPrompt, category === 'wedding' ? 'festive' : 'color', {
                  skipClarification: true,
                });
              }}
            />

            {/* AI Stylist Memory & Learning Profile Card */}
            <div className="rounded-2xl border border-primary/25 bg-primary/6 p-3">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-primary flex items-center gap-1">
                  <Brain size={12} />
                  <span>Stylist Memory</span>
                </span>
                <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary">
                  {learningProfile.totalRatings > 0 ? `${learningProfile.satisfactionRate}% Satisfied` : 'Learning'}
                </span>
              </div>
              <p className="text-[10px] text-muted-foreground leading-tight">
                {learningProfile.totalRatings > 0
                  ? `${learningProfile.totalRatings} consultation(s) rated · Agent adapts to your feedback`
                  : 'Rate looks with 1–5 stars to train the AI on your preferences.'}
              </p>
              <button
                type="button"
                onClick={() => setIsStylistMemoryOpen(true)}
                className="mt-2 w-full rounded-full bg-secondary border border-border px-3 py-1.5 text-[11px] font-semibold text-foreground hover:border-primary/40 hover:text-primary transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Brain size={12} className="text-primary" />
                <span>View Learned Taste Profile</span>
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Studio Canvas — Clean 3-Row Flex Workspace (Header -> Scroll Canvas -> Unified Bottom Dock) */}
      <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* Single Slim Top Bar (Zero Duplicate Navigation Links) */}
        <header className="liquid-glass-navbar shrink-0 z-20 flex h-14 items-center justify-between gap-2 border-b border-border px-3 sm:px-6 md:px-10">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Mobile Drawer Trigger */}
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="liquid-glass-pill md:hidden rounded-xl border border-border p-2 text-foreground hover:text-primary flex items-center justify-center cursor-pointer shrink-0"
              aria-label="Open Studio Drawer"
            >
              <SlidersHorizontal size={16} className="text-primary" />
            </button>

            {/* Active Styling Context Pill: Gender · Age · Language */}
            <div className="liquid-glass-pill inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 text-[11px] font-medium text-foreground min-w-0">
              <span className="truncate">
                {gender === 'auto'
                  ? 'Auto Gender'
                  : gender === 'men'
                  ? 'Menswear'
                  : gender === 'women'
                  ? 'Womenswear'
                  : 'Unisex'}
              </span>
              <span className="text-border">·</span>
              <span className="hidden sm:inline truncate">
                {ageGroup === 'auto'
                  ? 'Auto Age'
                  : AGE_GROUPS.find((a) => a.id === ageGroup)?.label || ageGroup}
              </span>
              <span className="hidden sm:inline text-border">·</span>
              <span className="truncate font-semibold text-primary">
                {language === 'roman'
                  ? 'Roman Urdu'
                  : language === 'en'
                  ? 'English'
                  : language === 'ur'
                  ? 'اردو'
                  : 'हिन्दी'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Clean Style Profile Trigger (Zero status/model telemetry) */}
            <button
              type="button"
              onClick={() => setIsStylistMemoryOpen(true)}
              className="liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-[11px] font-semibold text-foreground hover:border-primary/45 cursor-pointer"
              title="Open Learned Style Memory"
            >
              <Brain size={13} className="text-primary" strokeWidth={1.75} />
              <span className="hidden sm:inline">Style Profile</span>
              <span className="sm:hidden">Profile</span>
            </button>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleClearChat}
                className="liquid-glass-pill inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground hover:border-primary/45 cursor-pointer"
                title="Start a fresh styling session"
              >
                <X size={12} />
                <span className="hidden sm:inline">Clear Chat</span>
              </button>
            )}
          </div>
        </header>

        {/* Non-intrusive Toast Alert */}
        {toastMessage && (
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 rounded-full liquid-glass-navbar border border-primary/40 px-4 py-2 text-xs font-medium shadow-2xl flex items-center gap-2 text-foreground">
            <Info size={14} className="text-primary shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Chat / Consultation Scroll Stream */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-28 pt-5 md:px-10 md:pt-7">
          <div className="mx-auto max-w-3xl space-y-6">
            {/* Frosted Liquid Glass Welcome Studio Card */}
            <div
              className={`liquid-glass-card relative overflow-hidden rounded-3xl border border-border p-5 sm:p-7 ${
                isUrdu ? 'font-urdu text-right leading-loose' : ''
              }`}
              dir={isUrdu ? 'rtl' : 'ltr'}
            >
              <div className="flex flex-wrap items-start justify-between gap-3 mb-2">
                <div className="flex items-center gap-3">
                  <BrandMonogram className="w-10 h-10" />
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                      {t.welcomeTitle}
                    </h2>
                  </div>
                </div>
                <span className="liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-[11px] font-semibold tracking-wide text-muted-foreground">
                  <StudioIcon name={SEASON_TIPS[season].iconKey} size={12} className="text-primary" />
                  <span>
                    {gender === 'auto'
                      ? 'Smart Auto-Detect'
                      : gender === 'men'
                      ? 'Menswear'
                      : gender === 'women'
                      ? 'Womenswear'
                      : 'Unisex'}{' '}
                    · {SEASON_TIPS[season].title.replace(' Season', '')}
                  </span>
                </span>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">{t.welcomeDesc}</p>
            </div>

            {/* Conversation Stream */}
            {messages.map((msg) => {
              if (msg.role === 'user') {
                const userPhotos = msg.images && msg.images.length > 0 ? msg.images : msg.image ? [msg.image] : [];
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="liquid-glass-bubble-user max-w-[85%] rounded-3xl rounded-br-md border border-white/25 px-5 py-3.5 text-sm text-primary-foreground">
                      {userPhotos.length > 0 && (
                        <div className={`grid gap-2 mb-2.5 ${userPhotos.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
                          {userPhotos.map((photoUrl, pIdx) => (
                            <div
                              key={pIdx}
                              onClick={() =>
                                setActiveLightboxImage({
                                  src: photoUrl,
                                  caption: `Your Uploaded Photo (${pIdx + 1}/${userPhotos.length})`,
                                })
                              }
                              className="group relative cursor-pointer overflow-hidden rounded-2xl border border-white/25 transition hover:border-white/60"
                              title="Click to view full image"
                            >
                              <img
                                src={photoUrl}
                                alt={`Uploaded outfit ${pIdx + 1}`}
                                className={`${userPhotos.length === 1 ? 'max-h-56' : 'h-32 sm:h-36'} w-full object-cover transition duration-300 group-hover:scale-103`}
                              />
                              <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition duration-200 flex items-center justify-center">
                                <span className="rounded-full bg-black/70 px-2.5 py-1 text-[11px] text-white flex items-center gap-1 backdrop-blur-md">
                                  <Maximize2 size={12} /> View
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      <p className="leading-relaxed font-medium">{msg.text}</p>
                      {msg.timestamp && (
                        <span className="block mt-1.5 text-[10px] opacity-80 text-right font-sans tabular-nums">
                          {msg.timestamp}
                        </span>
                      )}
                    </div>
                  </div>
                );
              }

              // Retryable Error Bubble (e.g., Live Camera Gemini Rate Limit / Network)
              if (msg.isError) {
                return (
                  <div
                    key={msg.id}
                    className="liquid-glass-card animate-fade-in-up motion-reduce:animate-none rounded-3xl rounded-tl-md border border-amber-500/40 bg-amber-500/5 p-5 space-y-3"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-500">
                        <AlertTriangle size={16} />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs font-bold uppercase tracking-wider text-amber-500">
                          Styling Analysis
                        </p>
                        <p className="text-sm text-foreground leading-relaxed">
                          {msg.error || 'Unable to complete your outfit analysis right now. Please tap Retry.'}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {msg.failedPrompt === '__LIVE_CAMERA_ANALYZE__' && msg.image ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleRunLiveCameraAnalysis(msg.image!, {
                              skipUserEcho: true,
                              failedErrorMsgId: msg.id,
                            })
                          }
                          disabled={isConsulting}
                          className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
                        >
                          <RefreshCw size={13} />
                          <span>Retry AI Analysis</span>
                        </button>
                      ) : msg.failedPrompt ? (
                        <button
                          type="button"
                          onClick={() => handleSend(msg.failedPrompt)}
                          disabled={isConsulting}
                          className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
                        >
                          <RefreshCw size={13} />
                          <span>Retry Request</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setIsLiveCameraOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/75 px-3.5 py-1.5 text-xs font-semibold text-foreground hover:border-primary/45 transition cursor-pointer"
                      >
                        <Camera size={13} className="text-primary" />
                        <span>Retake Photo</span>
                      </button>
                    </div>
                  </div>
                );
              }

              // Dynamic Intent-Based Bot Response Rendering
              const advice = msg.advice;
              if (!advice) return null;

              const effectiveResponseType: ResponseType =
                advice.responseType ||
                (advice.photoObservations?.length || advice.groomingTips?.length
                  ? 'grooming_audit'
                  : !advice.isSpecificAdvice && (advice.top || advice.bottom || advice.darziTip)
                  ? 'outfit_recommendation'
                  : 'chat');

              const hasValid = (val?: string) =>
                Boolean(val && val.trim() !== '' && val.trim().toLowerCase() !== 'n/a' && val.trim().toLowerCase() !== 'none');

              const googleImagesHref =
                advice.googleImagesSearchUrl ||
                `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(
                  `${advice.englishOutfitQuery || advice.top || 'Pakistani kurta sherwani'} pakistani fashion dress`
                )}`;

              const renderReferenceImagesAndSources = () => (
                <>
                  {/* Real Reference Photography Grid ONLY when explicitly requested */}
                  {advice.wantsReferenceImages && advice.referenceImages && advice.referenceImages.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                          <Camera size={13} />
                          <span>Isolated Garment &amp; Outfit Reference Photos</span>
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {advice.referenceImages.map((refImg, rIdx) => (
                          <div
                            key={rIdx}
                            className="group relative overflow-hidden rounded-xl border border-border bg-secondary/30 shadow-xs hover:border-primary/60 transition flex flex-col"
                          >
                            <div
                              onClick={() =>
                                setActiveLightboxImage({
                                  src: refImg.url,
                                  caption: refImg.title || 'Isolated Garment Reference',
                                  advice,
                                  gender,
                                  msgId: msg.id,
                                })
                              }
                              className="cursor-pointer overflow-hidden"
                            >
                              <img
                                src={refImg.url}
                                alt={refImg.title}
                                loading="lazy"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                                className="h-36 sm:h-40 w-full object-cover transition duration-300 group-hover:scale-105"
                              />
                            </div>
                            <div className="bg-background/85 backdrop-blur-xs px-2 py-1.5 text-[10px] font-medium text-foreground border-t border-border/50 flex items-center justify-between gap-1.5">
                              <span className="truncate">{refImg.title}</span>
                              {refImg.sourceUrl && (
                                <a
                                  href={refImg.sourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="shrink-0 inline-flex items-center gap-0.5 text-primary hover:underline"
                                  title="Open original image source"
                                >
                                  <span>Source</span>
                                  <ExternalLink size={9} />
                                </a>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Honest message if image search found no suitable isolated garment photos */}
                  {advice.wantsReferenceImages &&
                    (!advice.referenceImages || advice.referenceImages.length === 0) &&
                    advice.referenceImagesNote && (
                      <div className="rounded-xl border border-border/80 bg-secondary/30 px-3.5 py-2.5 text-xs text-muted-foreground leading-relaxed">
                        {advice.referenceImagesNote}
                      </div>
                    )}

                  {/* Google Search Grounding Authentic Web Reference Links */}
                  {advice.groundingSources && advice.groundingSources.length > 0 && (
                    <div className="rounded-xl border border-border bg-secondary/30 p-3 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-500">
                        <Search size={12} />
                        <span>Live Fashion &amp; Trend References (Google Search)</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {advice.groundingSources.map((src, sIdx) => (
                          <a
                            key={sIdx}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 text-[11px] text-foreground hover:border-primary/50 hover:text-primary transition"
                          >
                            <span className="truncate max-w-[180px]">{src.title}</span>
                            <ExternalLink size={10} className="shrink-0 opacity-70" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Google Maps Grounded Boutiques, Bazaars & Tailors */}
                  {advice.mapsSources && advice.mapsSources.length > 0 && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-500">
                        <MapPin size={12} />
                        <span>Verified Boutiques &amp; Bazaars (Google Maps)</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {advice.mapsSources.map((mp, mIdx) => (
                          <a
                            key={mIdx}
                            href={mp.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={mp.snippet || mp.title}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-card px-2.5 py-1 text-[11px] text-foreground hover:border-emerald-400 hover:text-emerald-400 transition"
                          >
                            <MapPin size={10} className="shrink-0 text-emerald-400" />
                            <span className="truncate max-w-[190px]">{mp.title}</span>
                            <ExternalLink size={10} className="shrink-0 opacity-70" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Honest HF Token / Image-Gen Notice when chat image generation was requested but unconfigured */}
                  {advice.imageGenerationNote && !advice.customAiImageUrl && (
                    <div className="rounded-xl border border-purple-500/30 bg-purple-500/10 px-3.5 py-2.5 text-xs text-foreground/90 flex items-start gap-2 leading-relaxed">
                      <AlertCircle size={14} className="text-purple-400 shrink-0 mt-0.5" />
                      <span>{advice.imageGenerationNote}</span>
                    </div>
                  )}

                  {/* Dermatological / Skincare Safety Caveat */}
                  {advice.disclaimer && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-[11px] text-amber-700 dark:text-amber-200 flex items-start gap-2 leading-relaxed">
                      <ShieldCheck size={14} className="text-amber-500 shrink-0 mt-0.5" />
                      <span>{advice.disclaimer}</span>
                    </div>
                  )}
                </>
              );

              const parsedLookOptions = parseMultiOptionLooks(advice.intro, advice);

              const renderParsedLookbookCards = (optionsPayload: { preamble: string; options: ParsedLookOption[] }) => (
                <div className="space-y-3">
                  {optionsPayload.preamble && (
                    <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
                      {optionsPayload.preamble}
                    </p>
                  )}
                  <div className="grid grid-cols-1 gap-3">
                    {optionsPayload.options.map((opt) => {
                      const optionAdvice: StylingAdvice = {
                        ...advice,
                        specificTopic: opt.title,
                        top: opt.summary || opt.title,
                        intro: [opt.title, opt.summary, ...opt.details].filter(Boolean).join('\n'),
                        colorHexes: opt.colors.length > 0 ? opt.colors.map((c) => c.hex) : advice.colorHexes,
                        estimatedBudgetPkr: opt.budget || advice.estimatedBudgetPkr,
                      };
                      return (
                        <div
                          key={opt.index}
                          className="liquid-glass-subcard rounded-2xl border border-border p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-primary block">
                                Look {opt.index}
                              </span>
                              <h4 className="font-display text-lg font-bold text-foreground leading-snug">
                                {opt.title}
                              </h4>
                            </div>
                            {opt.budget && (
                              <span className="rounded-full border border-primary/30 bg-primary/12 px-2.5 py-1 text-[11px] font-semibold text-primary tabular-nums shrink-0">
                                {opt.budget}
                              </span>
                            )}
                          </div>

                          {opt.colors.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {opt.colors.map((c, cIdx) => (
                                <button
                                  key={cIdx}
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(c.hex);
                                    setCopiedId(c.hex);
                                    setTimeout(() => setCopiedId(null), 1500);
                                  }}
                                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/70 px-2 py-0.5 text-[10px] font-medium text-foreground hover:border-primary/50 transition cursor-pointer"
                                  title={`Copy palette color ${c.hex}`}
                                >
                                  <span
                                    className="h-2.5 w-2.5 rounded-full border border-black/20 shrink-0"
                                    style={{ backgroundColor: c.hex }}
                                  />
                                  <span>{c.label}</span>
                                </button>
                              ))}
                            </div>
                          )}

                          {opt.summary && (
                            <p className="text-xs sm:text-sm text-foreground/95 leading-relaxed">{opt.summary}</p>
                          )}

                          {opt.details.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-muted-foreground">
                              {opt.details.map((detail, dIdx) => (
                                <div key={dIdx} className="rounded-xl border border-border/60 bg-card/50 px-2.5 py-1.5 leading-snug">
                                  {detail}
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => handleOpenDarziFromAdvice(optionAdvice)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/75 px-3.5 py-1.5 text-xs font-semibold text-foreground hover:border-primary/50 hover:text-primary transition cursor-pointer"
                            >
                              <Scissors size={13} className="text-primary" />
                              <span>Send to Darzi Slip</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                open3dRunway(
                                  opt.colors[0]?.hex,
                                  opt.title,
                                  resolveAdviceGender(optionAdvice),
                                  [opt.summary, ...opt.details].filter(Boolean).join(' '),
                                  opt.details.join(' ')
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-full border border-primary/35 bg-primary/12 px-3.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20 transition cursor-pointer"
                            >
                              <Box size={13} className="text-primary" />
                              <span>Visualize in 3D</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );

              const renderProviderAttribution = () => null;

              const usedWardrobePieces: WardrobeItem[] = (() => {
                if (wardrobeItems.length === 0) return [];
                const byId = new Map<string, WardrobeItem>();
                if (Array.isArray(advice.usedWardrobeItemIds)) {
                  advice.usedWardrobeItemIds.forEach((id) => {
                    const found = wardrobeItems.find((w) => w.id === id);
                    if (found) byId.set(found.id, found);
                  });
                }
                if (byId.size === 0) {
                  const combined = [advice.intro, advice.top, advice.bottom, advice.footwear, advice.accessories]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                  wardrobeItems.forEach((w) => {
                    if (w.title.length >= 4 && combined.includes(w.title.toLowerCase())) {
                      byId.set(w.id, w);
                    }
                  });
                }
                return Array.from(byId.values()).slice(0, 6);
              })();

              const renderUsedWardrobeStrip = () => {
                if (usedWardrobePieces.length === 0) return null;
                return (
                  <div className="liquid-glass-subcard rounded-2xl border border-primary/25 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                        <Shirt size={12} />
                        <span>Styled From Your Digital Wardrobe</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsWardrobeOpen(true)}
                        className="text-[10px] font-semibold text-primary hover:underline cursor-pointer"
                      >
                        Open Closet
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {usedWardrobePieces.map((piece) => (
                        <button
                          key={piece.id}
                          type="button"
                          onClick={() =>
                            setActiveLightboxImage({
                              src: piece.imageDataUrl,
                              caption: `${piece.title} · From Your Digital Wardrobe`,
                            })
                          }
                          className="flex items-center gap-2 rounded-xl border border-border bg-card/85 pr-2.5 pl-1.5 py-1.5 text-left hover:border-primary/50 transition cursor-pointer"
                        >
                          <img
                            src={piece.imageDataUrl}
                            alt={piece.title}
                            className="h-10 w-10 rounded-lg object-cover border border-border/60 shrink-0"
                          />
                          <div className="min-w-0 max-w-[150px]">
                            <p className="text-[11px] font-semibold text-foreground truncate">{piece.title}</p>
                            <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                              <span
                                className="h-2 w-2 rounded-full border border-black/20 shrink-0"
                                style={{ backgroundColor: piece.colorHex }}
                              />
                              <span className="truncate">{piece.colorName}</span>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              };

              const renderDetectedContextStrip = () => {
                const ctx = advice.detectedContext;
                if (!ctx) return null;
                const parts = [ctx.modeLabel, ctx.gender, ctx.occasion, ctx.climate, ctx.budget].filter(
                  (v) => v && v.trim() && v.toLowerCase() !== 'flexible tiered pkr'
                );
                if (parts.length === 0) return null;
                return (
                  <p className="text-[11px] font-medium text-muted-foreground tracking-wide">
                    {parts.join(' · ')}
                  </p>
                );
              };

              const renderVisualAuditVerdictBlock = () => {
                const rawVerdict = advice.visualAuditVerdict;
                const cleanGreat = Array.isArray(rawVerdict?.whatWorksGreat)
                  ? rawVerdict.whatWorksGreat.map((s) => s.trim()).filter(Boolean)
                  : [];
                const cleanHoldback = Array.isArray(rawVerdict?.clashingOrHoldback)
                  ? rawVerdict.clashingOrHoldback.map((s) => s.trim()).filter(Boolean)
                  : [];
                const cleanSummary = (rawVerdict?.verdictSummary || '').trim();
                const cleanBlueprint = (rawVerdict?.darziBlueprintIfUnstitched || '').trim();
                const hasVerdictContent = Boolean(
                  cleanSummary || cleanGreat.length > 0 || cleanHoldback.length > 0 || cleanBlueprint
                );
                if (!hasVerdictContent) {
                  return null;
                }
                const verdict = {
                  verdictSummary: cleanSummary,
                  whatWorksGreat: cleanGreat,
                  clashingOrHoldback: cleanHoldback,
                  darziBlueprintIfUnstitched: cleanBlueprint,
                };
                return (
                  <div className="space-y-2.5">
                    {verdict && (
                      <div className="liquid-glass-subcard rounded-2xl border border-primary/25 p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                            <Eye size={13} />
                            <span>Stylist Visual Audit Verdict</span>
                          </span>
                        </div>
                        {verdict.verdictSummary && (
                          <p className="text-xs sm:text-sm font-medium text-foreground leading-relaxed">
                            {verdict.verdictSummary}
                          </p>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {verdict.whatWorksGreat && verdict.whatWorksGreat.length > 0 && (
                            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-3 space-y-1.5">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-500 flex items-center gap-1.5">
                                <CheckCircle2 size={13} strokeWidth={1.75} />
                                <span>What Already Works Great</span>
                              </span>
                              <ul className="space-y-1 text-xs text-foreground">
                                {verdict.whatWorksGreat.map((item, idx) => (
                                  <li key={idx} className="leading-relaxed">• {item}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {verdict.clashingOrHoldback && verdict.clashingOrHoldback.length > 0 && (
                            <div className="rounded-xl border border-amber-500/25 bg-amber-500/8 p-3 space-y-1.5">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-500 flex items-center gap-1.5">
                                <AlertTriangle size={13} strokeWidth={1.75} />
                                <span>Elements Holding the Look Back</span>
                              </span>
                              <ul className="space-y-1 text-xs text-foreground">
                                {verdict.clashingOrHoldback.map((item, idx) => (
                                  <li key={idx} className="leading-relaxed">• {item}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                        {verdict.darziBlueprintIfUnstitched && (
                          <div className="rounded-xl border border-primary/25 bg-primary/8 p-3 space-y-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                              <Scissors size={12} />
                              <span>Fabric-to-Darzi Tailoring Blueprint</span>
                            </span>
                            <p className="text-xs text-foreground leading-relaxed">
                              {verdict.darziBlueprintIfUnstitched}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              };

              const renderComparisonTableBlock = () => {
                const table = advice.comparisonTable;
                if (!table || !Array.isArray(table.headers) || !Array.isArray(table.rows) || table.rows.length === 0) {
                  return null;
                }
                return (
                  <div className="liquid-glass-subcard rounded-2xl border border-border p-4 space-y-2.5 overflow-hidden">
                    {table.title && (
                      <span className="text-[11px] font-bold uppercase tracking-wider text-primary block">
                        {table.title}
                      </span>
                    )}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-border/80 text-[10px] uppercase tracking-wider text-muted-foreground">
                            {table.headers.map((h, idx) => (
                              <th key={idx} className="py-2 px-2.5 font-bold whitespace-nowrap">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                          {table.rows.map((row, rIdx) => (
                            <tr key={rIdx} className="hover:bg-secondary/35 transition">
                              {row.map((cell, cIdx) => (
                                <td
                                  key={cIdx}
                                  className={`py-2.5 px-2.5 align-top leading-relaxed ${
                                    cIdx === 0 ? 'font-bold text-primary whitespace-nowrap' : 'text-foreground/95'
                                  }`}
                                >
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              };

              const renderCurated360OptionsBlock = () => {
                const options = advice.curatedOptions;
                if (!options || options.length === 0) return null;

                const msgKey = String(msg.id);
                const activeIdx = Math.min(selectedOptionByMsgId[msgKey] ?? 0, options.length - 1);
                const showAll = Boolean(expandAllOptionsByMsgId[msgKey]);
                const visibleOptions = showAll ? options : [options[activeIdx]];

                const buildOptionAdvice = (opt: CuratedOutfitOption): StylingAdvice => ({
                  ...advice,
                  specificTopic: opt.title,
                  top: `${opt.title} — ${opt.outfitCutAndSilhouette}`,
                  bottom: opt.outfitCutAndSilhouette,
                  footwear: opt.footwearAndSocks,
                  accessories: `${opt.accessoriesAndHardware} · Scent: ${opt.fragranceLayering}`,
                  color: opt.colorAndSkinTone,
                  colorHexes: opt.colorHexes?.length ? opt.colorHexes : advice.colorHexes,
                  fabricRecommendation: opt.seasonAndFabric,
                  darziTip: opt.darziPrecision,
                  estimatedBudgetPkr: opt.estimatedBudgetPkr,
                });

                return (
                  <div className="space-y-3.5">
                    {/* Option Selector Strip + Expand All Toggle */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-primary">
                        {options.length} Curated 360° Options
                      </span>
                      {options.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandAllOptionsByMsgId((prev) => ({
                              ...prev,
                              [msgKey]: !prev[msgKey],
                            }))
                          }
                          className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                        >
                          {showAll ? 'Focus Active Option' : `Compare All ${options.length} Options`}
                        </button>
                      )}
                    </div>

                    {/* Interactive Scannable Option Selector Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {options.map((opt, idx) => {
                        const isActive = !showAll && idx === activeIdx;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setSelectedOptionByMsgId((prev) => ({ ...prev, [msgKey]: idx }));
                              if (showAll) {
                                setExpandAllOptionsByMsgId((prev) => ({ ...prev, [msgKey]: false }));
                              }
                              triggerHaptic('light');
                            }}
                            className={`text-left rounded-2xl border p-3 transition cursor-pointer space-y-1.5 ${
                              isActive
                                ? 'border-primary bg-primary/12 shadow-sm'
                                : 'liquid-glass-subcard border-border/80 hover:border-primary/45'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-primary truncate">
                                {opt.optionLabel}
                              </span>
                              <span className="text-[10px] font-semibold text-muted-foreground tabular-nums shrink-0">
                                {opt.estimatedBudgetPkr}
                              </span>
                            </div>
                            <p className="text-xs font-bold text-foreground leading-snug line-clamp-1">
                              {opt.title}
                            </p>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] text-muted-foreground line-clamp-1">
                                {opt.vibeSummary || opt.seasonAndFabric}
                              </span>
                              {opt.colorHexes && opt.colorHexes.length > 0 && (
                                <span className="flex items-center gap-1 shrink-0">
                                  {opt.colorHexes.slice(0, 3).map((hex, hIdx) => (
                                    <span
                                      key={hIdx}
                                      className="h-2.5 w-2.5 rounded-full border border-black/20"
                                      style={{ backgroundColor: hex }}
                                    />
                                  ))}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Complete 360-Degree Breakdown Card(s) */}
                    {visibleOptions.map((opt, vIdx) => {
                      const optAdvice = buildOptionAdvice(opt);
                      const optSaved = isLookSaved(optAdvice);
                      const dimensionCandidates: Array<{ iconKey: StudioIconKey; label: string; value: string }> = [
                        { iconKey: 'shirt', label: 'Outfit Cut & Silhouette', value: opt.outfitCutAndSilhouette },
                        { iconKey: 'layers', label: 'Season & Climate Fabric', value: opt.seasonAndFabric },
                        { iconKey: 'palette', label: 'Color & Skin Tone Harmony', value: opt.colorAndSkinTone },
                        { iconKey: 'footprints', label: 'Footwear & Socks Rule', value: opt.footwearAndSocks },
                        { iconKey: 'watch', label: 'Accessories & Hardware', value: opt.accessoriesAndHardware },
                        { iconKey: 'wind', label: 'Hair Styling & Texture', value: opt.hairStyling },
                        { iconKey: 'sparkles', label: 'Beard / Facial Grooming & Skincare', value: opt.groomingOrMakeup },
                        { iconKey: 'droplets', label: 'Signature Fragrance / Attar', value: opt.fragranceLayering },
                        { iconKey: 'landmark', label: 'Posture & Etiquette', value: opt.postureAndEtiquette },
                        {
                          iconKey: 'scissors',
                          label: 'Darzi Precision & Smart Shopping',
                          value: [opt.darziPrecision, opt.smartShoppingTip].filter(Boolean).join(' · '),
                        },
                      ];
                      const dimensions = dimensionCandidates.filter((d) => d.value && d.value.trim());

                      return (
                        <div
                          key={`${opt.title}-${vIdx}`}
                          className="liquid-glass-subcard rounded-2xl border border-primary/25 p-4 space-y-3.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border/50 pb-2.5">
                            <div>
                              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-primary block">
                                {opt.optionLabel}
                              </span>
                              <h4 className="font-display text-base sm:text-lg font-bold text-foreground leading-snug">
                                {opt.title}
                              </h4>
                              {opt.vibeSummary && (
                                <p className="text-xs text-muted-foreground mt-0.5">{opt.vibeSummary}</p>
                              )}
                            </div>
                            <span className="rounded-full border border-primary/30 bg-primary/12 px-2.5 py-1 text-[11px] font-semibold text-primary tabular-nums shrink-0">
                              {opt.estimatedBudgetPkr}
                            </span>
                          </div>

                          {opt.colorHexes && opt.colorHexes.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mr-1">
                                Palette:
                              </span>
                              {opt.colorHexes.map((hex, hIdx) => (
                                <button
                                  key={hIdx}
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(hex);
                                    setCopiedId(hex);
                                    setTimeout(() => setCopiedId(null), 1500);
                                  }}
                                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/75 px-2.5 py-0.5 text-[10px] font-mono text-foreground hover:border-primary/50 transition cursor-pointer"
                                  title={`Copy ${hex}`}
                                >
                                  <span
                                    className="h-2.5 w-2.5 rounded-full border border-black/20"
                                    style={{ backgroundColor: hex }}
                                  />
                                  <span>{copiedId === hex ? 'Copied' : hex.toUpperCase()}</span>
                                </button>
                              ))}
                            </div>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {dimensions.map((dim, dIdx) => (
                              <div
                                key={dIdx}
                                className="rounded-xl border border-border/70 bg-card/60 px-3 py-2 text-xs space-y-1"
                              >
                                <span className="text-[10px] font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                                  <StudioIcon name={dim.iconKey} size={12} strokeWidth={1.75} />
                                  <span>{dim.label}</span>
                                </span>
                                <span className="text-foreground/95 leading-relaxed block">{dim.value}</span>
                              </div>
                            ))}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => handleOpenDarziFromAdvice(optAdvice)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-primary/35 bg-primary/12 px-3.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20 transition cursor-pointer"
                            >
                              <Scissors size={13} />
                              <span>Send to Darzi Slip</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                open3dRunway(
                                  opt.colorHexes?.[0] || advice.colorHexes?.[0],
                                  opt.title,
                                  resolveAdviceGender(optAdvice),
                                  opt.outfitCutAndSilhouette,
                                  opt.seasonAndFabric
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/75 px-3.5 py-1.5 text-xs font-semibold text-foreground hover:border-primary/50 hover:text-primary transition cursor-pointer"
                            >
                              <Box size={13} className="text-primary" />
                              <span>Visualize in 3D</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => toggleSaveLook(optAdvice)}
                              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                                optSaved
                                  ? 'bg-primary text-primary-foreground shadow-sm'
                                  : 'border border-border bg-secondary/75 hover:border-primary/45 text-foreground'
                              }`}
                            >
                              {optSaved ? <BookmarkCheck size={13} /> : <Bookmark size={13} />}
                              <span>{optSaved ? 'Saved' : 'Save to Lookbook'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              };

              const renderNextStepSuggestionsBlock = () => {
                const rawSugs = Array.isArray(advice.followUpSuggestions)
                  ? advice.followUpSuggestions.filter((s) => s && s.trim())
                  : [];
                const suggestions =
                  rawSugs.length >= 3
                    ? rawSugs.slice(0, 3)
                    : [
                        ...rawSugs,
                        ...(effectiveResponseType === 'chat'
                          ? ['Suggest 4 Complete Outfits for This', 'Show Budget Alternatives under PKR 10k', 'Adapt Look for Summer/Winter']
                          : ['Create Darzi Slip for Option 1', 'Show Budget Alternatives under PKR 10k', 'Adapt Look for Summer/Winter']),
                      ]
                        .filter((v, i, arr) => arr.indexOf(v) === i)
                        .slice(0, 3);

                return (
                  <div className="pt-1.5 border-t border-border/50">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground block mb-1.5">
                      Next Steps:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {suggestions.map((sug, sIdx) => (
                        <button
                          key={sIdx}
                          type="button"
                          onClick={() => handleSend(sug, advice.category)}
                          className="liquid-glass-pill rounded-full border border-border/90 bg-card/85 px-3 py-1 text-xs font-medium text-foreground hover:border-primary/60 hover:text-primary transition cursor-pointer"
                        >
                          + {sug}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              };

              // -----------------------------------------------------------
              // MODE 0: Live Camera Stylist 6-Pillar Gemini AI Report
              // -----------------------------------------------------------
              if (advice.liveCameraAnalysis) {
                const live = advice.liveCameraAnalysis;
                const liveId = live.id || String(msg.id);
                const isLiveSaved = Boolean(savedLiveAnalysisIds[liveId]);
                const isLiveSaving = savingLiveAnalysisId === liveId;
                const effGender = resolveAdviceGender(advice);

                const suitabilityStyle = (suitability: string) => {
                  if (suitability === 'Ideal Match') {
                    return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400';
                  }
                  if (suitability === 'Good with Tweaks') {
                    return 'border-amber-500/40 bg-amber-500/15 text-amber-400';
                  }
                  return 'border-rose-500/40 bg-rose-500/15 text-rose-400';
                };

                return (
                  <div
                    key={msg.id}
                    className={`liquid-glass-card animate-fade-in-up motion-reduce:animate-none rounded-3xl rounded-tl-md border border-primary/30 p-5 sm:p-6 transition space-y-5 ${
                      isUrdu ? 'font-urdu text-right leading-loose' : ''
                    }`}
                    dir={isUrdu ? 'rtl' : 'ltr'}
                  >
                    {/* Report Header + Score & Cloud Save */}
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-border/60">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary/15 border border-primary/30 text-primary">
                          <Camera size={18} strokeWidth={1.75} />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                              Live Camera Stylist AI Report
                            </span>
                            {live.overallScoreLabel && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-0.5 text-[10px] font-bold text-emerald-400">
                                <Award size={11} />
                                <span>{live.overallScoreLabel}</span>
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-foreground leading-relaxed">{live.summary}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleSaveLiveAnalysisToCloud(live)}
                          disabled={isLiveSaving || isLiveSaved}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                            isLiveSaved
                              ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                              : 'border border-border bg-secondary/75 text-foreground hover:border-primary/50 hover:text-primary'
                          } disabled:opacity-75`}
                        >
                          {isLiveSaved ? <Check size={13} /> : <Cloud size={13} className="text-primary" />}
                          <span>{isLiveSaved ? 'Saved' : isLiveSaving ? 'Saving...' : 'Save Analysis'}</span>
                        </button>

                        {!ttsUnavailable && (
                          <button
                            type="button"
                            onClick={() => handlePlayNaturalVoice(advice, msg.id)}
                            disabled={isGeneratingTts && playingAudioMsgId === msg.id}
                            className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                              playingAudioMsgId === msg.id
                                ? 'bg-primary text-primary-foreground animate-pulse'
                                : 'bg-secondary/70 text-foreground hover:bg-secondary border border-border'
                            }`}
                            title="Listen to AI analysis"
                          >
                            <Volume2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 1. Visible Clothing Items */}
                    {live.visibleClothingItems && live.visibleClothingItems.length > 0 && (
                      <section className="space-y-2.5">
                        <div className="flex items-center gap-2">
                          <Shirt size={15} className="text-primary" strokeWidth={1.75} />
                          <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                            1. Visible Clothing Items
                          </h4>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {live.visibleClothingItems.map((piece, idx) => (
                            <div
                              key={idx}
                              className="liquid-glass-subcard rounded-2xl border border-border/75 p-3.5 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-semibold text-foreground">{piece.item}</span>
                                <span className="shrink-0 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                                  {piece.category}
                                </span>
                              </div>
                              {piece.fabricGuess && (
                                <p className="text-xs text-muted-foreground">
                                  <span className="font-semibold text-foreground/85">Fabric & Texture: </span>
                                  {piece.fabricGuess}
                                </p>
                              )}
                              {piece.fitNote && (
                                <p className="text-xs text-muted-foreground leading-relaxed">
                                  <span className="font-semibold text-foreground/85">Silhouette Note: </span>
                                  {piece.fitNote}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </section>
                    )}

                    {/* 2. Outfit Colors & Combinations */}
                    {live.colorAnalysis && (
                      <section className="liquid-glass-subcard rounded-2xl border border-border/75 p-4 space-y-3">
                        <div className="flex items-center gap-2">
                          <Palette size={15} className="text-primary" strokeWidth={1.75} />
                          <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                            2. Outfit Colors &amp; Combinations
                          </h4>
                        </div>

                        {live.colorAnalysis.dominantColors && live.colorAnalysis.dominantColors.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {live.colorAnalysis.dominantColors.map((col, cIdx) => (
                              <span
                                key={cIdx}
                                className="inline-flex items-center gap-2 rounded-full border border-border bg-card/85 px-3 py-1 text-xs font-medium text-foreground"
                              >
                                <span
                                  className="h-3.5 w-3.5 rounded-full border border-white/30 shadow-xs shrink-0"
                                  style={{ backgroundColor: col.hex || '#0f766e' }}
                                />
                                <span>{col.name}</span>
                                <span className="text-[10px] font-mono text-muted-foreground">{col.hex}</span>
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          <div className="rounded-xl bg-secondary/40 border border-border/50 p-3 space-y-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-primary block">
                              Palette Harmony
                            </span>
                            <p className="text-foreground/90 leading-relaxed">
                              {live.colorAnalysis.paletteAssessment}
                            </p>
                          </div>
                          <div className="rounded-xl bg-secondary/40 border border-border/50 p-3 space-y-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-primary block">
                              Contrast &amp; Pairing
                            </span>
                            <p className="text-foreground/90 leading-relaxed">
                              {live.colorAnalysis.contrastHarmony}
                            </p>
                          </div>
                        </div>

                        {live.colorAnalysis.colorUpgradeTip && (
                          <p className="text-xs text-foreground/90 leading-relaxed border-l-2 border-primary/60 pl-3">
                            <span className="font-semibold text-primary">Color Upgrade: </span>
                            {live.colorAnalysis.colorUpgradeTip}
                          </p>
                        )}
                      </section>
                    )}

                    {/* 3. Matching Accessories */}
                    {live.matchingAccessories && live.matchingAccessories.length > 0 && (
                      <section className="space-y-2.5">
                        <div className="flex items-center gap-2">
                          <Watch size={15} className="text-primary" strokeWidth={1.75} />
                          <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                            3. Matching Accessories
                          </h4>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {live.matchingAccessories.map((acc, aIdx) => (
                            <div
                              key={aIdx}
                              className="liquid-glass-subcard rounded-2xl border border-border/75 p-3.5 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                                  {acc.category}
                                </span>
                                {acc.estimatedPkr && (
                                  <span className="text-[10px] font-semibold text-emerald-400">
                                    {acc.estimatedPkr}
                                  </span>
                                )}
                              </div>
                              <p className="text-sm font-semibold text-foreground">{acc.item}</p>
                              <p className="text-xs text-muted-foreground leading-relaxed">{acc.reason}</p>
                            </div>
                          ))}
                        </div>
                      </section>
                    )}

                    {/* 4. Fashion Styling Suggestions */}
                    {live.stylingSuggestions && live.stylingSuggestions.length > 0 && (
                      <section className="space-y-2.5">
                        <div className="flex items-center gap-2">
                          <Sparkles size={15} className="text-primary" strokeWidth={1.75} />
                          <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                            4. Fashion Styling Suggestions
                          </h4>
                        </div>
                        <div className="space-y-2">
                          {live.stylingSuggestions.map((sug, sIdx) => (
                            <div
                              key={sIdx}
                              className="liquid-glass-subcard rounded-2xl border border-border/75 p-3.5 flex items-start gap-3"
                            >
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/15 border border-primary/30 text-[11px] font-bold text-primary mt-0.5">
                                {sIdx + 1}
                              </span>
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="text-sm font-semibold text-foreground">{sug.title}</p>
                                  {sug.impact && (
                                    <span className="rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                                      {sug.impact}
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-muted-foreground leading-relaxed">{sug.detail}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </section>
                    )}

                    {/* 5. Occasion-Based Outfit Recommendations */}
                    {live.occasionRecommendations && live.occasionRecommendations.length > 0 && (
                      <section className="space-y-2.5">
                        <div className="flex items-center gap-2">
                          <Calendar size={15} className="text-primary" strokeWidth={1.75} />
                          <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                            5. Occasion-Based Suitability
                          </h4>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {live.occasionRecommendations.map((occ, oIdx) => (
                            <div
                              key={oIdx}
                              className="liquid-glass-subcard rounded-2xl border border-border/75 p-3.5 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-sm font-semibold text-foreground">{occ.occasion}</p>
                                <span
                                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${suitabilityStyle(
                                    occ.suitability
                                  )}`}
                                >
                                  {occ.suitability}
                                </span>
                              </div>
                              <p className="text-xs text-foreground/90 leading-relaxed">{occ.verdict}</p>
                              {occ.adjustmentNeeded && (
                                <p className="text-[11px] text-muted-foreground leading-relaxed">
                                  <span className="font-semibold text-primary">Tweak: </span>
                                  {occ.adjustmentNeeded}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </section>
                    )}

                    {/* 6. Alternative Outfit Ideas (Actionable Cards) */}
                    {live.alternativeOutfitIdeas && live.alternativeOutfitIdeas.length > 0 && (
                      <section className="space-y-2.5">
                        <div className="flex items-center gap-2">
                          <Layers size={15} className="text-primary" strokeWidth={1.75} />
                          <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                            6. Alternative Outfit Ideas
                          </h4>
                        </div>
                        <div className="space-y-3">
                          {live.alternativeOutfitIdeas.map((alt, idx) => {
                            const altAdvice: StylingAdvice = {
                              responseType: 'outfit_recommendation',
                              intro: alt.whyItWorks,
                              top: alt.top,
                              bottom: alt.bottom,
                              footwear: alt.footwear,
                              accessories: [alt.outerwearOrDupatta, alt.accessories].filter(Boolean).join(' · '),
                              colorHexes: alt.colorHexes || ['#0f766e'],
                              estimatedBudgetPkr: alt.estimatedBudgetPkr,
                              category: advice.category || 'festive',
                              specificTopic: alt.title,
                            };
                            const altSaved = isLookSaved(altAdvice);

                            return (
                              <div
                                key={idx}
                                className="liquid-glass-subcard rounded-2xl border border-primary/25 p-4 space-y-3"
                              >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="rounded-full bg-primary/15 border border-primary/30 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                                        {alt.styleTag || `Alternative ${idx + 1}`}
                                      </span>
                                      <span className="text-xs font-semibold text-emerald-400">
                                        {alt.estimatedBudgetPkr}
                                      </span>
                                    </div>
                                    <h5 className="text-sm font-bold text-foreground">{alt.title}</h5>
                                  </div>

                                  {alt.colorHexes && alt.colorHexes.length > 0 && (
                                    <div className="flex items-center gap-1.5">
                                      {alt.colorHexes.slice(0, 4).map((hex, hIdx) => (
                                        <span
                                          key={hIdx}
                                          className="h-4 w-4 rounded-full border border-white/30 shadow-xs"
                                          style={{ backgroundColor: hex }}
                                          title={hex}
                                        />
                                      ))}
                                    </div>
                                  )}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-foreground/90">
                                  <p>
                                    <span className="font-semibold text-primary">Top: </span>
                                    {alt.top}
                                  </p>
                                  <p>
                                    <span className="font-semibold text-primary">Bottom: </span>
                                    {alt.bottom}
                                  </p>
                                  {alt.outerwearOrDupatta && (
                                    <p>
                                      <span className="font-semibold text-primary">Layer / Dupatta: </span>
                                      {alt.outerwearOrDupatta}
                                    </p>
                                  )}
                                  <p>
                                    <span className="font-semibold text-primary">Footwear: </span>
                                    {alt.footwear}
                                  </p>
                                  <p className="sm:col-span-2">
                                    <span className="font-semibold text-primary">Accessories: </span>
                                    {alt.accessories}
                                  </p>
                                </div>

                                <p className="text-xs text-muted-foreground leading-relaxed">{alt.whyItWorks}</p>

                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenDarziFromAdvice(altAdvice)}
                                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/75 px-3 py-1 text-[11px] font-semibold text-foreground hover:border-primary/50 hover:text-primary transition cursor-pointer"
                                  >
                                    <Scissors size={12} className="text-primary" />
                                    <span>Send to Darzi Slip</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      open3dRunway(
                                        alt.colorHexes?.[0],
                                        alt.title,
                                        effGender,
                                        [alt.top, alt.bottom, alt.outerwearOrDupatta].filter(Boolean).join(' '),
                                        alt.whyItWorks
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-full border border-primary/35 bg-primary/12 px-3 py-1 text-[11px] font-semibold text-primary hover:bg-primary/20 transition cursor-pointer"
                                  >
                                    <Box size={12} className="text-primary" />
                                    <span>Visualize in 3D</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      openVirtualTryOn(
                                        liveCaptureCacheRef.current.get(liveId) || null,
                                        `ai_alt_${idx}_${alt.title.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 24)}`,
                                        live.alternativeOutfitIdeas
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/15 px-3 py-1 text-[11px] font-semibold text-primary hover:bg-primary/25 transition cursor-pointer"
                                  >
                                    <Shirt size={12} className="text-primary" />
                                    <span>Try On Photo</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => toggleSaveLook(altAdvice)}
                                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                                      altSaved
                                        ? 'bg-primary text-primary-foreground shadow-sm'
                                        : 'border border-border bg-secondary/75 text-foreground hover:border-primary/45'
                                    }`}
                                  >
                                    {altSaved ? <BookmarkCheck size={12} /> : <Bookmark size={12} />}
                                    <span>{altSaved ? 'Saved' : 'Save Look'}</span>
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    )}

                    {/* Disclaimer / Privacy Reminder */}
                    <p className="text-[11px] text-muted-foreground leading-relaxed border-t border-border/50 pt-3">
                      Focused strictly on visible attire, color harmony, fit, and accessory styling—never evaluating facial traits or health.
                    </p>

                    <QuickFeedbackBar
                      messageId={msg.id}
                      advice={advice}
                      language={language}
                      initialSentiment={
                        ratings.find((r) => String(r.messageId) === String(msg.id))?.sentiment === 'positive'
                          ? 'up'
                          : ratings.find((r) => String(r.messageId) === String(msg.id))?.sentiment === 'negative'
                          ? 'down'
                          : null
                      }
                      initialCorrection={ratings.find((r) => String(r.messageId) === String(msg.id))?.comment || ''}
                      onSubmitFeedback={handleQuickFeedback}
                    />

                    {renderNextStepSuggestionsBlock()}
                  </div>
                );
              }

              // -----------------------------------------------------------
              // MODE 1: Natural Conversation / Follow-up (responseType === 'chat')
              // -----------------------------------------------------------
              if (effectiveResponseType === 'chat') {
                return (
                  <div
                    key={msg.id}
                    className={`liquid-glass-card animate-fade-in-up motion-reduce:animate-none rounded-3xl rounded-tl-md border border-border p-5 sm:p-6 transition space-y-3.5 ${
                      isUrdu ? 'font-urdu text-right leading-loose' : ''
                    }`}
                    dir={isUrdu ? 'rtl' : 'ltr'}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/15 border border-primary/25 text-primary mt-0.5">
                          <MessageCircle size={16} />
                        </div>
                        <div className="space-y-2 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                              {parsedLookOptions ? 'Curated Lookbook Options' : 'PersonaGroom Stylist'}
                            </span>
                            {renderProviderAttribution()}
                          </div>
                          {renderDetectedContextStrip()}
                          {parsedLookOptions ? (
                            renderParsedLookbookCards(parsedLookOptions)
                          ) : (
                            <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
                              {advice.intro}
                            </p>
                          )}
                        </div>
                      </div>

                      {!ttsUnavailable && (
                        <button
                          onClick={() => handlePlayNaturalVoice(advice, msg.id)}
                          disabled={isGeneratingTts && playingAudioMsgId === msg.id}
                          className={`shrink-0 flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                            playingAudioMsgId === msg.id
                              ? 'bg-primary text-primary-foreground animate-pulse'
                              : 'bg-secondary/70 text-foreground hover:bg-secondary border border-border'
                          }`}
                          title="Listen"
                        >
                          <Volume2 size={12} />
                        </button>
                      )}
                    </div>

                    {/* Interactive Quick-Select Chips for Missing User Preferences */}
                    {advice.adaptiveIntake && advice.adaptiveIntake.missingFields.length > 0 && (
                      <div
                        className="rounded-2xl border border-primary/25 bg-secondary/45 p-3.5 space-y-3"
                        dir="ltr"
                      >
                        {advice.adaptiveIntake.missingFields.includes('gender') && (
                          <div className="space-y-1.5">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                              Gender
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {GENDER_QUICK_OPTIONS.map((opt) => {
                                const isChosen =
                                  advice.adaptiveIntake?.selectedGender === opt.id ||
                                  (!advice.adaptiveIntake?.completed && gender === opt.id);
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    disabled={Boolean(advice.adaptiveIntake?.completed) || isConsulting}
                                    onClick={() =>
                                      handleSelectAdaptiveChip(msg.id, 'gender', opt.id)
                                    }
                                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition cursor-pointer disabled:cursor-default ${
                                      isChosen
                                        ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                                        : 'border-border bg-card/85 text-foreground hover:border-primary/50 hover:text-primary'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {advice.adaptiveIntake.missingFields.includes('skinTone') && (
                          <div className="space-y-1.5">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                              Skin Tone / Undertone
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {SKIN_TONE_OPTIONS.map((opt) => {
                                const isChosen =
                                  advice.adaptiveIntake?.selectedSkinTone === opt.id ||
                                  (!advice.adaptiveIntake?.completed && skinTone === opt.id);
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    disabled={Boolean(advice.adaptiveIntake?.completed) || isConsulting}
                                    onClick={() =>
                                      handleSelectAdaptiveChip(msg.id, 'skinTone', opt.id)
                                    }
                                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition cursor-pointer disabled:cursor-default ${
                                      isChosen
                                        ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                                        : 'border-border bg-card/85 text-foreground hover:border-primary/50 hover:text-primary'
                                    }`}
                                  >
                                    <span
                                      className="h-2.5 w-2.5 rounded-full border border-black/20 shrink-0"
                                      style={{ backgroundColor: opt.swatch }}
                                    />
                                    <span>{opt.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {advice.adaptiveIntake.missingFields.includes('budgetTier') && (
                          <div className="space-y-1.5">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                              Budget (PKR)
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {BUDGET_TIER_OPTIONS.map((opt) => {
                                const isChosen =
                                  advice.adaptiveIntake?.selectedBudgetTier === opt.id ||
                                  (!advice.adaptiveIntake?.completed && budgetTier === opt.id);
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    disabled={Boolean(advice.adaptiveIntake?.completed) || isConsulting}
                                    onClick={() =>
                                      handleSelectAdaptiveChip(msg.id, 'budgetTier', opt.id)
                                    }
                                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition cursor-pointer disabled:cursor-default ${
                                      isChosen
                                        ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                                        : 'border-border bg-card/85 text-foreground hover:border-primary/50 hover:text-primary'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {advice.adaptiveIntake.missingFields.includes('styleSelection') && (
                          <div className="space-y-1.5">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                              Style Preference
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {STYLE_QUICK_OPTIONS.map((opt) => {
                                const isChosen =
                                  advice.adaptiveIntake?.selectedStyleSelection === opt.id ||
                                  (!advice.adaptiveIntake?.completed && styleSelection === opt.id);
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    disabled={Boolean(advice.adaptiveIntake?.completed) || isConsulting}
                                    onClick={() =>
                                      handleSelectAdaptiveChip(msg.id, 'styleSelection', opt.id)
                                    }
                                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition cursor-pointer disabled:cursor-default ${
                                      isChosen
                                        ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                                        : 'border-border bg-card/85 text-foreground hover:border-primary/50 hover:text-primary'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {!advice.adaptiveIntake.completed && (
                          <div className="pt-1 flex items-center justify-between gap-2">
                            <span className="text-[11px] text-muted-foreground">
                              Sidebar filters update automatically as you choose.
                            </span>
                            <button
                              type="button"
                              disabled={isConsulting}
                              onClick={() => handleSubmitAdaptiveIntake(msg.id)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-50 transition cursor-pointer shrink-0"
                            >
                              <Sparkles size={12} />
                              <span>Craft My 360° Look</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {renderComparisonTableBlock()}

                    {renderCurated360OptionsBlock()}

                    {renderUsedWardrobeStrip()}

                    {renderReferenceImagesAndSources()}

                    {advice.customAiImageUrl && (
                      <FailSafeImageCard
                        primarySrc={advice.customAiImageUrl}
                        fallbackSrc={advice.fallbackImageUrl || advice.customAiImageUrl}
                        caption={advice.customAiImageCaption || 'Clothing-Only Studio Concept'}
                        isAiGen={Boolean(advice.isAiGenerated)}
                        isGenerating={generatingImageMsgId === msg.id}
                        category={advice.category || 'festive'}
                        gender={resolveAdviceGender(advice)}
                        language={language}
                        season={season}
                        stylePreference={stylePreference}
                        onOpenLightbox={() =>
                          setActiveLightboxImage({
                            src: advice.customAiImageUrl!,
                            caption: advice.customAiImageCaption || 'Clothing-Only Studio Concept',
                            advice,
                            gender: resolveAdviceGender(advice),
                            msgId: msg.id,
                          })
                        }
                        onRegenerate={() => handleGenerateAiLook(advice, msg.id, msg.text)}
                      />
                    )}

                    {advice.wantsReferenceImages && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <a
                          href={googleImagesHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20 transition"
                        >
                          <Search size={12} />
                          <span>Search Garment References on Google Images</span>
                          <ExternalLink size={12} />
                        </a>
                      </div>
                    )}

                    {advice.followUpQuestion && (
                      <div className="rounded-xl bg-secondary/40 border border-border/60 px-3.5 py-2.5 text-xs text-foreground/90 flex items-center justify-between gap-2">
                        <span className="font-medium leading-relaxed">{advice.followUpQuestion}</span>
                      </div>
                    )}

                    {!advice.adaptiveIntake && (
                      <>
                        <QuickFeedbackBar
                          messageId={msg.id}
                          advice={advice}
                          language={language}
                          initialSentiment={
                            ratings.find((r) => String(r.messageId) === String(msg.id))?.sentiment === 'positive'
                              ? 'up'
                              : ratings.find((r) => String(r.messageId) === String(msg.id))?.sentiment === 'negative'
                              ? 'down'
                              : null
                          }
                          initialCorrection={ratings.find((r) => String(r.messageId) === String(msg.id))?.comment || ''}
                          onSubmitFeedback={handleQuickFeedback}
                        />

                        {renderNextStepSuggestionsBlock()}
                      </>
                    )}
                  </div>
                );
              }

              // -----------------------------------------------------------
              // MODE 2: Photo Feedback & Grooming Audit (responseType === 'grooming_audit')
              // -----------------------------------------------------------
              if (effectiveResponseType === 'grooming_audit') {
                const tipsList =
                  advice.groomingTips && advice.groomingTips.length > 0
                    ? advice.groomingTips
                    : advice.styleTips || [];

                return (
                  <div
                    key={msg.id}
                    className={`liquid-glass-card animate-fade-in-up motion-reduce:animate-none rounded-3xl rounded-tl-md border border-border p-5 sm:p-6 transition space-y-4 ${
                      isUrdu ? 'font-urdu text-right leading-loose' : ''
                    }`}
                    dir={isUrdu ? 'rtl' : 'ltr'}
                  >
                    <div className="flex items-start justify-between gap-3 border-b border-border/60 pb-3">
                      <div className="flex items-start gap-2.5">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 border border-primary/30 text-primary">
                          <Eye size={17} />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[10px] uppercase font-bold tracking-wider text-primary">
                              {advice.specificTopic || 'Photo & Grooming Audit'}
                            </span>
                            {renderProviderAttribution()}
                          </div>
                          {renderDetectedContextStrip()}
                          <p className="text-sm font-medium text-foreground mt-0.5 leading-relaxed whitespace-pre-wrap">
                            {advice.intro}
                          </p>
                        </div>
                      </div>

                      {!ttsUnavailable && (
                        <button
                          onClick={() => handlePlayNaturalVoice(advice, msg.id)}
                          disabled={isGeneratingTts && playingAudioMsgId === msg.id}
                          className={`shrink-0 flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                            playingAudioMsgId === msg.id
                              ? 'bg-primary text-primary-foreground shadow-sm animate-pulse'
                              : 'bg-secondary/70 text-foreground hover:bg-secondary hover:text-primary border border-border'
                          }`}
                        >
                          <Volume2 size={13} />
                          <span className="text-[11px] hidden sm:inline">Listen</span>
                        </button>
                      )}
                    </div>

                    {/* Visual Audit Verdict & Unstitched Fabric-to-Darzi Blueprint */}
                    {renderVisualAuditVerdictBlock()}

                    {/* Specific Visual Observations from Attached Photo */}
                    {advice.photoObservations && advice.photoObservations.length > 0 && (
                      <div className="rounded-xl border border-border bg-secondary/35 p-3.5 space-y-2">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-primary">
                          <Camera size={13} />
                          <span>What I Notice in Your Photo</span>
                        </div>
                        <ul className="space-y-1.5 text-xs sm:text-sm text-foreground">
                          {advice.photoObservations.map((obs, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                              <span className="leading-relaxed">{obs}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Tailored Grooming & Fit Improvements */}
                    {tipsList.length > 0 && (
                      <div className="rounded-xl border border-primary/25 bg-primary/8 p-3.5 space-y-2">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-primary">
                          <Scissors size={13} />
                          <span>Tailored Grooming & Fit Upgrades</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {tipsList.map((tip, idx) => (
                            <div
                              key={idx}
                              className="flex items-start gap-2 text-xs text-foreground bg-card/80 p-2.5 rounded-lg border border-border/60"
                            >
                              <span className="text-primary font-bold shrink-0">•</span>
                              <span className="leading-relaxed">{tip}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 3-4 Complete Upgrade Paths */}
                    {renderCurated360OptionsBlock()}

                    {/* Only render extra details if actually relevant */}
                    {(hasValid(advice.footwear) || hasValid(advice.accessories) || hasValid(advice.color)) &&
                      (!advice.curatedOptions || advice.curatedOptions.length === 0) && (
                      <div className="space-y-2 text-xs sm:text-sm">
                        {hasValid(advice.footwear) && (
                          <div>
                            <strong className="text-primary font-semibold">{t.footwear}:</strong>{' '}
                            <span className="text-foreground">{advice.footwear}</span>
                          </div>
                        )}
                        {hasValid(advice.accessories) && (
                          <div>
                            <strong className="text-primary font-semibold">Grooming / Accents:</strong>{' '}
                            <span className="text-foreground">{advice.accessories}</span>
                          </div>
                        )}
                        {hasValid(advice.color) && (
                          <div>
                            <strong className="text-primary font-semibold">Color Balance:</strong>{' '}
                            <span className="text-foreground">{advice.color}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {renderUsedWardrobeStrip()}

                    {renderReferenceImagesAndSources()}

                    {advice.wantsReferenceImages && (
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={googleImagesHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20 transition"
                        >
                          <Search size={12} />
                          <span>View Real Reference Outfits on Google Images</span>
                          <ExternalLink size={12} />
                        </a>
                      </div>
                    )}

                    {advice.followUpQuestion && (
                      <div className="rounded-xl bg-secondary/40 border border-border/60 px-3.5 py-2.5 text-xs text-foreground font-medium leading-relaxed">
                        {advice.followUpQuestion}
                      </div>
                    )}

                    <QuickFeedbackBar
                      messageId={msg.id}
                      advice={advice}
                      language={language}
                      initialSentiment={
                        ratings.find((r) => String(r.messageId) === String(msg.id))?.sentiment === 'positive'
                          ? 'up'
                          : ratings.find((r) => String(r.messageId) === String(msg.id))?.sentiment === 'negative'
                          ? 'down'
                          : null
                      }
                      initialCorrection={ratings.find((r) => String(r.messageId) === String(msg.id))?.comment || ''}
                      onSubmitFeedback={handleQuickFeedback}
                    />

                    {renderNextStepSuggestionsBlock()}
                  </div>
                );
              }

              // -----------------------------------------------------------
              // MODE 3: Scannable Editorial Lookbook Card (responseType === 'outfit_recommendation')
              // -----------------------------------------------------------
              const isSaved = isLookSaved(advice);
              const catObj = CATEGORIES.find((c) => c.id === advice.category);

              return (
                <div
                  key={msg.id}
                  className={`liquid-glass-card animate-fade-in-up motion-reduce:animate-none rounded-3xl rounded-tl-md border border-border p-5 sm:p-6 transition space-y-4 ${
                    isUrdu ? 'font-urdu text-right leading-loose' : ''
                  }`}
                  dir={isUrdu ? 'rtl' : 'ltr'}
                >
                  {msg.error && (
                    <div className="rounded-xl bg-secondary/50 px-3.5 py-1.5 text-[11px] text-muted-foreground border border-border/80 flex items-center justify-between">
                      <span>{msg.error}</span>
                      <span className="text-[10px] opacity-70">Studio Style Archive</span>
                    </div>
                  )}

                  {/* Lookbook Header Bar + Budget Tag + Audio Trigger */}
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-3.5">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 border border-primary/25 text-primary">
                        <StudioIcon name={catObj?.iconKey || 'sparkles'} size={17} strokeWidth={1.75} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] uppercase font-bold tracking-[0.14em] text-primary">
                            {catObj?.label || 'Lookbook Ensemble'}
                          </span>
                          {advice.estimatedBudgetPkr && (
                            <span className="rounded-full border border-primary/30 bg-primary/12 px-2.5 py-0.5 text-[11px] font-semibold text-primary tabular-nums">
                              Est. {advice.estimatedBudgetPkr}
                            </span>
                          )}
                        </div>
                        <h3 className="font-display text-lg sm:text-xl font-bold text-foreground leading-snug mt-0.5">
                          {advice.specificTopic || 'Curated Pakistani Couture Look'}
                        </h3>
                        {renderDetectedContextStrip()}
                      </div>
                    </div>

                    {!ttsUnavailable && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => handlePlayNaturalVoice(advice, msg.id)}
                          disabled={isGeneratingTts && playingAudioMsgId === msg.id}
                          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                            playingAudioMsgId === msg.id
                              ? 'bg-primary text-primary-foreground shadow-sm animate-pulse'
                              : 'bg-secondary/70 text-foreground hover:bg-secondary hover:text-primary border border-border'
                          }`}
                          title="Listen Advice"
                          aria-label="Listen Advice"
                        >
                          {isGeneratingTts && playingAudioMsgId === msg.id ? (
                            <>
                              <RefreshCw size={13} className="animate-spin text-primary" />
                              <span className="text-[11px]">Loading...</span>
                            </>
                          ) : playingAudioMsgId === msg.id ? (
                            <>
                              <Volume2 size={13} className="animate-bounce text-primary-foreground" />
                              <span className="text-[11px]">Playing</span>
                            </>
                          ) : (
                            <>
                              <Volume2 size={13} className="text-primary" />
                              <span className="text-[11px]">Listen</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Lead Stylist Commentary */}
                  {parsedLookOptions && (!advice.curatedOptions || advice.curatedOptions.length === 0) ? (
                    renderParsedLookbookCards(parsedLookOptions)
                  ) : (
                    <p className="text-sm font-medium text-foreground/95 leading-relaxed whitespace-pre-wrap">
                      {advice.intro}
                    </p>
                  )}

                  {/* Multi-Day Wedding / Fabric Comparison Table when applicable */}
                  {renderComparisonTableBlock()}

                  {/* Structured 3-4 Curated 360-Degree Options */}
                  {advice.curatedOptions && advice.curatedOptions.length > 0 ? (
                    renderCurated360OptionsBlock()
                  ) : (
                    <>
                      {/* Color Palette Badges Bar */}
                      {advice.colorHexes && advice.colorHexes.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground mr-1">
                              Palette:
                            </span>
                            {advice.colorHexes.map((hex, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(hex);
                                  setCopiedId(hex);
                                  setTimeout(() => setCopiedId(null), 1500);
                                }}
                                title={`Copy ${hex}`}
                                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/65 px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-primary/50 transition cursor-pointer font-mono"
                              >
                                <span
                                  className="h-3 w-3 rounded-full border border-black/20 shrink-0"
                                  style={{ backgroundColor: hex }}
                                />
                                <span>{copiedId === hex ? 'Copied' : hex.toUpperCase()}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Scannable Piece-by-Piece Lookbook Spec Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {hasValid(advice.top) && (
                          <div className="liquid-glass-subcard rounded-2xl border border-border/80 p-3.5 text-xs sm:text-sm">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-primary block mb-1">
                              {t.topWear}
                            </span>
                            <span className="text-foreground leading-relaxed block">{advice.top}</span>
                          </div>
                        )}

                        {hasValid(advice.bottom) && (
                          <div className="liquid-glass-subcard rounded-2xl border border-border/80 p-3.5 text-xs sm:text-sm">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-primary block mb-1">
                              {t.bottomWear}
                            </span>
                            <span className="text-foreground leading-relaxed block">{advice.bottom}</span>
                          </div>
                        )}

                        {hasValid(advice.footwear) && (
                          <div className="liquid-glass-subcard rounded-2xl border border-border/80 p-3.5 text-xs sm:text-sm">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-primary block mb-1">
                              {t.footwear}
                            </span>
                            <span className="text-foreground leading-relaxed block">{advice.footwear}</span>
                          </div>
                        )}

                        {hasValid(advice.accessories) && (
                          <div className="liquid-glass-subcard rounded-2xl border border-border/80 p-3.5 text-xs sm:text-sm">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-primary block mb-1">
                              {resolveAdviceGender(advice) === 'women' ? t.jewelryAccessories : t.accessories}
                            </span>
                            <span className="text-foreground leading-relaxed block">{advice.accessories}</span>
                          </div>
                        )}

                        {hasValid(advice.fabricRecommendation) && (
                          <div className="liquid-glass-subcard rounded-2xl border border-border/80 p-3.5 text-xs sm:text-sm">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-primary block mb-1">
                              {t.fabricLabel}
                            </span>
                            <span className="text-foreground leading-relaxed block">{advice.fabricRecommendation}</span>
                          </div>
                        )}

                        {hasValid(advice.darziTip) && (
                          <div className="liquid-glass-subcard rounded-2xl border border-border/80 p-3.5 text-xs sm:text-sm">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-primary block mb-1">
                              {t.darziCut}
                            </span>
                            <span className="text-foreground leading-relaxed block">{advice.darziTip}</span>
                          </div>
                        )}

                        {hasValid(advice.color) && (
                          <div className="liquid-glass-subcard sm:col-span-2 rounded-2xl border border-border/80 p-3.5 text-xs sm:text-sm">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-primary block mb-1">
                              {t.colorLogic}
                            </span>
                            <span className="text-foreground leading-relaxed block">{advice.color}</span>
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  {/* Used Digital Wardrobe Snapshot Strip */}
                  {renderUsedWardrobeStrip()}

                  {/* Real Reference Pictures & Google Search Grounding Sources */}
                  {renderReferenceImagesAndSources()}

                  {/* Render Custom AI Concept ONLY if user explicitly generated it */}
                  {advice.customAiImageUrl && (
                    <FailSafeImageCard
                      primarySrc={advice.customAiImageUrl}
                      fallbackSrc={advice.fallbackImageUrl || advice.customAiImageUrl}
                      caption={advice.customAiImageCaption || `Custom AI Concept · ${stylePreference.toUpperCase()} Ensemble`}
                      isAiGen={Boolean(advice.isAiGenerated !== false)}
                      isGenerating={generatingImageMsgId === msg.id}
                      category={advice.category || 'festive'}
                      gender={gender}
                      language={language}
                      season={season}
                      stylePreference={stylePreference}
                      onOpenLightbox={() =>
                        setActiveLightboxImage({
                          src: advice.customAiImageUrl!,
                          caption: advice.customAiImageCaption || `Custom AI Concept · ${stylePreference.toUpperCase()} Ensemble`,
                          advice,
                          gender,
                          msgId: msg.id,
                        })
                      }
                      onRegenerate={() => handleGenerateAiLook(advice, msg.id, msg.text)}
                    />
                  )}

                  {/* Quick Lookbook Action Bar (Darzi Slip, 3D Runway, Save, Shops, Visual, Copy) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border/60">
                    <div className="flex flex-wrap items-center gap-2">
                      {(advice.top || advice.bottom || advice.darziTip) && (
                        <button
                          type="button"
                          onClick={() => handleOpenDarziFromAdvice(advice)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-primary/35 bg-primary/12 px-3.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20 transition cursor-pointer"
                        >
                          <Scissors size={14} />
                          <span>Send to Darzi Slip</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          open3dRunway(
                            advice.colorHexes?.[0],
                            advice.specificTopic || advice.top || 'Bespoke Pakistani Couture',
                            resolveAdviceGender(advice),
                            [advice.top, advice.bottom, advice.darziTip].filter(Boolean).join(' '),
                            advice.fabricRecommendation
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/75 px-3.5 py-1.5 text-xs font-semibold text-foreground hover:border-primary/50 hover:text-primary transition cursor-pointer"
                      >
                        <Box size={14} className="text-primary" />
                        <span>Visualize in 3D</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleSaveLook(advice)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                          isSaved
                            ? 'bg-primary text-primary-foreground shadow-sm'
                            : 'border border-border bg-secondary/75 hover:border-primary/45 text-foreground'
                        }`}
                      >
                        {isSaved ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
                        <span>{isSaved ? t.saved : t.saveLook}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleFindPlacesForAdvice(advice, msg.id)}
                        disabled={findingPlacesMsgId === msg.id}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/75 px-3.5 py-1.5 text-xs font-semibold text-foreground hover:border-primary/45 hover:text-primary transition disabled:opacity-50 cursor-pointer"
                      >
                        <MapPin size={13} className={findingPlacesMsgId === msg.id ? 'animate-spin text-primary' : 'text-primary'} />
                        <span>{findingPlacesMsgId === msg.id ? 'Finding...' : 'Find Shops'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleGenerateAiLook(advice, msg.id, msg.text)}
                        disabled={generatingImageMsgId === msg.id}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/75 px-3.5 py-1.5 text-xs font-semibold text-foreground hover:border-primary/40 hover:bg-secondary transition disabled:opacity-50 cursor-pointer"
                      >
                        <Wand2 size={13} className={generatingImageMsgId === msg.id ? 'animate-spin text-primary' : 'text-primary'} />
                        <span>{generatingImageMsgId === msg.id ? 'Generating...' : 'AI Concept'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyText(advice, msg.id)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/75 px-3.5 py-1.5 text-xs font-semibold text-foreground hover:bg-secondary transition cursor-pointer"
                      >
                        {copiedId === msg.id ? (
                          <Check size={14} className="text-emerald-500" />
                        ) : (
                          <Share2 size={14} />
                        )}
                        <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>

                    <a
                      href={googleImagesHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                    >
                      <span>Reference Photos</span>
                      <ExternalLink size={11} />
                    </a>
                  </div>

                  {/* Quick Feedback & Self-Adaptation Bar (Consistent across all modes) */}
                  <QuickFeedbackBar
                    messageId={msg.id}
                    advice={advice}
                    language={language}
                    initialSentiment={
                      ratings.find((r) => String(r.messageId) === String(msg.id))?.sentiment === 'positive'
                        ? 'up'
                        : ratings.find((r) => String(r.messageId) === String(msg.id))?.sentiment === 'negative'
                        ? 'down'
                        : null
                    }
                    initialCorrection={ratings.find((r) => String(r.messageId) === String(msg.id))?.comment || ''}
                    onSubmitFeedback={handleQuickFeedback}
                  />

                  {/* User Rating & Continuous Learning Feedback Card */}
                  <AdviceRatingCard
                    messageId={msg.id}
                    advice={advice}
                    language={language}
                    stylePreference={stylePreference}
                    existingRating={ratings.find((r) => String(r.messageId) === String(msg.id))}
                    onSaveRating={handleSaveRating}
                  />

                  {/* Smart Conversational Follow-up Question */}
                  {advice.followUpQuestion && (
                    <div className="rounded-xl bg-secondary/40 border border-border/60 px-3.5 py-2.5 text-xs text-foreground font-medium leading-relaxed">
                      {advice.followUpQuestion}
                    </div>
                  )}

                  {/* Quick Follow-up Suggestions */}
                  {renderNextStepSuggestionsBlock()}
                </div>
              );
            })}

            {/* Loading Indicator */}
            {isConsulting && (
              <div className="liquid-glass-card animate-fade-in-up motion-reduce:animate-none flex items-center gap-2.5 rounded-3xl rounded-tl-md border border-border px-5 py-4 text-sm text-muted-foreground">
                <RefreshCw className="h-4 w-4 animate-spin text-primary" />
                <span>{consultingStatusText}</span>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>
        </div>

        {/* Unified Zero-Overlap Bottom Glass Dock (Row 1 = Wardrobe Strip, Row 2 = Chat Capsule) */}
        <div className="liquid-glass-dock shrink-0 z-20 border-t border-border/50 px-3 pb-3 pt-2.5 md:px-10 md:pb-4">
          <div className="mx-auto max-w-3xl space-y-2.5">
            {/* Attached Photo Preview Strip (Up to 4 Images with Remove & Replace) */}
            {attachedImages.length > 0 && (
              <div className="flex flex-wrap items-center gap-2.5 px-1">
                {attachedImages.map((imgItem, idx) => (
                  <div key={imgItem.id} className="group relative inline-block">
                    <div
                      onClick={() =>
                        setActiveLightboxImage({
                          src: imgItem.dataUrl,
                          caption: imgItem.name || `Attached photo ${idx + 1}`,
                        })
                      }
                      className="liquid-glass-card overflow-hidden rounded-2xl border border-border shadow-sm cursor-pointer hover:border-primary/60 transition"
                    >
                      <img src={imgItem.dataUrl} alt={imgItem.name || 'Uploaded outfit preview'} className="h-14 w-14 sm:h-16 sm:w-16 object-cover" />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setReplacingImageIdx(idx);
                        replaceFileInputRef.current?.click();
                      }}
                      className="absolute -bottom-1.5 -left-1.5 rounded-full bg-secondary border border-border p-1 text-foreground hover:text-primary shadow transition cursor-pointer"
                      title="Replace this image"
                      aria-label="Replace image"
                    >
                      <RotateCcw size={11} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setAttachedImages((prev) => prev.filter((item) => item.id !== imgItem.id))}
                      className="absolute -right-1.5 -top-1.5 rounded-full bg-foreground p-1 text-background hover:opacity-80 shadow transition cursor-pointer"
                      title="Remove this image"
                      aria-label="Remove image"
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))}

                {attachedImages.length < MAX_CHAT_IMAGES && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="liquid-glass-pill h-14 w-14 sm:h-16 sm:w-16 rounded-2xl border border-dashed border-border hover:border-primary/60 text-muted-foreground hover:text-primary flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition cursor-pointer"
                    title="Add another photo (up to 4)"
                  >
                    <Paperclip size={14} />
                    <span>+ {attachedImages.length}/{MAX_CHAT_IMAGES}</span>
                  </button>
                )}

                {attachedImages.length >= MAX_CHAT_IMAGES && (
                  <span className="liquid-glass-pill rounded-full border border-border px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                    {attachedImages.length}/{MAX_CHAT_IMAGES} photos
                  </span>
                )}
              </div>
            )}

            {/* Floating Liquid Glass Capsule Bar */}
            <div className="liquid-glass-capsule flex items-center gap-1.5 sm:gap-2 rounded-[28px] border border-border p-1.5 sm:p-2">
              {/* Hidden multi-file input (up to 4 JPG/PNG/WEBP images) */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                hidden
                onChange={async (e) => {
                  const files = e.target.files;
                  if (files && files.length > 0) {
                    const { attachments, errors } = await processImageFiles(files, attachedImages.length, false);
                    if (attachments.length > 0) {
                      setAttachedImages((prev) => [...prev, ...attachments].slice(0, MAX_CHAT_IMAGES));
                    }
                    if (errors.length > 0) {
                      setToastMessage(errors[0]);
                      setTimeout(() => setToastMessage(null), 4000);
                    }
                  }
                  e.target.value = '';
                }}
              />

              {/* Hidden single-file input for replacing a specific thumbnail */}
              <input
                ref={replaceFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                onChange={async (e) => {
                  const files = e.target.files;
                  const targetIdx = replacingImageIdx;
                  setReplacingImageIdx(null);
                  if (files && files.length > 0 && targetIdx !== null) {
                    const { attachments, errors } = await processImageFiles(files, 0, true);
                    if (attachments.length > 0) {
                      setAttachedImages((prev) =>
                        prev.map((item, idx) => (idx === targetIdx ? attachments[0] : item))
                      );
                    }
                    if (errors.length > 0) {
                      setToastMessage(errors[0]);
                      setTimeout(() => setToastMessage(null), 4000);
                    }
                  }
                  e.target.value = '';
                }}
              />

              {/* Attach Photo Button */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={attachedImages.length >= MAX_CHAT_IMAGES}
                className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary/80 hover:text-primary disabled:opacity-40 transition cursor-pointer"
                title={`${t.attachPhoto} (max ${MAX_CHAT_IMAGES})`}
                aria-label={t.attachPhoto}
              >
                <Paperclip size={18} />
                {attachedImages.length > 0 && (
                  <span className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[9px] font-bold text-primary-foreground tabular-nums">
                    {attachedImages.length}
                  </span>
                )}
              </button>

              {/* Voice Input Mic Button */}
              <button
                type="button"
                onClick={handleVoiceInput}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition cursor-pointer ${
                  isListening
                    ? 'bg-primary text-primary-foreground animate-pulse'
                    : 'text-muted-foreground hover:bg-secondary/80 hover:text-primary'
                }`}
                title={t.voiceListen}
                aria-label={t.voiceListen}
              >
                {isListening ? <MicOff size={18} /> : <Mic size={18} />}
              </button>

              {/* Expanding Text Area */}
              <textarea
                value={inputPrompt}
                onChange={(e) => setInputPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                rows={1}
                placeholder={t.inputPlaceholder}
                className="max-h-32 min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2.5 text-sm leading-5 outline-none placeholder:text-muted-foreground"
              />

              {/* Primary Consult Capsule CTA */}
              <button
                type="button"
                onClick={() => handleSend()}
                disabled={isConsulting || (!inputPrompt.trim() && attachedImages.length === 0)}
                className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-gradient-brand px-4 sm:px-5 text-xs font-semibold text-primary-foreground shadow-sm transition hover:opacity-92 disabled:opacity-40 cursor-pointer"
              >
                <Send size={14} />
                <span>Consult</span>
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Modals */}
      <LookbookModal
        isOpen={isLookbookOpen}
        onClose={() => setIsLookbookOpen(false)}
        savedLooks={savedLooks}
        onRemoveLook={(id) => {
          setSavedLooks((prev) => prev.filter((l) => l.id !== id));
          if (activeUserId) {
            deleteLookFromFirestore(activeUserId, id);
          }
        }}
        language={language}
        onOpenDarziSlip={(look) => {
          setActiveDarziLook(look);
          setIsDarziOpen(true);
        }}
        onOpenLightbox={(look) => {
          const fallback = resolveLookImage(look.advice, look.gender);
          setActiveLightboxImage({
            src: look.advice.customAiImageUrl || fallback.src,
            caption: look.advice.customAiImageUrl
              ? `AI Bespoke Visual · ${look.title}`
              : look.title || fallback.caption,
            advice: look.advice,
            gender: look.gender,
          });
        }}
      />

      <DigitalWardrobeModal
        isOpen={isWardrobeOpen}
        onClose={() => setIsWardrobeOpen(false)}
        items={wardrobeItems}
        onSaveItem={handleSaveWardrobeItem}
        onDeleteItem={handleDeleteWardrobeItem}
        onStyleItem={handleStyleWardrobeItem}
        onStyleFromWardrobe={handleStyleFromWardrobe}
        onInspectPhoto={(src, caption) => setActiveLightboxImage({ src, caption })}
        language={language}
        gender={gender}
        activeUserId={activeUserId}
      />

      <DarziSpecModal
        isOpen={isDarziOpen}
        onClose={() => setIsDarziOpen(false)}
        look={activeDarziLook}
        language={language}
      />

      <ColorStudioModal
        isOpen={isColorStudioOpen}
        onClose={() => setIsColorStudioOpen(false)}
        language={language}
        gender={gender}
        onApplyPaletteToChat={(prompt) => handleSend(prompt, 'color')}
      />

      <BudgetPlannerModal
        isOpen={isBudgetPlannerOpen}
        onClose={() => setIsBudgetPlannerOpen(false)}
        language={language}
        gender={gender}
        onApplyBudgetToChat={(prompt) => handleSend(prompt, 'budget')}
      />

      <StylistMemoryModal
        isOpen={isStylistMemoryOpen}
        onClose={() => setIsStylistMemoryOpen(false)}
        profile={learningProfile}
        ratings={ratings}
        language={language}
        onResetMemory={handleResetStylistMemory}
      />

      {/* Image Lightbox Full View Modal */}
      {activeLightboxImage && (
        <ImageLightboxModal
          isOpen={Boolean(activeLightboxImage)}
          onClose={() => setActiveLightboxImage(null)}
          imageSrc={activeLightboxImage.src}
          imageCaption={activeLightboxImage.caption}
          advice={activeLightboxImage.advice}
          gender={activeLightboxImage.gender}
          language={language}
          onGenerateAiVariation={
            activeLightboxImage.advice && activeLightboxImage.msgId
              ? () => handleGenerateAiLook(activeLightboxImage.advice!, activeLightboxImage.msgId!)
              : undefined
          }
          isGeneratingAi={generatingImageMsgId === activeLightboxImage.msgId}
        />
      )}

      {/* 1. Three.js 3D Fashion Runway Studio Modal */}
      <ThreeFashionRunwayModal
        isOpen={is3dRunwayOpen}
        onClose={() => {
          setIs3dRunwayOpen(false);
          setRunwayLookContext(null);
        }}
        gender={runwayLookContext?.gender || (gender === 'auto' ? 'men' : gender)}
        stylePreference={stylePreference}
        activeColorHex={runwayLookContext?.colorHex || savedLooks[0]?.advice?.colorHexes?.[0] || '#0f766e'}
        lookTitle={runwayLookContext?.title || savedLooks[0]?.title || 'Bespoke Pakistani Couture'}
        garmentHint={runwayLookContext?.garmentHint}
        fabricHint={runwayLookContext?.fabricHint}
      />

      {/* 2. Multi-Turn Gemini Chatbot with Google Search Grounding */}
      <GeminiChatbotModal
        isOpen={isGeminiChatbotOpen}
        onClose={() => setIsGeminiChatbotOpen(false)}
        language={language}
        gender={gender}
        stylePreference={stylePreference}
        ageGroup={ageGroup}
      />

      {/* 3. Text Prompt Create & Edit Image Studio (gemini-nano-banana-2.1) */}
      <ImageStudioModal
        isOpen={isImageStudioOpen}
        onClose={() => setIsImageStudioOpen(false)}
        gender={gender}
        stylePreference={stylePreference}
        onApplyImageToLook={(img) => {
          const attachment = normalizeDataUrlToAttachment(img, 'studio-concept.png');
          setAttachedImages((prev) => [...prev, attachment].slice(0, MAX_CHAT_IMAGES));
        }}
      />

      {/* 4. Real-Time Voice Conversation (gemini-3.8-live) */}
      <LiveVoiceModal
        isOpen={isLiveVoiceOpen}
        onClose={() => setIsLiveVoiceOpen(false)}
        gender={gender}
        language={language}
      />

      {/* 4b. Live Camera Stylist (Browser MediaDevices API) */}
      <LiveCameraStylistModal
        isOpen={isLiveCameraOpen}
        onClose={() => setIsLiveCameraOpen(false)}
        language={language}
        onAttachPhoto={(dataUrl) => {
          const attachment = normalizeDataUrlToAttachment(dataUrl, 'live-camera-outfit.jpg');
          setAttachedImages((prev) => [...prev, attachment].slice(0, MAX_CHAT_IMAGES));
          setToastMessage('Captured photo attached — tap Consult when ready');
          setTimeout(() => setToastMessage(null), 3500);
        }}
        onAnalyzePhoto={(dataUrl) => {
          handleRunLiveCameraAnalysis(dataUrl);
        }}
        onTryOnPhoto={(dataUrl) => {
          openVirtualTryOn(dataUrl);
        }}
      />

      {/* 4c. HTML5 Canvas Virtual Outfit Try-On Studio */}
      <VirtualTryOnModal
        isOpen={isTryOnOpen}
        onClose={() => setIsTryOnOpen(false)}
        language={language}
        gender={gender}
        initialPhotoDataUrl={tryOnInitialPhoto}
        initialOutfitId={tryOnInitialOutfitId}
        wardrobeItems={wardrobeItems}
        liveAiAlternatives={tryOnAiAlternatives}
        savedTryOnLooks={savedTryOnLooks}
        onSaveTryOnLook={handleSaveTryOnLook}
        onDeleteTryOnLook={handleDeleteTryOnLook}
        onOpenCameraForPhoto={() => setIsLiveCameraOpen(true)}
        onOpenDarziFromOutfit={(outfitAdvice, outfitTitle, outfitGender) => {
          setActiveDarziLook({
            title: `${outfitTitle} · Tailor Specification`,
            advice: outfitAdvice,
            gender: outfitGender,
          });
          setIsDarziOpen(true);
        }}
        onOpen3dFromOutfit={(colorHex, title, outfitGender, garmentHint, fabricHint) => {
          open3dRunway(colorHex, title, outfitGender, garmentHint, fabricHint);
        }}
      />

      {/* 5. Firebase Auth & Account Profile Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => {
          setIsAuthModalOpen(false);
          setAuthContextNotice(null);
        }}
        isCompulsory={false}
        initialTab={authModalTab}
        contextNotice={authContextNotice}
      />
    </div>
  );
}
