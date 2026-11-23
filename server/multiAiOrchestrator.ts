import { GoogleGenAI, Type } from '@google/genai';

export type SupportedLanguage = 'en' | 'roman' | 'ur' | 'hi';
export type AIProviderId = 'gemini' | 'groq' | 'huggingface' | 'local-fallback';
export type FormatMode =
  | 'lookbook_cards'
  | 'comparison_table'
  | 'grooming_routine'
  | 'darzi_slip'
  | 'quick_checklist'
  | 'visual_audit'
  | 'chat';
export type UserIntentType =
  | 'casual_greeting'
  | 'detail_elaboration'
  | 'fashion_education'
  | 'color_matching'
  | 'footwear_pairing'
  | 'grooming_skincare_hair'
  | 'single_outfit'
  | 'multi_outfit'
  | 'trend_search'
  | 'shopping_places'
  | 'photo_audit'
  | 'image_generation'
  | 'non_fashion';

export interface ValidatedImageInput {
  mimeType: string;
  base64Data: string;
  dataUrl: string;
  sizeBytes: number;
}

export const MAX_CHAT_IMAGES = 4;
export const MAX_SINGLE_IMAGE_BYTES = 4.5 * 1024 * 1024;
export const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

// Strict Free-Tier-Only Provider & Model Registry
export const PROVIDERS_CONFIG = {
  gemini: {
    text: 'gemini-3.1-flash-lite',
    textFallback: ['gemini-2.5-flash-lite', 'gemini-4-hydrogen'], // Silent high-availability fallback chain
    vision: 'gemini-3.1-flash-lite',
    visionFallback: ['gemini-2.5-flash-lite', 'gemini-4-hydrogen'],
    tts: 'gemini-3.8-flash-tts',
    ttsFallback: ['gemini-3.8-flash-lite-tts'],
    image: 'gemini-2.5-flash-image',
  },
  groq: {
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    primaryText: 'llama-3.3-70b-versatile',
    fastText: 'llama-3.1-8b-instant',
    vision: 'meta-llama/llama-4-scout-17b-16e-instruct',
  },
  huggingface: {
    routerImageUrl: 'https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell',
    imageModel: 'black-forest-labs/FLUX.1-schnell',
  },
  openrouter: {
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    models: [
      'meta-llama/llama-3.3-70b-instruct:free',
      'google/gemma-3-27b-it:free',
      'openrouter/free',
    ],
  },
  cloudflare: {
    imageModel: '@cf/black-forest-labs/flux-1-schnell',
  },
} as const;

export const AGE_LABELS: Record<string, string> = {
  auto: 'Auto-Detect (Contextual)',
  teen: 'Teens (13–17 yrs)',
  uni: 'Young Adults (18–24 yrs)',
  pro: 'Professionals / Corporate (25–39 yrs)',
  mature: 'Mature / Seniors (40+ yrs)',
};

export interface AutoDetectedContext {
  resolvedGender: string;
  resolvedAge: string;
  occasion: string;
  climate: string;
  budget: string;
  isAutoGender: boolean;
  isAutoAge: boolean;
  modeLabel: string;
}

export function detectAutoContextServer(params: {
  prompt: string;
  explicitGender: string;
  explicitAge: string;
  explicitSeason: string;
}): AutoDetectedContext {
  const p = (params.prompt || '').toLowerCase();
  const isAutoGender = !params.explicitGender || params.explicitGender === 'auto';
  const isAutoAge = !params.explicitAge || params.explicitAge === 'auto';

  let resolvedGender = params.explicitGender || 'auto';
  if (isAutoGender) {
    const womenCues =
      /\b(women|woman|female|girl|bride|bridal|dulhan|baji|sis|sister|mother|ami|lehenga|lehnga|sharara|gharara|anarkali|saree|sari|kurti|dupatta|chiffon|organza|lawn\s*suit|jhumka|kundan|polki|matha\s*patti|chooriyan|bangles|heels|khussa|makeup|lipstick|eyeliner|kajal|henna|ladies|zanana|behen)\b/i;
    const menCues =
      /\b(men|man|male|boy|guy|groom|dulha|bhai|brother|father|abbu|sherwani|prince\s*coat|waistcoat|boski|latha|peshawari|beard|darhi|daari|mustache|cheekline|taper\s*fade|chinos|loafers|monk\s*strap|chelsea\s*boots|mardana|gentleman|larkon|larka)\b/i;
    const isW = womenCues.test(p);
    const isM = menCues.test(p);
    if (isW && !isM) resolvedGender = 'women';
    else if (isM && !isW) resolvedGender = 'men';
    else resolvedGender = 'smart-inferred (examine prompt or photo)';
  }

  let resolvedAge = params.explicitAge || 'auto';
  if (isAutoAge) {
    if (/\b(teen|school|matric|o[-\s]?levels|a[-\s]?levels|14|15|16|17)\b/i.test(p)) {
      resolvedAge = 'teen (13–17 yrs)';
    } else if (/\b(office|corporate|interview|meeting|job|executive|boss|manager|clinic|26|28|30|32|35)\b/i.test(p)) {
      resolvedAge = 'pro (25–39 yrs)';
    } else if (/\b(uncle|aunt|father|mother|abbu|ami|senior|45|50|55|60|mature|elder)\b/i.test(p)) {
      resolvedAge = 'mature (40+ yrs)';
    } else {
      resolvedAge = 'uni / young adult (18–26 yrs)';
    }
  }

  let occasion = 'General Styling';
  if (/\b(mehndi|mayun|dholki)\b/i.test(p) && /\b(barat|baraat|walima|valima)\b/i.test(p)) {
    occasion = 'Multi-Day Wedding (Mehndi/Barat/Walima)';
  } else if (/\b(walima|valima)\b/i.test(p)) occasion = 'Walima Reception';
  else if (/\b(barat|baraat)\b/i.test(p)) occasion = 'Barat Ceremony';
  else if (/\b(mehndi|mayun|dholki)\b/i.test(p)) occasion = 'Mehndi / Dholki';
  else if (/\b(nikkah|nikah)\b/i.test(p)) occasion = 'Nikkah Ceremony';
  else if (/\b(eid|festive|shaadi|shadi|wedding)\b/i.test(p)) occasion = 'Festive / Wedding';
  else if (/\b(jummah|friday)\b/i.test(p)) occasion = 'Jummah Prayer';
  else if (/\b(interview|office|corporate|presentation)\b/i.test(p)) occasion = 'Corporate / Interview';
  else if (/\b(uni|university|campus|college|daily|casual)\b/i.test(p)) occasion = 'Uni & Daily Casual';

  let climate = SEASON_FABRIC_GUIDES[params.explicitSeason] ? params.explicitSeason : 'festive';
  if (/\b(karachi|humid|humidity|garmi|summer|june|july|august|heat|sweat|pasina)\b/i.test(p)) {
    climate = 'Warm / Humid Summer';
  } else if (/\b(winter|sardi|december|january|islamabad|murree|cold|chill|fog|shawl|velvet)\b/i.test(p)) {
    climate = 'Winter / Crisp Evening';
  } else if (/\b(monsoon|rain|barsat)\b/i.test(p)) {
    climate = 'Monsoon / Humid Rain';
  } else {
    climate =
      params.explicitSeason === 'summer'
        ? 'Warm Summer'
        : params.explicitSeason === 'winter'
        ? 'Cool Winter'
        : params.explicitSeason === 'monsoon'
        ? 'Humid Monsoon'
        : 'All-Season Festive';
  }

  const budgetMatch = p.match(/(?:pkr|rs\.?)\s*[\d,]+(?:\s*k)?|\b\d{1,3}\s*k\b|\bunder\s+\d{4,6}\b/i);
  const budget = budgetMatch ? budgetMatch[0].toUpperCase() : 'Flexible Tiered PKR';

  return {
    resolvedGender,
    resolvedAge,
    occasion,
    climate,
    budget,
    isAutoGender,
    isAutoAge,
    modeLabel: isAutoGender || isAutoAge ? 'Auto-Detected Context' : 'Custom Filter Mode',
  };
}

