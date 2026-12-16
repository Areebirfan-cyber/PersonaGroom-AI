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
  Season,
  AdviceRating,
  UserLearningProfile,
  UserStyleMemory,
  UploadedImageAttachment,
  WardrobeItem,
  CuratedOutfitOption,
  LiveCameraOutfitAnalysis,
  LiveAreaWeatherInfo,
} from './types';
import {
  SKIN_TONE_OPTIONS,
  BUDGET_TIER_OPTIONS,
  getSkinToneLabel,
  getBudgetTierLabel,
  getStyleSelectionLabel,
  detectPromptLanguage,
  extractProfileUpdatesFromPrompt,
  extractProfileFromPrompt,
} from './utils/adaptiveProfile';
import {
  parseAndStripStylingAdviceAgentState,
  ParsedAgentState,
  stripAgentStateTags,
} from './utils/agentState';
import {
  CATEGORIES,
  AGE_GROUPS,
  STYLE_PREFERENCES,
  UI_TRANSLATIONS,
  detectCategory,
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
import {
  DarziSlipData,
  buildDarziSlipFromAdvice,
} from './utils/darziBlueprint';
import { ColorStudioModal } from './components/ColorStudioModal';
import { BudgetPlannerModal } from './components/BudgetPlannerModal';
import { AdviceRatingCard } from './components/AdviceRatingCard';
import { QuickFeedbackBar } from './components/QuickFeedbackBar';
import { ImageLightboxModal } from './components/ImageLightboxModal';
import { ThreeFashionRunwayModal } from './components/ThreeFashionRunwayModal';
import { GeminiChatbotModal } from './components/GeminiChatbotModal';
import { LiveVoiceModal } from './components/LiveVoiceModal';
import { LiveCameraStylistModal } from './components/LiveCameraStylistModal';
import { UnifiedTryOnModal, TryOnOutfitPrefill } from './components/UnifiedTryOnModal';
import { AuthModal } from './components/AuthModal';
import { LandingPage, AuthIntentTab } from './components/LandingPage';
import {
  executeConsultStreamWithFailover,
  executeDarziSlipAnalysis,
  executeLiveCameraAnalysisWithFailover,
  sanitizeFriendlyErrorMessage,
} from './services/chatFailover';
import { generateImageWithFailover, renderStudioGarmentIllustration } from './services/freeImageGen';
import {
  detectCityInPrompt,
  shouldAutoDetectLocation,
  fetchAreaWeather,
  fetchColorHarmony,
  getCachedAreaAndWeatherSync,
  convertBudgetTextToPKRSync,
} from './services/fashionApis';
import {
  detectPakistaniCitySilently,
  getCachedBeautyFactsSync,
  getCachedSkinToneColorSchemeSync,
  searchNearbyPakistaniPlaces,
  shouldQueryOpenBeautyFacts,
} from './services/groomingApis';
import { OutfitVisualCardImage } from './components/OutfitVisualCardImage';
import { StreamingMarkdown } from './components/StreamingMarkdown';
import {
  speakNaturalAudio,
  stopAllSpeech,
  getSelectedVoiceGender,
  setSelectedVoiceGender,
  subscribeVoiceGender,
  VoiceGender,
} from './utils/speechEngine';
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
} from './lib/firestoreData';
import { MAX_CHAT_MESSAGE_LENGTH, sanitizeInput } from './lib/security';
import {
  Mic,
  MicOff,
  Paperclip,
  Send,
  Volume2,
  VolumeX,
  Square,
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
  AlertTriangle,
  ArrowUpRight,
  Shirt,
  Info,
  CheckCircle2,
  Watch,
  Layers,
  Calendar,
  Award,
  Cloud,
  LogOut,
  ChevronDown,
  ChevronUp,
  ShoppingBag,
  User,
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
      setStyleTips(null);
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

  const isUr = isRtlLanguage(language);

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
            <span className="text-sm font-medium text-muted-foreground tracking-wide">
              Loading Style Visual...
            </span>
          </div>
        )}

        <img
          src={currentSrc}
          alt={caption}
          referrerPolicy="no-referrer"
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

        <div className="pointer-events-none absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition duration-200 flex items-center justify-center gap-2 z-20">
          <span className="rounded-full bg-black/75 px-3 py-1.5 text-sm font-semibold text-white backdrop-blur-md flex items-center gap-1.5 shadow-lg">
            <Maximize2 size={13} /> Click for Full View & Zoom
          </span>
        </div>

        {isAiGen && (
          <div className="pointer-events-none absolute top-2.5 left-2.5 rounded-full bg-primary/95 text-primary-foreground px-2.5 py-1 text-sm font-bold tracking-wide backdrop-blur-md shadow-md flex items-center gap-1.5 border border-white/20 z-20">
            <Sparkles size={11} className="text-amber-300" />
            <span>Bespoke Studio Look</span>
          </div>
        )}

        {isGenerating && (
          <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-md flex flex-col items-center justify-center gap-2.5 p-4 text-center z-30">
            <RefreshCw size={26} className="animate-spin text-primary" />
            <span className="text-sm font-bold text-white tracking-wide">
              Crafting your look...
            </span>
          </div>
        )}

        <figcaption className="bg-secondary/90 px-3.5 py-2 text-sm uppercase tracking-wider text-muted-foreground flex items-center justify-between">
          <span className="font-semibold text-foreground flex items-center gap-1 truncate max-w-[70%]">
            {caption}
          </span>
          <span className="text-sm text-primary flex items-center gap-1 shrink-0 font-medium">
            <Maximize2 size={11} /> Full Screen
          </span>
        </figcaption>
      </figure>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-sm">
        <button
          type="button"
          onClick={onRegenerate}
          disabled={isGenerating}
          className="flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline transition disabled:opacity-50 cursor-pointer"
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
          className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 cursor-pointer"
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
            <span className="text-sm font-bold uppercase tracking-wider text-primary group-hover:underline">
              Style Tips
            </span>
            <span className="rounded-md bg-primary/12 border border-primary/25 px-1.5 py-0.5 text-sm font-semibold uppercase tracking-wide text-primary">
              {CATEGORIES.find((c) => c.id === category)?.label || category}
            </span>
          </button>

          <button
            type="button"
            onClick={() => fetchCulturalTips(true)}
            disabled={isLoadingTips}
            title="Refresh Cultural Style Tips"
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-sm font-medium text-muted-foreground hover:text-primary hover:bg-secondary/70 transition disabled:opacity-50 cursor-pointer"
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
                <p className="text-sm font-medium text-muted-foreground leading-relaxed">
                  {styleTips.culturalNote}
                </p>
              )}
              <ul className="space-y-1 text-sm text-foreground/95">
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

const RTL_LANGUAGES = new Set<Language>([
  'ur',
  'punjabi',
  'sindhi',
  'pashto',
  'balochi',
  'saraiki',
  'hindko',
  'kashmiri',
  'brahui',
  'shina',
  'balti',
]);

const isRtlLanguage = (lang?: Language | null): boolean =>
  Boolean(lang && RTL_LANGUAGES.has(lang));

const SIDEBAR_LANGUAGE_OPTIONS: Array<{ id: Language; label: string; shortLabel: string }> = [
  { id: 'roman', label: 'Roman Urdu | رومن اردو', shortLabel: 'Roman Urdu' },
  { id: 'ur', label: 'Urdu | اردو', shortLabel: 'اردو' },
  { id: 'en', label: 'English | انگریزی', shortLabel: 'English' },
  { id: 'en_ur', label: 'English + Urdu | دونوں زبانیں', shortLabel: 'Eng + اردو' },
  { id: 'punjabi', label: 'Punjabi | پنجابی', shortLabel: 'پنجابی' },
  { id: 'sindhi', label: 'Sindhi | سنڌي', shortLabel: 'سنڌي' },
  { id: 'pashto', label: 'Pashto | پښتو', shortLabel: 'پښتو' },
  { id: 'balochi', label: 'Balochi | بلوچی', shortLabel: 'بلوچی' },
  { id: 'saraiki', label: 'Saraiki | سرائیکی', shortLabel: 'سرائیکی' },
  { id: 'hindko', label: 'Hindko | ہندکو', shortLabel: 'ہندکو' },
  { id: 'kashmiri', label: 'Kashmiri | کشمیری', shortLabel: 'کشمیری' },
  { id: 'brahui', label: 'Brahui | براہوئی', shortLabel: 'براہوئی' },
  { id: 'shina', label: 'Shina | شینا', shortLabel: 'شینا' },
  { id: 'balti', label: 'Balti | بلتی', shortLabel: 'بلتی' },
];

const getLanguageDisplayName = (lang: Language): string => {
  const found = SIDEBAR_LANGUAGE_OPTIONS.find((l) => l.id === lang);
  if (found) return found.shortLabel;
  if (lang === 'hi') return 'हिन्दी';
  return 'English';
};

const getSeasonMeta = (
  s: Season
): { label: string; iconKey: StudioIconKey } => {
  switch (s) {
    case 'summer':
      return { label: 'Summer', iconKey: 'sun' };
    case 'winter':
      return { label: 'Winter', iconKey: 'snowflake' };
    case 'monsoon':
      return { label: 'Monsoon', iconKey: 'cloud_rain' };
    case 'festive':
      return { label: 'Festive', iconKey: 'sparkles' };
    default:
      return { label: 'All Seasons', iconKey: 'sparkles' };
  }
};

const KNOWN_LOOK_PALETTES: Array<{ pattern: RegExp; hex: string; label: string }> = [
  { pattern: /\boff[\s-]*white\b/i, hex: '#F3EAD8', label: 'Off-White' },
  { pattern: /\bivory|cream|champagne\b/i, hex: '#F5EFE0', label: 'Cream' },
  { pattern: /\bcrisp white|white\b/i, hex: '#F8FAFC', label: 'Crisp White' },
  { pattern: /\bnavy|midnight blue\b/i, hex: '#1E3A8A', label: 'Navy Blue' },
  { pattern: /\broyal blue|cobalt\b/i, hex: '#1D4ED8', label: 'Royal Blue' },
  { pattern: /\bsky blue|light blue|ice blue|powder blue\b/i, hex: '#7DD3FC', label: 'Sky Blue' },
  { pattern: /\bteal|turquoise|firozi\b/i, hex: '#0D9488', label: 'Teal' },
  { pattern: /\bolive|mehendi|mehndi green\b/i, hex: '#556B2F', label: 'Olive Green' },
  { pattern: /\bemerald|bottle green\b/i, hex: '#0F766E', label: 'Emerald Green' },
  { pattern: /\bforest green|dark green|hunter green\b/i, hex: '#064E3B', label: 'Dark Green' },
  { pattern: /\bsage|pistachio|mint\b/i, hex: '#6EE7B7', label: 'Mint Green' },
  { pattern: /\bmaroon|oxblood|wine\b/i, hex: '#7F1D1D', label: 'Maroon' },
  { pattern: /\bburgundy\b/i, hex: '#6B1D2F', label: 'Burgundy' },
  { pattern: /\bcrimson|red|laal\b/i, hex: '#B91C1C', label: 'Crimson Red' },
  { pattern: /\brust|terracotta|burnt orange|copper\b/i, hex: '#B45309', label: 'Rust Orange' },
  { pattern: /\bmustard|haldi|yellow\b/i, hex: '#CA8A04', label: 'Mustard' },
  { pattern: /\bgold|tilla|zari|champagne gold|amber\b/i, hex: '#D4AF37', label: 'Light Gold' },
  { pattern: /\bpeach|coral\b/i, hex: '#FDBA74', label: 'Peach' },
  { pattern: /\bblush|baby pink|light pink\b/i, hex: '#F472B6', label: 'Blush Pink' },
  { pattern: /\brose|magenta|ruby|hot pink\b/i, hex: '#BE123C', label: 'Rose Pink' },
  { pattern: /\bplum|purple|aubergine|violet\b/i, hex: '#581C87', label: 'Plum' },
  { pattern: /\blavender|lilac\b/i, hex: '#A78BFA', label: 'Lavender' },
  { pattern: /\bcharcoal|slate|graphite|dark grey|dark gray\b/i, hex: '#334155', label: 'Charcoal Grey' },
  { pattern: /\bgrey|gray|silver\b/i, hex: '#94A3B8', label: 'Light Grey' },
  { pattern: /\bblack|jet|onyx|obsidian\b/i, hex: '#18181B', label: 'Jet Black' },
  { pattern: /\bbrown|chocolate|coffee|espresso\b/i, hex: '#6B4423', label: 'Chocolate Brown' },
  { pattern: /\bbeige|sand|camel|khaki|fawn|taupe\b/i, hex: '#C2A88B', label: 'Sand Beige' },
];

