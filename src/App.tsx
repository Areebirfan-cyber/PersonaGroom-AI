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
import { inferGenderFromConversation, resolveEffectiveGenderWithSource } from './utils/genderInference';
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
import { Studio3DAction } from './components/studio3d/studioActions';
import { wardrobeItemToStudioActions } from './components/studio3d/productTwinMapper';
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
import { generateImageWithFailover } from './services/freeImageGen';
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
  ChevronLeft,
  ChevronRight,
  ShoppingBag,
  User,
  Sun,
  Moon,
  Star,
  ArrowRight,
  Feather,
  Download,
  ThumbsUp,
  ThumbsDown,
} from 'lucide-react';
import { BrandMonogram } from './components/BrandMonogram';
import { AtelierBackdrop } from './components/AtelierBackdrop';
import { StudioIcon, StudioIconKey } from './components/StudioIcon';

interface CulturalStyleTipsData {
  title: string;
  culturalNote: string;
  tips: string[];
  source?: string;
}

const styleTipsClientCache = new Map<string, CulturalStyleTipsData>();

const CLIENT_PRODUCT_KEYWORDS_REGEX =
  /\b(shampoo|conditioner|facewash|face\s*wash|cleanser|serum|cream|lotion|moisturizer|moisturiser|sunscreen|sunblock|spf|toner|mask|face\s*mask|hair\s*mask|scrub|soap|gel|hair\s*gel|wax|pomade|hair\s*oil|beard\s*oil|beard|daari|darhi|moustache|dandruff|hairfall|hair\s*fall|hair\s*loss|bald|alopecia|frizz|frizzy|split\s*ends|dry\s*scalp|oily\s*scalp|acne|pimple|pimples|blackhead|whitehead|dark\s*circles|dark\s*spots|pigmentation|eczema|rash|itch|itchy|dry\s*skin|oily\s*skin|sensitive\s*skin|argan\s*oil|castor\s*oil|coconut\s*oil|rosehip|niacinamide|salicylic|vitamin\s*c|retinol|hyaluronic|keratin|biotin|minoxidil|perfume|attar|fragrance|body\s*spray|deodorant|deo|trimmer|razor|shaver|epilator|comb|brush|dryer|straightener|lipstick|foundation|concealer|mascara|kajal|eyeliner|blush|compact|powder|primer|balm|lip\s*balm|skincare|skin\s*care|haircare|hair\s*care|grooming|acne\s*wash|wash|oil|spray|product)\b/i;

const CLIENT_EXPLICIT_OUTFIT_REGEX =
  /\b(outfit|outfits|dress|dresses|kapray|kapde|suit|suits|kurta|shalwar|kameez|lehenga|lehnga|gharara|sharara|frock|sherwani|waistcoat|prince\s*coat|abaya|dupatta|jacket|coat|blazer|shirt|t-shirt|jeans|trouser|pants|chappal|khussa|shoes|jootay)\b/i;

const isNonOutfitProductQuery = (text?: string | null): boolean => {
  const s = String(text || '').trim();
  if (!s) return false;
  return CLIENT_PRODUCT_KEYWORDS_REGEX.test(s) && !CLIENT_EXPLICIT_OUTFIT_REGEX.test(s);
};

interface FailSafeImageCardProps {
  primarySrc: string;
  fallbackSrc: string;
  localFallbackSrc?: string;
  caption: string;
  isAiGen: boolean;
  isGenerating: boolean;
  isProductPreview?: boolean;
  isRealProductPhoto?: boolean;
  productSourceUrl?: string;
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
  isProductPreview = false,
  isRealProductPhoto = false,
  productSourceUrl,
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

  // Safety timeout so "Loading Style Visual..." / "Loading Product Photo..." can never hang forever
  useEffect(() => {
    if (isLoaded || hasError || isGenerating || !currentSrc) return;
    const timer = window.setTimeout(() => {
      if (fallbackSrc && currentSrc !== fallbackSrc) {
        setCurrentSrc(fallbackSrc);
      } else {
        setHasError(true);
        setIsLoaded(false);
      }
    }, 10000);
    return () => window.clearTimeout(timer);
  }, [currentSrc, fallbackSrc, hasError, isGenerating, isLoaded]);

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
    if (isProductPreview) {
      setStyleTips(null);
      setIsLoadingTips(false);
      return;
    }
    const controller = new AbortController();
    fetchCulturalTips(false, controller.signal);
    return () => controller.abort();
  }, [category, gender, language, season, stylePreference, isProductPreview]);

  const handleError = () => {
    if (fallbackSrc && currentSrc !== fallbackSrc) {
      setCurrentSrc(fallbackSrc);
    } else {
      setIsLoaded(false);
      setHasError(true);
    }
  };

  if (hasError || !currentSrc) {
    return (
      <div className="mx-auto flex w-full max-w-[390px] flex-col items-center justify-center gap-3 rounded-[22px] border border-border/80 bg-secondary/45 px-5 py-7 text-center shadow-sm">
        <span className="text-sm font-medium text-foreground">
          {language === 'en'
            ? isProductPreview
              ? 'Could not load product photo.'
              : 'Could not load image.'
            : isProductPreview
            ? 'Product ki tasveer load nahi ho saki.'
            : 'Tasveer load nahi ho saki.'}
        </span>
        <button
          type="button"
          onClick={() => {
            setHasError(false);
            setIsLoaded(false);
            setCurrentSrc(primarySrc);
            onRegenerate();
          }}
          disabled={isGenerating}
          className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 transition cursor-pointer disabled:opacity-50"
        >
          <RefreshCw size={12} className={isGenerating ? 'animate-spin' : ''} />
          <span>{isGenerating ? 'Loading...' : 'Retry'}</span>
        </button>
      </div>
    );
  }

  const isUr = isRtlLanguage(language);
  const displayCaption = isProductPreview ? 'Product Preview' : caption;
  const badgeLabel = isProductPreview
    ? isRealProductPhoto
      ? 'Real Product Photo'
      : 'Product Preview'
    : 'STUDIO OUTFIT PREVIEW';

  return (
    <div
      className={`space-y-2 transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none motion-reduce:opacity-100 motion-reduce:translate-y-0 motion-reduce:scale-100 ${
        hasEntered ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-3 scale-[0.985]'
      }`}
    >
      <figure
        onClick={onOpenLightbox}
        className="group relative mx-auto w-full max-w-[390px] cursor-pointer overflow-hidden rounded-[22px] border border-border/80 bg-secondary/25 shadow-[0_18px_42px_-18px_rgba(0,0,0,0.5)] transition-all duration-300 hover:border-primary/60"
      >
        <div
          className={`relative w-full overflow-hidden ${
            isProductPreview ? 'aspect-square bg-white/95' : 'aspect-[3/4] bg-secondary/45'
          }`}
        >
          {!isLoaded && !isGenerating && (
            <div className="atelier-loading-shimmer absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-secondary/70 z-10 backdrop-blur-xs">
              <span className="atelier-icon-well h-11 w-11 rounded-full flex items-center justify-center text-primary">
                <RefreshCw size={18} className="animate-spin" />
              </span>
              <span className="text-xs font-semibold text-muted-foreground tracking-wide">
                {isProductPreview ? 'Loading Product Photo...' : 'Loading Style Visual...'}
              </span>
            </div>
          )}

          <img
            src={currentSrc}
            alt={displayCaption}
            referrerPolicy="no-referrer"
            loading="lazy"
            onLoad={(e) => {
              const img = e.currentTarget;
              if (img.naturalWidth === 0 || img.naturalWidth < 10) {
                handleError();
              } else {
                setIsLoaded(true);
                setHasError(false);
              }
            }}
            onError={handleError}
            className={`h-full w-full transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03] ${
              isProductPreview ? 'object-contain p-3' : 'object-cover object-top'
            } ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
          />

          <div className="pointer-events-none absolute inset-0 bg-[#090A0D]/45 opacity-0 group-hover:opacity-100 transition duration-200 flex items-center justify-center gap-2 z-20">
            <span className="rounded-full border border-[#D6B36A]/40 bg-[#090A0D]/82 px-3.5 py-1.5 text-xs font-semibold text-[#FAF6F0] backdrop-blur-md flex items-center gap-1.5 shadow-lg">
              <Maximize2 size={13} className="text-[#D6B36A]" /> Click for Full View &amp; Zoom
            </span>
          </div>

          {(isAiGen || isProductPreview) && (
            <div className="pointer-events-none absolute top-3 left-3 rounded-full border border-[#D6B36A]/35 bg-[#090A0D]/78 px-3 py-1 text-[11px] font-bold tracking-wide text-[#FAF6F0] backdrop-blur-md shadow-md flex items-center gap-1.5 z-20">
              <Sparkles size={11} className="text-[#D6B36A]" />
              <span>{badgeLabel}</span>
            </div>
          )}

          {isGenerating && (
            <div className="atelier-loading-shimmer absolute inset-0 bg-[#090A0D]/85 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-4 text-center z-30">
              <span className="atelier-icon-well h-12 w-12 rounded-full flex items-center justify-center">
                <RefreshCw size={20} className="animate-spin text-[#D6B36A]" />
              </span>
              <span className="text-sm font-semibold text-[#FAF6F0] tracking-wide">
                {isProductPreview ? 'Finding product photo...' : 'Crafting your look...'}
              </span>
            </div>
          )}
        </div>

        <figcaption className="liquid-glass-subcard border-t border-border/60 px-4 py-2.5 text-xs uppercase tracking-[0.1em] text-muted-foreground flex items-center justify-between gap-2">
          <span className="font-semibold text-foreground truncate max-w-[70%]">
            {displayCaption}
          </span>
          <span className="text-primary flex items-center gap-1 shrink-0 font-semibold">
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
              ? isProductPreview
                ? 'Refreshing...'
                : 'Crafting visual...'
              : isProductPreview
              ? '↻ Refresh Photo'
              : '↻ Nayi Tasveer'}
          </span>
        </button>

        <div className="flex items-center gap-3">
          {isProductPreview && productSourceUrl && /^https?:\/\//i.test(productSourceUrl) && (
            <a
              href={productSourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium text-primary hover:underline flex items-center gap-1"
            >
              <ExternalLink size={11} />
              <span>Source</span>
            </a>
          )}
          <button
            type="button"
            onClick={onOpenLightbox}
            className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 cursor-pointer"
          >
            <Maximize2 size={12} />
            <span>Open in Fullscreen</span>
          </button>
        </div>
      </div>

      {/* Contextual Cultural Style Tips Section (outfits only — hidden for product previews) */}
      {!isProductPreview && (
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
      )}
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

function sanitizeDisplayFollowUp(
  rawFollowUp: string | undefined,
  advice: StylingAdvice,
  budgetTier: string | null | undefined,
  stylePreference: string | null | undefined,
  isUrduMode: boolean
): string {
  const clean = stripAgentStateTags(rawFollowUp || '').trim();
  if (!clean) return '';

  const hasOccasion = Boolean(
    (advice.detectedContext?.occasion && advice.detectedContext.occasion !== 'Everyday') ||
      (stylePreference && stylePreference !== 'auto' && stylePreference !== 'null')
  );
  const hasBudget = Boolean(
    advice.detectedContext?.budget ||
      advice.estimatedBudgetPkr ||
      (budgetTier && budgetTier !== 'auto' && budgetTier !== 'null')
  );

  if (hasOccasion && hasBudget) return clean;

  const claimsBoth =
    /bataye\s+gaye\s+mauq\w*\s*(?:aur|and)\s*budget|bataye\s+gaye\s+budget\s*(?:aur|and)\s*mauq|btaye\s+gaye\s+mauq|mentioned\s+occasion\s+and\s+budget|stated\s+occasion\s+and\s+budget|given\s+occasion\s+and\s+budget|بتائے\s+گئے\s+موقع\s+اور\s+بجٹ|بتائے\s+گئے\s+بجٹ\s+اور\s+موقع/i.test(
      clean
    );
  const falseOccasion =
    !hasOccasion &&
    /bataye\s+gaye\s+mauq|btaye\s+gaye\s+mauq|mentioned\s+occasion|stated\s+occasion|بتائے\s+گئے\s+موقع/i.test(clean);
  const falseBudget =
    !hasBudget &&
    /bataye\s+gaye\s+budget|btaye\s+gaye\s+budget|mentioned\s+budget|stated\s+budget|بتائے\s+گئے\s+بجٹ/i.test(clean);

  if (claimsBoth || falseOccasion || falseBudget) {
    if (isUrduMode || /[\u0600-\u06FF]/.test(clean)) {
      return 'اگر آپ بتا دیں کہ یہ لباس کس کے لیے ہے، کس موقع اور کتنے بجٹ میں چاہیے، تو میں اس کے مطابق مزید خاص آپشنز تیار کر دوں؟';
    }
    if (advice.detectedLanguage === 'en' || /\b(would you|could you|tailor|outfit|budget)\b/i.test(clean)) {
      return 'If you share who this outfit is for, the occasion, and your PKR budget, would you like me to tailor even more custom options?';
    }
    return 'Agar aap bata dein ke yeh outfit kis ke liye hai, kis mauqe aur kitne budget mein chahiye, to kya main is ke mutabiq mazeed options bana doon?';
  }

  return clean;
}

function extractSuggestedProductItems(advice: StylingAdvice, introText: string): string[] {
  const MAX_PILLS = 6;
  const seen = new Set<string>();
  const items: string[] = [];
  const NON_PRODUCT_HEADING_RE =
    /^(?:\d+\s*[.)]\s*)?(?:total|total\s*budget|kul\s*kharch|budget|note|notes|tip|tips|style\s*tips?|routine|follow[\s-]*up|pakistani\s*outfit\s*look|root\s*cause|assessment|best\s*for|who\s*should\s*avoid|recommended\s*products?|key\s*benefits?|benefits?|possible\s*side\s*effects?|side\s*effects?|precautions?|safety|warning|warnings|how\s*to\s*use|usage|application|frequency|approx\.?\s*price|price|pricing|where\s*to\s*buy|kahan\s*se|skin\s*(?:\/\s*hair\s*)?type|hair\s*type|summary|verdict|pro\s*tip|bonus|important|reminder|disclaimer|conclusion|fabric|color|colors|fit|occasion|season|weather)\b/i;

  const pushClean = (raw?: string): boolean => {
    if (!raw || items.length >= MAX_PILLS) return false;
    let clean = raw
      .replace(/[*#_`>~]+/g, ' ')
      .replace(/^\s*(?:\d+[.)]|[-*•])\s*/, '')
      .replace(
        /^\s*(?:outfit|option|look|style|pick|step)\s*\d+\s*[:\-–—]\s*/i,
        ''
      )
      .replace(
        /^\s*(?:outfit|clothes|kapray|kapde|top|bottom|shoes|footwear|jootay|accessory|accessories|skincare|skin\s*care|facewash|face\s*wash|cleanser|moisturizer|sunscreen|makeup|lipstick|foundation|shampoo)\s*[:\-–—]\s*/i,
        ''
      )
      .replace(/\s*:\s*.*$/, '')
      .replace(/\([^)]*(?:pkr|rs\.?|budget|approx)[^)]*\)/gi, '')
      .replace(/(?:~|approx\.?)?\s*(?:pkr|rs\.?)\s*[\d,.]+(?:\s*[-–—to]+\s*[\d,.]+)?/gi, '')
      .replace(/[—–]\s.*$/, '')
      .replace(/\s+-\s+.*$/, '')
      .replace(/\s*\([^)]*\)\s*$/, '')
      .replace(/[:.,;]+$/, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean || clean.length < 3 || clean.length > 64) return false;
    if (
      NON_PRODUCT_HEADING_RE.test(clean) ||
      /^(?:outfit|option|look|style|pick|step)\s*\d+$/i.test(clean) ||
      /\?$/.test(clean) ||
      /^\d+$/.test(clean) ||
      /^(?:men|women|male|female|unisex|yes|no|morning|night|subah|raat)$/i.test(clean)
    ) {
      return false;
    }
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      items.push(clean);
      return true;
    }
    return false;
  };

  if (Array.isArray(advice.recommendedItems)) {
    for (const r of advice.recommendedItems) {
      pushClean(r?.name);
    }
  }
  if (advice.top) pushClean(advice.top);
  if (advice.bottom) pushClean(advice.bottom);
  if (advice.footwear) pushClean(advice.footwear);

  const lines = String(introText || '').split(/\n+/);
  for (const line of lines) {
    if (items.length >= MAX_PILLS) break;
    const isBulletLine = /^\s*(?:[-*•]|\d+[.)])/.test(line);
    const boldMatches = Array.from(line.matchAll(/\*\*([^*]{2,90})\*\*/g));
    let addedFromBold = false;
    for (const m of boldMatches) {
      if (items.length >= MAX_PILLS) break;
      const candidate = m[1]?.trim() || '';
      if (!candidate || NON_PRODUCT_HEADING_RE.test(candidate.replace(/[:.,;]+$/, '').trim())) {
        continue;
      }
      if (pushClean(candidate)) {
        addedFromBold = true;
      }
    }
    if (!addedFromBold && isBulletLine) {
      const beforeColon = line.includes(':') ? line.split(':')[0] : line;
      pushClean(beforeColon);
    }
  }

  return items.slice(0, MAX_PILLS);
}

function extractMatchedOutfitDetails(
  advice: StylingAdvice,
  introText: string,
  gender: 'men' | 'women' | 'unisex'
) {
  const lines = String(introText || '')
    .split(/\n+/)
    .map((l) => l.replace(/[*#_`>~]+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const outfitLines = lines.filter(
    (l) =>
      !/\b(total\s*budget|kul\s*kharch|skincare|skin\s*care|cleanser|face\s*wash|moisturizer|sunscreen|sunblock|spf|toner|serum|acne|pimple|routine)\b/i.test(
        l
      ) && !/\?$/.test(l)
  );
  const stripPrice = (s: string) =>
    s
      .replace(/^\s*(?:\d+[.)]|[-*•])\s*/, '')
      .replace(/^\s*(?:outfit|clothes|kapray|kapde|top|bottom|shoes|footwear|jootay)\s*[:\-–—]\s*/i, '')
      .replace(/\([^)]*(?:pkr|rs\.?|approx)[^)]*\)/gi, '')
      .replace(/(?:~|approx\.?)?\s*(?:pkr|rs\.?)\s*[\d,.]+(?:\s*[-–—to]+\s*[\d,.]+)?/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

  const joinedOutfitText = outfitLines.map(stripPrice).join(' ');
  const firstClothingLine =
    outfitLines
      .find(
        (l) =>
          /\b(kurta|kameez|shalwar|shirt|t-shirt|tee|polo|jeans|chino|trouser|pant|lehenga|lehnga|sharara|gharara|anarkali|frock|maxi|saree|sherwani|waistcoat|prince\s*coat|jacket|blazer|hoodie|suit|dress|dupatta|kurti)\b/i.test(
            l
          ) &&
          !/^\s*(?:shoes|footwear|jootay)\b/i.test(l)
      ) ||
    outfitLines.find((l) => /^\s*(?:[-*•]|\d+[.)])/.test(l)) ||
    '';
  const footwearLine =
    outfitLines.find((l) =>
      /\b(shoes|footwear|jootay|sneaker|sneakers|loafer|loafers|khussa|chappal|peshawari|sandal|sandals|heel|heels|khussay|kolhapuri)\b/i.test(
        l
      )
    ) || '';

  const colorMatches = joinedOutfitText.match(
    /\b(off[\s-]*white|crisp\s*white|white|cream|ivory|black|navy|sky\s*blue|powder\s*blue|blue|olive|sage|emerald|mint|green|maroon|burgundy|red|pink|peach|beige|sand|khaki|camel|brown|tan|grey|charcoal|mustard|yellow|purple|lilac|gold|silver)\b/gi
  );
  const detectedColors = colorMatches
    ? Array.from(new Set(colorMatches.map((c) => c.trim()))).slice(0, 3).join(', ')
    : '';
  const fabricMatches = joinedOutfitText.match(
    /\b(cotton|lawn|linen|wash\s*&?\s*wear|khaddar|karandi|silk|organza|chiffon|velvet|jamawar|boski|denim|chinos|chambray|cambric)\b/gi
  );
  const detectedFabric = fabricMatches
    ? Array.from(new Set(fabricMatches.map((f) => f.trim()))).slice(0, 2).join(', ')
    : '';

  const exactOutfitTitle = stripPrice(
    advice.specificTopic || advice.top || firstClothingLine || 'Pakistani outfit'
  ).slice(0, 75);
  const exactColor = (advice.color || detectedColors).slice(0, 55);
  const exactFabric = (advice.fabricRecommendation || detectedFabric).slice(0, 55);
  const exactFootwear = stripPrice(advice.footwear || footwearLine).slice(0, 60);
  const exactBottom = stripPrice(advice.bottom || '').slice(0, 65);

  const genderLockSuffix =
    gender === 'women'
      ? 'womenswear, full outfit visible, clean studio background, NO man'
      : gender === 'men'
      ? 'menswear, full outfit visible, clean studio background, NO woman, NO dupatta'
      : 'full outfit visible, clean studio background';

  const coreGarmentPhrase = [exactOutfitTitle, exactColor, exactFabric]
    .filter(Boolean)
    .join(', ')
    .slice(0, 105);

  const matchedTitle =
    gender === 'women'
      ? `young woman wearing ${coreGarmentPhrase || exactOutfitTitle}`
      : gender === 'men'
      ? `young man wearing ${coreGarmentPhrase || exactOutfitTitle}`
      : coreGarmentPhrase || exactOutfitTitle;

  const matchedSearchQuery = [
    advice.englishOutfitQuery || exactOutfitTitle,
    exactColor,
    exactFabric,
    gender === 'women' ? 'women' : gender === 'men' ? 'men' : '',
  ]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    displayTitle: exactOutfitTitle.slice(0, 60),
    title: matchedTitle.slice(0, 80),
    garment: `${coreGarmentPhrase}, ${genderLockSuffix}`.slice(0, 130),
    bottom: exactBottom,
    fabric: exactFabric,
    colorName: exactColor,
    footwear: exactFootwear,
    accessories: genderLockSuffix,
    searchQuery: matchedSearchQuery,
  };
}

interface MatchedOutfitCardSpec {
  displayTitle: string;
  title: string;
  garment: string;
  bottom: string;
  fabric: string;
  colorName: string;
  footwear: string;
  accessories: string;
  searchQuery: string;
  primaryColorHex?: string;
  secondaryColorHex?: string;
  isWestern?: boolean;
}