export const LANG_DESCRIPTIONS: Record<SupportedLanguage, string> = {
  en: 'Warm, articulate, authoritative English naturally woven with authentic South Asian tailoring & cultural fashion terminology (wash-and-wear, boski, khaddar, cotton-net, ban collar, chaak, kurta, sherwani, Peshawari chappal, khussa, dupatta, undertone)',
  roman: 'Warm, natural, exhibition-grade Pakistani Roman Urdu (Urdu written phonetically in clear Latin script mixed seamlessly with authentic Pakistani fashion terms like boski, khaddar, wash-and-wear, ban collar, tapered trouser, Peshawari chappal, undertone, cheekline — e.g. "Aap ki skin tone aur mausam ke hisaab se...")',
  ur: 'Fluent, polite, culturally refined Urdu in clean Nastaliq script (اردو رسم الخط) using authentic tailoring and grooming terms',
  hi: 'Warm, articulate everyday conversational Hindi written cleanly in Devanagari script (हिन्दी देवनागरी लिपि) with natural cultural styling vocabulary',
};

export const SEASON_FABRIC_GUIDES: Record<string, string> = {
  summer:
    'Summer Heat (Garmi): Prioritize breathable, lightweight, airy fabrics (Swiss Lawn, Cambric, Pure Cotton, Light Voile, Latha, Boski). Never recommend velvet or heavy wool for hot weather.',
  winter:
    'Winter Chill (Sardi): Prioritize insulating, rich cold-weather fabrics (Velvet, Pashmina, Marina, Heavy Karandi, Cashmere Blends, Tweed Waistcoats).',
  monsoon:
    'Monsoon (Barsat): Prioritize humidity-resistant, quick-dry, wrinkle-resistant fabrics (Wash-and-Wear micro-twill, Poly-Viscose blends, Lightweight Chiffon, Georgette).',
  festive:
    'Festive / Shadi Season: Ceremonial fabrics (Pure Raw Silk, Banarsi Brocade, Jamawar, Organza with Tilla/Gota, Embroidered Velvet, Katan Silk) balanced to climate.',
};

export const STYLE_DESCRIPTIONS: Record<string, string> = {
  traditional:
    'Traditional South Asian Heritage (classical silhouettes like kalidar, sherwani, straight shalwar, authentic embroidery, gota, tilla, handloom weaves)',
  minimalist:
    'Minimalist & Quiet Luxury (clean geometric cuts, solid matte fabrics, tonal or monochrome palettes, understated refinement)',
  fusion:
    'Modern Eastern-Western Fusion (short kurtas with tailored trousers or denim, loafers or clean sneakers, overshirts, contemporary layering)',
  luxury:
    'Luxury Haute Formal (bespoke raw silk, Banarsi brocade, statement waistcoats, deep jewel palettes, ceremonial craft)',
};

// Module-level provider/model health & cooldown registry
let lastSuccessfulTextModel: string = PROVIDERS_CONFIG.gemini.text;
const modelCooldownUntil = new Map<string, number>();

export function getLastSuccessfulModel(): string {
  return lastSuccessfulTextModel;
}

export function setLastSuccessfulModel(model: string): void {
  lastSuccessfulTextModel = model;
}

export function isModelRateLimited(model: string): boolean {
  const until = modelCooldownUntil.get(model) || 0;
  if (until <= Date.now()) {
    if (until > 0) modelCooldownUntil.delete(model);
    return false;
  }
  return true;
}

export function isQuotaOrRateLimitError(err: any): boolean {
  const msg = String(err?.message || err || '');
  const status = err?.status || err?.code;
  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('Quota exceeded') ||
    msg.toLowerCase().includes('rate limit') ||
    msg.toLowerCase().includes('too many requests')
  );
}

export function parseRetryDelayMs(err: any): number {
  const msg = String(err?.message || '');
  const secMatch = msg.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i);
  if (secMatch) {
    const ms = Math.ceil(parseFloat(secMatch[1]) * 1000);
    return Math.min(Math.max(ms, 60_000), 24 * 60 * 60 * 1000);
  }
  const hmsMatch = msg.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i);
  if (hmsMatch && (hmsMatch[1] || hmsMatch[2] || hmsMatch[3])) {
    const h = parseInt(hmsMatch[1] || '0', 10);
    const m = parseInt(hmsMatch[2] || '0', 10);
    const s = parseFloat(hmsMatch[3] || '0');
    const ms = Math.ceil((h * 3600 + m * 60 + s) * 1000);
    if (ms > 0) return Math.min(Math.max(ms, 60_000), 24 * 60 * 60 * 1000);
  }
  if (msg.includes('PerDay') || msg.includes('GenerateRequestsPerDay') || msg.includes('TPD')) {
    return 60 * 60 * 1000;
  }
  return 2 * 60 * 1000;
}

export function handleModelError(context: string, model: string, err: any): void {
  if (isQuotaOrRateLimitError(err)) {
    const delayMs = parseRetryDelayMs(err);
    modelCooldownUntil.set(model, Date.now() + delayMs);
    const mins = Math.max(1, Math.round(delayMs / 60000));
    console.info(`[${context}] Model ${model} hit rate/quota limit; cooling down ~${mins}m.`);
  } else {
    console.warn(`[${context}] Model ${model} failed:`, err?.message?.slice(0, 220) || err);
  }
}

export function getOrderedModels(preferred: string[]): string[] {
  const unique = Array.from(new Set(preferred.filter(Boolean)));
  const available = unique.filter((m) => !isModelRateLimited(m));
  if (available.length > 0) return available;
  return unique.sort((a, b) => (modelCooldownUntil.get(a) || 0) - (modelCooldownUntil.get(b) || 0));
}

export function getActiveCooldowns() {
  return Array.from(modelCooldownUntil.entries())
    .filter(([, until]) => until > Date.now())
    .map(([model, until]) => ({ model, retryAfterSec: Math.ceil((until - Date.now()) / 1000) }));
}

export function getProviderHealthSummary() {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 5);
  const hasGroq = Boolean(process.env.GROQ_API_KEY && process.env.GROQ_API_KEY.trim().length > 5);
  const hasHf = Boolean(process.env.HF_API_TOKEN && process.env.HF_API_TOKEN.trim().length > 5);

  const cooled = getActiveCooldowns().map((c) => c.model);
  return {
    gemini: {
      configured: hasGemini,
      primaryModel: PROVIDERS_CONFIG.gemini.text,
      fallbackModel: PROVIDERS_CONFIG.gemini.textFallback[0],
      visionModel: PROVIDERS_CONFIG.gemini.vision,
      cooledDownModels: cooled.filter((m) => m.startsWith('gemini')),
    },
    groq: {
      configured: hasGroq,
      primaryModel: PROVIDERS_CONFIG.groq.primaryText,
      fastModel: PROVIDERS_CONFIG.groq.fastText,
      visionModel: PROVIDERS_CONFIG.groq.vision,
      cooledDownModels: cooled.filter((m) => !m.startsWith('gemini') && !m.startsWith('black-forest')),
    },
    huggingface: {
      configured: hasHf,
      imageModel: PROVIDERS_CONFIG.huggingface.imageModel,
      optional: true as const,
    },
  };
}

export function withTimeout<T>(promise: Promise<T>, ms = 20000, label = 'AI API'): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`${label} call timed out after ${ms}ms`)), ms)),
  ]);
}

export function extractJsonFromText(raw: string): any {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced && fenced[1]) {
      try {
        return JSON.parse(fenced[1].trim());
      } catch {
        // continue
      }
    }
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        // continue
      }
    }
    return null;
  }
}