function parseHexToRgb(hex: string): [number, number, number] | null {
  const clean = (hex || '').trim().replace(/^#/, '');
  if (!/^[0-9A-Fa-f]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function getSimpleColorNameForHex(hex: string, contextText = ''): string {
  const rgb = parseHexToRgb(hex);
  if (!rgb) return 'Classic Tone';

  let bestLabel = 'Classic Tone';
  let bestScore = Infinity;

  for (const entry of KNOWN_LOOK_PALETTES) {
    const entryRgb = parseHexToRgb(entry.hex);
    if (!entryRgb) continue;
    const dist =
      Math.pow(rgb[0] - entryRgb[0], 2) +
      Math.pow(rgb[1] - entryRgb[1], 2) +
      Math.pow(rgb[2] - entryRgb[2], 2);
    const mentionedBoost = contextText && entry.pattern.test(contextText) ? 0.65 : 1;
    const score = dist * mentionedBoost;
    if (score < bestScore) {
      bestScore = score;
      bestLabel = entry.label;
    }
  }
  return bestLabel;
}

function resolveVisualColorSwatches(
  textSources: Array<string | undefined>,
  hexList?: string[]
): Array<{ hex: string; name: string }> {
  const combinedText = textSources.filter(Boolean).join(' ');
  const swatches: Array<{ hex: string; name: string }> = [];
  const seenNames = new Set<string>();

  if (Array.isArray(hexList)) {
    for (const rawHex of hexList) {
      if (swatches.length >= 4) break;
      const cleanHex = String(rawHex || '').trim();
      if (!/^#[0-9A-Fa-f]{6}$/.test(cleanHex)) continue;
      const name = getSimpleColorNameForHex(cleanHex, combinedText);
      const key = name.toLowerCase();
      if (!seenNames.has(key)) {
        seenNames.add(key);
        swatches.push({ hex: cleanHex.toUpperCase(), name });
      }
    }
  }

  if (swatches.length < 4 && combinedText.trim()) {
    for (const entry of KNOWN_LOOK_PALETTES) {
      if (swatches.length >= 4) break;
      if (entry.pattern.test(combinedText)) {
        const key = entry.label.toLowerCase();
        if (!seenNames.has(key)) {
          seenNames.add(key);
          swatches.push({ hex: entry.hex, name: entry.label });
        }
      }
    }
  }

  if (swatches.length === 1) {
    const first = swatches[0].name.toLowerCase();
    const pair =
      first.includes('white') || first.includes('cream') || first.includes('beige')
        ? { hex: '#1E3A5F', name: 'Navy Blue' }
        : { hex: '#F5F1E6', name: 'Off-White' };
    swatches.push(pair);
  }

  return swatches.slice(0, 4);
}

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
    /(?:^|\n)\s*(?:#{1,4}\s*)?(?:\*\*)?(?:(?:Option|Look|Style|Outfit|آپشن|لباس|سوٹ)\s*(?:#|No\.?\s*)?([1-9A-D])(?:\s*[:\-–—]|\*\*)|([1-9])[.)]\s+(?:\*\*)?([^*\n]{4,80})(?:\*\*)?)/gi;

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

    const matchedPalettes = resolveVisualColorSwatches(
      [`${m.rawTitle} ${sectionText}`],
      baseAdvice.colorHexes
    ).map((s) => ({ hex: s.hex, label: s.name }));

    const titleParts = m.rawTitle.split(/[:–—-]/);
    const cleanHeading =
      titleParts.length > 1 && /^(option|look|style|outfit|آپشن|لباس|سوٹ|\d+)/i.test(titleParts[0].trim())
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

function detectChatThemeCommand(prompt: string): Theme | null {
  const raw = (prompt || '').trim();
  if (!raw || raw.length > 90) return null;
  const lower = raw.toLowerCase();

  const mentionsThemeWord =
    /\b(theme|themes|mode|ui|interface|background|screen|app|color\s*mode|th[ei]m)\b/i.test(lower) ||
    /(تھیم|موڈ|اسکرین|رنگ\s*بدل)/.test(raw);
  const hasStylingNoun =
    /\b(kurta|shirt|shalwar|kameez|suit|dress|outfit|lehenga|sherwani|shoe|shoes|pant|jeans|skin|face\s*wash|cream|acne|makeup|hair|beard|color\s*match)\b/i.test(
      lower
    );
  if (hasStylingNoun && !mentionsThemeWord) return null;

  const isStandaloneShortTheme =
    /^(?:please\s+|plz\s+|pls\s+|kindly\s+)?(?:switch\s+to|change\s+(?:to|theme\s+to)?|set\s+(?:to|theme\s+to)?|enable|make\s+it|turn\s+on|use|karo|kardo|kar\s*do|laga\s*do|lagao)?\s*(dark|night|black|light|day|white|emerald|green|ڈارک|لائٹ|ایمرالڈ)\s*(?:mode|theme|ui|تھیم|موڈ)?(?:\s*(?:karo|kardo|kar\s*do|kar\s*dein|karein|laga\s*do|lagao|please|plz))?[.!?]*$/i.test(
      raw
    );
  if (!mentionsThemeWord && !isStandaloneShortTheme) return null;

  if (/\b(emerald|green|sabz)\b/i.test(lower) || /ایمرالڈ|سبز/.test(raw)) return 'emerald';
  if (/\b(dark|night|black)\b/i.test(lower) || /ڈارک|اندھیرا/.test(raw)) return 'dark';
  if (/\b(light|day|white|bright)\b/i.test(lower) || /لائٹ|روشن|سفید/.test(raw)) return 'light';
  return null;
}

export default function App() {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem('persona_theme') || localStorage.getItem('personagroom_theme');
      if (saved === 'light' || saved === 'dark' || saved === 'emerald') {
        return saved;
      }
      return 'light';
    } catch {
      return 'light';
    }
  });
  const [language, setLanguage] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('persona_lang');
      return (saved as Language) || 'en';
    } catch {
      return 'en';
    }
  });
  const [gender, setGender] = useState<Gender>(null);
  const [ageGroup, setAgeGroup] = useState<AgeGroup>(null);
  useEffect(() => {
    try {
      localStorage.removeItem('persona_api_key');
    } catch {
      // ignore
    }
  }, []);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [styleSelection, setStyleSelection] = useState<StyleSelection>(null);
  const stylePreference: StylePreference =
    !styleSelection || styleSelection === 'auto' ? 'traditional' : styleSelection;

  const [skinTone, setSkinTone] = useState<SkinToneId>(null);

  const [budgetTier, setBudgetTier] = useState<BudgetTierId>(null);

  const [season, setSeason] = useState<Season>(null);

  useEffect(() => {
    try {
      if (season) {
        localStorage.setItem('personagroom_season', season);
      } else {
        localStorage.removeItem('personagroom_season');
      }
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
      if (gender) {
        localStorage.setItem('persona_gender_v2', gender);
      } else {
        localStorage.removeItem('persona_gender_v2');
      }
    } catch (e) {
      console.error(e);
    }
  }, [gender]);

  useEffect(() => {
    try {
      if (ageGroup) {
        localStorage.setItem('persona_age_v2', ageGroup);
      } else {
        localStorage.removeItem('persona_age_v2');
      }
    } catch (e) {
      console.error(e);
    }
  }, [ageGroup]);

  const [openSidebarSection, setOpenSidebarSection] = useState<string | null>(null);
  const [selectedOptionByMsgId, setSelectedOptionByMsgId] = useState<Record<string, number>>({});
  const [selectedRecommendedItemByMsgId, setSelectedRecommendedItemByMsgId] = useState<Record<string, number>>({});
  const [expandAllOptionsByMsgId, setExpandAllOptionsByMsgId] = useState<Record<string, boolean>>({});
  const [expandedMoreToolsByMsgId, setExpandedMoreToolsByMsgId] = useState<Record<string, boolean>>({});
  const [inputPrompt, setInputPrompt] = useState<string>('');
  const [attachedImages, setAttachedImages] = useState<UploadedImageAttachment[]>([]);
  const [replacingImageIdx, setReplacingImageIdx] = useState<number | null>(null);
  const [isConsulting, setIsConsulting] = useState<boolean>(false);
  const [isStreamingResponseActive, setIsStreamingResponseActive] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [activeSpeechIndex, setActiveSpeechIndex] = useState<number | null>(null);
  const [detectedArea, setDetectedArea] = useState<string | null>(null);
  const [colorNamesByHex, setColorNamesByHex] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    detectPakistaniCitySilently()
      .then((loc) => {
        if (cancelled || !loc?.city) return;
        setDetectedArea((prev) => prev || loc.city);
        fetchAreaWeather(loc.city).catch(() => null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const [messages, setMessages] = useState<ChatMessage[]>([]);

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
    stopAllSpeech();
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      } catch {}
      audioRef.current = null;
    }
    setPlayingAudioMsgId(null);
    setIsGeneratingTts(false);
    if (speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.stop();
      } catch {}
      speechRecognitionRef.current = null;
    }
    setIsListening(false);
    setMessages([]);
    setInputPrompt('');
    setAttachedImages([]);
    setGender(null);
    setAgeGroup(null);
    setSkinTone(null);
    setBudgetTier(null);
    setStyleSelection(null);
    setSeason(null);
    setOpenSidebarSection(null);
    setDarziSlipData(null);
    setDarziAnalyzeError(null);
    setAutoRunwayContext(null);
    setDetectedHeaderGender(null);
    try {
      localStorage.removeItem('persona_chat_history');
      localStorage.removeItem('persona_gender_v2');
      localStorage.removeItem('persona_age_v2');
      localStorage.removeItem('personagroom_skin_tone_v2');
      localStorage.removeItem('personagroom_budget_tier_v2');
      localStorage.removeItem('personagroom_style_selection_v2');
      localStorage.removeItem('personagroom_style_preference');
      localStorage.removeItem('personagroom_season');
    } catch {
      // ignore storage errors
    }
    if (activeUserId) {
      saveChatSessionToFirestore(activeUserId, []);
    }
    setToastMessage('Chat history and session filters reset.');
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
  const [darziSlipData, setDarziSlipData] = useState<DarziSlipData | null>(null);
  const [isAnalyzingDarziPrompt, setIsAnalyzingDarziPrompt] = useState(false);
  const [darziAnalyzeError, setDarziAnalyzeError] = useState<string | null>(null);
  const [isColorStudioOpen, setIsColorStudioOpen] = useState(false);
  const [isBudgetPlannerOpen, setIsBudgetPlannerOpen] = useState(false);
  const [sharedVoiceGender, setSharedVoiceGender] = useState<VoiceGender>(getSelectedVoiceGender());
  const [hasManualVoiceChoice, setHasManualVoiceChoice] = useState(false);

  useEffect(() => {
    return subscribeVoiceGender((g) => setSharedVoiceGender(g));
  }, []);

  // Studio Feature Modal States
  const [is3dRunwayOpen, setIs3dRunwayOpen] = useState(false);
  const [runwayLookContext, setRunwayLookContext] = useState<{
    colorHex?: string;
    secondaryColorHex?: string;
    title?: string;
    gender?: Gender;
    garmentHint?: string;
    fabricHint?: string;
  } | null>(null);
  const [autoRunwayContext, setAutoRunwayContext] = useState<{
    colorHex?: string;
    secondaryColorHex?: string;
    title?: string;
    gender?: Gender;
    garmentHint?: string;
    fabricHint?: string;
  } | null>(null);
  const [detectedHeaderGender, setDetectedHeaderGender] = useState<'Men' | 'Women' | 'Kids' | 'Unisex' | null>(null);
  const [isGeminiChatbotOpen, setIsGeminiChatbotOpen] = useState(false);
  const [isLiveVoiceOpen, setIsLiveVoiceOpen] = useState(false);
  const [isLiveCameraOpen, setIsLiveCameraOpen] = useState(false);
  const [isUnifiedTryOnOpen, setIsUnifiedTryOnOpen] = useState(false);
  const [tryOnPrefill, setTryOnPrefill] = useState<TryOnOutfitPrefill | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<AuthIntentTab>('signin');
  const [authContextNotice, setAuthContextNotice] = useState<string | null>(null);
  const [pendingLandingPrompt, setPendingLandingPrompt] = useState<string | null>(null);
  const [savingLiveAnalysisId, setSavingLiveAnalysisId] = useState<string | null>(null);
  const [savedLiveAnalysisIds, setSavedLiveAnalysisIds] = useState<Record<string, boolean>>({});
  const [consultingStatusText, setConsultingStatusText] = useState<string>(
    'Crafting your look...'
  );
  const [isCooldownActive, setIsCooldownActive] = useState<boolean>(false);
  const cooldownTimerRef = useRef<number | null>(null);
  const lastChatSendAtRef = useRef<number>(0);
  const consultInFlightRef = useRef<boolean>(false);
  const liveCaptureCacheRef = useRef<Map<string, string>>(new Map());

  const open3dRunway = (
    colorHex?: string,
    title?: string,
    lookGender?: Gender,
    garmentHint?: string,
    fabricHint?: string,
    secondaryColorHex?: string
  ) => {
    setRunwayLookContext(
      colorHex || secondaryColorHex || title || lookGender || garmentHint || fabricHint
        ? { colorHex, secondaryColorHex, title, gender: lookGender, garmentHint, fabricHint }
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
    isPasswordRecovery,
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
      stopAllActiveAudio();
      stopVoiceInput();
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

    // 1. Restore UI display preferences (keep the 6 profile filters unselected on initial load)
    fetchUserProfileFromFirestore(activeUserId)
      .then((prof) => {
        if (prof) {
          if (prof.theme && prof.theme !== theme) setTheme(prof.theme);
          if (prof.language && prof.language !== language) setLanguage(prof.language);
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
      stopAllSpeech();
      if (speechRecognitionRef.current) {
        try {
          speechRecognitionRef.current.stop();
        } catch {}
        speechRecognitionRef.current = null;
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
  const basePromptBeforeVoiceRef = useRef<string>('');
  const sentViaVoiceRef = useRef<boolean>(false);
  const playNaturalVoiceRef = useRef<
    ((advice: StylingAdvice, msgId: string | number, langOverride?: Language) => void) | null
  >(null);

  const isUrdu = isRtlLanguage(language);
  const t = UI_TRANSLATIONS[language] || UI_TRANSLATIONS.en;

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

  useEffect(() => {
    try {
      if (styleSelection && styleSelection !== 'auto') {
        localStorage.setItem('personagroom_style_selection_v2', styleSelection);
        localStorage.setItem('personagroom_style_preference', styleSelection);
      } else {
        localStorage.removeItem('personagroom_style_selection_v2');
        localStorage.removeItem('personagroom_style_preference');
      }
    } catch (e) {
      console.error(e);
    }
  }, [styleSelection]);

  useEffect(() => {
    try {
      if (skinTone) {
        localStorage.setItem('personagroom_skin_tone_v2', skinTone);
      } else {
        localStorage.removeItem('personagroom_skin_tone_v2');
      }
    } catch (e) {
      console.error(e);
    }
  }, [skinTone]);

  useEffect(() => {
    try {
      if (budgetTier) {
        localStorage.setItem('personagroom_budget_tier_v2', budgetTier);
      } else {
        localStorage.removeItem('personagroom_budget_tier_v2');
      }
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

      const isGroomingQuery = Boolean(
        advice.recommendedItems &&
          advice.recommendedItems.length > 0 &&
          (!advice.curatedOptions || advice.curatedOptions.length === 0)
      );

      let resolvedCity =
        advice.liveWeather?.area ||
        advice.detectedContext?.area ||
        advice.uiState?.detectedArea ||
        detectedArea ||
        '';
      if (!resolvedCity) {
        const autoCity = await detectPakistaniCitySilently().catch(() => null);
        if (autoCity?.city) {
          resolvedCity = autoCity.city;
          setDetectedArea(autoCity.city);
        }
      }
      const targetCity = resolvedCity || 'Lahore';

      const query =
        advice.marketLocations ||
        advice.recommendedItems?.[0]?.mapsQuery ||
        advice.recommendedItems?.[0]?.whereToBuy ||
        advice.curatedOptions?.[0]?.mapsQuery ||
        advice.englishOutfitQuery ||
        advice.specificTopic ||
        advice.top ||
        (isGroomingQuery ? 'pharmacy cosmetics' : 'clothing market boutique tailor');

      // Primary Free Zero-Key API: OpenStreetMap Nominatim Nearby Pakistani Shops
      const nominatimPlaces = await searchNearbyPakistaniPlaces({
        query,
        city: targetCity,
        isGrooming: isGroomingQuery,
      }).catch(() => []);

      if (nominatimPlaces.length > 0) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId && m.advice
              ? { ...m, advice: { ...m.advice, mapsSources: nominatimPlaces } }
              : m
          )
        );
        hapticsService.trigger('light');
        return;
      }

      const resp = await fetch('/api/agent/places', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, city: targetCity, gender: gender || 'men', userLocation }),
      });
      const data = await resp.json().catch(() => ({}));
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
        const mapsSearchQuery = `${query} ${targetCity} Pakistan`;
        const directUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsSearchQuery)}`;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId && m.advice
              ? {
                  ...m,
                  advice: {
                    ...m.advice,
                    mapsSources: [{ title: `Search Google Maps: ${mapsSearchQuery.slice(0, 55)}`, url: directUrl }],
                  },
                }
              : m
          )
        );
      }
    } catch {
      setToastMessage('قریبی دکانیں لوڈ نہیں ہو سکیں، براہِ کرم دوبارہ کوشش کریں | Unable to load nearby shops right now.');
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
        ? `میری الماری میں موجود "${item.title}" (${item.colorName}, ${item.fabric}) کے ساتھ پورا لباس بنائیں اور آسان لفظوں میں بتائیں کہ اس کے ساتھ کون سے جوتے اور کپڑے اچھے لگیں گے۔`
        : language === 'hi'
        ? `मेरी अलमारी में मौजूद "${item.title}" (${item.colorName}, ${item.fabric}) के साथ पूरा आउटफिट बनाएं और आसान शब्दों में बताएं कि इसके साथ कौन से जूते और कपड़े अच्छे लगेंगे।`
        : language === 'roman'
        ? `Meri almari mein maujood "${item.title}" (${item.colorName}, ${item.fabric}) ke sath ek poora aur asaan outfit banayein, aur batayein ke is ke sath kaun se joote aur doosre kapray ache lagenge.`
        : `Suggest a complete, easy outfit around "${item.title}" (${item.colorName}, ${item.fabric}) from my wardrobe. Use other clothes I already own if possible, and suggest matching shoes and simple grooming tips.`;

    handleSend(promptText, undefined, {
      inlineImages: item.imageDataUrl ? [item.imageDataUrl] : undefined,
      forceWardrobePriority: true,
      skipClarification: true,
    });
  };

  const handleStyleFromWardrobe = () => {
    setIsWardrobeOpen(false);
    setUseWardrobeMode(true);
    const activeSeasonWordUr = !season || season === 'auto' ? 'موجودہ' : season;
    const activeSeasonWordHi = !season || season === 'auto' ? 'मौजूदा' : season;
    const activeSeasonWordRoman = !season || season === 'auto' ? 'aaj ke' : season;
    const activeSeasonWordEn = !season || season === 'auto' ? 'current' : season;
    const promptText =
      isRtlLanguage(language)
        ? `میری الماری میں موجود کپڑوں کو ملا کر ${activeSeasonWordUr} موسم کے مطابق ایک آسان اور اچھا لباس تجویز کریں۔`
        : language === 'hi'
        ? `मेरी अलमारी के कपड़ों को मिलाकर ${activeSeasonWordHi} मौसम के हिसाब से एक आसान और बढ़िया आउटफिट बताएं।`
        : language === 'roman'
        ? `Meri almari mein jo kapray aur joote hain, un ko mila kar ${activeSeasonWordRoman} mausam ke mutabiq ek acha aur asaan outfit batayein.`
        : `Mix and match clothes from my wardrobe to suggest an easy, neat outfit for ${activeSeasonWordEn} weather.`;

    handleSend(promptText, undefined, { forceWardrobePriority: true, skipClarification: true });
  };

  const isOutfitInWardrobe = (title: string): boolean => {
    const norm = title.trim().toLowerCase();
    if (!norm) return false;
    return wardrobeItems.some((w) => w.title.trim().toLowerCase() === norm);
  };

  const handleSaveOutfitToWardrobe = async (payload: {
    title: string;
    cutOrSpec?: string;
    fabric?: string;
    colorText?: string;
    colorHexes?: string[];
    footwear?: string;
    accessories?: string;
    occasion?: string;
    adviceContext?: StylingAdvice;
  }) => {
    const cleanTitle = (payload.title || 'Curated Outfit').trim();
    if (isOutfitInWardrobe(cleanTitle)) {
      setToastMessage(`"${cleanTitle}" is already in your Digital Wardrobe`);
      setTimeout(() => setToastMessage(null), 2400);
      return;
    }

    const swatches = resolveVisualColorSwatches(
      [payload.colorText, cleanTitle, payload.cutOrSpec],
      payload.colorHexes
    );
    const primaryHex = swatches[0]?.hex || payload.colorHexes?.[0] || '#0F4C3A';
    const primaryColorName = swatches[0]?.name || payload.colorText?.split(/[,.·]/)[0]?.trim() || 'Classic Neutral';

    let previewDataUrl = '';
    try {
      const rawPng = renderStudioGarmentIllustration(cleanTitle, {
        gender: payload.adviceContext ? resolveAdviceGender(payload.adviceContext) : gender,
        stylePreference,
        advice: payload.adviceContext,
      });
      if (rawPng.length <= 340000) {
        previewDataUrl = rawPng;
      } else {
        previewDataUrl = await compressDataUrlForFirestore(rawPng);
      }
    } catch {
      previewDataUrl = '';
    }

    const notesParts = [
      payload.cutOrSpec,
      payload.footwear ? `Footwear: ${payload.footwear}` : '',
      payload.accessories ? `Accents: ${payload.accessories}` : '',
    ].filter(Boolean);

    const newItem: WardrobeItem = {
      id: `ward_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId: activeUserId || 'local',
      title: cleanTitle.slice(0, 120),
      category: 'top',
      colorName: primaryColorName.slice(0, 60),
      colorHex: /^#[0-9A-Fa-f]{6}$/.test(primaryHex) ? primaryHex.toUpperCase() : '#0F4C3A',
      fabric: (payload.fabric || 'Cotton / Silk Blend').split('·')[0].trim().slice(0, 80),
      seasons: [!season || season === 'auto' ? 'festive' : season],
      occasions: [payload.occasion || 'Casual'],
      notes: notesParts.join(' · ').slice(0, 400),
      imageDataUrl: previewDataUrl,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await handleSaveWardrobeItem(newItem);
  };

  const applyAgentStateToStudio = (
    agentState: ParsedAgentState | null | undefined,
    opts?: {
      sourcePrompt?: string;
      adviceData?: StylingAdvice;
      overrideLanguage?: Language;
      overrideGender?: Gender;
      overrideSkinTone?: SkinToneId;
      overrideBudgetTier?: BudgetTierId;
      overrideStyleSelection?: StyleSelection;
      overrideSeason?: Season;
    }
  ) => {
    const promptLang = opts?.sourcePrompt ? detectPromptLanguage(opts.sourcePrompt, language) : null;

    if (!opts?.overrideLanguage) {
      if (agentState?.hasExplicitSyncLanguage && agentState.language) {
        setLanguage(agentState.language);
      } else if (promptLang?.confident && promptLang.language === 'roman') {
        setLanguage('roman');
      } else if (agentState?.language) {
        setLanguage(agentState.language);
      } else if (promptLang?.confident) {
        setLanguage(promptLang.language);
      }
    }

    if (!opts?.overrideGender && agentState?.gender) {
      if (agentState.gender === 'kids') {
        setDetectedHeaderGender('Kids');
        setGender('unisex');
      } else {
        setDetectedHeaderGender(
          agentState.gender === 'women'
            ? 'Women'
            : agentState.gender === 'men'
            ? 'Men'
            : 'Unisex'
        );
        setGender(agentState.gender);
      }
    } else if (agentState?.genderLabel) {
      setDetectedHeaderGender(agentState.genderLabel);
    }

    if (agentState?.ageGroup) {
      setAgeGroup(agentState.ageGroup);
    }

    if (!opts?.overrideSkinTone && agentState?.skinTone) {
      setSkinTone(agentState.skinTone);
    }

    if (!opts?.overrideBudgetTier && agentState?.budgetTier) {
      setBudgetTier(agentState.budgetTier);
    }

    if (!opts?.overrideStyleSelection && agentState?.styleSelection) {
      setStyleSelection(agentState.styleSelection);
    } else if (!opts?.overrideStyleSelection && agentState?.occasion) {
      const occ = agentState.occasion.toLowerCase();
      if (occ.includes('casual')) setStyleSelection('minimalist');
      else if (occ.includes('formal')) setStyleSelection('luxury');
      else if (occ.includes('party')) setStyleSelection('fusion');
      else if (occ.includes('wedding') || occ.includes('festive')) setStyleSelection('traditional');
    }

    if (!opts?.overrideSeason && agentState?.season) {
      setSeason(agentState.season);
    }

    // 3D Runway Auto-Sync when runway garment / fabric / colors are provided
    if (agentState?.runway) {
      const r = agentState.runway;
      if (r.garment || r.fabric || r.primaryColor || r.secondaryColor || r.title) {
        const resolvedGender =
          r.gender ||
          (agentState.gender === 'women'
            ? 'women'
            : agentState.gender === 'men'
            ? 'men'
            : undefined);
        setAutoRunwayContext({
          colorHex: r.primaryColor,
          secondaryColorHex: r.secondaryColor || r.primaryColor,
          title: r.title,
          gender: resolvedGender,
          garmentHint: r.garment,
          fabricHint: r.fabric,
        });
        if (r.primaryColor && (!r.secondaryColor || r.secondaryColor === r.primaryColor)) {
          const targetPrimary = r.primaryColor;
          fetchColorHarmony(targetPrimary)
            .then((harmony) => {
              if (harmony.secondaryHex && harmony.secondaryHex !== targetPrimary) {
                setAutoRunwayContext((prev) =>
                  prev && prev.colorHex === targetPrimary
                    ? { ...prev, secondaryColorHex: harmony.secondaryHex }
                    : prev
                );
              }
            })
            .catch(() => {});
        }
      }
    }

    // Darzi Slip Auto-Sync ONLY when darzi_slip.status === 'populated'
    if (agentState?.darzi_slip?.status === 'populated') {
      const slipFromState = agentState.darzi_slip;
      if (opts?.adviceData) {
        const built = buildDarziSlipFromAdvice(opts.adviceData, {
          sourcePrompt: opts.sourcePrompt,
          gender:
            agentState.gender === 'women'
              ? 'women'
              : agentState.gender === 'men'
              ? 'men'
              : opts.adviceData.detectedContext?.gender,
        });
        setDarziSlipData({
          ...built,
          outfitTitle: slipFromState.outfitTitle || built.outfitTitle,
          fabricAndQuantity: slipFromState.fabricAndQuantity || built.fabricAndQuantity,
          collarOrNeckline: slipFromState.collarOrNeckline || built.collarOrNeckline,
          damanAndPatti: slipFromState.damanAndPatti || built.damanAndPatti,
          sleevesAndCuffs: slipFromState.sleevesAndCuffs || built.sleevesAndCuffs,
          bottomCut: slipFromState.bottomCut || built.bottomCut,
          fitPreference: slipFromState.fitPreference || built.fitPreference,
          tailorNotes: slipFromState.tailorNotes || built.tailorNotes,
          clothCareTip: slipFromState.clothCareTip || built.clothCareTip,
          footwearMatch: slipFromState.footwearMatch || built.footwearMatch,
          colorHexes: slipFromState.colorHexes?.length ? slipFromState.colorHexes : built.colorHexes,
        });
      } else {
        setDarziSlipData({
          id: `darzi_${Date.now()}`,
          outfitTitle: slipFromState.outfitTitle || agentState.runway?.title || 'Custom Outfit Blueprint',
          colorHexes:
            slipFromState.colorHexes?.length
              ? slipFromState.colorHexes
              : [agentState.runway?.primaryColor, agentState.runway?.secondaryColor].filter(
                  (h): h is string => Boolean(h)
                ),
          fitPreference: slipFromState.fitPreference || 'Regular',
          fabricAndQuantity: slipFromState.fabricAndQuantity || agentState.runway?.fabric || '',
          collarOrNeckline: slipFromState.collarOrNeckline || '',
          damanAndPatti: slipFromState.damanAndPatti || '',
          sleevesAndCuffs: slipFromState.sleevesAndCuffs || '',
          bottomCut: slipFromState.bottomCut || '',
          tailorNotes: slipFromState.tailorNotes || '',
          clothCareTip: slipFromState.clothCareTip || '',
          footwearMatch: slipFromState.footwearMatch || '',
          gender: agentState.genderLabel || undefined,
          occasion: agentState.occasion || undefined,
        });
      }
      setDarziAnalyzeError(null);
    }
  };

  const handleSend = async (
    userPromptText?: string,
    forcedCategory?: CategoryId,
    extraOptions?: {
      inlineImages?: string[];
      forceWardrobePriority?: boolean;
      skipClarification?: boolean;
      hideUserMessage?: boolean;
      displayBubbleText?: string;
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
    if (isListening) {
      stopVoiceInput();
    }
    stopAllActiveAudio();
    const rawPromptInput = sanitizeInput((userPromptText ?? inputPrompt).trim(), MAX_CHAT_MESSAGE_LENGTH);
    const isVoiceTurn =
      Boolean(!userPromptText && sentViaVoiceRef.current) || /^\[VOICE_INPUT\]/i.test(rawPromptInput);
    if (!userPromptText) {
      sentViaVoiceRef.current = false;
    }
    const rawPrompt = rawPromptInput.replace(/^\[VOICE_INPUT\]\s*/i, '').trim();
    const extraImages = extraOptions?.inlineImages || [];
    if (!rawPrompt && attachedImages.length === 0 && extraImages.length === 0) return;
    const nowMs = Date.now();
    if (consultInFlightRef.current || isConsulting || isCooldownActive || nowMs - lastChatSendAtRef.current < 2000) return;

    const imageUrls = [...extraImages, ...attachedImages.map((item) => item.dataUrl)].slice(0, MAX_CHAT_IMAGES);

    // Auto-detect user message language or use active studio language (defaulting to Roman Urdu if none)
    const langCheck = rawPrompt ? detectPromptLanguage(rawPrompt, language) : null;
    const effectiveLanguage: Language =
      extraOptions?.overrideProfile?.language ||
      (langCheck?.confident ? langCheck.language : language || 'roman');
    if (effectiveLanguage !== language && !extraOptions?.overrideProfile?.language) {
      setLanguage(effectiveLanguage);
    }

    // Intercept chat-controlled UI theme commands (Dark / Light / Emerald) BEFORE calling outfit generator
    const requestedTheme = imageUrls.length === 0 ? detectChatThemeCommand(rawPrompt) : null;
    if (requestedTheme) {
      setTheme(requestedTheme);
      triggerHaptic('light');
      const now = Date.now();
      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const themeNames: Record<Theme, { en: string; roman: string; ur: string }> = {
        dark: { en: 'Dark', roman: 'Dark', ur: 'ڈارک (Dark)' },
        light: { en: 'Light', roman: 'Light', ur: 'لائٹ (Light)' },
        emerald: { en: 'Emerald', roman: 'Emerald', ur: 'ایمرالڈ (Emerald)' },
      };
      const isUrLang = isRtlLanguage(effectiveLanguage);
      const isRomanLang = effectiveLanguage === 'roman';
      const themeConfirmIntro = isUrLang
        ? `آپ کی ایپ تھیم کو **${themeNames[requestedTheme].ur}** موڈ میں تبدیل کر دیا گیا ہے۔`
        : isRomanLang
        ? `Aap ki app theme ko **${themeNames[requestedTheme].roman}** mode kar diya gaya hai.`
        : `Switched the app theme to **${themeNames[requestedTheme].en}** mode.`;
      const themeFollowUp = isUrLang
        ? 'اب بتائیں میں آپ کے لباس، جلد یا گرومنگ میں کیا مدد کر سکتا ہوں؟'
        : isRomanLang
        ? 'Ab batayein main aap ke kapron, skin ya grooming mein kya madad karoon?'
        : 'What fashion, skincare, or grooming help would you like next?';

      const themeAdvice: StylingAdvice = {
        responseType: 'chat',
        category: 'casual',
        isSpecificAdvice: true,
        intro: themeConfirmIntro,
        followUpQuestion: themeFollowUp,
        top: '',
        bottom: '',
        footwear: '',
        accessories: '',
        color: '',
        colorHexes: [],
        fabricRecommendation: '',
        darziTip: '',
        curatedOptions: [],
        recommendedItems: [],
        uiState: {
          detectedGender: null,
          detectedOccasion: null,
          detectedLanguage: isUrLang ? 'Urdu' : isRomanLang ? 'Roman Urdu' : 'English',
          topicType: 'clarification',
          defaultSelectedOptionIndex: 0,
        },
      };

      const nextMsgs: ChatMessage[] = [];
      if (!extraOptions?.hideUserMessage) {
        nextMsgs.push({
          id: now,
          role: 'user',
          text: extraOptions?.displayBubbleText || rawPrompt,
          timestamp: timeStr,
        });
      }
      nextMsgs.push({
        id: now + 1,
        role: 'bot',
        advice: themeAdvice,
        timestamp: timeStr,
      });

      setMessages((prev) => [...prev, ...nextMsgs]);
      lastChatSendAtRef.current = now;
      setInputPrompt('');
      return;
    }

    const effectivePrompt =
      rawPrompt ||
      (isRtlLanguage(effectiveLanguage)
        ? imageUrls.length > 1
          ? `میری ان ${imageUrls.length} تصاویر کا بغور معائنہ کریں: چہرے، جلد کے رنگ، بالوں اور نظر آنے والے لباس کا حقیقت پسندانہ جائزہ لیں اور چاروں مکمل سیکشنز (پروفائل، جو پہلے سے اچھا ہے، گرومنگ و سکن کیئر ٹپس، اور لباس و درزی کی بہتری) فراہم کریں۔`
          : 'میری تصویر کا بغور معائنہ کریں: چہرے، جلد کی رنگت، بالوں/داڑھی اور نظر آنے والے لباس کا حقیقت پسندانہ جائزہ لیں اور چاروں مکمل سیکشنز (پروفائل، جو پہلے سے اچھا ہے، گرومنگ و سکن کیئر ٹپس، اور لباس و درزی کی بہتری) فراہم کریں۔'
        : effectiveLanguage === 'en'
        ? imageUrls.length > 1
          ? `Please inspect my ${imageUrls.length} attached photos carefully: strictly analyze visibly present facial features, skin tone, hair/beard, and visible clothing (do not hallucinate unseen items), and provide all four complete sections: detected profile, what works great, grooming & skincare tips with realistic PKR prices, and outfit/darzi fit upgrades.`
          : 'Please inspect my attached photo carefully: strictly analyze visibly present facial features, skin tone, hair/beard, and visible clothing (do not hallucinate unseen items), and provide all four complete sections: detected profile, what works great, grooming & skincare tips with realistic PKR prices, and outfit/darzi fit upgrades.'
        : effectiveLanguage === 'en_ur'
        ? 'Please inspect my attached photo carefully in simple English & Urdu (بآسانی سمجھ آنے والی انگریزی اور اردو میں): strictly analyze visibly present facial features, skin tone, hair/beard, and visible clothing (do not hallucinate unseen items), and provide all four complete sections with realistic PKR prices.'
        : imageUrls.length > 1
        ? `Meri in ${imageUrls.length} photos ka tafseeli tajzia karein: chehra, skin tone, baal/darhi aur jo kapray nazar aa rahe hain sirf unhi ka haqeeqat-pasandana jaiza lein (unseen clothes invent na karein) aur chaaron sections (detected profile, what works great, grooming & skincare tips ba-shumool PKR prices, aur outfit & darzi fit upgrades) faraham karein.`
        : 'Meri is photo ka tafseeli tajzia karein: chehra, skin tone, baal/darhi aur jo kapray nazar aa rahe hain sirf unhi ka haqeeqat-pasandana jaiza lein (unseen clothes invent na karein) aur chaaron sections (detected profile, what works great, grooming & skincare tips ba-shumool PKR prices, aur outfit & darzi fit upgrades) faraham karein.');

    // Deterministic prompt extraction for immediate UI badge responsiveness
    const extracted = extractProfileFromPrompt(effectivePrompt);

    const nextExplicitGender = extraOptions?.overrideProfile?.gender || extracted.gender;
    if (nextExplicitGender && nextExplicitGender !== gender) {
      setGender(nextExplicitGender);
      setDetectedHeaderGender(
        nextExplicitGender === 'women' ? 'Women' : nextExplicitGender === 'men' ? 'Men' : 'Unisex'
      );
    } else if (/\b(kids?|child|children|baby|toddler|bacha|bachi|bachay|bachon)\b/i.test(effectivePrompt)) {
      setDetectedHeaderGender('Kids');
    }
    if (extracted.ageGroup && extracted.ageGroup !== ageGroup) {
      setAgeGroup(extracted.ageGroup);
    }
    const nextExplicitSkinTone = extraOptions?.overrideProfile?.skinTone || extracted.skinTone;
    if (nextExplicitSkinTone && nextExplicitSkinTone !== skinTone) {
      setSkinTone(nextExplicitSkinTone);
    }
    const nextExplicitBudget = extraOptions?.overrideProfile?.budgetTier || extracted.budgetTier;
    if (nextExplicitBudget && nextExplicitBudget !== budgetTier) {
      setBudgetTier(nextExplicitBudget);
    }
    const nextExplicitStyle = extraOptions?.overrideProfile?.styleSelection || extracted.styleSelection;
    if (nextExplicitStyle && nextExplicitStyle !== styleSelection) {
      setStyleSelection(nextExplicitStyle);
    }
    const nextExplicitSeason = extraOptions?.overrideProfile?.season || extracted.season;
    if (nextExplicitSeason && nextExplicitSeason !== season) {
      setSeason(nextExplicitSeason);
    }

    const latestSessionAdviceMsg = [...messages]
      .reverse()
      .find(
        (m) =>
          m.role === 'bot' &&
          m.advice &&
          (Boolean(m.advice.curatedOptions?.length) ||
            Boolean(m.advice.recommendedItems?.length) ||
            Boolean(m.advice.detectedContext?.gender))
      );
    const prevCtx = latestSessionAdviceMsg?.advice?.detectedContext;
    const prevRememberedGender: Gender = prevCtx?.gender
      ? /women|female/i.test(prevCtx.gender)
        ? 'women'
        : /men|male/i.test(prevCtx.gender) && !/women/i.test(prevCtx.gender)
        ? 'men'
        : 'auto'
      : 'auto';
    const prevRememberedAge =
      prevCtx?.ageGroup && !/auto-detect|contextual|general/i.test(prevCtx.ageGroup)
        ? prevCtx.ageGroup.trim()
        : '';

    const isSwitchingPersonOrGender =
      /\b(for someone else|for another|for my (friend|sister|brother|wife|husband|mother|father|daughter|son|kid|kids|abbu|ami|bhai|behen)|kisi aur|behen ke liye|bhai ke liye|bachon ke liye|abbu ke liye|ami ke liye)\b/i.test(
        effectivePrompt
      ) ||
      (Boolean(extracted.gender) &&
        prevRememberedGender !== 'auto' &&
        extracted.gender !== prevRememberedGender);

    const explicitPromptHasAge =
      /\b\d{1,2}\s*(?:age|yrs?|years?|yr|saal|sal|umr|umar|yo|months?)\b/i.test(effectivePrompt) ||
      /\b(?:age|umar|umr|i'm|im|i\s+am)\s*[:\-]?\s*\d{1,2}\b/i.test(effectivePrompt) ||
      /\b(kids?|child|children|baby|toddler|bacha|bachi|bachay|bachon|teen|teenager|uni|university|college|school|office|corporate|elder|elderly|senior|uncle|aunt|aunty|buzurg)\b/i.test(
        effectivePrompt
      );

    const sessionRememberedGender: Gender = isSwitchingPersonOrGender ? 'auto' : prevRememberedGender;
    const sessionRememberedAge: string =
      isSwitchingPersonOrGender || explicitPromptHasAge ? '' : prevRememberedAge;

    const resolvedGender: Gender =
      extraOptions?.overrideProfile?.gender ||
      extracted.gender ||
      (gender && gender !== 'auto' ? gender : sessionRememberedGender);
    const resolvedAgeForConsult: string =
      extracted.ageGroup || (ageGroup && ageGroup !== 'auto' ? ageGroup : sessionRememberedAge || 'auto');
    const resolvedSkinTone: SkinToneId = extraOptions?.overrideProfile?.skinTone || extracted.skinTone || skinTone || 'auto';
    const resolvedBudgetTier: BudgetTierId = extraOptions?.overrideProfile?.budgetTier || extracted.budgetTier || budgetTier || 'auto';
    const resolvedStyleSelection: StyleSelection =
      extraOptions?.overrideProfile?.styleSelection || extracted.styleSelection || styleSelection || 'auto';
    const resolvedStylePreference: StylePreference =
      !resolvedStyleSelection || resolvedStyleSelection === 'auto' ? 'traditional' : resolvedStyleSelection;
    const resolvedSeason: Season = extraOptions?.overrideProfile?.season || extracted.season || season || 'auto';

    const finalConsultPrompt =
      isVoiceTurn && !/^\[VOICE_INPUT\]/i.test(effectivePrompt)
        ? `[VOICE_INPUT] ${effectivePrompt}`
        : effectivePrompt;
    const effectiveCategory = forcedCategory || detectCategory(effectivePrompt);

    if (!extraOptions?.hideUserMessage) {
      const bubbleText =
        extraOptions?.displayBubbleText ||
        rawPrompt ||
        (isRtlLanguage(effectiveLanguage)
          ? (imageUrls.length > 1 ? 'تصاویر کا فیشن اور گرومنگ تجزیہ' : 'تصویر کا فیشن اور گرومنگ تجزیہ')
          : 'Live Camera / Photo Analysis');

      const newUserMsg: ChatMessage = {
        id: Date.now(),
        role: 'user',
        text: bubbleText,
        image: imageUrls[0] || undefined,
        images: imageUrls.length > 0 ? imageUrls : undefined,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, newUserMsg]);
    }

    consultInFlightRef.current = true;
    lastChatSendAtRef.current = Date.now();
    setInputPrompt('');
    setAttachedImages([]);
    setConsultingStatusText('Crafting your look...');
    setIsConsulting(true);
    setIsCooldownActive(true);
    if (cooldownTimerRef.current) {
      window.clearTimeout(cooldownTimerRef.current);
    }
    cooldownTimerRef.current = window.setTimeout(() => {
      setIsCooldownActive(false);
      cooldownTimerRef.current = null;
    }, 2000);

    const activeConsultGender = extracted.gender || resolvedGender;
    const activeConsultSkinTone = extracted.skinTone || resolvedSkinTone;
    const activeConsultBudgetTier = extracted.budgetTier || resolvedBudgetTier;
    const activeConsultStylePref = extracted.styleSelection || resolvedStyleSelection;

    try {
      const cleanNonErrorMessages = messages.filter((m) => !m.isError);
      const historySource =
        extraOptions?.hideUserMessage &&
        cleanNonErrorMessages.length > 0 &&
        cleanNonErrorMessages[cleanNonErrorMessages.length - 1].role === 'user'
          ? cleanNonErrorMessages.slice(0, -1)
          : cleanNonErrorMessages;

      const conversationHistory = historySource
        .slice(-8)
        .map((m) => ({
          role: m.role,
          text:
            m.text ||
            (m.advice
              ? [
                  m.advice.detectedContext
                    ? `Session Context: ${[
                        m.advice.detectedContext.gender,
                        m.advice.detectedContext.ageGroup,
                        m.advice.detectedContext.occasion,
                        m.advice.detectedContext.budget,
                      ]
                        .filter(Boolean)
                        .join(', ')}`
                    : '',
                  stripAgentStateTags(m.advice.intro),
                  m.advice.recommendedItems?.length
                    ? `Recommended Items: ${m.advice.recommendedItems
                        .map((it) => `${it.name} (${it.estimatedPricePkr}) - ${it.whereToBuy}`)
                        .join(' | ')}`
                    : '',
                  m.advice.curatedOptions?.length
                    ? `Options: ${m.advice.curatedOptions
                        .map((o) => `${o.title} (${o.estimatedBudgetPkr})`)
                        .join(' | ')}`
                    : '',
                  m.advice.photoObservations?.length ? `Observations: ${m.advice.photoObservations.join('; ')}` : '',
                  m.advice.groomingTips?.length ? `Tips: ${m.advice.groomingTips.join('; ')}` : '',
                  m.advice.top ? `Top: ${m.advice.top}` : '',
                  m.advice.bottom ? `Bottom: ${m.advice.bottom}` : '',
                  m.advice.footwear ? `Footwear: ${m.advice.footwear}` : '',
                  m.advice.fabricRecommendation ? `Fabric: ${m.advice.fabricRecommendation}` : '',
                  m.advice.darziTip ? `Darzi Cut: ${m.advice.darziTip}` : '',
                  m.advice.color ? `Color Logic: ${m.advice.color}` : '',
                  stripAgentStateTags(m.advice.followUpQuestion),
                ]
                  .filter(Boolean)
                  .join(' ')
              : ''),
        }))
        .filter((m) => Boolean(m.text && m.text.trim()));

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

      // 0ms non-blocking synchronous reads from localStorage/memory caches (never await external weather/IP/color APIs on send)
      const explicitCityInPrompt = detectCityInPrompt(effectivePrompt);
      const latestRememberedArea =
        [...messages]
          .reverse()
          .map((m) => m.advice?.liveWeather?.area || m.advice?.detectedContext?.area)
          .find((a) => Boolean(a && a.trim())) || null;

      let resolvedPreArea = explicitCityInPrompt || latestRememberedArea || detectedArea;
      const syncWeatherRes = getCachedAreaAndWeatherSync(resolvedPreArea);
      if (!resolvedPreArea && syncWeatherRes.area) {
        resolvedPreArea = syncWeatherRes.area;
        setDetectedArea(syncWeatherRes.area);
      } else if (!resolvedPreArea && shouldAutoDetectLocation(effectivePrompt)) {
        // Trigger background geolocation without blocking chat send
        void detectPakistaniCitySilently()
          .then((loc) => {
            if (loc?.city) {
              setDetectedArea(loc.city);
              void fetchAreaWeather(loc.city).catch(() => null);
            }
          })
          .catch(() => null);
      }

      const preLiveWeather: LiveAreaWeatherInfo | null = syncWeatherRes.weather;
      const currencyConversion = convertBudgetTextToPKRSync(effectivePrompt);
      const needsBeautyFacts = shouldQueryOpenBeautyFacts(effectivePrompt);
      const beautyFactsResult = needsBeautyFacts ? getCachedBeautyFactsSync(effectivePrompt) : null;
      const needsColorHarmony =
        !needsBeautyFacts &&
        Boolean(activeConsultSkinTone && activeConsultSkinTone !== 'auto');
      const preColorHarmony = needsColorHarmony
        ? getCachedSkinToneColorSchemeSync({
            skinTone: activeConsultSkinTone,
            occasion: activeConsultStylePref && activeConsultStylePref !== 'auto' ? activeConsultStylePref : undefined,
          })
        : null;

      const colorHarmonyContextStr = preColorHarmony
        ? `Skin tone (${preColorHarmony.skinToneLabel}) matched palette: Primary ${preColorHarmony.primary.name} (${preColorHarmony.primary.hex}), Secondary ${preColorHarmony.secondary.name} (${preColorHarmony.secondary.hex}), Accent ${preColorHarmony.accent.name} (${preColorHarmony.accent.hex})`
        : undefined;

      const botMsgId = Date.now() + 1;
      const botTimestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      let streamMessageInserted = false;

      // Real-time word-by-word SSE streaming consultation (< 1.5s first byte)
      const rawAdviceData = await executeConsultStreamWithFailover(
        {
          prompt: finalConsultPrompt,
          gender: activeConsultGender && activeConsultGender !== 'auto' ? activeConsultGender : undefined,
          ageGroup: resolvedAgeForConsult && resolvedAgeForConsult !== 'auto' ? resolvedAgeForConsult : undefined,
          language: effectiveLanguage,
          category: effectiveCategory,
          stylePreference: activeConsultStylePref && activeConsultStylePref !== 'auto' ? activeConsultStylePref : undefined,
          season:
            resolvedSeason && resolvedSeason !== 'auto'
              ? resolvedSeason
              : undefined,
          skinTone: activeConsultSkinTone && activeConsultSkinTone !== 'auto' ? activeConsultSkinTone : undefined,
          budgetTier: activeConsultBudgetTier && activeConsultBudgetTier !== 'auto' ? activeConsultBudgetTier : undefined,
          image: imageUrls[0] || undefined,
          images: imageUrls.length > 0 ? imageUrls : undefined,
          history: conversationHistory,
          learningProfile,
          userStyleMemory,
          liveWeatherContext: preLiveWeather || undefined,
          convertedBudgetContext: currencyConversion.summary || undefined,
          convertedMaxPkr: currencyConversion.convertedMaxPkr,
          beautyFactsContext: beautyFactsResult?.promptContextSummary || undefined,
          colorHarmonyContext: colorHarmonyContextStr,
          wardrobeItems: compactWardrobePayload,
          wardrobePriority: activeWardrobePriority,
        },
        {
          timeoutMs: 45000,
          onStatusChange: (status) => setConsultingStatusText(status),
          onChunk: (accumulatedText) => {
            const visibleStream = stripAgentStateTags(accumulatedText);
            if (!streamMessageInserted) {
              streamMessageInserted = true;
              setIsStreamingResponseActive(true);
              setMessages((prev) => [
                ...prev,
                {
                  id: botMsgId,
                  role: 'bot',
                  isStreaming: true,
                  advice: {
                    responseType: 'chat',
                    category: effectiveCategory,
                    intro: visibleStream,
                  },
                  timestamp: botTimestamp,
                },
              ]);
            } else {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === botMsgId
                    ? {
                        ...m,
                        isStreaming: true,
                        advice: {
                          ...(m.advice || { category: effectiveCategory, responseType: 'chat', intro: '' }),
                          intro: visibleStream,
                        },
                      }
                    : m
                )
              );
            }
          },
        }
      );

      // Parse & strip any <agent_state> block cleanly before displaying or syncing UI
      const { sanitizedAdvice: adviceData, agentState } = parseAndStripStylingAdviceAgentState(rawAdviceData);
      adviceData.category = adviceData.category || effectiveCategory;

      // Non-blocking 0ms post-turn weather resolution (refreshes cache silently in background if new city)
      const aiDetectedArea =
        agentState?.area ||
        adviceData.uiState?.detectedArea ||
        adviceData.detectedContext?.area ||
        null;
      let finalLiveWeather: LiveAreaWeatherInfo | null = preLiveWeather;
      if (
        aiDetectedArea &&
        (!preLiveWeather || preLiveWeather.area.toLowerCase() !== aiDetectedArea.toLowerCase())
      ) {
        const postSyncWeather = getCachedAreaAndWeatherSync(aiDetectedArea);
        finalLiveWeather = postSyncWeather.weather || preLiveWeather;
      }
      if (finalLiveWeather) {
        adviceData.liveWeather = finalLiveWeather;
        setDetectedArea(finalLiveWeather.area);
      }

      // 0ms synchronous color harmony enrichment from memory/localStorage/built-in palette
      const resolvedCardTone =
        extracted.skinTone ||
        adviceData.uiState?.detectedSkinTone ||
        agentState?.skinTone ||
        activeConsultSkinTone;
      const newColorNameEntries: Record<string, string> = {};
      if (preColorHarmony) {
        preColorHarmony.palette.forEach((sw) => {
          newColorNameEntries[sw.hex.toUpperCase()] = sw.name;
        });
      }
      if (Array.isArray(adviceData.curatedOptions) && adviceData.curatedOptions.length > 0) {
        adviceData.curatedOptions.forEach((opt) => {
          const seedHex = opt.colorHexes?.[0] || preColorHarmony?.primary.hex || adviceData.colorHexes?.[0];
          const scheme = getCachedSkinToneColorSchemeSync({
            skinTone: resolvedCardTone,
            baseHex: seedHex,
            occasion: opt.title,
          });
          scheme.palette.forEach((sw) => {
            newColorNameEntries[sw.hex.toUpperCase()] = sw.name;
          });
          const existing = Array.isArray(opt.colorHexes) ? opt.colorHexes : [];
          if (existing.length < 3) {
            const merged = Array.from(
              new Set([
                ...(existing.length > 0 ? [existing[0]] : [scheme.primary.hex]),
                scheme.secondary.hex,
                scheme.accent.hex,
                ...existing,
              ])
            ).slice(0, 4);
            opt.colorHexes = merged;
          }
        });
      } else if (preColorHarmony && (!adviceData.recommendedItems || adviceData.recommendedItems.length === 0)) {
        const existingSingle = Array.isArray(adviceData.colorHexes) ? adviceData.colorHexes : [];
        if (existingSingle.length < 3 && (existingSingle.length > 0 || needsColorHarmony)) {
          adviceData.colorHexes = Array.from(
            new Set([
              ...(existingSingle.length > 0 ? [existingSingle[0]] : [preColorHarmony.primary.hex]),
              preColorHarmony.secondary.hex,
              preColorHarmony.accent.hex,
              ...existingSingle,
            ])
          ).slice(0, 4);
        }
      }
      if (Object.keys(newColorNameEntries).length > 0) {
        setColorNamesByHex((prev) => ({ ...prev, ...newColorNameEntries }));
      }

      const defaultOptIdx =
        typeof adviceData.uiState?.defaultSelectedOptionIndex === 'number'
          ? Math.max(0, adviceData.uiState.defaultSelectedOptionIndex)
          : 0;
      setSelectedOptionByMsgId((prev) => ({ ...prev, [String(botMsgId)]: defaultOptIdx }));
      setSelectedRecommendedItemByMsgId((prev) => ({ ...prev, [String(botMsgId)]: 0 }));

      // Post-AI real-time Agentic UI sync: Single Source of Truth across sidebar dropdowns, 3D Runway, & Darzi Slip
      const ui = adviceData.uiState;
      const syncWinner = agentState?.hasSyncOptions ? agentState : null;
      const syncedGender: Gender =
        extraOptions?.overrideProfile?.gender ||
        extracted.gender ||
        (syncWinner?.gender === 'kids' ? 'unisex' : syncWinner?.gender) ||
        (ui?.detectedGender === 'Women'
          ? 'women'
          : ui?.detectedGender === 'Men'
          ? 'men'
          : ui?.detectedGender === 'Kids'
          ? 'unisex'
          : resolvedGender);

      const uiAgeMapped: AgeGroup | undefined =
        ui?.detectedAgeGroup === 'Teens'
          ? 'teen'
          : ui?.detectedAgeGroup === 'Young Adults'
          ? 'uni'
          : ui?.detectedAgeGroup === 'Professionals'
          ? 'pro'
          : ui?.detectedAgeGroup === 'Mature'
          ? 'mature'
          : undefined;

      const syncedAgeGroup: AgeGroup =
        extracted.ageGroup ||
        syncWinner?.ageGroup ||
        uiAgeMapped ||
        (resolvedAgeForConsult === 'teen' ||
        resolvedAgeForConsult === 'uni' ||
        resolvedAgeForConsult === 'pro' ||
        resolvedAgeForConsult === 'mature'
          ? (resolvedAgeForConsult as AgeGroup)
          : ageGroup);

      const mergedAgentState: ParsedAgentState = {
        ...agentState,
        gender:
          syncWinner?.gender ||
          (ui?.detectedGender === 'Kids'
            ? 'kids'
            : syncedGender && syncedGender !== 'auto'
            ? syncedGender
            : agentState?.gender || undefined),
        genderLabel:
          syncWinner?.genderLabel ||
          ui?.detectedGender ||
          agentState?.genderLabel ||
          (syncedGender === 'women' ? 'Women' : syncedGender === 'men' ? 'Men' : undefined),
        ageGroup:
          syncedAgeGroup && syncedAgeGroup !== 'auto'
            ? syncedAgeGroup
            : agentState?.ageGroup || undefined,
        skinTone:
          extracted.skinTone ||
          syncWinner?.skinTone ||
          ui?.detectedSkinTone ||
          agentState?.skinTone ||
          (skinTone && skinTone !== 'auto' ? skinTone : undefined),
        budgetTier:
          extracted.budgetTier ||
          syncWinner?.budgetTier ||
          ui?.detectedBudgetTier ||
          agentState?.budgetTier ||
          (budgetTier && budgetTier !== 'auto' ? budgetTier : undefined),
        styleSelection:
          extracted.styleSelection ||
          syncWinner?.styleSelection ||
          ui?.detectedStyleMood ||
          agentState?.styleSelection ||
          (styleSelection && styleSelection !== 'auto' ? styleSelection : undefined),
        season:
          extracted.season ||
          syncWinner?.season ||
          ui?.detectedSeason ||
          agentState?.season ||
          (season && season !== 'auto' ? season : undefined),
        area: finalLiveWeather?.area || aiDetectedArea || agentState?.area || undefined,
        language:
          extraOptions?.overrideProfile?.language ||
          (agentState?.hasExplicitSyncLanguage ? agentState.language : undefined) ||
          agentState?.language ||
          effectiveLanguage,
        hasExplicitSyncLanguage: agentState?.hasExplicitSyncLanguage,
        hasSyncOptions: agentState?.hasSyncOptions,
      };

      applyAgentStateToStudio(mergedAgentState, {
        sourcePrompt: effectivePrompt,
        adviceData,
        overrideLanguage: extraOptions?.overrideProfile?.language,
        overrideGender: extraOptions?.overrideProfile?.gender,
        overrideSkinTone: extraOptions?.overrideProfile?.skinTone,
        overrideBudgetTier: extraOptions?.overrideProfile?.budgetTier,
        overrideStyleSelection: extraOptions?.overrideProfile?.styleSelection,
        overrideSeason: extraOptions?.overrideProfile?.season,
      });

      const ageLabelById: Record<string, string> = {
        teen: 'Teens (13–17 yrs)',
        uni: 'Young Adults (18–24 yrs)',
        pro: 'Professionals (25–39 yrs)',
        mature: 'Mature (40+ yrs)',
      };
      const uiAgeTitleById: Record<string, 'Teens' | 'Young Adults' | 'Professionals' | 'Mature'> = {
        teen: 'Teens',
        uni: 'Young Adults',
        pro: 'Professionals',
        mature: 'Mature',
      };
      const rawAiSkinType = extracted.skinType || ui?.detectedSkinType || adviceData.detectedContext?.skinType || '';
      const isEnglishFillerSkin = /(?:normal\s*\/\s*combination|winter\s*care\s*needed|care\s*needed)/i.test(rawAiSkinType);
      const isRomanOrUrduCard = effectiveLanguage === 'roman' || effectiveLanguage === 'ur';
      adviceData.detectedContext = {
        gender:
          mergedAgentState.genderLabel ||
          (syncedGender === 'women'
            ? 'Women'
            : syncedGender === 'men'
            ? 'Men'
            : syncedGender === 'unisex'
            ? 'Unisex'
            : adviceData.detectedContext?.gender && !/^(?:unisex|unknown|auto)$/i.test(adviceData.detectedContext.gender.trim())
            ? adviceData.detectedContext.gender
            : ''),
        ageGroup:
          syncedAgeGroup && syncedAgeGroup !== 'auto'
            ? ageLabelById[syncedAgeGroup]
            : adviceData.detectedContext?.ageGroup || '',
        occasion: adviceData.detectedContext?.occasion || '',
        climate: adviceData.detectedContext?.climate || '',
        area: finalLiveWeather?.area || aiDetectedArea || adviceData.detectedContext?.area || '',
        budget:
          extracted.budgetRangeText ||
          currencyConversion.summary ||
          adviceData.detectedContext?.budget ||
          '',
        skinType: isRomanOrUrduCard && isEnglishFillerSkin ? '' : rawAiSkinType,
        skinTone:
          extracted.skinTone ||
          ui?.detectedSkinTone ||
          adviceData.detectedContext?.skinTone ||
          (skinTone && skinTone !== 'auto' ? skinTone : ''),
        modeLabel: '',
      };
      if (adviceData.uiState) {
        if (mergedAgentState.gender === 'kids') adviceData.uiState.detectedGender = 'Kids';
        else if (syncedGender === 'women') adviceData.uiState.detectedGender = 'Women';
        else if (syncedGender === 'men') adviceData.uiState.detectedGender = 'Men';
        if (syncedAgeGroup && syncedAgeGroup !== 'auto') {
          adviceData.uiState.detectedAgeGroup = uiAgeTitleById[syncedAgeGroup];
        }
        if (extracted.skinType && !adviceData.uiState.detectedSkinType) {
          adviceData.uiState.detectedSkinType = extracted.skinType;
        }
        if (finalLiveWeather?.area) {
          adviceData.uiState.detectedArea = finalLiveWeather.area;
        }
      }

      const finalizedBotMsg: ChatMessage = {
        id: botMsgId,
        role: 'bot',
        advice: adviceData,
        isStreaming: false,
        timestamp: botTimestamp,
      };

      if (streamMessageInserted) {
        setMessages((prev) => prev.map((m) => (m.id === botMsgId ? finalizedBotMsg : m)));
      } else {
        setMessages((prev) => [...prev, finalizedBotMsg]);
      }

      hapticsService.onAiResponse(adviceData.responseType);
      // Never auto-generate TTS audio during normal text chat — only during active Live Voice
      if (isVoiceTurn) {
        window.setTimeout(() => {
          playNaturalVoiceRef.current?.(adviceData, botMsgId, effectiveLanguage);
        }, 80);
      }
    } catch (err: any) {
      if (err?.status === 400 && err?.message) {
        setToastMessage(err.message);
        setTimeout(() => setToastMessage(null), 4000);
        return;
      }

      const errorMsgId = Date.now() + 1;
      const diagnosticDetail = String(err?.errorDetail || err?.message || err || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 220);
      setMessages((prev) => [
        ...prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m)),
        {
          id: errorMsgId,
          role: 'bot',
          isError: true,
          image: imageUrls[0] || undefined,
          images: imageUrls.length > 0 ? imageUrls : undefined,
          error: sanitizeFriendlyErrorMessage(err?.message),
          errorDetail: diagnosticDetail || undefined,
          failedPrompt: effectivePrompt,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      triggerHaptic('error');
    } finally {
      consultInFlightRef.current = false;
      setIsStreamingResponseActive(false);
      setIsConsulting(false);
      setConsultingStatusText('Crafting your look...');
    }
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
        gender: gender && gender !== 'auto' ? gender : undefined,
        ageGroup: ageGroup && ageGroup !== 'auto' ? ageGroup : undefined,
        language,
        season: season && season !== 'auto' ? season : undefined,
        stylePreference: styleSelection && styleSelection !== 'auto' ? styleSelection : undefined,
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
          error: sanitizeFriendlyErrorMessage(err?.message),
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
        gender: gender || undefined,
        season: season || undefined,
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

  const openUnifiedTryOn = (prefill?: {
    imageUrl?: string | null;
    description?: string;
    title?: string;
    advice?: Partial<StylingAdvice>;
  }) => {
    if (prefill && (prefill.imageUrl || prefill.description)) {
      setTryOnPrefill({
        imageUrl: prefill.imageUrl || null,
        description: prefill.description || '',
        title: prefill.title || 'Selected Outfit',
        advice: prefill.advice,
        nonce: Date.now(),
      });
    } else {
      setTryOnPrefill(null);
    }

    setIsUnifiedTryOnOpen(true);
    triggerHaptic('light');
  };

  const stopAllActiveAudio = () => {
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      } catch {}
      audioRef.current = null;
    }
    stopAllSpeech();
    setPlayingAudioMsgId(null);
    setIsGeneratingTts(false);
  };

  const stopVoiceInput = () => {
    if (speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.onresult = null;
        speechRecognitionRef.current.onend = null;
        speechRecognitionRef.current.onerror = null;
        speechRecognitionRef.current.stop();
      } catch {}
      try {
        speechRecognitionRef.current.abort();
      } catch {}
      speechRecognitionRef.current = null;
    }
    setIsListening(false);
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
      stopVoiceInput();
      return;
    }

    // Cancel any active read-aloud speech when activating microphone
    stopAllActiveAudio();

    try {
      const recognition = new SpeechRecognition();
      recognition.lang =
        language === 'en'
          ? 'en-US'
          : language === 'hi'
          ? 'hi-IN'
          : language === 'en_ur'
          ? 'en-PK'
          : 'ur-PK';
      recognition.continuous = true;
      recognition.interimResults = true;

      basePromptBeforeVoiceRef.current = inputPrompt.trim();

      recognition.onresult = (event: any) => {
        let spokenCombined = '';
        for (let i = 0; i < event.results.length; i++) {
          const piece = event.results[i]?.[0]?.transcript || '';
          if (piece) {
            spokenCombined += (spokenCombined ? ' ' : '') + piece.trim();
          }
        }
        const combined = [basePromptBeforeVoiceRef.current, spokenCombined.trim()]
          .filter(Boolean)
          .join(' ')
          .slice(0, MAX_CHAT_MESSAGE_LENGTH);
        if (spokenCombined.trim()) {
          sentViaVoiceRef.current = true;
        }
        setInputPrompt(combined);
      };

      recognition.onend = () => {
        speechRecognitionRef.current = null;
        setIsListening(false);
      };

      recognition.onerror = () => {
        speechRecognitionRef.current = null;
        setIsListening(false);
      };

      speechRecognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      stopVoiceInput();
    }
  };

  const buildFullSpokenText = (advice: StylingAdvice): string => {
    if (advice.liveCameraAnalysis) {
      const live = advice.liveCameraAnalysis;
      const parts: string[] = [];
      if (live.summary) parts.push(live.summary);
      if (live.colorAnalysis?.colorUpgradeTip) {
        parts.push(live.colorAnalysis.colorUpgradeTip);
      }
      if (live.stylingSuggestions?.length) {
        parts.push(live.stylingSuggestions.map((s) => `${s.title}. ${s.detail}`).join('. '));
      }
      return parts.filter(Boolean).join('. ');
    }

    const parts: string[] = [];
    if (advice.intro) parts.push(stripAgentStateTags(advice.intro));

    if (advice.curatedOptions && advice.curatedOptions.length > 0) {
      advice.curatedOptions.forEach((opt) => {
        const optionPiece = [opt.title, opt.estimatedBudgetPkr, opt.vibeSummary]
          .filter(Boolean)
          .join('. ');
        if (optionPiece) parts.push(optionPiece);
      });
      const primaryOpt = advice.curatedOptions[0];
      const keyDetails = [
        primaryOpt.seasonAndFabric,
        primaryOpt.footwearAndSocks,
        primaryOpt.hairStyling,
      ].filter(Boolean);
      if (keyDetails.length > 0) parts.push(keyDetails.join('. '));
    } else if (advice.recommendedItems && advice.recommendedItems.length > 0) {
      advice.recommendedItems.forEach((item) => {
        parts.push([item.name, item.estimatedPricePkr, item.whyItWorks].filter(Boolean).join('. '));
      });
    } else {
      if (advice.photoObservations?.length) {
        parts.push(advice.photoObservations.join('. '));
      }
      const tips = advice.groomingTips?.length ? advice.groomingTips : advice.styleTips;
      if (tips?.length) {
        parts.push(tips.join('. '));
      }
      if (advice.top && advice.top !== 'N/A') parts.push(advice.top);
      if (advice.footwear && advice.footwear !== 'N/A') parts.push(advice.footwear);
      if (advice.fabricRecommendation && advice.fabricRecommendation !== 'N/A') {
        parts.push(advice.fabricRecommendation);
      }
    }

    if (advice.followUpQuestion) {
      parts.push(stripAgentStateTags(advice.followUpQuestion));
    }

    return parts.filter(Boolean).join('. ');
  };

  // True toggle Read-Aloud speaking the complete response chunk-by-chunk (with Urdu audio fallback)
  const handlePlayNaturalVoice = (
    advice: StylingAdvice,
    msgId: string | number,
    langOverride?: Language
  ) => {
    // Immediate stop on second click
    if (playingAudioMsgId === msgId) {
      stopAllActiveAudio();
      return;
    }

    // Cancel any previous playback before starting new message
    stopAllActiveAudio();

    const fullText = buildFullSpokenText(advice);
    if (!fullText.trim()) return;

    const spokenLang = langOverride || language;

    speakNaturalAudio(fullText, {
      language: spokenLang,
      voiceGender: sharedVoiceGender,
      rate: 0.95,
      pitch: 1.0,
      onStart: () => {
        setIsGeneratingTts(false);
        setPlayingAudioMsgId(msgId);
      },
      onEnd: () => {
        setPlayingAudioMsgId(null);
        setIsGeneratingTts(false);
      },
      onError: () => {
        setPlayingAudioMsgId(null);
        setIsGeneratingTts(false);
      },
      onForceStopped: () => {
        setPlayingAudioMsgId(null);
        setIsGeneratingTts(false);
      },
    });
  };
  playNaturalVoiceRef.current = handlePlayNaturalVoice;

  // Silent Free Image Generation for Lookbook Cards (guaranteed instant Canvas illustration fallback)
  const handleGenerateAiLook = async (advice: StylingAdvice, msgId: string | number, userPrompt?: string) => {
    setGeneratingImageMsgId(msgId);
    setLoadedImages((prev) => ({ ...prev, [String(msgId)]: false }));
    try {
      const generated = await generateImageWithFailover(userPrompt || advice.top || 'Pakistani couture look', {
        gender,
        stylePreference,
        advice,
      });

      const localBackupUrl = renderStudioGarmentIllustration(
        userPrompt || advice.top || 'Pakistani traditional outfit',
        { gender, stylePreference, advice }
      );
      setMessages((prev) =>
        prev.map((m) => {
          if (String(m.id) === String(msgId) && m.advice) {
            return {
              ...m,
              advice: {
                ...m.advice,
                customAiImageUrl: generated.imageUrl,
                fallbackImageUrl: generated.imageUrl.startsWith('data:') ? generated.imageUrl : localBackupUrl,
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
      const fallbackUrl = renderStudioGarmentIllustration(
        userPrompt || advice.top || 'Pakistani traditional outfit',
        { gender, stylePreference, advice }
      );
      setMessages((prev) =>
        prev.map((m) =>
          String(m.id) === String(msgId) && m.advice
            ? {
                ...m,
                advice: {
                  ...m.advice,
                  customAiImageUrl: fallbackUrl,
                  fallbackImageUrl: fallbackUrl,
                  customAiImageCaption: 'Studio Outfit Illustration (Try-On Ready)',
                  isAiGenerated: true,
                  imageGenerationStatus: 'generated',
                  imageGenerationNote: undefined,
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
    if (gender && gender !== 'auto') return gender;
    const ctxGender = (advice.detectedContext?.gender || '').toLowerCase();
    if (ctxGender.includes('women') || ctxGender.includes('female')) return 'women';
    return resolveEffectiveGender(`${advice.intro || ''} ${advice.top || ''} ${advice.specificTopic || ''}`, gender || 'auto');
  };

  const getAdviceSaveKey = (adv: StylingAdvice): string => {
    const hasGarmentPair = Boolean(
      (adv.top && adv.top.trim()) || (adv.bottom && adv.bottom.trim())
    );
    if (hasGarmentPair) {
      return `outfit:${(adv.top || '').trim()}::${(adv.bottom || '').trim()}`;
    }
    const topic =
      (adv.specificTopic || adv.recommendedItems?.[0]?.name || adv.intro?.slice(0, 60) || 'item').trim();
    return `topic:${topic.toLowerCase()}`;
  };

  const toggleSaveLook = (advice: StylingAdvice) => {
    const targetKey = getAdviceSaveKey(advice);
    const exists = savedLooks.some((l) => getAdviceSaveKey(l.advice) === targetKey);

    if (exists) {
      const targetLook = savedLooks.find((l) => getAdviceSaveKey(l.advice) === targetKey);
      if (activeUserId && targetLook) {
        deleteLookFromFirestore(activeUserId, targetLook.id);
      }
      setSavedLooks((prev) => prev.filter((l) => getAdviceSaveKey(l.advice) !== targetKey));
    } else {
      const catObj = CATEGORIES.find((c) => c.id === advice.category);
      const effGender = resolveAdviceGender(advice);
      const isGroomingTopic = advice.uiState?.topicType === 'grooming' && !advice.top;
      const newLook: SavedLook = {
        id: 'look_' + Date.now(),
        title: isGroomingTopic
          ? `${advice.specificTopic || advice.recommendedItems?.[0]?.name || 'Grooming Routine'} · Routine`
          : `${advice.specificTopic || catObj?.label || 'Custom Look'} · ${
              effGender === 'women' ? 'Women' : effGender === 'men' ? 'Men' : 'Unisex'
            }`,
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
    const targetKey = getAdviceSaveKey(advice);
    return savedLooks.some((l) => getAdviceSaveKey(l.advice) === targetKey);
  };

  const handleOpenDarziFromAdvice = (
    advice: StylingAdvice,
    options?: {
      title?: string;
      gender?: string;
      sourcePrompt?: string;
      forceDeriveFromCard?: boolean;
    }
  ) => {
    const effGender = options?.gender || resolveAdviceGender(advice);
    const slip = buildDarziSlipFromAdvice(advice, {
      title: options?.title,
      gender: effGender,
      sourcePrompt: options?.sourcePrompt,
      forceDeriveFromCard: options?.forceDeriveFromCard,
    });
    setDarziAnalyzeError(null);
    setDarziSlipData(slip);
    setIsDarziOpen(true);
  };

  const handleAnalyzeDarziPrompt = async (promptText: string) => {
    const cleanPrompt = sanitizeInput(promptText.trim(), 600);
    if (!cleanPrompt || isAnalyzingDarziPrompt) return;

    setDarziAnalyzeError(null);
    setIsAnalyzingDarziPrompt(true);

    const langCheck = detectPromptLanguage(cleanPrompt, language);
    const nextLang: Language = langCheck.confident ? langCheck.language : language;
    if (nextLang !== language) setLanguage(nextLang);

    const extracted = extractProfileFromPrompt(cleanPrompt);
    const nextGender: Gender = extracted.gender || gender;
    const nextAge: AgeGroup = extracted.ageGroup || ageGroup;
    const nextSeason: Season = extracted.season || season;
    const nextStyleSel: StyleSelection = extracted.styleSelection || styleSelection;

    if (extracted.gender && extracted.gender !== gender) setGender(extracted.gender);
    if (extracted.ageGroup && extracted.ageGroup !== ageGroup) setAgeGroup(extracted.ageGroup);
    if (extracted.skinTone && extracted.skinTone !== skinTone) setSkinTone(extracted.skinTone);
    if (extracted.budgetTier && extracted.budgetTier !== budgetTier) setBudgetTier(extracted.budgetTier);
    if (extracted.styleSelection && extracted.styleSelection !== styleSelection) setStyleSelection(extracted.styleSelection);
    if (extracted.season && extracted.season !== season) setSeason(extracted.season);

    try {
      const result = await executeDarziSlipAnalysis({
        prompt: cleanPrompt,
        gender: nextGender && nextGender !== 'auto' ? nextGender : undefined,
        ageGroup: nextAge && nextAge !== 'auto' ? nextAge : undefined,
        language: nextLang,
        season: nextSeason && nextSeason !== 'auto' ? nextSeason : undefined,
        stylePreference: nextStyleSel && nextStyleSel !== 'auto' ? nextStyleSel : undefined,
      });

      const ui = result.uiState;
      if (ui) {
        if (!extracted.gender) {
          if (ui.detectedGender === 'Women') setGender('women');
          else if (ui.detectedGender === 'Men') setGender('men');
        }
        if (ui.detectedLanguage === 'Roman Urdu') setLanguage('roman');
        else if (ui.detectedLanguage === 'English') setLanguage('en');
        else if (ui.detectedLanguage === 'Urdu') setLanguage('ur');
        else if (ui.detectedLanguage === 'Hindi') setLanguage('hi');
      }

      setDarziSlipData(result.darziSlipData);
      triggerHaptic('light');
    } catch (err: any) {
      setDarziAnalyzeError(
        err?.message || 'Unable to analyze this outfit right now. Please try again.'
      );
    } finally {
      setIsAnalyzingDarziPrompt(false);
    }
  };

  // Dynamically derive the latest prompt & reply context so Try-On, Darzi Slip, Color Studio,
  // Budget Planner, and 3D Runway always reflect the user's most recent conversation turn.
  const latestInferredContext = useMemo(() => {
    const latestUserMsg = [...messages].reverse().find((m) => m.role === 'user' && m.text);
    const latestBotMsg = [...messages]
      .reverse()
      .find((m) => m.role === 'bot' && m.advice);
    const latestAdvice = latestBotMsg?.advice;

    let latestOutfitAdvice: StylingAdvice | null = null;
    if (latestAdvice) {
      if (latestAdvice.curatedOptions && latestAdvice.curatedOptions.length > 0 && latestBotMsg) {
        const optIdx = Math.min(
          selectedOptionByMsgId[String(latestBotMsg.id)] ?? 0,
          latestAdvice.curatedOptions.length - 1
        );
        const opt1 = latestAdvice.curatedOptions[optIdx];
        latestOutfitAdvice = {
          ...latestAdvice,
          specificTopic: opt1.title || latestAdvice.specificTopic,
          top: `${opt1.title} — ${opt1.outfitCutAndSilhouette}`,
          bottom: opt1.outfitCutAndSilhouette,
          footwear: opt1.footwearAndSocks,
          accessories: `${opt1.accessoriesAndHardware} · Scent: ${opt1.fragranceLayering}`,
          color: opt1.colorAndSkinTone,
          colorHexes: opt1.colorHexes?.length ? opt1.colorHexes : latestAdvice.colorHexes,
          fabricRecommendation: opt1.seasonAndFabric,
          darziTip: opt1.darziPrecision,
          estimatedBudgetPkr: opt1.estimatedBudgetPkr || latestAdvice.estimatedBudgetPkr,
        };
      } else if (
        latestAdvice.top ||
        latestAdvice.darziTip ||
        latestAdvice.fabricRecommendation ||
        latestAdvice.specificTopic
      ) {
        latestOutfitAdvice = latestAdvice;
      }
    }

    const userText = latestUserMsg?.text || '';
    const promptExtract = extractProfileUpdatesFromPrompt(userText);

    let inferredGender: 'men' | 'women' | 'unisex' = 'unisex';
    if (gender && gender !== 'auto') {
      inferredGender = gender;
    } else if (latestAdvice) {
      const ctxG = (latestAdvice.detectedContext?.gender || '').toLowerCase();
      if (ctxG.includes('women') || ctxG.includes('female')) inferredGender = 'women';
      else if (ctxG.includes('men') || ctxG.includes('male')) inferredGender = 'men';
      else {
        inferredGender = resolveAdviceGender(latestAdvice);
      }
    } else if (promptExtract.gender) {
      inferredGender = promptExtract.gender;
    } else if (userText) {
      inferredGender = resolveEffectiveGender(userText, 'auto');
    }

    const inferredOccasion = latestAdvice?.detectedContext?.occasion || undefined;

    const rawToneText = `${userText} ${latestAdvice?.color || ''} ${latestOutfitAdvice?.color || ''}`.toLowerCase();
    let inferredSkinTone: 'fair-ivory' | 'light-wheatish' | 'warm-wheatish' | 'olive-dusky' | undefined;
    const toneSource = promptExtract.skinTone || (skinTone && skinTone !== 'auto' ? skinTone : undefined);
    if (toneSource === 'fair_cool' || /\b(fair|ivory|porcelain|gora|gori)\b/i.test(rawToneText)) {
      inferredSkinTone = 'fair-ivory';
    } else if (toneSource === 'deep_dusky' || /\b(deep|dusky|sanwla|sanwli|dark\s*skin)\b/i.test(rawToneText)) {
      inferredSkinTone = 'olive-dusky';
    } else if (toneSource === 'warm_olive' || /\b(olive|golden|warm\s*wheatish)\b/i.test(rawToneText)) {
      inferredSkinTone = 'warm-wheatish';
    } else if (toneSource === 'wheatish_medium' || /\b(wheatish|gandum|gandumi|medium\s*skin)\b/i.test(rawToneText)) {
      inferredSkinTone = 'light-wheatish';
    }

    const budgetText = `${latestOutfitAdvice?.estimatedBudgetPkr || ''} ${latestAdvice?.detectedContext?.budget || ''} ${userText}`;
    const numMatch = budgetText.match(/(?:pkr|rs\.?)\s*([\d,]+)(?:\s*(k))?/i) || budgetText.match(/\b(\d{1,3})\s*(k)\b/i);
    let parsedBudget = 0;
    if (numMatch) {
      const base = parseFloat(numMatch[1].replace(/,/g, ''));
      if (Number.isFinite(base)) {
        parsedBudget = numMatch[2] ? base * 1000 : base;
      }
    }
    const tierSource = promptExtract.budgetTier || (budgetTier && budgetTier !== 'auto' ? budgetTier : undefined);
    let inferredBudgetPkr: number | undefined;
    if (parsedBudget > 0) {
      inferredBudgetPkr =
        parsedBudget <= 11500
          ? 8000
          : parsedBudget <= 22500
          ? 15000
          : parsedBudget <= 45000
          ? 30000
          : 60000;
    } else if (tierSource === 'under_5k') inferredBudgetPkr = 8000;
    else if (tierSource === '5k_15k') inferredBudgetPkr = 15000;
    else if (tierSource === '15k_35k') inferredBudgetPkr = 30000;
    else if (tierSource === 'luxury_35k') inferredBudgetPkr = 60000;

    return {
      latestAdvice,
      latestOutfitAdvice,
      inferredGender,
      inferredOccasion,
      inferredSkinTone,
      inferredBudgetPkr,
    };
  }, [messages, gender, skinTone, budgetTier, selectedOptionByMsgId]);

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

  const sidebarHoverGlowClass =
    theme === 'dark'
      ? 'hover:border-amber-400/80 hover:shadow-[0_0_14px_rgba(234,179,8,0.28)] hover:bg-amber-400/10'
      : theme === 'emerald'
      ? 'hover:border-emerald-400/80 hover:shadow-[0_0_14px_rgba(16,185,129,0.28)] hover:bg-emerald-500/10'
      : 'hover:border-rose-400 hover:shadow-[0_0_14px_rgba(225,29,72,0.25)] hover:bg-rose-50/40';

  if (!isAuthenticated) {
    return (
      <div className={`theme-${theme} relative min-h-[100dvh] w-full bg-background font-sans text-foreground`}>
        <LandingPage onOpenAuth={openAuthFromLanding} />
        <AuthModal
          isOpen={isAuthModalOpen || isPasswordRecovery}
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
          md:static md:w-[325px] md:min-w-[320px] md:h-full md:translate-x-0 md:border-r md:border-border md:shadow-none
          ${isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
        `}
      >
        <div className="space-y-5">
          {/* Luxury Brand Crest & Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <BrandMonogram
                className="w-12 h-12 shrink-0 flex items-center justify-center"
                svgClassName="w-12 h-12 drop-shadow-sm"
              />
              <div className="flex flex-col justify-center min-w-0 gap-0.5">
                <h1 className="font-display text-[18px] sm:text-[19px] font-bold leading-tight tracking-tight whitespace-nowrap text-foreground">
                  Persona<span className="bg-gradient-brand bg-clip-text text-transparent">Groom</span>{' '}
                  <span className="text-primary font-semibold">AI</span>
                </h1>
                <p
                  dir="ltr"
                  className="text-[11.5px] leading-tight opacity-85 whitespace-nowrap font-medium text-foreground"
                >
                  Your Easy Fashion &amp; Grooming Guide
                </p>
                <p
                  dir="rtl"
                  className="text-[11.5px] leading-snug opacity-85 text-left font-medium text-foreground"
                >
                  آپ کا آسان فیشن اور گرومنگ گائیڈ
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

          {/* 1. Top Feature Grid (6 Core Studio Tools in 3x2 Symmetrical Grid) */}
          <div className="pt-1">
            <div className="grid grid-cols-2 gap-2.5">
              {/* Row 1, Col 1: 3D Look View / تھری ڈی لُک */}
              <button
                type="button"
                onClick={() => {
                  setIsMobileSidebarOpen(false);
                  const latest = latestInferredContext.latestOutfitAdvice;
                  if (latest) {
                    open3dRunway(
                      latest.colorHexes?.[0] || autoRunwayContext?.colorHex,
                      latest.specificTopic || latest.top || autoRunwayContext?.title || 'Pakistani Couture Look',
                      resolveAdviceGender(latest),
                      [latest.top, latest.bottom, latest.darziTip].filter(Boolean).join(' ') || autoRunwayContext?.garmentHint,
                      latest.fabricRecommendation || autoRunwayContext?.fabricHint,
                      latest.colorHexes?.[1] || autoRunwayContext?.secondaryColorHex
                    );
                  } else if (autoRunwayContext) {
                    open3dRunway(
                      autoRunwayContext.colorHex,
                      autoRunwayContext.title,
                      autoRunwayContext.gender,
                      autoRunwayContext.garmentHint,
                      autoRunwayContext.fabricHint,
                      autoRunwayContext.secondaryColorHex
                    );
                  } else {
                    open3dRunway();
                  }
                }}
                className={`liquid-glass-tool-btn min-h-[54px] w-full px-2.5 py-2 rounded-xl border border-border flex items-center justify-between gap-2 transition-all duration-200 cursor-pointer text-left text-foreground ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="w-7 h-7 rounded-lg border border-primary/30 bg-primary/12 flex items-center justify-center text-primary shrink-0">
                    <Box size={14.5} strokeWidth={1.75} />
                  </span>
                  <div className="flex flex-col justify-center min-w-0">
                    <span className="text-[12.5px] font-semibold leading-tight text-foreground">
                      3D Look View
                    </span>
                    <span dir="rtl" className="text-[11px] opacity-80 leading-tight text-foreground text-left">
                      تھری ڈی لُک
                    </span>
                  </div>
                </div>
              </button>

              {/* Row 1, Col 2: Trends Chat / ٹرینڈز چیٹ */}
              <button
                type="button"
                onClick={() => {
                  setIsMobileSidebarOpen(false);
                  setIsGeminiChatbotOpen(true);
                }}
                className={`liquid-glass-tool-btn min-h-[54px] w-full px-2.5 py-2 rounded-xl border border-border flex items-center justify-between gap-2 transition-all duration-200 cursor-pointer text-left text-foreground ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="w-7 h-7 rounded-lg border border-border bg-secondary/75 flex items-center justify-center text-primary shrink-0">
                    <Search size={14.5} strokeWidth={1.75} />
                  </span>
                  <div className="flex flex-col justify-center min-w-0">
                    <span className="text-[12.5px] font-semibold leading-tight text-foreground">
                      Trends Chat
                    </span>
                    <span dir="rtl" className="text-[11px] opacity-80 leading-tight text-foreground text-left">
                      ٹرینڈز چیٹ
                    </span>
                  </div>
                </div>
              </button>

              {/* Row 2, Col 1: Live Voice / لائیو وائس */}
              <button
                type="button"
                onClick={() => {
                  setIsMobileSidebarOpen(false);
                  stopAllActiveAudio();
                  stopVoiceInput();
                  setIsLiveVoiceOpen(true);
                }}
                className={`liquid-glass-tool-btn min-h-[54px] w-full px-2.5 py-2 rounded-xl border border-border flex items-center justify-between gap-2.5 transition-all duration-200 cursor-pointer text-left text-foreground ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="w-7 h-7 rounded-lg border border-border bg-secondary/75 flex items-center justify-center text-primary shrink-0">
                    <Radio size={14.5} strokeWidth={1.75} />
                  </span>
                  <div className="flex flex-col justify-center min-w-0">
                    <span className="text-[12.5px] font-semibold leading-tight text-foreground">
                      Live Voice
                    </span>
                    <span dir="rtl" className="text-[11px] opacity-80 leading-tight text-foreground text-left">
                      لائیو وائس
                    </span>
                  </div>
                </div>
              </button>

              {/* Row 2, Col 2: Photo Try-On / فوٹو ٹرائی */}
              <button
                type="button"
                onClick={() => {
                  setIsMobileSidebarOpen(false);
                  const latest = latestInferredContext.latestOutfitAdvice;
                  if (latest) {
                    openUnifiedTryOn({
                      imageUrl: latest.customAiImageUrl || undefined,
                      description: [
                        latest.specificTopic,
                        latest.top,
                        latest.bottom,
                        latest.fabricRecommendation,
                        latest.footwear,
                        latest.color,
                      ]
                        .filter(Boolean)
                        .join('. '),
                      title: latest.specificTopic || latest.top || 'Pakistani Couture Look',
                      advice: latest,
                    });
                  } else {
                    openUnifiedTryOn();
                  }
                }}
                className={`liquid-glass-tool-btn min-h-[54px] w-full px-2.5 py-2 rounded-xl border border-border flex items-center justify-between gap-2.5 transition-all duration-200 cursor-pointer text-left text-foreground ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="w-7 h-7 rounded-lg border border-primary/35 bg-primary/15 flex items-center justify-center text-primary shrink-0">
                    <Shirt size={14.5} strokeWidth={1.75} />
                  </span>
                  <div className="flex flex-col justify-center min-w-0">
                    <span className="text-[12.5px] font-semibold leading-tight text-foreground">
                      Photo Try-On
                    </span>
                    <span dir="rtl" className="text-[11px] opacity-80 leading-tight text-foreground text-left">
                      فوٹو ٹرائی
                    </span>
                  </div>
                </div>
              </button>

              {/* Row 3, Col 1: Saved Looks / محفوظ لُکس */}
              <button
                type="button"
                onClick={() => {
                  setIsMobileSidebarOpen(false);
                  setIsLookbookOpen(true);
                }}
                className={`liquid-glass-tool-btn min-h-[54px] w-full px-2.5 py-2 rounded-xl border border-border flex items-center justify-between gap-2.5 transition-all duration-200 cursor-pointer text-left text-foreground ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="w-7 h-7 rounded-lg border border-border bg-secondary/75 flex items-center justify-center text-primary shrink-0">
                    <BookOpen size={14.5} strokeWidth={1.75} />
                  </span>
                  <div className="flex flex-col justify-center min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="text-[12.5px] font-semibold leading-tight text-foreground">
                        Saved Looks
                      </span>
                      {savedLooks.length > 0 && (
                        <span className="text-[10px] font-bold text-primary px-1 rounded bg-primary/10 shrink-0">
                          {savedLooks.length}
                        </span>
                      )}
                    </div>
                    <span dir="rtl" className="text-[11px] opacity-80 leading-tight text-foreground text-left">
                      محفوظ لُکس
                    </span>
                  </div>
                </div>
              </button>

              {/* Row 3, Col 2: Wardrobe / الماری */}
              <button
                type="button"
                onClick={() => {
                  setIsMobileSidebarOpen(false);
                  setIsWardrobeOpen(true);
                }}
                className={`liquid-glass-tool-btn min-h-[54px] w-full px-2.5 py-2 rounded-xl border border-border flex items-center justify-between gap-2.5 transition-all duration-200 cursor-pointer text-left text-foreground ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="w-7 h-7 rounded-lg border border-primary/35 bg-primary/15 flex items-center justify-center text-primary shrink-0">
                    <Shirt size={14.5} strokeWidth={1.75} />
                  </span>
                  <div className="flex flex-col justify-center min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="text-[12.5px] font-semibold leading-tight text-foreground">
                        Wardrobe
                      </span>
                      <span className="text-[10px] font-bold text-primary px-1 rounded bg-primary/10 shrink-0">
                        {wardrobeItems.length}
                      </span>
                    </div>
                    <span dir="rtl" className="text-[11px] opacity-80 leading-tight text-foreground text-left">
                      الماری
                    </span>
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* 2. Middle Filter Accordion Grid (8 Matching 58px Side-by-Side Cards + col-span-2 Expansion Trays) */}
          <div className="space-y-2.5 pt-2.5 border-t border-border/80">
            <div className="grid grid-cols-2 gap-1.5">
              {/* Row 1: Theme | تھیم  &  Language | زبان */}
              <button
                type="button"
                onClick={() =>
                  setOpenSidebarSection((prev) => (prev === 'theme' ? null : 'theme'))
                }
                aria-expanded={openSidebarSection === 'theme'}
                className={`liquid-glass-tool-btn min-h-[58px] w-full px-2.5 py-2 rounded-xl border flex items-center justify-between gap-1.5 transition-all duration-200 cursor-pointer text-left text-foreground ${
                  openSidebarSection === 'theme' ? 'border-primary/60' : 'border-border'
                } ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="w-6 h-6 rounded-lg border border-border bg-secondary/75 flex items-center justify-center text-primary shrink-0">
                    <Layers size={13.5} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-sm font-medium leading-tight">Theme | تھیم</span>
                    <span className="block text-sm leading-tight font-semibold text-primary capitalize">
                      {theme}
                    </span>
                  </div>
                </div>
                {openSidebarSection === 'theme' ? (
                  <ChevronUp className="w-3 h-3 text-muted-foreground shrink-0" />
                ) : (
                  <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setOpenSidebarSection((prev) => (prev === 'language' ? null : 'language'))
                }
                aria-expanded={openSidebarSection === 'language'}
                className={`liquid-glass-tool-btn min-h-[58px] w-full px-2.5 py-2 rounded-xl border flex items-center justify-between gap-1.5 transition-all duration-200 cursor-pointer text-left text-foreground ${
                  openSidebarSection === 'language' ? 'border-primary/60' : 'border-border'
                } ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="w-6 h-6 rounded-lg border border-border bg-secondary/75 flex items-center justify-center text-primary shrink-0">
                    <MessageCircle size={13.5} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-sm font-medium leading-tight">Language | زبان</span>
                    <span className="block text-sm leading-tight font-semibold text-primary">
                      {getLanguageDisplayName(language)}
                    </span>
                  </div>
                </div>
                {openSidebarSection === 'language' ? (
                  <ChevronUp className="w-3 h-3 text-muted-foreground shrink-0" />
                ) : (
                  <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0" />
                )}
              </button>

              {openSidebarSection === 'theme' && (
                <div className="col-span-2 rounded-xl border border-border bg-card/75 p-2 grid grid-cols-1 gap-1">
                  {(
                    [
                      { id: 'emerald', label: 'Emerald' },
                      { id: 'dark', label: 'Dark' },
                      { id: 'light', label: 'Light' },
                    ] as const
                  ).map((item) => {
                    const isActive = theme === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setTheme(item.id as Theme);
                          triggerHaptic('light');
                        }}
                        className={`w-full flex items-center justify-between gap-2 rounded-xl border py-1 px-2.5 text-sm font-medium transition-all duration-200 cursor-pointer text-left ${
                          isActive
                            ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                            : `border-border bg-card/80 text-foreground ${sidebarHoverGlowClass}`
                        }`}
                      >
                        <span>{item.label}</span>
                        {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}

              {openSidebarSection === 'language' && (
                <div className="col-span-2 rounded-xl border border-border bg-card/75 p-2">
                  <div className="max-h-56 overflow-y-auto pr-1 space-y-1">
                    {SIDEBAR_LANGUAGE_OPTIONS.map((item) => {
                      const isActive = language === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setLanguage(item.id);
                            triggerHaptic('light');
                          }}
                          className={`w-full flex items-center justify-between gap-2 rounded-xl border py-1 px-2.5 text-sm font-medium transition-all duration-200 cursor-pointer text-left ${
                            isActive
                              ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                              : `border-border bg-card/80 text-foreground ${sidebarHoverGlowClass}`
                          }`}
                        >
                          <span>{item.label}</span>
                          {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Row 2: Gender | جنس  &  Age | عمر */}
              <button
                type="button"
                onClick={() =>
                  setOpenSidebarSection((prev) => (prev === 'gender' ? null : 'gender'))
                }
                aria-expanded={openSidebarSection === 'gender'}
                className={`liquid-glass-tool-btn min-h-[58px] w-full px-2.5 py-2 rounded-xl border flex items-center justify-between gap-1.5 transition-all duration-200 cursor-pointer text-left text-foreground ${
                  openSidebarSection === 'gender' ? 'border-primary/60' : 'border-border'
                } ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="w-6 h-6 rounded-lg border border-border bg-secondary/75 flex items-center justify-center text-primary shrink-0">
                    <User size={13.5} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-sm font-medium leading-tight">Gender | جنس</span>
                    {(detectedHeaderGender || (gender && gender !== 'auto')) && (
                      <span className="block text-sm leading-tight font-semibold text-primary">
                        {detectedHeaderGender ||
                          (gender === 'men' ? 'Men' : gender === 'women' ? 'Women' : 'Unisex')}
                      </span>
                    )}
                  </div>
                </div>
                {openSidebarSection === 'gender' ? (
                  <ChevronUp className="w-3 h-3 text-muted-foreground shrink-0" />
                ) : (
                  <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setOpenSidebarSection((prev) => (prev === 'age' ? null : 'age'))
                }
                aria-expanded={openSidebarSection === 'age'}
                className={`liquid-glass-tool-btn min-h-[58px] w-full px-2.5 py-2 rounded-xl border flex items-center justify-between gap-1.5 transition-all duration-200 cursor-pointer text-left text-foreground ${
                  openSidebarSection === 'age' ? 'border-primary/60' : 'border-border'
                } ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="w-6 h-6 rounded-lg border border-border bg-secondary/75 flex items-center justify-center text-primary shrink-0">
                    <Sparkles size={13.5} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-sm font-medium leading-tight">Age | عمر</span>
                    {ageGroup && ageGroup !== 'auto' && (
                      <span className="block text-sm leading-tight font-semibold text-primary">
                        {AGE_GROUPS.find((a) => a.id === ageGroup)?.sub || ageGroup}
                      </span>
                    )}
                  </div>
                </div>
                {openSidebarSection === 'age' ? (
                  <ChevronUp className="w-3 h-3 text-muted-foreground shrink-0" />
                ) : (
                  <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0" />
                )}
              </button>

              {openSidebarSection === 'gender' && (
                <div className="col-span-2 rounded-xl border border-border bg-card/75 p-2 grid grid-cols-1 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setGender(null);
                      setDetectedHeaderGender(null);
                      triggerHaptic('light');
                    }}
                    className={`w-full flex items-center justify-between rounded-xl border py-1 px-2.5 text-sm font-medium transition-all duration-200 cursor-pointer text-left ${
                      !gender || gender === 'auto'
                        ? 'border-primary/50 bg-primary/10 text-primary'
                        : `border-border bg-card/80 text-muted-foreground ${sidebarHoverGlowClass}`
                    }`}
                  >
                    <span>Clear / None</span>
                    {(!gender || gender === 'auto') && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                  {(
                    [
                      { id: 'men', label: 'Men | مرد', headerLabel: 'Men' },
                      { id: 'women', label: 'Women | خواتین', headerLabel: 'Women' },
                      { id: 'unisex', label: 'Unisex | سب کے لیے', headerLabel: 'Unisex' },
                    ] as const
                  ).map((item) => {
                    const isActive = gender === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (isActive) {
                            setGender(null);
                            setDetectedHeaderGender(null);
                          } else {
                            setGender(item.id);
                            setDetectedHeaderGender(item.headerLabel);
                          }
                          triggerHaptic('light');
                        }}
                        className={`w-full flex items-center justify-between rounded-xl border py-1 px-2.5 text-sm font-medium transition-all duration-200 cursor-pointer text-left ${
                          isActive
                            ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                            : `border-border bg-card/80 text-foreground ${sidebarHoverGlowClass}`
                        }`}
                      >
                        <span>{item.label}</span>
                        {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}

              {openSidebarSection === 'age' && (
                <div className="col-span-2 rounded-xl border border-border bg-card/75 p-2 grid grid-cols-1 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAgeGroup(null);
                      triggerHaptic('light');
                    }}
                    className={`w-full flex items-center justify-between rounded-xl border py-1 px-2.5 text-sm font-medium transition-all duration-200 text-left cursor-pointer ${
                      !ageGroup || ageGroup === 'auto'
                        ? 'border-primary/50 bg-primary/10 text-primary'
                        : `border-border bg-card/80 text-muted-foreground ${sidebarHoverGlowClass}`
                    }`}
                  >
                    <span>Clear / None</span>
                    {(!ageGroup || ageGroup === 'auto') && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                  {(
                    [
                      { id: 'teen', label: 'Teens (13-17) | نوعمر' },
                      { id: 'uni', label: 'Young (18-24) | نوجوان' },
                      { id: 'pro', label: 'Adults (25-39) | بالغ' },
                      { id: 'mature', label: 'Elders (40+) | بزرگ' },
                    ] as const
                  ).map((age) => {
                    const isActive = ageGroup === age.id;
                    return (
                      <button
                        key={age.id}
                        type="button"
                        onClick={() => {
                          setAgeGroup(isActive ? null : age.id);
                          triggerHaptic('light');
                        }}
                        className={`w-full flex items-center justify-between rounded-xl border py-1 px-2.5 text-sm font-medium transition-all duration-200 text-left cursor-pointer ${
                          isActive
                            ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                            : `border-border bg-card/80 text-foreground ${sidebarHoverGlowClass}`
                        }`}
                      >
                        <span>{age.label}</span>
                        {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Row 3: Skin Tone | رنگت  &  Budget | بجٹ */}
              <button
                type="button"
                onClick={() =>
                  setOpenSidebarSection((prev) => (prev === 'skinTone' ? null : 'skinTone'))
                }
                aria-expanded={openSidebarSection === 'skinTone'}
                className={`liquid-glass-tool-btn min-h-[58px] w-full px-2.5 py-2 rounded-xl border flex items-center justify-between gap-1.5 transition-all duration-200 cursor-pointer text-left text-foreground ${
                  openSidebarSection === 'skinTone' ? 'border-primary/60' : 'border-border'
                } ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="w-6 h-6 rounded-lg border border-border bg-secondary/75 flex items-center justify-center text-primary shrink-0">
                    <Palette size={13.5} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-sm font-medium leading-tight">Skin Tone | رنگت</span>
                    {skinTone && skinTone !== 'auto' && (
                      <span className="block text-sm leading-tight font-semibold text-primary">
                        {getSkinToneLabel(skinTone)}
                      </span>
                    )}
                  </div>
                </div>
                {openSidebarSection === 'skinTone' ? (
                  <ChevronUp className="w-3 h-3 text-muted-foreground shrink-0" />
                ) : (
                  <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setOpenSidebarSection((prev) => (prev === 'budget' ? null : 'budget'))
                }
                aria-expanded={openSidebarSection === 'budget'}
                className={`liquid-glass-tool-btn min-h-[58px] w-full px-2.5 py-2 rounded-xl border flex items-center justify-between gap-1.5 transition-all duration-200 cursor-pointer text-left text-foreground ${
                  openSidebarSection === 'budget' ? 'border-primary/60' : 'border-border'
                } ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="w-6 h-6 rounded-lg border border-border bg-secondary/75 flex items-center justify-center text-primary shrink-0">
                    <DollarSign size={13.5} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-sm font-medium leading-tight">Budget | بجٹ</span>
                    {budgetTier && budgetTier !== 'auto' && (
                      <span className="block text-sm leading-tight font-semibold text-primary">
                        {getBudgetTierLabel(budgetTier)}
                      </span>
                    )}
                  </div>
                </div>
                {openSidebarSection === 'budget' ? (
                  <ChevronUp className="w-3 h-3 text-muted-foreground shrink-0" />
                ) : (
                  <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0" />
                )}
              </button>

              {openSidebarSection === 'skinTone' && (
                <div className="col-span-2 rounded-xl border border-border bg-card/75 p-2 grid grid-cols-1 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSkinTone(null);
                      triggerHaptic('light');
                    }}
                    className={`w-full flex items-center justify-between gap-2 rounded-xl border py-1 px-2.5 text-sm font-medium transition-all duration-200 text-left cursor-pointer ${
                      !skinTone || skinTone === 'auto'
                        ? 'border-primary/50 bg-primary/10 text-primary'
                        : `border-border bg-card/80 text-muted-foreground ${sidebarHoverGlowClass}`
                    }`}
                  >
                    <span>Clear / None</span>
                    {(!skinTone || skinTone === 'auto') && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                  {(
                    [
                      { id: 'fair_cool', label: 'Fair | گورا', swatch: '#F5D5C0' },
                      { id: 'wheatish_medium', label: 'Wheatish | گندمی', swatch: '#D6A37A' },
                      { id: 'warm_olive', label: 'Warm / Olive | ہلکا سانولا', swatch: '#B88456' },
                      { id: 'deep_dusky', label: 'Dusky | گہرا سانولا', swatch: '#7A5035' },
                    ] as const
                  ).map((tone) => {
                    const isActive = skinTone === tone.id;
                    return (
                      <button
                        key={tone.id}
                        type="button"
                        onClick={() => {
                          setSkinTone(isActive ? null : tone.id);
                          triggerHaptic('light');
                        }}
                        className={`w-full flex items-center justify-between gap-2 rounded-xl border py-1 px-2.5 text-sm font-medium transition-all duration-200 text-left cursor-pointer ${
                          isActive
                            ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                            : `border-border bg-card/80 text-foreground ${sidebarHoverGlowClass}`
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-3 w-3 rounded-full border border-white/40 shrink-0"
                            style={{ backgroundColor: tone.swatch }}
                          />
                          <span>{tone.label}</span>
                        </div>
                        {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}

              {openSidebarSection === 'budget' && (
                <div className="col-span-2 rounded-xl border border-border bg-card/75 p-2 grid grid-cols-1 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setBudgetTier(null);
                      triggerHaptic('light');
                    }}
                    className={`w-full flex items-center justify-between gap-2 rounded-xl border py-1 px-2.5 text-sm font-medium transition-all duration-200 text-left cursor-pointer ${
                      !budgetTier || budgetTier === 'auto'
                        ? 'border-primary/50 bg-primary/10 text-primary'
                        : `border-border bg-card/80 text-muted-foreground ${sidebarHoverGlowClass}`
                    }`}
                  >
                    <span>Clear / None</span>
                    {(!budgetTier || budgetTier === 'auto') && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                  {(
                    [
                      { id: 'under_5k', label: 'Under Rs. 5,000 | پانچ ہزار سے کم' },
                      { id: '5k_15k', label: 'Rs. 5,000 – 15,000 | پانچ سے پندرہ ہزار' },
                      { id: '15k_35k', label: 'Rs. 15,000 – 35,000 | پندرہ سے پینتیس ہزار' },
                      { id: 'luxury_35k', label: 'Above Rs. 35,000 | پینتیس ہزار سے زیادہ' },
                    ] as const
                  ).map((tier) => {
                    const isActive = budgetTier === tier.id;
                    return (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => {
                          setBudgetTier(isActive ? null : tier.id);
                          triggerHaptic('light');
                        }}
                        className={`w-full flex items-center justify-between gap-2 rounded-xl border py-1 px-2.5 text-sm font-medium transition-all duration-200 text-left cursor-pointer ${
                          isActive
                            ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                            : `border-border bg-card/80 text-foreground ${sidebarHoverGlowClass}`
                        }`}
                      >
                        <span className="leading-snug">{tier.label}</span>
                        {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Row 4: Style | انداز  &  Season | موسم */}
              <button
                type="button"
                onClick={() =>
                  setOpenSidebarSection((prev) => (prev === 'style' ? null : 'style'))
                }
                aria-expanded={openSidebarSection === 'style'}
                className={`liquid-glass-tool-btn min-h-[58px] w-full px-2.5 py-2 rounded-xl border flex items-center justify-between gap-1.5 transition-all duration-200 cursor-pointer text-left text-foreground ${
                  openSidebarSection === 'style' ? 'border-primary/60' : 'border-border'
                } ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="w-6 h-6 rounded-lg border border-border bg-secondary/75 flex items-center justify-center text-primary shrink-0">
                    <Shirt size={13.5} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-sm font-medium leading-tight">Style | انداز</span>
                    {styleSelection && styleSelection !== 'auto' && (
                      <span className="block text-sm leading-tight font-semibold text-primary">
                        {getStyleSelectionLabel(styleSelection)}
                      </span>
                    )}
                  </div>
                </div>
                {openSidebarSection === 'style' ? (
                  <ChevronUp className="w-3 h-3 text-muted-foreground shrink-0" />
                ) : (
                  <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setOpenSidebarSection((prev) => (prev === 'season' ? null : 'season'))
                }
                aria-expanded={openSidebarSection === 'season'}
                className={`liquid-glass-tool-btn min-h-[58px] w-full px-2.5 py-2 rounded-xl border flex items-center justify-between gap-1.5 transition-all duration-200 cursor-pointer text-left text-foreground ${
                  openSidebarSection === 'season' ? 'border-primary/60' : 'border-border'
                } ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="w-6 h-6 rounded-lg border border-border bg-secondary/75 flex items-center justify-center text-primary shrink-0">
                    <StudioIcon name={getSeasonMeta(season).iconKey} size={13.5} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-sm font-medium leading-tight">Season | موسم</span>
                    {season && season !== 'auto' && (
                      <span className="block text-sm leading-tight font-semibold text-primary">
                        {getSeasonMeta(season).label}
                      </span>
                    )}
                  </div>
                </div>
                {openSidebarSection === 'season' ? (
                  <ChevronUp className="w-3 h-3 text-muted-foreground shrink-0" />
                ) : (
                  <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0" />
                )}
              </button>

              {openSidebarSection === 'style' && (
                <div className="col-span-2 rounded-xl border border-border bg-card/75 p-2 grid grid-cols-1 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setStyleSelection(null);
                      triggerHaptic('light');
                    }}
                    className={`w-full flex items-center justify-between gap-2 rounded-xl border py-1 px-2.5 text-sm font-medium transition-all duration-200 text-left cursor-pointer ${
                      !styleSelection || styleSelection === 'auto'
                        ? 'border-primary/50 bg-primary/10 text-primary'
                        : `border-border bg-card/80 text-muted-foreground ${sidebarHoverGlowClass}`
                    }`}
                  >
                    <span>Clear / None</span>
                    {(!styleSelection || styleSelection === 'auto') && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                  {(
                    [
                      { id: 'traditional', label: 'Desi / Traditional | دیسی / روایتی', iconKey: 'landmark' as StudioIconKey },
                      { id: 'fusion', label: 'Modern / Fusion | جدید انداز', iconKey: 'zap' as StudioIconKey },
                      { id: 'luxury', label: 'Office / Formal | دفتری / رسمی', iconKey: 'crown' as StudioIconKey },
                      { id: 'minimalist', label: 'Daily / Casual | روزمرہ / سادہ', iconKey: 'leaf' as StudioIconKey },
                    ] as const
                  ).map((pref) => {
                    const isActive = styleSelection === pref.id;
                    return (
                      <button
                        key={pref.id}
                        type="button"
                        onClick={() => {
                          setStyleSelection(isActive ? null : pref.id);
                          triggerHaptic('light');
                        }}
                        className={`w-full flex items-center justify-between gap-2 rounded-xl border py-1 px-2.5 text-sm font-medium transition-all duration-200 text-left cursor-pointer ${
                          isActive
                            ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                            : `border-border bg-card/80 text-foreground ${sidebarHoverGlowClass}`
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <StudioIcon name={pref.iconKey} size={13} strokeWidth={1.75} />
                          <span>{pref.label}</span>
                        </div>
                        {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}

              {openSidebarSection === 'season' && (
                <div className="col-span-2 rounded-xl border border-border bg-card/75 p-2 grid grid-cols-1 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSeason(null);
                      triggerHaptic('light');
                    }}
                    className={`w-full flex items-center justify-between gap-2 rounded-xl border py-1 px-2.5 text-sm font-medium transition-all duration-200 text-left cursor-pointer ${
                      !season || season === 'auto'
                        ? 'border-primary/50 bg-primary/10 text-primary'
                        : `border-border bg-card/80 text-muted-foreground ${sidebarHoverGlowClass}`
                    }`}
                  >
                    <span>Clear / None</span>
                    {(!season || season === 'auto') && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                  {(
                    [
                      { id: 'summer', label: 'Summer | گرمی', iconKey: 'sun' as StudioIconKey },
                      { id: 'winter', label: 'Winter | سردی', iconKey: 'snowflake' as StudioIconKey },
                      { id: 'monsoon', label: 'Monsoon | برسات', iconKey: 'cloud_rain' as StudioIconKey },
                      { id: 'festive', label: 'Wedding / Festive | شادی / تہوار', iconKey: 'sparkles' as StudioIconKey },
                    ] as const
                  ).map((s) => {
                    const isActive = season === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setSeason(isActive ? null : (s.id as Season));
                          triggerHaptic('light');
                        }}
                        className={`w-full flex items-center justify-between gap-2 rounded-xl border py-1 px-2.5 text-sm font-medium transition-all duration-200 text-left cursor-pointer ${
                          isActive
                            ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                            : `border-border bg-card/80 text-foreground ${sidebarHoverGlowClass}`
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <StudioIcon name={s.iconKey} size={13} strokeWidth={1.75} />
                          <span>{s.label}</span>
                        </div>
                        {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 3. Bottom Account & Sign Out Row (Matching 54px 2-Column Cards) */}
            <div className="grid grid-cols-2 gap-1.5 pt-2.5 border-t border-border/80">
              <button
                type="button"
                onClick={() => {
                  setIsMobileSidebarOpen(false);
                  setIsAuthModalOpen(true);
                }}
                className={`liquid-glass-tool-btn min-h-[54px] w-full px-2.5 py-2 rounded-xl border border-border flex items-center justify-between gap-1.5 transition-all duration-200 cursor-pointer text-left text-foreground ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="w-6 h-6 rounded-lg border border-border bg-secondary/75 flex items-center justify-center shrink-0">
                    <Database
                      size={13.5}
                      strokeWidth={1.75}
                      className={isAuthenticated ? 'text-emerald-500' : 'text-primary'}
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-sm font-medium leading-tight">
                      {user
                        ? `Studio: ${user.displayName?.split(' ')[0] || 'Active'}`
                        : guestUser
                        ? `Guest: ${guestUser.displayName.split(' ')[0]}`
                        : 'Studio Account'}
                    </span>
                    <span
                      className={`block text-sm leading-tight font-semibold ${
                        user
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : guestUser
                          ? 'text-amber-600 dark:text-amber-300'
                          : 'text-primary'
                      }`}
                    >
                      {user ? 'Active' : guestUser ? 'Guest' : 'Sign In'}
                    </span>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={handleStudioSignOut}
                className={`liquid-glass-tool-btn min-h-[54px] w-full px-2.5 py-2 rounded-xl border border-rose-500/25 bg-rose-500/8 flex items-center justify-between gap-1.5 transition-all duration-200 cursor-pointer text-left text-rose-600 dark:text-rose-300 ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="w-6 h-6 rounded-lg border border-rose-500/25 bg-rose-500/12 flex items-center justify-center shrink-0">
                    <LogOut size={13.5} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-sm font-medium leading-tight">
                      Sign Out
                    </span>
                    <span className="block text-sm leading-tight opacity-85">
                      Exit Studio
                    </span>
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Studio Canvas — Clean 3-Row Flex Workspace (Header -> Scroll Canvas -> Unified Bottom Dock) */}
      <main className="relative flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-hidden">
        {/* Single Slim Top Bar (Zero Duplicate Navigation Links) */}
        <header className="liquid-glass-navbar shrink-0 z-20 h-14 w-full max-w-full box-border px-3 flex items-center justify-between gap-2 overflow-hidden">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-hidden">
            {/* Mobile Drawer Trigger */}
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="liquid-glass-pill md:hidden rounded-xl border border-border p-2 text-foreground hover:text-primary flex items-center justify-center cursor-pointer shrink-0"
              aria-label="Open Studio Drawer"
            >
              <SlidersHorizontal size={15} className="text-primary" />
            </button>

            {/* Active Styling Context Pill */}
            <div className="liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 sm:px-3 py-1 text-sm font-medium text-foreground min-w-0 max-w-full overflow-hidden">
              {!detectedHeaderGender &&
              (!gender || gender === 'auto') &&
              (!ageGroup || ageGroup === 'auto') &&
              (!skinTone || skinTone === 'auto') &&
              (!budgetTier || budgetTier === 'auto') ? (
                <>
                  <span className="shrink-0 font-semibold text-foreground">Auto-Agent</span>
                  <span className="text-border shrink-0">•</span>
                  <span className="truncate font-semibold text-primary">
                    {getLanguageDisplayName(language)}
                  </span>
                </>
              ) : (
                <>
                  {(detectedHeaderGender || (gender && gender !== 'auto')) && (
                    <>
                      <span className="shrink-0">
                        {detectedHeaderGender
                          ? detectedHeaderGender
                          : gender === 'men'
                          ? 'Men'
                          : gender === 'women'
                          ? 'Women'
                          : 'Unisex'}
                      </span>
                      <span className="text-border shrink-0">•</span>
                    </>
                  )}
                  {ageGroup && ageGroup !== 'auto' && (
                    <>
                      <span className="shrink-0">
                        {AGE_GROUPS.find((a) => a.id === ageGroup)?.sub || ageGroup}
                      </span>
                      <span className="text-border shrink-0">•</span>
                    </>
                  )}
                  <span className="truncate font-semibold text-primary">
                    {getLanguageDisplayName(language)}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {(messages.length > 0 ||
              Boolean(
                (gender && gender !== 'auto') ||
                  (ageGroup && ageGroup !== 'auto') ||
                  (skinTone && skinTone !== 'auto') ||
                  (budgetTier && budgetTier !== 'auto') ||
                  (styleSelection && styleSelection !== 'auto') ||
                  (season && season !== 'auto')
              )) && (
              <button
                type="button"
                onClick={handleClearChat}
                className="liquid-glass-pill inline-flex items-center gap-1 rounded-full border border-border shrink-0 text-xs px-2.5 py-1 whitespace-nowrap font-semibold text-foreground hover:border-primary/45 cursor-pointer"
                title="Start a fresh styling session"
              >
                <X size={13} />
                <span>Clear | صاف کریں</span>
              </button>
            )}
          </div>
        </header>

        {/* Non-intrusive Toast Alert */}
        {toastMessage && (
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 rounded-full liquid-glass-navbar border border-primary/40 px-4 py-2 text-sm font-medium shadow-2xl flex items-center gap-2 text-foreground">
            <Info size={16} className="text-primary shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Chat / Consultation Scroll Stream */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-28 pt-5 md:px-10 md:pt-7">
          <div className="mx-auto max-w-3xl space-y-6">
            {/* Frosted Liquid Glass Welcome Studio Card */}
            <div
              className={`liquid-glass-card relative overflow-hidden rounded-3xl border border-border p-5 sm:p-7 ${
                isUrdu ? 'font-urdu text-right leading-[2.15]' : ''
              }`}
              dir={isUrdu ? 'rtl' : 'ltr'}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-3 min-w-0">
                  <BrandMonogram
                    className="w-12 h-12 shrink-0 flex items-center justify-center"
                    svgClassName="w-12 h-12 drop-shadow-sm"
                  />
                  <div className="flex flex-col justify-center min-w-0 gap-0.5">
                    <h2 className="font-display text-[18px] sm:text-[19px] font-bold tracking-tight leading-tight whitespace-nowrap text-foreground">
                      Persona<span className="bg-gradient-brand bg-clip-text text-transparent">Groom</span>{' '}
                      <span className="text-primary font-semibold">AI</span>
                    </h2>
                  </div>
                </div>
                <span className="liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-sm font-semibold tracking-wide text-foreground whitespace-nowrap">
                  <StudioIcon name={getSeasonMeta(season).iconKey} size={14} className="text-primary" />
                  <span>
                    {!detectedHeaderGender && (!gender || gender === 'auto') && (!season || season === 'auto')
                      ? 'Auto-Agent Ready'
                      : [
                          detectedHeaderGender ||
                            (gender === 'men'
                              ? 'Men'
                              : gender === 'women'
                              ? 'Women'
                              : gender === 'unisex'
                              ? 'Unisex'
                              : ''),
                          season && season !== 'auto' ? getSeasonMeta(season).label : '',
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                  </span>
                </span>
              </div>
              <p className={`text-sm text-foreground/90 max-w-2xl ${isUrdu ? 'leading-[2.15]' : 'leading-[1.85]'}`}>
                {t.welcomeDesc}
              </p>
            </div>

            {/* Conversation Stream (capped to latest 40 messages in DOM for mobile RAM stability) */}
            {messages.slice(-40).map((msg) => {
              if (msg.role === 'user') {
                const userPhotos = msg.images && msg.images.length > 0 ? msg.images : msg.image ? [msg.image] : [];
                const isMsgRtl = /[\u0600-\u06FF]/.test(msg.text || '');
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div
                      dir={isMsgRtl ? 'rtl' : 'ltr'}
                      className={`liquid-glass-bubble-user max-w-[85%] rounded-3xl rounded-br-md border border-white/25 px-5 py-3.5 text-sm text-primary-foreground ${
                        isMsgRtl ? 'font-urdu text-right leading-[2.15]' : 'leading-[1.85]'
                      }`}
                    >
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
                                <span className="rounded-full bg-black/70 px-3 py-1 text-sm text-white flex items-center gap-1 backdrop-blur-md">
                                  <Maximize2 size={13} /> View
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      <p className="font-medium">{msg.text}</p>
                      {msg.timestamp && (
                        <span className="block mt-1.5 text-sm opacity-85 text-right font-sans tabular-nums">
                          {msg.timestamp}
                        </span>
                      )}
                    </div>
                  </div>
                );
              }

              // Retryable Error Bubble (Context-Aware: Styling Analysis + Retake ONLY when photo attached)
              if (msg.isError) {
                const isPhotoError = Boolean(
                  msg.image ||
                    (msg.images && msg.images.length > 0) ||
                    msg.failedPrompt === '__LIVE_CAMERA_ANALYZE__'
                );
                return (
                  <div
                    key={msg.id}
                    className="liquid-glass-card animate-fade-in-up motion-reduce:animate-none rounded-3xl rounded-tl-md border border-amber-500/40 bg-amber-500/5 p-5 space-y-3"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-500">
                        <AlertTriangle size={18} />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <p className="text-sm font-bold uppercase tracking-wider text-amber-500">
                          {isPhotoError ? 'Styling Analysis' : 'Request Error | خرابی'}
                        </p>
                        <p className="text-sm text-foreground leading-[1.85]">
                          {sanitizeFriendlyErrorMessage(msg.error)}
                        </p>
                        {(msg.errorDetail || msg.error) && (
                          <p
                            className="text-[11px] text-muted-foreground/85 truncate font-mono"
                            title={msg.errorDetail || msg.error}
                          >
                            {msg.errorDetail || msg.error}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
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
                          className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
                        >
                          <RefreshCw size={14} />
                          <span>Retry AI Analysis</span>
                        </button>
                      ) : msg.failedPrompt ? (
                        <button
                          type="button"
                          onClick={() => {
                            setMessages((prev) => prev.filter((m) => m.id !== msg.id));
                            handleSend(msg.failedPrompt, undefined, {
                              inlineImages: msg.images,
                              hideUserMessage: true,
                            });
                          }}
                          disabled={isConsulting}
                          className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
                        >
                          <RefreshCw size={14} />
                          <span>Retry Request | دوبارہ کوشش کریں</span>
                        </button>
                      ) : null}
                      {isPhotoError && (
                        <button
                          type="button"
                          onClick={() => openUnifiedTryOn()}
                          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/75 px-4 py-2 text-sm font-semibold text-foreground hover:border-primary/45 transition cursor-pointer"
                        >
                          <Camera size={14} className="text-primary" />
                          <span>Retake Photo</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              }

              // Dynamic Intent-Based Bot Response Rendering
              const advice = msg.advice;
              if (!advice) return null;

              const hasCuratedOptions = Boolean(advice.curatedOptions && advice.curatedOptions.length > 0);
              const hasRecommendedItems = Boolean(advice.recommendedItems && advice.recommendedItems.length > 0);
              const hasPhotoAudit = Boolean(
                (advice.photoObservations && advice.photoObservations.length > 0) ||
                (advice.visualAuditVerdict &&
                  ((advice.visualAuditVerdict.whatWorksGreat && advice.visualAuditVerdict.whatWorksGreat.length > 0) ||
                   advice.visualAuditVerdict.verdictSummary))
              );

              const hasValid = (val?: string) =>
                Boolean(val && val.trim() !== '' && val.trim().toLowerCase() !== 'n/a' && val.trim().toLowerCase() !== 'none');

              const effectiveResponseType: ResponseType =
                advice.responseType === 'grooming_audit' || hasPhotoAudit
                  ? 'grooming_audit'
                  : hasCuratedOptions
                  ? 'outfit_recommendation'
                  : advice.responseType === 'outfit_recommendation' &&
                    (hasValid(advice.top) || hasValid(advice.bottom))
                  ? 'outfit_recommendation'
                  : 'chat';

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
                        <span className="text-sm font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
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
                            <div className="bg-background/85 backdrop-blur-xs px-2 py-1.5 text-sm font-medium text-foreground border-t border-border/50 flex items-center justify-between gap-1.5">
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

                  {/* Google Search Grounding Authentic Web Reference Links */}
                  {advice.groundingSources && advice.groundingSources.length > 0 && (
                    <div className="rounded-xl border border-border bg-secondary/30 p-3 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-amber-500">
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
                            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 text-sm text-foreground hover:border-primary/50 hover:text-primary transition"
                          >
                            <span className="truncate max-w-[180px]">{src.title}</span>
                            <ExternalLink size={10} className="shrink-0 opacity-70" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Nearby Shops, Markets, Pharmacies & Tailors (OpenStreetMap / Google Maps) */}
                  {advice.mapsSources && advice.mapsSources.length > 0 && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-emerald-500">
                        <MapPin size={12} />
                        <span>
                          {language === 'ur'
                            ? 'قریبی دکانیں اور درزی (نقشہ)'
                            : language === 'roman'
                            ? 'Qareebi Dukanein, Bazaars & Darzi (Maps)'
                            : 'Nearby Shops, Bazaars & Tailors (Maps)'}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {advice.mapsSources.map((mp, mIdx) => (
                          <a
                            key={mIdx}
                            href={mp.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={mp.snippet || mp.title}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-card px-2.5 py-1 text-sm text-foreground hover:border-emerald-400 hover:text-emerald-400 transition"
                          >
                            <MapPin size={10} className="shrink-0 text-emerald-400" />
                            <span className="truncate max-w-[210px]">{mp.title}</span>
                            <ExternalLink size={10} className="shrink-0 opacity-70" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Dermatological / Skincare Safety Caveat */}
                  {advice.disclaimer && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-sm text-amber-700 dark:text-amber-200 flex items-start gap-2 leading-relaxed">
                      <ShieldCheck size={14} className="text-amber-500 shrink-0 mt-0.5" />
                      <span>{advice.disclaimer}</span>
                    </div>
                  )}
                </>
              );

              const parsedLookOptions = parseMultiOptionLooks(stripAgentStateTags(advice.intro), advice);

              const renderParsedLookbookCards = (optionsPayload: { preamble: string; options: ParsedLookOption[] }) => (
                <div className="space-y-3">
                  {optionsPayload.preamble && (
                    <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
                      {optionsPayload.preamble}
                    </p>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {optionsPayload.options.map((opt) => {
                      const optionAdvice: StylingAdvice = {
                        ...advice,
                        specificTopic: opt.title,
                        top: opt.summary || opt.title,
                        intro: [opt.title, opt.summary, ...opt.details].filter(Boolean).join('\n'),
                        colorHexes: opt.colors.length > 0 ? opt.colors.map((c) => c.hex) : advice.colorHexes,
                        estimatedBudgetPkr: opt.budget || advice.estimatedBudgetPkr,
                      };
                      const lookIsUrdu = /[\u0600-\u06FF]/.test(opt.title || advice.intro || '') || isUrdu;
                      const lookLabel = lookIsUrdu ? `آپشن ${opt.index}` : `Look ${opt.index}`;
                      const saveLabel = isOutfitInWardrobe(opt.title)
                        ? lookIsUrdu
                          ? 'محفوظ ہو گیا'
                          : 'Saved in Wardrobe'
                        : lookIsUrdu
                        ? 'الماری میں محفوظ کریں'
                        : 'Save to Wardrobe';
                      return (
                        <div
                          key={opt.index}
                          className="liquid-glass-subcard rounded-2xl border border-border p-3.5 flex flex-col justify-between gap-2.5"
                        >
                          <div className="space-y-2.5">
                            <OutfitVisualCardImage
                              compact
                              language={lookIsUrdu ? 'ur' : language}
                              spec={{
                                title: opt.title,
                                garment: opt.summary || opt.title,
                                primaryColorHex: opt.colors[0]?.hex || advice.colorHexes?.[0],
                                secondaryColorHex: opt.colors[1]?.hex || advice.colorHexes?.[1],
                                gender: resolveAdviceGender(advice),
                                seedKey: `${msg.id}-parsed-${opt.index}`,
                              }}
                              onOpenLightbox={(src, caption) =>
                                setActiveLightboxImage({
                                  src,
                                  caption,
                                  advice: optionAdvice,
                                  gender: resolveAdviceGender(advice),
                                  msgId: msg.id,
                                })
                              }
                            />

                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <span className="text-sm font-bold text-primary block">
                                  {lookLabel}
                                </span>
                                <h4 className="font-display text-sm font-bold text-foreground leading-snug">
                                  {opt.title}
                                </h4>
                              </div>
                              {opt.budget && (
                                <span className="rounded-full border border-primary/30 bg-primary/12 px-2.5 py-0.5 text-sm font-semibold text-primary tabular-nums shrink-0">
                                  {opt.budget.replace(/\bPKR\b/gi, 'Rs.')}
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
                                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/70 px-2 py-0.5 text-sm font-medium text-foreground hover:border-primary/50 transition cursor-pointer"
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

                            {(opt.summary || opt.details.length > 0) && (
                              <ul className="space-y-1 text-sm text-foreground/95 leading-snug">
                                {opt.summary && (
                                  <li className="flex items-start gap-1.5">
                                    <span className="text-primary font-bold shrink-0">•</span>
                                    <span>{opt.summary}</span>
                                  </li>
                                )}
                                {opt.details.map((detail, dIdx) => (
                                  <li key={dIdx} className="flex items-start gap-1.5">
                                    <span className="text-primary font-bold shrink-0">•</span>
                                    <span>{detail}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>

                          <div className="flex items-center justify-end pt-1 border-t border-border/40">
                            <button
                              type="button"
                              onClick={() =>
                                handleSaveOutfitToWardrobe({
                                  title: opt.title,
                                  cutOrSpec: opt.summary || opt.details.join(' · '),
                                  colorHexes: opt.colors.map((c) => c.hex),
                                  occasion: advice.detectedContext?.occasion || 'Casual',
                                  adviceContext: optionAdvice,
                                })
                              }
                              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold transition cursor-pointer ${
                                isOutfitInWardrobe(opt.title)
                                  ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                  : 'border-primary/35 bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground'
                              }`}
                            >
                              {isOutfitInWardrobe(opt.title) ? <Check size={12} /> : <Shirt size={12} />}
                              <span>{saveLabel}</span>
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
                      <span className="text-sm font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                        <Shirt size={12} />
                        <span>Styled From Your Digital Wardrobe</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsWardrobeOpen(true)}
                        className="text-sm font-semibold text-primary hover:underline cursor-pointer"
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
                          {piece.imageDataUrl ? (
                            <img
                              src={piece.imageDataUrl}
                              alt={piece.title}
                              className="h-10 w-10 rounded-lg object-cover border border-border/60 shrink-0"
                            />
                          ) : (
                            <span
                              className="h-10 w-10 rounded-lg border border-border/60 flex items-center justify-center shrink-0"
                              style={{ backgroundColor: piece.colorHex }}
                            >
                              <Shirt size={15} className="text-white" />
                            </span>
                          )}
                          <div className="min-w-0 max-w-[150px]">
                            <p className="text-sm font-semibold text-foreground truncate">{piece.title}</p>
                            <div className="flex items-center gap-1 text-sm text-muted-foreground">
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

              const responseIntroText = stripAgentStateTags(advice.intro || '');
              const hasUrduScriptInCard =
                /[\u0600-\u06FF]/.test(responseIntroText) ||
                /[\u0600-\u06FF]/.test(advice.curatedOptions?.[0]?.title || '');
              const cardLang: Language =
                hasUrduScriptInCard || isUrdu
                  ? 'ur'
                  : advice.uiState?.detectedLanguage === 'Roman Urdu' || language === 'roman'
                  ? 'roman'
                  : language === 'hi'
                  ? 'hi'
                  : language === 'en_ur'
                  ? 'en_ur'
                  : 'en';

              const cardCopy =
                cardLang === 'ur'
                  ? {
                      styleGuide: 'اسٹائل مشورہ',
                      bestOptions: 'آپ کے لیے بہترین آپشنز',
                      photoGuide: 'تصویر کا جائزہ',
                      outfitGuide: 'لباس کا مشورہ',
                      listen: 'سنیں',
                      stop: 'روکیں',
                      estCostPrefix: 'اندازہ خرچ:',
                      colors: 'رنگ:',
                      copied: 'کاپی ہو گیا',
                      secFabricTailor: 'کپڑا اور سلائی',
                      secShoesWatch: 'جوتے اور گھڑی',
                      secHairSkin: 'بال اور جلد کی دیکھ بھال',
                      cardOutfitLabel: 'کپڑے',
                      cardShoesLabel: 'جوتے',
                      cardAccessoriesLabel: 'مزید چیزیں',
                      cardWhySuitsLabel: 'آپ پر کیوں جچے گا',
                      saveWardrobe: 'الماری میں محفوظ کریں',
                      savedWardrobe: 'محفوظ ہو گیا',
                      whereToBuy: 'کہاں سے خریدیں',
                      viewPhotos: 'تصاویر دیکھیں',
                      findShopMaps: 'قریبی دکان نقشے پر دیکھیں',
                      topChoices: 'بہترین انتخاب',
                      simpleSteps: 'آسان طریقے',
                      tipLabel: 'مشورہ:',
                      sendDarzi: 'درزی پرچی',
                      tryOn: 'پہن کر دیکھیں',
                      saveLook: 'محفوظ کریں',
                      savedLook: 'محفوظ ہو گیا',
                      saveRoutine: 'روٹین محفوظ کریں',
                      savedRoutine: 'روٹین محفوظ ہو گئی',
                      findNearbyShop: 'قریبی دکانیں',
                      finding: 'تلاش جاری ہے...',
                      moreTools: 'مزید ٹولز',
                      copy: 'کاپی کریں',
                      photoAnalyzer: 'تصویر چیک کریں',
                      view3d: 'تھری ڈی دیکھیں',
                      aiConcept: 'نئی تصویر',
                      generating: 'تیار ہو رہا ہے...',
                      findShops: 'دکانیں دیکھیں',
                      refPhotos: 'حوالہ تصاویر',
                      uploadPhotoBtn: 'اپنی تصویر اپ لوڈ کریں',
                      selectedDetailsTitle: 'منتخب لباس کی تفصیل',
                      photoAuditTag: 'تصویر کا جائزہ',
                      auditSec1: '1. پروفائل اور رنگت',
                      auditSec2: '2. جو چیز اچھی لگ رہی ہے',
                      auditSec3: '3. بال، داڑھی اور جلد کے مشورے',
                      auditSec4: '4. لباس اور سلائی میں بہتری',
                      genderLabel: 'جنس:',
                      ageLabel: 'عمر:',
                      skinToneLabel: 'رنگت:',
                      refineLabel: 'بہتری کی گنجائش:',
                      darziBlueprintLabel: 'درزی سلائی گائیڈ',
                      whatINotice: 'تصویر میں نمایاں باتیں',
                      tailoredUpgrades: 'بہتر انداز اور سلائی کے مشورے',
                      groomingAccents: 'گرومنگ اور انداز:',
                      colorBalance: 'رنگوں کا توازن:',
                      viewGoogleRefs: 'گوگل پر مزید تصاویر دیکھیں',
                      studioArchive: 'اسٹائل ریکارڈ',
                      fallbackGreat1: 'تصویر میں چہرے کا زاویہ اور انداز صاف نظر آ رہا ہے۔',
                      fallbackGreat2: 'قدرتی رنگت کے مطابق ہلکے اور گہرے رنگ اچھے لگیں گے۔',
                      fallbackGrooming1: 'سائیڈز صاف رکھیں تاکہ چہرے کی بناوٹ نمایاں رہے۔',
                      fallbackGrooming2: 'سعید غنی نیم فیس واش یا ہلکا کلینزر روزانہ استعمال کریں۔',
                      fallbackGrooming3: 'رات کو ہلکا ایلو ویرا جیل لگائیں تاکہ جلد تروتازہ رہے۔',
                      fallbackOutfit1: 'آپ کی رنگت کے ساتھ گہرا سبز، نیوی یا سفید رنگ خوب جچتا ہے۔',
                      fallbackOutfit2: 'سادہ بین کالر اور صاف کندھے کی سلائی زیادہ بہتر لگتی ہے۔',
                    }
                  : cardLang === 'roman'
                  ? {
                      styleGuide: 'Style Mashwara',
                      bestOptions: 'Aap Ke Liye Behtareen Options',
                      photoGuide: 'Photo ka Jaiza',
                      outfitGuide: 'Kapron ka Mashwara',
                      listen: 'Sunein',
                      stop: 'Rokein',
                      estCostPrefix: 'Andaza Kharcha:',
                      colors: 'Rang:',
                      copied: 'Copied',
                      secFabricTailor: 'Kapra aur Silai',
                      secShoesWatch: 'Jootay aur Ghari',
                      secHairSkin: 'Baal aur Jild ki Dekhbhaal',
                      cardOutfitLabel: 'Kapray',
                      cardShoesLabel: 'Jootay',
                      cardAccessoriesLabel: 'Mazeed Cheezein',
                      cardWhySuitsLabel: 'Aap Par Kyun Jachega',
                      saveWardrobe: 'Wardrobe mein Save Karein',
                      savedWardrobe: 'Wardrobe mein Saved',
                      whereToBuy: 'Kahan Se Khareedein',
                      viewPhotos: 'Photos Dekhein',
                      findShopMaps: 'Qareebi Dukaan Maps Par',
                      topChoices: 'Behtareen Intikhab',
                      simpleSteps: 'Asaan Tariqay',
                      tipLabel: 'Mashwara:',
                      sendDarzi: 'Darzi Parchi',
                      tryOn: 'Pehen Kar Dekhein',
                      saveLook: 'Mehfooz Karein',
                      savedLook: 'Saved',
                      saveRoutine: 'Routine Save Karein',
                      savedRoutine: 'Routine Saved',
                      findNearbyShop: 'Qareebi Dukaan',
                      finding: 'Dhoond raha hoon...',
                      moreTools: 'Mazeed Tools',
                      copy: 'Copy Karein',
                      photoAnalyzer: 'Photo Check Karein',
                      view3d: '3D Mein Dekhein',
                      aiConcept: 'Nayi Tasveer',
                      generating: 'Ban raha hai...',
                      findShops: 'Dukaanein Dekhein',
                      refPhotos: 'Reference Photos',
                      uploadPhotoBtn: 'Apni Photo Upload Karein',
                      selectedDetailsTitle: 'Pasand Kiye Gaye Outfit Ki Tafseel',
                      photoAuditTag: 'Photo Jaiza',
                      auditSec1: '1. Profile aur Skin Tone',
                      auditSec2: '2. Jo Pehle Se Acha Lag Raha Hai',
                      auditSec3: '3. Baal, Daari aur Skin Tips',
                      auditSec4: '4. Outfit aur Darzi Fit Tips',
                      genderLabel: 'Gender:',
                      ageLabel: 'Age:',
                      skinToneLabel: 'Skin Tone:',
                      refineLabel: 'Behtari ke Points:',
                      darziBlueprintLabel: 'Darzi Silai Guide',
                      whatINotice: 'Photo mein Jo Nazar Aaya',
                      tailoredUpgrades: 'Behtar Grooming aur Fit Tips',
                      groomingAccents: 'Grooming aur Details:',
                      colorBalance: 'Rangon ka Match:',
                      viewGoogleRefs: 'Google Par Asal Photos Dekhein',
                      studioArchive: 'Style Record',
                      fallbackGreat1: 'Photo mein face framing aur natural look saaf nazar aa raha hai.',
                      fallbackGreat2: 'Aap ki skin tone par saaf aur balanced colors bohat suite karte hain.',
                      fallbackGrooming1: 'Baal aur daari ki sides saaf rakhein taake jawline sharp lage.',
                      fallbackGrooming2: 'Saeed Ghani Neem facewash (PKR 600) daily oil control ke liye best hai.',
                      fallbackGrooming3: 'Raat ko halka aloe ya cucumber gel lagayein taake skin fresh rahe.',
                      fallbackOutfit1: 'Aap ki skin tone par olive green, navy blue ya off-white acha lagega.',
                      fallbackOutfit2: 'Saaf ban collar aur seedha shoulder cut silwayein.',
                    }
                  : {
                      styleGuide: 'Style Guide',
                      bestOptions: 'Best Options For You',
                      photoGuide: 'Photo Style Review',
                      outfitGuide: 'Outfit Guide',
                      listen: 'Listen',
                      stop: 'Stop',
                      estCostPrefix: 'Est. Cost:',
                      colors: 'Colors:',
                      copied: 'Copied',
                      secFabricTailor: 'Fabric & Tailoring',
                      secShoesWatch: 'Shoes & Accessories',
                      secHairSkin: 'Hair & Skin Care',
                      cardOutfitLabel: 'Outfit',
                      cardShoesLabel: 'Shoes',
                      cardAccessoriesLabel: 'Accessories',
                      cardWhySuitsLabel: 'Why It Suits You',
                      saveWardrobe: 'Save to Wardrobe',
                      savedWardrobe: 'Saved in Wardrobe',
                      whereToBuy: 'Where to Buy',
                      viewPhotos: 'View Photos',
                      findShopMaps: 'Find Nearest Shop',
                      topChoices: 'Top Recommended Choices',
                      simpleSteps: 'Simple Steps',
                      tipLabel: 'Tip:',
                      sendDarzi: 'Darzi Slip',
                      tryOn: 'Virtual Try-On',
                      saveLook: 'Save Look',
                      savedLook: 'Saved',
                      saveRoutine: 'Save Routine',
                      savedRoutine: 'Routine Saved',
                      findNearbyShop: 'Find Nearby Shop',
                      finding: 'Finding...',
                      moreTools: 'More Tools',
                      copy: 'Copy',
                      photoAnalyzer: 'Photo Analyzer',
                      view3d: '3D View',
                      aiConcept: 'New Image',
                      generating: 'Generating...',
                      findShops: 'Find Shops',
                      refPhotos: 'Reference Photos',
                      uploadPhotoBtn: 'Upload Your Photo',
                      selectedDetailsTitle: 'Selected Look Details',
                      photoAuditTag: 'Photo Review',
                      auditSec1: '1. Profile & Skin Tone',
                      auditSec2: '2. What Already Works',
                      auditSec3: '3. Hair, Beard & Skin Tips',
                      auditSec4: '4. Outfit & Darzi Fit Tips',
                      genderLabel: 'Gender:',
                      ageLabel: 'Age:',
                      skinToneLabel: 'Skin Tone:',
                      refineLabel: 'Things to Improve:',
                      darziBlueprintLabel: 'Darzi Stitching Guide',
                      whatINotice: 'What Stands Out in Your Photo',
                      tailoredUpgrades: 'Grooming & Fit Upgrades',
                      groomingAccents: 'Grooming / Accents:',
                      colorBalance: 'Color Balance:',
                      viewGoogleRefs: 'View Reference Outfits on Google',
                      studioArchive: 'Style Archive',
                      fallbackGreat1: 'Clear framing and natural proportions are visible in your photo.',
                      fallbackGreat2: 'Your undertone pairs easily with balanced, clean outfit shades.',
                      fallbackGrooming1: 'Keep sideburns tidy and beard edges natural for a sharp jawline.',
                      fallbackGrooming2: 'Use Saeed Ghani Neem Face Wash (PKR 600) daily for gentle oil control.',
                      fallbackGrooming3: 'Apply light aloe or cucumber gel at night to keep skin fresh.',
                      fallbackOutfit1: 'Pair with shades that lift your skin tone like olive, navy, or ivory.',
                      fallbackOutfit2: 'Ask your Darzi for a neat ban collar and clean shoulder line.',
                    };

              const formatPakistaniBudgetLabel = (rawBudget?: string) => {
                if (!rawBudget) return '';
                let cleaned = rawBudget
                  .replace(/^(?:Est\.?\s*(?:Cost)?|اندازہ خرچ\s*:?|Andaza Kharcha\s*:?)\s*/i, '')
                  .replace(/\bPKR\b/gi, 'Rs.')
                  .replace(/\s*-\s*/g, ' – ')
                  .trim();
                if (cleaned && !/^(?:Rs\.?|PKR)/i.test(cleaned)) {
                  cleaned = `Rs. ${cleaned}`;
                }
                return `${cardCopy.estCostPrefix} ${cleaned}`;
              };

              const renderTopRightListenButton = () => {
                const isSpeaking = playingAudioMsgId === msg.id;
                const rawCardGender =
                  advice.uiState?.detectedGender ||
                  advice.visualAuditVerdict?.detectedProfile?.gender ||
                  advice.detectedContext?.gender ||
                  '';
                const resolvedCardGenderBadge: 'Men' | 'Women' | null =
                  /\b(women|woman|female|ladies)\b|خواتین|عورت/i.test(rawCardGender)
                    ? 'Women'
                    : /\b(men|man|male|boys|gents)\b|مرد/i.test(rawCardGender)
                    ? 'Men'
                    : gender === 'women'
                    ? 'Women'
                    : gender === 'men'
                    ? 'Men'
                    : null;
                const activeBadgeGender: 'male' | 'female' | null = resolvedCardGenderBadge
                  ? hasManualVoiceChoice
                    ? sharedVoiceGender
                    : resolvedCardGenderBadge === 'Men'
                    ? 'male'
                    : 'female'
                  : null;
                return (
                  <div className="inline-flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handlePlayNaturalVoice(advice, msg.id, cardLang)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold transition cursor-pointer shrink-0 whitespace-nowrap ${
                        isSpeaking
                          ? 'bg-primary text-primary-foreground shadow-sm'
                          : 'border border-border bg-secondary/75 text-foreground hover:border-primary/45 hover:text-primary'
                      }`}
                      title={isSpeaking ? cardCopy.stop : cardCopy.listen}
                      aria-label={isSpeaking ? cardCopy.stop : cardCopy.listen}
                    >
                      {isSpeaking ? (
                        <>
                          <span className="flex items-center gap-0.5 h-3.5" aria-hidden="true">
                            <span className="w-0.5 h-2 rounded-full bg-primary-foreground animate-pulse" />
                            <span className="w-0.5 h-3.5 rounded-full bg-primary-foreground animate-pulse" />
                            <span className="w-0.5 h-2.5 rounded-full bg-primary-foreground animate-pulse" />
                          </span>
                          <span>{cardCopy.stop}</span>
                        </>
                      ) : (
                        <>
                          <Volume2 size={14} className="text-primary shrink-0" />
                          <span>{cardCopy.listen}</span>
                        </>
                      )}
                    </button>

                    {activeBadgeGender && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const next = activeBadgeGender === 'female' ? 'male' : 'female';
                          if (isSpeaking) stopAllActiveAudio();
                          setHasManualVoiceChoice(true);
                          setSelectedVoiceGender(next);
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-secondary/60 hover:bg-secondary px-2 py-0.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition cursor-pointer"
                        title={`Voice: currently ${activeBadgeGender === 'male' ? 'Male (Puck / Asad)' : 'Female (Aoede / Uzma)'}. Click to switch.`}
                      >
                        <span>{activeBadgeGender === 'male' ? '👨 Male' : '👩 Female'}</span>
                      </button>
                    )}
                  </div>
                );
              };

              const renderLiveWeatherPill = () => {
                const lw = advice.liveWeather;
                if (!lw || !lw.area) return null;
                return (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-sm font-semibold text-emerald-600 dark:text-emerald-300">
                    <MapPin size={11} className="shrink-0" />
                    <span>
                      {lw.area}
                      {lw.tempC !== null && lw.tempC !== undefined ? ` • ${lw.tempC}°C` : ''} ({lw.condition})
                    </span>
                  </span>
                );
              };

              const renderDetectedContextStrip = () => {
                const ctx = advice.detectedContext;
                if (!ctx) return null;
                const userSelectedGender = Boolean(gender && gender !== 'auto');
                const userSelectedOccasion = Boolean(styleSelection && styleSelection !== 'auto');
                const isGenericUnisex = /^(?:unisex|unknown|auto)$/i.test((ctx.gender || '').trim());
                const isGenericEveryday = /^(everyday|general|general styling|casual styling)$/i.test(
                  (ctx.occasion || '').trim()
                );

                const cleanGenderRaw =
                  ctx.gender &&
                  !/auto-detect|smart-infer/i.test(ctx.gender) &&
                  (!isGenericUnisex || (userSelectedGender && userSelectedOccasion))
                    ? /menswear|\bmen\b|\bmale\b/i.test(ctx.gender)
                      ? 'Men'
                      : /womenswear|\bwomen\b|\bfemale\b/i.test(ctx.gender)
                      ? 'Women'
                      : ctx.gender.trim()
                    : '';
                const cleanGender =
                  cardLang === 'ur'
                    ? cleanGenderRaw === 'Men'
                      ? 'مرد'
                      : cleanGenderRaw === 'Women'
                      ? 'خواتین'
                      : cleanGenderRaw
                    : cleanGenderRaw;
                const cleanAge =
                  ctx.ageGroup && !/auto-detect|contextual/i.test(ctx.ageGroup)
                    ? ctx.ageGroup
                        .replace(/^(teen|uni\s*\/\s*young\s*adult|pro|mature)\s*\(([^)]+)\)$/i, '$2')
                        .trim()
                    : '';
                const cleanOccasion =
                  ctx.occasion &&
                  !/auto-detect|general styling|winter care needed/i.test(ctx.occasion) &&
                  (!isGenericEveryday || (userSelectedGender && userSelectedOccasion))
                    ? ctx.occasion.trim()
                    : '';
                const isGroomingTopic =
                  advice.uiState?.topicType === 'grooming' ||
                  advice.detectedIntent === 'grooming_skincare_hair' ||
                  advice.category === 'grooming' ||
                  Boolean(advice.recommendedItems?.length);
                const rawSkinType = isGroomingTopic && ctx.skinType ? ctx.skinType.trim() : '';
                const cleanSkinType =
                  rawSkinType &&
                  !(
                    (cardLang === 'roman' || cardLang === 'ur') &&
                    /(?:normal\s*\/\s*combination|winter\s*care\s*needed|care\s*needed)/i.test(rawSkinType)
                  )
                    ? rawSkinType
                    : '';
                const cleanBudget =
                  ctx.budget && !/flexible tiered|auto-detect/i.test(ctx.budget)
                    ? ctx.budget.trim()
                    : '';
                const parts = [cleanGender, cleanAge, cleanSkinType || cleanOccasion, cleanBudget].filter(Boolean);
                if (parts.length === 0) return null;
                return (
                  <p className="text-sm font-medium text-muted-foreground tracking-wide mt-0.5">
                    {parts.join(' • ')}
                  </p>
                );
              };

              const renderVisualAuditVerdictBlock = () => {
                const rawVerdict = advice.visualAuditVerdict;
                const cleanSummary = (rawVerdict?.verdictSummary || '').trim();
                const cleanGreat = Array.isArray(rawVerdict?.whatWorksGreat)
                  ? rawVerdict.whatWorksGreat.map((s) => s.trim()).filter(Boolean)
                  : [];
                const cleanHoldback = Array.isArray(rawVerdict?.clashingOrHoldback)
                  ? rawVerdict.clashingOrHoldback.map((s) => s.trim()).filter(Boolean)
                  : [];
                const cleanGrooming = Array.isArray(rawVerdict?.groomingBeardSkincare) && rawVerdict.groomingBeardSkincare.length > 0
                  ? rawVerdict.groomingBeardSkincare.map((s) => s.trim()).filter(Boolean)
                  : Array.isArray(advice.groomingTips) && advice.groomingTips.length > 0
                  ? advice.groomingTips.map((s) => s.trim()).filter(Boolean)
                  : Array.isArray(advice.styleTips) && advice.styleTips.length > 0
                  ? advice.styleTips.map((s) => s.trim()).filter(Boolean)
                  : [];
                const cleanOutfitDarzi = Array.isArray(rawVerdict?.outfitUpgradesAndDarzi) && rawVerdict.outfitUpgradesAndDarzi.length > 0
                  ? rawVerdict.outfitUpgradesAndDarzi.map((s) => s.trim()).filter(Boolean)
                  : [advice.darziTip, advice.color, advice.fabricRecommendation].filter(Boolean) as string[];
                const cleanBlueprint = (rawVerdict?.darziBlueprintIfUnstitched || '').trim();

                // Section 1: Detected Profile & Skin Tone extraction
                const rawGenderCandidate =
                  rawVerdict?.detectedProfile?.gender ||
                  advice.uiState?.detectedGender ||
                  advice.detectedContext?.gender ||
                  detectedHeaderGender ||
                  (gender && gender !== 'auto' ? (gender === 'women' ? 'Women' : gender === 'men' ? 'Men' : '') : '');
                const rawGender = /^(?:unisex|unknown|auto|detected profile)$/i.test(rawGenderCandidate.trim())
                  ? ''
                  : rawGenderCandidate.trim();

                const rawAge =
                  rawVerdict?.detectedProfile?.ageGroup ||
                  advice.uiState?.detectedAgeGroup ||
                  advice.detectedContext?.ageGroup ||
                  (ageGroup && ageGroup !== 'auto'
                    ? ageGroup === 'teen'
                      ? 'Teens (13–17 yrs)'
                      : ageGroup === 'uni'
                      ? 'Young Adults (18–24 yrs)'
                      : ageGroup === 'pro'
                      ? 'Professionals (25–39 yrs)'
                      : 'Mature (40+ yrs)'
                    : '');

                const rawToneId =
                  rawVerdict?.detectedProfile?.skinTone ||
                  advice.uiState?.detectedSkinTone ||
                  advice.detectedContext?.skinTone ||
                  (skinTone && skinTone !== 'auto' ? skinTone : null);

                const matchedToneObj = SKIN_TONE_OPTIONS.find((t) => t.id === rawToneId);
                const toneLabel =
                  rawVerdict?.detectedProfile?.skinToneLabel ||
                  matchedToneObj?.label ||
                  (rawToneId ? String(rawToneId).replace(/_/g, ' ') : '');
                const toneSwatch = matchedToneObj?.swatch || '#D6A37A';

                // Section 2: Ensure 2 bullets for What Works Great
                let finalGreat = cleanGreat;
                if (finalGreat.length === 0 && advice.photoObservations && advice.photoObservations.length > 0) {
                  finalGreat = advice.photoObservations.slice(0, 2);
                }
                if (finalGreat.length === 0) {
                  finalGreat = [cardCopy.fallbackGreat1, cardCopy.fallbackGreat2];
                }

                // Section 3: Grooming, Beard & Skincare Tips fallback if empty
                let finalGrooming = cleanGrooming;
                if (finalGrooming.length === 0) {
                  finalGrooming = [
                    cardCopy.fallbackGrooming1,
                    cardCopy.fallbackGrooming2,
                    cardCopy.fallbackGrooming3,
                  ];
                }

                // Section 4: Outfit Upgrades & Darzi Fit Tips fallback if empty
                let finalOutfitDarzi = cleanOutfitDarzi;
                if (finalOutfitDarzi.length === 0) {
                  finalOutfitDarzi = [cardCopy.fallbackOutfit1, cardCopy.fallbackOutfit2];
                }

                return (
                  <div className="space-y-3.5">
                    {/* SECTION 1: Profile & Skin Tone */}
                    <div className="liquid-glass-subcard rounded-2xl border border-primary/25 p-4 bg-secondary/45 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-primary flex items-center gap-1.5">
                          <Eye size={15} />
                          <span>{cardCopy.auditSec1}</span>
                        </span>
                        <span className="text-sm font-semibold text-primary bg-primary/10 px-2.5 py-0.5 rounded-full border border-primary/20">
                          {cardCopy.photoAuditTag}
                        </span>
                      </div>
                      {(rawGender || rawAge || toneLabel) && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {rawGender && (
                            <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">
                              <User size={14} className="shrink-0" />
                              <span>{cardCopy.genderLabel}</span>
                              <span className="font-bold text-foreground">{rawGender}</span>
                            </div>
                          )}
                          {rawAge && (
                            <div className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/85 px-3 py-1 text-sm font-semibold text-foreground">
                              <Sparkles size={14} className="text-primary shrink-0" />
                              <span>{cardCopy.ageLabel}</span>
                              <span className="font-medium text-foreground">{rawAge}</span>
                            </div>
                          )}
                          {toneLabel && (
                            <div className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/85 px-3 py-1 text-sm font-semibold text-foreground">
                              <span
                                className="h-3 w-3 rounded-full border border-black/20 shrink-0"
                                style={{ backgroundColor: toneSwatch }}
                              />
                              <span>{cardCopy.skinToneLabel}</span>
                              <span className="font-medium text-foreground">{toneLabel}</span>
                            </div>
                          )}
                        </div>
                      )}
                      {cleanSummary && (
                        <p className="text-sm font-medium text-foreground/95 leading-[1.85] pt-1.5 border-t border-border/50">
                          {cleanSummary}
                        </p>
                      )}
                    </div>

                    {/* SECTION 2: What Already Works */}
                    <div className="liquid-glass-subcard rounded-2xl border border-emerald-500/25 bg-emerald-500/8 p-4 space-y-2">
                      <div className="flex items-center gap-1.5 text-sm font-bold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 size={16} strokeWidth={2} />
                        <span>{cardCopy.auditSec2}</span>
                      </div>
                      <ul className="space-y-2 text-sm text-foreground">
                        {finalGreat.slice(0, 3).map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                            <span className="leading-[1.85]">{item}</span>
                          </li>
                        ))}
                      </ul>
                      {cleanHoldback.length > 0 && (
                        <div className="mt-2.5 pt-2 border-t border-emerald-500/20 space-y-1.5">
                          <span className="text-sm font-bold text-amber-500 flex items-center gap-1">
                            <AlertTriangle size={14} />
                            <span>{cardCopy.refineLabel}</span>
                          </span>
                          <ul className="space-y-1.5 text-sm text-foreground">
                            {cleanHoldback.map((item, idx) => (
                              <li key={idx} className="leading-[1.85]">• {item}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {/* SECTION 3: Hair, Beard & Skincare Tips */}
                    <div className="liquid-glass-subcard rounded-2xl border border-primary/25 bg-primary/8 p-4 space-y-2.5">
                      <div className="flex items-center gap-1.5 text-sm font-bold text-primary">
                        <Scissors size={16} strokeWidth={2} />
                        <span>{cardCopy.auditSec3}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {finalGrooming.map((tip, idx) => (
                          <div
                            key={idx}
                            className="flex items-start gap-2 text-sm text-foreground bg-card/85 p-3 rounded-xl border border-border/60"
                          >
                            <span className="text-primary font-bold shrink-0 mt-0.5">•</span>
                            <span className="leading-[1.85]">{tip}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* SECTION 4: Outfit Upgrades & Darzi Fit Tips */}
                    <div className="liquid-glass-subcard rounded-2xl border border-blue-500/25 bg-blue-500/8 p-4 space-y-2.5">
                      <div className="flex items-center gap-1.5 text-sm font-bold text-blue-600 dark:text-blue-400">
                        <Shirt size={16} strokeWidth={2} />
                        <span>{cardCopy.auditSec4}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {finalOutfitDarzi.map((tip, idx) => (
                          <div
                            key={idx}
                            className="flex items-start gap-2 text-sm text-foreground bg-card/85 p-3 rounded-xl border border-border/60"
                          >
                            <span className="text-blue-500 font-bold shrink-0 mt-0.5">•</span>
                            <span className="leading-[1.85]">{tip}</span>
                          </div>
                        ))}
                      </div>
                      {cleanBlueprint && (
                        <div className="rounded-xl border border-blue-500/20 bg-card/85 p-3.5 space-y-1 mt-1">
                          <span className="text-sm font-bold text-blue-500 flex items-center gap-1.5">
                            <Scissors size={14} />
                            <span>{cardCopy.darziBlueprintLabel}</span>
                          </span>
                          <p className="text-sm text-foreground leading-[1.85]">
                            {cleanBlueprint}
                          </p>
                        </div>
                      )}
                    </div>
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
                      <span className="text-sm font-bold uppercase tracking-wider text-primary block">
                        {table.title}
                      </span>
                    )}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-border/80 text-sm uppercase tracking-wider text-muted-foreground">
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

                const buildOptionAdvice = (opt: CuratedOutfitOption): StylingAdvice => ({
                  ...advice,
                  specificTopic: opt.title,
                  top: `${opt.title} — ${opt.outfitCutAndSilhouette}`,
                  bottom: opt.outfitCutAndSilhouette,
                  footwear: opt.footwearAndSocks,
                  accessories: [opt.accessoriesAndHardware, opt.fragranceLayering].filter(Boolean).join(' · '),
                  color: opt.colorAndSkinTone,
                  colorHexes: opt.colorHexes?.length ? opt.colorHexes : advice.colorHexes,
                  fabricRecommendation: opt.seasonAndFabric,
                  darziTip: opt.darziPrecision,
                  estimatedBudgetPkr: opt.estimatedBudgetPkr,
                });

                return (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-primary">
                        {cardCopy.bestOptions} ({options.length})
                      </span>
                    </div>

                    {/* ALL Requested Outfit Cards Shown ONCE With Top Image + Short Bullets */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {options.map((opt, idx) => {
                        const isActive = idx === activeIdx;
                        const optSwatches = resolveVisualColorSwatches(
                          [opt.colorAndSkinTone, opt.title],
                          opt.colorHexes
                        );
                        const dotHexes =
                          opt.colorHexes && opt.colorHexes.length > 0
                            ? opt.colorHexes
                            : optSwatches.map((s) => s.hex);

                        const cardBullets = [
                          {
                            label: cardCopy.cardOutfitLabel,
                            text: [opt.outfitCutAndSilhouette, opt.seasonAndFabric, opt.darziPrecision]
                              .filter(Boolean)
                              .join(' · '),
                          },
                          {
                            label: cardCopy.cardShoesLabel,
                            text: opt.footwearAndSocks || '',
                          },
                          {
                            label: cardCopy.cardAccessoriesLabel,
                            text: [opt.accessoriesAndHardware, opt.fragranceLayering]
                              .filter(Boolean)
                              .join(' · '),
                          },
                          {
                            label: cardCopy.cardWhySuitsLabel,
                            text: [opt.vibeSummary, opt.colorAndSkinTone, opt.hairStyling, opt.groomingOrMakeup]
                              .filter(Boolean)
                              .slice(0, 2)
                              .join(' · '),
                          },
                        ].filter((b) => b.text && b.text.trim());

                        return (
                          <div
                            key={`${opt.title}-${idx}`}
                            role="button"
                            tabIndex={0}
                            onClick={() => {
                              setSelectedOptionByMsgId((prev) => ({ ...prev, [msgKey]: idx }));
                              triggerHaptic('light');
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedOptionByMsgId((prev) => ({ ...prev, [msgKey]: idx }));
                                triggerHaptic('light');
                              }
                            }}
                            className={`rounded-2xl border p-3 transition cursor-pointer flex flex-col justify-between gap-2.5 ${
                              isActive
                                ? 'border-primary bg-primary/8 ring-1 ring-primary/30 shadow-sm'
                                : 'liquid-glass-subcard border-border/80 hover:border-primary/50'
                            }`}
                          >
                            <div className="space-y-2">
                              <OutfitVisualCardImage
                                compact
                                language={cardLang}
                                spec={{
                                  title: opt.title,
                                  garment: opt.outfitCutAndSilhouette,
                                  fabric: opt.seasonAndFabric,
                                  colorName: opt.colorAndSkinTone,
                                  primaryColorHex: opt.colorHexes?.[0] || advice.colorHexes?.[0],
                                  secondaryColorHex: opt.colorHexes?.[1] || advice.colorHexes?.[1],
                                  gender: resolveAdviceGender(advice),
                                  searchQuery: opt.searchQuery,
                                  seedKey: `${msgKey}-${idx}`,
                                }}
                                onOpenLightbox={(src, caption) =>
                                  setActiveLightboxImage({
                                    src,
                                    caption,
                                    advice: buildOptionAdvice(opt),
                                    gender: resolveAdviceGender(advice),
                                    msgId: msg.id,
                                  })
                                }
                              />

                              <div>
                                <h4 className="font-display text-sm font-bold text-foreground leading-snug">
                                  {opt.title}
                                </h4>
                                {opt.estimatedBudgetPkr && (
                                  <p className="text-sm font-semibold text-primary tabular-nums mt-0.5">
                                    {formatPakistaniBudgetLabel(opt.estimatedBudgetPkr)}
                                  </p>
                                )}
                              </div>

                              {/* Concise Single-Language Bullets (Displayed Once Inside Card) */}
                              <ul className="space-y-1.5 text-sm text-foreground/95 leading-snug">
                                {opt.vibeSummary && cardBullets.length === 0 && (
                                  <li className="flex items-start gap-1.5">
                                    <span className="text-primary font-bold shrink-0">•</span>
                                    <span>{opt.vibeSummary}</span>
                                  </li>
                                )}
                                {cardBullets.map((b, bIdx) => (
                                  <li key={bIdx} className="flex items-start gap-1.5">
                                    <span className="text-primary font-bold shrink-0">•</span>
                                    <span>
                                      <strong className="text-primary">{b.label}: </strong>
                                      {b.text}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            <div className="space-y-2 pt-2 border-t border-border/40">
                              {dotHexes.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-sm text-muted-foreground">{cardCopy.colors}</span>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {dotHexes.slice(0, 4).map((hex, hIdx) => {
                                      const matchedName =
                                        colorNamesByHex[hex.toUpperCase()] || optSwatches[hIdx]?.name;
                                      return (
                                        <span
                                          key={hIdx}
                                          title={matchedName ? `${matchedName} (${hex})` : hex}
                                          className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-card/60 px-1.5 py-0.5 text-xs text-foreground"
                                        >
                                          <span
                                            className="h-3 w-3 rounded-full border border-black/20 shrink-0"
                                            style={{ backgroundColor: hex }}
                                          />
                                          {matchedName && (
                                            <span className="max-w-[85px] truncate">{matchedName}</span>
                                          )}
                                        </span>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              <div
                                className="flex flex-wrap items-center justify-between gap-2"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {opt.whereToBuy ? (
                                  <span className="text-sm text-muted-foreground flex items-center gap-1 min-w-0">
                                    <ShoppingBag size={12} className="text-primary shrink-0" />
                                    <span className="truncate">{opt.whereToBuy}</span>
                                  </span>
                                ) : (
                                  <span />
                                )}

                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSaveOutfitToWardrobe({
                                      title: opt.title,
                                      cutOrSpec: opt.outfitCutAndSilhouette,
                                      fabric: opt.seasonAndFabric,
                                      colorText: opt.colorAndSkinTone,
                                      colorHexes: opt.colorHexes,
                                      footwear: opt.footwearAndSocks,
                                      accessories: opt.accessoriesAndHardware,
                                      occasion: advice.detectedContext?.occasion || 'Casual',
                                      adviceContext: buildOptionAdvice(opt),
                                    })
                                  }
                                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-sm font-semibold transition cursor-pointer shrink-0 ${
                                    isOutfitInWardrobe(opt.title)
                                      ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                      : 'border-primary/40 bg-primary/12 text-primary hover:bg-primary hover:text-primary-foreground'
                                  }`}
                                >
                                  {isOutfitInWardrobe(opt.title) ? <Check size={12} /> : <Shirt size={12} />}
                                  <span>
                                    {isOutfitInWardrobe(opt.title)
                                      ? cardCopy.savedWardrobe
                                      : cardCopy.saveWardrobe}
                                  </span>
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              };

              const renderRecommendedItemsBlock = () => {
                const items = advice.recommendedItems;
                if (!items || items.length === 0) return null;
                const recMsgKey = String(msg.id);
                const activeRecIdx = Math.min(
                  selectedRecommendedItemByMsgId[recMsgKey] ?? 0,
                  items.length - 1
                );

                return (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-primary flex items-center gap-1.5">
                        <Sparkles size={14} />
                        <span>{cardCopy.topChoices} ({items.length})</span>
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {items.map((item, idx) => {
                        const isItemSelected = idx === activeRecIdx;
                        const itemSwatches = resolveVisualColorSwatches(
                          [item.name, item.whyItWorks],
                          item.colorHexes
                        );
                        const primaryHex = itemSwatches[0]?.hex || item.colorHexes?.[0] || '#0F766E';
                        const secondaryHex = itemSwatches[1]?.hex || item.colorHexes?.[1] || '#D4AF37';
                        const googlePhotoUrl = `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(
                          item.searchQuery || `${item.name} Pakistan`
                        )}`;
                        const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                          item.mapsQuery || `${item.whereToBuy || item.name} near me`
                        )}`;

                        return (
                          <div
                            key={`${item.name}-${idx}`}
                            onClick={() => {
                              setSelectedRecommendedItemByMsgId((prev) => ({
                                ...prev,
                                [recMsgKey]: idx,
                              }));
                              triggerHaptic('light');
                            }}
                            className={`liquid-glass-subcard rounded-2xl border p-3.5 space-y-3 flex flex-col justify-between transition cursor-pointer ${
                              isItemSelected
                                ? 'border-primary bg-primary/8 ring-1 ring-primary/30 shadow-sm'
                                : 'border-primary/25 hover:border-primary/50'
                            }`}
                          >
                            <div className="space-y-2.5">
                              {/* Visual Preview Header + Badge + PKR Price */}
                              <div className="flex items-start gap-2.5">
                                {item.imageUrl ? (
                                  <img
                                    src={item.imageUrl}
                                    alt={item.name}
                                    loading="lazy"
                                    onError={(e) => {
                                      e.currentTarget.style.display = 'none';
                                    }}
                                    className="h-12 w-12 rounded-xl object-cover border border-border shrink-0"
                                  />
                                ) : (
                                  <div
                                    className="h-12 w-12 rounded-xl border border-primary/30 flex items-center justify-center shrink-0 shadow-xs"
                                    style={{
                                      background: `linear-gradient(135deg, ${primaryHex}28, ${secondaryHex}35)`,
                                    }}
                                  >
                                    <Sparkles size={18} className="text-primary" />
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                                    {item.badge && (
                                      <span className="text-sm font-bold text-primary">
                                        {item.badge}
                                      </span>
                                    )}
                                    {item.estimatedPricePkr && (
                                      <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                        {formatPakistaniBudgetLabel(item.estimatedPricePkr)}
                                      </span>
                                    )}
                                  </div>
                                  <h4 className="font-display text-sm font-bold text-foreground leading-snug mt-0.5">
                                    {item.name}
                                  </h4>
                                </div>
                              </div>

                              {/* Optional Visual Color Swatches */}
                              {itemSwatches.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {itemSwatches.slice(0, 3).map((sw, swIdx) => (
                                    <span
                                      key={swIdx}
                                      className="inline-flex items-center gap-1 rounded-full border border-border bg-card/80 px-2 py-0.5 text-sm font-medium text-foreground"
                                    >
                                      <span
                                        className="h-2.5 w-2.5 rounded-full border border-black/20 shrink-0"
                                        style={{ backgroundColor: sw.hex }}
                                      />
                                      <span>{sw.name}</span>
                                    </span>
                                  ))}
                                </div>
                              )}

                              {/* Why It Works & How to Use/Wear */}
                              <div className="space-y-1.5 text-sm text-foreground/95 leading-relaxed">
                                <p>{item.whyItWorks}</p>
                                {item.howToUseOrWear && (
                                  <p className="text-muted-foreground">
                                    <span className="font-semibold text-primary">{cardCopy.tipLabel} </span>
                                    {item.howToUseOrWear}
                                  </p>
                                )}
                              </div>

                              {/* Where to Buy */}
                              {item.whereToBuy && (
                                <div className="rounded-xl border border-border/70 bg-card/65 px-2.5 py-2 text-sm flex items-start gap-1.5">
                                  <ShoppingBag size={13} className="text-primary shrink-0 mt-0.5" />
                                  <div>
                                    <span className="font-bold text-primary">{cardCopy.whereToBuy}: </span>
                                    <span className="text-foreground/90">{item.whereToBuy}</span>
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* Visual Photos + Google Maps Shop Finder Links */}
                            <div
                              className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/50"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <a
                                href={googlePhotoUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-full border border-border bg-card/90 px-2.5 py-1 text-sm font-semibold text-foreground hover:border-primary/50 hover:text-primary transition"
                              >
                                <Search size={11} className="text-primary" />
                                <span>{cardCopy.viewPhotos}</span>
                                <ExternalLink size={10} className="opacity-70" />
                              </a>
                              <a
                                href={googleMapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-sm font-semibold text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/20 transition"
                              >
                                <MapPin size={11} />
                                <span>{cardCopy.findShopMaps}</span>
                                <ExternalLink size={10} className="opacity-70" />
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              };

              const activeMsgKey = String(msg.id);
              const activeCuratedOpt =
                advice.curatedOptions && advice.curatedOptions.length > 0
                  ? advice.curatedOptions[
                      Math.min(selectedOptionByMsgId[activeMsgKey] ?? 0, advice.curatedOptions.length - 1)
                    ]
                  : null;
              const activeRecommendedItem =
                advice.recommendedItems && advice.recommendedItems.length > 0
                  ? advice.recommendedItems[
                      Math.min(
                        selectedRecommendedItemByMsgId[activeMsgKey] ?? 0,
                        advice.recommendedItems.length - 1
                      )
                    ]
                  : null;

              const activeCardAdvice: StylingAdvice = activeCuratedOpt
                ? {
                    ...advice,
                    darziSlipData:
                      activeCuratedOpt === advice.curatedOptions?.[0]
                        ? advice.darziSlipData
                        : undefined,
                    specificTopic: activeCuratedOpt.title,
                    top: `${activeCuratedOpt.title} — ${activeCuratedOpt.outfitCutAndSilhouette}`,
                    bottom: activeCuratedOpt.outfitCutAndSilhouette,
                    footwear: activeCuratedOpt.footwearAndSocks,
                    accessories: `${activeCuratedOpt.accessoriesAndHardware} · Scent: ${activeCuratedOpt.fragranceLayering}`,
                    color: activeCuratedOpt.colorAndSkinTone,
                    colorHexes: activeCuratedOpt.colorHexes?.length
                      ? activeCuratedOpt.colorHexes
                      : advice.colorHexes,
                    fabricRecommendation: activeCuratedOpt.seasonAndFabric,
                    darziTip: activeCuratedOpt.darziPrecision,
                    estimatedBudgetPkr: activeCuratedOpt.estimatedBudgetPkr,
                    marketLocations: activeCuratedOpt.whereToBuy || advice.marketLocations,
                  }
                : activeRecommendedItem
                ? {
                    ...advice,
                    specificTopic: activeRecommendedItem.name,
                    top: '',
                    bottom: '',
                    colorHexes: activeRecommendedItem.colorHexes?.length
                      ? activeRecommendedItem.colorHexes
                      : advice.colorHexes,
                    estimatedBudgetPkr:
                      activeRecommendedItem.estimatedPricePkr || advice.estimatedBudgetPkr,
                    marketLocations:
                      activeRecommendedItem.whereToBuy || advice.marketLocations,
                  }
                : parsedLookOptions && parsedLookOptions.options.length > 0
                ? {
                    ...advice,
                    specificTopic: parsedLookOptions.options[0].title,
                    top: parsedLookOptions.options[0].summary || parsedLookOptions.options[0].title,
                    intro: [
                      parsedLookOptions.options[0].title,
                      parsedLookOptions.options[0].summary,
                      ...parsedLookOptions.options[0].details,
                    ]
                      .filter(Boolean)
                      .join('\n'),
                    colorHexes:
                      parsedLookOptions.options[0].colors.length > 0
                        ? parsedLookOptions.options[0].colors.map((c) => c.hex)
                        : advice.colorHexes,
                    estimatedBudgetPkr: parsedLookOptions.options[0].budget || advice.estimatedBudgetPkr,
                  }
                : advice;

              const renderUnifiedCardActionRow = (actionAdvice: StylingAdvice) => {
                const actionSaved = isLookSaved(actionAdvice);
                const isMoreToolsOpen = Boolean(expandedMoreToolsByMsgId[activeMsgKey]);
                const isPlayingThisMsg = playingAudioMsgId === msg.id;
                const isProductCardsOnly = Boolean(
                  advice.recommendedItems &&
                    advice.recommendedItems.length > 0 &&
                    (!advice.curatedOptions || advice.curatedOptions.length === 0) &&
                    !hasValid(advice.top)
                );
                const resolvedTopicType: 'outfit' | 'grooming' | 'clarification' =
                  advice.uiState?.topicType ||
                  (isProductCardsOnly ? 'grooming' : 'outfit');
                const isGroomingContext = resolvedTopicType === 'grooming' || isProductCardsOnly;

                const activeItemPhotoUrl = activeRecommendedItem
                  ? `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(
                      activeRecommendedItem.searchQuery || `${activeRecommendedItem.name} Pakistan`
                    )}`
                  : googleImagesHref;

                return (
                  <div className="pt-3 border-t border-border/60 space-y-2.5">
                    {/* Context-Aware Primary Action Flow (Driven by uiState.topicType) + More Tools Toggle */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {isGroomingContext ? (
                          <>
                            <button
                              type="button"
                              onClick={() => toggleSaveLook(actionAdvice)}
                              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition cursor-pointer ${
                                actionSaved
                                  ? 'bg-primary text-primary-foreground shadow-sm'
                                  : 'border border-primary/45 bg-primary/15 text-primary hover:bg-primary/25'
                              }`}
                            >
                              {actionSaved ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
                              <span>{actionSaved ? cardCopy.savedRoutine : cardCopy.saveRoutine}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                handleFindPlacesForAdvice(
                                  activeRecommendedItem
                                    ? {
                                        ...actionAdvice,
                                        specificTopic:
                                          activeRecommendedItem.mapsQuery || activeRecommendedItem.name,
                                      }
                                    : actionAdvice,
                                  msg.id
                                )
                              }
                              disabled={findingPlacesMsgId === msg.id}
                              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/12 px-3.5 py-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition disabled:opacity-50 cursor-pointer"
                            >
                              <MapPin size={14} className={findingPlacesMsgId === msg.id ? 'animate-spin' : ''} />
                              <span>
                                {findingPlacesMsgId === msg.id ? cardCopy.finding : cardCopy.findNearbyShop}
                              </span>
                            </button>

                            <a
                              href={activeItemPhotoUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/75 px-3.5 py-1.5 text-sm font-semibold text-foreground hover:border-primary/45 hover:text-primary transition"
                            >
                              <Search size={14} className="text-primary" />
                              <span>{cardCopy.viewPhotos}</span>
                              <ExternalLink size={11} className="opacity-70" />
                            </a>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                openUnifiedTryOn({
                                  imageUrl: actionAdvice.customAiImageUrl || undefined,
                                  description: [
                                    actionAdvice.specificTopic,
                                    actionAdvice.top,
                                    actionAdvice.bottom,
                                    actionAdvice.fabricRecommendation,
                                    actionAdvice.footwear,
                                    actionAdvice.color,
                                  ]
                                    .filter(Boolean)
                                    .join('. '),
                                  title: actionAdvice.specificTopic || actionAdvice.top || 'Bespoke Pakistani Look',
                                  advice: actionAdvice,
                                })
                              }
                              className="inline-flex items-center gap-1.5 rounded-full border border-primary/35 bg-primary/12 px-3.5 py-1.5 text-sm font-semibold text-primary hover:bg-primary/20 transition cursor-pointer"
                            >
                              <Shirt size={14} />
                              <span>{cardCopy.tryOn}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => toggleSaveLook(actionAdvice)}
                              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition cursor-pointer ${
                                actionSaved
                                  ? 'bg-primary text-primary-foreground shadow-sm'
                                  : 'border border-border bg-secondary/75 text-foreground hover:border-primary/45 hover:text-primary'
                              }`}
                            >
                              {actionSaved ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
                              <span>{actionSaved ? cardCopy.savedLook : cardCopy.saveLook}</span>
                            </button>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedMoreToolsByMsgId((prev) => ({
                            ...prev,
                            [activeMsgKey]: !prev[activeMsgKey],
                          }))
                        }
                        className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm font-semibold transition cursor-pointer ${
                          isMoreToolsOpen
                            ? 'border-primary/45 bg-primary/12 text-primary'
                            : 'border-border bg-secondary/60 text-muted-foreground hover:text-foreground hover:border-primary/40'
                        }`}
                      >
                        <span>{cardCopy.moreTools}</span>
                        {isMoreToolsOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      </button>
                    </div>

                    {/* Collapsible Secondary Tools Drawer */}
                    {isMoreToolsOpen && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/70 bg-secondary/35 px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopyText(actionAdvice, msg.id)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/85 px-3 py-1.5 text-sm font-semibold text-foreground hover:border-primary/45 transition cursor-pointer"
                          >
                            {copiedId === msg.id ? (
                              <Check size={13} className="text-emerald-500" />
                            ) : (
                              <Share2 size={13} className="text-primary" />
                            )}
                            <span>{copiedId === msg.id ? cardCopy.copied : cardCopy.copy}</span>
                          </button>

                          {isGroomingContext ? (
                            <button
                              type="button"
                              onClick={() => setIsLiveCameraOpen(true)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/85 px-3 py-1.5 text-sm font-semibold text-foreground hover:border-primary/50 hover:text-primary transition cursor-pointer"
                            >
                              <Camera size={13} className="text-primary" />
                              <span>{cardCopy.photoAnalyzer}</span>
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  open3dRunway(
                                    actionAdvice.colorHexes?.[0],
                                    actionAdvice.specificTopic || actionAdvice.top || 'Bespoke Pakistani Couture',
                                    resolveAdviceGender(actionAdvice),
                                    [actionAdvice.top, actionAdvice.bottom, actionAdvice.darziTip].filter(Boolean).join(' '),
                                    actionAdvice.fabricRecommendation,
                                    actionAdvice.colorHexes?.[1]
                                  )
                                }
                                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/85 px-3 py-1.5 text-sm font-semibold text-foreground hover:border-primary/50 hover:text-primary transition cursor-pointer"
                              >
                                <Box size={13} className="text-primary" />
                                <span>{cardCopy.view3d}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleGenerateAiLook(actionAdvice, msg.id, msg.text)}
                                disabled={generatingImageMsgId === msg.id}
                                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/85 px-3 py-1.5 text-sm font-semibold text-foreground hover:border-primary/40 hover:bg-secondary transition disabled:opacity-50 cursor-pointer"
                              >
                                <Wand2 size={13} className={generatingImageMsgId === msg.id ? 'animate-spin text-primary' : 'text-primary'} />
                                <span>{generatingImageMsgId === msg.id ? cardCopy.generating : cardCopy.aiConcept}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleFindPlacesForAdvice(actionAdvice, msg.id)}
                                disabled={findingPlacesMsgId === msg.id}
                                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/85 px-3 py-1.5 text-sm font-semibold text-foreground hover:border-primary/45 hover:text-primary transition disabled:opacity-50 cursor-pointer"
                              >
                                <MapPin size={13} className={findingPlacesMsgId === msg.id ? 'animate-spin text-primary' : 'text-primary'} />
                                <span>{findingPlacesMsgId === msg.id ? cardCopy.finding : cardCopy.findShops}</span>
                              </button>
                            </>
                          )}
                        </div>

                        <a
                          href={activeItemPhotoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
                        >
                          <span>{cardCopy.refPhotos}</span>
                          <ExternalLink size={11} />
                        </a>
                      </div>
                    )}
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
                            <span className="text-sm font-bold uppercase tracking-wider text-primary">
                              Live Camera Stylist AI Report
                            </span>
                            {live.overallScoreLabel && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-0.5 text-sm font-bold text-emerald-400">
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
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold transition cursor-pointer ${
                            isLiveSaved
                              ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                              : 'border border-border bg-secondary/75 text-foreground hover:border-primary/50 hover:text-primary'
                          } disabled:opacity-75`}
                        >
                          {isLiveSaved ? <Check size={13} /> : <Cloud size={13} className="text-primary" />}
                          <span>{isLiveSaved ? 'Saved' : isLiveSaving ? 'Saving...' : 'Save Analysis'}</span>
                        </button>

                        {renderTopRightListenButton()}
                      </div>
                    </div>

                    {/* 1. Visible Clothing Items */}
                    {live.visibleClothingItems && live.visibleClothingItems.length > 0 && (
                      <section className="space-y-2.5">
                        <div className="flex items-center gap-2">
                          <Shirt size={15} className="text-primary" strokeWidth={1.75} />
                          <h4 className="text-sm font-bold uppercase tracking-wider text-foreground">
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
                                <span className="shrink-0 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-sm font-semibold text-primary">
                                  {piece.category}
                                </span>
                              </div>
                              {piece.fabricGuess && (
                                <p className="text-sm text-muted-foreground">
                                  <span className="font-semibold text-foreground/85">Fabric & Texture: </span>
                                  {piece.fabricGuess}
                                </p>
                              )}
                              {piece.fitNote && (
                                <p className="text-sm text-muted-foreground leading-relaxed">
                                  <span className="font-semibold text-foreground/85">Fit &amp; Look: </span>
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
                          <h4 className="text-sm font-bold uppercase tracking-wider text-foreground">
                            2. Outfit Colors &amp; Combinations
                          </h4>
                        </div>

                        {live.colorAnalysis.dominantColors && live.colorAnalysis.dominantColors.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {live.colorAnalysis.dominantColors.map((col, cIdx) => (
                              <span
                                key={cIdx}
                                className="inline-flex items-center gap-2 rounded-full border border-border bg-card/85 px-3 py-1 text-sm font-medium text-foreground"
                              >
                                <span
                                  className="h-3.5 w-3.5 rounded-full border border-white/30 shadow-xs shrink-0"
                                  style={{ backgroundColor: col.hex || '#0f766e' }}
                                />
                                <span>{col.name}</span>
                                <span className="text-sm font-mono text-muted-foreground">{col.hex}</span>
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
                          <div className="rounded-xl bg-secondary/40 border border-border/50 p-3 space-y-1">
                            <span className="text-sm font-bold uppercase tracking-wider text-primary block">
                              Color Match
                            </span>
                            <p className="text-foreground/90 leading-relaxed">
                              {live.colorAnalysis.paletteAssessment}
                            </p>
                          </div>
                          <div className="rounded-xl bg-secondary/40 border border-border/50 p-3 space-y-1">
                            <span className="text-sm font-bold uppercase tracking-wider text-primary block">
                              How Colors Work Together
                            </span>
                            <p className="text-foreground/90 leading-relaxed">
                              {live.colorAnalysis.contrastHarmony}
                            </p>
                          </div>
                        </div>

                        {live.colorAnalysis.colorUpgradeTip && (
                          <p className="text-sm text-foreground/90 leading-relaxed border-l-2 border-primary/60 pl-3">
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
                          <h4 className="text-sm font-bold uppercase tracking-wider text-foreground">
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
                                <span className="text-sm font-bold uppercase tracking-wider text-primary">
                                  {acc.category}
                                </span>
                                {acc.estimatedPkr && (
                                  <span className="text-sm font-semibold text-emerald-400">
                                    {acc.estimatedPkr}
                                  </span>
                                )}
                              </div>
                              <p className="text-sm font-semibold text-foreground">{acc.item}</p>
                              <p className="text-sm text-muted-foreground leading-relaxed">{acc.reason}</p>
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
                          <h4 className="text-sm font-bold uppercase tracking-wider text-foreground">
                            4. Fashion Styling Suggestions
                          </h4>
                        </div>
                        <div className="space-y-2">
                          {live.stylingSuggestions.map((sug, sIdx) => (
                            <div
                              key={sIdx}
                              className="liquid-glass-subcard rounded-2xl border border-border/75 p-3.5 flex items-start gap-3"
                            >
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/15 border border-primary/30 text-sm font-bold text-primary mt-0.5">
                                {sIdx + 1}
                              </span>
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="text-sm font-semibold text-foreground">{sug.title}</p>
                                  {sug.impact && (
                                    <span className="rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-sm font-semibold text-primary">
                                      {sug.impact}
                                    </span>
                                  )}
                                </div>
                                <p className="text-sm text-muted-foreground leading-relaxed">{sug.detail}</p>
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
                          <h4 className="text-sm font-bold uppercase tracking-wider text-foreground">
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
                                  className={`shrink-0 rounded-full border px-2 py-0.5 text-sm font-bold ${suitabilityStyle(
                                    occ.suitability
                                  )}`}
                                >
                                  {occ.suitability}
                                </span>
                              </div>
                              <p className="text-sm text-foreground/90 leading-relaxed">{occ.verdict}</p>
                              {occ.adjustmentNeeded && (
                                <p className="text-sm text-muted-foreground leading-relaxed">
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
                          <h4 className="text-sm font-bold uppercase tracking-wider text-foreground">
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
                                      <span className="rounded-full bg-primary/15 border border-primary/30 px-2.5 py-0.5 text-sm font-bold uppercase tracking-wider text-primary">
                                        {alt.styleTag || `Alternative ${idx + 1}`}
                                      </span>
                                      <span className="text-sm font-semibold text-emerald-400">
                                        {alt.estimatedBudgetPkr}
                                      </span>
                                    </div>
                                    <h5 className="text-sm font-bold text-foreground">{alt.title}</h5>
                                  </div>

                                  {alt.colorHexes && alt.colorHexes.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {resolveVisualColorSwatches(
                                        [alt.title, alt.whyItWorks],
                                        alt.colorHexes
                                      ).map((swatch, hIdx) => (
                                        <span
                                          key={hIdx}
                                          className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-card/80 px-2 py-0.5 text-sm font-medium text-foreground"
                                          title={swatch.hex}
                                        >
                                          <span
                                            className="h-2.5 w-2.5 rounded-full border border-black/20 shrink-0"
                                            style={{ backgroundColor: swatch.hex }}
                                          />
                                          <span>{swatch.name}</span>
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-foreground/90">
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

                                <p className="text-sm text-muted-foreground leading-relaxed">{alt.whyItWorks}</p>

                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenDarziFromAdvice(altAdvice)}
                                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/75 px-3 py-1 text-sm font-semibold text-foreground hover:border-primary/50 hover:text-primary transition cursor-pointer"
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
                                        alt.whyItWorks,
                                        alt.colorHexes?.[1]
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-full border border-primary/35 bg-primary/12 px-3 py-1 text-sm font-semibold text-primary hover:bg-primary/20 transition cursor-pointer"
                                  >
                                    <Box size={12} className="text-primary" />
                                    <span>Visualize in 3D</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      openUnifiedTryOn({
                                        description: [
                                          alt.title,
                                          alt.top,
                                          alt.bottom,
                                          alt.outerwearOrDupatta,
                                          alt.footwear,
                                        ]
                                          .filter(Boolean)
                                          .join('. '),
                                        title: alt.title,
                                        advice: altAdvice,
                                      })
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-full border border-primary/45 bg-primary/15 px-3 py-1 text-sm font-semibold text-primary hover:bg-primary/25 transition cursor-pointer"
                                  >
                                    <Shirt size={12} className="text-primary" />
                                    <span>Try On Me</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => toggleSaveLook(altAdvice)}
                                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold transition cursor-pointer ${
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
                    <p className="text-sm text-muted-foreground leading-relaxed border-t border-border/50 pt-3">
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
                  </div>
                );
              }

              // -----------------------------------------------------------
              // MODE 1: Natural Conversation / Follow-up (responseType === 'chat')
              // -----------------------------------------------------------
              if (effectiveResponseType === 'chat') {
                const introClean = stripAgentStateTags(advice.intro);
                const followUpClean = stripAgentStateTags(advice.followUpQuestion);
                const isClarificationCard =
                  advice.uiState?.topicType === 'clarification' ||
                  (/^\s*[-*•]/.test(introClean) && Boolean(followUpClean));
                const showFollowUpAboveBullets =
                  Boolean(isClarificationCard && followUpClean && !introClean.includes(followUpClean));
                const msgRtl = isUrdu || /[\u0600-\u06FF]/.test(introClean);
                return (
                  <div
                    key={msg.id}
                    className={`liquid-glass-card animate-fade-in-up motion-reduce:animate-none rounded-3xl rounded-tl-md border border-border p-4 sm:p-5 transition space-y-3 ${
                      msgRtl ? 'font-urdu text-right leading-[2.15]' : ''
                    }`}
                    dir={msgRtl ? 'rtl' : 'ltr'}
                  >
                    {/* Top Header Row With Top-Right Listen | سنیں Button */}
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-border/50">
                      <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/15 border border-primary/25 text-primary">
                          <MessageCircle size={16} />
                        </div>
                        <span className="text-sm font-bold text-primary">
                          {parsedLookOptions ? cardCopy.bestOptions : cardCopy.styleGuide}
                        </span>
                        {renderLiveWeatherPill()}
                        {renderProviderAttribution()}
                      </div>
                      {renderTopRightListenButton()}
                    </div>

                    <div className="space-y-2.5 min-w-0">
                      {renderDetectedContextStrip()}
                      {parsedLookOptions && (!advice.curatedOptions || advice.curatedOptions.length === 0) && !msg.isStreaming ? (
                        renderParsedLookbookCards(parsedLookOptions)
                      ) : (
                        <StreamingMarkdown
                          text={introClean}
                          isRtl={msgRtl}
                          isStreaming={Boolean(msg.isStreaming)}
                          className="text-foreground"
                        />
                      )}
                      {isClarificationCard && attachedImages.length < MAX_CHAT_IMAGES && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-3.5 py-1.5 text-sm font-semibold text-primary hover:bg-primary/20 transition cursor-pointer"
                          >
                            <Camera size={14} />
                            <span>{cardCopy.uploadPhotoBtn}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Visual Color Swatches when chat reply recommends outfit colors */}
                    {(!advice.curatedOptions || advice.curatedOptions.length === 0) &&
                      (() => {
                        const chatSwatches = resolveVisualColorSwatches(
                          [advice.color, advice.intro, advice.top, advice.bottom],
                          advice.colorHexes
                        );
                        if (chatSwatches.length === 0) return null;
                        return (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <span className="text-sm font-semibold text-muted-foreground mr-1">
                              {cardCopy.colors}
                            </span>
                            {chatSwatches.map((swatch, sIdx) => (
                              <button
                                key={sIdx}
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(swatch.hex);
                                  setCopiedId(swatch.hex);
                                  setTimeout(() => setCopiedId(null), 1500);
                                }}
                                title={`${swatch.name} (${swatch.hex})`}
                                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/65 px-2.5 py-1 text-sm font-medium text-foreground hover:border-primary/50 transition cursor-pointer"
                              >
                                <span
                                  className="h-3 w-3 rounded-full border border-black/20 shrink-0"
                                  style={{ backgroundColor: swatch.hex }}
                                />
                                <span>{copiedId === swatch.hex ? cardCopy.copied : swatch.name}</span>
                              </button>
                            ))}
                          </div>
                        );
                      })()}

                    {renderComparisonTableBlock()}

                    {renderRecommendedItemsBlock()}

                    {advice.groomingTips && advice.groomingTips.length > 0 && (
                      <div className="rounded-xl border border-primary/25 bg-primary/8 p-3.5 space-y-2">
                        <div className="flex items-center gap-1.5 text-sm font-bold text-primary">
                          <Sparkles size={14} />
                          <span>{cardCopy.simpleSteps}</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {advice.groomingTips.map((tip, idx) => (
                            <div
                              key={idx}
                              className="flex items-start gap-2 text-sm text-foreground bg-card/80 p-2.5 rounded-lg border border-border/60"
                            >
                              <span className="text-primary font-bold shrink-0">•</span>
                              <span className="leading-relaxed">{tip}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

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
                          className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3.5 py-1.5 text-sm font-semibold text-primary hover:bg-primary/20 transition"
                        >
                          <Search size={12} />
                          <span>{cardCopy.viewGoogleRefs}</span>
                          <ExternalLink size={12} />
                        </a>
                      </div>
                    )}

                    {followUpClean && !introClean.includes(followUpClean) && (
                      <div className="rounded-xl bg-secondary/40 border border-border/60 px-3.5 py-2.5 text-sm text-foreground/90 flex items-center justify-between gap-2">
                        <span className="font-medium leading-relaxed">
                          {followUpClean}
                        </span>
                      </div>
                    )}

                    {!msg.isStreaming && renderUnifiedCardActionRow(activeCardAdvice)}

                    {!msg.isStreaming && (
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
                const auditIntroClean = stripAgentStateTags(advice.intro);
                const auditRtl = isUrdu || /[\u0600-\u06FF]/.test(auditIntroClean);

                return (
                  <div
                    key={msg.id}
                    className={`liquid-glass-card animate-fade-in-up motion-reduce:animate-none rounded-3xl rounded-tl-md border border-border p-4 sm:p-5 transition space-y-3 ${
                      auditRtl ? 'font-urdu text-right leading-[2.15]' : ''
                    }`}
                    dir={auditRtl ? 'rtl' : 'ltr'}
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-3">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1 flex-wrap">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 border border-primary/30 text-primary">
                          <Eye size={17} />
                        </div>
                        <span className="text-sm font-bold text-primary">
                          {advice.specificTopic || cardCopy.photoGuide}
                        </span>
                        {renderLiveWeatherPill()}
                        {renderProviderAttribution()}
                      </div>
                      {renderTopRightListenButton()}
                    </div>

                    <div className="space-y-1.5 min-w-0">
                      {renderDetectedContextStrip()}
                      <StreamingMarkdown
                        text={auditIntroClean}
                        isRtl={auditRtl}
                        isStreaming={Boolean(msg.isStreaming)}
                        className="font-medium text-foreground"
                      />
                    </div>

                    {/* Visual Color Swatches when grooming/photo reply recommends colors */}
                    {(!advice.curatedOptions || advice.curatedOptions.length === 0) &&
                      (() => {
                        const auditSwatches = resolveVisualColorSwatches(
                          [
                            advice.color,
                            advice.intro,
                            ...(advice.groomingTips || []),
                            ...(advice.photoObservations || []),
                          ],
                          advice.colorHexes
                        );
                        if (auditSwatches.length === 0) return null;
                        return (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <span className="text-sm font-bold text-muted-foreground mr-1">
                              {cardCopy.colors}
                            </span>
                            {auditSwatches.map((swatch, sIdx) => (
                              <button
                                key={sIdx}
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(swatch.hex);
                                  setCopiedId(swatch.hex);
                                  setTimeout(() => setCopiedId(null), 1500);
                                }}
                                title={`${swatch.name} (${swatch.hex})`}
                                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/65 px-2.5 py-1 text-sm font-medium text-foreground hover:border-primary/50 transition cursor-pointer"
                              >
                                <span
                                  className="h-3 w-3 rounded-full border border-black/20 shrink-0"
                                  style={{ backgroundColor: swatch.hex }}
                                />
                                <span>{copiedId === swatch.hex ? cardCopy.copied : swatch.name}</span>
                              </button>
                            ))}
                          </div>
                        );
                      })()}

                    {/* Visual Audit Verdict & Unstitched Fabric-to-Darzi Blueprint */}
                    {renderVisualAuditVerdictBlock()}

                    {/* Specific Visual Observations (Fallback if visualAuditVerdict omitted) */}
                    {!advice.visualAuditVerdict && advice.photoObservations && advice.photoObservations.length > 0 && (
                      <div className="rounded-xl border border-border bg-secondary/35 p-3.5 space-y-2">
                        <div className="flex items-center gap-1.5 text-sm font-bold text-primary">
                          <Camera size={13} />
                          <span>{cardCopy.whatINotice}</span>
                        </div>
                        <ul className="space-y-1.5 text-sm sm:text-sm text-foreground">
                          {advice.photoObservations.map((obs, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                              <span className="leading-relaxed">{obs}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Tailored Grooming & Fit Improvements (Fallback if visualAuditVerdict omitted) */}
                    {!advice.visualAuditVerdict && tipsList.length > 0 && (
                      <div className="rounded-xl border border-primary/25 bg-primary/8 p-3.5 space-y-2">
                        <div className="flex items-center gap-1.5 text-sm font-bold text-primary">
                          <Scissors size={13} />
                          <span>{cardCopy.tailoredUpgrades}</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {tipsList.map((tip, idx) => (
                            <div
                              key={idx}
                              className="flex items-start gap-2 text-sm text-foreground bg-card/80 p-2.5 rounded-lg border border-border/60"
                            >
                              <span className="text-primary font-bold shrink-0">•</span>
                              <span className="leading-relaxed">{tip}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Complete Upgrade Paths or Recommended Products */}
                    {renderRecommendedItemsBlock()}
                    {renderCurated360OptionsBlock()}

                    {/* Only render extra details if actually relevant */}
                    {(hasValid(advice.footwear) || hasValid(advice.accessories) || hasValid(advice.color)) &&
                      (!advice.curatedOptions || advice.curatedOptions.length === 0) && (
                      <div className="space-y-2 text-sm sm:text-sm">
                        {hasValid(advice.footwear) && (
                          <div>
                            <strong className="text-primary font-semibold">{t.footwear}:</strong>{' '}
                            <span className="text-foreground">{advice.footwear}</span>
                          </div>
                        )}
                        {hasValid(advice.accessories) && (
                          <div>
                            <strong className="text-primary font-semibold">{cardCopy.groomingAccents}</strong>{' '}
                            <span className="text-foreground">{advice.accessories}</span>
                          </div>
                        )}
                        {hasValid(advice.color) && (
                          <div>
                            <strong className="text-primary font-semibold">{cardCopy.colorBalance}</strong>{' '}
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
                          className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3.5 py-1.5 text-sm font-semibold text-primary hover:bg-primary/20 transition"
                        >
                          <Search size={12} />
                          <span>{cardCopy.viewGoogleRefs}</span>
                          <ExternalLink size={12} />
                        </a>
                      </div>
                    )}

                    {stripAgentStateTags(advice.followUpQuestion) && (
                      <div className="rounded-xl bg-secondary/40 border border-border/60 px-3.5 py-2.5 text-sm text-foreground font-medium leading-relaxed">
                        {stripAgentStateTags(advice.followUpQuestion)}
                      </div>
                    )}

                    {renderUnifiedCardActionRow(activeCardAdvice)}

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
                  </div>
                );
              }

              // -----------------------------------------------------------
              // MODE 3: Scannable Editorial Lookbook Card (responseType === 'outfit_recommendation')
              // -----------------------------------------------------------
              const catObj = CATEGORIES.find((c) => c.id === advice.category);
              const outfitIntroClean = stripAgentStateTags(advice.intro);
              const outfitRtl = isUrdu || /[\u0600-\u06FF]/.test(outfitIntroClean);

              return (
                <div
                  key={msg.id}
                  className={`liquid-glass-card animate-fade-in-up motion-reduce:animate-none rounded-3xl rounded-tl-md border border-border p-4 sm:p-5 transition space-y-3 ${
                    outfitRtl ? 'font-urdu text-right leading-[2.15]' : ''
                  }`}
                  dir={outfitRtl ? 'rtl' : 'ltr'}
                >
                  {msg.error && (
                    <div className="rounded-xl bg-secondary/50 px-3.5 py-2 text-sm text-foreground/85 border border-border/80 flex items-center justify-between">
                      <span>{msg.error}</span>
                      <span className="text-sm opacity-75">{cardCopy.studioArchive}</span>
                    </div>
                  )}

                  {/* Lookbook Header Bar + Budget Tag + Top-Right Listen | سنیں Button */}
                  <div className="flex items-start justify-between gap-2 border-b border-border/60 pb-3">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 border border-primary/25 text-primary">
                        <StudioIcon name={catObj?.iconKey || 'sparkles'} size={17} strokeWidth={1.75} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-primary">
                            {catObj?.id === 'color' || !catObj?.label
                              ? cardCopy.styleGuide
                              : catObj.label}
                          </span>
                          {renderLiveWeatherPill()}
                          {advice.estimatedBudgetPkr && (
                            <span className="rounded-full border border-primary/30 bg-primary/12 px-2.5 py-0.5 text-sm font-semibold text-primary tabular-nums">
                              {formatPakistaniBudgetLabel(advice.estimatedBudgetPkr)}
                            </span>
                          )}
                        </div>
                        <h3 className="font-display text-sm font-bold text-foreground leading-snug mt-0.5">
                          {advice.specificTopic || cardCopy.outfitGuide}
                        </h3>
                        {renderDetectedContextStrip()}
                      </div>
                    </div>
                    {renderTopRightListenButton()}
                  </div>

                  {/* Lead Stylist Commentary */}
                  {parsedLookOptions && (!advice.curatedOptions || advice.curatedOptions.length === 0) && !msg.isStreaming ? (
                    renderParsedLookbookCards(parsedLookOptions)
                  ) : (
                    <StreamingMarkdown
                      text={outfitIntroClean}
                      isRtl={outfitRtl}
                      isStreaming={Boolean(msg.isStreaming)}
                      className="font-medium text-foreground/95"
                    />
                  )}

                  {/* Multi-Day Wedding / Fabric Comparison Table when applicable */}
                  {renderComparisonTableBlock()}

                  {renderRecommendedItemsBlock()}

                  {/* Structured 3-4 Curated 360-Degree Options */}
                  {advice.curatedOptions && advice.curatedOptions.length > 0 ? (
                    renderCurated360OptionsBlock()
                  ) : (
                    <>
                      {/* Color Palette Badges Bar */}
                      {(() => {
                        const lookSwatches = resolveVisualColorSwatches(
                          [advice.color, advice.top, advice.bottom, advice.intro],
                          advice.colorHexes
                        );
                        if (lookSwatches.length === 0) return null;
                        return (
                          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-semibold text-muted-foreground mr-1">
                                {cardCopy.colors}
                              </span>
                              {lookSwatches.map((swatch, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(swatch.hex);
                                    setCopiedId(swatch.hex);
                                    setTimeout(() => setCopiedId(null), 1500);
                                  }}
                                  title={`${swatch.name} (${swatch.hex})`}
                                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/65 px-2.5 py-1 text-sm font-medium text-foreground hover:border-primary/50 transition cursor-pointer"
                                >
                                  <span
                                    className="h-3 w-3 rounded-full border border-black/20 shrink-0"
                                    style={{ backgroundColor: swatch.hex }}
                                  />
                                  <span>{copiedId === swatch.hex ? cardCopy.copied : swatch.name}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })()}

                      <OutfitVisualCardImage
                        language={cardLang}
                        spec={{
                          title: advice.specificTopic || advice.top,
                          garment: advice.top,
                          fabric: advice.fabricRecommendation,
                          colorName: advice.color,
                          primaryColorHex: advice.colorHexes?.[0],
                          secondaryColorHex: advice.colorHexes?.[1],
                          gender: resolveAdviceGender(advice),
                          searchQuery: advice.englishOutfitQuery,
                          seedKey: String(msg.id),
                        }}
                        onOpenLightbox={(src, caption) =>
                          setActiveLightboxImage({
                            src,
                            caption,
                            advice,
                            gender: resolveAdviceGender(advice),
                            msgId: msg.id,
                          })
                        }
                      />

                      {/* 3 Clean Grooming & Styling Sections */}
                      <div className="space-y-2.5">
                        {[
                          {
                            iconKey: 'shirt' as StudioIconKey,
                            title: cardCopy.secFabricTailor,
                            value: [
                              hasValid(advice.fabricRecommendation) ? advice.fabricRecommendation : '',
                              hasValid(advice.top) ? advice.top : '',
                              hasValid(advice.bottom) ? advice.bottom : '',
                              hasValid(advice.darziTip) ? advice.darziTip : '',
                            ]
                              .filter(Boolean)
                              .join(' • '),
                          },
                          {
                            iconKey: 'watch' as StudioIconKey,
                            title: cardCopy.secShoesWatch,
                            value: [
                              hasValid(advice.footwear) ? advice.footwear : '',
                              hasValid(advice.accessories) ? advice.accessories : '',
                            ]
                              .filter(Boolean)
                              .join(' • '),
                          },
                          {
                            iconKey: 'sparkles' as StudioIconKey,
                            title: cardCopy.secHairSkin,
                            value: [
                              hasValid(advice.color) ? advice.color : '',
                              ...(advice.groomingTips || advice.styleTips || []).slice(0, 2),
                            ]
                              .filter(Boolean)
                              .join(' • '),
                          },
                        ]
                          .filter((sec) => sec.value && sec.value.trim())
                          .map((sec, sIdx) => (
                            <div
                              key={sIdx}
                              className="liquid-glass-subcard rounded-2xl border border-border/80 p-3.5 text-sm space-y-1"
                            >
                              <span className="text-sm font-bold text-primary flex items-center gap-1.5">
                                <StudioIcon name={sec.iconKey} size={14} strokeWidth={1.75} />
                                <span>{sec.title}</span>
                              </span>
                              <p className="text-foreground leading-relaxed">{sec.value}</p>
                            </div>
                          ))}

                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/70 bg-card/55 px-3.5 py-2.5">
                          <span className="text-sm text-muted-foreground">
                            {cardCopy.outfitGuide}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleSaveOutfitToWardrobe({
                                title: advice.specificTopic || advice.top || 'Curated Outfit',
                                cutOrSpec: [advice.top, advice.bottom].filter(Boolean).join(' · '),
                                fabric: advice.fabricRecommendation,
                                colorText: advice.color,
                                colorHexes: advice.colorHexes,
                                footwear: advice.footwear,
                                accessories: advice.accessories,
                                occasion: advice.detectedContext?.occasion || 'Casual',
                                adviceContext: advice,
                              })
                            }
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold transition cursor-pointer ${
                              isOutfitInWardrobe(advice.specificTopic || advice.top || 'Curated Outfit')
                                ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                : 'border-primary/40 bg-primary/12 text-primary hover:bg-primary hover:text-primary-foreground'
                            }`}
                          >
                            {isOutfitInWardrobe(advice.specificTopic || advice.top || 'Curated Outfit') ? (
                              <Check size={12} />
                            ) : (
                              <Shirt size={12} />
                            )}
                            <span>
                              {isOutfitInWardrobe(advice.specificTopic || advice.top || 'Curated Outfit')
                                ? cardCopy.savedWardrobe
                                : cardCopy.saveWardrobe}
                            </span>
                          </button>
                        </div>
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
                      gender={gender || 'auto'}
                      language={language}
                      season={!season || season === 'auto' ? 'festive' : season}
                      stylePreference={stylePreference}
                      onOpenLightbox={() =>
                        setActiveLightboxImage({
                          src: advice.customAiImageUrl!,
                          caption: advice.customAiImageCaption || `Custom AI Concept · ${stylePreference.toUpperCase()} Ensemble`,
                          advice,
                          gender: gender || 'auto',
                          msgId: msg.id,
                        })
                      }
                      onRegenerate={() => handleGenerateAiLook(advice, msg.id, msg.text)}
                    />
                  )}

                  {stripAgentStateTags(advice.followUpQuestion) && (
                    <div className="rounded-xl bg-secondary/40 border border-border/60 px-3.5 py-2.5 text-sm text-foreground font-medium leading-relaxed">
                      {stripAgentStateTags(advice.followUpQuestion)}
                    </div>
                  )}

                  {/* Single Unified Action Row (Try On Me, Darzi Slip, 3D, Save, Shops, AI Concept, Copy, Reference Photos) */}
                  {renderUnifiedCardActionRow(activeCardAdvice)}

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
                  {stripAgentStateTags(advice.followUpQuestion) && (
                    <div className="rounded-xl bg-secondary/40 border border-border/60 px-3.5 py-2.5 text-sm text-foreground font-medium leading-relaxed">
                      {stripAgentStateTags(advice.followUpQuestion)}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Loading Indicator (only shown briefly before the first streamed chunk arrives) */}
            {isConsulting && !isStreamingResponseActive && (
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
                    className="liquid-glass-pill h-14 w-14 sm:h-16 sm:w-16 rounded-2xl border border-dashed border-border hover:border-primary/60 text-muted-foreground hover:text-primary flex flex-col items-center justify-center gap-1 text-sm font-semibold transition cursor-pointer"
                    title="Add another photo (up to 4)"
                  >
                    <Paperclip size={14} />
                    <span>+ {attachedImages.length}/{MAX_CHAT_IMAGES}</span>
                  </button>
                )}

                {attachedImages.length >= MAX_CHAT_IMAGES && (
                  <span className="liquid-glass-pill rounded-full border border-border px-2.5 py-1 text-sm font-medium text-muted-foreground">
                    {attachedImages.length}/{MAX_CHAT_IMAGES} photos
                  </span>
                )}
              </div>
            )}

            {isListening && (
              <div className="mb-2 flex items-center justify-center">
                <button
                  type="button"
                  onClick={stopVoiceInput}
                  className="inline-flex items-center gap-2 rounded-full border border-primary/45 bg-primary/15 px-3.5 py-1 text-sm font-semibold text-primary shadow-sm hover:bg-primary/25 transition cursor-pointer"
                >
                  <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping" />
                  <span>Listening... Tap to stop</span>
                </button>
              </div>
            )}

            {/* 2-Row Liquid Glass Chat Input Card */}
            <div className="liquid-glass-capsule flex flex-col w-full rounded-2xl border border-border shadow-sm px-3 py-2.5">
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

              {/* Top Row: Full-Width Auto-Growing Text Box */}
              <div className="w-full min-w-0">
                <textarea
                  value={inputPrompt}
                  onChange={(e) => {
                    const nextVal = e.target.value.slice(0, MAX_CHAT_MESSAGE_LENGTH);
                    if (!nextVal.trim()) {
                      sentViaVoiceRef.current = false;
                    }
                    setInputPrompt(nextVal);
                  }}
                  maxLength={MAX_CHAT_MESSAGE_LENGTH}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      if (!isConsulting && !isCooldownActive) {
                        handleSend();
                      }
                    }
                  }}
                  rows={1}
                  placeholder={t.inputPlaceholder}
                  className="w-full min-w-0 min-h-[40px] max-h-32 resize-none [field-sizing:content] border-0 bg-transparent px-1 py-1 text-sm leading-normal text-foreground focus:outline-none focus:ring-0 placeholder:text-muted-foreground"
                />
              </div>

              {/* Bottom Row: Left Action Icons + Right Consult CTA */}
              <div className="flex items-center justify-between pt-2 mt-1.5 border-t border-border/60">
                {/* Bottom-Left: Paperclip, Live Camera, Voice Mic */}
                <div className="flex items-center gap-2">
                  {/* Attach Photo Button */}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={attachedImages.length >= MAX_CHAT_IMAGES}
                    className="relative flex w-9 h-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary/80 hover:text-primary disabled:opacity-40 transition cursor-pointer"
                    title={`${t.attachPhoto} (max ${MAX_CHAT_IMAGES})`}
                    aria-label={t.attachPhoto}
                  >
                    <Paperclip size={18} />
                    {attachedImages.length > 0 && (
                      <span className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground tabular-nums">
                        {attachedImages.length}
                      </span>
                    )}
                  </button>

                  {/* Live Camera Style & Grooming Analyzer Button */}
                  <button
                    type="button"
                    onClick={() => {
                      stopAllActiveAudio();
                      stopVoiceInput();
                      setIsLiveCameraOpen(true);
                    }}
                    disabled={isConsulting || isCooldownActive}
                    className="flex w-9 h-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary/80 hover:text-primary disabled:opacity-40 transition cursor-pointer"
                    title="Live Camera"
                    aria-label="Live Camera"
                  >
                    <Camera size={18} />
                  </button>

                  {/* Voice Input Mic Button */}
                  <button
                    type="button"
                    onClick={handleVoiceInput}
                    className={`flex w-9 h-9 shrink-0 items-center justify-center rounded-full transition cursor-pointer ${
                      isListening
                        ? 'bg-rose-600 text-white shadow-sm animate-pulse'
                        : 'text-muted-foreground hover:bg-secondary/80 hover:text-primary'
                    }`}
                    title={isListening ? 'Listening... Tap to stop' : t.voiceListen}
                    aria-label={isListening ? 'Listening... Tap to stop' : t.voiceListen}
                  >
                    {isListening ? <MicOff size={18} /> : <Mic size={18} />}
                  </button>

                  {inputPrompt.length >= 1200 && (
                    <span className="text-sm font-medium text-muted-foreground tabular-nums shrink-0 pl-1">
                      {inputPrompt.length}/{MAX_CHAT_MESSAGE_LENGTH}
                    </span>
                  )}
                </div>

                {/* Bottom-Right: Primary Consult Capsule CTA */}
                <button
                  type="button"
                  onClick={() => handleSend()}
                  disabled={isConsulting || isCooldownActive || (!inputPrompt.trim() && attachedImages.length === 0)}
                  className="flex items-center gap-1.5 rounded-full bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition hover:opacity-92 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isConsulting ? <RefreshCw size={15} className="animate-spin" /> : <Send size={15} />}
                  <span>Consult | مشورہ لیں</span>
                </button>
              </div>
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
          handleOpenDarziFromAdvice(look.advice, {
            title: look.title,
            gender: look.gender || undefined,
          });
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
        gender={gender || 'auto'}
        activeUserId={activeUserId}
      />

      <DarziSpecModal
        isOpen={isDarziOpen}
        onClose={() => setIsDarziOpen(false)}
        darziSlipData={darziSlipData}
        onClearSlip={() => {
          setDarziSlipData(null);
          setDarziAnalyzeError(null);
        }}
        onAnalyzeOutfitPrompt={handleAnalyzeDarziPrompt}
        isAnalyzingPrompt={isAnalyzingDarziPrompt}
        analyzeError={darziAnalyzeError}
        language={language}
      />

      <ColorStudioModal
        isOpen={isColorStudioOpen}
        onClose={() => setIsColorStudioOpen(false)}
        language={language}
        gender={gender || 'auto'}
        inferredGender={latestInferredContext.inferredGender}
        initialSkinToneHint={latestInferredContext.inferredSkinTone}
        inferredOccasion={latestInferredContext.inferredOccasion}
        onApplyPaletteToChat={(prompt) =>
          handleSend(prompt, 'color', { skipClarification: true })
        }
      />

      <BudgetPlannerModal
        isOpen={isBudgetPlannerOpen}
        onClose={() => setIsBudgetPlannerOpen(false)}
        language={language}
        gender={gender || 'auto'}
        inferredGender={latestInferredContext.inferredGender}
        initialBudgetPkr={latestInferredContext.inferredBudgetPkr}
        inferredOccasion={latestInferredContext.inferredOccasion}
        onApplyBudgetToChat={(prompt) =>
          handleSend(prompt, 'budget', { skipClarification: true })
        }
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
        gender={
          runwayLookContext?.gender ||
          autoRunwayContext?.gender ||
          (gender && gender !== 'auto'
            ? gender
            : latestInferredContext.inferredGender === 'women'
            ? 'women'
            : 'men')
        }
        stylePreference={stylePreference}
        activeColorHex={
          runwayLookContext?.colorHex ||
          autoRunwayContext?.colorHex ||
          latestInferredContext.latestOutfitAdvice?.colorHexes?.[0] ||
          savedLooks[0]?.advice?.colorHexes?.[0] ||
          '#0f766e'
        }
        secondaryColorHex={
          runwayLookContext?.secondaryColorHex ||
          autoRunwayContext?.secondaryColorHex ||
          latestInferredContext.latestOutfitAdvice?.colorHexes?.[1] ||
          savedLooks[0]?.advice?.colorHexes?.[1]
        }
        lookTitle={
          runwayLookContext?.title ||
          autoRunwayContext?.title ||
          latestInferredContext.latestOutfitAdvice?.specificTopic ||
          savedLooks[0]?.title ||
          'Bespoke Pakistani Couture'
        }
        garmentHint={
          runwayLookContext?.garmentHint ||
          autoRunwayContext?.garmentHint ||
          [
            latestInferredContext.latestOutfitAdvice?.top,
            latestInferredContext.latestOutfitAdvice?.bottom,
          ]
            .filter(Boolean)
            .join(' ')
        }
        fabricHint={
          runwayLookContext?.fabricHint ||
          autoRunwayContext?.fabricHint ||
          latestInferredContext.latestOutfitAdvice?.fabricRecommendation
        }
      />

      {/* 2. Multi-Turn Gemini Chatbot with Google Search Grounding */}
      <GeminiChatbotModal
        isOpen={isGeminiChatbotOpen}
        onClose={() => setIsGeminiChatbotOpen(false)}
        language={language}
        gender={gender || 'auto'}
        stylePreference={styleSelection && styleSelection !== 'auto' ? styleSelection : null}
        ageGroup={ageGroup || 'auto'}
        onAgentStateSync={(state, info) =>
          applyAgentStateToStudio(state, { sourcePrompt: info?.userText })
        }
      />

      {/* 3. Real-Time Voice Conversation */}
      <LiveVoiceModal
        isOpen={isLiveVoiceOpen}
        onClose={() => setIsLiveVoiceOpen(false)}
        gender={gender}
        ageGroup={ageGroup}
        skinTone={skinTone}
        budgetTier={budgetTier}
        styleSelection={styleSelection}
        season={season}
        language={language}
        onAgentStateSync={(state, info) =>
          applyAgentStateToStudio(state, { sourcePrompt: info?.userText })
        }
      />

      {/* 3b. Live Stylist Camera Style & Grooming Analyzer */}
      <LiveCameraStylistModal
        isOpen={isLiveCameraOpen}
        onClose={() => setIsLiveCameraOpen(false)}
        language={language}
        onAttachPhoto={(dataUrl) => {
          setAttachedImages((prev) =>
            [...prev, normalizeDataUrlToAttachment(dataUrl, 'live-camera-look.jpg')].slice(0, MAX_CHAT_IMAGES)
          );
        }}
        onAnalyzePhoto={(capturedDataUrl) => {
          const effectiveLang: Language = language || 'roman';
          let livePrompt = '';
          let bubbleLabel = '';
          if (isRtlLanguage(effectiveLang)) {
            livePrompt = 'میری اس لائیو کیمرہ تصویر کا بغور معائنہ کریں: چہرے، جلد کی رنگت، بالوں/داڑھی اور نظر آنے والے لباس کا حقیقت پسندانہ جائزہ لیں اور چاروں مکمل سیکشنز (پروفائل، جو پہلے سے اچھا ہے، گرومنگ و سکن کیئر ٹپس، اور لباس و درزی کی بہتری) فراہم کریں۔';
            bubbleLabel = 'لائیو کیمرہ فوٹو اینالیسس';
          } else if (effectiveLang === 'en') {
            livePrompt = 'Please inspect my live camera photo carefully: strictly analyze only visibly present facial features, skin tone, hair/beard, and visible clothing (do not hallucinate unseen clothes), and provide all four complete sections: detected profile, what works great, grooming & skincare tips with realistic PKR prices, and outfit/darzi fit upgrades.';
            bubbleLabel = 'Live Camera Photo Analysis';
          } else if (effectiveLang === 'en_ur') {
            livePrompt = 'Please inspect my live camera photo carefully in simple English & Urdu (بآسانی سمجھ آنے والی انگریزی اور اردو میں): strictly analyze visibly present facial features, skin tone, hair/beard, and visible clothing, and provide all four sections with realistic PKR prices.';
            bubbleLabel = 'Live Camera Photo Analysis';
          } else {
            livePrompt = 'Meri is live camera photo ka tafseeli tajzia karein: chehra, skin tone, baal/darhi aur jo kapray nazar aa rahe hain sirf unhi ka haqeeqat-pasandana jaiza lein (unseen clothes invent na karein) aur chaaron sections (detected profile, what works great, grooming & skincare tips ba-shumool PKR prices, aur outfit & darzi fit upgrades) faraham karein.';
            bubbleLabel = 'Live Camera Photo Analysis';
          }
          handleSend(livePrompt, 'grooming', {
            inlineImages: [capturedDataUrl],
            skipClarification: true,
            displayBubbleText: bubbleLabel,
            overrideProfile: { language: effectiveLang },
          });
        }}
      />

      {/* 4. Built-in Instant Browser Try-On Studio */}
      <UnifiedTryOnModal
        isOpen={isUnifiedTryOnOpen}
        onClose={() => setIsUnifiedTryOnOpen(false)}
        language={language}
        gender={
          gender && gender !== 'auto'
            ? gender
            : latestInferredContext.inferredGender === 'women'
            ? 'women'
            : latestInferredContext.inferredGender === 'men'
            ? 'men'
            : 'auto'
        }
        prefillOutfit={tryOnPrefill}
      />

      {/* 5. Unified Supabase Auth & Account Profile Modal */}
      <AuthModal
        isOpen={isAuthModalOpen || isPasswordRecovery}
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