function extractMultipleMatchedOutfitDetails(
  advice: StylingAdvice,
  introText: string,
  gender: 'men' | 'women' | 'unisex'
): MatchedOutfitCardSpec[] {
  const MAX_OUTFITS = 3;
  const GARMENT_WORD_RE =
    /\b(kurta|kameez|shalwar|shirt|button[\s-]*down|dress\s*shirt|oxford|t-shirt|tee|polo|jeans|denim|chino|chinos|trouser|trousers|pant|pants|lehenga|lehnga|sharara|gharara|anarkali|frock|maxi|saree|sherwani|waistcoat|prince\s*coat|jacket|blazer|hoodie|suit|dress|dupatta|kurti)\b/i;
  const TRADITIONAL_RE =
    /\b(kurta|kameez|shalwar|lehenga|lehnga|sharara|gharara|anarkali|saree|sherwani|waistcoat|prince\s*coat|dupatta|kurti)\b/i;
  const WESTERN_RE =
    /\b(shirt|button[\s-]*down|dress\s*shirt|oxford|t-shirt|tee|polo|jeans|denim|chino|chinos|trouser|trousers|pant|pants|blazer|suit|jacket|coat|sneakers?|loafers?)\b/i;
  const COLOR_RE =
    /\b(off[\s-]*white|crisp\s*white|white|cream|ivory|black|navy\s*blue|navy|dark\s*blue|light\s*blue|sky\s*blue|powder\s*blue|blue|olive\s*green|olive|sage|emerald|mint|green|maroon|burgundy|red|pink|peach|beige|sand|khaki|camel|brown|tan|charcoal\s*grey|charcoal|dark\s*grey|grey|gray|mustard|yellow|purple|lilac|gold|silver)\b/gi;
  const FABRIC_RE =
    /\b(cotton|lawn|linen|wash\s*&?\s*wear|khaddar|karandi|silk|organza|chiffon|velvet|jamawar|boski|denim|chino|chinos|chambray|cambric|wool|tweed|oxford|poplin|polyester|twill)\b/gi;
  const BARE_OUTFIT_LABEL_RE = /^(?:outfit|option|look|style|pick)\s*\d*\s*[:\-–—.]*$/i;

  const stripPriceAndPrefix = (s: string) =>
    s
      .replace(/[*#_`>~]+/g, ' ')
      .replace(/^\s*(?:\d+[.)]|[-*•])\s*/, '')
      .replace(/^\s*(?:outfit|option|look|style|pick)\s*\d+\s*[:\-–—]\s*/i, '')
      .replace(/\([^)]*(?:pkr|rs\.?|approx|budget)[^)]*\)/gi, '')
      .replace(/(?:~|approx\.?)?\s*(?:pkr|rs\.?)\s*[\d,.]+(?:\s*[-–—to]+\s*[\d,.]+)?/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

  const deriveShortOutfitTitle = (rawTop: string, rawBottom: string, fallbackTitle: string): string => {
    const cleanPart = (p: string) =>
      p
        .replace(/^\s*(?:top|shirt|bottom|pants?|trousers?|jeans|chinos|outfit|look|option|style)\s*\d*\s*[:\-–—]\s*/i, '')
        .replace(/\b(?:fitted|slim[\s-]*fit|regular[\s-]*fit|classic|crisp|tailored|paired\s+with|matched\s+with|with|a|an|the|for|in|clean|smart|casual)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .replace(/^[,.\-–—\s]+|[,.\-–—\s]+$/g, '')
        .trim();
    const topPiece = cleanPart(rawTop).split(/\s+/).slice(0, 4).join(' ');
    const bottomPiece = cleanPart(rawBottom).split(/\s+/).slice(0, 4).join(' ');
    const titleCase = (str: string) =>
      str.replace(/\b([a-z])/gi, (m) => m.toUpperCase());
    if (topPiece && bottomPiece && !topPiece.toLowerCase().includes(bottomPiece.toLowerCase())) {
      return titleCase(`${topPiece} & ${bottomPiece}`).slice(0, 52);
    }
    const fb = stripPriceAndPrefix(fallbackTitle).replace(/[:.,;]+$/, '').trim();
    if (fb && !BARE_OUTFIT_LABEL_RE.test(fb)) {
      return fb.slice(0, 52);
    }
    return titleCase(topPiece || bottomPiece || 'Smart Outfit').slice(0, 52);
  };

  const buildSpecFromBlock = (rawTitle: string, blockText: string, hexes?: string[]): MatchedOutfitCardSpec | null => {
    const rawHeadingCleaned = stripPriceAndPrefix(rawTitle).replace(/[:.,;]+$/, '').trim();
    const cleanBody = stripPriceAndPrefix(blockText);
    const fullTextRaw = `${rawHeadingCleaned} ${cleanBody}`;
    const positiveText = fullTextRaw.replace(
      /\b(?:no|not|without|avoid)\s+(?:a\s+|an\s+|any\s+)?(?:kurta(?:\s*[- ]\s*shalwar|\s+pajama)?|shalwar\s*kameez|shalwar|kameez|dupatta|traditional\s+tunic|tunic)\b/gi,
      ' '
    );
    if (!fullTextRaw.trim() || fullTextRaw.trim().length < 4) return null;

    const isTrad = TRADITIONAL_RE.test(positiveText);
    const isWestern = !isTrad && WESTERN_RE.test(positiveText);
    const colors = Array.from(
      new Set((positiveText.match(COLOR_RE) || []).map((c) => c.trim()))
    )
      .slice(0, 3)
      .join(', ');
    const fabrics = Array.from(
      new Set((positiveText.match(FABRIC_RE) || []).map((f) => f.trim()))
    )
      .slice(0, 2)
      .join(', ');

    const topClauseMatch = positiveText.match(
      /([^.,;\n+]*\b(?:white|black|navy|blue|olive|beige|grey|gray|cream|ivory|maroon|green|pink|brown|checked|striped|plain)?\s*(?:oxford|cotton|linen|denim|flannel)?\s*(?:button[\s-]*down\s+shirt|dress\s+shirt|shirt|polo|t-shirt|tee|blazer|jacket|kurta|kameez|sherwani|waistcoat)\b[^.,;\n+]*)/i
    );
    const exactTop = topClauseMatch
      ? topClauseMatch[1].replace(/^\s*(?:top|shirt|kurta|outfit|option|look)\s*\d*\s*[:\-–—]\s*/i, '').trim().slice(0, 70)
      : '';

    const bottomMatch = positiveText.match(
      /([^.,;\n+]*\b(?:dark\s+blue|light\s+blue|navy\s+blue|navy|black|olive|beige|khaki|tan|charcoal|grey|gray|brown|cream|white)?\s*(?:denim|cotton|slim[\s-]*fit|straight[\s-]*fit|tailored)?\s*(?:trousers?|pants?|chinos?|jeans|shalwar|pajama|lehenga|sharara|gharara)\b[^.,;\n+]*)/i
    );
    const exactBottom = bottomMatch
      ? bottomMatch[1].replace(/^\s*(?:bottom|pant|pants|trousers?|jeans|chinos?)\s*[:\-–—]\s*/i, '').trim().slice(0, 70)
      : '';

    const footwearMatch = positiveText.match(
      /([^.,;\n+]*\b(?:white|black|brown|tan|suede|leather|canvas)?\s*(?:leather\s+shoes|dress\s+shoes|loafers?|sneakers?|oxfords?|derby|boots?|shoes?|khussa|peshawari|chappal|sandals?|heels?)\b[^.,;\n+]*)/i
    );
    const exactFootwear = footwearMatch
      ? footwearMatch[1].replace(/^\s*(?:footwear|shoes|jootay)\s*[:\-–—]\s*/i, '').trim().slice(0, 65)
      : '';

    const cleanTitle =
      rawHeadingCleaned && !BARE_OUTFIT_LABEL_RE.test(rawHeadingCleaned) && GARMENT_WORD_RE.test(rawHeadingCleaned)
        ? rawHeadingCleaned.slice(0, 60)
        : deriveShortOutfitTitle(exactTop, exactBottom, rawHeadingCleaned);

    if (!cleanTitle || cleanTitle.length < 3 || BARE_OUTFIT_LABEL_RE.test(cleanTitle)) return null;

    const genderWord = gender === 'women' ? 'woman' : gender === 'men' ? 'man' : 'model';
    const genderShort = gender === 'women' ? 'women' : gender === 'men' ? 'men' : '';
    const westernPrefix = isWestern
      ? gender === 'women' ? 'Western womenswear' : gender === 'men' ? 'Western menswear' : 'Western fashion'
      : '';
    const genderLock = isWestern
      ? `${westernPrefix}, full outfit visible, clean studio background, NOT kurta, NOT shalwar kameez, NOT traditional tunic`
      : gender === 'women'
      ? 'womenswear, full outfit visible, clean studio background'
      : gender === 'men'
      ? 'menswear, full outfit visible, clean studio background'
      : 'full outfit visible, clean studio background';

    const garmentParts = Array.from(
      new Set(
        [
          isWestern ? westernPrefix : '',
          cleanTitle,
          exactTop && !cleanTitle.toLowerCase().includes(exactTop.toLowerCase()) ? exactTop : '',
          exactBottom && !cleanTitle.toLowerCase().includes(exactBottom.toLowerCase()) ? exactBottom : '',
          exactFootwear ? `with ${exactFootwear}` : '',
          colors && !cleanTitle.toLowerCase().includes(colors.toLowerCase()) ? colors : '',
          fabrics,
        ]
          .map((p) => p.trim())
          .filter(Boolean)
      )
    );
    const garmentDesc = garmentParts.join(', ').slice(0, 200);

    const searchParts = [
      cleanTitle,
      exactBottom && !cleanTitle.toLowerCase().includes(exactBottom.toLowerCase().split(' ').slice(-1)[0] || '') ? exactBottom : '',
      exactFootwear && !cleanTitle.toLowerCase().includes(exactFootwear.toLowerCase()) ? exactFootwear : '',
      colors && !cleanTitle.toLowerCase().includes(colors.toLowerCase()) ? colors : '',
      genderShort,
    ]
      .filter(Boolean)
      .join(' ')
      .replace(/\b(?:with|and|or|for|a|an|the|paired|clean|smart)\b/gi, ' ')
      .replace(/&/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const styleQualifier = isTrad ? 'Pakistani ' : isWestern ? `${westernPrefix} ` : '';
    return {
      displayTitle: cleanTitle,
      title: `${styleQualifier}${genderWord} wearing ${cleanTitle}`.replace(/\s+/g, ' ').trim().slice(0, 95),
      garment: `${garmentDesc}, ${genderLock}`.slice(0, 260),
      bottom: exactBottom,
      fabric: fabrics,
      colorName: colors,
      footwear: exactFootwear,
      accessories: isTrad ? genderLock : `clean studio fashion photography, ${genderLock}`,
      searchQuery: searchParts || `${cleanTitle} ${genderShort}`.trim(),
      primaryColorHex: hexes?.[0],
      secondaryColorHex: hexes?.[1],
      isWestern,
    };
  };

  // 1) Prefer parsing distinct outfits directly from the LATEST reply text (introText) so stale fields never bleed in
  const rawLines = String(introText || '').split(/\n+/);
  const blocks: Array<{ title: string; body: string }> = [];
  let currentBlock: { title: string; body: string } | null = null;

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const isTopHeading =
      /^(?:\d+[.)]\s*|[-*•]\s*)?\*\*\s*(?:outfit|option|look|style)\s*\d+[^*]*\*\*/i.test(trimmed) ||
      /^(?:\d+[.)]|[-*•])\s*\*\*[^*]{4,90}\*\*/.test(trimmed) ||
      /^#{2,4}\s+(?:outfit|option|look|style)?\s*\d*\s*[:\-–—.]?\s*\S+/i.test(trimmed);

    if (isTopHeading) {
      const boldMatch = trimmed.match(/\*\*([^*]{3,95})\*\*/);
      const afterBold = boldMatch
        ? trimmed.slice((boldMatch.index || 0) + boldMatch[0].length).replace(/^[\s:\-–—]+/, '').trim()
        : '';
      const headingRaw = boldMatch ? boldMatch[1] : trimmed.replace(/^#{2,4}\s+/, '');
      const cleanHeading = stripPriceAndPrefix(headingRaw.replace(/\s*:\s*(?=.*:).*$/, ''));
      let headingTitleOnly = cleanHeading.includes(':')
        ? cleanHeading.split(':')[0].trim()
        : cleanHeading;
      if (BARE_OUTFIT_LABEL_RE.test(headingTitleOnly) && afterBold) {
        const afterFirstClause = afterBold.split(/(?:[—–|]|\s+-\s+|\s*\()/)[0]?.trim() || afterBold;
        headingTitleOnly = stripPriceAndPrefix(afterFirstClause.split(':')[0] || afterFirstClause);
      }
      const isOutfitMarker = /^(?:outfit|option|look|style)\s*\d+/i.test(boldMatch?.[1] || trimmed);
      if (GARMENT_WORD_RE.test(headingTitleOnly) || isOutfitMarker) {
        if (currentBlock) blocks.push(currentBlock);
        currentBlock = {
          title: headingTitleOnly,
          body: afterBold || trimmed.replace(/\*\*[^*]+\*\*:?/, '').trim(),
        };
        continue;
      }
    }
    if (currentBlock) {
      if (/^(?:total|note|tip|follow|budget\s*tip|disclaimer|summary)\b/i.test(stripPriceAndPrefix(trimmed))) {
        blocks.push(currentBlock);
        currentBlock = null;
      } else {
        currentBlock.body += ` ${trimmed}`;
      }
    }
  }
  if (currentBlock) blocks.push(currentBlock);

  // Filter out generic sub-bullets like "Footwear:" / "Accessories:" / "Fabric:" / "Price:"
  const outfitBlocks = blocks
    .filter(
      (b) =>
        !/^(?:top|shirt|bottom|pant|pants|trouser|footwear|shoes|accessories|watch|belt|fabric|color|colors|price|approx|fit|occasion|budget|styling|tip|note|darzi|how\s*to)\s*$/i.test(
          b.title.trim()
        ) &&
        (GARMENT_WORD_RE.test(b.title) || GARMENT_WORD_RE.test(b.body))
    )
    .slice(0, MAX_OUTFITS);

  if (outfitBlocks.length >= 2) {
    const specs = outfitBlocks
      .map((b) => buildSpecFromBlock(b.title, b.body))
      .filter((s): s is MatchedOutfitCardSpec => Boolean(s));
    if (specs.length >= 2) return specs;
  }

  // 2) If structured curatedOptions exist on the latest advice, build up to 3 cards from them
  if (Array.isArray(advice.curatedOptions) && advice.curatedOptions.length > 0) {
    const optionSpecs = advice.curatedOptions
      .slice(0, MAX_OUTFITS)
      .map((opt) =>
        buildSpecFromBlock(
          opt.title || opt.optionLabel || 'Tailored Outfit',
          [
            opt.outfitCutAndSilhouette,
            opt.colorAndSkinTone,
            opt.seasonAndFabric,
            opt.footwearAndSocks,
          ]
            .filter(Boolean)
            .join(', '),
          opt.colorHexes
        )
      )
      .filter((s): s is MatchedOutfitCardSpec => Boolean(s));
    if (optionSpecs.length > 0) return optionSpecs;
  }

  // 3) Single outfit fallback — prefer the latest parsed block over potentially stale advice.top/fabricRecommendation
  if (outfitBlocks.length === 1) {
    const singleFromBlock = buildSpecFromBlock(outfitBlocks[0].title, outfitBlocks[0].body, advice.colorHexes);
    if (singleFromBlock) return [singleFromBlock];
  }

  const singleLegacy = extractMatchedOutfitDetails(advice, introText, gender);
  return [
    {
      ...singleLegacy,
      primaryColorHex: advice.colorHexes?.[0],
      secondaryColorHex: advice.colorHexes?.[1],
    },
  ];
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
    /^(?:please\s+|plz\s+|pls\s+|kindly\s+)?(?:switch\s+to|change\s+(?:to|theme\s+to)?|set\s+(?:to|theme\s+to)?|enable|make\s+it|turn\s+on|use|karo|kardo|kar\s*do|laga\s*do|lagao)?\s*(dark|night|black|light|day|white|ڈارک|لائٹ|سیاہ|سفید)\s*(?:mode|theme|ui|تھیم|موڈ)?(?:\s*(?:karo|kardo|kar\s*do|kar\s*dein|karein|laga\s*do|lagao|please|plz))?[.!?]*$/i.test(
      raw
    );
  if (!mentionsThemeWord && !isStandaloneShortTheme) return null;

  if (/\b(dark|night|black)\b/i.test(lower) || /ڈارک|اندھیرا|سیاہ/.test(raw)) return 'dark';
  if (/\b(light|day|white|bright)\b/i.test(lower) || /لائٹ|روشن|سفید/.test(raw)) return 'light';
  return null;
}

interface FeaturedStudioLook {
  id: string;
  badgeLabel: string;
  title: string;
  pricePkr: string;
  imageSrc: string;
  gender: 'men' | 'women';
  meta: [
    { icon: 'shirt' | 'sparkles'; label: string },
    { icon: 'fabric'; label: string },
    { icon: 'season'; label: string }
  ];
  advice: StylingAdvice;
}

const FEATURED_STUDIO_LOOKS: FeaturedStudioLook[] = [
  {
    id: 'maroon-kurta-shawl',
    badgeLabel: 'Premium Look',
    title: 'Deep Maroon Kurta with Shawl',
    pricePkr: 'Rs. 18,000 – 25,000',
    imageSrc: '/assets/men_festive.jpg',
    gender: 'men',
    meta: [
      { icon: 'shirt', label: 'Kurta' },
      { icon: 'fabric', label: 'Premium Fabric' },
      { icon: 'season', label: 'Winter Look' },
    ],
    advice: {
      intro: 'A timeless deep maroon cotton-silk kurta paired with crisp ivory straight shalwar and an embroidered Pashmina wool shawl.',
      specificTopic: 'Deep Maroon Kurta with Shawl',
      top: 'Deep maroon straight-cut kurta with minimal antique bronze buttons & structured ban collar',
      bottom: 'Crisp off-white cotton-blend tapered shalwar',
      footwear: 'Hand-stitched black leather Peshawari chappal or polished monk-strap loafers',
      accessories: 'Warm ivory Pashmina shawl with woven border, classic brown leather strap watch & warm amber oud',
      color: 'Deep Burgundy Maroon & Warm Ivory — brightens warm wheatish and olive Pakistani skin tones',
      colorHexes: ['#6B1D2F', '#F4EFE6', '#C9A55A'],
      fabricRecommendation: 'Winter Cotton Karandi & Pashmina Shawl',
      darziTip: '1.5-inch stiff ban collar, neat side-slit chaak finishing, tapered trouser ankle fit (6.5 in)',
      estimatedBudgetPkr: 'PKR 18,000 – 25,000',
      category: 'festive',
      detectedContext: { occasion: 'Winter Festive / Mehndi / Family Dinner', gender: 'Men' },
    },
  },
  {
    id: 'emerald-raw-silk-waistcoat',
    badgeLabel: 'Premium Look',
    title: 'Emerald Green Raw Silk Kurta with Waistcoat',
    pricePkr: 'Rs. 22,000 – 32,000',
    imageSrc: '/assets/formal.jpg',
    gender: 'men',
    meta: [
      { icon: 'shirt', label: 'Kurta' },
      { icon: 'fabric', label: 'Waistcoat' },
      { icon: 'season', label: 'Raw Silk' },
    ],
    advice: {
      intro: 'Regal emerald raw-silk kurta layered under a tailored dark emerald velvet waistcoat with clean antique brass buttons.',
      specificTopic: 'Emerald Green Raw Silk Kurta with Waistcoat',
      top: 'Tailored emerald green waistcoat over crisp ivory/emerald kurta with hidden placket',
      bottom: 'Ivory raw-silk or crisp cotton straight trousers',
      footwear: 'Polished espresso leather loafers or traditional velvet khussa',
      accessories: 'Pocket square in muted champagne, slim metallic wristwatch & woody saffron attar',
      color: 'Royal Emerald & Champagne Ivory — creates balanced evening contrast for Mehndi and Nikkah gatherings',
      colorHexes: ['#064E3B', '#FAF6F0', '#D6B36A'],
      fabricRecommendation: 'Pure Raw Silk & Micro-Velvet Layering',
      darziTip: 'Structured shoulder seam on waistcoat, clean welt chest pocket, slim tailored trouser cut',
      estimatedBudgetPkr: 'PKR 22,000 – 32,000',
      category: 'festive',
      detectedContext: { occasion: 'Nikkah / Walima / Formal Evening', gender: 'Men' },
    },
  },
  {
    id: 'pearl-ivory-anarkali',
    badgeLabel: 'Premium Look',
    title: 'Pearl Ivory & Champagne Anarkali',
    pricePkr: 'Rs. 24,000 – 36,000',
    imageSrc: '/assets/women_festive.jpg',
    gender: 'women',
    meta: [
      { icon: 'sparkles', label: 'Anarkali' },
      { icon: 'fabric', label: 'Organza Silk' },
      { icon: 'season', label: 'Walima Look' },
    ],
    advice: {
      intro: 'Luminous pearl ivory flared Anarkali with delicate champagne tilla borders and sheer organza dupatta for daytime or evening receptions.',
      specificTopic: 'Pearl Ivory & Champagne Anarkali',
      top: 'Flared floor-length ivory kalidar pishwas with fine champagne gota neckline',
      bottom: 'Matching raw-silk churidar or straight-cut izaar',
      footwear: 'Embellished antique-gold leather khussa or block-heel champagne sandals',
      accessories: 'Pearl-drop jhumkas, delicate kundan bangles, soft rose-nude lip & warm jasmine mist',
      color: 'Pearl Ivory & Antique Gold — softly illuminates South Asian undertones under natural and chandelier light',
      colorHexes: ['#F5F0E6', '#C9A55A', '#881337'],
      fabricRecommendation: 'Sheer Organza & Katan Raw Silk Lining',
      darziTip: '12-panel flared kali stitch, fitted bodice with concealed side zipper, finished palu piping on dupatta',
      estimatedBudgetPkr: 'PKR 24,000 – 36,000',
      category: 'festive',
      detectedContext: { occasion: 'Walima / Nikkah Reception', gender: 'Women' },
    },
  },
  {
    id: 'sage-cotton-casual',
    badgeLabel: 'Smart Casual',
    title: 'Muted Sage Cotton Kurta & Loafers',
    pricePkr: 'Rs. 7,500 – 12,000',
    imageSrc: '/assets/men_casual.jpg',
    gender: 'men',
    meta: [
      { icon: 'shirt', label: 'Kurta' },
      { icon: 'fabric', label: 'Breathable Cotton' },
      { icon: 'season', label: 'Summer Look' },
    ],
    advice: {
      intro: 'Breathable muted sage-green Egyptian cotton kurta tailored for university, Jummah, and smart casual dinners in warm weather.',
      specificTopic: 'Muted Sage Cotton Kurta & Loafers',
      top: 'Breathable sage-green kurta with crisp rolled cuffs & clean mandarin collar',
      bottom: 'Sand-beige or crisp white straight-leg cotton chinos',
      footwear: 'Tan suede loafers or clean brown Peshawari chappals',
      accessories: 'Matte steel everyday watch, tortoiseshell sunglasses & fresh citrus-vetiver scent',
      color: 'Sage Olive & Sand Cream — cool understated palette ideal for humid Pakistani afternoons',
      colorHexes: ['#2F4538', '#E6DEC8', '#8B5E34'],
      fabricRecommendation: '100% Combed Summer Cotton',
      darziTip: 'Relaxed breathable chest ease (+2 in), crisp 2-button placket, neat straight hem',
      estimatedBudgetPkr: 'PKR 7,500 – 12,000',
      category: 'casual',
      detectedContext: { occasion: 'University / Jummah / Casual', gender: 'Men' },
    },
  },
  {
    id: 'pastel-lawn-three-piece',
    badgeLabel: 'Everyday Chic',
    title: 'Soft Sage Swiss Lawn 3-Piece Suit',
    pricePkr: 'Rs. 6,800 – 11,500',
    imageSrc: '/assets/women_casual.jpg',
    gender: 'women',
    meta: [
      { icon: 'sparkles', label: '3-Piece Suit' },
      { icon: 'fabric', label: 'Swiss Lawn' },
      { icon: 'season', label: 'Summer Look' },
    ],
    advice: {
      intro: 'Effortless summer-ready sage-mint embroidered lawn shirt paired with wide-leg ivory culottes and airy chiffon dupatta.',
      specificTopic: 'Soft Sage Swiss Lawn 3-Piece Suit',
      top: 'Medium-length straight sage lawn kurta with minimal ivory threadwork on neckline',
      bottom: 'Crisp ivory cotton-cambric wide-leg culotte trousers',
      footwear: 'Minimal tan leather flat mules or neutral kolhapuri sandals',
      accessories: 'Delicate pearl studs, structured ivory tote & light white-floral mist',
      color: 'Cool Mint Sage & Ivory — stays fresh and soothing through sunny Pakistani summers',
      colorHexes: ['#8FA395', '#FAF6F0', '#C9A55A'],
      fabricRecommendation: 'Fine Breathable Swiss Lawn & Chiffon',
      darziTip: 'Clean boat-neck with small keyhole, lace-trimmed hem border, ankle-skimming wide trouser',
      estimatedBudgetPkr: 'PKR 6,800 – 11,500',
      category: 'casual',
      detectedContext: { occasion: 'Office / University / Brunch', gender: 'Women' },
    },
  },
];

export default function App() {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem('persona_theme') || localStorage.getItem('personagroom_theme');
      if (saved === 'light' || saved === 'dark') {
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
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('persona_sidebar_collapsed') !== 'false';
    } catch {
      return true;
    }
  });
  const toggleSidebarCollapsed = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('persona_sidebar_collapsed', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };
  const [gender, setGender] = useState<Gender>(null);
  const [manualGender, setManualGender] = useState<Gender>(null);
  const [inferredGender, setInferredGender] = useState<'Men' | 'Women' | null>(null);
  const inferredGenderRef = useRef<'Men' | 'Women' | null>(null);
  const pendingGenderPromptRef = useRef<string | null>(null);
  const pendingEventPromptRef = useRef<string | null>(null);
  const sessionIntakeRef = useRef<{
    gender?: 'men' | 'women' | null;
    budget?: string | null;
    style?: string | null;
    ageGroup?: string | null;
    skinOrHairType?: string | null;
    askedOutfit?: boolean;
    askedGrooming?: boolean;
  }>({});
  const pendingSmartIntakeRef = useRef<{
    msgKey: string;
    originalPrompt: string;
    domain: 'outfit' | 'grooming';
  } | null>(null);
  const [smartIntakeByMsgId, setSmartIntakeByMsgId] = useState<
    Record<
      string,
      {
        domain: 'outfit' | 'grooming';
        originalPrompt: string;
        groups: Array<{
          key: 'gender' | 'budget' | 'style' | 'ageGroup' | 'skinOrHairType';
          label: string;
          options: string[];
        }>;
        completed?: boolean;
      }
    >
  >({});
  const [smartIntakeSelections, setSmartIntakeSelections] = useState<Record<string, Record<string, string>>>({});
  useEffect(() => {
    inferredGenderRef.current = inferredGender;
  }, [inferredGender]);
  const [ageGroup, setAgeGroup] = useState<AgeGroup>(null);
  const [exactAgeLabel, setExactAgeLabel] = useState<string | null>(null);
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
  const [userRequestedShopsByMsgId, setUserRequestedShopsByMsgId] = useState<Record<string, boolean>>({});
  const [feedbackExpandedByMsgId, setFeedbackExpandedByMsgId] = useState<Record<string, boolean>>({});
  const [feedbackNoteByMsgId, setFeedbackNoteByMsgId] = useState<Record<string, string>>({});
  const [expandedCardDetailsByKey, setExpandedCardDetailsByKey] = useState<Record<string, boolean>>({});
  const [inlineCompareTabByMsgId, setInlineCompareTabByMsgId] = useState<Record<string, 'before' | 'after'>>({});
  const [inlineEditDraftByMsgId, setInlineEditDraftByMsgId] = useState<Record<string, string>>({});
  const [inputPrompt, setInputPrompt] = useState<string>('');
  const [attachedImages, setAttachedImages] = useState<UploadedImageAttachment[]>([]);
  const [originalPhotoDataUrl, setOriginalPhotoDataUrl] = useState<string | null>(null);
  const [photoMemory, setPhotoMemory] = useState<{
    photoType?: string;
    gender?: string;
    ageGroup?: string;
    faceShape?: string;
    hairStyle?: string;
    beardStyle?: string;
    skinTone?: string;
    currentOutfit?: string;
    currentColors?: string[];
    productName?: string;
    estimatedGender?: string;
    estimatedAge?: string;
  } | null>(null);
  const photoMemoryRef = useRef<typeof photoMemory>(null);
  useEffect(() => {
    photoMemoryRef.current = photoMemory;
  }, [photoMemory]);
  const [replacingImageIdx, setReplacingImageIdx] = useState<number | null>(null);
  const [isConsulting, setIsConsulting] = useState<boolean>(false);
  const [isStreamingResponseActive, setIsStreamingResponseActive] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [activeSpeechIndex, setActiveSpeechIndex] = useState<number | null>(null);
  const [detectedArea, setDetectedArea] = useState<string | null>(null);
  const [currentLiveWeather, setCurrentLiveWeather] = useState<LiveAreaWeatherInfo | null>(null);
  const [colorNamesByHex, setColorNamesByHex] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    detectPakistaniCitySilently()
      .then((loc) => {
        const targetCity = loc?.city || 'Lahore';
        const coords =
          typeof loc?.lat === 'number' && typeof loc?.lon === 'number'
            ? { lat: loc.lat, lon: loc.lon }
            : targetCity.toLowerCase() === 'lahore'
            ? { lat: 31.5204, lon: 74.3587 }
            : undefined;
        if (!cancelled) {
          setDetectedArea((prev) => prev || targetCity);
        }
        return fetchAreaWeather(targetCity, coords);
      })
      .then((live) => {
        if (cancelled || !live || live.source === 'climate_fallback' || live.tempC === null) return;
        setCurrentLiveWeather(live);
        setDetectedArea(live.area);
      })
      .catch(() => {
        if (cancelled) return;
        fetchAreaWeather('Lahore', { lat: 31.5204, lon: 74.3587 })
          .then((live) => {
            if (cancelled || !live || live.source === 'climate_fallback' || live.tempC === null) return;
            setCurrentLiveWeather(live);
          })
          .catch(() => {});
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const [messages, setMessages] = useState<ChatMessage[]>([]);

  // Save chat history to localStorage (silently handle QuotaExceededError)
  useEffect(() => {
    try {
      if (messages.length > 0) {
        localStorage.setItem('persona_chat_history', JSON.stringify(messages.slice(-20)));
      }
    } catch {
      try {
        const leanHistory = messages.slice(-10).map((m) => ({
          ...m,
          photoEditComparison: undefined,
          autoEditPayload: undefined,
          image: undefined,
          images: undefined,
        }));
        localStorage.setItem('persona_chat_history', JSON.stringify(leanHistory));
      } catch {
        // Silently ignore QuotaExceededError
      }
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
    setManualGender(null);
    setInferredGender(null);
    inferredGenderRef.current = null;
    pendingGenderPromptRef.current = null;
    pendingEventPromptRef.current = null;
    sessionIntakeRef.current = {};
    pendingSmartIntakeRef.current = null;
    setSmartIntakeByMsgId({});
    setSmartIntakeSelections({});
    setAgeGroup(null);
    setExactAgeLabel(null);
    setSkinTone(null);
    setBudgetTier(null);
    setStyleSelection(null);
    setSeason(null);
    setOpenSidebarSection(null);
    setDarziSlipData(null);
    setDarziAnalyzeError(null);
    setAutoRunwayContext(null);
    setDetectedHeaderGender(null);
    setOriginalPhotoDataUrl(null);
    setPhotoMemory(null);
    photoMemoryRef.current = null;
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

  const compressImageForMemory = (dataUrl: string): Promise<string> =>
    new Promise((resolve) => {
      if (!dataUrl || typeof Image === 'undefined') {
        resolve(dataUrl);
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 1024;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(dataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        } catch {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });

  const mapVisionAgeGroup = (raw?: string): AgeGroup | null => {
    const val = (raw || '').toLowerCase().trim();
    if (!val || val === 'unknown') return null;
    if (val.includes('teen')) return 'teen';
    if (val.includes('18-24') || val.includes('uni')) return 'uni';
    if (val.includes('25-35') || val.includes('pro')) return 'pro';
    if (val.includes('35+') || val.includes('mature') || val.includes('40')) return 'mature';
    return null;
  };

  const mapVisionSkinTone = (raw?: string): SkinToneId | null => {
    const val = (raw || '').toLowerCase().trim();
    if (!val || val === 'unknown') return null;
    if (val.includes('fair') || val.includes('light') || val.includes('cool')) return 'fair_cool';
    if (val.includes('olive')) return 'warm_olive';
    if (val.includes('dusky') || val.includes('deep') || val.includes('dark')) return 'deep_dusky';
    if (val.includes('wheat') || val.includes('medium') || val.includes('tan') || val.includes('warm')) return 'wheatish_medium';
    return null;
  };

  const getLatestActivePhotoForEdit = (): string | null => {
    if (originalPhotoDataUrl) return originalPhotoDataUrl;
    const latestPhotoMsg = [...messages]
      .reverse()
      .find(
        (m) =>
          Boolean(m.photoEditComparison?.beforeUrl) ||
          Boolean(m.autoEditPayload?.personImage) ||
          Boolean(m.image)
      );
    return (
      latestPhotoMsg?.photoEditComparison?.beforeUrl ||
      latestPhotoMsg?.autoEditPayload?.personImage ||
      latestPhotoMsg?.image ||
      null
    );
  };

  const detectStrictGenderFromText = (text: string): 'men' | 'women' | null => {
    const src = String(text || '');
    if (!src.trim()) return null;
    if (
      /\b(female|women|woman|girl|girls|larki|larkiyan|ladki|ladkiyan|lrki|aurat|behen|behan|ladies|khawateen|dulhan|bride|bridal|lehenga|lehnga|sharara|gharara|saree|sari|dupatta|kurti|abaya|hijab)\b|عورت|لڑکی|خواتین|دلہن|بہن/i.test(
        src
      )
    ) {
      return 'women';
    }
    if (
      /\b(male|men|man|boy|boys|larka|larke|ladka|ladke|lrka|mard|mardana|bhai|gents|dulha|groom|daari|darhi|daarhi|beard|mustache|mooch|sherwani|prince\s*coat)\b|مرد|لڑکا|دولہا|بھائی/i.test(
        src
      )
    ) {
      return 'men';
    }
    return null;
  };

  const isDirectPhotoEditPrompt = (text: string): boolean => {
    const lower = (text || '').toLowerCase().trim();
    if (!lower) return false;
    if (
      /\b(edit|enhance|retouch|fix lighting|put me in|photo edit|pic edit|tasveer edit|edit kar|edit karo|edit kr|behtar kar|baal change|daari change|kapre change|kapde change|clean\s*shave|clean\s*skin|dark\s*spots?\s*(remove|hatao|clear))\b/i.test(
        lower
      )
    ) {
      return true;
    }
    const hasEditableTarget =
      /\b(hair|hairstyle|hair\s*style|haircut|baal|fade|low\s*fade|mid\s*fade|high\s*fade|taper|side\s*part|quiff|pompadour|crop|undercut|beard|daari|darhi|daarhi|mustache|mooch|stubble|shave|jacket|coat|shirt|kurta|kameez|shalwar|suit|outfit|kapre|kapray|kapde|dress|collar|color|rang|glasses|specs|ainak|background|photo|pic|tasveer|skin|face|chehra|rangat|dark\s*spots?|spots?|dark\s*circles?|under[\s-]*eye|shadows?|uneven|blemish(?:es)?|pimple|pimples|acne\s*marks?|dull|dullness|glow|fair|fairer|fairness|bright|brighten|lighten|gora|gori)\b/i.test(
        lower
      );
    const hasEditAction =
      /\b(change|edit|update|re-?edit|re-?generate|adjust|modify|trim|fade|part|short|chhoti|chhota|choti|chota|badi|bara|bada|heavy|thick|thicker|lighter|lighten|halka|halki|kam|barhao|neat|clean|clear|bright|brighten|fair|fairer|fairness|glow|gora|gori|shave|set|karo|kardo|kar\s*do|krdo|kr\s*do|rakho|rakhna|banao|bana\s*do|banado|lagao|laga\s*do|hatao|remove|make|turn|wear|try|pehn|pehna|black|white|navy|blue|olive|green|grey|gray|brown|beige|maroon|red)\b/i.test(
        lower
      );
    const isPureAdviceQuestion =
      /\b(kaisa|kaisi|kaise|suggest|recommend|batao|btao|mashwara|price|kitne|rupay|pkr|routine|facewash|cream|serum|skincare|skin\s*care)\b/i.test(
        lower
      ) && !/\b(edit|change|karo|kardo|krdo|rakho|trim|fade|hatao|remove|shave|clear|brighten|lighten)\b/i.test(lower);
    return hasEditableTarget && hasEditAction && !isPureAdviceQuestion;
  };

  const buildStrictIdentityLockPrompt = (editInstruction: string): string => {
    const clean = String(editInstruction || '').replace(/\s+/g, ' ').trim();
    const mentionsHair =
      /\b(hair|hairstyle|hair\s*style|haircut|baal|fade|low\s*fade|mid\s*fade|high\s*fade|skin\s*fade|taper|side\s*part|quiff|pompadour|crop|undercut|mullet|buzz|long\s*hair|lambe\s*baal|short\s*hair)\b/i.test(
        clean
      );
    const mentionsBeard =
      /\b(beard|daari|darhi|daarhi|mustache|mooch|stubble|shave|clean\s*shave|goatee|boxed\s*beard|french\s*beard)\b/i.test(
        clean
      );
    const mentionsOutfit =
      /\b(outfit|shirt|kurta|kameez|jacket|coat|suit|dress|kapre|kapray|kapde|color|rang|cloth|top)\b/i.test(clean);
    const mentionsSkin =
      /\b(fair|fairer|fairness|bright|brighten|lighten|clear|glow|radiant|dark\s*spots?|spots?|dark\s*circles?|under[\s-]*eye|shadows?|uneven|blemish(?:es)?|pimple|pimples|acne\s*marks?|dull|dullness|clean\s*skin|clean\s*face|gora|gori|skin|chehra|rangat)\b/i.test(
        clean
      );
    const isDefaultAutoEdit =
      /\b(hairstyle tailored to|keep hair natural|strict identity-locked|tidy only|natural enhancement|refined lighting)\b/i.test(
        clean
      );
    const mentionsDecentClassicNatural =
      /\b(decent|classic|natural|simple|sober|office\s*look|clean\s*look)\b/i.test(clean);

    const strictRealFacePreservationBlock = `STRICT REAL-FACE PRESERVATION (NO FACE REGENERATION):
- Keep the EXACT SAME person's real face 100% IDENTICAL: same face shape, jawline width, chin, cheeks, nose width/shape, eyes, eyelids, eyebrows, lips, expression, hand/finger, ears, clothing, and background.
- DO NOT change skin tone shades, DO NOT apply beauty/airbrush smoothing, DO NOT slim or reshape the face, and DO NOT redraw facial features.
- For skin: ONLY do very subtle, realistic spot/blemish cleanup and slightly even lighting while keeping 100% original skin texture, pores, and natural tone.`;

    const isFemaleContext =
      photoMemoryRef.current?.gender === 'Women' ||
      photoMemory?.gender === 'Women' ||
      manualGender === 'women' ||
      /\b(women|woman|female|girl|layered framing|layers)\b/i.test(clean);

    // 1. Skin-ONLY edit (never touch hair, beard, face shape, or outfit)
    if (!isDefaultAutoEdit && mentionsSkin && !mentionsHair && !mentionsBeard && !mentionsOutfit) {
      return `STRICT IDENTITY-LOCKED SKIN-ONLY EDIT:
Apply ONLY subtle, realistic spot/blemish cleanup and slightly even lighting as requested: "${clean}".
${strictRealFacePreservationBlock}
EDIT ONLY SUBTLE SPOT/LIGHTING CLEANUP ON SKIN. Keep the EXISTING HAIRSTYLE, EXISTING BEARD, mustache, clothing, and background 100% UNCHANGED pixel-for-pixel. Do NOT shave, trim, or alter the hair or beard. Keep edit strength low-to-moderate.`;
    }

    // 2. Hair-ONLY edit (never touch beard/face/skin/outfit)
    if (!isDefaultAutoEdit && mentionsHair && !mentionsBeard && !mentionsOutfit) {
      const hairTarget = isFemaleContext
        ? mentionsDecentClassicNatural
          ? 'Give a natural, neat, softly layered classic cut suited to the face shape with natural hair density and realistic hairline (NO flat/plastered hair).'
          : `Apply ONLY this requested hairstyle change: "${clean}" with natural hair density and realistic hairline (NOT a buzz-cut or receding hairline unless explicitly requested).`
        : mentionsDecentClassicNatural
        ? 'Give a natural, neat, medium-volume side-part or soft classic cut (NOT a buzz-cut or receding hairline).'
        : `Apply ONLY this requested hairstyle change: "${clean}" with natural hair density, realistic hairline, and soft natural edges (NOT a buzz-cut or receding hairline unless explicitly requested).`;

      return `STRICT IDENTITY LOCK: Keep the EXACT same person from the input image. Do NOT change face shape, jawline, nose, eyes, eyebrows, lips, skin tone, age, expression, glasses frame, clothing, or background.
ONLY change what the user explicitly requested: "${clean}". ${hairTarget}
Do NOT add an unrequested beard or alter existing mustache/facial hair unless the user explicitly asks to change beard/facial hair.
Keep natural hair texture matching the user's real hair color and density. Keep edit strength low-to-moderate.`;
    }

    // 3. Beard-ONLY edit (never touch hair/face/skin/outfit)
    if (!isDefaultAutoEdit && mentionsBeard && !mentionsHair && !mentionsOutfit) {
      return `STRICT IDENTITY-LOCKED BEARD-ONLY EDIT:
Apply ONLY this requested beard change: "${clean}" with natural hair density and clean realistic edges (never painted-on or overly thick unless requested).
EDIT ONLY THE BEARD. Keep the EXISTING HAIRSTYLE and all non-beard pixels 100% UNCHANGED pixel-for-pixel. Do NOT alter the existing hairstyle.
${strictRealFacePreservationBlock}
Keep edit strength low-to-moderate.`;
    }

    // 4. Outfit-ONLY edit (never touch hair/beard/face/skin)
    if (!isDefaultAutoEdit && mentionsOutfit && !mentionsHair && !mentionsBeard) {
      return `STRICT IDENTITY-LOCKED OUTFIT-ONLY EDIT:
Apply ONLY this requested clothing/outfit change: "${clean}".
EDIT ONLY THE REQUESTED CLOTHING. Keep the EXISTING HAIRSTYLE, EXISTING BEARD, and all face/skin pixels 100% UNCHANGED pixel-for-pixel. Do NOT remove or alter the existing hairstyle or beard.
${strictRealFacePreservationBlock}
Keep edit strength low-to-moderate.`;
    }

    // 5. Other custom non-hair/non-beard edit (never alter existing hairstyle or beard unless requested)
    if (!isDefaultAutoEdit && !mentionsHair && !mentionsBeard) {
      return `STRICT IDENTITY-LOCKED CUSTOM EDIT:
Apply ONLY this requested change: "${clean}".
Keep the EXISTING HAIRSTYLE, EXISTING BEARD, mustache, and all unrequested regions 100% UNCHANGED pixel-for-pixel. Do NOT remove or alter the existing hairstyle or beard.
${strictRealFacePreservationBlock}
Keep edit strength low-to-moderate.`;
    }

    // 6. Default grooming OR combined Hair + Beard grooming edit
    const hasSpecificCustomStyle =
      !isDefaultAutoEdit &&
      /\b(medium\s*fade|low\s*fade|high\s*fade|skin\s*fade|taper\s*fade|fade|side\s*part|quiff|pompadour|undercut|crop|mullet|buzz|long\s*hair|lambe\s*baal|short\s*hair|chhoti\s*daari|choti\s*daari|chhoti\s*darhi|clean\s*shave|shave|stubble|boxed\s*beard|goatee|french\s*beard|halki\s*daari|heavy|thick|thicker|trim|decent|classic|black|white|navy|blue|olive|green|grey|gray|brown|beige|maroon|red|jacket|shirt|kurta|suit|glasses|ainak|fair|fairer|fairness|bright|brighten|lighten|clear|glow|radiant|dark\s*spots?|dark\s*circles?|under[\s-]*eye|blemish(?:es)?|pimple|clean\s*skin|gora|gori)\b/i.test(
        clean
      );

    const customLine = hasSpecificCustomStyle
      ? `\n- USER CUSTOM EDIT REQUEST (APPLY ONLY THIS): "${clean}".${
          mentionsDecentClassicNatural
            ? ' For hairstyle, give a natural, neat, medium-volume side-part or soft classic cut (NOT a buzz-cut or receding hairline).'
            : ''
        }${
          !mentionsHair ? ' Keep the EXISTING HAIRSTYLE 100% UNCHANGED.' : ''
        }${
          !mentionsBeard ? ' Keep the EXISTING BEARD 100% UNCHANGED.' : ''
        } Keep edit strength low-to-moderate so the original face structure and unrequested pixels stay 100% locked.`
      : isFemaleContext
      ? `\n- DEFAULT FEMALE HAIR: Keep hair natural, softly layered, and flattering to the face shape with natural hair density and realistic hairline (NO flat/plastered hair, NO altered hairline).`
      : '';

    const hairBeardInstruction =
      !isDefaultAutoEdit && (mentionsHair !== mentionsBeard)
        ? mentionsHair
          ? 'EDIT ONLY THE HAIR: Keep the EXISTING BEARD 100% UNCHANGED — do NOT shave, trim, or remove it.'
          : 'EDIT ONLY THE BEARD: Keep the EXISTING HAIRSTYLE 100% UNCHANGED — do NOT cut or alter it.'
        : 'DEFAULT HAIR & BEARD (when user does not specify): Keep hair natural, textured, and medium-volume with a clean balanced side taper/fade suited to the face shape (NO harsh buzz-cut, NO receding hairline). Do NOT shave off the beard — neatly trim and shape the EXISTING beard and mustache into a clean short boxed beard / sharp natural stubble with tidy cheek lines and a clean neckline.';

    return `STRICT IDENTITY-LOCKED GROOMING EDIT:
You are editing the exact uploaded photo of a real person. ONLY perform natural barber/grooming refinements on the requested item (${
      !isDefaultAutoEdit && mentionsHair && !mentionsBeard
        ? 'HAIR ONLY'
        : !isDefaultAutoEdit && mentionsBeard && !mentionsHair
        ? 'BEARD ONLY'
        : 'HAIR and BEARD'
    }${mentionsOutfit ? ' and requested outfit' : ''}).
- ${hairBeardInstruction}
${strictRealFacePreservationBlock}
- PRESERVATION STRENGTH: Keep edit strength low-to-moderate so the real face, skin tone, pores, and unrequested hair/beard regions stay 100% pixel-locked.${customLine}`;
  };

  const extractAndStripAutoEditJson = (
    rawText: string
  ): { cleanText: string; parsed: { hasPerson: boolean; editInstruction: string } | null } => {
    const source = String(rawText || '');
    let parsed: { hasPerson: boolean; editInstruction: string } | null = null;
    const tagMatch = source.match(/\[\[\s*AUTO_EDIT_JSON\s*:\s*([\s\S]*?)\s*\]\]/i);
    if (tagMatch && tagMatch[1]) {
      try {
        const obj = JSON.parse(tagMatch[1]);
        if (obj && typeof obj === 'object') {
          parsed = {
            hasPerson: Boolean((obj as any).hasPerson),
            editInstruction: String((obj as any).editInstruction || '').trim(),
          };
        }
      } catch {
        parsed = null;
      }
    }
    const cleanText = source
      .replace(/\[\[\s*AUTO_EDIT_JSON\s*:[\s\S]*?\]\]/gi, '')
      .replace(/\[\[\s*AUTO_EDIT_JSON[\s\S]*$/gi, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    return { cleanText, parsed };
  };

  const buildShortGroomingBulletsFromMemory = (
    mem: {
      photoType?: string;
      gender?: string;
      faceShape?: string;
      hairStyle?: string;
      beardStyle?: string;
      skinTone?: string;
      currentOutfit?: string;
    },
    lang: Language
  ): { text: string; editInstruction: string; caption: string } => {
    const isWomen = String(mem.gender || '').toLowerCase() === 'women';
    const hairNote = mem.hairStyle ? mem.hairStyle : isWomen ? 'soft layered framing' : 'neat textured sides';
    const facialNote = isWomen
      ? 'soft natural brow shaping & tidy flyaways'
      : mem.beardStyle && !/clean|none/i.test(mem.beardStyle)
      ? `cleanly trimmed cheek & neck line on ${mem.beardStyle}`
      : 'clean crisp neckline & natural brow tidiness';
    const editInstruction = isWomen
      ? `Flattering, modern soft face-framing layered hairstyle tailored to ${mem.faceShape || 'the user'} face shape (${hairNote}) with natural volume and realistic hairline; keep exact natural skin tone, face shape, clothing, lighting, and background unchanged.`
      : `Natural, flattering modern hairstyle tailored to ${mem.faceShape || 'the user'} face shape (textured medium-volume quiff, modern side-part with clean low/mid taper fade, or soft layered crop — never buzz-cut, shaved head, or receding hairline) and a well-groomed, neatly trimmed short boxed beard / sharp natural stubble with clean cheek lines and tapered jawline blending smoothly with the fade (never overly thick, painted-on, or patchy).`;

    if (lang === 'ur') {
      const line1 = 'آپ کی تصویر کے مطابق ایک سادہ اور قدرتی گرومنگ پلان یہ ہے:';
      const bullets = [
        `• **بال:** ${isWomen ? 'چہرے کے گرد ہلکے سیٹ لیئرز اور صاف فنش رکھیں۔' : `سائیڈز صاف رکھیں اور اوپر ہلکا ٹیکسچر (${hairNote}) دیں۔`}`,
        `• **${isWomen ? 'آئی بروز / گرومنگ' : 'داڑھی / گرومنگ'}:** ${isWomen ? 'قدرتی شیپ کے ساتھ ہلکی نیٹ صفائی رکھیں۔' : 'گال اور گردن کی لائن صاف اور متوازن ٹرم کریں۔'}`,
        '• **جلد / ہائیڈریشن:** ہلکا موئسچرائزر اور قدرتی فریش گلو رکھیں (کوئی بلیچ یا فلٹر نہیں)۔',
        '• **فوری ٹپ:** تصویر میں صاف قدرتی روشنی چہرے کی اصل رنگت کو بہتر دکھاتی ہے۔',
      ];
      return {
        text: `${line1}\n\n${bullets.join('\n')}\n\nکوئی خاص تبدیلی کروانی ہو تو بتائیں؟`,
        editInstruction,
        caption: 'قدرتی گرومنگ پہلے اور بعد کا پری ویو',
      };
    }

    if (lang === 'en') {
      const line1 = 'Here is a simple, natural grooming refresh based on your photo:';
      const bullets = [
        `• **Hairstyle:** ${isWomen ? `Keep soft tidy framing (${hairNote}) to reduce flyaways.` : `Neaten the sides with light natural volume (${hairNote}).`}`,
        `• **${isWomen ? 'Brows & Grooming' : 'Beard & Grooming'}:** ${isWomen ? 'Keep brows softly shaped and naturally tidy.' : 'Clean up the cheek and neck lines for a sharper natural finish.'}`,
        '• **Skin & Hydration:** Aim for fresh, hydrated, even-toned skin with natural texture (no bleaching or smoothing).',
        '• **Quick Tip:** Soft even front lighting brings out natural skin tone best.',
      ];
      return {
        text: `${line1}\n\n${bullets.join('\n')}\n\nWant me to tweak any detail in this look?`,
        editInstruction,
        caption: 'Natural grooming Before & After preview',
      };
    }

    const line1 = 'Aap ki photo ke hisaab se yeh simple aur natural grooming update best rahega:';
    const bullets = [
      `• **Hairstyle:** ${isWomen ? `Face ke gird soft aur neat layers (${hairNote}) set rakhein.` : `Sides neat rakhein aur upar halka natural texture (${hairNote}) dein.`}`,
      `• **${isWomen ? 'Brows / Grooming' : 'Beard / Grooming'}:** ${isWomen ? 'Brows ko natural aur clean shape mein rakhein.' : 'Gaal aur gardan ki line ko saaf aur neat trim karein.'}`,
      '• **Skin / Hydration:** Skin ko fresh, hydrated aur even-toned rakhein — bina kisi bleaching ya plastic filter ke.',
      '• **Quick Tip:** Saamne se soft natural roshni aap ki asli skin tone ko sabse acha dikhati hai.',
    ];
    return {
      text: `${line1}\n\n${bullets.join('\n')}\n\nIs look mein koi chhota change karwana chahein to batayein?`,
      editInstruction,
      caption: 'Natural grooming Before & After preview',
    };
  };

  const runInlineAutoEditOnMessage = async (params: {
    botMsgId: string | number;
    mode: 'edit' | 'tryon';
    personImage: string;
    outfitImage?: string;
    editInstruction: string;
    caption?: string;
    lang: Language;
    updateConfirmIntro?: string;
  }) => {
    const loaderText =
      params.lang === 'ur'
        ? 'پہلے اور بعد کی تصویر تیار ہو رہی ہے...'
        : params.lang === 'en'
        ? 'Generating Before & After...'
        : 'Before & After tayyar ho raha hai...';

    const payloadObj = {
      mode: params.mode,
      personImage: params.personImage,
      outfitImage: params.outfitImage,
      editInstruction: params.editInstruction,
      caption: params.caption,
    };

    setMessages((prev) =>
      prev.map((m) =>
        m.id === params.botMsgId
          ? {
              ...m,
              photoEditError: undefined,
              photoEditComparison: undefined,
              autoEditStatus: 'loading',
              autoEditLoadingText: loaderText,
              autoEditPayload: payloadObj,
            }
          : m
      )
    );

    try {
      const compressedPerson = await compressImageForMemory(params.personImage);
      const compressedOutfit = params.outfitImage
        ? await compressImageForMemory(params.outfitImage)
        : undefined;
      const lockedPrompt = buildStrictIdentityLockPrompt(params.editInstruction);

      const endpoint = params.mode === 'tryon' && compressedOutfit ? '/api/virtual-tryon' : '/api/image-edit';
      const bodyPayload =
        endpoint === '/api/virtual-tryon'
          ? {
              personImage: compressedPerson,
              outfitImage: compressedOutfit,
              outfitDescription: lockedPrompt,
              fit: 'Classic Regular',
              language: params.lang,
              gender: gender && gender !== 'auto' ? gender : 'auto',
              stream: true,
            }
          : {
              image: compressedPerson,
              editInstruction: lockedPrompt,
              rawUserRequest: params.editInstruction,
              editStrength: 'low_moderate',
              language: params.lang,
              stream: true,
            };

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });

      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      let data: any = {};
      let httpStatus = resp.status;

      if (contentType.includes('application/x-ndjson') && resp.body) {
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line) continue;
            try {
              const evt = JSON.parse(line);
              if (evt?.type === 'result') {
                data = evt;
                if (typeof evt.status === 'number') httpStatus = evt.status;
              }
            } catch {}
          }
        }
        if (buffer.trim()) {
          try {
            const evt = JSON.parse(buffer.trim());
            if (evt?.type === 'result') {
              data = evt;
              if (typeof evt.status === 'number') httpStatus = evt.status;
            }
          } catch {}
        }
      } else {
        data = await resp.json().catch(() => ({}));
      }

      const finalAfterUrl = data?.editedImageUrl || data?.imageUrl;
      if (data?.modelUsed) {
        console.log('[AutoGroomEdit] modelUsed:', data.modelUsed);
      }

      if (httpStatus >= 400 || !data?.success || !finalAfterUrl) {
        const errCode = data?.errorCode || `HTTP_${httpStatus}`;
        const errText = String(
          data?.error || (data?.trace ? `EDIT_FAILED — ${data.trace}` : 'EDIT_FAILED — No image model returned an image.')
        );
        const formattedErr = /^EDIT_FAILED\s*[—:-]/i.test(errText) ? errText : `${errCode}: ${errText}`;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === params.botMsgId
              ? {
                  ...m,
                  autoEditStatus: 'error',
                  autoEditLoadingText: undefined,
                  photoEditError: formattedErr,
                  failedEditInstruction: params.editInstruction,
                  autoEditPayload: payloadObj,
                }
              : m
          )
        );
        return;
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === params.botMsgId
            ? {
                ...m,
                autoEditStatus: 'done',
                autoEditLoadingText: undefined,
                photoEditError: undefined,
                failedEditInstruction: undefined,
                advice:
                  params.updateConfirmIntro && m.advice
                    ? { ...m.advice, intro: params.updateConfirmIntro }
                    : m.advice,
                photoEditComparison: {
                  beforeUrl: compressedPerson,
                  afterUrl: finalAfterUrl,
                  editNote: params.caption || params.editInstruction,
                  feedbackBullets: Array.isArray(data?.feedbackBullets)
                    ? data.feedbackBullets
                        .map((b: any) => String(b || '').trim())
                        .filter(Boolean)
                        .slice(0, 3)
                    : undefined,
                  faceAnalysis: data?.faceAnalysis
                    ? {
                        gender: data.faceAnalysis.gender,
                        faceShape: data.faceAnalysis.faceShape,
                        existingFacialHair: data.faceAnalysis.existingFacialHair,
                      }
                    : undefined,
                },
                autoEditPayload: payloadObj,
              }
            : m
        )
      );
    } catch (err: any) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === params.botMsgId
            ? {
                ...m,
                autoEditStatus: 'error',
                autoEditLoadingText: undefined,
                photoEditError: `EDIT_FAILED — ${String(err?.message || 'Network error')}`,
                failedEditInstruction: params.editInstruction,
                autoEditPayload: payloadObj,
              }
            : m
        )
      );
    }
  };

  const getPhotoAckChips = (lang: Language): string[] =>
    lang === 'ur'
      ? ['بال اور داڑھی', 'جلد اور گرومنگ', 'کپڑے اور رنگ', 'تصویر ایڈٹ کریں']
      : lang === 'en'
      ? ['Hair & Beard', 'Skin & Grooming', 'Outfit & Colors', 'Edit / Enhance Photo']
      : ['Baal aur Daari', 'Skin aur Grooming', 'Outfit aur Rang', 'Photo Edit Karein'];

  const analyzeUploadedPhotoSilently = async (
    rawDataUrl: string,
    opts?: { retryBotMsgId?: string | number; skipUserEcho?: boolean; source?: 'upload' | 'camera' }
  ) => {
    const effectiveLang: Language = language || 'roman';
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const compressedUrl = await compressImageForMemory(rawDataUrl);
    setOriginalPhotoDataUrl(compressedUrl);

    const analyzingText =
      effectiveLang === 'ur'
        ? 'تصویر کا تجزیہ ہو رہا ہے...'
        : effectiveLang === 'en'
        ? 'Analyzing photo...'
        : 'Photo analyze ho rahi hai...';

    const botMsgId = opts?.retryBotMsgId ?? Date.now() + 1;

    if (!opts?.skipUserEcho && !opts?.retryBotMsgId) {
      const bubbleText =
        effectiveLang === 'ur'
          ? opts?.source === 'camera'
            ? 'لائیو کیمرہ تصویر'
            : 'اپ لوڈ شدہ تصویر'
          : effectiveLang === 'en'
          ? opts?.source === 'camera'
            ? 'Live camera photo'
            : 'Uploaded photo'
          : opts?.source === 'camera'
          ? 'Live camera photo'
          : 'Uploaded photo';
      const userMsg: ChatMessage = {
        id: Date.now(),
        role: 'user',
        text: bubbleText,
        image: compressedUrl,
        timestamp: timeStr,
      };
      const loadingMsg: ChatMessage = {
        id: botMsgId,
        role: 'bot',
        isStreaming: true,
        advice: {
          responseType: 'chat',
          category: 'casual',
          specificTopic: '__PHOTO_MEMORY_ACK__',
          intro: analyzingText,
        },
        timestamp: timeStr,
      };
      setMessages((prev) => [...prev, userMsg, loadingMsg]);
    } else {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === botMsgId
            ? {
                ...m,
                isError: false,
                error: undefined,
                errorDetail: undefined,
                isStreaming: true,
                advice: {
                  responseType: 'chat',
                  category: 'casual',
                  specificTopic: '__PHOTO_MEMORY_ACK__',
                  intro: analyzingText,
                },
              }
            : m
        )
      );
    }

    try {
      const resp = await fetch('/api/agent/photo-memory-analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: compressedUrl, language: effectiveLang }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.success || !data?.photoMemory) {
        const errMsg = data?.error || (effectiveLang === 'ur' ? 'تصویر کا تجزیہ نہیں ہو سکا۔' : effectiveLang === 'en' ? 'Could not analyze photo.' : 'Photo analyze nahi ho saki.');
        const errCode = data?.errorCode || `HTTP_${resp.status}`;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === botMsgId
              ? {
                  ...m,
                  isStreaming: false,
                  isError: true,
                  failedPrompt: '__PHOTO_MEMORY_ANALYZE__',
                  image: compressedUrl,
                  error: errMsg,
                  errorDetail: errCode,
                }
              : m
          )
        );
        return;
      }

      const mem = data.photoMemory;
      const normalizedMem = {
        ...mem,
        estimatedGender: mem.gender && mem.gender !== 'unknown' ? mem.gender : undefined,
        estimatedAge: mem.ageGroup && mem.ageGroup !== 'unknown' ? mem.ageGroup : undefined,
      };
      setPhotoMemory(normalizedMem);
      photoMemoryRef.current = normalizedMem;

      if (!manualGender) {
        if (mem.gender === 'Men') {
          setGender('men');
          setDetectedHeaderGender('Men');
        } else if (mem.gender === 'Women') {
          setGender('women');
          setDetectedHeaderGender('Women');
        }
      }
      const mappedAge = mapVisionAgeGroup(mem.ageGroup);
      if (mappedAge) setAgeGroup(mappedAge);
      const mappedSkin = mapVisionSkinTone(mem.skinTone);
      if (mappedSkin) setSkinTone(mappedSkin);

      const isProduct = mem.photoType === 'product' && Boolean(mem.productName);
      const isPersonPhoto = mem.photoType === 'person';

      if (isPersonPhoto) {
        const groomBrief = buildShortGroomingBulletsFromMemory(mem, effectiveLang);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === botMsgId
              ? {
                  ...m,
                  isStreaming: false,
                  isError: false,
                  advice: {
                    responseType: 'chat',
                    category: 'casual',
                    specificTopic: '__PHOTO_MEMORY_ACK__',
                    intro: groomBrief.text,
                    followUpSuggestions: getPhotoAckChips(effectiveLang),
                  },
                }
              : m
          )
        );
        void runInlineAutoEditOnMessage({
          botMsgId,
          mode: 'edit',
          personImage: compressedUrl,
          editInstruction: groomBrief.editInstruction,
          caption: groomBrief.caption,
          lang: effectiveLang,
        });
        return;
      }

      const doneText =
        effectiveLang === 'ur'
          ? isProduct
            ? `تجزیہ مکمل! (${mem.productName}) اب بتائیں کیا جاننا ہے؟`
            : 'تجزیہ مکمل! اب بتائیں کیا مشورہ چاہیے یا تصویر ایڈٹ کروانی ہے؟'
          : effectiveLang === 'en'
          ? isProduct
            ? `Analysis done! (${mem.productName}) What would you like to know?`
            : 'Analysis done! What would you like advice on, or how should I edit your photo?'
          : isProduct
          ? `Analysis done! (${mem.productName}) Ab batayein kya poochna hai?`
          : 'Analysis done! Ab batayein kya advice chahiye ya photo edit karwani hai?';

      const chips = isProduct
        ? effectiveLang === 'ur'
          ? ['یہ کیا / کیسا ہے؟', 'استعمال کا طریقہ', 'نقصان / احتیاط', 'متبادل آپشن']
          : effectiveLang === 'en'
          ? ['What is it?', 'How to use', 'Side effects', 'Alternatives']
          : ['Yeh kya hai?', 'Kaise use karein?', 'Side effects?', 'Isi jaisa option']
        : getPhotoAckChips(effectiveLang);

      setMessages((prev) =>
        prev.map((m) =>
          m.id === botMsgId
            ? {
                ...m,
                isStreaming: false,
                isError: false,
                advice: {
                  responseType: 'chat',
                  category: 'casual',
                  specificTopic: '__PHOTO_MEMORY_ACK__',
                  intro: doneText,
                  followUpSuggestions: chips,
                },
              }
            : m
        )
      );
    } catch (err: any) {
      const errMsg =
        effectiveLang === 'ur'
          ? 'تصویر کا تجزیہ ناکام ہو گیا۔ دوبارہ کوشش کریں۔'
          : effectiveLang === 'en'
          ? 'Photo analysis failed. Please tap Retry.'
          : 'Photo analysis fail ho gayi. Dobara try karein.';
      setMessages((prev) =>
        prev.map((m) =>
          m.id === botMsgId
            ? {
                ...m,
                isStreaming: false,
                isError: true,
                failedPrompt: '__PHOTO_MEMORY_ANALYZE__',
                image: compressedUrl,
                error: errMsg,
                errorDetail: String(err?.message || 'NETWORK_ERROR'),
              }
            : m
        )
      );
    }
  };

  const handleEditPhotoRequest = async (
    instruction: string,
    opts?: { retryMsgId?: string | number; hideUserMessage?: boolean }
  ) => {
    const effectiveLang: Language = language || 'roman';
    const basePhoto = getLatestActivePhotoForEdit();
    if (!basePhoto) {
      setToastMessage(
        effectiveLang === 'ur'
          ? 'پہلے اپنی تصویر اپ لوڈ یا کیمرہ سے لیں۔'
          : effectiveLang === 'en'
          ? 'Please upload or capture a photo first.'
          : 'Pehle apni photo upload ya camera se lein.'
      );
      setTimeout(() => setToastMessage(null), 3000);
      return;
    }

    const cleanInstruction =
      (instruction || '').trim() ||
      'Tidy only the requested hair or beard grooming while keeping exact face shape, skin tone, lighting, and background unchanged.';
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const botMsgId = opts?.retryMsgId ?? Date.now() + 1;
    const ackIntro =
      effectiveLang === 'ur'
        ? 'آپ کی ضرورت کے مطابق **Before & After** لُک تیار ہو رہا ہے...'
        : effectiveLang === 'en'
        ? 'Updating your **Before & After** preview as requested...'
        : 'Aap ki requirement ke mutabiq **Before & After** update ho raha hai...';
    const doneConfirmIntro =
      effectiveLang === 'ur'
        ? 'آپ کی ضرورت کے مطابق لُک اپڈیٹ کر دیا گیا ہے!'
        : effectiveLang === 'en'
        ? 'Updated your look as requested!'
        : 'Aap ki requirement ke mutabiq look update kar diya hai!';

    if (!opts?.retryMsgId) {
      const msgsToAdd: ChatMessage[] = [];
      if (!opts?.hideUserMessage) {
        msgsToAdd.push({
          id: Date.now(),
          role: 'user',
          text: cleanInstruction,
          timestamp: timeStr,
        });
      }
      msgsToAdd.push({
        id: botMsgId,
        role: 'bot',
        isStreaming: false,
        advice: {
          responseType: 'chat',
          category: 'casual',
          specificTopic: '__PHOTO_MEMORY_ACK__',
          intro: ackIntro,
        },
        timestamp: timeStr,
      });
      setMessages((prev) => [...prev, ...msgsToAdd]);
    } else {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === botMsgId
            ? {
                ...m,
                isStreaming: false,
                photoEditError: undefined,
                photoEditComparison: undefined,
                advice: {
                  responseType: 'chat',
                  category: 'casual',
                  specificTopic: '__PHOTO_MEMORY_ACK__',
                  intro: ackIntro,
                },
              }
            : m
        )
      );
    }

    setInputPrompt('');
    await runInlineAutoEditOnMessage({
      botMsgId,
      mode: 'edit',
      personImage: basePhoto,
      editInstruction: cleanInstruction,
      caption: cleanInstruction,
      lang: effectiveLang,
      updateConfirmIntro: doneConfirmIntro,
    });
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
  const [pendingStudioActions, setPendingStudioActions] = useState<Studio3DAction[]>([]);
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
          const safeTheme: Theme = prof.theme === 'dark' ? 'dark' : 'light';
          if (prof.theme && safeTheme !== theme) setTheme(safeTheme);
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

  const [featuredShowcaseOffset, setFeaturedShowcaseOffset] = useState<number>(0);
  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null);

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

  // Scroll to bottom cleanly on new messages without fighting initial empty state
  useEffect(() => {
    if (messages.length === 0 && !isConsulting) return;
    chatEndRef.current?.scrollIntoView({
      behavior: isStreamingResponseActive ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [messages, isConsulting, isStreamingResponseActive]);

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

  const handleStyleFromWardrobe = async () => {
    let activeCloset: WardrobeItem[] = wardrobeItems;
    if (activeCloset.length === 0) {
      try {
        const raw = localStorage.getItem('personagroom_digital_wardrobe');
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) activeCloset = parsed;
      } catch {
        // ignore storage errors
      }
    }

    if (activeCloset.length === 0) {
      setToastMessage('Pehle Wardrobe mein kam az kam 1 kapra add karein.');
      setTimeout(() => setToastMessage(null), 3000);
      return;
    }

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

    const closetPhotoSources = activeCloset
      .map((w) => w.imageDataUrl)
      .filter((u): u is string => typeof u === 'string' && u.startsWith('data:image/'))
      .slice(0, MAX_CHAT_IMAGES);
    const compressedClosetImages = await Promise.all(
      closetPhotoSources.map((u) => compressImageForMemory(u))
    );

    handleSend(promptText, undefined, {
      inlineImages: compressedClosetImages.length > 0 ? compressedClosetImages : undefined,
      hideBubbleImages: true,
      forceWardrobePriority: true,
      skipClarification: true,
      displayBubbleText: promptText,
    });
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

    const previewDataUrl = '';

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

    if (!opts?.overrideGender && !manualGender && agentState?.gender) {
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
        if (agentState.gender === 'men') setInferredGender('Men');
        else if (agentState.gender === 'women') setInferredGender('Women');
      }
    } else if (!manualGender && agentState?.genderLabel) {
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

    // Real-time 3D Digital Twin actions from Live Voice / AI Stylist
    if (agentState?.studio_actions && agentState.studio_actions.length > 0) {
      setPendingStudioActions((prev) => [...prev, ...agentState.studio_actions!]);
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
      hideBubbleImages?: boolean;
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
    if (imageUrls.length > 0) {
      setOriginalPhotoDataUrl(imageUrls[0]);
    }
    const activePhotoForEdit = getLatestActivePhotoForEdit();

    // Auto-detect user message language or use active studio language (defaulting to Roman Urdu if none)
    const langCheck = rawPrompt ? detectPromptLanguage(rawPrompt, language) : null;
    const effectiveLanguage: Language =
      extraOptions?.overrideProfile?.language ||
      (langCheck?.confident ? langCheck.language : language || 'roman');
    if (effectiveLanguage !== language && !extraOptions?.overrideProfile?.language) {
      setLanguage(effectiveLanguage);
    }

    // Intercept custom Before & After photo-edit requests BEFORE any gender check
    if (
      activePhotoForEdit &&
      attachedImages.length === 0 &&
      extraImages.length === 0 &&
      isDirectPhotoEditPrompt(rawPrompt)
    ) {
      await handleEditPhotoRequest(rawPrompt);
      return;
    }

    // Resolve gender in strict order: (a) current msg -> (b) earlier user msgs -> (c) active photo context -> (d) explicit sidebar Gender
    const orderedGenderFromCurrentMsg = detectStrictGenderFromText(rawPrompt);
    const orderedGenderFromUserHistory: 'men' | 'women' | null =
      [...messages]
        .reverse()
        .filter((m) => m.role === 'user')
        .map((m) => detectStrictGenderFromText(m.text || ''))
        .find((g): g is 'men' | 'women' => Boolean(g)) || null;
    const orderedGenderFromPhotoContext: 'men' | 'women' | null =
      photoMemoryRef.current?.gender === 'Women' || photoMemory?.gender === 'Women'
        ? 'women'
        : photoMemoryRef.current?.gender === 'Men' || photoMemory?.gender === 'Men'
        ? 'men'
        : null;
    const orderedGenderFromSidebar: 'men' | 'women' | null =
      manualGender === 'women' ? 'women' : manualGender === 'men' ? 'men' : null;
    const orderedPreResolvedGender: 'men' | 'women' | null =
      (extraOptions?.overrideProfile?.gender === 'women' || extraOptions?.overrideProfile?.gender === 'men'
        ? extraOptions.overrideProfile.gender
        : null) ||
      orderedGenderFromCurrentMsg ||
      orderedGenderFromUserHistory ||
      orderedGenderFromPhotoContext ||
      orderedGenderFromSidebar;
    const isPhotoContextFollowUp =
      Boolean(activePhotoForEdit) &&
      /\b(photo|pic|tasveer|image|baal|hair|daari|darhi|beard|face|chehra|mutabiq|is mein)\b/i.test(rawPrompt);

    // Top-of-handleSend gender check (ONLY when none of a/b/c/d or active photo follow-up resolves gender)
    if (imageUrls.length === 0 && !isVoiceTurn && !extraOptions?.skipClarification && rawPrompt) {
      const normalizedChipReply = rawPrompt.toLowerCase().trim();
      const isDirectFemaleChip = /^(?:for\s+)?(female|woman|women|girl|larki|ladki|lrki|aurat|خاتون|عورت|لڑکی)$/.test(
        normalizedChipReply
      );
      const isDirectMaleChip = /^(?:for\s+)?(male|man|men|boy|larka|ladka|lrka|mard|مرد|لڑکا)$/.test(
        normalizedChipReply
      );
      if (pendingGenderPromptRef.current && (isDirectFemaleChip || isDirectMaleChip)) {
        const chosenGender: Gender = isDirectFemaleChip ? 'women' : 'men';
        const chosenLabel = isDirectFemaleChip ? 'Women' : 'Men';
        const savedPrompt = pendingGenderPromptRef.current;
        pendingGenderPromptRef.current = null;
        setInferredGender(chosenLabel);
        inferredGenderRef.current = chosenLabel;
        setDetectedHeaderGender(chosenLabel);
        await handleSend(`${savedPrompt} ${isDirectFemaleChip ? 'for Female' : 'for Male'}`, forcedCategory, {
          ...extraOptions,
          skipClarification: true,
          displayBubbleText: isDirectFemaleChip ? 'Female' : 'Male',
          overrideProfile: {
            ...(extraOptions?.overrideProfile || {}),
            gender: chosenGender,
          },
        });
        return;
      }

      // Capture any personalization details the user naturally mentions so we NEVER re-ask them
      const extractSessionDetailsFromText = (txt: string) => {
        const lowerTxt = txt.toLowerCase();
        const detG = detectStrictGenderFromText(txt);
        if (detG) sessionIntakeRef.current.gender = detG;
        if (/\b(?:under\s*\d+k?|rs\.?\s*\d+|pkr\s*\d+|\d{1,2}\s*k\b|\d{3,6}\s*(?:tak|budget|range|pkr|rs)|low\s*budget|high\s*budget|\d+k\s*[-–]\s*\d+k)\b/i.test(txt)) {
          sessionIntakeRef.current.budget = txt.match(/(?:under\s*[\d,.]+\s*k?|[\d,.]+\s*k\s*[-–]\s*[\d,.]+\s*k|[\d,.]+\s*k\+|(?:pkr|rs\.?)\s*[\d,.]+(?:\s*[-–]\s*[\d,.]+)?|\d{3,6}\s*(?:tak|pkr|rs))/i)?.[0] || 'provided';
        }
        if (/\b(traditional|desi|eastern|shalwar|kurta|sherwani|lehenga|gharara|sharara|western|pant[\s-]*shirt|shirt[\s-]*pant|blazer|suit|smart\s*casual|minimalist|modern|fusion)\b/i.test(lowerTxt)) {
          sessionIntakeRef.current.style = txt.match(/\b(traditional|desi|eastern|western|smart\s*casual|minimalist|modern|fusion|pant[\s-]*shirt|blazer|suit)\b/i)?.[0] || 'provided';
        }
        if (/\b(teen|teenager|kids?|bacha|1[3-9]|2\d|3\d|4\d|5\d|6\d)\s*(?:s|yrs?|years?|saal)?\b/i.test(lowerTxt) && /\b(age|saal|years?|yrs?|teen|20s|30s|40\+|30\+)\b/i.test(lowerTxt)) {
          sessionIntakeRef.current.ageGroup = txt.match(/\b(teen|20s|30s|40\+|30\+|\d{2}\s*(?:saal|years?|yrs?))\b/i)?.[0] || 'provided';
        }
        if (/\b(oily|dry|combination|combo|sensitive|normal|acne[\s-]*prone|dandruff[\s-]*prone|frizzy)\b/i.test(lowerTxt)) {
          sessionIntakeRef.current.skinOrHairType = txt.match(/\b(oily|dry|combination|combo|sensitive|normal)\b/i)?.[0] || 'provided';
        }
      };
      extractSessionDetailsFromText(rawPrompt);

      // If user simply types a reply while a Smart Intake card is open, combine and answer immediately
      if (pendingSmartIntakeRef.current && !isDirectFemaleChip && !isDirectMaleChip) {
        const pending = pendingSmartIntakeRef.current;
        pendingSmartIntakeRef.current = null;
        if (pending.domain === 'outfit') sessionIntakeRef.current.askedOutfit = true;
        else sessionIntakeRef.current.askedGrooming = true;
        setSmartIntakeByMsgId((prev) =>
          prev[pending.msgKey]
            ? { ...prev, [pending.msgKey]: { ...prev[pending.msgKey], completed: true } }
            : prev
        );
        const isSkipText = /^(skip|skip\s*&?\s*show|show\s*suggestions?|direct\s*batao|aise\s*hi\s*batao)$/i.test(
          normalizedChipReply
        );
        const combinedPrompt = isSkipText ? pending.originalPrompt : `${pending.originalPrompt}. Details: ${rawPrompt}`;
        await handleSend(combinedPrompt, forcedCategory, {
          ...extraOptions,
          skipClarification: true,
          displayBubbleText: extraOptions?.displayBubbleText || rawPrompt,
        });
        return;
      }

      const buildMissingSmartIntake = (promptText: string) => {
        const isGroomingReq = isNonOutfitProductQuery(promptText) && !CLIENT_EXPLICIT_OUTFIT_REGEX.test(promptText);
        const isOutfitReq =
          !isGroomingReq &&
          /\b(outfit|outfits|dress|dresses|kapray|kapde|suit|suits|kurta|shalwar|kameez|shaadi|shadi|wedding|barat|baraat|walima|mehndi|eid|party|casual|formal|office|uni|university|look|looks|style|styling|pant|pants|shirt|trouser|blazer|lehenga|gharara|sharara|pehn|pehna|pehan|pehnu|banao|suggest|recommend)\b/i.test(
            promptText
          );
        if (!isGroomingReq && !isOutfitReq) return null;

        const domain: 'outfit' | 'grooming' = isGroomingReq ? 'grooming' : 'outfit';
        if (domain === 'outfit' && sessionIntakeRef.current.askedOutfit) return null;
        if (domain === 'grooming' && sessionIntakeRef.current.askedGrooming) return null;

        // Avoid interrupting short greetings, follow-up image requests, or rich already-specified prompts
        const isImageAsk = /\b(pic|pics|photo|photos|tasveer|image|dikhao|show\s*pic)\b/i.test(promptText);
        if (isImageAsk && messages.length > 0) return null;

        const histUserText = messages
          .filter((m) => m.role === 'user' && m.text)
          .map((m) => m.text)
          .join(' ');
        const combinedKnownText = `${histUserText} ${promptText}`;
        const lowerAll = combinedKnownText.toLowerCase();

        const hasGender =
          Boolean(orderedPreResolvedGender) ||
          Boolean(sessionIntakeRef.current.gender) ||
          manualGender === 'men' ||
          manualGender === 'women' ||
          inferredGenderRef.current === 'Men' ||
          inferredGenderRef.current === 'Women';
        const hasBudget =
          Boolean(sessionIntakeRef.current.budget) ||
          Boolean(budgetTier && budgetTier !== 'auto') ||
          /\b(?:under\s*\d+k?|rs\.?\s*\d+|pkr\s*\d+|\d{1,2}\s*k\b|\d{3,6}\s*(?:tak|budget|range|pkr|rs)|low\s*budget|high\s*budget|\d+k\s*[-–]\s*\d+k|budget\s+\d+)\b/i.test(
            lowerAll
          );
        const hasStyle =
          Boolean(sessionIntakeRef.current.style) ||
          Boolean(styleSelection) ||
          /\b(traditional|desi|eastern|shalwar|kurta|sherwani|lehenga|gharara|sharara|western|pant[\s-]*shirt|shirt[\s-]*pant|pant|trouser|blazer|suit|smart\s*casual|minimalist|modern|fusion)\b/i.test(
            lowerAll
          );
        const hasAge =
          Boolean(sessionIntakeRef.current.ageGroup) ||
          Boolean(ageGroup && ageGroup !== 'auto') ||
          Boolean(exactAgeLabel) ||
          /\b(?:teen|teenager|20s|30s|40\+|30\+|\b(?:1[3-9]|2\d|3\d|4\d|5\d|6\d)\s*(?:saal|years?|yrs?|age)\b|age\s*(?:is|:)?\s*\d{2})\b/i.test(
            lowerAll
          );
        const hasSkinHair =
          Boolean(sessionIntakeRef.current.skinOrHairType) ||
          /\b(oily|dry|combination|combo|sensitive|normal|acne[\s-]*prone|dandruff[\s-]*prone|dry\s*scalp|oily\s*scalp)\b/i.test(
            lowerAll
          );

        const groups: Array<{
          key: 'gender' | 'budget' | 'style' | 'ageGroup' | 'skinOrHairType';
          label: string;
          options: string[];
        }> = [];

        if (domain === 'outfit') {
          if (!hasGender) {
            groups.push({ key: 'gender', label: effectiveLanguage === 'ur' ? 'جنس (Gender)' : 'Gender', options: ['Male', 'Female'] });
          }
          if (!hasBudget) {
            groups.push({
              key: 'budget',
              label: effectiveLanguage === 'ur' ? 'بجٹ (PKR)' : 'Budget (PKR)',
              options: ['Under 5k', '5k–15k', '15k–30k', '30k+'],
            });
          }
          if (!hasStyle) {
            groups.push({
              key: 'style',
              label: effectiveLanguage === 'ur' ? 'اسٹائل' : 'Style Preference',
              options: ['Traditional / Desi', 'Western (Pant-Shirt/Suit)', 'Smart Casual', 'Minimalist'],
            });
          }
          if (!hasAge && groups.length < 3) {
            groups.push({
              key: 'ageGroup',
              label: effectiveLanguage === 'ur' ? 'عمر (Age)' : 'Age Group',
              options: ['Teen / 20s', '30s', '40+'],
            });
          }
        } else {
          if (!hasSkinHair) {
            groups.push({
              key: 'skinOrHairType',
              label: effectiveLanguage === 'ur' ? 'اسکن / ہیئر ٹائپ' : 'Skin / Hair Type',
              options: ['Oily', 'Dry', 'Combination', 'Sensitive', 'Normal'],
            });
          }
          if (!hasBudget) {
            groups.push({
              key: 'budget',
              label: effectiveLanguage === 'ur' ? 'بجٹ (PKR)' : 'Budget (PKR)',
              options: ['Under 1k', '1k–3k', '3k+'],
            });
          }
          if (!hasAge && groups.length < 3) {
            groups.push({
              key: 'ageGroup',
              label: effectiveLanguage === 'ur' ? 'عمر (Age)' : 'Age Group',
              options: ['Teen', '20s', '30+'],
            });
          }
        }

        const trimmedGroups = groups.slice(0, 3);
        if (trimmedGroups.length === 0) return null;
        return { domain, groups: trimmedGroups };
      };

      // Vague event/outfit queries are now sent directly to the live AI API (Gemini / OpenRouter)
      // with full conversation history + sidebar profile state for true conversational discovery.
    }

    // Intercept chat-controlled UI theme commands (Black / White) BEFORE calling outfit generator
    const requestedTheme = imageUrls.length === 0 ? detectChatThemeCommand(rawPrompt) : null;
    if (requestedTheme) {
      setTheme(requestedTheme);
      triggerHaptic('light');
      const now = Date.now();
      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const themeNames: Record<Theme, { en: string; roman: string; ur: string }> = {
        dark: { en: 'Black', roman: 'Black', ur: 'بلیک (Black)' },
        light: { en: 'White', roman: 'White', ur: 'وائٹ (White)' },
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

    // 1. Greeting/Thanks + Context-Aware Gender & Event Check (IGNORE sidebar Gender dropdown)
    if (imageUrls.length === 0 && !isVoiceTurn && rawPrompt) {
      const cleanedGreetingInput = rawPrompt.toLowerCase().replace(/[!.,?،؟\s]+/g, ' ').trim();
      const greetingWordCount = cleanedGreetingInput ? cleanedGreetingInput.split(' ').length : 0;
      const isPureThanks =
        greetingWordCount > 0 &&
        greetingWordCount <= 4 &&
        /^(?:thanks(?:\s+(?:a\s+lot|you|so\s+much))?|thank\s+you(?:\s+so\s+much)?|thx|ty|shukriya|bohat\s+shukriya|jazakallah(?:\s+khair)?|شکریہ|جزاک\s*اللہ)$/i.test(
          cleanedGreetingInput
        );
      const isPureGreeting =
        greetingWordCount > 0 &&
        greetingWordCount <= 4 &&
        /^(?:hi+|hlo+|helo+|hello+|hey+|hy+|salam|slam|asalam|assalam(?:\s+o\s+alaikum|\s+alaikum)?|aoa|a\.o\.a|good\s+(?:morning|afternoon|evening)|سلام|السلام\s*علیکم)$/i.test(
          cleanedGreetingInput
        );

      if (isPureThanks || isPureGreeting) {
        const now = Date.now();
        const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const replyLang: 'ur' | 'en' | 'roman' = /[\u0600-\u06FF]/.test(rawPrompt)
          ? 'ur'
          : effectiveLanguage === 'ur'
          ? 'ur'
          : effectiveLanguage === 'en'
          ? 'en'
          : 'roman';

        const greetingReply = isPureThanks
          ? replyLang === 'ur'
            ? 'شکریہ! اگر کسی اور لباس، رنگ یا گرومنگ ٹپس میں مدد چاہیے ہو تو ضرور بتائیں۔'
            : replyLang === 'en'
            ? "You're welcome! Let me know anytime if you need help with an outfit, color match, or grooming tips."
            : 'Shukriya! Agar kisi aur outfit, color ya grooming tips mein madad chahiye ho toh zaroor batayein.'
          : replyLang === 'ur'
          ? 'السلام علیکم! میں PersonaGroom AI ہوں — آپ کی اسٹائلنگ گائیڈ۔\nبتائیے آج کس تقریب کے لیے لباس یا مشورہ چاہیے؟'
          : replyLang === 'en'
          ? "Hello! I'm PersonaGroom AI, your styling and grooming guide.\nTell me what occasion or outfit idea you're looking for today!"
          : 'Salam! Main PersonaGroom AI hoon — aap ki styling aur grooming guide.\nBatayein aaj kis event ke liye outfit ya tips chahiye?';

        const greetingAdvice: StylingAdvice = {
          responseType: 'chat',
          category: 'casual',
          specificTopic: '',
          intro: greetingReply,
          top: '',
          bottom: '',
          footwear: '',
          accessories: '',
          color: '',
          colorHexes: [],
          styleTips: [],
          followUpQuestion: '',
          followUpSuggestions: [],
          detectedIntent: 'casual_greeting',
          uiState: {
            detectedGender: null,
            detectedOccasion: null,
            detectedLanguage: replyLang,
            topicType: 'clarification',
            defaultSelectedOptionIndex: 0,
          },
        };

        setMessages((prev) => [
          ...prev,
          { id: now, role: 'user', text: extraOptions?.displayBubbleText || rawPrompt, timestamp: timeStr },
          { id: now + 1, role: 'bot', advice: greetingAdvice, timestamp: timeStr },
        ]);
        lastChatSendAtRef.current = now;
        setInputPrompt('');
        return;
      }
    }

    if (imageUrls.length === 0 && !isVoiceTurn && !extraOptions?.skipClarification && rawPrompt) {
      const normalizedGenderReply = rawPrompt.toLowerCase().trim();
      const isDirectFemaleReply = /^(?:for\s+)?(female|woman|women|girl|larki|ladki|lrki|aurat|خاتون|عورت|لڑکی)$/.test(
        normalizedGenderReply
      );
      const isDirectMaleReply = /^(?:for\s+)?(male|man|men|boy|larka|ladka|lrka|mard|مرد|لڑکا)$/.test(
        normalizedGenderReply
      );

      if (pendingGenderPromptRef.current && (isDirectFemaleReply || isDirectMaleReply)) {
        const chosenGender: Gender = isDirectFemaleReply ? 'women' : 'men';
        const chosenLabel = isDirectFemaleReply ? 'Women' : 'Men';
        const savedPrompt = pendingGenderPromptRef.current;
        pendingGenderPromptRef.current = null;
        setInferredGender(chosenLabel);
        inferredGenderRef.current = chosenLabel;
        setDetectedHeaderGender(chosenLabel);
        const appendedPrompt = `${savedPrompt} ${isDirectFemaleReply ? 'for Female' : 'for Male'}`;
        const savedHasEvent =
          /\b(mehndi|mayun|dholki|barat|baraat|walima|valima|nikkah|nikah|shaadi|shadi|wedding|eid|party|dinner|dawat|casual|daily|everyday|formal|office|work|uni|university|college|interview|travel|festive|summer|winter)\b/i.test(
            savedPrompt
          ) ||
          messages.slice(-8).some((m) =>
            /\b(mehndi|mayun|dholki|barat|baraat|walima|valima|nikkah|nikah|shaadi|shadi|wedding|eid|party|dinner|dawat|casual|daily|everyday|formal|office|work|uni|university|college|interview|travel|festive)\b/i.test(
              m.text || m.advice?.detectedContext?.occasion || ''
            )
          );
        const savedIsOutfitOnly =
          /\b(outfit|outfits|dress|dresses|kapray|kapde|suit|suits|kurta|shalwar|kameez|look|looks|style|styling|pehn|pehna|pehan|pehnu)\b/i.test(
            savedPrompt
          ) &&
          !/\b(skincare|skin\s*care|facewash|face\s*wash|cleanser|moisturizer|sunscreen|serum|acne|pimple)\b/i.test(
            savedPrompt
          );
        await handleSend(appendedPrompt, forcedCategory, {
          ...extraOptions,
          skipClarification: !(savedIsOutfitOnly && !savedHasEvent),
          displayBubbleText: isDirectFemaleReply ? 'Female' : 'Male',
          overrideProfile: {
            ...(extraOptions?.overrideProfile || {}),
            gender: chosenGender,
          },
        });
        return;
      }

      const isDirectEventReply =
        /^(?:for\s+)?(casual|daily|university|uni|college|shadi|shaadi|wedding|barat|baraat|walima|mehndi|office|formal|eid|party)$/i.test(
          normalizedGenderReply
        );
      if (pendingEventPromptRef.current && isDirectEventReply) {
        const savedPrompt = pendingEventPromptRef.current;
        pendingEventPromptRef.current = null;
        const chosenEvent = rawPrompt.trim();
        await handleSend(`${savedPrompt} for ${chosenEvent}`, forcedCategory, {
          ...extraOptions,
          skipClarification: true,
          displayBubbleText: chosenEvent,
          overrideProfile: extraOptions?.overrideProfile,
        });
        return;
      }

      const convInference = inferGenderFromConversation(
        rawPrompt,
        messages.slice(-12).map((m) => ({
          role: m.role,
          text:
            m.text ||
            (m.advice &&
            m.advice.specificTopic !== '__GENDER_CLARIFICATION__' &&
            m.advice.specificTopic !== '__EVENT_CLARIFICATION__'
              ? `${m.advice.detectedContext?.gender || ''} ${m.advice.specificTopic || ''} ${m.advice.top || ''}`
              : ''),
        }))
      );
      const explicitGenderInPrompt =
        /\b(male|female|men|women|man|woman|boy|boys|girl|girls|larka|larke|larki|larkiyan|ladka|ladke|ladki|ladkiyan|lrka|lrki|mard|mardana|aurat|lady|ladies|gents|khawateen|dulha|dulhan|groom|bride|bridal|behen|behan|bhai|wife|husband|sister|brother|beta|beti|ami|ammi|abbu|beard|darhi|daari|daarhi|lehenga|lehnga|sharara|gharara|saree|sari|dupatta|kurti|abaya|hijab|sherwani|prince\s*coat)\b|مرد|عورت|لڑکا|لڑکی|خواتین|دولہا|دلہن|بھائی|بہن/i.test(
          rawPrompt
        );
      const historyConfirmedGender: 'men' | 'women' | null =
        convInference.gender === 'Women'
          ? 'women'
          : convInference.gender === 'Men'
          ? 'men'
          : inferredGenderRef.current === 'Women'
          ? 'women'
          : inferredGenderRef.current === 'Men'
          ? 'men'
          : photoMemoryRef.current?.gender === 'Women'
          ? 'women'
          : photoMemoryRef.current?.gender === 'Men'
          ? 'men'
          : null;

      // Direct image follow-up handler: if user asks for outfit pic/photo/tasveer referencing the previous outfit
      const isImageFollowUpRequest =
        /\b(pic|pics|picture|pictures|photo|photos|tasveer|tasweer|tasveerein|image|images|img|visual|visuals|lookbook)\b/i.test(
          rawPrompt
        ) &&
        /\b(banao|bana|banado|bana\s*do|dikhao|dikha|dikhado|dikha\s*do|generate|create|make|show|draw|render)\b/i.test(
          rawPrompt
        );
      const latestBotOutfitMsg = [...messages]
        .reverse()
        .find(
          (m) =>
            m.role === 'bot' &&
            m.advice &&
            m.advice.specificTopic !== '__GENDER_CLARIFICATION__' &&
            m.advice.specificTopic !== '__EVENT_CLARIFICATION__' &&
            m.advice.specificTopic !== '__CLARIFICATION__' &&
            m.advice.specificTopic !== '__PHOTO_MEMORY_ACK__' &&
            m.advice.detectedIntent !== 'casual_greeting' &&
            m.advice.detectedIntent !== 'clarification' &&
            m.advice.uiState?.topicType !== 'clarification' &&
            (Boolean(m.advice.top && m.advice.top.trim()) ||
              Boolean(m.advice.specificTopic && m.advice.specificTopic.trim()) ||
              Boolean(m.advice.intro && m.advice.intro.trim()))
        );

      const isProductFollowUpRequest =
        isImageFollowUpRequest &&
        (isNonOutfitProductQuery(rawPrompt) ||
          (!CLIENT_EXPLICIT_OUTFIT_REGEX.test(rawPrompt) &&
            Boolean(
              latestBotOutfitMsg?.advice &&
                (latestBotOutfitMsg.advice.isProductPreview ||
                  latestBotOutfitMsg.advice.intent === 'grooming_care' ||
                  latestBotOutfitMsg.advice.intent === 'product_info' ||
                  (latestBotOutfitMsg.advice.uiState?.topicType === 'grooming' &&
                    !CLIENT_EXPLICIT_OUTFIT_REGEX.test(String(latestBotOutfitMsg.advice.top || ''))) ||
                  isNonOutfitProductQuery(
                    [
                      latestBotOutfitMsg.advice.specificTopic,
                      latestBotOutfitMsg.advice.intro?.slice(0, 220),
                    ]
                      .filter(Boolean)
                      .join(' ')
                  ))
            )));

      if (isImageFollowUpRequest && isProductFollowUpRequest) {
        const now = Date.now();
        const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const botImgMsgId = now + 1;
        const prevAdvice = latestBotOutfitMsg?.advice;
        const lastUserTextBeforeNow = [...messages]
          .reverse()
          .find((m) => m.role === 'user' && m.text)?.text;
        const productQuery = isNonOutfitProductQuery(rawPrompt)
          ? rawPrompt
          : String(
              prevAdvice?.specificTopic && !prevAdvice.specificTopic.startsWith('__')
                ? prevAdvice.specificTopic
                : lastUserTextBeforeNow ||
                  stripAgentStateTags(prevAdvice?.intro || '').slice(0, 90)
            ).trim();

        const productIntroLine =
          effectiveLanguage === 'ur'
            ? 'آپ کے منتخب پروڈکٹ کی تصویر تیار ہے:'
            : effectiveLanguage === 'en'
            ? 'Here is the product preview:'
            : 'Yeh rahi aap ke bataye gaye product ki tasveer:';

        const pendingProductAdvice: StylingAdvice = {
          ...(prevAdvice || {
            responseType: 'chat',
            category: 'casual',
            colorHexes: [],
          }),
          responseType: 'chat',
          intro: productIntroLine,
          specificTopic: productQuery,
          customAiImageUrl: '',
          fallbackImageUrl: '',
          isProductPreview: true,
          isRealProductPhoto: false,
          productSourceUrl: '',
          imageGenerationStatus: undefined,
          followUpQuestion: '',
          followUpSuggestions: [],
        };

        setMessages((prev) => [
          ...prev,
          { id: now, role: 'user', text: rawPrompt, timestamp: timeStr },
          { id: botImgMsgId, role: 'bot', advice: pendingProductAdvice, timestamp: timeStr },
        ]);
        setInputPrompt('');
        setGeneratingImageMsgId(botImgMsgId);
        lastChatSendAtRef.current = now;

        try {
          const resp = await fetch('/api/agent/product-image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              query: productQuery,
              title: productQuery,
            }),
          });
          const data = await resp.json().catch(() => ({}));
          if (!resp.ok || !data?.imageUrl) {
            throw new Error(data?.error || 'Could not load product photo.');
          }
          setMessages((prev) =>
            prev.map((m) =>
              m.id === botImgMsgId && m.advice
                ? {
                    ...m,
                    advice: {
                      ...m.advice,
                      customAiImageUrl: data.imageUrl,
                      fallbackImageUrl: data.imageUrl.startsWith('data:') ? data.imageUrl : '',
                      customAiImageCaption: data.caption || 'Product Preview',
                      isProductPreview: true,
                      isRealProductPhoto: Boolean(data.isRealPhoto),
                      productSourceUrl: data.sourceUrl || '',
                      isAiGenerated: Boolean(data.isAiGenerated),
                      imageGenerationStatus: 'generated',
                    },
                  }
                : m
            )
          );
        } catch {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === botImgMsgId && m.advice
                ? {
                    ...m,
                    advice: {
                      ...m.advice,
                      intro:
                        effectiveLanguage === 'en'
                          ? 'Could not load product photo right now — tap Retry below.'
                          : 'Product ki tasveer abhi nahi mil saki — neeche Retry dabayein.',
                      imageGenerationStatus: 'failed',
                      isProductPreview: true,
                    },
                  }
                : m
            )
          );
        } finally {
          setGeneratingImageMsgId(null);
        }
        return;
      }

      if (isImageFollowUpRequest && latestBotOutfitMsg?.advice && historyConfirmedGender) {
        const prevAdvice = latestBotOutfitMsg.advice;
        const resolvedImgGender = historyConfirmedGender;
        const now = Date.now();
        const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const botImgMsgId = now + 1;
        const genderLead =
          resolvedImgGender === 'women' ? 'Pakistani woman wearing' : 'Pakistani man wearing';
        const prevOutfitText = [
          prevAdvice.specificTopic,
          prevAdvice.top,
          prevAdvice.bottom,
          prevAdvice.color,
          prevAdvice.fabricRecommendation,
          !prevAdvice.top
            ? stripAgentStateTags(prevAdvice.intro || '')
                .replace(/[*#_`>-]+/g, ' ')
                .replace(/\s+/g, ' ')
                .trim()
                .slice(0, 180)
            : '',
        ]
          .filter((v) => Boolean(v && v.trim()))
          .join(', ');

        const introLine =
          effectiveLanguage === 'ur'
            ? 'آپ کے منتخب لباس کی تصویر تیار ہے:'
            : effectiveLanguage === 'en'
            ? 'Here is the generated image for your outfit:'
            : 'Yeh rahi aap ke bataye gaye outfit ki tasveer:';

        const pendingAdvice: StylingAdvice = {
          ...prevAdvice,
          responseType: 'chat',
          intro: introLine,
          customAiImageUrl: '',
          isProductPreview: false,
          imageGenerationStatus: undefined,
          followUpQuestion: '',
          followUpSuggestions: [],
          detectedContext: {
            ...(prevAdvice.detectedContext || { occasion: 'Festive', budget: 'Standard', area: 'Pakistan' }),
            gender: resolvedImgGender === 'women' ? 'Women' : 'Men',
          },
        };

        setMessages((prev) => [
          ...prev,
          { id: now, role: 'user', text: rawPrompt, timestamp: timeStr },
          { id: botImgMsgId, role: 'bot', advice: pendingAdvice, timestamp: timeStr },
        ]);
        setInputPrompt('');
        setGeneratingImageMsgId(botImgMsgId);
        lastChatSendAtRef.current = now;

        try {
          const generated = await generateImageWithFailover(
            `${genderLead} ${prevOutfitText || 'Pakistani couture outfit'}`,
            {
              gender: resolvedImgGender,
              stylePreference,
              advice: {
                ...prevAdvice,
                detectedContext: {
                  ...(prevAdvice.detectedContext || { occasion: 'Festive', budget: 'Standard', area: 'Pakistan' }),
                  gender: resolvedImgGender === 'women' ? 'Women' : 'Men',
                },
              },
            }
          );
          setMessages((prev) =>
            prev.map((m) =>
              m.id === botImgMsgId && m.advice
                ? {
                    ...m,
                    advice: {
                      ...m.advice,
                      customAiImageUrl: generated.imageUrl,
                      fallbackImageUrl: generated.imageUrl.startsWith('data:') ? generated.imageUrl : '',
                      customAiImageCaption: generated.caption,
                      isProductPreview: false,
                      isAiGenerated: Boolean(generated.imageUrl),
                      imageGenerationStatus: generated.imageUrl ? 'generated' : 'failed',
                    },
                  }
                : m
            )
          );
        } catch {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === botImgMsgId && m.advice
                ? {
                    ...m,
                    advice: {
                      ...m.advice,
                      intro:
                        effectiveLanguage === 'en'
                          ? 'Image generation failed right now — tap Retry below.'
                          : 'Tasveer abhi nahi ban saki — neeche Retry dabayein.',
                      imageGenerationStatus: 'failed',
                    },
                  }
                : m
            )
          );
        } finally {
          setGeneratingImageMsgId(null);
        }
        return;
      }

      // Let the live AI API (Gemini / OpenRouter) handle missing gender/event discovery
      // naturally using full conversation history + sidebar profile state.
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

    const nextExplicitGender = extraOptions?.overrideProfile?.gender || (!manualGender ? extracted.gender : null);
    if (nextExplicitGender && nextExplicitGender !== gender && !manualGender) {
      setGender(nextExplicitGender);
      setDetectedHeaderGender(
        nextExplicitGender === 'women' ? 'Women' : nextExplicitGender === 'men' ? 'Men' : 'Unisex'
      );
    } else if (!manualGender && /\b(kids?|child|children|baby|toddler|bacha|bachi|bachay|bachon)\b/i.test(effectivePrompt)) {
      setDetectedHeaderGender('Kids');
    }
    if (extracted.exactAge) {
      setExactAgeLabel(extracted.exactAge);
    }
    if (extracted.ageGroup && extracted.ageGroup !== ageGroup) {
      if (!extracted.exactAge) {
        setExactAgeLabel(null);
      }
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
      orderedGenderFromCurrentMsg ||
      extracted.gender ||
      orderedGenderFromUserHistory ||
      orderedGenderFromPhotoContext ||
      orderedGenderFromSidebar ||
      (sessionRememberedGender && sessionRememberedGender !== 'auto'
        ? sessionRememberedGender
        : inferredGenderRef.current === 'Women'
        ? 'women'
        : inferredGenderRef.current === 'Men'
        ? 'men'
        : 'auto');
    const resolvedAgeForConsult: string =
      extracted.exactAge ||
      extracted.ageGroup ||
      (exactAgeLabel ? exactAgeLabel : ageGroup && ageGroup !== 'auto' ? ageGroup : sessionRememberedAge || 'auto');
    const resolvedSkinTone: SkinToneId = extraOptions?.overrideProfile?.skinTone || extracted.skinTone || skinTone || 'auto';
    const resolvedBudgetTier: BudgetTierId = extraOptions?.overrideProfile?.budgetTier || extracted.budgetTier || budgetTier || 'auto';
    const resolvedStyleSelection: StyleSelection =
      extraOptions?.overrideProfile?.styleSelection || extracted.styleSelection || styleSelection || 'auto';
    const resolvedStylePreference: StylePreference =
      !resolvedStyleSelection || resolvedStyleSelection === 'auto' ? 'traditional' : resolvedStyleSelection;
    const resolvedSeason: Season = extraOptions?.overrideProfile?.season || extracted.season || season || 'auto';

    const isSkipAutoEditSource = Boolean(
      extraOptions?.hideBubbleImages || extraOptions?.forceWardrobePriority
    );
    const shouldAskAutoEditTag = imageUrls.length === 1 && !isSkipAutoEditSource;

    const asksOutfitTopic =
      /\b(outfit|outfits|dress|dresses|kapray|kapde|suit|suits|kurta|shalwar|kameez|lehenga|lehnga|sharara|gharara|anarkali|frock|maxi|saree|sherwani|waistcoat|prince\s*coat|look|looks|pehn|pehna|pehan|pehnu)\b/i.test(
        effectivePrompt
      );
    const asksSkincareTopic =
      /\b(skincare|skin\s*care|skin|facewash|face\s*wash|cleanser|moisturizer|sunscreen|sunblock|spf|toner|serum|acne|pimple|pimples|dark\s*circles|dark\s*spots|routine)\b/i.test(
        effectivePrompt
      );
    const asksMakeupTopic =
      /\b(makeup|make[\s-]*up|lipstick|foundation|concealer|mascara|eyeliner|blush|highlighter|contour|compact|bridal\s*look|mehendi\s*makeup|shadi\s*makeup)\b/i.test(
        effectivePrompt
      );
    const topicHitCount =
      Number(asksOutfitTopic) + Number(asksSkincareTopic) + Number(asksMakeupTopic);
    const topicScopeDirective =
      topicHitCount >= 2
        ? 'COMBINED REQUEST: Answer ONLY the exact topics the user asked for in compact separate bullets — do NOT add any unrequested topic.'
        : asksSkincareTopic
        ? 'STRICT SINGLE TOPIC (SKINCARE ONLY): Give ONLY Skincare (products + steps + approx PKR prices). DO NOT add Outfit, Shoes, Grooming, or Makeup.'
        : asksMakeupTopic
        ? 'STRICT SINGLE TOPIC (MAKEUP ONLY): Give ONLY Makeup (shades + products + approx PKR prices). DO NOT add Outfit, Shoes, or Skincare.'
        : asksOutfitTopic
        ? 'STRICT SINGLE TOPIC (OUTFIT ONLY): Give ONLY Outfit (clothes + shoes + total PKR budget). DO NOT add Skincare, Grooming, or Makeup.'
        : 'Answer ONLY what the user specifically asked without adding extra unrelated sections.';

    const mainChatShortFormatRule = isVoiceTurn
      ? ''
      : `\n\n[MAIN CHAT SYSTEM RULE — STRICT]: You are PersonaGroom AI, a smart, friendly Pakistani fashion & grooming assistant. ${topicScopeDirective} Never repeat generic defaults like White Shirt & Olive Jacket. Use simple, everyday ${
          effectiveLanguage === 'ur' ? 'Urdu' : effectiveLanguage === 'en' ? 'English' : 'Roman Urdu'
        } that anyone can easily understand. Follow this exact tight 3-part format (~60–90 words, zero blank lines or extra padding):
- 1 short intro line.
- 3–4 concise bullet points ONLY matching the requested topic + approx PKR prices.
- 1 short follow-up question at the end.
Keep within any stated PKR budget and preserve any exact numeric age stated. Leave recommendedItems, groomingTips, curatedOptions, mapsSources, and disclaimer empty.${
          shouldAskAutoEditTag
            ? ' For a 1-image person/selfie photo, give 3 short grooming bullets (Hairstyle, Beard/Grooming, Skin/Hydration — keep original natural skin tone, pores, and texture unchanged; NO bleaching, NO smoothing) and append on its own last line: [[AUTO_EDIT_JSON:{"hasPerson":true,"editInstruction":"...concise English edit..."}]]. STRICT editInstruction rules: if the user named a specific hairstyle, beard, or outfit edit, put ONLY that exact single requested item in editInstruction without altering unrequested hair or beard. Otherwise, for men generate a flattering, face-shape-matched modern hairstyle (textured medium-volume quiff, modern side-part with clean low/mid taper fade, or soft layered crop — NEVER a harsh buzz-cut, shaved head, receding hairline, or flat hair) and a well-groomed neatly trimmed short boxed beard / sharp natural stubble with clean cheek lines and tapered jawline (NEVER overly thick, painted-on, or patchy); for women generate soft flattering face-framing layers with natural volume. FORBID skin-tone lightening/shade changes, beauty/airbrush smoothing, face slimming, jawline reshaping, redrawing facial features, or altering background/clothing unless requested. Set "hasPerson":false for clothes/shoes/objects/flat-lays.'
            : ''
        }`;

    const finalConsultPrompt =
      isVoiceTurn && !/^\[VOICE_INPUT\]/i.test(effectivePrompt)
        ? `[VOICE_INPUT] ${effectivePrompt}`
        : `${effectivePrompt}${mainChatShortFormatRule}`;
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
        image: extraOptions?.hideBubbleImages ? undefined : imageUrls[0] || undefined,
        images: extraOptions?.hideBubbleImages ? undefined : imageUrls.length > 0 ? imageUrls : undefined,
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

    const memoryGenderRaw = (photoMemoryRef.current?.gender || photoMemory?.gender || '').toLowerCase();
    const memoryGender: Gender =
      memoryGenderRaw === 'women' ? 'women' : memoryGenderRaw === 'men' ? 'men' : 'auto';
    const activeConsultGender =
      extracted.gender || (resolvedGender && resolvedGender !== 'auto' ? resolvedGender : memoryGender);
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
              ? m.advice.uiState?.topicType === 'clarification' ||
                m.advice.detectedIntent === 'clarification' ||
                m.advice.specificTopic === '__CLARIFICATION__' ||
                m.advice.specificTopic === '__GENDER_CLARIFICATION__' ||
                m.advice.specificTopic === '__EVENT_CLARIFICATION__'
                ? `[CLARIFICATION] ${stripAgentStateTags(m.advice.intro)}`
                : [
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

      const preLiveWeather: LiveAreaWeatherInfo | null =
        syncWeatherRes.weather && syncWeatherRes.weather.source !== 'climate_fallback'
          ? syncWeatherRes.weather
          : currentLiveWeather &&
            currentLiveWeather.source !== 'climate_fallback' &&
            (!resolvedPreArea || currentLiveWeather.area.toLowerCase() === resolvedPreArea.toLowerCase())
          ? currentLiveWeather
          : null;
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

      const convLockedGender: Gender =
        extraOptions?.overrideProfile?.gender ||
        extracted.gender ||
        (inferredGenderRef.current === 'Women'
          ? 'women'
          : inferredGenderRef.current === 'Men'
          ? 'men'
          : null);
      const consultGenderRes = resolveEffectiveGenderWithSource({
        latestUserMessage: finalConsultPrompt,
        history: conversationHistory,
        manualGender:
          convLockedGender && convLockedGender !== 'auto'
            ? convLockedGender
            : undefined,
        photoMemoryGender: photoMemoryRef.current?.gender || photoMemory?.gender || undefined,
        storedInferredGender: inferredGenderRef.current || inferredGender || undefined,
      });
      if (
        consultGenderRes.shouldPersistInferred &&
        (consultGenderRes.gender === 'Men' || consultGenderRes.gender === 'Women')
      ) {
        inferredGenderRef.current = consultGenderRes.gender;
        setInferredGender(consultGenderRes.gender);
      }

      // Real-time word-by-word SSE streaming consultation (< 1.5s first byte)
      const rawAdviceData = await executeConsultStreamWithFailover(
        {
          prompt: finalConsultPrompt,
          gender:
            convLockedGender && convLockedGender !== 'auto'
              ? convLockedGender
              : consultGenderRes.gender !== 'unknown'
              ? consultGenderRes.gender
              : activeConsultGender && activeConsultGender !== 'auto'
              ? activeConsultGender
              : undefined,
          manualGender:
            convLockedGender && convLockedGender !== 'auto'
              ? convLockedGender
              : undefined,
          inferredGender: inferredGenderRef.current || inferredGender || undefined,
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
          photoMemory: photoMemoryRef.current || photoMemory || undefined,
          skipClarification: Boolean(extraOptions?.skipClarification),
          clientHour: new Date().getHours(),
        },
        {
          timeoutMs: 45000,
          onStatusChange: (status) => setConsultingStatusText(status),
          onChunk: (accumulatedText) => {
            const visibleStream = extractAndStripAutoEditJson(stripAgentStateTags(accumulatedText)).cleanText;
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

      // Parse & strip any <agent_state> and hidden [[AUTO_EDIT_JSON:...]] block cleanly before displaying or syncing UI
      const { sanitizedAdvice: rawSanitizedAdvice, agentState } = parseAndStripStylingAdviceAgentState(rawAdviceData);
      const introAutoEdit = extractAndStripAutoEditJson(String(rawSanitizedAdvice.intro || ''));
      const followUpAutoEdit = extractAndStripAutoEditJson(String(rawSanitizedAdvice.followUpQuestion || ''));
      const parsedAutoEditTag = introAutoEdit.parsed || followUpAutoEdit.parsed;
      const adviceData = {
        ...rawSanitizedAdvice,
        intro: introAutoEdit.cleanText,
        followUpQuestion: followUpAutoEdit.cleanText || undefined,
      };
      adviceData.category = adviceData.category || effectiveCategory;

      // Dynamic AI intent routing: let AI classify fashion_outfit vs grooming_care vs product_info vs general
      const aiIntent: NonNullable<StylingAdvice['intent']> =
        agentState?.intent ||
        adviceData.intent ||
        adviceData.uiState?.intent ||
        (isNonOutfitProductQuery(rawPrompt) && !CLIENT_EXPLICIT_OUTFIT_REGEX.test(rawPrompt)
          ? 'grooming_care'
          : adviceData.curatedOptions?.length || adviceData.top
          ? 'fashion_outfit'
          : 'general');
      adviceData.intent = aiIntent;
      if (aiIntent === 'grooming_care' || aiIntent === 'product_info') {
        adviceData.isProductPreview = true;
      } else if (aiIntent === 'fashion_outfit') {
        adviceData.isProductPreview = false;
      }

      // Non-blocking live Open-Meteo weather resolution (never sticks on fake 12°C fallback)
      const aiDetectedArea =
        agentState?.area ||
        adviceData.uiState?.detectedArea ||
        adviceData.detectedContext?.area ||
        null;
      const targetWeatherArea = aiDetectedArea || resolvedPreArea || detectedArea || 'Lahore';
      let finalLiveWeather: LiveAreaWeatherInfo | null = preLiveWeather;
      if (
        aiDetectedArea &&
        (!preLiveWeather || preLiveWeather.area.toLowerCase() !== aiDetectedArea.toLowerCase())
      ) {
        const postSyncWeather = getCachedAreaAndWeatherSync(aiDetectedArea);
        if (postSyncWeather.weather && postSyncWeather.weather.source !== 'climate_fallback') {
          finalLiveWeather = postSyncWeather.weather;
        }
      }
      if (finalLiveWeather && finalLiveWeather.source !== 'climate_fallback' && finalLiveWeather.tempC !== null) {
        adviceData.liveWeather = finalLiveWeather;
        setDetectedArea(finalLiveWeather.area);
        setCurrentLiveWeather(finalLiveWeather);
      } else {
        void fetchAreaWeather(targetWeatherArea)
          .then((live) => {
            if (!live || live.source === 'climate_fallback' || live.tempC === null) return;
            setCurrentLiveWeather(live);
            setDetectedArea(live.area);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === botMsgId && m.advice
                  ? { ...m, advice: { ...m.advice, liveWeather: live } }
                  : m
              )
            );
          })
          .catch(() => null);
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
      } else if (
        preColorHarmony &&
        adviceData.uiState?.topicType !== 'clarification' &&
        (!adviceData.recommendedItems || adviceData.recommendedItems.length === 0)
      ) {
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
      const serverExactAge =
        (adviceData.detectedContext?.ageGroup && /^\d{1,2}\s*yrs?$/i.test(adviceData.detectedContext.ageGroup.trim())
          ? adviceData.detectedContext.ageGroup.trim()
          : '') ||
        (mergedAgentState.ageLabel && /^\d{1,2}\s*yrs?$/i.test(mergedAgentState.ageLabel.trim())
          ? mergedAgentState.ageLabel.trim()
          : '');
      const preservedExactAge = extracted.exactAge || serverExactAge || exactAgeLabel || '';
      if (preservedExactAge) {
        setExactAgeLabel(preservedExactAge);
      }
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
          preservedExactAge ||
          (syncedAgeGroup && syncedAgeGroup !== 'auto'
            ? ageLabelById[syncedAgeGroup]
            : adviceData.detectedContext?.ageGroup || ''),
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

      // Trigger inline Before & After photo editing / virtual try-on asynchronously (never blocks text reply)
      if (!isSkipAutoEditSource && imageUrls.length >= 2) {
        const tryOnDesc = rawPrompt || 'Realistic Pakistani outfit virtual try-on preserving exact face and pose.';
        void runInlineAutoEditOnMessage({
          botMsgId,
          mode: 'tryon',
          personImage: imageUrls[0],
          outfitImage: imageUrls[1],
          editInstruction: tryOnDesc,
          caption: effectiveLanguage === 'ur' ? 'ورچوئل ٹرائی آن پہلے اور بعد' : 'Virtual try-on Before & After preview',
          lang: effectiveLanguage,
        });
      } else if (
        shouldAskAutoEditTag &&
        parsedAutoEditTag?.hasPerson === true &&
        imageUrls[0]
      ) {
        const instr =
          parsedAutoEditTag.editInstruction ||
          rawPrompt ||
          'Subtle neat hair and beard grooming while keeping exact natural skin tone, face shape, lighting, and background unchanged.';
        void runInlineAutoEditOnMessage({
          botMsgId,
          mode: 'edit',
          personImage: imageUrls[0],
          editInstruction: instr,
          caption: effectiveLanguage === 'ur' ? 'قدرتی گرومنگ پہلے اور بعد' : 'Natural grooming Before & After preview',
          lang: effectiveLanguage,
        });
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

  // Separate image flow: real web product photo for grooming/skincare/haircare products, AI studio generator for outfits
  const handleGenerateAiLook = async (advice: StylingAdvice, msgId: string | number, userPrompt?: string) => {
    setGeneratingImageMsgId(msgId);
    setLoadedImages((prev) => ({ ...prev, [String(msgId)]: false }));
    try {
      const hasExplicitOutfitCut = CLIENT_EXPLICIT_OUTFIT_REGEX.test(String(advice.top || ''));
      const isProductTarget =
        !hasExplicitOutfitCut &&
        (Boolean(advice.isProductPreview) ||
          advice.intent === 'grooming_care' ||
          advice.intent === 'product_info' ||
          (advice.intent !== 'fashion_outfit' &&
            isNonOutfitProductQuery(
              [userPrompt, advice.specificTopic, advice.intro?.slice(0, 220)].filter(Boolean).join(' ')
            )));

      if (isProductTarget) {
        const productQuery = String(
          (advice.specificTopic && !advice.specificTopic.startsWith('__') ? advice.specificTopic : '') ||
            userPrompt ||
            stripAgentStateTags(advice.intro || '').slice(0, 90)
        ).trim();
        const resp = await fetch('/api/agent/product-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: productQuery, title: productQuery }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data?.imageUrl) {
          throw new Error(data?.error || 'Could not load product photo.');
        }

        setMessages((prev) =>
          prev.map((m) =>
            String(m.id) === String(msgId) && m.advice
              ? {
                  ...m,
                  advice: {
                    ...m.advice,
                    customAiImageUrl: data.imageUrl,
                    fallbackImageUrl: data.imageUrl.startsWith('data:') ? data.imageUrl : '',
                    customAiImageCaption: data.caption || 'Product Preview',
                    isProductPreview: true,
                    isRealProductPhoto: Boolean(data.isRealPhoto),
                    productSourceUrl: data.sourceUrl || '',
                    isAiGenerated: Boolean(data.isAiGenerated),
                    imageGenerationStatus: 'generated',
                    imageGenerationNote: undefined,
                  },
                }
              : m
          )
        );
        if (activeLightboxImage && activeLightboxImage.msgId === msgId) {
          setActiveLightboxImage((prev) =>
            prev ? { ...prev, src: data.imageUrl, caption: data.caption || 'Product Preview' } : null
          );
        }
        hapticsService.trigger('imageReady');
        return;
      }

      const effGender = resolveAdviceGender(advice, userPrompt);
      const genderPrefix =
        effGender === 'women'
          ? 'Pakistani woman wearing'
          : effGender === 'men'
          ? 'Pakistani man wearing'
          : 'Pakistani model wearing';
      const outfitSummary = [advice.specificTopic, advice.top, advice.bottom, advice.color, userPrompt]
        .filter((part) => Boolean(part && part.trim()))
        .join(', ');
      const promptWithGender = `${genderPrefix} ${outfitSummary || 'Pakistani couture look'}`;
      const generated = await generateImageWithFailover(promptWithGender, {
        gender: effGender,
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
                fallbackImageUrl: generated.imageUrl.startsWith('data:') ? generated.imageUrl : '',
                customAiImageCaption: generated.caption,
                isProductPreview: false,
                isAiGenerated: Boolean(generated.imageUrl),
                imageGenerationStatus: generated.imageUrl ? 'generated' : 'failed',
                imageGenerationNote: generated.imageUrl ? undefined : generated.caption,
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
                  customAiImageUrl: '',
                  fallbackImageUrl: '',
                  customAiImageCaption: '',
                  isAiGenerated: false,
                  imageGenerationStatus: 'failed',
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

  const resolveAdviceGender = (advice: StylingAdvice, userPromptHint?: string): 'men' | 'women' | 'unisex' => {
    const ctxGender = (advice.detectedContext?.gender || '').toLowerCase();
    const hintAndCtx = `${userPromptHint || ''} ${ctxGender}`.toLowerCase();
    if (
      /\b(women|woman|female|girl|girls|lady|ladies|larki|ladki|lrki|aurat|khawateen|bridal|dulhan|bride|behen|behan|sister|wife)\b/i.test(
        hintAndCtx
      )
    ) {
      return 'women';
    }
    if (
      /\b(men|man|male|boy|boys|guy|larka|ladka|lrka|mard|mardana|gents|groom|dulha|bhai|brother|husband)\b/i.test(
        hintAndCtx
      )
    ) {
      return 'men';
    }
    const adviceText = `${advice.specificTopic || ''} ${advice.top || ''} ${advice.bottom || ''} ${advice.intro || ''}`;
    if (
      /\b(women|woman|female|girl|girls|larki|ladki|aurat|khawateen|lehenga|lehnga|sharara|gharara|anarkali|frock|maxi|saree|sari|dupatta|kurti|abaya|hijab|bridal|dulhan|jhumka|bangles|heels)\b/i.test(
        adviceText
      )
    ) {
      return 'women';
    }
    if (
      /\b(men|man|male|boy|boys|larka|ladka|mard|mardana|gents|sherwani|prince\s*coat|groom|dulha|beard|darhi|daari|peshawari\s*chappal)\b/i.test(
        adviceText
      )
    ) {
      return 'men';
    }
    if (inferredGenderRef.current === 'Women') return 'women';
    if (inferredGenderRef.current === 'Men') return 'men';
    if (manualGender && manualGender !== 'auto') return manualGender;
    if (gender && gender !== 'auto') return gender;
    return resolveEffectiveGender(adviceText, gender || 'auto');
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
      ? 'hover:border-[#D6B36A]/42 hover:shadow-[0_10px_24px_-10px_rgba(214,179,106,0.18)] hover:bg-[#D6B36A]/[0.065]'
      : 'hover:border-[#6B1D2F]/32 hover:shadow-[0_10px_24px_-10px_rgba(107,29,47,0.12)] hover:bg-[#6B1D2F]/[0.045]';

  const orderedFeaturedLooks = useMemo(() => {
    if (gender === 'women') {
      return [
        ...FEATURED_STUDIO_LOOKS.filter((l) => l.gender === 'women'),
        ...FEATURED_STUDIO_LOOKS.filter((l) => l.gender !== 'women'),
      ];
    }
    if (gender === 'men') {
      return [
        ...FEATURED_STUDIO_LOOKS.filter((l) => l.gender === 'men'),
        ...FEATURED_STUDIO_LOOKS.filter((l) => l.gender !== 'men'),
      ];
    }
    return FEATURED_STUDIO_LOOKS;
  }, [gender]);

  if (!isAuthenticated) {
    return (
      <div className={`theme-${theme} relative min-h-[100dvh] w-full bg-background font-sans text-foreground`}>
        <AtelierBackdrop theme={theme} />
        <div className="relative z-10">
          <LandingPage
            onOpenAuth={openAuthFromLanding}
            theme={theme}
            onToggleTheme={() => {
              setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
              triggerHaptic('light');
            }}
          />
        </div>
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

  const displayedFeaturedLooks = [
    orderedFeaturedLooks[featuredShowcaseOffset % orderedFeaturedLooks.length],
    orderedFeaturedLooks[(featuredShowcaseOffset + 1) % orderedFeaturedLooks.length],
  ];

  return (
    <div className={`theme-${theme} relative flex h-[100dvh] min-h-0 w-full flex-col bg-background font-sans text-foreground md:flex-row overflow-hidden overflow-x-hidden`}>
      <AtelierBackdrop theme={theme} />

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

      {/* Sidebar Controls (Interactive swipe-to-close drawer on mobile, collapsible floating glass rail on desktop) */}
      <aside
        ref={sidebarRef}
        id="sidebar"
        onTouchStart={handleSidebarTouchStart}
        onTouchMove={handleSidebarTouchMove}
        onTouchEnd={handleSidebarTouchEnd}
        onTouchCancel={handleSidebarTouchEnd}
        className={`
          liquid-glass-sidebar atelier-sidebar-scroll fixed inset-y-0 left-0 z-50 flex h-full w-[88%] max-w-[344px] flex-col justify-between overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y shadow-2xl
          ${isSwipingSidebar ? 'transition-none' : 'transition-[width,transform,padding] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]'}
          ${
            isSidebarCollapsed
              ? 'p-4 md:w-[68px] md:min-w-[68px] md:px-2 md:py-2.5 md:overflow-visible'
              : 'p-4 md:w-[312px] md:min-w-[304px] md:p-3.5'
          }
          md:relative md:z-10 md:m-3 md:mr-0 md:h-[calc(100%-24px)] md:rounded-[24px] md:border md:border-border md:translate-x-0
          ${isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
        `}
      >
        <div className={isSidebarCollapsed ? 'space-y-2.5 md:space-y-1.5' : 'space-y-3'}>
          {/* Luxury Brand Crest & Header + Collapse/Expand Arrow */}
          <div className={`flex items-center gap-2 ${isSidebarCollapsed ? 'justify-between md:flex-col md:justify-center md:gap-1.5' : 'justify-between'}`}>
            <div className={`flex items-center gap-2.5 min-w-0 flex-1 ${isSidebarCollapsed ? 'md:flex-none md:justify-center' : ''}`}>
              <BrandMonogram
                className={`${isSidebarCollapsed ? 'w-9 h-9 md:w-8 md:h-8' : 'w-9 h-9'} shrink-0 flex items-center justify-center`}
                svgClassName={`${isSidebarCollapsed ? 'w-9 h-9 md:w-8 md:h-8' : 'w-9 h-9'} drop-shadow-sm`}
              />
              <div className={`flex flex-col justify-center min-w-0 flex-1 ${isSidebarCollapsed ? 'md:hidden' : ''}`}>
                <h1 className="font-display text-[17px] font-bold leading-tight tracking-tight truncate text-foreground">
                  Persona<span className="bg-gradient-brand bg-clip-text text-transparent">Groom</span>{' '}
                  <span className="text-primary font-semibold">AI</span>
                </h1>
                <p
                  dir="ltr"
                  className="text-[10px] leading-tight text-muted-foreground truncate font-medium"
                >
                  Your Easy Fashion &amp; Grooming Guide
                </p>
                <p
                  dir="rtl"
                  className="text-[10px] leading-snug text-muted-foreground text-left truncate font-medium"
                >
                  آپ کا آسان فیشن اور گرومنگ گائیڈ
                </p>
              </div>
            </div>

            {/* Desktop Collapse / Expand Arrow */}
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              title={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!isSidebarCollapsed}
              className={`atelier-btn-press hidden md:flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary/70 text-foreground hover:border-primary/50 hover:text-primary transition cursor-pointer ${isSidebarCollapsed ? 'atelier-tooltip' : ''}`}
              data-tooltip={isSidebarCollapsed ? 'Expand sidebar' : undefined}
            >
              {isSidebarCollapsed ? <ChevronRight size={14} strokeWidth={2} /> : <ChevronLeft size={14} strokeWidth={2} />}
            </button>

            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(false)}
              className="rounded-xl p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground md:hidden cursor-pointer shrink-0"
              aria-label="Close sidebar"
            >
              <X size={17} />
            </button>
          </div>

          {/* 1. Top Feature Grid (6 Core Studio Tools in Compact 3x2 Grid / Icon Rail When Collapsed) */}
          <div className="pt-0.5">
            <div className={`grid gap-1.5 ${isSidebarCollapsed ? 'grid-cols-2 md:grid-cols-1 md:gap-1.5' : 'grid-cols-2'}`}>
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
                title="3D Look View"
                data-tooltip={isSidebarCollapsed ? '3D Look View' : undefined}
                className={`atelier-btn-press liquid-glass-tool-btn w-full rounded-xl border border-border flex items-center transition-all duration-200 cursor-pointer text-left text-foreground ${sidebarHoverGlowClass} ${isSidebarCollapsed ? 'atelier-tooltip min-h-[42px] px-2 py-1.5 md:h-9 md:w-9 md:min-h-0 md:mx-auto md:justify-center md:p-0' : 'min-h-[44px] px-2 py-1.5 justify-between gap-1.5'}`}
              >
                <div className={`flex items-center gap-1.5 min-w-0 ${isSidebarCollapsed ? 'flex-1 md:flex-none md:justify-center' : 'flex-1'}`}>
                  <span className="atelier-icon-well w-6 h-6 rounded-lg flex items-center justify-center text-primary shrink-0">
                    <Box size={13} strokeWidth={1.75} />
                  </span>
                  <div className={`flex flex-col justify-center min-w-0 ${isSidebarCollapsed ? 'md:hidden' : ''}`}>
                    <span className="text-[11px] font-semibold leading-tight text-foreground truncate">
                      3D Look View
                    </span>
                    <span dir="rtl" className="text-[10px] opacity-75 leading-tight text-foreground text-left truncate">
                      تھری ڈی لُک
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
                title="Live Voice"
                data-tooltip={isSidebarCollapsed ? 'Live Voice' : undefined}
                className={`atelier-btn-press liquid-glass-tool-btn w-full rounded-xl border border-border flex items-center transition-all duration-200 cursor-pointer text-left text-foreground ${sidebarHoverGlowClass} ${isSidebarCollapsed ? 'atelier-tooltip min-h-[42px] px-2 py-1.5 md:h-9 md:w-9 md:min-h-0 md:mx-auto md:justify-center md:p-0' : 'min-h-[44px] px-2 py-1.5 justify-between gap-1.5'}`}
              >
                <div className={`flex items-center gap-1.5 min-w-0 ${isSidebarCollapsed ? 'flex-1 md:flex-none md:justify-center' : 'flex-1'}`}>
                  <span className="atelier-icon-well w-6 h-6 rounded-lg flex items-center justify-center text-primary shrink-0">
                    <Radio size={13} strokeWidth={1.75} />
                  </span>
                  <div className={`flex flex-col justify-center min-w-0 ${isSidebarCollapsed ? 'md:hidden' : ''}`}>
                    <span className="text-[11px] font-semibold leading-tight text-foreground truncate">
                      Live Voice
                    </span>
                    <span dir="rtl" className="text-[10px] opacity-75 leading-tight text-foreground text-left truncate">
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
                title="Photo Try-On"
                data-tooltip={isSidebarCollapsed ? 'Photo Try-On' : undefined}
                className={`atelier-btn-press liquid-glass-tool-btn w-full rounded-xl border border-border flex items-center transition-all duration-200 cursor-pointer text-left text-foreground ${sidebarHoverGlowClass} ${isSidebarCollapsed ? 'atelier-tooltip min-h-[42px] px-2 py-1.5 md:h-9 md:w-9 md:min-h-0 md:mx-auto md:justify-center md:p-0' : 'min-h-[44px] px-2 py-1.5 justify-between gap-1.5'}`}
              >
                <div className={`flex items-center gap-1.5 min-w-0 ${isSidebarCollapsed ? 'flex-1 md:flex-none md:justify-center' : 'flex-1'}`}>
                  <span className="atelier-icon-well w-6 h-6 rounded-lg flex items-center justify-center text-primary shrink-0">
                    <Shirt size={13} strokeWidth={1.75} />
                  </span>
                  <div className={`flex flex-col justify-center min-w-0 ${isSidebarCollapsed ? 'md:hidden' : ''}`}>
                    <span className="text-[11px] font-semibold leading-tight text-foreground truncate">
                      Photo Try-On
                    </span>
                    <span dir="rtl" className="text-[10px] opacity-75 leading-tight text-foreground text-left truncate">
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
                title={`Saved Looks (${savedLooks.length})`}
                data-tooltip={isSidebarCollapsed ? `Saved Looks (${savedLooks.length})` : undefined}
                className={`atelier-btn-press liquid-glass-tool-btn relative w-full rounded-xl border border-border flex items-center transition-all duration-200 cursor-pointer text-left text-foreground ${sidebarHoverGlowClass} ${isSidebarCollapsed ? 'atelier-tooltip min-h-[42px] px-2 py-1.5 md:h-9 md:w-9 md:min-h-0 md:mx-auto md:justify-center md:p-0' : 'min-h-[44px] px-2 py-1.5 justify-between gap-1.5'}`}
              >
                <div className={`flex items-center gap-1.5 min-w-0 ${isSidebarCollapsed ? 'flex-1 md:flex-none md:justify-center' : 'flex-1'}`}>
                  <span className="atelier-icon-well w-6 h-6 rounded-lg flex items-center justify-center text-primary shrink-0">
                    <BookOpen size={13} strokeWidth={1.75} />
                  </span>
                  <div className={`flex flex-col justify-center min-w-0 ${isSidebarCollapsed ? 'md:hidden' : ''}`}>
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] font-semibold leading-tight text-foreground truncate">
                        Saved Looks
                      </span>
                      {savedLooks.length > 0 && (
                        <span className="text-[9.5px] font-bold text-primary px-1 rounded bg-primary/10 shrink-0 tabular-nums">
                          {savedLooks.length}
                        </span>
                      )}
                    </div>
                    <span dir="rtl" className="text-[10px] opacity-75 leading-tight text-foreground text-left truncate">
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
                title={`Wardrobe (${wardrobeItems.length})`}
                data-tooltip={isSidebarCollapsed ? `Wardrobe (${wardrobeItems.length})` : undefined}
                className={`atelier-btn-press liquid-glass-tool-btn relative w-full rounded-xl border border-border flex items-center transition-all duration-200 cursor-pointer text-left text-foreground ${sidebarHoverGlowClass} ${isSidebarCollapsed ? 'atelier-tooltip min-h-[42px] px-2 py-1.5 md:h-9 md:w-9 md:min-h-0 md:mx-auto md:justify-center md:p-0' : 'min-h-[44px] px-2 py-1.5 justify-between gap-1.5'}`}
              >
                <div className={`flex items-center gap-1.5 min-w-0 ${isSidebarCollapsed ? 'flex-1 md:flex-none md:justify-center' : 'flex-1'}`}>
                  <span className="atelier-icon-well w-6 h-6 rounded-lg flex items-center justify-center text-primary shrink-0">
                    <Shirt size={13} strokeWidth={1.75} />
                  </span>
                  <div className={`flex flex-col justify-center min-w-0 ${isSidebarCollapsed ? 'md:hidden' : ''}`}>
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] font-semibold leading-tight text-foreground truncate">
                        Wardrobe
                      </span>
                      <span className="text-[9.5px] font-bold text-primary px-1 rounded bg-primary/10 shrink-0 tabular-nums">
                        {wardrobeItems.length}
                      </span>
                    </div>
                    <span dir="rtl" className="text-[10px] opacity-75 leading-tight text-foreground text-left truncate">
                      الماری
                    </span>
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* 2. Middle Filter Accordion Grid (Compact 2-Col Cards / Hidden into Quick Filter Button When Collapsed) */}
          {isSidebarCollapsed && (
            <div className="hidden md:flex flex-col items-center gap-1.5 pt-1.5 border-t border-border/70">
              <button
                type="button"
                onClick={() => {
                  setIsSidebarCollapsed(false);
                  try { localStorage.setItem('persona_sidebar_collapsed', 'false'); } catch {}
                  setOpenSidebarSection('theme');
                }}
                title={`Theme: ${theme === 'dark' ? 'Black' : 'White'}`}
                data-tooltip={`Theme: ${theme === 'dark' ? 'Black' : 'White'}`}
                aria-label="Open Theme settings"
                className={`atelier-tooltip atelier-btn-press liquid-glass-tool-btn h-9 w-9 rounded-xl border border-border flex items-center justify-center text-primary cursor-pointer ${sidebarHoverGlowClass}`}
              >
                <Layers size={14.5} strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsSidebarCollapsed(false);
                  try { localStorage.setItem('persona_sidebar_collapsed', 'false'); } catch {}
                  setOpenSidebarSection('language');
                }}
                title={`Language: ${getLanguageDisplayName(language)}`}
                data-tooltip={`Language: ${getLanguageDisplayName(language)}`}
                aria-label="Open Language settings"
                className={`atelier-tooltip atelier-btn-press liquid-glass-tool-btn h-9 w-9 rounded-xl border border-border flex items-center justify-center text-primary cursor-pointer ${sidebarHoverGlowClass}`}
              >
                <MessageCircle size={14.5} strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsSidebarCollapsed(false);
                  try { localStorage.setItem('persona_sidebar_collapsed', 'false'); } catch {}
                  setOpenSidebarSection('budget');
                }}
                title="Filters & Preferences"
                data-tooltip="Filters & Preferences"
                aria-label="Open styling filters"
                className={`atelier-tooltip atelier-btn-press liquid-glass-tool-btn h-9 w-9 rounded-xl border border-border flex items-center justify-center text-primary cursor-pointer ${sidebarHoverGlowClass}`}
              >
                <SlidersHorizontal size={14.5} strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={() => setIsAuthModalOpen(true)}
                title={user ? `Studio: ${user.displayName || 'Active'}` : guestUser ? 'Guest Account' : 'Sign In'}
                data-tooltip={user ? `Studio: ${user.displayName || 'Active'}` : guestUser ? 'Guest Account' : 'Sign In'}
                aria-label="Account"
                className={`atelier-tooltip atelier-btn-press liquid-glass-tool-btn h-9 w-9 rounded-xl border border-border flex items-center justify-center text-primary cursor-pointer mt-0.5 ${sidebarHoverGlowClass}`}
              >
                <Database size={14.5} strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={handleStudioSignOut}
                title="Sign Out"
                data-tooltip="Sign Out"
                aria-label="Sign Out"
                className={`atelier-tooltip atelier-btn-press liquid-glass-tool-btn h-9 w-9 rounded-xl flex items-center justify-center cursor-pointer transition ${
                  theme === 'dark'
                    ? 'border-[#8C2B40]/45 bg-[#6B1D2F]/22 text-[#E58A9D] hover:bg-[#6B1D2F]/35 hover:border-[#C25970]/60'
                    : 'border-[#6B1D2F]/30 bg-[#6B1D2F]/12 text-[#6B1D2F] hover:bg-[#6B1D2F]/20 hover:border-[#6B1D2F]/50'
                }`}
              >
                <LogOut size={14.5} strokeWidth={1.85} />
              </button>
            </div>
          )}

          <div className={`space-y-2 pt-2 border-t border-border/70 ${isSidebarCollapsed ? 'md:hidden' : ''}`}>
            <div className="grid grid-cols-2 gap-1.5">
              {/* Row 1: Theme | تھیم  &  Language | زبان */}
              <button
                type="button"
                onClick={() =>
                  setOpenSidebarSection((prev) => (prev === 'theme' ? null : 'theme'))
                }
                aria-expanded={openSidebarSection === 'theme'}
                className={`atelier-btn-press liquid-glass-tool-btn min-h-[46px] w-full min-w-0 px-2 py-1.5 rounded-xl border flex items-center justify-between gap-1 transition-all duration-200 cursor-pointer text-left text-foreground ${
                  openSidebarSection === 'theme' ? 'border-primary/65 shadow-[0_0_0_1px_var(--border-hover)]' : 'border-border'
                } ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="atelier-icon-well w-5 h-5 rounded-lg flex items-center justify-center text-primary shrink-0">
                    <Layers size={12.5} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[11px] font-medium leading-tight text-muted-foreground whitespace-normal break-words">Theme | تھیم</span>
                    <span className="block text-xs leading-tight font-semibold text-primary whitespace-normal break-words">
                      {theme === 'dark' ? 'Black' : 'White'}
                    </span>
                  </div>
                </div>
                {openSidebarSection === 'theme' ? (
                  <ChevronUp className="w-3 h-3 text-primary shrink-0 transition-transform duration-200" />
                ) : (
                  <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0 transition-transform duration-200" />
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setOpenSidebarSection((prev) => (prev === 'language' ? null : 'language'))
                }
                aria-expanded={openSidebarSection === 'language'}
                className={`atelier-btn-press liquid-glass-tool-btn min-h-[46px] w-full min-w-0 px-2 py-1.5 rounded-xl border flex items-center justify-between gap-1 transition-all duration-200 cursor-pointer text-left text-foreground ${
                  openSidebarSection === 'language' ? 'border-primary/65 shadow-[0_0_0_1px_var(--border-hover)]' : 'border-border'
                } ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="atelier-icon-well w-5 h-5 rounded-lg flex items-center justify-center text-primary shrink-0">
                    <MessageCircle size={12.5} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[11px] font-medium leading-tight text-muted-foreground whitespace-normal break-words">Language | زبان</span>
                    <span className="block text-xs leading-tight font-semibold text-primary whitespace-normal break-words">
                      {getLanguageDisplayName(language)}
                    </span>
                  </div>
                </div>
                {openSidebarSection === 'language' ? (
                  <ChevronUp className="w-3 h-3 text-primary shrink-0 transition-transform duration-200" />
                ) : (
                  <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0 transition-transform duration-200" />
                )}
              </button>

              {openSidebarSection === 'theme' && (
                <div className="col-span-2 min-w-0 w-full liquid-glass-subcard atelier-dropdown-enter rounded-xl border border-border p-1.5 grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'dark', label: 'Black', swatch: 'bg-[#090A0D] border-[#D6B36A]/65' },
                      { id: 'light', label: 'White', swatch: 'bg-[#FAF6F0] border-[#6B1D2F]/40' },
                    ] as const
                  ).map((item) => {
                    const isActive = theme === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setTheme(item.id);
                          triggerHaptic('light');
                        }}
                        className={`atelier-btn-press w-full min-w-0 flex items-center justify-between gap-1.5 rounded-xl border py-1.5 px-2 text-xs font-medium transition-all duration-200 cursor-pointer text-left ${
                          isActive
                            ? 'atelier-cta-sheen border-primary bg-gradient-brand text-primary-foreground shadow-sm'
                            : `border-border bg-secondary/45 text-foreground ${sidebarHoverGlowClass}`
                        }`}
                      >
                        <span className="flex items-center flex-wrap gap-1.5 min-w-0">
                          <span className={`h-3 w-3 rounded-full border shrink-0 ${item.swatch}`} />
                          <span className="whitespace-normal break-words">{item.label}</span>
                        </span>
                        {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}

              {openSidebarSection === 'language' && (
                <div className="col-span-2 min-w-0 w-full liquid-glass-subcard atelier-dropdown-enter rounded-xl border border-border p-1.5">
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
                          className={`atelier-btn-press w-full min-w-0 flex items-center justify-between gap-2 rounded-xl border py-1.5 px-2 text-xs font-medium transition-all duration-200 cursor-pointer text-left ${
                            isActive
                              ? 'atelier-cta-sheen border-primary bg-gradient-brand text-primary-foreground shadow-sm'
                              : `border-border bg-secondary/45 text-foreground ${sidebarHoverGlowClass}`
                          }`}
                        >
                          <span className="min-w-0 whitespace-normal break-words">{item.label}</span>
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
                className={`atelier-btn-press liquid-glass-tool-btn min-h-[46px] w-full min-w-0 px-2 py-1.5 rounded-xl border flex items-center justify-between gap-1 transition-all duration-200 cursor-pointer text-left text-foreground ${
                  openSidebarSection === 'gender' ? 'border-primary/65 shadow-[0_0_0_1px_var(--border-hover)]' : 'border-border'
                } ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="atelier-icon-well w-5 h-5 rounded-lg flex items-center justify-center text-primary shrink-0">
                    <User size={12.5} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[11px] font-medium leading-tight text-muted-foreground whitespace-normal break-words">Gender | جنس</span>
                    {(detectedHeaderGender || (gender && gender !== 'auto')) && (
                      <span className="block text-xs leading-tight font-semibold text-primary whitespace-normal break-words">
                        {detectedHeaderGender ||
                          (gender === 'men' ? 'Men' : gender === 'women' ? 'Women' : 'Unisex')}
                      </span>
                    )}
                  </div>
                </div>
                {openSidebarSection === 'gender' ? (
                  <ChevronUp className="w-3 h-3 text-primary shrink-0 transition-transform duration-200" />
                ) : (
                  <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0 transition-transform duration-200" />
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setOpenSidebarSection((prev) => (prev === 'age' ? null : 'age'))
                }
                aria-expanded={openSidebarSection === 'age'}
                className={`atelier-btn-press liquid-glass-tool-btn min-h-[46px] w-full min-w-0 px-2 py-1.5 rounded-xl border flex items-center justify-between gap-1 transition-all duration-200 cursor-pointer text-left text-foreground ${
                  openSidebarSection === 'age' ? 'border-primary/65 shadow-[0_0_0_1px_var(--border-hover)]' : 'border-border'
                } ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="atelier-icon-well w-5 h-5 rounded-lg flex items-center justify-center text-primary shrink-0">
                    <Sparkles size={12.5} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[11px] font-medium leading-tight text-muted-foreground whitespace-normal break-words">Age | عمر</span>
                    {(exactAgeLabel || (ageGroup && ageGroup !== 'auto')) && (
                      <span className="block text-xs leading-tight font-semibold text-primary whitespace-normal break-words">
                        {exactAgeLabel || AGE_GROUPS.find((a) => a.id === ageGroup)?.sub || ageGroup}
                      </span>
                    )}
                  </div>
                </div>
                {openSidebarSection === 'age' ? (
                  <ChevronUp className="w-3 h-3 text-primary shrink-0 transition-transform duration-200" />
                ) : (
                  <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0 transition-transform duration-200" />
                )}
              </button>

              {openSidebarSection === 'gender' && (
                <div className="col-span-2 min-w-0 w-full liquid-glass-subcard atelier-dropdown-enter rounded-xl border border-border p-1.5 grid grid-cols-1 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setGender(null);
                      setManualGender(null);
                      setDetectedHeaderGender(null);
                      triggerHaptic('light');
                    }}
                    className={`atelier-btn-press w-full min-w-0 flex items-center justify-between gap-2 rounded-xl border py-1.5 px-2 text-xs font-medium transition-all duration-200 cursor-pointer text-left ${
                      !gender || gender === 'auto'
                        ? 'border-primary/50 bg-primary/10 text-primary'
                        : `border-border bg-secondary/45 text-muted-foreground ${sidebarHoverGlowClass}`
                    }`}
                  >
                    <span className="min-w-0 whitespace-normal break-words">Clear / None</span>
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
                            setManualGender(null);
                            setDetectedHeaderGender(null);
                          } else {
                            setGender(item.id);
                            setManualGender(item.id);
                            setDetectedHeaderGender(item.headerLabel);
                          }
                          triggerHaptic('light');
                        }}
                        className={`atelier-btn-press w-full min-w-0 flex items-center justify-between gap-2 rounded-xl border py-1.5 px-2 text-xs font-medium transition-all duration-200 cursor-pointer text-left ${
                          isActive
                            ? 'atelier-cta-sheen border-primary bg-gradient-brand text-primary-foreground shadow-sm'
                            : `border-border bg-secondary/45 text-foreground ${sidebarHoverGlowClass}`
                        }`}
                      >
                        <span className="min-w-0 whitespace-normal break-words">{item.label}</span>
                        {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}

              {openSidebarSection === 'age' && (
                <div className="col-span-2 min-w-0 w-full liquid-glass-subcard atelier-dropdown-enter rounded-xl border border-border p-1.5 grid grid-cols-1 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAgeGroup(null);
                      setExactAgeLabel(null);
                      triggerHaptic('light');
                    }}
                    className={`atelier-btn-press w-full min-w-0 flex items-center justify-between gap-2 rounded-xl border py-1.5 px-2 text-xs font-medium transition-all duration-200 text-left cursor-pointer ${
                      !ageGroup || ageGroup === 'auto'
                        ? 'border-primary/50 bg-primary/10 text-primary'
                        : `border-border bg-secondary/45 text-muted-foreground ${sidebarHoverGlowClass}`
                    }`}
                  >
                    <span className="min-w-0 whitespace-normal break-words">Clear / None</span>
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
                          setExactAgeLabel(null);
                          triggerHaptic('light');
                        }}
                        className={`atelier-btn-press w-full min-w-0 flex items-center justify-between gap-2 rounded-xl border py-1.5 px-2 text-xs font-medium transition-all duration-200 text-left cursor-pointer ${
                          isActive
                            ? 'atelier-cta-sheen border-primary bg-gradient-brand text-primary-foreground shadow-sm'
                            : `border-border bg-secondary/45 text-foreground ${sidebarHoverGlowClass}`
                        }`}
                      >
                        <span className="min-w-0 whitespace-normal break-words">{age.label}</span>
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
                className={`atelier-btn-press liquid-glass-tool-btn min-h-[46px] w-full min-w-0 px-2 py-1.5 rounded-xl border flex items-center justify-between gap-1 transition-all duration-200 cursor-pointer text-left text-foreground ${
                  openSidebarSection === 'skinTone' ? 'border-primary/65 shadow-[0_0_0_1px_var(--border-hover)]' : 'border-border'
                } ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="atelier-icon-well w-5 h-5 rounded-lg flex items-center justify-center text-primary shrink-0">
                    <Palette size={12.5} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[11px] font-medium leading-tight text-muted-foreground whitespace-normal break-words">Skin Tone | رنگت</span>
                    {skinTone && skinTone !== 'auto' && (
                      <span className="block text-xs leading-tight font-semibold text-primary whitespace-normal break-words">
                        {getSkinToneLabel(skinTone)}
                      </span>
                    )}
                  </div>
                </div>
                {openSidebarSection === 'skinTone' ? (
                  <ChevronUp className="w-3 h-3 text-primary shrink-0 transition-transform duration-200" />
                ) : (
                  <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0 transition-transform duration-200" />
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setOpenSidebarSection((prev) => (prev === 'budget' ? null : 'budget'))
                }
                aria-expanded={openSidebarSection === 'budget'}
                className={`atelier-btn-press liquid-glass-tool-btn min-h-[46px] w-full min-w-0 px-2 py-1.5 rounded-xl border flex items-center justify-between gap-1 transition-all duration-200 cursor-pointer text-left text-foreground ${
                  openSidebarSection === 'budget' ? 'border-primary/65 shadow-[0_0_0_1px_var(--border-hover)]' : 'border-border'
                } ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="atelier-icon-well w-5 h-5 rounded-lg flex items-center justify-center text-primary shrink-0">
                    <DollarSign size={12.5} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[11px] font-medium leading-tight text-muted-foreground whitespace-normal break-words">Budget | بجٹ</span>
                    {budgetTier && budgetTier !== 'auto' && (
                      <span className="block text-xs leading-tight font-semibold text-primary whitespace-normal break-words">
                        {getBudgetTierLabel(budgetTier)}
                      </span>
                    )}
                  </div>
                </div>
                {openSidebarSection === 'budget' ? (
                  <ChevronUp className="w-3 h-3 text-primary shrink-0 transition-transform duration-200" />
                ) : (
                  <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0 transition-transform duration-200" />
                )}
              </button>

              {openSidebarSection === 'skinTone' && (
                <div className="col-span-2 min-w-0 w-full liquid-glass-subcard atelier-dropdown-enter rounded-xl border border-border p-1.5 grid grid-cols-1 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSkinTone(null);
                      triggerHaptic('light');
                    }}
                    className={`atelier-btn-press w-full min-w-0 flex items-center justify-between gap-2 rounded-xl border py-1.5 px-2 text-xs font-medium transition-all duration-200 text-left cursor-pointer ${
                      !skinTone || skinTone === 'auto'
                        ? 'border-primary/50 bg-primary/10 text-primary'
                        : `border-border bg-secondary/45 text-muted-foreground ${sidebarHoverGlowClass}`
                    }`}
                  >
                    <span className="min-w-0 whitespace-normal break-words">Clear / None</span>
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
                        className={`atelier-btn-press w-full min-w-0 flex items-center justify-between gap-2 rounded-xl border py-1.5 px-2 text-xs font-medium transition-all duration-200 text-left cursor-pointer ${
                          isActive
                            ? 'atelier-cta-sheen border-primary bg-gradient-brand text-primary-foreground shadow-sm'
                            : `border-border bg-secondary/45 text-foreground ${sidebarHoverGlowClass}`
                        }`}
                      >
                        <div className="flex items-center flex-wrap gap-2 min-w-0">
                          <span
                            className="h-3 w-3 rounded-full border border-white/40 shrink-0"
                            style={{ backgroundColor: tone.swatch }}
                          />
                          <span className="min-w-0 whitespace-normal break-words">{tone.label}</span>
                        </div>
                        {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}

              {openSidebarSection === 'budget' && (
                <div className="col-span-2 min-w-0 w-full liquid-glass-subcard atelier-dropdown-enter rounded-xl border border-border p-1.5 grid grid-cols-1 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setBudgetTier(null);
                      triggerHaptic('light');
                    }}
                    className={`atelier-btn-press w-full min-w-0 flex items-center justify-between gap-2 rounded-xl border py-1.5 px-2 text-xs font-medium transition-all duration-200 text-left cursor-pointer ${
                      !budgetTier || budgetTier === 'auto'
                        ? 'border-primary/50 bg-primary/10 text-primary'
                        : `border-border bg-secondary/45 text-muted-foreground ${sidebarHoverGlowClass}`
                    }`}
                  >
                    <span className="min-w-0 whitespace-normal break-words">Clear / None</span>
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
                        className={`atelier-btn-press w-full min-w-0 flex items-center justify-between gap-2 rounded-xl border py-1.5 px-2 text-xs font-medium transition-all duration-200 text-left cursor-pointer ${
                          isActive
                            ? 'atelier-cta-sheen border-primary bg-gradient-brand text-primary-foreground shadow-sm'
                            : `border-border bg-secondary/45 text-foreground ${sidebarHoverGlowClass}`
                        }`}
                      >
                        <span className="min-w-0 leading-snug whitespace-normal break-words">{tier.label}</span>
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
                className={`atelier-btn-press liquid-glass-tool-btn min-h-[46px] w-full min-w-0 px-2 py-1.5 rounded-xl border flex items-center justify-between gap-1 transition-all duration-200 cursor-pointer text-left text-foreground ${
                  openSidebarSection === 'style' ? 'border-primary/65 shadow-[0_0_0_1px_var(--border-hover)]' : 'border-border'
                } ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="atelier-icon-well w-5 h-5 rounded-lg flex items-center justify-center text-primary shrink-0">
                    <Shirt size={12.5} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[11px] font-medium leading-tight text-muted-foreground whitespace-normal break-words">Style | انداز</span>
                    {styleSelection && styleSelection !== 'auto' && (
                      <span className="block text-xs leading-tight font-semibold text-primary whitespace-normal break-words">
                        {getStyleSelectionLabel(styleSelection)}
                      </span>
                    )}
                  </div>
                </div>
                {openSidebarSection === 'style' ? (
                  <ChevronUp className="w-3 h-3 text-primary shrink-0 transition-transform duration-200" />
                ) : (
                  <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0 transition-transform duration-200" />
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setOpenSidebarSection((prev) => (prev === 'season' ? null : 'season'))
                }
                aria-expanded={openSidebarSection === 'season'}
                className={`atelier-btn-press liquid-glass-tool-btn min-h-[46px] w-full min-w-0 px-2 py-1.5 rounded-xl border flex items-center justify-between gap-1 transition-all duration-200 cursor-pointer text-left text-foreground ${
                  openSidebarSection === 'season' ? 'border-primary/65 shadow-[0_0_0_1px_var(--border-hover)]' : 'border-border'
                } ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="atelier-icon-well w-5 h-5 rounded-lg flex items-center justify-center text-primary shrink-0">
                    <StudioIcon name={getSeasonMeta(season).iconKey} size={12.5} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[11px] font-medium leading-tight text-muted-foreground whitespace-normal break-words">Season | موسم</span>
                    {season && season !== 'auto' && (
                      <span className="block text-xs leading-tight font-semibold text-primary whitespace-normal break-words">
                        {getSeasonMeta(season).label}
                      </span>
                    )}
                  </div>
                </div>
                {openSidebarSection === 'season' ? (
                  <ChevronUp className="w-3 h-3 text-primary shrink-0 transition-transform duration-200" />
                ) : (
                  <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0 transition-transform duration-200" />
                )}
              </button>

              {openSidebarSection === 'style' && (
                <div className="col-span-2 min-w-0 w-full liquid-glass-subcard atelier-dropdown-enter rounded-xl border border-border p-1.5 grid grid-cols-1 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setStyleSelection(null);
                      triggerHaptic('light');
                    }}
                    className={`atelier-btn-press w-full min-w-0 flex items-center justify-between gap-2 rounded-xl border py-1.5 px-2 text-xs font-medium transition-all duration-200 text-left cursor-pointer ${
                      !styleSelection || styleSelection === 'auto'
                        ? 'border-primary/50 bg-primary/10 text-primary'
                        : `border-border bg-secondary/45 text-muted-foreground ${sidebarHoverGlowClass}`
                    }`}
                  >
                    <span className="min-w-0 whitespace-normal break-words">Clear / None</span>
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
                        className={`atelier-btn-press w-full min-w-0 flex items-center justify-between gap-2 rounded-xl border py-1.5 px-2 text-xs font-medium transition-all duration-200 text-left cursor-pointer ${
                          isActive
                            ? 'atelier-cta-sheen border-primary bg-gradient-brand text-primary-foreground shadow-sm'
                            : `border-border bg-secondary/45 text-foreground ${sidebarHoverGlowClass}`
                        }`}
                      >
                        <div className="flex items-center flex-wrap gap-2 min-w-0">
                          <StudioIcon name={pref.iconKey} size={13} strokeWidth={1.75} />
                          <span className="min-w-0 whitespace-normal break-words">{pref.label}</span>
                        </div>
                        {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}

              {openSidebarSection === 'season' && (
                <div className="col-span-2 min-w-0 w-full liquid-glass-subcard atelier-dropdown-enter rounded-xl border border-border p-1.5 grid grid-cols-1 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSeason(null);
                      triggerHaptic('light');
                    }}
                    className={`atelier-btn-press w-full min-w-0 flex items-center justify-between gap-2 rounded-xl border py-1.5 px-2 text-xs font-medium transition-all duration-200 text-left cursor-pointer ${
                      !season || season === 'auto'
                        ? 'border-primary/50 bg-primary/10 text-primary'
                        : `border-border bg-secondary/45 text-muted-foreground ${sidebarHoverGlowClass}`
                    }`}
                  >
                    <span className="min-w-0 whitespace-normal break-words">Clear / None</span>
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
                        className={`atelier-btn-press w-full min-w-0 flex items-center justify-between gap-2 rounded-xl border py-1.5 px-2 text-xs font-medium transition-all duration-200 text-left cursor-pointer ${
                          isActive
                            ? 'atelier-cta-sheen border-primary bg-gradient-brand text-primary-foreground shadow-sm'
                            : `border-border bg-secondary/45 text-foreground ${sidebarHoverGlowClass}`
                        }`}
                      >
                        <div className="flex items-center flex-wrap gap-2 min-w-0">
                          <StudioIcon name={s.iconKey} size={13} strokeWidth={1.75} />
                          <span className="min-w-0 whitespace-normal break-words">{s.label}</span>
                        </div>
                        {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 3. Bottom Account & Sign Out Row (Compact 2-Column Cards) */}
            <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-border/70">
              <button
                type="button"
                onClick={() => {
                  setIsMobileSidebarOpen(false);
                  setIsAuthModalOpen(true);
                }}
                className={`atelier-btn-press liquid-glass-tool-btn min-h-[44px] w-full px-2 py-1.5 rounded-xl border border-border flex items-center justify-between gap-1.5 transition-all duration-200 cursor-pointer text-left text-foreground ${sidebarHoverGlowClass}`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="atelier-icon-well w-6 h-6 rounded-lg flex items-center justify-center shrink-0">
                    <Database
                      size={13.5}
                      strokeWidth={1.75}
                      className="text-primary"
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[10.5px] font-medium leading-tight text-muted-foreground truncate">
                      {user
                        ? `Studio: ${user.displayName?.split(' ')[0] || 'Active'}`
                        : guestUser
                        ? `Guest: ${guestUser.displayName.split(' ')[0]}`
                        : 'Studio Account'}
                    </span>
                    <span className="flex items-center gap-1.5 text-sm leading-tight font-semibold text-foreground">
                      {isAuthenticated && (
                        <span className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
                      )}
                      <span>{user ? 'Active' : guestUser ? 'Guest' : 'Sign In'}</span>
                    </span>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={handleStudioSignOut}
                className={`atelier-btn-press liquid-glass-tool-btn min-h-[44px] w-full px-2 py-1.5 rounded-xl border flex items-center justify-between gap-1.5 transition-all duration-200 cursor-pointer text-left ${
                  theme === 'dark'
                    ? 'border-[#8C2B40]/42 bg-[#6B1D2F]/18 text-[#F5D6DD] hover:bg-[#6B1D2F]/28 hover:border-[#C25970]/55'
                    : 'border-[#6B1D2F]/26 bg-[#6B1D2F]/10 text-[#6B1D2F] hover:bg-[#6B1D2F]/16 hover:border-[#6B1D2F]/45'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border border-current/25 bg-current/[0.08]">
                    <LogOut size={13} strokeWidth={1.85} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[11.5px] font-semibold leading-tight truncate">
                      Sign Out
                    </span>
                    <span className="block text-[10px] leading-tight opacity-75 truncate">
                      Exit Studio
                    </span>
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Studio Canvas — Spacious Luxury Glass Workspace Matching Reference Layout */}
      <main className="relative z-10 flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-hidden">
        {/* Compact Mobile-Only Drawer Trigger */}
        <button
          type="button"
          onClick={() => setIsMobileSidebarOpen(true)}
          className="liquid-glass-pill fixed top-3 right-3 z-30 md:hidden rounded-xl border border-border h-9 w-9 text-foreground hover:text-primary flex items-center justify-center cursor-pointer shadow-lg"
          aria-label="Open Studio Drawer"
        >
          <SlidersHorizontal size={15} className="text-primary" />
        </button>

        {/* Simplified Top Header Bar — Shown ONLY when chat is empty (messages.length === 0) */}
        {messages.length === 0 && (
          <div className="shrink-0 z-20 px-3 sm:px-5 lg:px-6 pt-2.5 md:pt-3">
            <header className="liquid-glass-navbar flex w-full max-w-none items-center justify-start gap-2.5 rounded-2xl border px-3.5 py-2 sm:px-5">
              <BrandMonogram
                className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 flex items-center justify-center"
                svgClassName="w-8 h-8 sm:w-9 sm:h-9 drop-shadow-sm"
              />
              <span className="font-display text-lg sm:text-[21px] font-bold tracking-tight whitespace-nowrap text-foreground">
                Persona
                <span className={theme === 'light' ? 'text-[#6B1D2F]' : 'text-[#D6B36A]'}>
                  Groom
                </span>{' '}
                <span className="text-foreground/90 font-semibold">AI</span>
              </span>
            </header>
          </div>
        )}

        {/* Non-intrusive Toast Alert */}
        {toastMessage && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 rounded-full liquid-glass-navbar border border-primary/40 px-4 py-2 text-sm font-medium shadow-2xl flex items-center gap-2 text-foreground">
            <Info size={16} className="text-primary shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Chat / Consultation Scroll Stream */}
        <div className="flex-1 min-h-0 overflow-y-auto scroll-smooth w-full max-w-none px-3 sm:px-5 lg:px-6 pb-4 pt-3.5 md:pt-4">
          <div className="w-full max-w-none space-y-5">
            {/* Editorial Welcome Strip + Prominent Pakistani Couture Outfit Cards — Shown ONLY on New Empty Chats */}
            {messages.length === 0 && (
              <div className="animate-fade-in-up space-y-4">
                {/* Editorial Welcome Strip Matching Reference Images 3 & 4 */}
                <div
                  className={`flex flex-col md:flex-row md:items-end justify-between gap-3 px-1 ${
                    isUrdu ? 'font-urdu text-right' : ''
                  }`}
                  dir={isUrdu ? 'rtl' : 'ltr'}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <span
                      aria-hidden="true"
                      className={`mt-1 hidden sm:block w-[2.5px] h-8 rounded-full shrink-0 ${
                        theme === 'light'
                          ? 'bg-gradient-to-b from-[#C9A55A] to-[#6B1D2F]'
                          : 'bg-gradient-to-b from-[#E8CD8E] to-[#9E3B52]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        <p className={`text-sm text-muted-foreground max-w-2xl ${isUrdu ? 'leading-[2]' : 'leading-relaxed'}`}>
                          {t.welcomeDesc}
                        </p>
                        {/* Golden Editorial Flourish Stroke */}
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 180 14"
                          className="h-2.5 w-32 sm:w-40 shrink-0 opacity-90"
                          fill="none"
                        >
                          <path
                            d="M2 10.5 C46 3.5, 118 2.5, 178 8.5"
                            stroke="#C9A55A"
                            strokeWidth="2.1"
                            strokeLinecap="round"
                          />
                        </svg>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Conversation Stream (capped to latest 40 messages in DOM for mobile RAM stability) */}
            {messages.slice(-40).map((msg, visibleIdx, visibleSlice) => {
              const prevUserPromptForMsg = (() => {
                for (let p = visibleIdx - 1; p >= 0; p--) {
                  if (visibleSlice[p]?.role === 'user' && visibleSlice[p]?.text) {
                    return visibleSlice[p].text!;
                  }
                }
                return '';
              })();
              if (msg.role === 'user') {
                const userPhotos = msg.images && msg.images.length > 0 ? msg.images : msg.image ? [msg.image] : [];
                const isMsgRtl = /[\u0600-\u06FF]/.test(msg.text || '');
                return (
                  <div key={msg.id} className="flex justify-end animate-msg-appear pl-4 sm:pl-12">
                    <div
                      dir={isMsgRtl ? 'rtl' : 'ltr'}
                      className={`liquid-glass-bubble-user w-fit max-w-[88%] sm:max-w-[75%] ml-auto break-words rounded-[24px] rounded-br-sm border border-primary/35 px-4 sm:px-5 py-3.5 text-sm text-primary-foreground shadow-[0_14px_34px_-16px_var(--primary-glow)] ${
                        isMsgRtl ? 'font-urdu text-right leading-[2.15]' : 'leading-[1.7]'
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
                                className={`${userPhotos.length === 1 ? 'max-h-60 object-top' : 'h-32 sm:h-36 object-top'} w-full object-cover transition duration-300 group-hover:scale-103`}
                              />
                              <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition duration-200 flex items-center justify-center">
                                <span className="rounded-full bg-black/70 px-3 py-1 text-xs font-semibold text-white flex items-center gap-1 backdrop-blur-md">
                                  <Maximize2 size={12} /> View
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      <p className="font-medium whitespace-pre-wrap">{msg.text}</p>
                      {msg.timestamp && (
                        <span className="block mt-1.5 text-[11px] font-medium opacity-75 text-right font-sans tabular-nums tracking-wide">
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
                    className="liquid-glass-card animate-fade-in-up motion-reduce:animate-none w-full max-w-full min-w-0 break-words rounded-3xl rounded-tl-md border border-border p-5 space-y-3"
                  >
                    <div className="flex items-start gap-3">
                      <div className="atelier-icon-well flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-primary">
                        <AlertTriangle size={18} />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <p className="text-sm font-bold uppercase tracking-wider text-primary">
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
                      {msg.failedPrompt === '__PHOTO_MEMORY_ANALYZE__' && msg.image ? (
                        <button
                          type="button"
                          onClick={() =>
                            analyzeUploadedPhotoSilently(msg.image!, {
                              retryBotMsgId: msg.id,
                              skipUserEcho: true,
                            })
                          }
                          disabled={isConsulting}
                          className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
                        >
                          <RefreshCw size={14} />
                          <span>Retry</span>
                        </button>
                      ) : msg.failedPrompt === '__LIVE_CAMERA_ANALYZE__' && msg.image ? (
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

              // Direct Photo Edit Before / After Result Card (standalone edit requests only)
              if (msg.photoEditComparison && !msg.autoEditPayload) {
                const { beforeUrl, afterUrl, editNote } = msg.photoEditComparison;
                const editLabel =
                  language === 'ur' ? 'AI ایڈٹ شدہ تصویر' : 'AI-edited preview';
                return (
                  <div
                    key={msg.id}
                    className="liquid-glass-card animate-fade-in-up motion-reduce:animate-none w-full max-w-full min-w-0 rounded-3xl rounded-tl-md border border-border p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-[0.12em] text-primary">
                        {editLabel}
                      </span>
                      <a
                        href={afterUrl}
                        download="personagroom-edited-look.png"
                        className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary hover:bg-primary/20 transition"
                      >
                        <Download size={13} />
                        <span>{language === 'ur' ? 'ڈاؤنلوڈ' : 'Download'}</span>
                      </a>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          {language === 'ur' ? 'پہلے (Before)' : 'Before'}
                        </span>
                        <img
                          src={beforeUrl}
                          alt="Original photo before edit"
                          className="w-full h-64 sm:h-72 rounded-2xl object-cover object-top border border-border"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                          {language === 'ur' ? 'بعد میں (After)' : 'After'}
                        </span>
                        <img
                          src={afterUrl}
                          alt="AI-edited preview"
                          className="w-full h-64 sm:h-72 rounded-2xl object-cover object-top border border-primary/40"
                        />
                      </div>
                    </div>
                    {editNote && (
                      <p className="text-xs text-muted-foreground">{editNote}</p>
                    )}
                    {Array.isArray(msg.photoEditComparison.feedbackBullets) &&
                      msg.photoEditComparison.feedbackBullets.length > 0 && (
                        <div className="rounded-xl border border-border/70 bg-secondary/35 px-3 py-2 space-y-1">
                          {(msg.photoEditComparison.faceAnalysis?.gender ||
                            msg.photoEditComparison.faceAnalysis?.faceShape) && (
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                              {[
                                msg.photoEditComparison.faceAnalysis.gender,
                                msg.photoEditComparison.faceAnalysis.faceShape
                                  ? `${msg.photoEditComparison.faceAnalysis.faceShape} face`
                                  : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                          <ul className="list-disc pl-4 space-y-0.5 text-xs text-foreground/90 leading-snug">
                            {msg.photoEditComparison.feedbackBullets.slice(0, 3).map((tip, tIdx) => (
                              <li key={tIdx}>{tip}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                  </div>
                );
              }

              // Honest Photo Edit Error Card + Retry (standalone edit requests only)
              if (msg.photoEditError && !msg.autoEditPayload) {
                return (
                  <div
                    key={msg.id}
                    className="liquid-glass-card animate-fade-in-up motion-reduce:animate-none w-full max-w-full min-w-0 rounded-3xl rounded-tl-md border border-border p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <p className="text-xs font-mono text-foreground/90 break-words min-w-0 flex-1">
                      {msg.photoEditError}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        handleEditPhotoRequest(
                          msg.failedEditInstruction || 'Natural lighting enhancement and clean grooming',
                          { retryMsgId: msg.id }
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 transition cursor-pointer shrink-0"
                    >
                      <RefreshCw size={13} />
                      <span>Retry</span>
                    </button>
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
                    <div className="liquid-glass-subcard rounded-2xl border border-border p-3.5 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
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
                            className="liquid-glass-pill inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-sm text-foreground hover:border-primary/50 hover:text-primary transition"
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
                    <div className="liquid-glass-subcard rounded-2xl border border-border p-3.5 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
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
                            className="liquid-glass-pill inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-sm text-foreground hover:border-primary/50 hover:text-primary transition"
                          >
                            <MapPin size={10} className="shrink-0 text-primary" />
                            <span className="truncate max-w-[210px]">{mp.title}</span>
                            <ExternalLink size={10} className="shrink-0 opacity-70" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                </>
              );

              const parsedLookOptions = parseMultiOptionLooks(stripAgentStateTags(advice.intro), advice);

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
                          className="liquid-glass-pill atelier-btn-press flex items-center gap-2 rounded-xl border border-border pr-2.5 pl-1.5 py-1.5 text-left hover:border-primary/50 transition cursor-pointer"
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
                  .replace(/\s*\btotal\b\.?$/i, '')
                  .replace(/^(?:Rs\.?\s*)+(?:(~\s*)?Rs\.?\s*)+/i, (_, tilde) => (tilde ? '~Rs. ' : 'Rs. '))
                  .replace(/~\s*Rs\.?\s*/gi, '~Rs. ')
                  .trim();
                if (cleaned && !/^(?:~?\s*)?(?:Rs\.?|PKR)/i.test(cleaned)) {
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
                  <div className="inline-flex flex-wrap items-center gap-1.5 shrink-0">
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
                        className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-full border border-border/70 bg-secondary/60 hover:bg-secondary px-2 py-0.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition cursor-pointer"
                        title={`Voice: currently ${activeBadgeGender === 'male' ? 'Male (Puck / Asad)' : 'Female (Aoede / Uzma)'}. Click to switch.`}
                      >
                        <span>{activeBadgeGender === 'male' ? '👨 Male' : '👩 Female'}</span>
                      </button>
                    )}
                  </div>
                );
              };

              const renderLiveWeatherPill = () => {
                const lw =
                  advice.liveWeather &&
                  advice.liveWeather.source !== 'climate_fallback' &&
                  typeof advice.liveWeather.tempC === 'number'
                    ? advice.liveWeather
                    : currentLiveWeather &&
                      currentLiveWeather.source !== 'climate_fallback' &&
                      typeof currentLiveWeather.tempC === 'number'
                    ? currentLiveWeather
                    : null;
                if (!lw || !lw.area) return null;
                return (
                  <span className="liquid-glass-pill inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-sm font-semibold text-foreground">
                    <MapPin size={11} className="shrink-0 text-primary" />
                    <span>
                      {lw.area}
                      {` • ${lw.tempC}°C`} ({lw.condition})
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
                            <div className="liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-sm font-semibold text-foreground">
                              <Sparkles size={14} className="text-primary shrink-0" />
                              <span>{cardCopy.ageLabel}</span>
                              <span className="font-medium text-foreground">{rawAge}</span>
                            </div>
                          )}
                          {toneLabel && (
                            <div className="liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-sm font-semibold text-foreground">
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
                    <div className="liquid-glass-subcard rounded-2xl border border-border p-4 space-y-2">
                      <div className="flex items-center gap-1.5 text-sm font-bold text-primary">
                        <CheckCircle2 size={16} strokeWidth={2} />
                        <span>{cardCopy.auditSec2}</span>
                      </div>
                      <ul className="space-y-2 text-sm text-foreground">
                        {finalGreat.slice(0, 3).map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                            <span className="leading-[1.85]">{item}</span>
                          </li>
                        ))}
                      </ul>
                      {cleanHoldback.length > 0 && (
                        <div className="mt-2.5 pt-2 border-t border-border/60 space-y-1.5">
                          <span className="text-sm font-bold text-primary flex items-center gap-1">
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
                    <div className="liquid-glass-subcard rounded-2xl border border-border p-4 space-y-2.5">
                      <div className="flex items-center gap-1.5 text-sm font-bold text-primary">
                        <Scissors size={16} strokeWidth={2} />
                        <span>{cardCopy.auditSec3}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {finalGrooming.map((tip, idx) => (
                          <div
                            key={idx}
                            className="flex items-start gap-2 text-sm text-foreground bg-secondary/45 p-3 rounded-xl border border-border/60"
                          >
                            <span className="text-primary font-bold shrink-0 mt-0.5">•</span>
                            <span className="leading-[1.85]">{tip}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* SECTION 4: Outfit Upgrades & Darzi Fit Tips */}
                    <div className="liquid-glass-subcard rounded-2xl border border-border p-4 space-y-2.5">
                      <div className="flex items-center gap-1.5 text-sm font-bold text-primary">
                        <Shirt size={16} strokeWidth={2} />
                        <span>{cardCopy.auditSec4}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {finalOutfitDarzi.map((tip, idx) => (
                          <div
                            key={idx}
                            className="flex items-start gap-2 text-sm text-foreground bg-secondary/45 p-3 rounded-xl border border-border/60"
                          >
                            <span className="text-primary font-bold shrink-0 mt-0.5">•</span>
                            <span className="leading-[1.85]">{tip}</span>
                          </div>
                        ))}
                      </div>
                      {cleanBlueprint && cleanBlueprint.trim() && cleanBlueprint !== 'Status: Empty' && cleanBlueprint !== 'empty' && (
                        <div className="rounded-xl border border-border bg-secondary/45 p-3.5 space-y-1 mt-1">
                          <span className="text-sm font-bold text-primary flex items-center gap-1.5">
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
                  <div className="liquid-glass-subcard w-full max-w-full min-w-0 rounded-2xl border border-border p-4 space-y-2.5 overflow-hidden">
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
                  <div className="space-y-3.5 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-primary">
                        <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                        <span>{cardCopy.bestOptions} ({options.length})</span>
                      </span>
                    </div>

                    {/* ALL Requested Outfit Cards Shown With Reference-Matched Editorial Framing & Clean Metadata */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch">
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

                        const cardKey = `${msgKey}-${idx}`;
                        const isCardDetailsOpen = Boolean(expandedCardDetailsByKey[cardKey]);

                        const whySuitsText = [opt.vibeSummary, opt.colorAndSkinTone]
                          .filter(Boolean)
                          .slice(0, 1)
                          .join(' · ');

                        const clothingDetails = [opt.outfitCutAndSilhouette, opt.seasonAndFabric]
                          .filter(Boolean)
                          .join(' · ');

                        const shoesAndAcc = [opt.footwearAndSocks, opt.accessoriesAndHardware]
                          .filter(Boolean)
                          .join(' · ');

                        const extraDetails = [
                          opt.darziPrecision ? `Darzi: ${opt.darziPrecision}` : '',
                          opt.hairStyling ? `Hair: ${opt.hairStyling}` : '',
                          opt.groomingOrMakeup ? `Grooming: ${opt.groomingOrMakeup}` : '',
                          opt.fragranceLayering ? `Scent: ${opt.fragranceLayering}` : '',
                        ].filter(Boolean);

                        const cutChip =
                          (opt.outfitCutAndSilhouette || '').split(/[,.·—]/)[0]?.trim().slice(0, 22) ||
                          'Couture Cut';
                        const fabricChip =
                          (opt.seasonAndFabric || '').split(/[,.·—]/)[0]?.trim().slice(0, 22) ||
                          'Fine Fabric';
                        const moodChip =
                          (advice.detectedContext?.occasion || '').split(/[,.·/]/)[0]?.trim().slice(0, 20) ||
                          'Tailored Look';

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
                            className={`relative w-full max-w-full min-w-0 break-words overflow-hidden rounded-[24px] border p-4 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer flex flex-col justify-between gap-3 h-full ${
                              isActive
                                ? 'liquid-glass-card atelier-top-glint border-primary/70 ring-1 ring-primary/30 shadow-[0_22px_48px_-20px_var(--primary-glow)]'
                                : 'liquid-glass-subcard border-border/80 hover:border-primary/50 hover:-translate-y-0.5 hover:shadow-[0_18px_36px_-20px_var(--primary-glow)]'
                            }`}
                          >
                            <div className="space-y-3">
                              <OutfitVisualCardImage
                                compact
                                language={cardLang}
                                spec={{
                                  title: opt.title,
                                  garment: opt.outfitCutAndSilhouette,
                                  bottom: opt.outfitCutAndSilhouette,
                                  fabric: opt.seasonAndFabric,
                                  colorName: opt.colorAndSkinTone,
                                  primaryColorHex: opt.colorHexes?.[0] || advice.colorHexes?.[0],
                                  secondaryColorHex: opt.colorHexes?.[1] || advice.colorHexes?.[1],
                                  footwear: opt.footwearAndSocks,
                                  accessories: [opt.accessoriesAndHardware, opt.fragranceLayering]
                                    .filter(Boolean)
                                    .join(', '),
                                  occasion: advice.detectedContext?.occasion,
                                  gender: resolveAdviceGender(advice),
                                  searchQuery: opt.searchQuery,
                                  seedKey: `${msgKey}-${idx}-${opt.title.slice(0, 18)}`,
                                  pregeneratedImageUrl: opt.imageUrl,
                                  pregeneratedImageSource: opt.imageSource,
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

                              {/* 1. Outfit Name + Prominent Tabular PKR Price */}
                              <div className="space-y-0.5 pt-0.5">
                                <h4 className="font-display text-lg sm:text-[19px] font-bold tracking-tight text-foreground leading-snug">
                                  {opt.title}
                                </h4>
                                {opt.estimatedBudgetPkr && (
                                  <p
                                    className={`text-sm sm:text-[15.5px] font-bold tabular-nums tracking-tight ${
                                      theme === 'light' ? 'text-[#6B1D2F]' : 'text-[#DFC07A]'
                                    }`}
                                  >
                                    {formatPakistaniBudgetLabel(opt.estimatedBudgetPkr)}
                                  </p>
                                )}
                              </div>

                              {/* Clean 3-Item Hairline Metadata Row (Matching Reference Image 4) */}
                              <div className="grid grid-cols-3 divide-x divide-border/70 border-y border-border/60 py-2 text-[11.5px] text-muted-foreground">
                                <div className="flex items-center justify-center gap-1 px-1 min-w-0">
                                  <Shirt size={12} className="text-primary shrink-0" />
                                  <span className="truncate font-medium text-foreground/85">{cutChip}</span>
                                </div>
                                <div className="flex items-center justify-center gap-1 px-1 min-w-0">
                                  <Feather size={12} className="text-primary shrink-0" />
                                  <span className="truncate font-medium text-foreground/85">{fabricChip}</span>
                                </div>
                                <div className="flex items-center justify-center gap-1 px-1 min-w-0">
                                  <Sparkles size={12} className="text-primary shrink-0" />
                                  <span className="truncate font-medium text-foreground/85">{moodChip}</span>
                                </div>
                              </div>

                              {/* 2. Concise Styling & Footwear Notes */}
                              <div className="space-y-2 text-[13px] leading-relaxed">
                                {whySuitsText && (
                                  <p className="text-muted-foreground">
                                    {whySuitsText}
                                  </p>
                                )}
                                {clothingDetails && (
                                  <p className="text-foreground/92">
                                    <span className="font-semibold text-primary">{cardCopy.cardOutfitLabel}: </span>
                                    {clothingDetails}
                                  </p>
                                )}
                                {shoesAndAcc && (
                                  <p className="text-foreground/92">
                                    <span className="font-semibold text-primary">{cardCopy.cardShoesLabel}: </span>
                                    {shoesAndAcc}
                                  </p>
                                )}
                              </div>

                              {/* Collapsible Darzi & Grooming Details */}
                              {extraDetails.length > 0 && isCardDetailsOpen && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="rounded-xl border border-border/70 bg-secondary/45 p-3 space-y-1.5 text-xs text-foreground/90 leading-relaxed"
                                >
                                  {extraDetails.map((line, eIdx) => (
                                    <p key={eIdx}>{line}</p>
                                  ))}
                                </div>
                              )}
                            </div>

                            {/* 5. Swatches, Market & Save / View Details Action Bar */}
                            <div className="space-y-2.5 pt-2.5 border-t border-border/50">
                              {dotHexes.length > 0 && (
                                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                  <span className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                                    {cardCopy.colors}
                                  </span>
                                  {dotHexes.slice(0, 4).map((hex, hIdx) => {
                                    const matchedName =
                                      colorNamesByHex[hex.toUpperCase()] || optSwatches[hIdx]?.name;
                                    return (
                                      <span
                                        key={hIdx}
                                        title={matchedName ? `${matchedName} (${hex})` : hex}
                                        className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-foreground/90"
                                      >
                                        <span
                                          className="h-2.5 w-2.5 rounded-full ring-1 ring-border/80 shrink-0"
                                          style={{ backgroundColor: hex }}
                                        />
                                        {matchedName && (
                                          <span className="max-w-[85px] truncate">{matchedName}</span>
                                        )}
                                      </span>
                                    );
                                  })}
                                </div>
                              )}

                              {opt.whereToBuy && (
                                <p className="text-xs text-muted-foreground flex items-center gap-1.5 min-w-0">
                                  <ShoppingBag size={12} className="text-primary shrink-0" />
                                  <span className="truncate">{opt.whereToBuy}</span>
                                </p>
                              )}

                              <div
                                className="flex flex-wrap items-center justify-between gap-2 pt-0.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {extraDetails.length > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedCardDetailsByKey((prev) => ({
                                        ...prev,
                                        [cardKey]: !prev[cardKey],
                                      }))
                                    }
                                    className="atelier-btn-press liquid-glass-pill inline-flex items-center gap-1 rounded-full border border-border px-3.5 py-1.5 text-xs font-semibold text-foreground hover:border-primary/45 hover:text-primary transition cursor-pointer"
                                  >
                                    <span>
                                      {isCardDetailsOpen
                                        ? cardLang === 'ur'
                                          ? 'کم تفصیل'
                                          : cardLang === 'roman'
                                          ? 'Kam Tafseel'
                                          : 'Hide Details'
                                        : cardLang === 'ur'
                                        ? 'تفصیل دیکھیں'
                                        : cardLang === 'roman'
                                        ? 'Tafseel Dekhein'
                                        : 'View Details'}
                                    </span>
                                    {isCardDetailsOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                                  </button>
                                ) : (
                                  <span />
                                )}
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
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
                            className={`liquid-glass-subcard w-full max-w-full min-w-0 break-words rounded-2xl border p-3.5 space-y-3 flex flex-col justify-between transition cursor-pointer ${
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
                                      <span className="text-sm font-semibold text-foreground tabular-nums">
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
                                      className="liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-border/75 px-2.5 py-0.5 text-xs font-medium text-foreground"
                                    >
                                      <span
                                        className="h-2.5 w-2.5 rounded-full border border-white/40 shrink-0"
                                        style={{ backgroundColor: sw.hex }}
                                      />
                                      <span>{sw.name}</span>
                                    </span>
                                  ))}
                                </div>
                              )}

                              {/* Why It Works & How to Use/Wear */}
                              <div className="space-y-1.5 text-[13px] text-foreground/95 leading-relaxed">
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
                                <div className="rounded-xl border border-border/65 bg-secondary/45 px-3 py-2 text-xs flex items-start gap-1.5">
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
                              className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-border/45"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <a
                                href={googlePhotoUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="atelier-btn-press liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs font-semibold text-foreground hover:border-primary/50 hover:text-primary transition"
                              >
                                <Search size={11} className="text-primary" />
                                <span>{cardCopy.viewPhotos}</span>
                                <ExternalLink size={10} className="opacity-70" />
                              </a>
                              <a
                                href={googleMapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="atelier-btn-press liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs font-semibold text-foreground hover:border-primary/50 hover:text-primary transition"
                              >
                                <MapPin size={11} className="text-primary" />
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

              const renderSlimCompactFooter = (actionAdvice: StylingAdvice) => {
                const actionSaved = isLookSaved(actionAdvice);
                const isMoreToolsOpen = Boolean(expandedMoreToolsByMsgId[activeMsgKey]);
                const isNoteOpen = Boolean(feedbackExpandedByMsgId[activeMsgKey]);
                const existingRating = ratings.find((r) => String(r.messageId) === String(msg.id));
                const currentSentiment: 'up' | 'down' | null =
                  existingRating?.sentiment === 'positive'
                    ? 'up'
                    : existingRating?.sentiment === 'negative'
                    ? 'down'
                    : null;
                const currentNote = feedbackNoteByMsgId[activeMsgKey] ?? existingRating?.comment ?? '';
                const isGroomingContext =
                  advice.uiState?.topicType === 'grooming' ||
                  advice.category === 'grooming' ||
                  advice.detectedIntent === 'grooming_skincare_hair';
                const nearbyLabel =
                  language === 'ur'
                    ? 'قریبی دکان'
                    : language === 'en'
                    ? 'Nearby Shops'
                    : 'Qareebi Dukaan';
                const toolsLabel =
                  language === 'ur'
                    ? 'مزید ٹولز'
                    : 'More Tools';
                const notePlaceholder =
                  language === 'ur'
                    ? 'مختصر نوٹ لکھیں (اختیاری)...'
                    : language === 'en'
                    ? 'Optional short note...'
                    : 'Short note (optional)...';

                return (
                  <div className="pt-2.5 border-t border-border/50 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {/* Left: Qareebi Dukaan + collapsed Mazeed Tools */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setUserRequestedShopsByMsgId((prev) => ({
                              ...prev,
                              [activeMsgKey]: true,
                            }));
                            void handleFindPlacesForAdvice(actionAdvice, msg.id);
                          }}
                          disabled={findingPlacesMsgId === msg.id}
                          className="atelier-btn-press liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs font-semibold text-foreground hover:border-primary/50 hover:text-primary transition disabled:opacity-50 cursor-pointer"
                        >
                          <MapPin
                            size={12}
                            className={findingPlacesMsgId === msg.id ? 'animate-spin text-primary' : 'text-primary'}
                          />
                          <span>{findingPlacesMsgId === msg.id ? cardCopy.finding : nearbyLabel}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedMoreToolsByMsgId((prev) => ({
                              ...prev,
                              [activeMsgKey]: !prev[activeMsgKey],
                            }))
                          }
                          className={`atelier-btn-press liquid-glass-pill inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                            isMoreToolsOpen
                              ? 'border-primary/50 text-primary'
                              : 'border-border text-muted-foreground hover:text-foreground hover:border-primary/40'
                          }`}
                        >
                          <span>{toolsLabel}</span>
                          {isMoreToolsOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                        </button>
                      </div>

                      {/* Right: Slim Feedback bar (Helpful / Adjust + optional Note toggle) */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickFeedback({
                              messageId: msg.id,
                              sentiment: currentSentiment === 'up' ? null : 'up',
                              correction: currentNote.trim(),
                              advice: actionAdvice,
                            })
                          }
                          className={`atelier-btn-press inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                            currentSentiment === 'up'
                              ? 'border-primary bg-primary/18 text-primary'
                              : 'border-border text-muted-foreground hover:text-foreground hover:border-primary/40'
                          }`}
                        >
                          <ThumbsUp size={11} />
                          <span>Helpful</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const nextSent = currentSentiment === 'down' ? null : 'down';
                            handleQuickFeedback({
                              messageId: msg.id,
                              sentiment: nextSent,
                              correction: currentNote.trim(),
                              advice: actionAdvice,
                            });
                            if (nextSent === 'down') {
                              setFeedbackExpandedByMsgId((prev) => ({ ...prev, [activeMsgKey]: true }));
                            }
                          }}
                          className={`atelier-btn-press inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                            currentSentiment === 'down'
                              ? 'border-primary/55 bg-primary/14 text-foreground'
                              : 'border-border text-muted-foreground hover:text-foreground hover:border-primary/40'
                          }`}
                        >
                          <ThumbsDown size={11} />
                          <span>Adjust</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setFeedbackExpandedByMsgId((prev) => ({
                              ...prev,
                              [activeMsgKey]: !prev[activeMsgKey],
                            }))
                          }
                          className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:border-primary/40 transition cursor-pointer"
                        >
                          <span>{isNoteOpen ? 'Hide' : 'Note'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Optional 1-line note input (only when user opens Note or clicks Adjust) */}
                    {isNoteOpen && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleQuickFeedback({
                            messageId: msg.id,
                            sentiment: currentSentiment || 'up',
                            correction: currentNote.trim(),
                            advice: actionAdvice,
                          });
                          setFeedbackExpandedByMsgId((prev) => ({ ...prev, [activeMsgKey]: false }));
                        }}
                        className="flex items-center gap-2 pt-0.5"
                      >
                        <input
                          type="text"
                          value={currentNote}
                          onChange={(e) =>
                            setFeedbackNoteByMsgId((prev) => ({ ...prev, [activeMsgKey]: e.target.value }))
                          }
                          placeholder={notePlaceholder}
                          className="liquid-glass-input flex-1 rounded-full border border-border px-3 py-1 text-xs text-foreground placeholder:text-muted-foreground/75 focus:border-primary/60 focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground hover:opacity-90 transition cursor-pointer shrink-0"
                        >
                          Save
                        </button>
                      </form>
                    )}

                    {/* Collapsed Mazeed Tools Drawer */}
                    {isMoreToolsOpen && (() => {
                      const wardrobeTitle =
                        (actionAdvice.specificTopic || actionAdvice.top || 'Pakistani Couture Look').trim();
                      const alreadyInWardrobe = isOutfitInWardrobe(wardrobeTitle);
                      const cutOrSpecText =
                        [actionAdvice.top, actionAdvice.bottom].filter(Boolean).join(' · ') ||
                        stripAgentStateTags(actionAdvice.intro || '').slice(0, 140);
                      return (
                        <div className="liquid-glass-subcard atelier-dropdown-enter flex flex-wrap items-center gap-1.5 rounded-2xl border border-border/75 px-3 py-2">
                          <button
                            type="button"
                            onClick={() =>
                              open3dRunway(
                                actionAdvice.colorHexes?.[0],
                                wardrobeTitle,
                                resolveAdviceGender(actionAdvice, prevUserPromptForMsg),
                                [actionAdvice.top, actionAdvice.bottom, actionAdvice.darziTip]
                                  .filter(Boolean)
                                  .join(' '),
                                actionAdvice.fabricRecommendation,
                                actionAdvice.colorHexes?.[1]
                              )
                            }
                            className="atelier-btn-press liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-foreground hover:border-primary/45 hover:text-primary transition cursor-pointer"
                          >
                            <Box size={12} className="text-primary" />
                            <span>3D Look View</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setIsLookbookOpen(true)}
                            className="atelier-btn-press liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-foreground hover:border-primary/45 hover:text-primary transition cursor-pointer"
                          >
                            <BookOpen size={12} className="text-primary" />
                            <span>Saved Looks</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void handleSaveOutfitToWardrobe({
                                title: wardrobeTitle,
                                cutOrSpec: cutOrSpecText,
                                fabric: actionAdvice.fabricRecommendation,
                                colorText: actionAdvice.color,
                                colorHexes: actionAdvice.colorHexes,
                                footwear: actionAdvice.footwear,
                                accessories: actionAdvice.accessories,
                                occasion: actionAdvice.detectedContext?.occasion || 'Casual',
                                adviceContext: actionAdvice,
                              })
                            }
                            className={`atelier-btn-press liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                              alreadyInWardrobe
                                ? 'border-primary/50 bg-primary/14 text-primary'
                                : 'border-border text-foreground hover:border-primary/45 hover:text-primary'
                            }`}
                          >
                            {alreadyInWardrobe ? <Check size={12} className="text-primary" /> : <Shirt size={12} className="text-primary" />}
                            <span>{alreadyInWardrobe ? 'Saved!' : 'Save to Wardrobe'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleCopyText(actionAdvice, msg.id)}
                            className="atelier-btn-press liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-foreground hover:border-primary/45 transition cursor-pointer"
                          >
                            {copiedId === msg.id ? (
                              <Check size={12} className="text-primary" />
                            ) : (
                              <Share2 size={12} className="text-primary" />
                            )}
                            <span>{copiedId === msg.id ? cardCopy.copied : cardCopy.copy}</span>
                          </button>

                          <a
                            href={googleImagesHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="atelier-btn-press liquid-glass-pill inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-primary hover:border-primary/45 transition"
                          >
                            <Search size={11} />
                            <span>Photos</span>
                            <ExternalLink size={10} />
                          </a>
                        </div>
                      );
                    })()}

                    {/* Nearby Shops Map Links ONLY when user clicked Qareebi Dukaan */}
                    {userRequestedShopsByMsgId[activeMsgKey] && advice.mapsSources && advice.mapsSources.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {advice.mapsSources.slice(0, 4).map((mp, mIdx) => (
                          <a
                            key={mIdx}
                            href={mp.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="liquid-glass-pill inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:border-primary/50 hover:text-primary transition"
                          >
                            <MapPin size={10} className="shrink-0 text-primary" />
                            <span className="truncate max-w-[190px]">{mp.title}</span>
                            <ExternalLink size={9} className="shrink-0 opacity-70" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                );
              };

              const renderInlineAutoEditBlock = () => (
                <>
                  {msg.autoEditStatus === 'loading' && (
                    <div className="liquid-glass-subcard flex items-center gap-2 rounded-2xl border border-border px-3.5 py-2 text-xs font-medium text-muted-foreground">
                      <RefreshCw size={13} className="animate-spin text-primary shrink-0" />
                      <span>
                        {msg.autoEditLoadingText ||
                          (language === 'ur'
                            ? 'پہلے اور بعد کی تصویر تیار ہو رہی ہے...'
                            : language === 'en'
                            ? 'Generating Before & After...'
                            : 'Before & After tayyar ho raha hai...')}
                      </span>
                    </div>
                  )}

                  {msg.autoEditPayload && msg.photoEditComparison && (
                    (() => {
                      const { beforeUrl, afterUrl, editNote } = msg.photoEditComparison;
                      const activeTab = inlineCompareTabByMsgId[String(msg.id)] || 'after';
                      return (
                        <div className="liquid-glass-subcard rounded-2xl border border-border p-3 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-primary">
                              {language === 'ur' ? 'پہلے اور بعد' : 'Before & After'}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <div className="inline-flex sm:hidden items-center gap-1 rounded-full border border-border p-0.5 bg-secondary/40">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setInlineCompareTabByMsgId((prev) => ({
                                      ...prev,
                                      [String(msg.id)]: 'before',
                                    }))
                                  }
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition cursor-pointer ${
                                    activeTab === 'before'
                                      ? 'bg-primary text-primary-foreground'
                                      : 'text-muted-foreground'
                                  }`}
                                >
                                  {language === 'ur' ? 'پہلے' : 'Before'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setInlineCompareTabByMsgId((prev) => ({
                                      ...prev,
                                      [String(msg.id)]: 'after',
                                    }))
                                  }
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition cursor-pointer ${
                                    activeTab === 'after'
                                      ? 'bg-primary text-primary-foreground'
                                      : 'text-muted-foreground'
                                  }`}
                                >
                                  {language === 'ur' ? 'بعد میں' : 'After'}
                                </button>
                              </div>
                              <a
                                href={afterUrl}
                                download="personagroom-before-after.png"
                                className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary/20 transition"
                              >
                                <Download size={12} />
                                <span>{language === 'ur' ? 'ڈاؤنلوڈ' : 'Download'}</span>
                              </a>
                            </div>
                          </div>

                          {/* Desktop side-by-side */}
                          <div className="hidden sm:grid sm:grid-cols-2 gap-2.5">
                            <div className="space-y-1">
                              <span className="text-[11px] font-semibold text-muted-foreground">
                                {language === 'ur' ? 'پہلے (Before)' : 'Before'}
                              </span>
                              <img
                                src={beforeUrl}
                                alt="Before grooming edit"
                                className="w-full h-64 rounded-xl object-cover object-top border border-border"
                              />
                            </div>
                            <div className="space-y-1">
                              <span className="text-[11px] font-semibold text-primary">
                                {language === 'ur' ? 'بعد میں (After)' : 'After'}
                              </span>
                              <img
                                src={afterUrl}
                                alt="After grooming edit"
                                className="w-full h-64 rounded-xl object-cover object-top border border-primary/40"
                              />
                            </div>
                          </div>

                          {/* Mobile toggle view */}
                          <div className="sm:hidden">
                            <img
                              src={activeTab === 'before' ? beforeUrl : afterUrl}
                              alt={activeTab === 'before' ? 'Before grooming edit' : 'After grooming edit'}
                              className="w-full h-64 rounded-xl object-cover object-top border border-border"
                            />
                          </div>

                          {editNote && <p className="text-xs text-muted-foreground">{editNote}</p>}

                          {Array.isArray(msg.photoEditComparison.feedbackBullets) &&
                            msg.photoEditComparison.feedbackBullets.length > 0 && (
                              <div className="rounded-xl border border-border/70 bg-secondary/35 px-3 py-2 space-y-1">
                                {(msg.photoEditComparison.faceAnalysis?.gender ||
                                  msg.photoEditComparison.faceAnalysis?.faceShape) && (
                                  <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                                    {[
                                      msg.photoEditComparison.faceAnalysis.gender,
                                      msg.photoEditComparison.faceAnalysis.faceShape
                                        ? `${msg.photoEditComparison.faceAnalysis.faceShape} face`
                                        : '',
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </p>
                                )}
                                <ul className="list-disc pl-4 space-y-0.5 text-xs text-foreground/90 leading-snug">
                                  {msg.photoEditComparison.feedbackBullets.slice(0, 3).map((tip, tIdx) => (
                                    <li key={tIdx}>{tip}</li>
                                  ))}
                                </ul>
                              </div>
                            )}

                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const draft = (inlineEditDraftByMsgId[String(msg.id)] || '').trim();
                              if (!draft) return;
                              const origBefore =
                                msg.autoEditPayload?.personImage || beforeUrl || getLatestActivePhotoForEdit();
                              if (!origBefore) return;
                              const editLang: Language = language || 'roman';
                              const doneLine =
                                editLang === 'ur'
                                  ? 'آپ کی ضرورت کے مطابق لُک اپڈیٹ کر دیا گیا ہے!'
                                  : editLang === 'en'
                                  ? 'Updated your look as requested!'
                                  : 'Aap ki requirement ke mutabiq look update kar diya hai!';
                              setInlineEditDraftByMsgId((prev) => ({ ...prev, [String(msg.id)]: '' }));
                              void runInlineAutoEditOnMessage({
                                botMsgId: msg.id,
                                mode: 'edit',
                                personImage: origBefore,
                                editInstruction: draft,
                                caption: draft,
                                lang: editLang,
                                updateConfirmIntro: doneLine,
                              });
                            }}
                            className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-border/50"
                          >
                            <input
                              type="text"
                              value={inlineEditDraftByMsgId[String(msg.id)] || ''}
                              onChange={(e) =>
                                setInlineEditDraftByMsgId((prev) => ({
                                  ...prev,
                                  [String(msg.id)]: e.target.value,
                                }))
                              }
                              placeholder={
                                language === 'ur'
                                  ? 'کوئی تبدیلی چاہیے؟ (مثلاً: side part، چھوٹی داڑھی)'
                                  : language === 'en'
                                  ? 'Want a change? (e.g. side part, shorter beard)'
                                  : 'Koi change chahiye? (e.g. side part, chhoti daari)'
                              }
                              className="min-w-0 flex-1 rounded-full border border-border bg-secondary/50 px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/60"
                            />
                            <button
                              type="submit"
                              disabled={!(inlineEditDraftByMsgId[String(msg.id)] || '').trim()}
                              className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-45 transition whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Sparkles size={12} />
                              <span>
                                {language === 'ur'
                                  ? 'تبدیل کریں'
                                  : language === 'en'
                                  ? 'Edit / Change'
                                  : 'Edit / Change Karein'}
                              </span>
                            </button>
                          </form>
                        </div>
                      );
                    })()
                  )}

                  {msg.autoEditPayload && msg.photoEditError && (
                    <div className="liquid-glass-subcard rounded-2xl border border-border px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-mono text-foreground/90 break-words min-w-0 flex-1">
                        {msg.photoEditError}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          const p = msg.autoEditPayload!;
                          void runInlineAutoEditOnMessage({
                            botMsgId: msg.id,
                            mode: p.mode,
                            personImage: p.personImage,
                            outfitImage: p.outfitImage,
                            editInstruction: p.editInstruction,
                            caption: p.caption,
                            lang: language || 'roman',
                          });
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground hover:opacity-90 transition cursor-pointer shrink-0"
                      >
                        <RefreshCw size={12} />
                        <span>Retry</span>
                      </button>
                    </div>
                  )}
                </>
              );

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
                    return 'border-primary/45 bg-primary/14 text-foreground';
                  }
                  if (suitability === 'Good with Tweaks') {
                    return 'border-border-strong bg-secondary/80 text-foreground/85';
                  }
                  return 'border-border bg-secondary/60 text-muted-foreground';
                };

                return (
                  <div
                    key={msg.id}
                    className={`liquid-glass-card atelier-top-glint animate-fade-in-up motion-reduce:animate-none relative w-full max-w-full min-w-0 break-words overflow-hidden rounded-3xl rounded-tl-md border border-border p-5 sm:p-6 transition space-y-5 ${
                      isUrdu ? 'font-urdu text-right leading-loose' : ''
                    }`}
                    dir={isUrdu ? 'rtl' : 'ltr'}
                  >
                    {/* Report Header + Score & Cloud Save */}
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-border/60">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div className="atelier-icon-well flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-primary">
                          <Camera size={18} strokeWidth={1.75} />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold uppercase tracking-wider text-primary">
                              Live Camera Stylist AI Report
                            </span>
                            {live.overallScoreLabel && (
                              <span className="liquid-glass-pill inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-sm font-bold text-foreground">
                                <Award size={11} className="text-primary" />
                                <span>{live.overallScoreLabel}</span>
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-foreground leading-relaxed">{live.summary}</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleSaveLiveAnalysisToCloud(live)}
                          disabled={isLiveSaving || isLiveSaved}
                          className={`atelier-btn-press inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold transition cursor-pointer ${
                            isLiveSaved
                              ? 'border border-primary/45 bg-primary/14 text-foreground'
                              : 'liquid-glass-pill border border-border text-foreground hover:border-primary/50 hover:text-primary'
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
                                className="liquid-glass-pill inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 text-sm font-medium text-foreground"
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
                                  <span className="text-sm font-semibold text-foreground tabular-nums">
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
                                      <span className="text-sm font-semibold text-foreground tabular-nums">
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
                                          className="liquid-glass-pill inline-flex items-center gap-1 rounded-full border border-border/80 px-2 py-0.5 text-xs font-medium text-foreground"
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
                                    className="atelier-btn-press liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-primary/40 px-3 py-1 text-xs font-semibold text-primary hover:bg-primary/15 transition cursor-pointer"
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
                                    className="atelier-btn-press liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-primary/45 px-3 py-1 text-xs font-semibold text-primary hover:bg-primary/15 transition cursor-pointer"
                                  >
                                    <Shirt size={12} className="text-primary" />
                                    <span>Try On Me</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => toggleSaveLook(altAdvice)}
                                    className={`atelier-btn-press inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                                      altSaved
                                        ? 'atelier-cta-sheen bg-gradient-brand text-primary-foreground shadow-sm'
                                        : 'liquid-glass-pill border border-border text-foreground hover:border-primary/45 hover:text-primary'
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

                  </div>
                );
              }

              // -----------------------------------------------------------
              // MODE 1: Natural Conversation / Follow-up (responseType === 'chat')
              // -----------------------------------------------------------
              if (effectiveResponseType === 'chat') {
                const introClean = stripAgentStateTags(advice.intro).replace(/\n{3,}/g, '\n\n').trim();
                const followUpClean = sanitizeDisplayFollowUp(
                  advice.followUpQuestion,
                  advice,
                  budgetTier,
                  stylePreference,
                  isUrdu
                );
                const isPhotoAckOnly = advice.specificTopic === '__PHOTO_MEMORY_ACK__';
                const hasNumberedQuestionsOnly =
                  /(?:^|\n)\s*\d+\.\s+[^\n]*\?/m.test(introClean) &&
                  !hasValid(advice.top) &&
                  (!advice.curatedOptions || advice.curatedOptions.length === 0) &&
                  (!advice.recommendedItems || advice.recommendedItems.length === 0);
                const isClarificationCard =
                  !isPhotoAckOnly &&
                  (advice.uiState?.topicType === 'clarification' ||
                    advice.detectedIntent === 'clarification' ||
                    advice.specificTopic === '__CLARIFICATION__' ||
                    advice.specificTopic === '__GENDER_CLARIFICATION__' ||
                    advice.specificTopic === '__EVENT_CLARIFICATION__' ||
                    advice.specificTopic === '__SMART_INTAKE__' ||
                    hasNumberedQuestionsOnly ||
                    (/^\s*[-*•]/.test(introClean) && Boolean(followUpClean)));
                const isPureClarificationOnly =
                  isPhotoAckOnly ||
                  ((advice.uiState?.topicType === 'clarification' ||
                    advice.detectedIntent === 'clarification' ||
                    advice.specificTopic === '__CLARIFICATION__' ||
                    advice.specificTopic === '__GENDER_CLARIFICATION__' ||
                    advice.specificTopic === '__EVENT_CLARIFICATION__' ||
                    advice.specificTopic === '__SMART_INTAKE__' ||
                    hasNumberedQuestionsOnly) &&
                    (!advice.curatedOptions || advice.curatedOptions.length === 0) &&
                    (!advice.recommendedItems || advice.recommendedItems.length === 0) &&
                    !hasValid(advice.top));
                const showFollowUpAboveBullets =
                  Boolean(isClarificationCard && followUpClean && !introClean.includes(followUpClean));
                const msgRtl = isUrdu || /[\u0600-\u06FF]/.test(introClean);
                const chatGender = resolveAdviceGender(advice, prevUserPromptForMsg);
                const userPromptLower = String(prevUserPromptForMsg || '').toLowerCase();
                const userExplicitlyAskedOutfitOrPic =
                  /\b(outfit|outfits|dress|dresses|kapray|kapde|suit|suits|kurta|shalwar|kameez|lehenga|lehnga|sharara|gharara|anarkali|frock|maxi|saree|sherwani|waistcoat|prince\s*coat|pic|pics|picture|photo|photos|tasveer|image)\b/i.test(
                    userPromptLower
                  );
                const userAskedSkincareOrMakeupOnly =
                  /\b(skincare|skin\s*care|facewash|face\s*wash|cleanser|moisturizer|sunscreen|sunblock|spf|toner|serum|acne|pimple|pimples|dark\s*circles|makeup|make[\s-]*up|lipstick|foundation|concealer|mascara|eyeliner|blush|bridal\s*look)\b/i.test(
                    userPromptLower
                  ) && !userExplicitlyAskedOutfitOrPic;
                const isChatOutfitReply =
                  !msg.isStreaming &&
                  !isPureClarificationOnly &&
                  !isClarificationCard &&
                  !userAskedSkincareOrMakeupOnly &&
                  !msg.autoEditPayload &&
                  !advice.customAiImageUrl &&
                  generatingImageMsgId !== msg.id &&
                  advice.imageGenerationStatus !== 'failed' &&
                  advice.specificTopic !== '__GENDER_CLARIFICATION__' &&
                  advice.specificTopic !== '__EVENT_CLARIFICATION__' &&
                  advice.specificTopic !== '__CLARIFICATION__' &&
                  advice.specificTopic !== '__PHOTO_MEMORY_ACK__' &&
                  advice.detectedIntent !== 'casual_greeting' &&
                  advice.detectedIntent !== 'clarification' &&
                  advice.detectedIntent !== 'grooming_skincare_hair' &&
                  advice.detectedIntent !== 'photo_audit' &&
                  advice.detectedIntent !== 'non_fashion' &&
                  advice.uiState?.topicType !== 'grooming' &&
                  advice.uiState?.topicType !== 'clarification' &&
                  advice.category !== 'grooming' &&
                  (advice.uiState?.topicType === 'outfit' ||
                    advice.detectedIntent === 'single_outfit' ||
                    advice.detectedIntent === 'multi_outfit' ||
                    hasValid(advice.top) ||
                    hasValid(advice.bottom) ||
                    /\b(outfit|kurta|kameez|shalwar|lehenga|lehnga|sharara|gharara|anarkali|frock|maxi|saree|sherwani|waistcoat|prince\s*coat|suit|dress|shirt|dress\s*shirt|pant|pants|trouser|trousers|blazer|chino|chinos|jeans)\b/i.test(
                      `${advice.specificTopic || ''} ${introClean}`
                    ));
                const matchedOutfitSpecs = isChatOutfitReply
                  ? extractMultipleMatchedOutfitDetails(advice, introClean, chatGender)
                  : [];
                const matchedOutfitSpec = matchedOutfitSpecs[0] || null;
                const suggestedItemPills: Array<{ label: string; query: string }> =
                  !msg.isStreaming &&
                  !isPureClarificationOnly &&
                  !isClarificationCard &&
                  advice.detectedIntent !== 'casual_greeting' &&
                  advice.detectedIntent !== 'non_fashion'
                    ? matchedOutfitSpecs.length > 0
                      ? matchedOutfitSpecs.map((specItem) => ({
                          label: specItem.displayTitle,
                          query: specItem.isWestern
                            ? specItem.searchQuery || specItem.displayTitle
                            : `${specItem.searchQuery || specItem.displayTitle} Pakistan`,
                        }))
                      : extractSuggestedProductItems(advice, introClean).map((itemName) => ({
                          label: itemName,
                          query: `${itemName} Pakistan`,
                        }))
                    : [];
                return (
                  <div
                    key={msg.id}
                    className={`liquid-glass-card atelier-top-glint animate-fade-in-up motion-reduce:animate-none relative w-full max-w-full min-w-0 break-words overflow-hidden rounded-[22px] rounded-tl-sm border border-border p-3.5 sm:p-4 transition space-y-1.5 ${
                      msgRtl ? 'font-urdu text-right leading-[2.0]' : ''
                    }`}
                    dir={msgRtl ? 'rtl' : 'ltr'}
                  >
                    {/* Top Header Row With Top-Right Listen | سنیں Button */}
                    {!isPhotoAckOnly && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-border/55">
                        <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap">
                          <div className="atelier-icon-well flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-primary">
                            <MessageCircle size={14} strokeWidth={1.85} />
                          </div>
                          <span className="text-xs font-bold uppercase tracking-[0.12em] text-primary">
                            {cardCopy.styleGuide}
                          </span>
                          {advice.detectedIntent !== 'casual_greeting' && renderLiveWeatherPill()}
                          {renderProviderAttribution()}
                        </div>
                        {renderTopRightListenButton()}
                      </div>
                    )}

                    <div className="space-y-1.5 min-w-0">
                      {!isPhotoAckOnly && advice.detectedIntent !== 'casual_greeting' && renderDetectedContextStrip()}
                      <StreamingMarkdown
                        text={introClean}
                        isRtl={msgRtl}
                        isStreaming={Boolean(msg.isStreaming)}
                        className="text-foreground"
                      />
                      {isClarificationCard &&
                        advice.specificTopic !== '__GENDER_CLARIFICATION__' &&
                        advice.specificTopic !== '__EVENT_CLARIFICATION__' &&
                        advice.detectedIntent !== 'casual_greeting' &&
                        attachedImages.length < MAX_CHAT_IMAGES && (
                        <div className="pt-0.5">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary hover:bg-primary/20 transition cursor-pointer"
                          >
                            <Camera size={13} />
                            <span>{cardCopy.uploadPhotoBtn}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {suggestedItemPills.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {suggestedItemPills.map((pill, iIdx) => (
                          <a
                            key={iIdx}
                            href={`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(pill.query)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={`Photos — ${pill.label}`}
                            className="atelier-btn-press liquid-glass-pill inline-flex items-center gap-1 rounded-full border border-primary/35 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/20 transition"
                          >
                            <Camera size={10} />
                            <span className="truncate max-w-[185px]">{pill.label}</span>
                            <ExternalLink size={9} />
                          </a>
                        ))}
                      </div>
                    )}

                    {isChatOutfitReply && matchedOutfitSpecs.length > 0 && (
                      <div
                        className={
                          matchedOutfitSpecs.length > 1
                            ? `grid gap-3 pt-1 ${
                                matchedOutfitSpecs.length === 2
                                  ? 'grid-cols-1 sm:grid-cols-2'
                                  : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                              }`
                            : 'space-y-1.5 pt-1'
                        }
                      >
                        {matchedOutfitSpecs.map((specItem, oIdx) => {
                          const cleanOutfitSearch =
                            specItem.searchQuery ||
                            [
                              specItem.displayTitle || 'tailored outfit',
                              chatGender === 'women' ? 'women' : chatGender === 'men' ? 'men' : '',
                            ]
                              .filter(Boolean)
                              .join(' ')
                              .trim();
                          const darazLinkUrl = `https://www.daraz.pk/catalog/?q=${encodeURIComponent(cleanOutfitSearch)}`;
                          const googleImgLinkUrl = `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(
                            specItem.isWestern ? cleanOutfitSearch : `${cleanOutfitSearch} Pakistan`
                          )}`;
                          const mapsLocationUrl = `https://www.google.com/maps/search/${encodeURIComponent(
                            `${cleanOutfitSearch} store in ${advice.liveWeather?.area || advice.detectedContext?.area || detectedArea || 'Lahore'}`
                          )}`;
                          return (
                            <div
                              key={`${msg.id}-outfit-${oIdx}-${specItem.displayTitle}`}
                              className={
                                matchedOutfitSpecs.length > 1
                                  ? 'rounded-2xl border border-border/75 bg-secondary/25 p-2.5 space-y-2 flex flex-col justify-between'
                                  : 'space-y-1.5'
                              }
                            >
                              {matchedOutfitSpecs.length > 1 && (
                                <div className="space-y-0.5 px-0.5">
                                  <p className="text-xs font-bold text-foreground leading-snug line-clamp-2">
                                    {specItem.displayTitle}
                                  </p>
                                  {(specItem.colorName || specItem.fabric) && (
                                    <p className="text-[11px] font-medium text-muted-foreground truncate">
                                      {[specItem.colorName, specItem.fabric].filter(Boolean).join(' · ')}
                                    </p>
                                  )}
                                </div>
                              )}
                              <OutfitVisualCardImage
                                compact={matchedOutfitSpecs.length > 1}
                                language={cardLang}
                                spec={{
                                  title: specItem.title,
                                  garment: specItem.garment,
                                  bottom: specItem.bottom,
                                  fabric: specItem.fabric,
                                  colorName: specItem.colorName,
                                  primaryColorHex: specItem.primaryColorHex || (matchedOutfitSpecs.length === 1 ? advice.colorHexes?.[0] : undefined),
                                  secondaryColorHex: specItem.secondaryColorHex || (matchedOutfitSpecs.length === 1 ? advice.colorHexes?.[1] : undefined),
                                  footwear: specItem.footwear,
                                  accessories: specItem.accessories,
                                  occasion: advice.detectedContext?.occasion,
                                  gender: chatGender,
                                  searchQuery: specItem.searchQuery,
                                  seedKey: `${msg.id}-${oIdx}-${chatGender}-${specItem.displayTitle.slice(0, 32)}-${specItem.bottom.slice(0, 20)}`,
                                }}
                                onOpenLightbox={(src, caption) =>
                                  setActiveLightboxImage({
                                    src,
                                    caption: specItem.displayTitle || caption,
                                    advice,
                                    gender: chatGender,
                                    msgId: msg.id,
                                  })
                                }
                              />
                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                <a
                                  href={googleImgLinkUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="atelier-btn-press liquid-glass-pill inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] font-semibold text-primary hover:border-primary/45 transition"
                                >
                                  <Search size={10} />
                                  <span>Photos Dekhein</span>
                                  <ExternalLink size={9} />
                                </a>
                                {matchedOutfitSpecs.length === 1 && (
                                  <>
                                    <a
                                      href={darazLinkUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="atelier-btn-press liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-foreground hover:border-primary/45 hover:text-primary transition"
                                    >
                                      <ShoppingBag size={11} className="text-primary" />
                                      <span>Online Price Dekhein</span>
                                      <ExternalLink size={10} />
                                    </a>
                                    <a
                                      href={mapsLocationUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="atelier-btn-press liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-foreground hover:border-primary/45 hover:text-primary transition"
                                    >
                                      <MapPin size={11} className="text-primary" />
                                      <span>Qareebi Dukaan</span>
                                      <ExternalLink size={10} />
                                    </a>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {generatingImageMsgId === msg.id && !advice.customAiImageUrl && (
                      <div className="liquid-glass-subcard flex items-center gap-2 rounded-2xl border border-border px-3.5 py-2.5 text-xs font-medium text-muted-foreground">
                        <RefreshCw size={13} className="animate-spin text-primary shrink-0" />
                        <span>
                          {advice.isProductPreview || advice.intent === 'grooming_care' || advice.intent === 'product_info'
                            ? language === 'ur'
                              ? 'پروڈکٹ کی تصویر تلاش ہو رہی ہے...'
                              : language === 'en'
                              ? 'Finding product photo...'
                              : 'Product ki tasveer dhoondi ja rahi hai...'
                            : language === 'ur'
                            ? 'آؤٹ فٹ کی تصویر تیار ہو رہی ہے...'
                            : language === 'en'
                            ? 'Generating outfit image...'
                            : 'Outfit ki tasveer ban rahi hai...'}
                        </span>
                      </div>
                    )}

                    {advice.imageGenerationStatus === 'failed' && !advice.customAiImageUrl && (
                      <div className="liquid-glass-subcard flex items-center justify-between gap-2 rounded-2xl border border-border px-3.5 py-2.5">
                        <span className="text-xs text-muted-foreground">
                          {advice.isProductPreview || advice.intent === 'grooming_care' || advice.intent === 'product_info'
                            ? language === 'en'
                              ? 'Could not load product photo right now.'
                              : 'Product ki tasveer abhi nahi mil saki.'
                            : language === 'en'
                            ? 'Could not generate outfit photo right now.'
                            : 'Tasveer abhi nahi ban saki.'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleGenerateAiLook(advice, msg.id, prevUserPromptForMsg || msg.text)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground hover:opacity-90 transition cursor-pointer shrink-0"
                        >
                          <RefreshCw size={12} />
                          <span>Retry</span>
                        </button>
                      </div>
                    )}

                    {advice.customAiImageUrl && (() => {
                      const isProdPreviewCard = Boolean(
                        advice.isProductPreview ||
                          advice.intent === 'grooming_care' ||
                          advice.intent === 'product_info'
                      );
                      const cardCaption = isProdPreviewCard
                        ? 'Product Preview'
                        : advice.customAiImageCaption || 'STUDIO OUTFIT PREVIEW';
                      return (
                        <FailSafeImageCard
                          primarySrc={advice.customAiImageUrl}
                          fallbackSrc={advice.fallbackImageUrl || advice.customAiImageUrl}
                          caption={cardCaption}
                          isAiGen={Boolean(advice.isAiGenerated)}
                          isGenerating={generatingImageMsgId === msg.id}
                          isProductPreview={isProdPreviewCard}
                          isRealProductPhoto={Boolean(advice.isRealProductPhoto)}
                          productSourceUrl={advice.productSourceUrl}
                          category={advice.category || 'festive'}
                          gender={resolveAdviceGender(advice, prevUserPromptForMsg)}
                          language={language}
                          season={season}
                          stylePreference={stylePreference}
                          onOpenLightbox={() =>
                            setActiveLightboxImage({
                              src: advice.customAiImageUrl!,
                              caption: cardCaption,
                              advice,
                              gender: resolveAdviceGender(advice, prevUserPromptForMsg),
                              msgId: msg.id,
                            })
                          }
                          onRegenerate={() =>
                            handleGenerateAiLook(advice, msg.id, prevUserPromptForMsg || msg.text)
                          }
                        />
                      );
                    })()}

                    {/* Inline Before & After Auto-Edit Preview / Loader / Error */}
                    {renderInlineAutoEditBlock()}

                    {followUpClean && !introClean.includes(followUpClean) && (
                      <div className="rounded-xl bg-secondary/40 border border-border/60 px-3.5 py-2.5 text-sm text-foreground/90 flex items-center justify-between gap-2">
                        <span className="font-medium leading-relaxed">
                          {followUpClean}
                        </span>
                      </div>
                    )}

                    {(() => {
                      const intakeMsgKey = String(msg.id);
                      const intake = smartIntakeByMsgId[intakeMsgKey];
                      if (!intake || intake.completed) return null;
                      const chosenMap = smartIntakeSelections[intakeMsgKey] || {};
                      const hasAnyPick = Object.keys(chosenMap).length > 0;
                      const submitIntake = (skip: boolean) => {
                        pendingSmartIntakeRef.current = null;
                        if (intake.domain === 'outfit') sessionIntakeRef.current.askedOutfit = true;
                        else sessionIntakeRef.current.askedGrooming = true;
                        setSmartIntakeByMsgId((prev) => ({
                          ...prev,
                          [intakeMsgKey]: { ...prev[intakeMsgKey], completed: true },
                        }));
                        if (skip || !hasAnyPick) {
                          void handleSend(intake.originalPrompt, undefined, {
                            skipClarification: true,
                            displayBubbleText: 'Skip & Show Suggestions',
                          });
                          return;
                        }
                        const detailParts: string[] = [];
                        let chosenG: Gender | undefined;
                        if (chosenMap.gender) {
                          chosenG = chosenMap.gender === 'Female' ? 'women' : 'men';
                          sessionIntakeRef.current.gender = chosenG;
                          setInferredGender(chosenG === 'women' ? 'Women' : 'Men');
                          inferredGenderRef.current = chosenG === 'women' ? 'Women' : 'Men';
                          setDetectedHeaderGender(chosenG === 'women' ? 'Women' : 'Men');
                          detailParts.push(`Gender: ${chosenMap.gender}`);
                        }
                        if (chosenMap.skinOrHairType) {
                          sessionIntakeRef.current.skinOrHairType = chosenMap.skinOrHairType;
                          detailParts.push(`Skin/Hair Type: ${chosenMap.skinOrHairType}`);
                        }
                        if (chosenMap.budget) {
                          sessionIntakeRef.current.budget = chosenMap.budget;
                          detailParts.push(`Budget: PKR ${chosenMap.budget}`);
                        }
                        if (chosenMap.style) {
                          sessionIntakeRef.current.style = chosenMap.style;
                          detailParts.push(`Style: ${chosenMap.style}`);
                        }
                        if (chosenMap.ageGroup) {
                          sessionIntakeRef.current.ageGroup = chosenMap.ageGroup;
                          detailParts.push(`Age: ${chosenMap.ageGroup}`);
                        }
                        void handleSend(
                          `${intake.originalPrompt} (${detailParts.join(', ')})`,
                          undefined,
                          {
                            skipClarification: true,
                            displayBubbleText: detailParts.join(' · '),
                            overrideProfile: chosenG ? { gender: chosenG } : undefined,
                          }
                        );
                      };
                      return (
                        <div className="pt-2 mt-1 border-t border-border/45 space-y-2.5">
                          {intake.groups.map((grp) => (
                            <div key={grp.key} className="space-y-1">
                              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                {grp.label}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {grp.options.map((opt) => {
                                  const isSelected = chosenMap[grp.key] === opt;
                                  return (
                                    <button
                                      key={opt}
                                      type="button"
                                      onClick={() =>
                                        setSmartIntakeSelections((prev) => ({
                                          ...prev,
                                          [intakeMsgKey]: {
                                            ...(prev[intakeMsgKey] || {}),
                                            [grp.key]: isSelected ? '' : opt,
                                          },
                                        }))
                                      }
                                      className={`atelier-btn-press rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                                        isSelected
                                          ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                                          : 'liquid-glass-pill border-border text-foreground hover:border-primary/50 hover:text-primary'
                                      }`}
                                    >
                                      {opt}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              disabled={!hasAnyPick}
                              onClick={() => submitIntake(false)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-40 transition cursor-pointer"
                            >
                              <span>
                                {language === 'en' ? 'Show Suggestions' : 'Suggestions Dikhao'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => submitIntake(true)}
                              className="text-xs font-medium text-muted-foreground hover:text-foreground underline underline-offset-2 transition cursor-pointer"
                            >
                              Skip &amp; Show Suggestions
                            </button>
                          </div>
                        </div>
                      );
                    })()}

                    {Array.isArray(advice.followUpSuggestions) && advice.followUpSuggestions.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 mt-2 border-t border-border/40">
                        {advice.followUpSuggestions.slice(0, 6).map((sug, sIdx) => (
                          <button
                            key={sIdx}
                            type="button"
                            onClick={() => {
                              const lowerSug = sug.toLowerCase();
                              const isClarificationChip =
                                advice.specificTopic === '__GENDER_CLARIFICATION__' ||
                                advice.specificTopic === '__EVENT_CLARIFICATION__' ||
                                advice.specificTopic === '__CLARIFICATION__' ||
                                advice.uiState?.topicType === 'clarification' ||
                                advice.detectedIntent === 'clarification';
                              if (isClarificationChip) {
                                void handleSend(
                                  lowerSug === 'female' ? 'Female' : lowerSug === 'male' ? 'Male' : sug
                                );
                              } else if (
                                lowerSug.includes('edit') ||
                                sug.includes('ایڈٹ')
                              ) {
                                handleEditPhotoRequest(
                                  'Natural enhancement, refined lighting, neat grooming, preserve exact face identity.'
                                );
                              } else if (
                                lowerSug.includes('hair') ||
                                lowerSug.includes('baal') ||
                                sug.includes('بال')
                              ) {
                                handleSend(
                                  language === 'ur'
                                    ? 'میری تصویر کے مطابق مختصر بال اور داڑھی کا مشورہ دیں۔'
                                    : language === 'en'
                                    ? 'Give me short hair and beard advice based on my photo.'
                                    : 'Meri photo ke mutabiq short baal aur daari ka mashwara dein.'
                                );
                              } else if (
                                lowerSug.includes('skin') ||
                                sug.includes('جلد')
                              ) {
                                handleSend(
                                  language === 'ur'
                                    ? 'میری اسکن ٹون کے مطابق مختصر اسکن کیئر مشورہ دیں۔'
                                    : language === 'en'
                                    ? 'Give me short skincare and grooming advice for my photo.'
                                    : 'Meri photo ke mutabiq short skincare aur grooming mashwara dein.'
                                );
                              } else if (
                                lowerSug.includes('outfit') ||
                                lowerSug.includes('rang') ||
                                sug.includes('کپڑے')
                              ) {
                                handleSend(
                                  language === 'ur'
                                    ? 'میری اسکن ٹون اور موجودہ کپڑوں کے حساب سے بہترین رنگ اور لباس بتائیں۔'
                                    : language === 'en'
                                    ? 'Suggest short outfit cuts and colors that match my photo.'
                                    : 'Meri photo ke mutabiq short outfit aur best colors batayein.'
                                );
                              } else {
                                handleSend(sug);
                              }
                            }}
                            className="liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-primary/35 bg-primary/10 px-3.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20 transition cursor-pointer"
                          >
                            <span>{sug}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {!msg.isStreaming &&
                      !isPureClarificationOnly &&
                      advice.specificTopic !== '__GENDER_CLARIFICATION__' &&
                      advice.specificTopic !== '__EVENT_CLARIFICATION__' &&
                      advice.specificTopic !== '__PHOTO_MEMORY_ACK__' &&
                      advice.detectedIntent !== 'casual_greeting' &&
                      renderSlimCompactFooter(activeCardAdvice)}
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
                    className={`liquid-glass-card animate-fade-in-up motion-reduce:animate-none w-full max-w-full min-w-0 break-words rounded-3xl rounded-tl-md border border-border p-4 sm:p-5 transition space-y-3 ${
                      auditRtl ? 'font-urdu text-right leading-[2.15]' : ''
                    }`}
                    dir={auditRtl ? 'rtl' : 'ltr'}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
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

                    {/* Inline Before & After Auto-Edit Preview / Loader / Error */}
                    {renderInlineAutoEditBlock()}

                    {(() => {
                      const auditFollowUp = sanitizeDisplayFollowUp(
                        advice.followUpQuestion,
                        advice,
                        budgetTier,
                        stylePreference,
                        isUrdu
                      );
                      return auditFollowUp ? (
                        <div className="rounded-xl bg-secondary/40 border border-border/60 px-3.5 py-2.5 text-sm text-foreground font-medium leading-relaxed">
                          {auditFollowUp}
                        </div>
                      ) : null;
                    })()}

                    {!msg.isStreaming && renderSlimCompactFooter(activeCardAdvice)}
                  </div>
                );
              }

              // -----------------------------------------------------------
              // MODE 3: Scannable Editorial Lookbook Card (responseType === 'outfit_recommendation')
              // -----------------------------------------------------------
              const catObj = CATEGORIES.find((c) => c.id === advice.category);
              const outfitIntroClean = stripAgentStateTags(advice.intro).replace(/\n{3,}/g, '\n\n').trim();
              const outfitRtl = isUrdu || /[\u0600-\u06FF]/.test(outfitIntroClean);
              const mode3UserLower = String(prevUserPromptForMsg || '').toLowerCase();
              const mode3AskedOutfitOrPic =
                /\b(outfit|outfits|dress|dresses|kapray|kapde|suit|suits|kurta|shalwar|kameez|lehenga|lehnga|sharara|gharara|anarkali|frock|maxi|saree|sherwani|waistcoat|prince\s*coat|pic|pics|picture|photo|photos|tasveer|image)\b/i.test(
                  mode3UserLower
                );
              const mode3SkincareOrMakeupOnly =
                /\b(skincare|skin\s*care|facewash|face\s*wash|cleanser|moisturizer|sunscreen|sunblock|spf|toner|serum|acne|pimple|pimples|dark\s*circles|makeup|make[\s-]*up|lipstick|foundation|concealer|mascara|eyeliner|blush|bridal\s*look)\b/i.test(
                  mode3UserLower
                ) && !mode3AskedOutfitOrPic;
              const outfitGenderForPills = resolveAdviceGender(advice, prevUserPromptForMsg);
              const mode3ParsedOutfitSpecs =
                !msg.isStreaming && !mode3SkincareOrMakeupOnly
                  ? extractMultipleMatchedOutfitDetails(advice, outfitIntroClean, outfitGenderForPills)
                  : [];
              const mode3SuggestedPills: Array<{ label: string; query: string }> = !msg.isStreaming
                ? mode3ParsedOutfitSpecs.length > 0
                  ? mode3ParsedOutfitSpecs.map((specItem) => ({
                      label: specItem.displayTitle,
                      query: specItem.isWestern
                        ? specItem.searchQuery || specItem.displayTitle
                        : `${specItem.searchQuery || specItem.displayTitle} Pakistan`,
                    }))
                  : extractSuggestedProductItems(advice, outfitIntroClean).map((itemName) => ({
                      label: itemName,
                      query: `${itemName} Pakistan`,
                    }))
                : [];

              return (
                <div
                  key={msg.id}
                  className={`liquid-glass-card atelier-top-glint animate-fade-in-up motion-reduce:animate-none relative w-full max-w-full min-w-0 break-words overflow-hidden rounded-[22px] rounded-tl-sm border border-border p-3.5 sm:p-4 transition space-y-1.5 ${
                    outfitRtl ? 'font-urdu text-right leading-[2.0]' : ''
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
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border/55 pb-2">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <span className="atelier-icon-well flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-primary">
                        <StudioIcon name={catObj?.iconKey || 'sparkles'} size={16} strokeWidth={1.75} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
                            {catObj?.id === 'color' || !catObj?.label
                              ? cardCopy.styleGuide
                              : catObj.label}
                          </span>
                          {renderLiveWeatherPill()}
                          {advice.estimatedBudgetPkr && (
                            <span className="rounded-full border border-primary/35 bg-primary/10 px-2.5 py-0.5 text-xs font-bold text-primary tabular-nums">
                              {formatPakistaniBudgetLabel(advice.estimatedBudgetPkr)}
                            </span>
                          )}
                        </div>
                        <h3 className="font-display text-base sm:text-lg font-bold tracking-tight text-foreground leading-snug mt-0.5">
                          {advice.specificTopic || cardCopy.outfitGuide}
                        </h3>
                        {renderDetectedContextStrip()}
                      </div>
                    </div>
                    {renderTopRightListenButton()}
                  </div>

                  {/* Lead Stylist Commentary */}
                  <StreamingMarkdown
                    text={outfitIntroClean}
                    isRtl={outfitRtl}
                    isStreaming={Boolean(msg.isStreaming)}
                    className="font-medium text-foreground/95"
                  />

                  {mode3SuggestedPills.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {mode3SuggestedPills.map((pill, iIdx) => (
                        <a
                          key={iIdx}
                          href={`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(pill.query)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`Photos — ${pill.label}`}
                          className="atelier-btn-press liquid-glass-pill inline-flex items-center gap-1 rounded-full border border-primary/35 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/20 transition"
                        >
                          <Camera size={10} />
                          <span className="truncate max-w-[185px]">{pill.label}</span>
                          <ExternalLink size={9} />
                        </a>
                      ))}
                    </div>
                  )}

                  {/* Gender-matched Style Tasveer visual card(s) — up to 3 separate matching cards from latest reply */}
                  {!mode3SkincareOrMakeupOnly && (() => {
                    const outfitGender = outfitGenderForPills;
                    const matchedMode3Specs =
                      mode3ParsedOutfitSpecs.length > 0
                        ? mode3ParsedOutfitSpecs
                        : extractMultipleMatchedOutfitDetails(advice, outfitIntroClean, outfitGender);
                    const primarySpec = matchedMode3Specs[0];
                    const cleanMode3Search =
                      primarySpec?.searchQuery ||
                      [
                        advice.englishOutfitQuery || advice.specificTopic || advice.top || 'tailored outfit',
                        outfitGender === 'women' ? 'women' : outfitGender === 'men' ? 'men' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')
                        .trim();
                    return (
                      <>
                        <div
                          className={
                            matchedMode3Specs.length > 1
                              ? `grid gap-3 pt-1 ${
                                  matchedMode3Specs.length === 2
                                    ? 'grid-cols-1 sm:grid-cols-2'
                                    : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                                }`
                              : ''
                          }
                        >
                          {matchedMode3Specs.map((specItem, oIdx) => (
                            <div
                              key={`${msg.id}-m3-outfit-${oIdx}-${specItem.displayTitle}`}
                              className={
                                matchedMode3Specs.length > 1
                                  ? 'rounded-2xl border border-border/75 bg-secondary/25 p-2.5 space-y-2 flex flex-col justify-between'
                                  : ''
                              }
                            >
                              {matchedMode3Specs.length > 1 && (
                                <div className="space-y-0.5 px-0.5">
                                  <p className="text-xs font-bold text-foreground leading-snug line-clamp-2">
                                    {specItem.displayTitle}
                                  </p>
                                  {(specItem.colorName || specItem.fabric) && (
                                    <p className="text-[11px] font-medium text-muted-foreground truncate">
                                      {[specItem.colorName, specItem.fabric].filter(Boolean).join(' · ')}
                                    </p>
                                  )}
                                </div>
                              )}
                              <OutfitVisualCardImage
                                compact={matchedMode3Specs.length > 1}
                                language={cardLang}
                                spec={{
                                  title: specItem.title,
                                  garment: specItem.garment,
                                  bottom: specItem.bottom,
                                  fabric: specItem.fabric,
                                  colorName: specItem.colorName,
                                  primaryColorHex: specItem.primaryColorHex || (matchedMode3Specs.length === 1 ? advice.colorHexes?.[0] : undefined),
                                  secondaryColorHex: specItem.secondaryColorHex || (matchedMode3Specs.length === 1 ? advice.colorHexes?.[1] : undefined),
                                  footwear: specItem.footwear,
                                  accessories: specItem.accessories,
                                  occasion: advice.detectedContext?.occasion,
                                  gender: outfitGender,
                                  searchQuery: specItem.searchQuery,
                                  seedKey: `${msg.id}-m3-${oIdx}-${outfitGender}-${specItem.displayTitle.slice(0, 32)}-${specItem.bottom.slice(0, 20)}`,
                                }}
                                onOpenLightbox={(src, caption) =>
                                  setActiveLightboxImage({
                                    src,
                                    caption: specItem.displayTitle || caption,
                                    advice,
                                    gender: outfitGender,
                                    msgId: msg.id,
                                  })
                                }
                              />
                              {matchedMode3Specs.length > 1 && (
                                <a
                                  href={`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(
                                    specItem.isWestern
                                      ? specItem.searchQuery || specItem.displayTitle
                                      : `${specItem.searchQuery || specItem.displayTitle} Pakistan`
                                  )}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="atelier-btn-press liquid-glass-pill inline-flex w-fit items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] font-semibold text-primary hover:border-primary/45 transition"
                                >
                                  <Search size={10} />
                                  <span>Photos Dekhein</span>
                                  <ExternalLink size={9} />
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <a
                            href={`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(
                              primarySpec?.isWestern ? cleanMode3Search : `${cleanMode3Search} Pakistan`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="atelier-btn-press liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-primary hover:border-primary/45 transition"
                          >
                            <Search size={11} />
                            <span>Photos Dekhein</span>
                            <ExternalLink size={10} />
                          </a>
                          <a
                            href={`https://www.daraz.pk/catalog/?q=${encodeURIComponent(cleanMode3Search)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="atelier-btn-press liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-foreground hover:border-primary/45 hover:text-primary transition"
                          >
                            <ShoppingBag size={11} className="text-primary" />
                            <span>Online Price Dekhein</span>
                            <ExternalLink size={10} />
                          </a>
                          <a
                            href={`https://www.google.com/maps/search/${encodeURIComponent(
                              `${cleanMode3Search} store in ${advice.liveWeather?.area || advice.detectedContext?.area || detectedArea || 'Lahore'}`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="atelier-btn-press liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-foreground hover:border-primary/45 hover:text-primary transition"
                          >
                            <MapPin size={11} className="text-primary" />
                            <span>Qareebi Dukaan</span>
                            <ExternalLink size={10} />
                          </a>
                        </div>
                      </>
                    );
                  })()}

                  {/* Render Custom AI Concept ONLY if user explicitly generated it */}
                  {advice.customAiImageUrl && (() => {
                    const isProdPreviewCard = Boolean(
                      advice.isProductPreview ||
                        advice.intent === 'grooming_care' ||
                        advice.intent === 'product_info'
                    );
                    const cardCaption = isProdPreviewCard
                      ? 'Product Preview'
                      : advice.customAiImageCaption || 'STUDIO OUTFIT PREVIEW';
                    return (
                      <FailSafeImageCard
                        primarySrc={advice.customAiImageUrl}
                        fallbackSrc={advice.fallbackImageUrl || advice.customAiImageUrl}
                        caption={cardCaption}
                        isAiGen={Boolean(advice.isAiGenerated !== false)}
                        isGenerating={generatingImageMsgId === msg.id}
                        isProductPreview={isProdPreviewCard}
                        isRealProductPhoto={Boolean(advice.isRealProductPhoto)}
                        productSourceUrl={advice.productSourceUrl}
                        category={advice.category || 'festive'}
                        gender={resolveAdviceGender(advice, prevUserPromptForMsg)}
                        language={language}
                        season={!season || season === 'auto' ? 'festive' : season}
                        stylePreference={stylePreference}
                        onOpenLightbox={() =>
                          setActiveLightboxImage({
                            src: advice.customAiImageUrl!,
                            caption: cardCaption,
                            advice,
                            gender: resolveAdviceGender(advice, prevUserPromptForMsg),
                            msgId: msg.id,
                          })
                        }
                        onRegenerate={() =>
                          handleGenerateAiLook(advice, msg.id, prevUserPromptForMsg || msg.text)
                        }
                      />
                    );
                  })()}

                  {(() => {
                    const outfitFollowUp = sanitizeDisplayFollowUp(
                      advice.followUpQuestion,
                      advice,
                      budgetTier,
                      stylePreference,
                      isUrdu
                    );
                    return outfitFollowUp ? (
                      <div className="rounded-xl bg-secondary/40 border border-border/60 px-3.5 py-2.5 text-sm text-foreground font-medium leading-relaxed">
                        {outfitFollowUp}
                      </div>
                    ) : null;
                  })()}

                  {!msg.isStreaming && renderSlimCompactFooter(activeCardAdvice)}
                </div>
              );
            })}

            {/* Loading Indicator (only shown briefly before the first streamed chunk arrives) */}
            {isConsulting && !isStreamingResponseActive && (
              <div className="liquid-glass-card atelier-loading-shimmer animate-msg-appear w-full max-w-full min-w-0 flex items-center gap-3 rounded-3xl rounded-tl-md border border-border px-5 py-4 text-sm text-muted-foreground">
                <RefreshCw className="h-4 w-4 animate-spin text-primary shrink-0" />
                <span>{consultingStatusText}</span>
              </div>
            )}

            <div ref={chatEndRef} className="h-2 shrink-0" />
          </div>
        </div>

        {/* Unified Zero-Overlap Floating Glass Composer Dock */}
        <div className="liquid-glass-dock shrink-0 z-20 w-full max-w-none px-3 sm:px-5 lg:px-6 pt-1.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="w-full max-w-none space-y-2">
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
                  <span className="h-2 w-2 rounded-full bg-primary animate-ping" />
                  <span>Listening... Tap to stop</span>
                </button>
              </div>
            )}

            {/* 2-Row Compact Floating Frosted Glass Chat Composer */}
            <div className="liquid-glass-capsule flex flex-col w-full rounded-[22px] border px-4 py-2.5 sm:px-5 sm:py-3">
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
                      if (
                        attachments.length === 1 &&
                        attachedImages.length === 0 &&
                        !inputPrompt.trim()
                      ) {
                        analyzeUploadedPhotoSilently(attachments[0].dataUrl, { source: 'upload' });
                      } else {
                        setAttachedImages((prev) => [...prev, ...attachments].slice(0, MAX_CHAT_IMAGES));
                      }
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
                  ref={composerTextareaRef}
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
                  className="w-full min-w-0 min-h-[36px] max-h-32 resize-none [field-sizing:content] border-0 bg-transparent px-1 py-0.5 text-sm leading-relaxed text-foreground focus:outline-none focus:ring-0 placeholder:text-muted-foreground/85"
                />
              </div>

              {/* Bottom Row: Left Action Icons with Vertical Hairlines + Right Consult CTA */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 mt-1.5 border-t border-border/55">
                {/* Bottom-Left: Paperclip | Live Camera | Voice Mic */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Attach Photo Button */}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={attachedImages.length >= MAX_CHAT_IMAGES}
                    className="atelier-btn-press relative flex w-8 h-8 sm:w-9 sm:h-9 shrink-0 items-center justify-center rounded-full border border-transparent text-muted-foreground hover:border-border hover:bg-secondary/75 hover:text-primary disabled:opacity-40 transition cursor-pointer"
                    title={`${t.attachPhoto} (max ${MAX_CHAT_IMAGES})`}
                    aria-label={t.attachPhoto}
                  >
                    <Paperclip size={17} />
                    {attachedImages.length > 0 && (
                      <span className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] leading-none font-bold text-primary-foreground tabular-nums">
                        {attachedImages.length}
                      </span>
                    )}
                  </button>

                  <span aria-hidden="true" className="h-4 w-px bg-border/80 mx-0.5" />

                  {/* Live Camera Style & Grooming Analyzer Button */}
                  <button
                    type="button"
                    onClick={() => {
                      stopAllActiveAudio();
                      stopVoiceInput();
                      setIsLiveCameraOpen(true);
                    }}
                    disabled={isConsulting || isCooldownActive}
                    className="atelier-btn-press flex w-8 h-8 sm:w-9 sm:h-9 shrink-0 items-center justify-center rounded-full border border-transparent text-muted-foreground hover:border-border hover:bg-secondary/75 hover:text-primary disabled:opacity-40 transition cursor-pointer"
                    title="Live Camera"
                    aria-label="Live Camera"
                  >
                    <Camera size={17} />
                  </button>

                  <span aria-hidden="true" className="h-4 w-px bg-border/80 mx-0.5" />

                  {/* Voice Input Mic Button */}
                  <button
                    type="button"
                    onClick={handleVoiceInput}
                    className={`atelier-btn-press flex w-8 h-8 sm:w-9 sm:h-9 shrink-0 items-center justify-center rounded-full border transition cursor-pointer ${
                      isListening
                        ? 'border-primary bg-primary text-primary-foreground shadow-sm animate-pulse'
                        : 'border-transparent text-muted-foreground hover:border-border hover:bg-secondary/75 hover:text-primary'
                    }`}
                    title={isListening ? 'Listening... Tap to stop' : t.voiceListen}
                    aria-label={isListening ? 'Listening... Tap to stop' : t.voiceListen}
                  >
                    {isListening ? <MicOff size={17} /> : <Mic size={17} />}
                  </button>

                  {inputPrompt.length >= 1200 && (
                    <span className="text-sm font-medium text-muted-foreground tabular-nums shrink-0 pl-1">
                      {inputPrompt.length}/{MAX_CHAT_MESSAGE_LENGTH}
                    </span>
                  )}
                </div>

                {/* Bottom-Right: Subtle Clear Session + Primary Consult Capsule CTA */}
                <div className="flex items-center gap-2 shrink-0">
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
                      className="atelier-btn-press liquid-glass-pill inline-flex shrink-0 items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-muted-foreground hover:text-foreground hover:border-primary/45 whitespace-nowrap cursor-pointer"
                      title="Start a fresh styling session"
                    >
                      <span>{language === 'ur' ? '× صاف کریں' : '× Clear'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleSend()}
                    disabled={
                      isConsulting ||
                      isStreamingResponseActive ||
                      isCooldownActive ||
                      (!inputPrompt.trim() && attachedImages.length === 0)
                    }
                    className="atelier-cta-sheen atelier-btn-press flex items-center gap-1.5 rounded-full bg-gradient-brand px-4 sm:px-5 py-1.5 sm:py-2 text-sm font-semibold text-primary-foreground shadow-md transition hover:opacity-94 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isConsulting ? <RefreshCw size={15} className="animate-spin" /> : <Send size={15} />}
                    <span>Consult | مشورہ لیں</span>
                  </button>
                </div>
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
        onTryOn3D={(item) => {
          const targetGender =
            gender === 'women' || latestInferredContext.inferredGender === 'women'
              ? 'female'
              : 'male';
          const mapped = wardrobeItemToStudioActions(item, targetGender);
          if (mapped.actions.length > 0) {
            setPendingStudioActions(mapped.actions);
          }
          setIsWardrobeOpen(false);
          setIs3dRunwayOpen(true);
        }}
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
        wardrobeItems={wardrobeItems}
        onSaveWardrobeItem={handleSaveWardrobeItem}
        onDeleteWardrobeItem={handleDeleteWardrobeItem}
        onOpenLiveVoice={() => setIsLiveVoiceOpen(true)}
        onOpenPhotoTryOn={({ personImageUrl, outfitDescription }) => {
          setTryOnPrefill({
            personImageUrl,
            description: outfitDescription,
            nonce: Date.now(),
          });
          setIs3dRunwayOpen(false);
          setIsUnifiedTryOnOpen(true);
        }}
        pendingStudioActions={pendingStudioActions}
        onConsumeStudioActions={() => setPendingStudioActions([])}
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
        manualGender={manualGender}
        inferredGender={inferredGender}
        photoMemoryGender={photoMemory?.gender || null}
        mainChatHistory={messages
          .filter((m) => !m.isStreaming && (m.role === 'user' || m.role === 'bot'))
          .slice(-16)
          .map((m) => ({
            role: m.role === 'user' ? 'user' : 'assistant',
            text: m.role === 'user' ? String(m.text || '') : String(m.advice?.intro || ''),
          }))
          .filter((t) => Boolean(t.text.trim()))}
        onInferredGenderDetected={(g) => {
          inferredGenderRef.current = g;
          setInferredGender(g);
        }}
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
          analyzeUploadedPhotoSilently(capturedDataUrl, { source: 'camera' });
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