/**
 * Strips control characters, caps prompt length at 1,500 chars, and neutralizes prompt-injection markers.
 */
export function sanitizeServerPrompt(input: unknown, maxLength = 1500): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u0008\u000B-\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '')
    .trim()
    .slice(0, maxLength);
}

// Validate up to MAX_CHAT_IMAGES base64 uploads cleanly
export function validateAndNormalizeImages(
  singleImage?: unknown,
  multiImages?: unknown
): { images: ValidatedImageInput[]; error?: string } {
  const rawList: string[] = [];
  if (Array.isArray(multiImages)) {
    for (const item of multiImages) {
      if (typeof item === 'string' && item.trim()) rawList.push(item.trim());
    }
  }
  if (typeof singleImage === 'string' && singleImage.trim()) {
    if (!rawList.includes(singleImage.trim())) rawList.unshift(singleImage.trim());
  }

  if (rawList.length === 0) return { images: [] };
  if (rawList.length > MAX_CHAT_IMAGES) {
    return {
      images: [],
      error: `Too many images uploaded (${rawList.length}). Maximum allowed is ${MAX_CHAT_IMAGES} images per request.`,
    };
  }

  const normalized: ValidatedImageInput[] = [];
  for (let i = 0; i < rawList.length; i++) {
    const raw = rawList[i];
    const match = raw.match(/^data:([^;]+);base64,(.+)$/s);
    if (!match) {
      return {
        images: [],
        error: `Image ${i + 1} is not a valid base64 data URL. Supported formats: JPG, JPEG, PNG, WEBP.`,
      };
    }
    const mimeType = match[1].trim().toLowerCase();
    const normalizedMime = mimeType === 'image/jpg' ? 'image/jpeg' : mimeType;
    if (!ALLOWED_IMAGE_MIMES.has(normalizedMime)) {
      return {
        images: [],
        error: `Unsupported image format "${mimeType}" for image ${i + 1}. Please upload JPG, PNG, or WEBP.`,
      };
    }
    const cleanBase64 = match[2].replace(/\s+/g, '');
    const estimatedBytes = Math.floor((cleanBase64.length * 3) / 4);
    if (estimatedBytes > MAX_SINGLE_IMAGE_BYTES) {
      return {
        images: [],
        error: `Image ${i + 1} exceeds the 4.5MB limit (${(estimatedBytes / (1024 * 1024)).toFixed(1)}MB). Please upload a smaller image.`,
      };
    }
    normalized.push({
      mimeType: normalizedMime,
      base64Data: cleanBase64,
      dataUrl: `data:${normalizedMime};base64,${cleanBase64}`,
      sizeBytes: estimatedBytes,
    });
  }

  return { images: normalized };
}

// Language Auto-Detector supporting English, Urdu script, Hindi (Devanagari & Hinglish), and Roman Urdu
export function detectUserLanguage(
  prompt: string,
  fallbackLanguage: SupportedLanguage = 'roman'
): SupportedLanguage {
  const text = (prompt || '').trim();
  if (!text) return fallbackLanguage;

  // 1. Devanagari script -> Hindi
  if (/[\u0900-\u097F]/.test(text)) return 'hi';

  // 2. Arabic / Urdu Nastaliq script -> Urdu
  if (/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text)) return 'ur';

  const lower = text.toLowerCase();

  // 3. Explicit Hindi Romanized cues
  const hindiRomanMatches =
    lower.match(
      /\b(namaste|kapde|kapdon|kaunsa|kaunsi|kaunse|pehnu|pehenna|pahenna|chahiye|bataiye|samjhaiye|dikhaiye|tyohar|diwali|holi|ladka|ladki|sundar|achha|accha|bahut|mein|mujhe|kaise|lagunga|lagungi|shadi|vivah|sagai)\b/g
    ) || [];

  // 4. Explicit Roman Urdu cues
  const romanUrduMatches =
    lower.match(
      /\b(assalam|salam|aoa|walaikum|shukriya|jazakallah|mujhe|mujhay|aap|mein|karna|chahiye|batao|batayein|bata|dikhao|dikha|kapray|kapra|jora|shaadi|shadi|nikkah|walima|mehndi|kya|kaise|kaisa|kaisi|konsa|konsi|pehnun|pehnu|behtar|behter|acha|achha|bohot|bohat|nahi|theek|sahi|aur|mein|hai|hain|raha|rahe|karun|karen)\b/g
    ) || [];

  if (fallbackLanguage === 'hi' && hindiRomanMatches.length > 0) return 'hi';

  // Strong Hindi-only lexical words override Roman Urdu when sidebar is 'hi' or unambiguous Hindi markers dominate
  const strongHindiOnly = /\b(namaste|diwali|holi|tyohar|vivah|sagai|kapde|kapdon|kaunsa|kaunsi|bataiye|samjhaiye|dikhaiye|sundar|pehenna|ladka|ladki)\b/i.test(
    lower
  );
  if (strongHindiOnly) return 'hi';

  if (romanUrduMatches.length >= 2) return fallbackLanguage === 'hi' ? 'hi' : 'roman';
  if (romanUrduMatches.length === 1 && text.split(/\s+/).length <= 5) {
    return fallbackLanguage === 'hi' ? 'hi' : 'roman';
  }

  // Standard ASCII English check
  const englishMatches =
    lower.match(
      /\b(what|which|how|why|should|would|could|wear|wearing|outfit|dress|style|styling|fashion|grooming|skincare|haircut|beard|color|colors|shoes|boots|sneakers|formal|casual|smart|office|wedding|summer|winter|best|recommend|suggest|explain|please|hello|hi|hey|thanks|about|between|make|create|show)\b/g
    ) || [];
  if (englishMatches.length >= 1 && romanUrduMatches.length === 0 && hindiRomanMatches.length === 0) {
    return 'en';
  }

  return fallbackLanguage;
}

export interface IntentAnalysis {
  intent: UserIntentType;
  requestedFormatMode: FormatMode;
  complexity: 'simple' | 'complex';
  wantsImageGeneration: boolean;
  wantsReferencePhotos: boolean;
  wantsPlaces: boolean;
  wantsTrendSearch: boolean;
  isNonFashion: boolean;
  needsGroomingDisclaimer: boolean;
  detectedLanguage: SupportedLanguage;
}

export function analyzeConsultationIntent(
  prompt: string,
  imageCount: number,
  fallbackLanguage: SupportedLanguage
): IntentAnalysis {
  const p = (prompt || '').trim();
  const lower = p.toLowerCase();
  const detectedLanguage = detectUserLanguage(p, fallbackLanguage);

  const wantsImageGeneration =
    /\b(generate|create|draw|render|design\s+(?:an?\s+)?(?:image|visual|concept|outfit\s+image)|make\s+(?:an?\s+)?(?:image|picture|visual|concept)|tasveer\s+banao|image\s+banao|photo\s+banao|tasveer\s+banayein|च[िी]त्र\s*बना|तस्वीर\s*बना)\b/i.test(
      p
    );

  const wantsReferencePhotos =
    !wantsImageGeneration &&
    /\b(pic|pics|picture|pictures|photo|photos|tasveer|tasweer|image|images|visual|visuals|dikhao|dikha|dikhaiye|show me|find.*(?:outfit|image|pic|photo)|search.*(?:outfit|image|pic|photo)|google.*image|reference|samples?|examples?|ideas dikhao|तस्वीर\s*दिखा)\b/i.test(
      p
    );

  const wantsPlaces =
    /\b(bazaar|bazar|market|markets|shop|shops|shopping|boutique|boutiques|store|stores|mall|malls|near me|kahan se|where to buy|kahan milega|kahan milte|location|map|directions)\b/i.test(
      p
    );

  const wantsTrendSearch =
    wantsReferencePhotos ||
    /\b(trend|trends|trending|2025|2026|collection|brand|brands|popular|current|latest|khaadi|sapphire|sana safinaz|maria\.?b)\b/i.test(
      p
    );

  const isPureGreeting =
    imageCount === 0 &&
    /^(assalam|salam|aoa|hi|hello|hey|namaste|kya hal|kaise ho|how are you|thanks|shukriya|dhanyawad|jazakallah|ok|okay|ji|haan|theek)\b/i.test(
      lower
    ) &&
    lower.split(/\s+/).length <= 7 &&
    !/\b(detail|batao|samjhao|explain|fabric|color|colour|kurta|suit|outfit|grooming|hair|beard|skin|shoe|budget)\b/i.test(
      lower
    );

  const isDetailElaboration =
    imageCount === 0 &&
    /\b(detail\s*(mein|me|ma|main)?|aur\s*batao|mazeed\s*batao|explain\s*(more|in\s*detail)?|tell\s*me\s*more|vistaar|tafseel|step\s*by\s*step|break\s*(it\s*)?down|aage\s*batao|kyun|why\s*(does|this|so)|kaise\s*pair|how\s*to\s*(style|pair|layer)|same\s*in\s*another|cheaper\s*version|iska\s*matlab)\b/i.test(
      lower
    );

  const isNonFashion =
    imageCount === 0 &&
    /\b(python|javascript|react code|html code|sql query|calculus|algebra|prime minister|election|stock market|bitcoin|crypto|recipe for biryani|cook pasta|cricket score|world cup)\b/i.test(
      lower
    ) &&
    !/\b(wear|outfit|dress|fashion|style|groom|kurta|shirt|suit|skin|hair|beard|color)\b/i.test(lower);

  const isGroomingTopic =
    /\b(skin\s?care|acne|pimple|dark circles|moisturizer|sunscreen|cleanser|hair\s?fall|dandruff|scalp|haircut|hairstyle|hair\s?care|taper|fade|beard|darhi|daari|shave|hygiene|grooming|deodorant|perfume|attar|oud|fragrance|face shape|चेहरा|बाल|त्वचा|दाढ़ी)\b/i.test(
      p
    );

  const isSkincareOrScalpHealth =
    /\b(skin\s?care|acne|pimple|rash|eczema|oily skin|dry skin|pigmentation|dark spots|dark circles|hair\s?fall|dandruff|scalp|itchy|sunscreen|retinol|salicylic|niacinamide|serum|beard growth|त्वचा|मुंहासे|झाइयां)\b/i.test(
      p
    );

  const isOutfitRequest =
    /\b(outfit|clothes|clothing|dress|suit|kapr|jora|shalwar|kurta|kameez|sherwani|lehenga|lehnga|gharara|sharara|anarkali|saree|sari|kurti|blazer|tuxedo|hoodie|jeans|chinos|shirt|wardrobe|capsule|eid|wedding|shaadi|shadi|nikkah|nikah|barat|walima|mehndi|office wear|interview outfit|uni wear|travel outfit|pehn|कपड़े|कुर्ता|शेरवानी|साड़ी|लहंगा|look|upgrade|budget|alternatives|option)\b/i.test(
      p
    );

  const isColorTopic = /\b(color|colour|rang|skin tone|undertone|wheatish|fair|deep|shade|palette|contrast|match|रंग)\b/i.test(
    p
  );
  const isShoesTopic = /\b(shoe|shoes|footwear|khussa|peshawari|chappal|sneaker|loafer|oxford|boot|sandal|joota|monk|जूते)\b/i.test(p);
  const isFabricOrCutTopic = /\b(fabric|kapra|boski|khaddar|wash\s*and\s*wear|cotton[-\s]?net|lawn|karandi|raw silk|latha|collar|darzi|tailor|cut|fit|taper|layering|silai)\b/i.test(p);
  const isEducation =
    /\b(what is|difference between|compare|vs|meaning of|define|explain|difference|kya hota hai|faraq|फर्क|क्या होता है)\b/i.test(
      p
    );

  const isMultiDayOrComparison =
    (/\b(mehndi|mayun|dholki)\b/i.test(lower) && /\b(barat|baraat|walima|valima)\b/i.test(lower)) ||
    /\b(comparison|compare|table|vs|3[-\s]?day|multi[-\s]?day|faraq)\b/i.test(lower);

  const isDarziSlipRequest = /\b(darzi\s*slip|tailor\s*slip|darzi\s*parchi|measurement|naap|stitching\s*guide)\b/i.test(lower);
  const isChecklistRequest = /\b(checklist|packing|rules|routine|step\s*by\s*step)\b/i.test(lower);

  let intent: UserIntentType = 'fashion_education';
  if (isNonFashion) intent = 'non_fashion';
  else if (wantsImageGeneration) intent = 'image_generation';
  else if (imageCount > 0) intent = 'photo_audit';
  else if (isPureGreeting) intent = 'casual_greeting';
  else if (isMultiDayOrComparison) intent = 'multi_outfit';
  else if (isDetailElaboration && !isOutfitRequest) intent = 'detail_elaboration';
  else if (wantsPlaces && !isOutfitRequest) intent = 'shopping_places';
  else if (wantsTrendSearch) intent = 'trend_search';
  else if (isGroomingTopic && !isOutfitRequest) intent = 'grooming_skincare_hair';
  else if (isShoesTopic && !isOutfitRequest) intent = 'footwear_pairing';
  else if (isColorTopic && !isOutfitRequest) intent = 'color_matching';
  else if (isEducation && !isOutfitRequest) intent = 'fashion_education';
  else if (/\b(budget|capsule|week|days|multiple|options|alternatives|comparisons?|compare)\b/i.test(lower) && isOutfitRequest)
    intent = 'multi_outfit';
  else if (isOutfitRequest) intent = 'single_outfit';
  else if (wantsPlaces) intent = 'shopping_places';
  else if (isDetailElaboration) intent = 'detail_elaboration';

  let requestedFormatMode: FormatMode = 'lookbook_cards';
  if (isNonFashion || isPureGreeting) requestedFormatMode = 'chat';
  else if (imageCount > 0) requestedFormatMode = 'visual_audit';
  else if (isMultiDayOrComparison) requestedFormatMode = 'comparison_table';
  else if (isDarziSlipRequest) requestedFormatMode = 'darzi_slip';
  else if (intent === 'grooming_skincare_hair') requestedFormatMode = 'grooming_routine';
  else if (isChecklistRequest && !isOutfitRequest) requestedFormatMode = 'quick_checklist';
  else if (isOutfitRequest || intent === 'color_matching' || intent === 'footwear_pairing' || intent === 'detail_elaboration' || intent === 'trend_search') {
    requestedFormatMode = 'lookbook_cards';
  }

  // Complexity classification: reserves Groq dual cross-verification for genuinely deep/complex tasks
  const wordCount = p.split(/\s+/).filter(Boolean).length;
  const hasMultiConstraints =
    [/budget|pkr|rs|cheap|under/i, /summer|winter|garmi|sardi|humid|karachi|lahore|monsoon/i, /skin|tone|body|tall|short|slim|heavy/i, /wedding|nikkah|barat|walima|office|interview|uni/i].filter(
      (rx) => rx.test(lower)
    ).length >= 2;

  const isComplex =
    imageCount > 1 ||
    intent === 'multi_outfit' ||
    intent === 'detail_elaboration' ||
    intent === 'grooming_skincare_hair' ||
    hasMultiConstraints ||
    isDetailElaboration ||
    isFabricOrCutTopic ||
    (isOutfitRequest && (wordCount >= 10 || isColorTopic)) ||
    /\b(detail|step by step|routine|complete|comparison|compare|table|guide|capsule|mistake|why|layering|undertone)\b/i.test(lower);

  return {
    intent,
    requestedFormatMode,
    complexity: isComplex && !isNonFashion && intent !== 'casual_greeting' ? 'complex' : 'simple',
    wantsImageGeneration,
    wantsReferencePhotos,
    wantsPlaces,
    wantsTrendSearch,
    isNonFashion,
    needsGroomingDisclaimer: isSkincareOrScalpHealth || (intent === 'grooming_skincare_hair' && isSkincareOrScalpHealth),
    detectedLanguage,
  };
}

export function getGroomingDisclaimer(lang: SupportedLanguage): string {
  switch (lang) {
    case 'ur':
      return 'نوٹ: یہ عمومی گرومنگ اور اسکن کیئر رہنمائی ہے۔ اگر آپ کو شدید ایکنی، الرجی یا بال گرنے کا طبی مسئلہ ہو تو مستند ڈرماٹولوجسٹ سے مشورہ کریں۔';
    case 'hi':
      return 'नोट: यह सामान्य ग्रूमिंग और स्किनकेयर सलाह है। किसी भी गंभीर त्वचा, स्कैल्प या एलर्जी की समस्या के लिए कृपया त्वचा विशेषज्ञ (डर्मेटोलॉजिस्ट) से सलाह लें।';
    case 'roman':
      return 'Note: Yeh general grooming aur skincare guidance hai. Agar aapko severe acne, allergy ya hair-fall ka medical issue ho toh dermatologist se zaroor consult karein.';
    default:
      return 'Note: This is general cosmetic grooming and skincare guidance. For persistent acne, scalp irritation, or medical skin/hair concerns, please consult a qualified dermatologist.';
  }
}

// =========================================================
// Groq Free-Tier API Integration (OpenAI-Compatible REST)
// =========================================================
export async function callGroqChatCompletion(params: {
  model: string;
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: any }>;
  jsonMode?: boolean;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) throw new Error('GROQ_API_KEY is not configured');

  const body: any = {
    model: params.model,
    messages: params.messages,
    temperature: params.temperature ?? 0.45,
    max_tokens: params.maxTokens ?? 4096,
  };
  if (params.jsonMode) {
    body.response_format = { type: 'json_object' };
  }

  const resp = await fetch(PROVIDERS_CONFIG.groq.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(params.timeoutMs ?? 28000),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    const err: any = new Error(`Groq HTTP ${resp.status}: ${errText.slice(0, 260)}`);
    err.status = resp.status;
    throw err;
  }

  const data: any = await resp.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content || typeof content !== 'string') {
    throw new Error(`Groq returned empty content from ${params.model}`);
  }
  return content;
}

// Selective Cross-Verification & Conflict Resolution with Groq (llama-3.3-70b-versatile)
export async function verifyAndRefineWithGroq(params: {
  userPrompt: string;
  draftAdvice: any;
  gender: string;
  ageGroup: string;
  season: string;
  stylePreference: string;
  detectedLanguage: SupportedLanguage;
  intent: UserIntentType;
}): Promise<{ draft: any; verifiedBy: string | null }> {
  const hasGroq = Boolean(process.env.GROQ_API_KEY?.trim());
  const verifyModel = PROVIDERS_CONFIG.groq.primaryText;

  if (!hasGroq || isModelRateLimited(verifyModel)) {
    return { draft: params.draftAdvice, verifiedBy: null };
  }

  try {
    const verificationPrompt = `You are a Senior Fashion & Grooming Quality Reviewer verifying a draft response before showing it to the user.

USER REQUEST: "${params.userPrompt}"
CONTEXT: Gender=${params.gender}, Age=${params.ageGroup}, Season=${params.season}, Style=${params.stylePreference}, ExpectedLanguage=${LANG_DESCRIPTIONS[params.detectedLanguage]}, Intent=${params.intent}

DRAFT RESPONSE JSON:
${JSON.stringify({
  responseType: params.draftAdvice.responseType,
  formatMode: params.draftAdvice.formatMode,
  intro: params.draftAdvice.intro,
  curatedOptionsCount: Array.isArray(params.draftAdvice.curatedOptions) ? params.draftAdvice.curatedOptions.length : 0,
  firstOption: Array.isArray(params.draftAdvice.curatedOptions) ? params.draftAdvice.curatedOptions[0] : undefined,
  top: params.draftAdvice.top,
  bottom: params.draftAdvice.bottom,
  footwear: params.draftAdvice.footwear,
  accessories: params.draftAdvice.accessories,
  color: params.draftAdvice.color,
  fabricRecommendation: params.draftAdvice.fabricRecommendation,
  darziTip: params.draftAdvice.darziTip,
  photoObservations: params.draftAdvice.photoObservations,
  groomingTips: params.draftAdvice.groomingTips,
}).slice(0, 4200)}

AUDIT CHECKLIST:
1. Direct Relevance & 360 Depth: Did it address every constraint (event, climate/city, PKR budget, age, gender, skin undertone)? If it is an outfit/event/upgrade request, does it provide 3–4 curated options with fabric, color harmony, shoes, accessories, hair, grooming/makeup, fragrance, posture/etiquette, and darzi precision?
2. Language Consistency: Is it written fluently in the requested/detected language (${params.detectedLanguage})?
3. Climate & Cultural Logic: Any seasonal contradiction (e.g., velvet in humid Karachi summer) or gender contradiction?
4. Honesty: Zero fake URLs or fabricated inventory.

Return ONLY valid JSON:
{
  "approved": boolean,
  "issuesFound": string[],
  "improvedIntro": string (ONLY if approved is false and intro needed richer depth/clarity; otherwise ""),
  "improvedFabric": string (ONLY if season/fabric mismatch or lacking reasoning; otherwise ""),
  "improvedAccessories": string (ONLY if gender/accessory mismatch; otherwise "")
}`;

    const raw = await callGroqChatCompletion({
      model: verifyModel,
      messages: [
        { role: 'system', content: 'Return strict JSON only. Ensure explanations are warm, deeply informative, and non-superficial.' },
        { role: 'user', content: verificationPrompt },
      ],
      jsonMode: true,
      temperature: 0.25,
      maxTokens: 1200,
      timeoutMs: 12000,
    });

    const review = extractJsonFromText(raw);
    if (review && typeof review.approved === 'boolean') {
      const updated = { ...params.draftAdvice };
      if (!review.approved) {
        if (typeof review.improvedIntro === 'string' && review.improvedIntro.trim().length > 15) {
          updated.intro = review.improvedIntro.trim();
        }
        if (typeof review.improvedFabric === 'string' && review.improvedFabric.trim()) {
          updated.fabricRecommendation = review.improvedFabric.trim();
        }
        if (typeof review.improvedAccessories === 'string' && review.improvedAccessories.trim()) {
          updated.accessories = review.improvedAccessories.trim();
        }
      }
      return { draft: updated, verifiedBy: `groq/${verifyModel}` };
    }
  } catch (err: any) {
    handleModelError('Groq Verify', verifyModel, err);
  }

  return { draft: params.draftAdvice, verifiedBy: null };
}

// Groq Fallback for /api/agent/consult (supports both text AND multi-image vision via Llama 4 Scout)
export async function runGroqConsultFallback(params: {
  systemInstruction: string;
  userMessageContent: string;
  history: Array<{ role: string; text: string }>;
  images: ValidatedImageInput[];
  preferFast?: boolean;
}): Promise<{ parsed: any; modelUsed: string } | null> {
  if (!process.env.GROQ_API_KEY?.trim()) return null;

  const hasImages = params.images.length > 0;
  const candidateModels = hasImages
    ? getOrderedModels([PROVIDERS_CONFIG.groq.vision])
    : getOrderedModels(
        params.preferFast
          ? [PROVIDERS_CONFIG.groq.fastText, PROVIDERS_CONFIG.groq.primaryText]
          : [PROVIDERS_CONFIG.groq.primaryText, PROVIDERS_CONFIG.groq.fastText]
      );

  const jsonContract = `\n\nRETURN ONLY A SINGLE VALID JSON OBJECT matching:
{
  "responseType": "chat" | "grooming_audit" | "outfit_recommendation",
  "formatMode": "lookbook_cards" | "comparison_table" | "grooming_routine" | "darzi_slip" | "quick_checklist" | "visual_audit" | "chat",
  "detectedContext": {
    "gender": string,
    "ageGroup": string,
    "occasion": string,
    "climate": string,
    "budget": string,
    "modeLabel": string
  },
  "intro": string,
  "followUpQuestion": string,
  "visualAuditVerdict": {
    "whatWorksGreat": string[],
    "clashingOrHoldback": string[],
    "verdictSummary": string,
    "darziBlueprintIfUnstitched": string
  },
  "curatedOptions": [
    {
      "optionNumber": number,
      "optionLabel": string,
      "title": string,
      "vibeSummary": string,
      "outfitCutAndSilhouette": string,
      "seasonAndFabric": string,
      "colorAndSkinTone": string,
      "colorHexes": string[],
      "footwearAndSocks": string,
      "accessoriesAndHardware": string,
      "hairStyling": string,
      "groomingOrMakeup": string,
      "fragranceLayering": string,
      "postureAndEtiquette": string,
      "darziPrecision": string,
      "estimatedBudgetPkr": string,
      "smartShoppingTip": string
    }
  ],
  "comparisonTable": {
    "title": string,
    "headers": string[],
    "rows": string[][]
  },
  "photoObservations": string[],
  "groomingTips": string[],
  "wantsReferenceImages": boolean,
  "englishOutfitQuery": string,
  "isSpecificAdvice": boolean,
  "specificTopic": string,
  "top": string,
  "bottom": string,
  "footwear": string,
  "accessories": string,
  "color": string,
  "colorHexes": string[],
  "fabricRecommendation": string,
  "darziTip": string,
  "estimatedBudgetPkr": string,
  "marketLocations": string,
  "category": "festive"|"casual"|"color"|"budget"|"body"|"weather"|"shoes"|"grooming"|"jewelry",
  "followUpSuggestions": string[],
  "usedWardrobeItemIds": string[]
}`;

  const groqMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: any }> = [
    { role: 'system', content: params.systemInstruction + jsonContract },
  ];

  for (const h of (params.history || []).slice(-8)) {
    const txt = String(h?.text || '').trim();
    if (!txt) continue;
    groqMessages.push({
      role: h.role === 'bot' || h.role === 'assistant' || h.role === 'model' ? 'assistant' : 'user',
      content: txt,
    });
  }

  if (hasImages) {
    const contentParts: any[] = [{ type: 'text', text: params.userMessageContent }];
    for (const img of params.images) {
      contentParts.push({ type: 'image_url', image_url: { url: img.dataUrl } });
    }
    groqMessages.push({ role: 'user', content: contentParts });
  } else {
    groqMessages.push({ role: 'user', content: params.userMessageContent });
  }

  for (const model of candidateModels) {
    try {
      const raw = await callGroqChatCompletion({
        model,
        messages: groqMessages,
        jsonMode: !hasImages,
        temperature: 0.45,
        maxTokens: 4096,
        timeoutMs: 28000,
      });
      const parsed = extractJsonFromText(raw);
      if (parsed && parsed.intro) {
        return { parsed, modelUsed: model };
      }
    } catch (err: any) {
      handleModelError('Groq Consult Fallback', model, err);
    }
  }
  return null;
}

// =========================================================
// Token-Gated Optional Hugging Face Free Image Generation
// =========================================================
export async function generateImageWithHuggingFace(prompt: string): Promise<{
  generated: boolean;
  imageUrl?: string;
  modelUsed?: string;
  status: 'generated' | 'token_required' | 'quota_exhausted' | 'failed';
  note?: string;
}> {
  const hfToken = process.env.HF_API_TOKEN?.trim();
  if (!hfToken) {
    return {
      generated: false,
      status: 'token_required',
      note: 'AI raster image generation in chat requires configuring a free-tier HF_API_TOKEN in server environment secrets. Gemini free tier does not include native image generation. You can still browse real reference outfits via Google Images or use Image Studio preview mode.',
    };
  }

  const cleanPrompt = (prompt || 'Pakistani embroidered kurta outfit flatlay, studio lighting')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 450);

  try {
    const resp = await fetch(PROVIDERS_CONFIG.huggingface.routerImageUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${hfToken}`,
        'Content-Type': 'application/json',
        Accept: 'image/png',
      },
      body: JSON.stringify({
        inputs: `${cleanPrompt}, clean editorial garment fashion photography, crisp detail, realistic lighting`,
      }),
      signal: AbortSignal.timeout(25000),
    });

    if (resp.status === 402 || resp.status === 429) {
      return {
        generated: false,
        status: 'quota_exhausted',
        note: 'Hugging Face monthly free-tier inference credits or rate limit reached. Paid fallback is disabled to guarantee zero charges.',
      };
    }

    if (!resp.ok) {
      const errBody = await resp.text().catch(() => '');
      console.warn('[HF Image Gen] Failed:', resp.status, errBody.slice(0, 180));
      return {
        generated: false,
        status: 'failed',
        note: 'Hugging Face free-tier image provider is temporarily unavailable right now.',
      };
    }

    const contentType = (resp.headers.get('content-type') || 'image/png').split(';')[0].trim();
    if (!contentType.startsWith('image/')) {
      return {
        generated: false,
        status: 'failed',
        note: 'Hugging Face router did not return a valid image payload.',
      };
    }

    const arrBuf = await resp.arrayBuffer();
    const b64 = Buffer.from(arrBuf).toString('base64');
    return {
      generated: true,
      imageUrl: `data:${contentType};base64,${b64}`,
      modelUsed: PROVIDERS_CONFIG.huggingface.imageModel,
      status: 'generated',
    };
  } catch (err: any) {
    console.warn('[HF Image Gen] Error:', err?.message || err);
    return {
      generated: false,
      status: 'failed',
      note: 'Unable to reach image provider right now.',
    };
  }
}

// =========================================================
// Server-Side OpenRouter Free-Tier Silent Failover
// =========================================================
export async function callOpenRouterChatCompletion(params: {
  model: string;
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: any }>;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  timeoutMs?: number;
}): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) throw new Error('OPENROUTER_API_KEY missing');

  const body: any = {
    model: params.model,
    messages: params.messages,
    temperature: params.temperature ?? 0.4,
    max_tokens: params.maxTokens ?? 2200,
  };
  if (params.jsonMode) {
    body.response_format = { type: 'json_object' };
  }

  const resp = await fetch(PROVIDERS_CONFIG.openrouter.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.APP_URL || 'https://personagroom.ai',
      'X-Title': 'PersonaGroom AI',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(params.timeoutMs ?? 20000),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    const err: any = new Error(`OpenRouter HTTP ${resp.status}: ${errText.slice(0, 180)}`);
    err.status = resp.status;
    throw err;
  }

  const data: any = await resp.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content || typeof content !== 'string') {
    throw new Error('OpenRouter returned empty content');
  }
  return content;
}

export async function runOpenRouterConsultFallback(params: {
  systemInstruction: string;
  userMessageContent: string;
  history: any[];
  images: ValidatedImageInput[];
}): Promise<{ parsed: any; modelUsed: string } | null> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) return null;

  const hasImages = params.images.length > 0;
  const openRouterMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: any }> = [
    { role: 'system', content: `${params.systemInstruction}\n\nSTRICT OUTPUT: Return ONLY valid JSON matching the requested schema.` },
  ];

  for (const h of params.history.slice(-6)) {
    const txt = String(h?.text || '').trim();
    if (!txt) continue;
    openRouterMessages.push({
      role: h.role === 'user' ? 'user' : 'assistant',
      content: txt,
    });
  }

  if (hasImages) {
    openRouterMessages.push({
      role: 'user',
      content: [
        { type: 'text', text: params.userMessageContent },
        ...params.images.map((im) => ({
          type: 'image_url',
          image_url: { url: im.dataUrl },
        })),
      ],
    });
  } else {
    openRouterMessages.push({ role: 'user', content: params.userMessageContent });
  }

  const candidates = getOrderedModels([...PROVIDERS_CONFIG.openrouter.models]);
  for (const modelName of candidates) {
    if (isModelRateLimited(modelName)) continue;
    try {
      const raw = await callOpenRouterChatCompletion({
        model: modelName,
        messages: openRouterMessages,
        jsonMode: !hasImages,
        temperature: 0.4,
        maxTokens: 2500,
        timeoutMs: 22000,
      });
      const extracted = extractJsonFromText(raw);
      if (extracted && extracted.intro) {
        return { parsed: extracted, modelUsed: modelName };
      }
    } catch (err: any) {
      handleModelError('OpenRouter Consult Fallback', modelName, err);
    }
  }
  return null;
}

// =========================================================
// Server-Side Cloudflare Workers AI Free-Tier Image Gen
// =========================================================
export async function generateImageWithCloudflare(prompt: string): Promise<{
  generated: boolean;
  imageUrl?: string;
  modelUsed?: string;
}> {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!accountId || !apiToken) {
    return { generated: false };
  }

  const cleanPrompt = (prompt || 'Pakistani couture fashion studio editorial photography')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 450);

  try {
    const resp = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${PROVIDERS_CONFIG.cloudflare.imageModel}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          prompt: cleanPrompt,
          steps: 4,
        }),
        signal: AbortSignal.timeout(25000),
      }
    );

    if (!resp.ok) {
      return { generated: false };
    }

    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('application/json')) {
      const data: any = await resp.json().catch(() => null);
      const b64Img = data?.result?.image;
      if (b64Img && typeof b64Img === 'string') {
        return {
          generated: true,
          imageUrl: b64Img.startsWith('data:') ? b64Img : `data:image/png;base64,${b64Img}`,
          modelUsed: PROVIDERS_CONFIG.cloudflare.imageModel,
        };
      }
      return { generated: false };
    }

    if (contentType.startsWith('image/')) {
      const arrBuf = await resp.arrayBuffer();
      const b64 = Buffer.from(arrBuf).toString('base64');
      return {
        generated: true,
        imageUrl: `data:${contentType.split(';')[0]};base64,${b64}`,
        modelUsed: PROVIDERS_CONFIG.cloudflare.imageModel,
      };
    }

    return { generated: false };
  } catch {
    return { generated: false };
  }
}

// =========================================================
// Server-Side Priority 1: Gemini Free-Tier Image Generation & Editing
// =========================================================
export async function generateImageWithGemini(params: {
  prompt: string;
  baseImage?: ValidatedImageInput;
  editInstruction?: string;
}): Promise<{
  generated: boolean;
  imageUrl?: string;
  modelUsed?: string;
}> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const modelName = PROVIDERS_CONFIG.gemini.image;
  if (!apiKey || isModelRateLimited(modelName)) {
    return { generated: false };
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const parts: any[] = [];
  if (params.baseImage) {
    parts.push({
      inlineData: {
        mimeType: params.baseImage.mimeType,
        data: params.baseImage.base64Data,
      },
    });
    const safeInstr = (params.editInstruction || params.prompt || 'Enhance garment color and embroidery details cleanly')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 600);
    parts.push({
      text: `Edit this Pakistani fashion outfit photo carefully: ${safeInstr}. Preserve original person/face identity, pose, lighting, and natural fabric realism. Return only the edited fashion photograph.`,
    });
  } else {
    const cleanPrompt = (params.prompt || 'Pakistani luxury couture editorial outfit studio photography')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 600);
    parts.push({
      text: `${cleanPrompt}. Realistic luxury fashion studio photograph, crisp fabric texture, authentic South Asian craftsmanship, clean editorial backdrop, no watermarks or text overlays.`,
    });
  }

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: modelName,
        contents: { parts },
        config: {
          responseModalities: ['IMAGE'],
        },
      }),
      28000,
      'Gemini Image API'
    );

    for (const part of response.candidates?.[0]?.content?.parts ?? []) {
      if (part.inlineData?.data) {
        const mime = part.inlineData.mimeType || 'image/png';
        return {
          generated: true,
          imageUrl: `data:${mime};base64,${part.inlineData.data}`,
          modelUsed: modelName,
        };
      }
    }

    return { generated: false };
  } catch (err: any) {
    handleModelError('Gemini Image Gen', modelName, err);
    return { generated: false };
  }
}

export type TryOnFitOption = 'Tailored Slim' | 'Classic Regular' | 'Relaxed Festive';

export async function generateVirtualTryOnWithGemini(params: {
  personImage: ValidatedImageInput;
  outfitImage?: ValidatedImageInput;
  outfitDescription?: string;
  fit?: TryOnFitOption;
}): Promise<{
  generated: boolean;
  imageUrl?: string;
  retryable?: boolean;
}> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const modelName = PROVIDERS_CONFIG.gemini.image;
  if (!apiKey) {
    return { generated: false, retryable: false };
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const cleanDesc = (params.outfitDescription || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 700);

  const fitInstruction =
    params.fit === 'Tailored Slim'
      ? 'crisp tailored slim fit with structured shoulders, tapered sleeves, and clean hemline'
      : params.fit === 'Relaxed Festive'
      ? 'graceful relaxed festive drape with flowing traditional volume and effortless elegance'
      : 'balanced classic regular Pakistani tailoring with natural ease and authentic fall';

  const outfitClause = params.outfitImage
    ? cleanDesc
      ? `the outfit shown in the second reference image (${cleanDesc})`
      : 'the outfit shown in the second reference image'
    : cleanDesc || 'an authentic tailored Pakistani festive kurta and shalwar ensemble';

  const parts: any[] = [
    {
      inlineData: {
        mimeType: params.personImage.mimeType,
        data: params.personImage.base64Data,
      },
    },
  ];

  if (params.outfitImage) {
    parts.push({
      inlineData: {
        mimeType: params.outfitImage.mimeType,
        data: params.outfitImage.base64Data,
      },
    });
  }

  parts.push({
    text: `Perform a realistic virtual clothing try-on on the person in the first image. Keep the person's exact face, facial likeness, skin tone, hair, beard/makeup, expression, body proportions, pose, and background completely unchanged. Dress them naturally in ${outfitClause} with authentic Pakistani tailoring (${fitInstruction}), realistic fabric drape, natural folds, embroidery detail, and matching lighting. Return only the photorealistic virtual try-on photograph.`,
  });

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: modelName,
        contents: { parts },
        config: {
          responseModalities: ['IMAGE'],
        },
      }),
      30000,
      'Gemini Virtual Try-On'
    );

    for (const part of response.candidates?.[0]?.content?.parts ?? []) {
      if (part.inlineData?.data) {
        const mime = part.inlineData.mimeType || 'image/png';
        return {
          generated: true,
          imageUrl: `data:${mime};base64,${part.inlineData.data}`,
        };
      }
    }

    return { generated: false, retryable: true };
  } catch (err: any) {
    const status = err?.status || err?.code;
    const msg = String(err?.message || '').toLowerCase();
    const retryable =
      isQuotaOrRateLimitError(err) ||
      status === 503 ||
      status === 504 ||
      status === 408 ||
      msg.includes('timeout') ||
      msg.includes('timed out') ||
      msg.includes('network');
    console.warn('[Virtual Try-On] Attempt failed cleanly:', status || 'err', msg.slice(0, 120));
    return { generated: false, retryable };
  }
}

// Helper: execute Gemini generateContent with randomized exponential jitter retry on transient errors
export async function generateGeminiWithRetry(
  ai: GoogleGenAI,
  requestParams: any,
  timeoutMs = 20000,
  retries = 1
) {
  let attempt = 0;
  while (true) {
    try {
      return await withTimeout(ai.models.generateContent(requestParams), timeoutMs, 'Gemini API');
    } catch (err: any) {
      if (isQuotaOrRateLimitError(err) || attempt >= retries) {
        throw err;
      }
      attempt++;
      const jitterMs =
        attempt === 1
          ? 650 + Math.floor(Math.random() * 300) // ~800ms
          : 1750 + Math.floor(Math.random() * 500); // ~2000ms
      await new Promise((r) => setTimeout(r, jitterMs));
    }
  }
}

// Response Schema factory so server.ts stays tidy
export function getConsultResponseSchema(options?: {
  requireCuratedOptions?: boolean;
  requireComparisonTable?: boolean;
}) {
  const topRequired = ['responseType', 'formatMode', 'intro', 'followUpQuestion', 'category', 'followUpSuggestions'];
  if (options?.requireCuratedOptions) topRequired.push('curatedOptions');
  if (options?.requireComparisonTable) topRequired.push('comparisonTable');

  return {
    type: Type.OBJECT,
    properties: {
      responseType: {
        type: Type.STRING,
        description: 'Strictly one of: "chat", "grooming_audit", "outfit_recommendation"',
      },
      formatMode: {
        type: Type.STRING,
        description:
          'Strictly one of: "lookbook_cards", "comparison_table", "grooming_routine", "darzi_slip", "quick_checklist", "visual_audit", "chat"',
      },
      detectedContext: {
        type: Type.OBJECT,
        description: 'Smart Dual-Mode inferred or applied user context.',
        properties: {
          gender: { type: Type.STRING },
          ageGroup: { type: Type.STRING },
          occasion: { type: Type.STRING },
          climate: { type: Type.STRING },
          budget: { type: Type.STRING },
          modeLabel: { type: Type.STRING },
        },
      },
      intro: {
        type: Type.STRING,
        description:
          'Rich, warm, deeply informative consultation matching user language and intent. Explain fabric chemistry, skin-undertone logic, and practical reasoning concisely and vividly.',
      },
      followUpQuestion: {
        type: Type.STRING,
        description: 'Optional 1 natural clarifying question ONLY if useful; otherwise ""',
      },
      visualAuditVerdict: {
        type: Type.OBJECT,
        description:
          'Populate ONLY when user uploads photo(s). Honest & encouraging Stylist Visual Audit Verdict plus Fabric-to-Darzi blueprint if unstitched fabric or design reference.',
        properties: {
          whatWorksGreat: { type: Type.ARRAY, items: { type: Type.STRING } },
          clashingOrHoldback: { type: Type.ARRAY, items: { type: Type.STRING } },
          verdictSummary: { type: Type.STRING },
          darziBlueprintIfUnstitched: { type: Type.STRING },
        },
      },
      curatedOptions: {
        type: Type.ARRAY,
        description:
          'Provide 3 to 4 distinct curated 360-degree looks for ANY outfit, event, comparison, wardrobe, or photo upgrade request: Option 1 (Timeless Royal Classic), Option 2 (Modern Trendsetter), Option 3 (Smart Budget-Master Look), Option 4 (Bold / Statement Look). Leave empty ONLY for pure greetings, off-topic redirects, or pure skincare/hair-routine Q&A.',
        items: {
          type: Type.OBJECT,
          properties: {
            optionNumber: { type: Type.INTEGER },
            optionLabel: { type: Type.STRING },
            title: { type: Type.STRING },
            vibeSummary: { type: Type.STRING },
            outfitCutAndSilhouette: { type: Type.STRING },
            seasonAndFabric: { type: Type.STRING },
            colorAndSkinTone: { type: Type.STRING },
            colorHexes: { type: Type.ARRAY, items: { type: Type.STRING } },
            footwearAndSocks: { type: Type.STRING },
            accessoriesAndHardware: { type: Type.STRING },
            hairStyling: { type: Type.STRING },
            groomingOrMakeup: { type: Type.STRING },
            fragranceLayering: { type: Type.STRING },
            postureAndEtiquette: { type: Type.STRING },
            darziPrecision: { type: Type.STRING },
            estimatedBudgetPkr: { type: Type.STRING },
            smartShoppingTip: { type: Type.STRING },
          },
          required: [
            'optionLabel',
            'title',
            'outfitCutAndSilhouette',
            'seasonAndFabric',
            'colorAndSkinTone',
            'footwearAndSocks',
            'accessoriesAndHardware',
            'hairStyling',
            'groomingOrMakeup',
            'fragranceLayering',
            'postureAndEtiquette',
            'darziPrecision',
            'estimatedBudgetPkr',
          ],
        },
      },
      comparisonTable: {
        type: Type.OBJECT,
        description:
          'Populate for multi-day wedding planners (Mehndi/Barat/Walima) or side-by-side comparisons.',
        properties: {
          title: { type: Type.STRING },
          headers: { type: Type.ARRAY, items: { type: Type.STRING } },
          rows: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              'Each element is one pipe-delimited row matching headers, e.g. "Mehndi | Lime Olive Kurta | Cotton Karandi | Handmade Khussa | PKR 11,000"',
          },
        },
        required: ['title', 'headers', 'rows'],
      },
      photoObservations: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Specific visual observations per garment/grooming element from attached photo(s). Empty if no photo.',
      },
      groomingTips: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Actionable step-by-step grooming or fit upgrades.',
      },
      wantsReferenceImages: {
        type: Type.BOOLEAN,
        description: 'True only if user explicitly asks for outfit/grooming pictures or visual references',
      },
      englishOutfitQuery: {
        type: Type.STRING,
        description: 'Clean 4-7 word English headless garment mockup keywords',
      },
      isSpecificAdvice: {
        type: Type.BOOLEAN,
        description: 'True for non-full-outfit advice (chat or grooming_audit)',
      },
      specificTopic: { type: Type.STRING, description: 'Short headline for the consultation' },
      styleTips: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Optional extra styling tips',
      },
      top: {
        type: Type.STRING,
        description: 'Option 1 / Primary outfit top garment silhouette & detail.',
      },
      bottom: {
        type: Type.STRING,
        description: 'Option 1 / Primary outfit bottom cut & hem break.',
      },
      footwear: {
        type: Type.STRING,
        description: 'Primary footwear pairing and leather tone harmony.',
      },
      accessories: {
        type: Type.STRING,
        description: 'Accessories, watch/jewelry hardware, and fragrance summary.',
      },
      color: {
        type: Type.STRING,
        description: 'Detailed skin-undertone and color contrast rationale.',
      },
      colorHexes: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: '3 to 5 HEX codes (#RRGGBB)',
      },
      fabricRecommendation: {
        type: Type.STRING,
        description: 'Fabric weave/GSM and climate suitability.',
      },
      darziTip: {
        type: Type.STRING,
        description: 'Concrete darzi tailoring instruction.',
      },
      estimatedBudgetPkr: { type: Type.STRING, description: 'Realistic PKR budget range' },
      marketLocations: { type: Type.STRING, description: 'Authentic Pakistani markets & bazaars' },
      category: {
        type: Type.STRING,
        description: 'One of: festive, casual, color, budget, body, weather, shoes, grooming, jewelry',
      },
      followUpSuggestions: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          'ALWAYS provide 3 concrete clickable next-step suggestions (e.g., "Create Darzi Slip for Option 1", "Show Budget Alternatives under PKR 10k", "Adapt Look for Summer/Winter").',
      },
      usedWardrobeItemIds: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Exact string IDs from OWNED DIGITAL WARDROBE INVENTORY used in the looks.',
      },
    },
    required: topRequired,
  };
}
