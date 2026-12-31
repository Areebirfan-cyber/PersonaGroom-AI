import { GoogleGenAI, Type } from '@google/genai';
import { stripAgentStateTags } from '../src/utils/agentState';
import { inferGenderFromConversation, resolveEffectiveGenderWithSource } from '../src/utils/genderInference';
import { runFreeImageEditAndTryOnChain } from './freeImageChain';

export type SupportedLanguage =
  | 'en'
  | 'roman'
  | 'ur'
  | 'en_ur'
  | 'punjabi'
  | 'sindhi'
  | 'pashto'
  | 'balochi'
  | 'saraiki'
  | 'hindko'
  | 'kashmiri'
  | 'brahui'
  | 'shina'
  | 'balti'
  | 'hi';
export type AIProviderId = 'gemini' | 'cloudflare' | 'groq' | 'huggingface' | 'local-fallback';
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

// Strict Free-Tier Fast Production Model Registry
export const FREE_GEMINI_MODEL_CHAIN = [
  'gemini-3.5-flash-lite',
  'gemini-helium',
  'gemini-3-flash-preview',
] as const;

export const PROVIDERS_CONFIG = {
  gemini: {
    text: 'gemini-3.5-flash-lite',
    textFallback: [
      'gemini-helium',
      'gemini-3-flash-preview',
    ],
    vision: 'gemini-3.5-flash-lite',
    visionFallback: [
      'gemini-helium',
      'gemini-3-flash-preview',
    ],
    tts: 'gemini-3.8-flash-lite-tts',
    ttsFallback: ['gemini-3.8-flash-tts'],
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
      'deepseek/deepseek-r1:free',
      'qwen/qwen-2.5-72b-instruct:free',
    ],
  },
  cloudflare: {
    textPrimary: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    textFast: '@cf/meta/llama-3.1-8b-instruct',
    vision: '@cf/meta/llama-3.2-11b-vision-instruct',
    imageModel: '@cf/black-forest-labs/flux-1-schnell',
  },
} as const;

export function getConfiguredGeminiKeys(): string[] {
  const candidates = [
    process.env.GEMINI_API_KEY,
    process.env.API_KEY,
  ];
  const seen = new Set<string>();
  const valid: string[] = [];
  for (const raw of candidates) {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (
      !trimmed ||
      trimmed.length < 10 ||
      trimmed === 'MY_GEMINI_API_KEY' ||
      trimmed === 'YOUR_API_KEY' ||
      seen.has(trimmed)
    ) {
      continue;
    }
    seen.add(trimmed);
    valid.push(trimmed);
  }
  return valid;
}

export function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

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
  budgetMinPkr?: number;
  budgetMaxPkr?: number;
  skinType?: string;
  skinTone?: string;
  isAutoGender: boolean;
  isAutoAge: boolean;
  modeLabel: string;
}

function stripPromptControlMarkers(input: string): string {
  return (input || '')
    .replace(/^\s*\[VOICE_INPUT\]\s*/i, '')
    .replace(/<agent_state>[\s\S]*?(?:<\/agent_state>|$)/gi, '')
    .trim();
}

export function detectAutoContextServer(params: {
  prompt: string;
  explicitGender: string;
  explicitAge: string;
  explicitSeason: string;
}): AutoDetectedContext {
  const p = stripPromptControlMarkers(params.prompt || '').toLowerCase();
  const rawExpGender = String(params.explicitGender || '').trim().toLowerCase();
  const rawExpAge = String(params.explicitAge || '').trim().toLowerCase();
  const isAutoGender = !rawExpGender || rawExpGender === 'auto' || rawExpGender === 'null';
  const isAutoAge = !rawExpAge || rawExpAge === 'auto' || rawExpAge === 'null';

  let resolvedGender = params.explicitGender || 'auto';
  if (isAutoGender) {
    const kidsCues = /\b(kids?|child|children|baby|toddler|bacha|bache|bachi|bachay|bachon|beta|beti)\b/i;
    const womenCues =
      /\b(women|woman|womens|women's|female|girl|girls|bride|bridal|dulhan|baji|sis|sister|mother|ami|ammi|wife|biwi|daughter|beti|bhabi|bhabhi|aunt|aunty|khala|phuppo|nani|dadi|lehenga|lehnga|sharara|gharara|anarkali|saree|sari|kurti|dupatta|frock|maxi|abaya|hijab|chiffon|organza|lawn\s*suit|jhumka|kundan|polki|matha\s*patti|chooriyan|bangles|heels|khussa|makeup|lipstick|eyeliner|kajal|henna|ladies|zanana|behen|khawateen|aurat|larki|ladki|larkiyan|larkiyon|mahila)\b|خواتین|عورت|لڑکی/i;
    const menCues =
      /\b(men|man|mens|men's|male|boy|boys|guy|guys|groom|dulha|bhai|brother|father|abbu|husband|shohar|miyan|son|beta|uncle|chacha|taya|mamoo|dada|nana|sherwani|prince\s*coat|waistcoat|coat\s*pant|tuxedo|blazer|tie|cufflinks|boski|latha|peshawari|beard|darhi|daari|mustache|haircut|taper\s*fade|chinos|loafers|monk\s*strap|chelsea\s*boots|mard|mardana|gentleman|larka|larke|larkay|ladka|ladke|larkon|gents)\b|مرد|لڑکا/i;
    const isK = kidsCues.test(p);
    const isW = womenCues.test(p);
    const isM = menCues.test(p);
    if (isK) resolvedGender = isW && !isM ? 'Kids (Girl)' : isM && !isW ? 'Kids (Boy)' : 'Kids';
    else if (isW && !isM) resolvedGender = 'Women';
    else if (isM && !isW) resolvedGender = 'Men';
    else resolvedGender = 'Unisex';
  } else {
    resolvedGender =
      rawExpGender === 'women' || rawExpGender === 'female'
        ? 'Women'
        : rawExpGender === 'men' || rawExpGender === 'male'
        ? 'Men'
        : /kids/i.test(rawExpGender)
        ? String(params.explicitGender).trim()
        : 'Unisex';
  }

  let resolvedAge = params.explicitAge || 'auto';
  const explicitAgeMatch =
    p.match(/\b(\d{1,2})\s*(?:age|yrs?|years?|yr|saal|sal|umr|umar|yo)\b/i) ||
    p.match(/\b(\d{1,2})\s*(?:year|yr|saal)[-\s]*old\b/i) ||
    p.match(/\b(\d{1,2})\s*(?:ka|ki)\s*(?:hun|hoon|hu|hai)\b/i) ||
    p.match(/\b(?:age|umar|umr|i'm|im|i\s+am|meri\s+umar|meri\s+umr|meri\s+age|age\s+is)\s*[:\-]?\s*(\d{1,2})\b/i);

  if (explicitAgeMatch && explicitAgeMatch[1]) {
    const yrs = parseInt(explicitAgeMatch[1], 10);
    if (yrs >= 5 && yrs <= 99) {
      resolvedAge = `${yrs} yrs`;
    } else {
      resolvedAge = `${yrs} yrs`;
    }
  } else if (isAutoAge) {
    if (/\b(kids?|child|children|baby|toddler|bacha|bachi|bachay|bachon)\b/i.test(p)) {
      resolvedAge = 'Kids';
    } else if (/\b(teen|teens|teenager|school|matric|o[-\s]?levels|a[-\s]?levels)\b/i.test(p)) {
      resolvedAge = 'Teens (13–17 yrs)';
    } else if (/\b(office|corporate|interview|meeting|job|executive|boss|manager|clinic)\b/i.test(p)) {
      resolvedAge = 'Professionals (25–39 yrs)';
    } else if (/\b(uncle|aunt|aunty|father|mother|abbu|ami|senior|mature|elder|elderly|buzurg)\b/i.test(p)) {
      resolvedAge = 'Mature (40+ yrs)';
    } else if (/\b(uni|university|college|campus|student)\b/i.test(p)) {
      resolvedAge = 'Young Adults (18–24 yrs)';
    } else {
      resolvedAge = '';
    }
  } else {
    resolvedAge =
      resolvedAge === 'teen'
        ? 'Teens (13–17 yrs)'
        : resolvedAge === 'uni'
        ? 'Young Adults (18–24 yrs)'
        : resolvedAge === 'pro'
        ? 'Professionals (25–39 yrs)'
        : resolvedAge === 'mature'
        ? 'Mature (40+ yrs)'
        : resolvedAge;
  }

  let occasion = 'Everyday';
  if (/\b(mehndi|mayun|dholki)\b/i.test(p) && /\b(barat|baraat|walima|valima)\b/i.test(p)) {
    occasion = 'Wedding';
  } else if (/\b(walima|valima)\b/i.test(p)) occasion = 'Walima';
  else if (/\b(barat|baraat)\b/i.test(p)) occasion = 'Barat';
  else if (/\b(mehndi|mayun|dholki)\b/i.test(p)) occasion = 'Mehndi';
  else if (/\b(nikkah|nikah)\b/i.test(p)) occasion = 'Nikkah';
  else if (/\b(eid)\b/i.test(p)) occasion = 'Eid';
  else if (/\b(shaadi|shadi|wedding)\b/i.test(p)) occasion = 'Wedding';
  else if (/\b(jummah|friday)\b/i.test(p)) occasion = 'Jummah';
  else if (/\b(interview|office|corporate|presentation|formal)\b/i.test(p)) occasion = 'Formal Office';
  else if (/\b(party|dinner|dawat|event|function)\b/i.test(p)) occasion = 'Party';
  else if (/\b(uni|university|campus|college|daily|casual)\b/i.test(p)) occasion = 'Casual';

  let climate = SEASON_FABRIC_GUIDES[params.explicitSeason] ? params.explicitSeason : 'festive';
  if (/\b(karachi|humid|humidity|garmi|summer|june|july|august|heat|sweat|pasina)\b/i.test(p)) {
    climate = 'Summer';
  } else if (/\b(winter|sardi|december|january|islamabad|murree|cold|chill|fog|shawl|velvet)\b/i.test(p)) {
    climate = 'Winter';
  } else if (/\b(monsoon|rain|barsat)\b/i.test(p)) {
    climate = 'Monsoon';
  } else {
    climate =
      params.explicitSeason === 'summer'
        ? 'Summer'
        : params.explicitSeason === 'winter'
        ? 'Winter'
        : params.explicitSeason === 'monsoon'
        ? 'Monsoon'
        : '';
  }

  let budget = '';
  let budgetMinPkr: number | undefined;
  let budgetMaxPkr: number | undefined;

  const parseUnitMult = (u?: string) => {
    const unit = (u || '').toLowerCase();
    if (unit === 'k' || unit === 'hazar') return 1000;
    if (unit === 'lac' || unit === 'lakh') return 100000;
    return 1;
  };

  const rangeMatch = p.match(
    /(?:(?:rs\.?|pkr|budget|around|between)\s*)?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(k|hazar|lac|lakh)?\s*(?:[-–—]|to|se|tak)\s*(?:(?:rs\.?|pkr)\s*)?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(k|hazar|lac|lakh|pkr|rs\.?|rupay|rupees)?/i
  );
  if (rangeMatch) {
    const rawMin = parseFloat(rangeMatch[1].replace(/,/g, ''));
    const rawMax = parseFloat(rangeMatch[3].replace(/,/g, ''));
    const multMax = parseUnitMult(rangeMatch[4] || rangeMatch[2]);
    const multMin = rangeMatch[2] ? parseUnitMult(rangeMatch[2]) : multMax >= 1000 && rawMin < 100 ? multMax : 1;
    const minVal = Math.round(rawMin * multMin);
    const maxVal = Math.round(rawMax * multMax);
    const ctx = p.slice(Math.max(0, (rangeMatch.index || 0) - 18), (rangeMatch.index || 0) + rangeMatch[0].length + 18);
    const isMoneyRange =
      Boolean(rangeMatch[2] || rangeMatch[4]) ||
      /\b(rs|pkr|rupay|rupees|budget|range|price|me|mein)\b/.test(ctx) ||
      maxVal >= 200;
    if (isMoneyRange && Number.isFinite(maxVal) && maxVal >= 100 && maxVal >= minVal) {
      budgetMinPkr = minVal;
      budgetMaxPkr = maxVal;
      budget = `PKR ${minVal.toLocaleString()} – ${maxVal.toLocaleString()}`;
    }
  }

  if (!budget) {
    const singleRegex =
      /(?:(?:rs\.?|pkr|under|below|around|upto|up\s*to|within|budget)\s*)?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(k|hazar|lac|lakh|pkr|rs\.?|rupay|rupees)?/gi;
    let m: RegExpExecArray | null;
    while ((m = singleRegex.exec(p)) !== null) {
      const rawNum = parseFloat(m[1].replace(/,/g, ''));
      if (!Number.isFinite(rawNum) || rawNum <= 0) continue;
      const unit = (m[2] || '').toLowerCase();
      const afterText = p.slice(m.index + m[0].length, m.index + m[0].length + 14);
      if (!unit && /^\s*(?:saal|sal|yr|yrs|years?|age|umar|umr|ml|g|gm|mg|spf|meter|meters|m|inch|inches|ft|kg)\b/i.test(afterText)) {
        continue;
      }
      const ctx = p.slice(Math.max(0, m.index - 18), m.index + m[0].length + 16);
      const hasCurrencyCtx =
        Boolean(unit) ||
        /\b(rs|pkr|rupay|rupees|budget|under|below|within|upto|up\s*to|around|range)\b/.test(ctx) ||
        (rawNum >= 200 && /\b(me|mein|tak|ke\s*andar|k\s*andar)\b/.test(afterText)) ||
        rawNum >= 1000;
      if (!hasCurrencyCtx) continue;
      const amount = Math.round(rawNum * parseUnitMult(unit));
      if (amount >= 100) {
        budgetMaxPkr = amount;
        budget = /\b(under|below|within|upto|up\s*to|tak|ke\s*andar|k\s*andar)\b/.test(ctx)
          ? `Under PKR ${amount.toLocaleString()}`
          : `PKR ${amount.toLocaleString()}`;
        break;
      }
    }
  }

  let skinType: string | undefined;
  if (/\b(combination\s*skin|t[-\s]?zone)\b/i.test(p)) {
    skinType = 'Combination';
  } else if (/\b(oily\s*skin|oil\s*control|greasy\s*skin|acne|pimples?|breakouts?|chikni\s*jild|daane|danay|muhase|blackheads?|whiteheads?)\b/i.test(p)) {
    skinType = /\b(acne|pimples?|daane|danay|breakouts?|muhase)\b/i.test(p) ? 'Oily / Acne-Prone' : 'Oily';
  } else if (/\b(dry\s*skin|flaky\s*skin|khushk\s*jild|khushki|rukhapan|rukhi\s*jild)\b/i.test(p)) {
    skinType = 'Dry';
  } else if (/\b(sensitive\s*skin|hassas\s*jild)\b/i.test(p)) {
    skinType = 'Sensitive';
  } else if (/\b(normal\s*skin)\b/i.test(p)) {
    skinType = 'Normal';
  }

  let skinTone: string | undefined;
  if (/\b(fair\s*\/?\s*cool|fair\s*skin|light\s*skin|cool\s*(?:skin|tone|undertone)|porcelain|ivory\s*skin|gora|gori|chitta|safed\s*rang)\b/i.test(p)) {
    skinTone = 'fair_cool';
  } else if (/\b(wheatish|gandum|gandumi|medium\s*skin|medium\s*tone|colour\s*medium|color\s*medium|tan\s*skin)\b/i.test(p)) {
    skinTone = 'wheatish_medium';
  } else if (/\b(warm\s*\/?\s*olive|olive\s*(?:skin|tone|undertone)|golden\s*skin|honey\s*tone|warm\s*(?:skin|tone|undertone)|colour\s*warm|color\s*warm)\b/i.test(p)) {
    skinTone = 'warm_olive';
  } else if (/\b(deep\s*\/?\s*dusky|deep\s*skin|dusky|dark\s*skin|sanwla|sanwli|saanwla|saanwli|brown\s*skin|rich\s*brown|dark\s*complexion|colour\s*dark|color\s*dark)\b/i.test(p)) {
    skinTone = 'deep_dusky';
  }

  return {
    resolvedGender,
    resolvedAge,
    occasion,
    climate,
    budget,
    budgetMinPkr,
    budgetMaxPkr,
    skinType,
    skinTone,
    isAutoGender,
    isAutoAge,
    modeLabel: '',
  };
}

export const LANG_DESCRIPTIONS: Record<SupportedLanguage, string> = {
  en: 'Very simple, warm, everyday English—like a friendly personal stylist. Keep replies concise (<140 words) using short bullet points. NEVER use Bhai/Behan/Sir/Madam if gender is unknown. NEVER use complex fashion words ("monochromatic", "silhouette", "bespoke", "sartorial", "understated", "exfoliate", "undertone", "aesthetic", or "drape"). Explain any helpful term in brackets.',
  roman: '100% natural, easy Pakistani Roman Urdu across EVERY heading, card title, description, and follow-up chip—like a friendly personal stylist. Strictly match Roman Urdu with zero full English sentences. STRICTLY FORBID "Bhai", "Behan", "Baji", "Sir", or "Madam" when gender is unknown. Keep replies crisp and scannable in short bullets.',
  ur: '100% آسان، صاف اور روزمرہ کی اردو زبان (نستعلیق) تمام عنوانات، کارڈز اور مشوروں میں، مختصر نکات (130 الفاظ سے کم) کے ساتھ۔ مشکل انگریزی یا فیشن کے پیچیدہ الفاظ ہرگز استعمال نہ کریں، اور کسی بھی خاص لفظ کا آسان مطلب فوراً قوسین (بریکٹ) میں لکھیں۔',
  en_ur: 'BILINGUAL ENGLISH + URDU: Write every bullet and key heading clearly in simple, everyday English first, immediately followed by its clear simple Urdu (اردو) translation right alongside or on the next line so users of all ages understand effortlessly. Keep total length crisp (<130 words).',
  punjabi: 'STRICT PUNJABI (پنجابی — Shahmukhi): Write 100% of the response strictly in natural conversational Punjabi in Shahmukhi script. Never default to standard Urdu when Punjabi is selected.',
  sindhi: 'STRICT SINDHI (سنڌي): Write 100% of the response strictly in natural conversational Sindhi script. Never default to standard Urdu when Sindhi is selected.',
  pashto: 'STRICT PASHTO (پښتو): Write 100% of the response strictly in natural conversational Pashto script. Never default to standard Urdu when Pashto is selected.',
  balochi: 'STRICT BALOCHI (بلوچی): Write 100% of the response strictly in natural conversational Balochi script. Never default to standard Urdu when Balochi is selected.',
  saraiki: 'STRICT SARAIKI (سرائیکی): Write 100% of the response strictly in natural conversational Saraiki script. Never default to standard Urdu when Saraiki is selected.',
  hindko: 'Natural, warm, easy Hindko (ہندکو) across headings and advice, in short clear bullets (<130 words) anyone can read comfortably.',
  kashmiri: 'Natural, warm, easy Kashmiri (کشمیری) across headings and advice, in short clear bullets (<130 words) anyone can read comfortably.',
  brahui: 'Natural, warm, easy Brahui (براہوئی) across headings and advice, in short clear bullets (<130 words) anyone can read comfortably.',
  shina: 'Natural, warm, easy Shina (شینا) across headings and advice, in short clear bullets (<130 words) anyone can read comfortably.',
  balti: 'Natural, warm, easy Balti (بلتی) across headings and advice, in short clear bullets (<130 words) anyone can read comfortably.',
  hi: '100% बहुत सरल, साफ और रोज़मर्रा की हिन्दी (देवनागरी लिपि) सभी शीर्षकों और सलाह में (<130 शब्द)। कठिन फैशन या ब्यूटी शब्द न लिखें।',
};

export const SEASON_FABRIC_GUIDES: Record<string, string> = {
  summer:
    'Summer Heat (Garmi): Choose light, cool, airy cotton fabrics (Swiss Lawn, Cambric, Pure Cotton, Latha, Boski) that keep the body cool. Avoid thick velvet or heavy wool.',
  winter:
    'Winter Chill (Sardi): Choose warm, cozy cold-weather fabrics (Velvet, Pashmina, Marina, Heavy Karandi, Warm Wool Blends, Tweed Waistcoats).',
  monsoon:
    'Monsoon (Barsat): Choose quick-dry, sweat-friendly fabrics that do not wrinkle easily (Wash-and-Wear, Light Poly-Cotton blends, Light Chiffon, Georgette).',
  festive:
    'Festive / Shadi Season: Choose neat celebration fabrics (Raw Silk, Banarsi, Jamawar, Organza, Velvet) picked to match the weather.',
};

export const STYLE_DESCRIPTIONS: Record<string, string> = {
  traditional:
    'Classic Pakistani Heritage (timeless local clothes like kalidar, sherwani, straight shalwar, neat embroidery, hand-made weaves)',
  minimalist:
    'Clean & Simple Look (neat plain cuts, solid matte cloth, matching soft colors, clean and calm dressing without loud prints)',
  fusion:
    'Smart Mix of Eastern & Western (short kurta with slim trousers or jeans, comfortable loafers or clean shoes, simple jacket or overshirt)',
  luxury:
    'Rich Wedding & Formal Style (fine silk or textured cloth, neat waistcoats, deep rich colors, celebratory finish)',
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
  const lower = msg.toLowerCase();
  const status = err?.status || err?.code;
  return (
    status === 429 ||
    status === 403 ||
    msg.includes('429') ||
    msg.includes('403') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('PERMISSION_DENIED') ||
    lower.includes('quota exceeded') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('api key not valid') ||
    lower.includes('api_key_invalid')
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

export function isModelNotFoundError(err: any): boolean {
  const msg = String(err?.message || err || '');
  const status = err?.status || err?.code;
  return (
    status === 404 ||
    msg.includes('"code":404') ||
    msg.includes('NOT_FOUND') ||
    msg.toLowerCase().includes('is no longer available')
  );
}

export function isTimeoutError(err: any): boolean {
  const msg = String(err?.message || err || '').toLowerCase();
  const name = String(err?.name || '').toLowerCase();
  return (
    name === 'aborterror' ||
    msg.includes('timed out') ||
    msg.includes('timeout') ||
    msg.includes('etimedout') ||
    msg.includes('econnreset')
  );
}

export function handleModelError(context: string, model: string, err: any): void {
  if (isQuotaOrRateLimitError(err)) {
    const delayMs = Math.min(parseRetryDelayMs(err), 5 * 60 * 1000);
    modelCooldownUntil.set(model, Date.now() + delayMs);
    const mins = Math.max(1, Math.round(delayMs / 60000));
    console.info(`[${context}] Model ${model} hit rate/quota limit; cooling down ~${mins}m.`);
  } else if (isModelNotFoundError(err)) {
    modelCooldownUntil.set(model, Date.now() + 24 * 60 * 60 * 1000);
    console.info(`[${context}] Model ${model} unavailable (404); bypassing for 24h.`);
  } else if (isTimeoutError(err)) {
    modelCooldownUntil.set(model, Date.now() + 15 * 1000);
    console.info(`[${context}] Model ${model} timed out; cooling down 15s for failover.`);
  } else {
    console.info(`[${context}] Model ${model} skipped:`, err?.message?.slice(0, 220) || err);
  }
}

export const FRIENDLY_OFFLINE_RETRY_MESSAGE =
  'انٹرنیٹ چیک کر کے دوبارہ کوشش کریں | Check internet and tap Retry';

export function sanitizePublicErrorMessage(_err?: any): string {
  return FRIENDLY_OFFLINE_RETRY_MESSAGE;
}

export function formatSafeDiagnosticDetail(err?: any): string {
  const raw =
    typeof err === 'string'
      ? err
      : err?.message || err?.error?.message || (err ? String(err) : '');
  const scrubbed = String(raw || '')
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[key]')
    .replace(/gsk_[0-9A-Za-z_-]{15,}/g, '[key]')
    .replace(/Bearer\s+[0-9A-Za-z._-]+/gi, 'Bearer [token]')
    .replace(/\s+/g, ' ')
    .trim();
  return scrubbed.slice(0, 220);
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

export interface DualAiUsageMetrics {
  geminiCalls: number;
  geminiSuccesses: number;
  geminiFailures: number;
  cloudflareCalls: number;
  cloudflareSuccesses: number;
  cloudflareFailures: number;
  outfitValidationsRun: number;
  geminiResolutionsRun: number;
  cloudflareImagesGenerated: number;
  geminiImagesGenerated: number;
  imageValidationsRun: number;
  visionSecondOpinionsRun: number;
  skippedDualAiTurns: number;
}

const dualAiUsageMetrics: DualAiUsageMetrics = {
  geminiCalls: 0,
  geminiSuccesses: 0,
  geminiFailures: 0,
  cloudflareCalls: 0,
  cloudflareSuccesses: 0,
  cloudflareFailures: 0,
  outfitValidationsRun: 0,
  geminiResolutionsRun: 0,
  cloudflareImagesGenerated: 0,
  geminiImagesGenerated: 0,
  imageValidationsRun: 0,
  visionSecondOpinionsRun: 0,
  skippedDualAiTurns: 0,
};

export function recordDualAiProviderCall(
  provider: 'gemini' | 'cloudflare',
  ok: boolean
): void {
  if (provider === 'gemini') {
    dualAiUsageMetrics.geminiCalls++;
    if (ok) dualAiUsageMetrics.geminiSuccesses++;
    else dualAiUsageMetrics.geminiFailures++;
  } else {
    dualAiUsageMetrics.cloudflareCalls++;
    if (ok) dualAiUsageMetrics.cloudflareSuccesses++;
    else dualAiUsageMetrics.cloudflareFailures++;
  }
}

export function incrementDualAiCounter(
  key: Exclude<
    keyof DualAiUsageMetrics,
    | 'geminiCalls'
    | 'geminiSuccesses'
    | 'geminiFailures'
    | 'cloudflareCalls'
    | 'cloudflareSuccesses'
    | 'cloudflareFailures'
  >,
  delta = 1
): void {
  dualAiUsageMetrics[key] += delta;
}

export function getProviderUsageSummary(): DualAiUsageMetrics {
  return { ...dualAiUsageMetrics };
}

export function getCloudflareCredentials(): { accountId: string; apiToken: string } | null {
  const accountId = (
    process.env.CLOUDFLARE_ACCOUNT_ID ||
    process.env.CF_ACCOUNT_ID ||
    ''
  ).trim();
  const apiToken = (
    process.env.CLOUDFLARE_API_TOKEN ||
    process.env.CF_API_TOKEN ||
    ''
  ).trim();
  if (!accountId || !apiToken) return null;
  return { accountId, apiToken };
}

export function getProviderHealthSummary() {
  const hasGemini = getConfiguredGeminiKeys().length > 0;
  const hasCloudflare = Boolean(getCloudflareCredentials());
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
    cloudflare: {
      configured: hasCloudflare,
      textModel: PROVIDERS_CONFIG.cloudflare.textPrimary,
      fastTextModel: PROVIDERS_CONFIG.cloudflare.textFast,
      visionModel: PROVIDERS_CONFIG.cloudflare.vision,
      imageModel: PROVIDERS_CONFIG.cloudflare.imageModel,
      cooledDownModels: cooled.filter((m) => m.startsWith('@cf/')),
    },
    groq: {
      configured: hasGroq,
      primaryModel: PROVIDERS_CONFIG.groq.primaryText,
      fastModel: PROVIDERS_CONFIG.groq.fastText,
      visionModel: PROVIDERS_CONFIG.groq.vision,
      cooledDownModels: cooled.filter((m) => !m.startsWith('gemini') && !m.startsWith('@cf/') && !m.startsWith('black-forest')),
    },
    huggingface: {
      configured: hasHf,
      imageModel: PROVIDERS_CONFIG.huggingface.imageModel,
      optional: true as const,
    },
    usageTracking: getProviderUsageSummary(),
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

// Language Auto-Detector supporting English, Urdu script, Bilingual English+Urdu, Hindi, Roman Urdu, and 10 Pakistani regional languages
export function detectUserLanguage(
  prompt: string,
  fallbackLanguage: SupportedLanguage = 'roman'
): SupportedLanguage {
  const text = stripPromptControlMarkers(prompt || '');
  if (!text) return fallbackLanguage;

  const isRegionalOrBilingualPref =
    fallbackLanguage === 'en_ur' ||
    fallbackLanguage === 'punjabi' ||
    fallbackLanguage === 'sindhi' ||
    fallbackLanguage === 'pashto' ||
    fallbackLanguage === 'balochi' ||
    fallbackLanguage === 'saraiki' ||
    fallbackLanguage === 'hindko' ||
    fallbackLanguage === 'kashmiri' ||
    fallbackLanguage === 'brahui' ||
    fallbackLanguage === 'shina' ||
    fallbackLanguage === 'balti';

  if (isRegionalOrBilingualPref) {
    return fallbackLanguage;
  }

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

  // 4. Explicit Roman Urdu cues (including grammar words mixed with English skincare/fashion nouns)
  const romanUrduMatches =
    lower.match(
      /\b(ak|ek|aik|koi|kuch|jora|assalam|salam|aoa|walaikum|shukriya|jazakallah|mujhe|mujhay|aap|mein|karna|chahiye|chahye|batao|batayein|bataein|bata|dikhao|dikha|kapray|kapre|kapra|shaadi|shadi|nikkah|walima|mehndi|kya|kaise|kaisa|kaisi|konsa|konsi|pehnun|pehnu|behtar|behter|acha|achha|accha|bohot|bohat|nahi|nhi|theek|sahi|aur|hai|hain|raha|rahe|karun|karo|karein|karen|kam|zyada|sasta|halka|gehra|gehri|rakho|badal|badlo|bacha|bache|bachi|bachay|bachon|larka|larke|ladka|ladke|larkon|larki|ladki|larkiyon|umar|saal|yaar|dost|isko|iskay|is\s+ko|ke\s+liye|ke\s+saath|ke\s+sath|iskay\s+saath|is\s+se|baal|bal|girte|khushki|chehray|chehra|daane|danay|muhase|tel|sabun|lagayein|lagau|lagana|hu|hun|hoon|ab|ma|main|mai|mere|meri|mera|apni|apna|kisi|wala|wali|wale)\b|(?:\d+|k|pkr|rs\.?|budget|skin|face|garmi|sardi|hair|subah|raat|shadi|eid)\s+me\b|\bme\s+(?:koi|acha|accha|behtar|kya|kaise|batao|batayein|dikhao|chahiye)\b/g
    ) || [];

  const strongRomanGrammarPhrase =
    /\b(ke\s+liye|ke\s+saath|ke\s+sath|is\s+se|se\s+sasta|ma\s+ak|ak\s+\w+\s+hu|dikhao|batao|batayein|bataein|chahiye|chahye|kapray|walima|mehndi|nikkah|shaadi|shadi|darhi|chehray|chehra|daane|danay|aur\s+[\w\s]+hain?|hain\b)\b/i.test(
      lower
    );

  if (fallbackLanguage === 'hi' && hindiRomanMatches.length > 0) return 'hi';

  // Strong Hindi-only lexical words override Roman Urdu when sidebar is 'hi' or unambiguous Hindi markers dominate
  const strongHindiOnly = /\b(namaste|diwali|holi|tyohar|vivah|sagai|kapde|kapdon|kaunsa|kaunsi|bataiye|samjhaiye|dikhaiye|sundar|pehenna|ladka|ladki)\b/i.test(
    lower
  );
  if (strongHindiOnly) return 'hi';

  if (strongRomanGrammarPhrase || romanUrduMatches.length >= 2) {
    return fallbackLanguage === 'hi' ? 'hi' : 'roman';
  }
  if (romanUrduMatches.length === 1 && !/^\s*(hi|hello|hey)\b/i.test(lower)) {
    return fallbackLanguage === 'hi' ? 'hi' : 'roman';
  }

  // Standard ASCII English check
  const englishMatches =
    lower.match(
      /\b(what|which|how|why|should|would|could|wear|wearing|outfit|dress|style|styling|fashion|grooming|skincare|haircut|beard|tips|ideas|advice|help|color|colors|shoes|boots|sneakers|formal|casual|party|smart|office|wedding|summer|winter|kids|boys|girls|best|recommend|suggest|explain|please|hello|hi|hey|thanks|about|between|make|create|show|darker|lighter|cheaper|lower|change|version|dry\s*skin|oily\s*skin|face\s*wash|facewash|hair\s*fall|round\s*face)\b/g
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
  wantsProductCards: boolean;
  isPureSkincareQuery: boolean;
  isNonFashion: boolean;
  needsGroomingDisclaimer: boolean;
  detectedLanguage: SupportedLanguage;
  requestedCount: number | null;
  requestedDomains?: RequirementDomain[];
  isMultiPartQuery?: boolean;
}

function extractRequestedOptionCount(promptText: string): number | null {
  if (!promptText) return null;
  const cleaned = promptText
    .replace(/\b(?:age|umar|saal|years?|yrs?|pkr|rs\.?|rupay|rupees|budget|range|°c|degree|meter|meters|inch|inches|ft|feet|kg|lbs)\s*[:\-]?\s*\d+(?:\s*[–-]\s*\d+)?/gi, ' ')
    .replace(/\b\d+\s*(?:saal|years?|yrs?|k|00|pkr|rs\.?|rupay|rupees|°c|degree|meter|meters|inch|inches|ft|feet|kg|lbs)\b/gi, ' ')
    .replace(/\b\d+\s*[–-]\s*\d+\b/g, ' ');

  const digitMatch =
    cleaned.match(/\b(?:top|best|give|show|suggest|batao|bata|dikhao|chahiye|chahye|karo|banao)?\s*([2-9]|10)\s*(?:options?|looks?|outfits?|suits?|shirts?|pants?|kurtas?|colors?|colours?|shades?|styles?|ideas?|combos?|combinations?|picks?|items?|products?|tarike|cheezein|rang)\b/i) ||
    cleaned.match(/\b(?:batao|bata|dikhao|chahiye|chahye|suggest|give me|show me|banao)\s+([2-9]|10)\b/i) ||
    cleaned.match(/(?:^|\s)([2-9]|10)\s*$/);

  if (digitMatch && digitMatch[1]) {
    const n = parseInt(digitMatch[1], 10);
    if (Number.isFinite(n) && n >= 2 && n <= 10) return n;
  }

  const wordMap: Record<string, number> = {
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    teen: 3,
    chaar: 4,
    paanch: 5,
    panch: 5,
    chhe: 6,
  };
  const wordMatch = cleaned.match(/\b(two|three|four|five|six|seven|eight|paanch|panch|chaar|chhe)\s+(?:options?|looks?|outfits?|suits?|shirts?|pants?|kurtas?|colors?|colours?|shades?|styles?|ideas?|combos?|combinations?|rang|batao)\b/i);
  if (wordMatch && wordMatch[1]) {
    return wordMap[wordMatch[1].toLowerCase()] || null;
  }
  return null;
}

export function analyzeConsultationIntent(
  prompt: string,
  imageCount: number,
  fallbackLanguage: SupportedLanguage
): IntentAnalysis {
  const p = stripPromptControlMarkers(prompt || '');
  const lower = p.toLowerCase();
  const detectedLanguage = detectUserLanguage(p, fallbackLanguage);
  const requestedCount = extractRequestedOptionCount(p);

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
    /\b(bazaar|bazar|market|markets|shop|shops|shopping|boutique|boutiques|store|stores|mall|malls|pharmacy|pharmacies|servaid|dwatson|d\.watson|clinix|imtiaz|naheed|al-?fatah|daraz|near me|kahan se|where to buy|kahan milega|kahan milte|location|map|directions)\b/i.test(
      p
    );

  const isPureGreeting =
    imageCount === 0 &&
    /^(assalam|asalam|salam|slam|aoa|hi|hlo|helo|hello|hey|hy|namaste|kya hal|kaise ho|how are you|thanks|shukriya|dhanyawad|jazakallah)\b/i.test(
      lower
    ) &&
    lower.split(/\s+/).length <= 5 &&
    !/\b(detail|batao|samjhao|explain|fabric|color|colour|kurta|suit|outfit|grooming|hair|beard|skin|shoe|budget|bana|dikha|check|face|cream|mask|acne)\b/i.test(
      lower
    );

  const isDetailElaboration =
    imageCount === 0 &&
    /\b(detail\s*(mein|me|ma|main)?|aur\s*batao|mazeed\s*batao|explain\s*(more|in\s*detail)?|tell\s*me\s*more|vistaar|tafseel|step\s*by\s*step|break\s*(it\s*)?down|aage\s*batao|kyun|why\s*(does|this|so)|kaise\s*pair|how\s*to\s*(style|pair|layer)|same\s*in\s*another|cheaper\s*version|iska\s*matlab|is\s*se\s*sasta|iskay\s*saath)\b/i.test(
      lower
    );

  const isNonFashion =
    imageCount === 0 &&
    /\b(python|javascript|typescript|react code|html code|css code|sql query|calculus|algebra|solve\s+\d|prime minister|president|election|politics|breaking news|latest news|stock market|bitcoin|crypto|recipe for|how to cook|cook pasta|biryani recipe|cricket score|world cup|photosynthesis|quantum physics|capital of|write code|write a poem|tell me a joke)\b/i.test(
      lower
    ) &&
    !/\b(wear|outfit|dress|fashion|style|groom|kurta|shirt|suit|skin|hair|beard|color|face\s*wash|facewash|acne|makeup)\b/i.test(lower);

  const isGroomingTopic =
    /(skin\s?care|face\s?wash|facewash|cleanser|moisturi[sz]er|cream|lotion|sunscreen|sun\s?block|spf|serum|toner|scrub|micellar|lip\s*balm|acne|pimple|pimples|dana|danay|muhase|blackhead|whitehead|dark\s*circle|dark\s*spot|under[-\s]*eye|puffy\s*eyes|open\s*pores|pigmentation|jhaiyan|tanning|dry\s*skin|oily\s*skin|combination\s*skin|sensitive\s*skin|makeup|lipstick|foundation|concealer|compact|hair\s?fall|girte\s*bal|baal\s*gir|hair\s*oil|tel\b|dandruff|khushki|shampoo|conditioner|scalp|haircut|hairstyle|hair\s?care|taper|fade|beard|darhi|daari|mustache|khat|shave|hygiene|grooming|deodorant|perfume|attar|itr|oud|cologne|fragrance|face shape|round face|oval face|square face|चेहरा|बाल|त्वचा|दाढ़ी|خشک\s*جلد|چکنی\s*جلد|فیس\s*واش|بال\s*گرنا|داڑھی)/i.test(
      p
    );

  const isSkincareOrScalpHealth =
    /(skin\s?care|face\s?wash|facewash|cleanser|moisturi[sz]er|sunscreen|sun\s?block|acne|pimple|pimples|rash|eczema|oily skin|dry skin|combination skin|sensitive skin|pigmentation|dark spots|dark circles|under[-\s]*eye|blackhead|whitehead|open\s*pores|formula\s*cream|whitening\s*cream|hair\s?fall|girte\s*bal|dandruff|khushki|scalp|itchy|retinol|salicylic|niacinamide|tea tree|serum|hair\s*oil|beard growth|त्वचा|मुंहासे|झाइयां)/i.test(
      p
    );

  const isOutfitRequest =
    /\b(outfit|clothes|clothing|dress|suit|kapr|jora|shalwar|kurta|kameez|sherwani|lehenga|lehnga|gharara|sharara|anarkali|saree|sari|kurti|blazer|tuxedo|hoodie|jeans|chinos|shirt|wardrobe|capsule|eid|wedding|shaadi|shadi|nikkah|nikah|barat|walima|mehndi|mayun|dholki|party|office|interview|office wear|interview outfit|uni wear|travel outfit|pehn|कपड़े|कुर्ता|शेरवानी|साड़ी|लहंगा|look|looks|mood\s*(?:modern|traditional|casual|formal|fusion|minimal)|modern\s*style|upgrade|alternatives|option)\b/i.test(
      p
    );

  const isColorTopic = /\b(color|colour|rang|skin tone|undertone|wheatish|fair|deep|shade|palette|contrast|match|रंग)\b/i.test(
    p
  );
  const isShoesTopic = /\b(shoe|shoes|footwear|khussa|peshawari|chappal|sneaker|loafer|oxford|boot|boots|sandal|heels?|joota|jootay|monk|जूते)\b/i.test(p);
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

  // Pairing exception: "white kurta ke saath shoes" is primarily a footwear pairing question, NOT a full kurta outfit request!
  const isShoesWithOutfitQuery =
    isShoesTopic &&
    /\b(ke\s*saath|ke\s*sath|with|for|par|pe)\b/i.test(lower) &&
    !/\b(full\s*outfit|poora\s*suit|poora\s*outfit|4\s*options|walima\s*outfit|wedding\s*outfit)\b/i.test(lower);

  const wantsTrendSearch =
    wantsReferencePhotos ||
    wantsPlaces ||
    isGroomingTopic ||
    isShoesTopic ||
    /\b(trend|trends|trending|2025|2026|collection|brand|brands|popular|current|latest|price|pkr|rs|available|pakistan|khaadi|sapphire|sana safinaz|maria\.?b|jenpharm|cerave|cetaphil|conatural|neutrogena|vince|garnier)\b/i.test(
      p
    );

  const requestedDomains: RequirementDomain[] = [];
  if (isOutfitRequest) requestedDomains.push('outfit');
  if (/\b(skin\s?care|face\s?wash|facewash|cleanser|moisturi[sz]er|sunscreen|sun\s?block|spf|serum|toner|scrub|acne|pimple|pimples|daane|danay|muhase|dark\s*circles?|dark\s*spots?|pigmentation|oily\s*skin|dry\s*skin|sensitive\s*skin|combination\s*skin)\b/i.test(p)) {
    requestedDomains.push('skincare');
  }
  if (/\b(makeup|make-up|lipstick|foundation|concealer|eyeliner|mascara|blush|highlighter|contour|bridal\s*makeup|party\s*makeup)\b/i.test(p)) {
    requestedDomains.push('makeup');
  }
  if (/\b(haircut|hairstyle|hair\s*style|hair\s?fall|girte\s*bal|dandruff|khushki|shampoo|hair\s*oil|beard|darhi|daari|mustache|khat|fade|taper)\b/i.test(p)) {
    requestedDomains.push('hair_beard');
  }
  if (wantsPlaces && !requestedDomains.includes('shopping')) {
    requestedDomains.push('shopping');
  }
  const hasExplicitOutfitAndGroomingCombo =
    isOutfitRequest &&
    isGroomingTopic &&
    /\b(outfit|dress|kapr\w*|suit|kurta|shalwar|lehenga|sherwani|wear|pehn)\b/i.test(lower);
  const isMultiPartQuery =
    requestedDomains.filter((d) => d !== 'shopping').length >= 2 || hasExplicitOutfitAndGroomingCombo;

  let intent: UserIntentType = 'fashion_education';
  if (isNonFashion) intent = 'non_fashion';
  else if (wantsImageGeneration) intent = 'image_generation';
  else if (imageCount > 0) intent = 'photo_audit';
  else if (isPureGreeting) intent = 'casual_greeting';
  else if (isMultiDayOrComparison) intent = 'multi_outfit';
  else if (hasExplicitOutfitAndGroomingCombo) intent = 'single_outfit';
  else if (isGroomingTopic && !/\b(full\s*outfit|wedding\s*outfit|walima\s*outfit|eid\s*outfit|kapray\s*batao)\b/i.test(lower))
    intent = 'grooming_skincare_hair';
  else if (isShoesWithOutfitQuery || (isShoesTopic && !isOutfitRequest))
    intent = 'footwear_pairing';
  else if (isDetailElaboration && !isOutfitRequest) intent = 'detail_elaboration';
  else if (wantsPlaces && !isOutfitRequest) intent = 'shopping_places';
  else if (wantsTrendSearch && !isOutfitRequest) intent = 'trend_search';
  else if (isColorTopic && !isOutfitRequest) intent = 'color_matching';
  else if (isEducation && !isOutfitRequest) intent = 'fashion_education';
  else if (/\b(budget|capsule|week|days|multiple|options|alternatives|comparisons?|compare)\b/i.test(lower) && isOutfitRequest)
    intent = 'multi_outfit';
  else if (isOutfitRequest) intent = 'single_outfit';
  else if (wantsPlaces) intent = 'shopping_places';
  else if (isDetailElaboration) intent = 'detail_elaboration';

  const wantsProductCards =
    !isNonFashion &&
    !isPureGreeting &&
    !hasExplicitOutfitAndGroomingCombo &&
    imageCount === 0 &&
    (intent === 'grooming_skincare_hair' ||
      intent === 'footwear_pairing' ||
      intent === 'shopping_places' ||
      (intent === 'color_matching' && !isOutfitRequest) ||
      (intent === 'detail_elaboration' && isGroomingTopic));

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
    isMultiPartQuery ||
    intent === 'multi_outfit' ||
    intent === 'detail_elaboration' ||
    intent === 'grooming_skincare_hair' ||
    hasMultiConstraints ||
    isDetailElaboration ||
    isFabricOrCutTopic ||
    (isOutfitRequest && (wordCount >= 10 || isColorTopic)) ||
    /\b(detail|step by step|routine|complete|comparison|compare|table|guide|capsule|mistake|why|layering|undertone)\b/i.test(lower);

  const asksHairOrBeardExplicitly =
    /\b(hair\s?fall|girte\s*bal|baal\s*gir|hair\s*oil|dandruff|khushki|shampoo|conditioner|scalp|haircut|hairstyle|hair\s?care|taper|fade|beard|darhi|daari|mustache|khat|shave|hair|baal|bal)\b/i.test(
      p
    );
  const asksFragranceExplicitly = /\b(perfume|attar|itr|oud|cologne|fragrance|deodorant|khushbu|khushboo)\b/i.test(p);
  const isPureSkincareQuery =
    !isNonFashion &&
    !isOutfitRequest &&
    !hasExplicitOutfitAndGroomingCombo &&
    !asksHairOrBeardExplicitly &&
    !asksFragranceExplicitly &&
    (isSkincareOrScalpHealth ||
      /\b(skin|face\s*wash|facewash|cleanser|moisturi[sz]er|sunblock|sunscreen|acne|pimple|pimples|dark\s*circles?|under[-\s]*eye|daane|danay|muhase|oily|dry|sensitive|combination|makeup)\b/i.test(
        lower
      ));

  return {
    intent,
    requestedFormatMode,
    complexity: isComplex && !isNonFashion && intent !== 'casual_greeting' ? 'complex' : 'simple',
    wantsImageGeneration,
    wantsReferencePhotos,
    wantsPlaces,
    wantsTrendSearch,
    wantsProductCards,
    isPureSkincareQuery,
    isNonFashion,
    needsGroomingDisclaimer: isSkincareOrScalpHealth || (intent === 'grooming_skincare_hair' && isSkincareOrScalpHealth),
    detectedLanguage,
    requestedCount,
    requestedDomains,
    isMultiPartQuery,
  };
}

export type RequirementDomain =
  | 'outfit'
  | 'skincare'
  | 'hair_beard'
  | 'makeup'
  | 'shopping'
  | 'other';

export interface RequirementAssessment {
  mode: 'collect' | 'generate' | 'general_labeled';
  domain: RequirementDomain;
  requestedDomains?: RequirementDomain[];
  explicitQuestionsFirst: boolean;
  wantsImmediateGeneral: boolean;
  clarificationTurnsInThread: number;
  collected: {
    gender: string;
    age: string;
    occasion: string;
    style: string;
    colorPreference: string;
    skinTone: string;
    skinType: string;
    concern: string;
    budget: string;
    budgetMaxPkr?: number;
    location: string;
    faceOrHairPref: string;
  };
  missingFields: string[];
  nextQuestionField: string | null;
  threadCombinedUserText: string;
  threadAnalysis: IntentAnalysis;
  resolvedThreadLanguage: SupportedLanguage;
  collectionSystemInstruction: string;
  collectionTaskGuidance: string;
  generationContextSummary: string;
}

function buildClarificationPrompt(params: {
  fields: string[];
  domain: RequirementDomain;
  lang: SupportedLanguage;
  collected: RequirementAssessment['collected'];
  explicitQuestionsFirst: boolean;
  isFirstTurn: boolean;
}): { ackPrefix: string; question: string; questionsList: string[]; syncPrompt: string } {
  const { fields, domain, lang, collected, explicitQuestionsFirst, isFirstTurn } = params;
  const targetFields = fields.length > 0 ? fields : ['occasion'];
  const isUr =
    lang === 'ur' ||
    /^(punjabi|sindhi|pashto|balochi|saraiki|hindko|kashmiri|brahui|shina|balti)$/.test(lang);
  const isEn = lang === 'en';
  const isHi = lang === 'hi';

  const summaryBits = [
    collected.gender || '',
    collected.age || '',
    collected.occasion && collected.occasion !== 'Everyday' ? collected.occasion : '',
    collected.style || '',
    collected.skinType || '',
    collected.concern || '',
    collected.budget || '',
  ].filter(Boolean);

  if (isUr) {
    const ack =
      summaryBits.length > 0
        ? `ضرور! (${summaryBits.join('، ')}) کے مطابق صحیح مشورہ دینے سے پہلے صرف یہ باتیں واضح کر دیں:`
        : isFirstTurn
        ? explicitQuestionsFirst
          ? 'جی بالکل! آپ کی پسند کے مطابق مکمل مشورہ تیار کرنے سے پہلے یہ ضروری باتیں واضح کر دیں:'
          : 'جی بالکل! آپ کے لیے درست مشورہ تیار کرنے کے لیے پہلے یہ واضح کر دیں:'
        : 'جی بالکل!';

    const occLabelUr =
      collected.occasion && collected.occasion !== 'Everyday' ? `${collected.occasion} ` : '';
    const qMap: Record<string, string> = {
      gender: `ضرور! پہلے یہ بتائیں کہ یہ ${occLabelUr}لُک **Male** کے لیے چاہیے یا **Female** کے لیے؟ (اور اگر کوئی خاص رنگ یا اسٹائل پسند ہو تو وہ بھی بتا دیں!)`,
      occasion:
        domain === 'makeup'
          ? 'آپ یہ میک اپ کس موقع (Occasion) کے لیے چاہتے ہیں — مہندی، بارات، ولیمہ، پارٹی یا روزمرہ؟'
          : 'یہ لباس کس موقع (Occasion) کے لیے چاہیے — مہندی، بارات، ولیمہ، عید، دفتر، یونیورسٹی یا روزمرہ؟',
      style: 'آپ کو کس طرح کا اسٹائل پسند ہے — Traditional (روایتی)، Modern (جدید)، یا Fusion؟',
      budget: 'آپ کا اندازاً کل بجٹ (PKR میں) کتنا ہے؟',
      color: 'کیا آپ کا کوئی خاص پسندیدہ رنگ ہے؟',
      skinTone: 'آپ کی اسکن ٹون کیسی ہے — Fair، Wheatish/Medium یا Dusky؟',
      skinType_and_concern: 'آپ کی اسکن ٹائپ کیا ہے (Oily، Dry، Combination، Sensitive یا Normal) اور جلد کا خاص مسئلہ (مثلاً دانے، خشکی یا سیاہ حلقے)؟',
      faceOrHairPref: 'آپ کیسا ہیئرکٹ یا داڑھی کا اسٹائل پسند کرتے ہیں؟',
      location: 'آپ کس شہر یا علاقے میں شاپنگ کرنا چاہتے ہیں؟',
    };

    const questionsList = targetFields.map((f) => qMap[f] || qMap.occasion);
    const formattedQuestions =
      questionsList.length === 1
        ? questionsList[0]
        : questionsList.map((q, idx) => `${idx + 1}. ${q}`).join('\n');

    return {
      ackPrefix: targetFields.length === 1 && targetFields[0] === 'gender' ? '' : ack,
      question: formattedQuestions,
      questionsList,
      syncPrompt:
        targetFields.length === 1 && targetFields[0] === 'gender'
          ? questionsList[0]
          : `${ack}\n\n${formattedQuestions}`,
    };
  }

  if (isEn) {
    const ack =
      summaryBits.length > 0
        ? `Got it (${summaryBits.join(', ')})! Before I put together the exact plan, please confirm:`
        : isFirstTurn
        ? explicitQuestionsFirst
          ? "Sure! I'll prepare a tailored recommendation for you. Please confirm these quick details first:"
          : 'Sure! Before I suggest the best match, please share:'
        : 'Got it!';

    const occLabelEn =
      collected.occasion && collected.occasion !== 'Everyday' ? `${collected.occasion} ` : '';
    const qMap: Record<string, string> = {
      gender: `Sure! First, is this ${occLabelEn}look for **Male** or **Female**? (Feel free to share any color or style preference too!)`,
      occasion:
        domain === 'makeup'
          ? 'What occasion is this makeup look for (e.g., Mehndi, Barat, Walima, Party, or Everyday)?'
          : 'What occasion is this outfit for (e.g., Mehndi, Barat, Wedding, Office, University, or Casual)?',
      style: 'Which style do you prefer — Traditional, Modern, or Fusion?',
      budget: 'What is your approximate total budget (in PKR)?',
      color: 'Do you have any color preference?',
      skinTone: 'What is your skin tone (e.g., Fair, Wheatish / Medium, Olive, or Dusky)?',
      skinType_and_concern: 'What is your skin type (Oily, Dry, Combination, Sensitive, or Normal) and main concern (e.g., acne, dark circles, dryness)?',
      faceOrHairPref: 'What hair/beard style or length are you aiming for?',
      location: 'Which city or area are you shopping in?',
    };

    const questionsList = targetFields.map((f) => qMap[f] || qMap.occasion);
    const formattedQuestions =
      questionsList.length === 1
        ? questionsList[0]
        : questionsList.map((q, idx) => `${idx + 1}. ${q}`).join('\n');

    return {
      ackPrefix: targetFields.length === 1 && targetFields[0] === 'gender' ? '' : ack,
      question: formattedQuestions,
      questionsList,
      syncPrompt:
        targetFields.length === 1 && targetFields[0] === 'gender'
          ? questionsList[0]
          : `${ack}\n\n${formattedQuestions}`,
    };
  }

  if (isHi) {
    const ack =
      summaryBits.length > 0
        ? `ठीक है (${summaryBits.join(', ')})! सही सुझाव देने से पहले कृपया ये बातें बताएं:`
        : 'बिल्कुल! सही पर्सनलाइज़्ड सुझाव देने से पहले कृपया बताएं:';
    const occLabelHi =
      collected.occasion && collected.occasion !== 'Everyday' ? `${collected.occasion} ` : '';
    const qMap: Record<string, string> = {
      gender: `बिल्कुल! पहले यह बताएं कि यह ${occLabelHi}लुक **Male** के लिए चाहिए या **Female** के लिए? (अगर कोई खास रंग या स्टाइल पसंद हो तो वह भी बता दें!)`,
      occasion: 'यह किस occasion के लिए चाहिए — मेहंदी, शादी, पार्टी, ऑफिस या कैज़ुअल?',
      style: 'आपको किस तरह का स्टाइल पसंद है — Traditional, Modern या Fusion?',
      budget: 'आपका अनुमानित कुल बजट (PKR में) क्या है?',
      color: 'क्या आपका कोई खास पसंदीदा रंग है?',
      skinTone: 'आपकी स्किन टोन कैसी है (Fair, Wheatish/Medium या Dusky)?',
      skinType_and_concern: 'आपकी स्किन टाइप (Oily, Dry, Combination, Normal) और मुख्य समस्या क्या है?',
      faceOrHairPref: 'आप किस तरह का हेयरकट या दाढ़ी का स्टाइल पसंद करते हैं?',
      location: 'आप किस शहर या इलाके में शॉपिंग करना चाहते हैं?',
    };
    const questionsList = targetFields.map((f) => qMap[f] || qMap.occasion);
    const formattedQuestions =
      questionsList.length === 1
        ? questionsList[0]
        : questionsList.map((q, idx) => `${idx + 1}. ${q}`).join('\n');
    return {
      ackPrefix: targetFields.length === 1 && targetFields[0] === 'gender' ? '' : ack,
      question: formattedQuestions,
      questionsList,
      syncPrompt:
        targetFields.length === 1 && targetFields[0] === 'gender'
          ? questionsList[0]
          : `${ack}\n\n${formattedQuestions}`,
    };
  }

  // Default: Natural Roman Urdu
  const ack =
    summaryBits.length > 0
      ? `Zaroor! (${summaryBits.join(', ')}) ke mutabiq sahi recommendation dene se pehle yeh clear kar dein:`
      : isFirstTurn
      ? explicitQuestionsFirst
        ? 'Bilkul! Aap ke liye bilkul sahi personalized recommendation banane se pehle yeh zaroori details bata dein:'
        : 'Bilkul! Aap ke liye bilkul sahi recommendation banane ke liye pehle yeh bata dein:'
      : 'Samajh gaya! Bas yeh detail aur bata dein:';

  const occLabelRo =
    collected.occasion && collected.occasion !== 'Everyday' ? `${collected.occasion} ` : '';
  const qMap: Record<string, string> = {
    gender: `Zaroor! Pehle yeh batayein ke yeh ${occLabelRo}look **Male** ke liye chahiye ya **Female** ke liye? (Aur agar koi khas rang ya style pasand ho to woh bhi bata dein!)`,
    occasion:
      domain === 'makeup'
        ? 'Yeh makeup look kis mauqe (occasion) ke liye chahiye — Mehndi, Barat, Walima, Party ya Daily?'
        : 'Yeh outfit kis mauqe (occasion) ke liye chahiye — Mehndi, Barat, Wedding, Eid, Office, University ya Casual?',
    style: 'Aap ko kis tarah ka style pasand hai — Traditional, Modern, ya Fusion?',
    budget: 'Aap ka approximate total PKR budget kya hai?',
    color: 'Kya aap ka koi khas color (rang) pasand hai?',
    skinTone: 'Aap ki skin tone kaisi hai — Fair, Wheatish (Gandumi), Olive ya Dusky (Sanwli)?',
    skinType_and_concern: 'Aap ki skin type kya hai (Oily, Dry, Combination, Sensitive ya Normal) aur koi khas skin concern (jaise pimples, dryness ya dark circles)?',
    faceOrHairPref: 'Aap ko kis tarah ka haircut ya beard style pasand hai?',
    location: 'Aap kis city ya area mein shopping karna chahte hain?',
  };

  const questionsList = targetFields.map((f) => qMap[f] || qMap.occasion);
  const formattedQuestions =
    questionsList.length === 1
      ? questionsList[0]
      : questionsList.map((q, idx) => `${idx + 1}. ${q}`).join('\n');

  return {
    ackPrefix: targetFields.length === 1 && targetFields[0] === 'gender' ? '' : ack,
    question: formattedQuestions,
    questionsList,
    syncPrompt:
      targetFields.length === 1 && targetFields[0] === 'gender'
        ? questionsList[0]
        : `${ack}\n\n${formattedQuestions}`,
  };
}

export function assessRequirementCompleteness(params: {
  prompt: string;
  history: Array<{ role: string; text?: string; content?: string }>;
  imageCount: number;
  fallbackLanguage: SupportedLanguage;
  explicitGender?: string;
  explicitAge?: string;
  explicitStyle?: string;
  explicitSeason?: string;
  explicitBudgetTier?: string;
  explicitSkinTone?: string;
  convertedMaxPkr?: number;
  convertedBudgetContext?: string;
  liveWeatherArea?: string;
  photoMemory?: any;
  hasWardrobeItems?: boolean;
  manualGender?: string;
  inferredGender?: string;
}): RequirementAssessment {
  const cleanPrompt = stripPromptControlMarkers(params.prompt || '');
  const currentLower = cleanPrompt.toLowerCase();
  const hist = Array.isArray(params.history) ? params.history : [];

  // Identify most recent completed recommendation in history (NEVER mistake a multi-question clarification for a completed recommendation)
  let lastCompletedBotIdx = -1;
  for (let i = hist.length - 1; i >= 0; i--) {
    const h = hist[i];
    const role = String(h?.role || '').toLowerCase();
    if (role !== 'bot' && role !== 'assistant' && role !== 'model') continue;
    const rawTxt = String(h?.text || h?.content || '');
    if (/\[CLARIFICATION\]/i.test(rawTxt)) continue;
    const bodyWithoutSessionPrefix = rawTxt.replace(/^Session Context:[^\n]*?(?=\b(?:Bilkul|Zaroor|Sure|Got it|Samajh|جی|ضرور|1\.|Men|Male)\b|\n|$)/i, '').trim();
    const isClarificationQuestionTurn =
      !/\b(?:Recommended Items|Options|Top|Fabric|Darzi Cut|Observations|Total|Estimated Total):/i.test(bodyWithoutSessionPrefix) &&
      (/\?\s*$/.test(bodyWithoutSessionPrefix) ||
        (bodyWithoutSessionPrefix.match(/\?/g) || []).length >= 2 ||
        /^\s*(?:Yeh|Is this|What|Which|Before I|Zaroor!.*clear|Got it.*confirm|جی بالکل)/i.test(bodyWithoutSessionPrefix) && !/(?:PKR|Rs\.?)\s*\d/i.test(bodyWithoutSessionPrefix));
    if (isClarificationQuestionTurn) continue;

    const hasRecommendationStructure =
      /\b(?:Recommended Items|Options|Top|Fabric|Darzi Cut|Observations|Total|Outfit|Face\s*Wash|Moisturizer|Footwear):/i.test(bodyWithoutSessionPrefix) ||
      (/(?:^|\n)\s*(?:[-*•]|\d+\.)\s+\*{0,2}[A-Za-z0-9\u0600-\u06FF]/m.test(bodyWithoutSessionPrefix) &&
        !bodyWithoutSessionPrefix.includes('?')) ||
      (/(?:PKR|Rs\.?|~)\s*\d/i.test(bodyWithoutSessionPrefix) && bodyWithoutSessionPrefix.length >= 110);
    if (hasRecommendationStructure) {
      lastCompletedBotIdx = i;
      break;
    }
  }

  const explicitQuestionsFirstInCurrent =
    /\b(pehlay\s*sawal|pehle\s*sawal|pehlay\s*sawaal|pehle\s*sawaal|sawal\s*puch|sawaal\s*puch|pehlay\s*pooch|pehle\s*pooch|pooch\s*lo|puch\s*lo|puchna|ask\s*(?:me\s*)?questions?\s*first|ask\s*first|before\s*(?:suggesting|generating|making|giving)|pehle\s*details|pehlay\s*details)\b/i.test(
      currentLower
    );

  const wantsImmediateGeneral =
    !explicitQuestionsFirstInCurrent &&
    /\b(general\s*(?:idea|outfit|suggestion|advice|tips?)|random\s*(?:idea|outfit|suggestion)|koi\s*bhi\s*(?:idea|outfit|bata|suggest)|abhi\s*(?:idea|general|bata\s*do|de\s*do)|skip\s*questions?|no\s*questions?|sawal\s*mat\s*puch|sawal\s*na\s*puch|just\s*suggest|seedha\s*batao|direct\s*batao|fori\s*idea)\b/i.test(
      currentLower
    );

  const lastBotWasMostRecent = lastCompletedBotIdx >= 0 && lastCompletedBotIdx >= hist.length - 2;
  const isRefinementOnCompleted =
    lastCompletedBotIdx >= 0 &&
    lastBotWasMostRecent &&
    !explicitQuestionsFirstInCurrent &&
    /\b(cheaper|sasta|sasti|kam\s*budget|darker|lighter|is\s*mein|is\s*ke\s*saath|iskay\s*saath|option\s*[1-6]|look\s*[1-6]|darzi\s*slip|tailor\s*slip|detail\s*mein|explain|aur\s*options|more\s*options|shoes\s*for\s*this|footwear\s*for\s*this|dupatta|colour\s*change|color\s*change|version|same\s*in|under\s*\d|isko|is\s*ka|pic|pics|photo|tasveer)\b/i.test(
      currentLower
    );

  const isFreshGenericAskAfterCompleted =
    lastCompletedBotIdx >= 0 &&
    lastBotWasMostRecent &&
    !isRefinementOnCompleted &&
    (explicitQuestionsFirstInCurrent ||
      /\b(outfit|kapr\w*|suit|dress|look|skincare|skin\s*care|routine|face\s*wash|facewash|haircut|beard|makeup|cleanser|moisturizer|sunblock)\b/i.test(
        currentLower
      ));

  const sliceStart = isFreshGenericAskAfterCompleted ? hist.length : lastCompletedBotIdx + 1;
  const activeSlice = hist.slice(sliceStart);

  const userTurnsInThread: string[] = [];
  let clarificationTurnsInThread = 0;
  for (const h of activeSlice) {
    const role = String(h?.role || '').toLowerCase();
    const txt = stripPromptControlMarkers(String(h?.text || h?.content || ''));
    if (!txt) continue;
    if (role === 'user') {
      userTurnsInThread.push(txt);
    } else if (role === 'bot' || role === 'assistant' || role === 'model') {
      clarificationTurnsInThread++;
    }
  }
  if (cleanPrompt) {
    userTurnsInThread.push(cleanPrompt);
  }

  // Persistent personal profile facts stated by the user earlier in this conversation (when not switching to another person)
  const isSwitchingTargetPerson =
    /\b(for someone else|for another|for my (?:friend|sister|brother|wife|husband|mother|father|daughter|son|kid|kids|abbu|ami|bhai|behen)|kisi aur|behen ke liye|bhai ke liye|bachon ke liye|abbu ke liye|ami ke liye)\b/i.test(
      currentLower
    );
  const fullUserHistoryText = hist
    .filter((h) => String(h?.role || '').toLowerCase() === 'user')
    .map((h) => stripPromptControlMarkers(String(h?.text || h?.content || '')))
    .filter(Boolean)
    .join(' . ');
  const fullHistAutoCtx = !isSwitchingTargetPerson && fullUserHistoryText
    ? detectAutoContextServer({
        prompt: fullUserHistoryText,
        explicitGender: 'auto',
        explicitAge: 'auto',
        explicitSeason: 'auto',
      })
    : null;

  const threadCombinedUserText = userTurnsInThread.join(' . ').trim();
  const threadLower = threadCombinedUserText.toLowerCase();

  // Language resolution: short 1-3 word answers like "Men" or "Casual" must keep the active thread language
  const wordCountCurrent = cleanPrompt.split(/\s+/).filter(Boolean).length;
  const resolvedThreadLanguage =
    userTurnsInThread.length > 1 && wordCountCurrent <= 3
      ? detectUserLanguage(threadCombinedUserText, params.fallbackLanguage)
      : detectUserLanguage(cleanPrompt || threadCombinedUserText, params.fallbackLanguage);

  const currentAnalysis = analyzeConsultationIntent(cleanPrompt, params.imageCount, resolvedThreadLanguage);
  const threadAnalysis = analyzeConsultationIntent(
    threadCombinedUserText,
    params.imageCount,
    resolvedThreadLanguage
  );

  // Determine whether sidebar dropdown values are genuinely user-provided for THIS request vs stale auto-synced state
  const allowSidebarValues =
    !isSwitchingTargetPerson &&
    !explicitQuestionsFirstInCurrent &&
    !isFreshGenericAskAfterCompleted &&
    lastCompletedBotIdx === -1;

  const autoCtx = detectAutoContextServer({
    prompt: threadCombinedUserText,
    explicitGender: allowSidebarValues ? String(params.explicitGender || 'auto') : 'auto',
    explicitAge: allowSidebarValues ? String(params.explicitAge || 'auto') : 'auto',
    explicitSeason: allowSidebarValues ? String(params.explicitSeason || 'auto') : 'auto',
  });

  // Domain classification across the active thread (supports single AND multi-part requests)
  const hasOutfitKeywords =
    /\b(outfit|clothes|clothing|dress|suit|kapr|jora|shalwar|kurta|kameez|sherwani|lehenga|lehnga|gharara|sharara|anarkali|saree|sari|kurti|blazer|tuxedo|hoodie|jeans|chinos|shirt|wardrobe|capsule|eid|wedding|shaadi|shadi|nikkah|nikah|barat|walima|mehndi|mayun|dholki|party|office|interview|pehn|look)\b/i.test(
      threadCombinedUserText
    );
  const hasMakeupKeywords =
    /\b(makeup|make-up|lipstick|foundation|concealer|eyeliner|mascara|blush|highlighter|contour|bridal\s*makeup|party\s*makeup|eye\s*look)\b/i.test(
      threadLower
    );
  const hasSkincareKeywords =
    /\b(skin\s?care|face\s?wash|facewash|cleanser|moisturi[sz]er|sunscreen|sun\s?block|spf|serum|toner|scrub|acne|pimple|pimples|daane|danay|muhase|blackhead|whitehead|dark\s*circles?|dark\s*spots?|under[-\s]*eye|pigmentation|jhaiyan|oily\s*skin|dry\s*skin|sensitive\s*skin|combination\s*skin)\b/i.test(
      threadLower
    );
  const hasHairBeardKeywords =
    /\b(haircut|hairstyle|hair\s*style|hair\s?fall|girte\s*bal|dandruff|khushki|shampoo|hair\s*oil|beard|darhi|daari|mustache|khat|fade|taper)\b/i.test(
      threadLower
    );
  const hasShoppingKeywords =
    /\b(bazaar|bazar|market|markets|shop|shops|shopping|boutique|boutiques|store|stores|mall|malls|kahan\s*se|where\s*to\s*buy|kahan\s*milega|kahan\s*milte|qareebi\s*dukaan|near\s*me)\b/i.test(
      threadLower
    );

  let domain: RequirementDomain = 'other';
  if (params.imageCount > 0 || currentAnalysis.isNonFashion || currentAnalysis.intent === 'casual_greeting') {
    domain = 'other';
  } else if (
    (currentAnalysis.intent === 'fashion_education' || currentAnalysis.intent === 'detail_elaboration') &&
    userTurnsInThread.length <= 1 &&
    !hasOutfitKeywords &&
    !explicitQuestionsFirstInCurrent
  ) {
    domain = 'other';
  } else if (hasShoppingKeywords && !hasOutfitKeywords) {
    domain = 'shopping';
  } else if (hasOutfitKeywords) {
    domain = 'outfit';
  } else if (hasMakeupKeywords) {
    domain = 'makeup';
  } else if (hasSkincareKeywords) {
    domain = 'skincare';
  } else if (hasHairBeardKeywords) {
    domain = 'hair_beard';
  } else if (hasShoppingKeywords) {
    domain = 'shopping';
  } else if (
    threadAnalysis.intent === 'single_outfit' ||
    threadAnalysis.intent === 'multi_outfit'
  ) {
    domain = 'outfit';
  }

  const requestedDomains: RequirementDomain[] = [];
  if (hasOutfitKeywords) requestedDomains.push('outfit');
  if (hasMakeupKeywords) requestedDomains.push('makeup');
  if (hasSkincareKeywords) requestedDomains.push('skincare');
  if (hasHairBeardKeywords) requestedDomains.push('hair_beard');
  if (hasShoppingKeywords) requestedDomains.push('shopping');

  // Extract structured user requirements strictly from thread user messages (+ allowed sidebar / non-switched session profile)
  const explicitUnisex = /\b(unisex|both|dono|male\s*(?:and|&|aur|ya)\s*female|men\s*(?:and|&|aur|ya)\s*women)\b/i.test(
    threadLower
  );
  const photoMemoryGender =
    !isSwitchingTargetPerson &&
    params.photoMemory &&
    typeof params.photoMemory === 'object' &&
    params.photoMemory.photoType === 'person' &&
    params.photoMemory.gender &&
    params.photoMemory.gender !== 'unknown'
      ? params.photoMemory.gender === 'Women' || params.photoMemory.gender === 'women'
        ? 'Women'
        : params.photoMemory.gender === 'Men' || params.photoMemory.gender === 'men'
        ? 'Men'
        : ''
      : '';

  const manualGenderNorm = String(params.manualGender || '').trim().toLowerCase();
  const explicitGenderNorm = String(
    params.manualGender || (allowSidebarValues ? params.explicitGender : '') || ''
  )
    .trim()
    .toLowerCase();
  const explicitSidebarGender =
    !isSwitchingTargetPerson &&
    explicitGenderNorm &&
    explicitGenderNorm !== 'auto' &&
    explicitGenderNorm !== 'null'
      ? explicitGenderNorm === 'women' || explicitGenderNorm === 'female'
        ? 'Women'
        : explicitGenderNorm === 'men' || explicitGenderNorm === 'male'
        ? 'Men'
        : explicitGenderNorm === 'unisex'
        ? 'Unisex'
        : /kids/i.test(explicitGenderNorm)
        ? 'Kids'
        : ''
      : '';
  const convGenderResolution = resolveEffectiveGenderWithSource({
    latestUserMessage: cleanPrompt,
    history: isSwitchingTargetPerson ? [] : hist,
    manualGender:
      !isSwitchingTargetPerson && manualGenderNorm && manualGenderNorm !== 'auto'
        ? params.manualGender
        : undefined,
    photoMemoryGender,
    storedInferredGender: isSwitchingTargetPerson ? undefined : params.inferredGender,
  });
  const convInferredOnly = inferGenderFromConversation(cleanPrompt, isSwitchingTargetPerson ? [] : hist);
  const detectedGender =
    convGenderResolution.source === 'target'
      ? convGenderResolution.gender
      : explicitSidebarGender ||
        photoMemoryGender ||
        (convGenderResolution.gender !== 'unknown'
          ? convGenderResolution.gender
          : explicitUnisex
          ? 'Unisex'
          : convInferredOnly.gender !== 'unknown'
          ? convInferredOnly.gender
          : autoCtx.resolvedGender !== 'Unisex' && autoCtx.resolvedGender !== 'auto'
          ? autoCtx.resolvedGender
          : '');

  const userSaidEverydayOccasion =
    userTurnsInThread.length > 1 &&
    /\b(everyday|daily|regular|normal|general|routine|bas\s*aise\s*hi|koi\s*bhi\s*event|anything|any)\b/i.test(
      threadLower
    );
  const detectedOccasion =
    autoCtx.occasion !== 'Everyday'
      ? autoCtx.occasion
      : userSaidEverydayOccasion
      ? 'Casual / Everyday'
      : '';

  const styleMatch = threadLower.match(
    /\b(traditional|eastern|desi|cultural|shalwar\s*kameez|kurta\s*pajama|modern|fusion|indo[-\s]*west|western|minimal|minimalist|simple|sada|formal|semi[-\s]*formal|casual|street\s*wear|streetwear|luxury|royal|heavy|fancy)\b/i
  );
  const userSkippedStyle =
    userTurnsInThread.length > 1 &&
    /\b(jo\s*aap\s*ko\s*best|koi\s*bhi\s*style|any\s*style|anything|up\s*to\s*you)\b/i.test(threadLower);
  const detectedStyle =
    (allowSidebarValues &&
    params.explicitStyle &&
    params.explicitStyle !== 'auto' &&
    params.explicitStyle !== 'null'
      ? params.explicitStyle
      : '') ||
    (styleMatch ? styleMatch[1] : userSkippedStyle ? 'Flexible' : '');

  const parsedConvertedMax =
    typeof params.convertedMaxPkr === 'number' &&
    Number.isFinite(params.convertedMaxPkr) &&
    params.convertedMaxPkr > 0
      ? Math.round(params.convertedMaxPkr)
      : 0;
  const userSkippedBudget =
    userTurnsInThread.length > 1 &&
    /\b(flexible|no\s*limit|koi\s*limit\s*nahi|koi\s*bhi\s*budget|affordable|sasta|low\s*budget|medium\s*budget|high\s*budget|any\s*budget|doesn'?t\s*matter)\b/i.test(
      threadLower
    );
  const detectedBudget =
    autoCtx.budget ||
    (parsedConvertedMax > 0
      ? params.convertedBudgetContext || `Approx. PKR ${parsedConvertedMax.toLocaleString()}`
      : '') ||
    (allowSidebarValues &&
    params.explicitBudgetTier &&
    params.explicitBudgetTier !== 'auto' &&
    params.explicitBudgetTier !== 'null'
      ? params.explicitBudgetTier
      : '') ||
    (userSkippedBudget ? 'Flexible' : '');

  const colorMatch = threadLower.match(
    /\b(black|white|off[-\s]*white|ivory|blue|navy|green|emerald|olive|mehndi|yellow|mustard|red|maroon|pink|peach|purple|grey|gray|brown|beige|cream|gold|silver|dark|light|pastel|vibrant|bright|neutral|kala|safed|neela|sabz|peela|laal|gulabi|bhoora|koi\s*bhi\s*rang|any\s*color)\b/i
  );

  const skinTypeRaw =
    autoCtx.skinType ||
    (threadLower.match(/\b(oily|dry|combination|sensitive|normal|chikni|khushk|hassas)\b/i)?.[1] || '') ||
    (fullHistAutoCtx?.skinType || '');
  const concernMatch = threadLower.match(
    /\b(acne|pimple|pimples|daane|danay|muhase|blackhead|whitehead|dark\s*circles?|dark\s*spots?|pigmentation|jhaiyan|dull|tan|tanning|glow|anti[-\s]*aging|wrinkle|pores|redness|rash|oil\s*control|hydration|moistur\w*|sunblock|sunscreen|cleanser|hair\s*fall|girte\s*bal|dandruff|khushki)\b/i
  );

  const faceOrHairMatch = threadLower.match(
    /\b(round|oval|square|diamond|heart|long\s*face|thin|thick|curly|straight|wavy|short|medium|long|fade|taper|crop|undercut|pompadour|quiff|stubble|boxed|full\s*beard|clean\s*shave|khat|hair\s*fall|dandruff|khushki|oily\s*scalp|dry\s*scalp)\b/i
  );

  const locationRx =
    /\b(lahore|karachi|islamabad|rawalpindi|pindi|faisalabad|multan|peshawar|quetta|sialkot|gujranwala|hyderabad|bahawalpur|abbottabad|murree|sargodha|sukkur|mardan|swat|gilgit|mirpur|muzaffarabad|dha|gulberg|bahria|johar|clifton|saddar|tariq\s*road|liberty|anarkali|raja\s*bazaar|blue\s*area|ichhra)\b/i;
  const locationMatch = threadLower.match(locationRx) || (!isSwitchingTargetPerson ? fullUserHistoryText.toLowerCase().match(locationRx) : null);

  const sidebarAgeRaw =
    allowSidebarValues &&
    params.explicitAge &&
    params.explicitAge !== 'auto' &&
    params.explicitAge !== 'null'
      ? String(params.explicitAge).trim()
      : '';
  const persistedAge =
    (!isSwitchingTargetPerson && params.photoMemory?.ageGroup && params.photoMemory.ageGroup !== 'unknown'
      ? params.photoMemory.ageGroup
      : '') ||
    autoCtx.resolvedAge ||
    fullHistAutoCtx?.resolvedAge ||
    sidebarAgeRaw ||
    '';

  const persistedSkinTone =
    (!isSwitchingTargetPerson ? params.photoMemory?.skinTone : '') ||
    autoCtx.skinTone ||
    fullHistAutoCtx?.skinTone ||
    (allowSidebarValues &&
    params.explicitSkinTone &&
    params.explicitSkinTone !== 'auto' &&
    params.explicitSkinTone !== 'null'
      ? params.explicitSkinTone
      : '');

  const collected: RequirementAssessment['collected'] = {
    gender: detectedGender || photoMemoryGender || explicitSidebarGender,
    age: persistedAge,
    occasion: detectedOccasion,
    style: detectedStyle,
    colorPreference: colorMatch ? colorMatch[1] : (!isSwitchingTargetPerson ? params.photoMemory?.currentColors?.[0] || '' : ''),
    skinTone: persistedSkinTone,
    skinType: skinTypeRaw,
    concern: concernMatch ? concernMatch[1] : '',
    budget: detectedBudget,
    budgetMaxPkr: autoCtx.budgetMaxPkr || (parsedConvertedMax > 0 ? parsedConvertedMax : undefined),
    location: locationMatch ? locationMatch[1] : '',
    faceOrHairPref:
      (!isSwitchingTargetPerson && (params.photoMemory?.hairStyle || params.photoMemory?.beardStyle)
        ? [params.photoMemory.hairStyle, params.photoMemory.beardStyle].filter(Boolean).join(', ')
        : '') || (faceOrHairMatch ? faceOrHairMatch[1] : ''),
  };

  const explicitQuestionsFirst =
    explicitQuestionsFirstInCurrent ||
    userTurnsInThread.some((t) =>
      /\b(pehlay\s*sawal|pehle\s*sawal|pehlay\s*sawaal|pehle\s*sawaal|sawal\s*puch|sawaal\s*puch|pehlay\s*pooch|pehle\s*pooch|pooch\s*lo|puch\s*lo|puchna|ask\s*(?:me\s*)?questions?\s*first|ask\s*first|before\s*(?:suggesting|generating|making|giving)|pehle\s*details|pehlay\s*details)\b/i.test(
        t.toLowerCase()
      )
    );

  const hasPersonPhotoMemory = Boolean(
    params.photoMemory &&
      typeof params.photoMemory === 'object' &&
      params.photoMemory.photoType === 'person'
  );
  const isAskingAboutPhotoOrQuickFollowUp =
    hasPersonPhotoMemory &&
    /\b(photo|pic|skin\s*tone|current\s*shirt|current\s*outfit|hair|beard|baal|daari|darhi|chehra|face|match|color|colour|rang|grooming|skincare|enhance|outfit\s*cuts?)\b/i.test(
      cleanPrompt
    );

  const isClosetStylingTurn =
    Boolean(params.hasWardrobeItems) ||
    /\b(meri\s*almari|my\s*wardrobe|my\s*closet|from\s*my\s*closet|almari\s*mein|wardrobe\s*mein|kapray\s*aur\s*joote)\b/i.test(
      cleanPrompt
    );

  const userSkippedAnyUnknown =
    userTurnsInThread.length > 1 &&
    /\b(pata\s*nahi|nahi\s*pata|maloom\s*nahi|don'?t\s*know|not\s*sure|no\s*idea|skip|whatever|jo\s*behtar|jo\s*theek|apni\s*marzi|no\s*preference|koi\s*bhi|anything|any)\b/i.test(
      threadLower
    );
  const userSkippedSkin =
    userTurnsInThread.length > 1 &&
    (/\b(skin\s*type\s*(?:pata\s*nahi|nahi\s*pata|unknown|don'?t\s*know)|normal\s*\/\s*unknown)\b/i.test(threadLower) ||
      (userSkippedAnyUnknown && requestedDomains.includes('skincare')));

  // Determine missing required fields across requested domains (supports multi-question clarification + graceful skips)
  const missingFields: string[] = [];
  if (
    params.imageCount === 0 &&
    !wantsImmediateGeneral &&
    !isRefinementOnCompleted &&
    !isAskingAboutPhotoOrQuickFollowUp &&
    !isClosetStylingTurn &&
    clarificationTurnsInThread < 3 &&
    domain !== 'other'
  ) {
    if (requestedDomains.includes('outfit') || domain === 'outfit') {
      const isPureFootwearPairing =
        threadAnalysis.intent === 'footwear_pairing' && !explicitQuestionsFirst;
      if (!isPureFootwearPairing) {
        const missingGender = !collected.gender && !photoMemoryGender && !explicitSidebarGender;
        const missingAge = !collected.age;
        const missingSkinTone = !collected.skinTone;
        const missingStyle = !collected.style && !userSkippedStyle && !userSkippedAnyUnknown;
        const missingOccasion = !collected.occasion;

        if (missingGender) {
          missingFields.push('gender');
        }
        if (missingOccasion) {
          missingFields.push('occasion');
        }
        // On the initial discovery turn (or explicitQuestionsFirst), check Age, Skin Tone & Style too
        // so the AI asks 2-3 friendly conversational questions covering missing details before suggesting outfits.
        if (missingGender || clarificationTurnsInThread === 0 || explicitQuestionsFirst) {
          if (missingStyle && missingFields.length < 4) missingFields.push('style');
          if (missingAge && missingFields.length < 4) missingFields.push('age');
          if (missingSkinTone && missingFields.length < 4) missingFields.push('skinTone');
          if (
            explicitQuestionsFirst &&
            !collected.budget &&
            !userSkippedBudget &&
            missingFields.length < 4
          ) {
            missingFields.push('budget');
          }
          if (
            missingFields.length === 0 &&
            clarificationTurnsInThread === 0 &&
            explicitQuestionsFirstInCurrent &&
            !collected.colorPreference
          ) {
            missingFields.push('color');
          }
        }
      }
    }

    if (requestedDomains.includes('skincare') || domain === 'skincare') {
      if (!collected.skinType && !collected.concern && !userSkippedSkin) {
        missingFields.push('skinType_and_concern');
      }
      if (explicitQuestionsFirst && !collected.budget && !userSkippedBudget && !missingFields.includes('budget')) {
        missingFields.push('budget');
      }
    }

    if (requestedDomains.includes('makeup') || domain === 'makeup') {
      if (!collected.occasion && !missingFields.includes('occasion')) missingFields.push('occasion');
      if (explicitQuestionsFirst && !collected.skinTone && !userSkippedAnyUnknown) {
        missingFields.push('skinTone');
      }
    }

    if (requestedDomains.includes('hair_beard') || domain === 'hair_beard') {
      if (!collected.faceOrHairPref && !collected.concern && !userSkippedAnyUnknown) {
        missingFields.push('faceOrHairPref');
      }
    }

    if (requestedDomains.includes('shopping') || domain === 'shopping') {
      if (!collected.location && !userSkippedAnyUnknown) missingFields.push('location');
    }

    if (
      domain !== 'shopping' &&
      threadAnalysis.wantsPlaces &&
      !collected.location &&
      !userSkippedAnyUnknown &&
      missingFields.length === 0
    ) {
      missingFields.push('location');
    }
  }

  const cappedMissingFields = missingFields.slice(0, 4);

  let mode: RequirementAssessment['mode'] = 'generate';
  if (wantsImmediateGeneral) {
    mode = 'general_labeled';
  } else if (cappedMissingFields.length > 0) {
    mode = 'collect';
  }

  const nextQuestionField = cappedMissingFields[0] || null;
  const questionGuide =
    cappedMissingFields.length > 0
      ? buildClarificationPrompt({
          fields: cappedMissingFields,
          domain,
          lang: resolvedThreadLanguage,
          collected,
          explicitQuestionsFirst,
          isFirstTurn: clarificationTurnsInThread === 0,
        })
      : null;

  const collectedSummaryParts = [
    collected.gender ? `Gender/Category=${collected.gender}` : '',
    collected.age ? `ExactAge=${collected.age} (PRESERVE EXACT NUMERIC AGE — never convert to a range)` : '',
    collected.occasion ? `Occasion=${collected.occasion}` : '',
    collected.style ? `Style=${collected.style}` : '',
    collected.colorPreference ? `Color=${collected.colorPreference}` : '',
    collected.skinTone ? `SkinTone=${collected.skinTone}` : '',
    collected.skinType ? `SkinType=${collected.skinType}` : '',
    collected.concern ? `Concern=${collected.concern}` : '',
    collected.budget ? `Budget=${collected.budget}` : '',
    collected.location ? `Location=${collected.location}` : '',
    collected.faceOrHairPref ? `Hair/BeardPref=${collected.faceOrHairPref}` : '',
  ].filter(Boolean);

  const skippedLimitationsNote =
    userSkippedSkin || userSkippedAnyUnknown
      ? 'LIMITATION NOTE: User did not specify optional details (like skin type or style preference). Proceed using their confirmed details, recommend gentle universal/safe options without guessing medical diagnoses, and clearly state what assumption/limitation was made.'
      : '';

  const requestedPartsNote =
    requestedDomains.length > 1
      ? `MULTI-PART REQUEST DETECTED (${requestedDomains.join(' + ')}): Answer EVERY requested part separately and completely under clear headings — do NOT skip or drop any part. Keep total combined estimated cost across ALL parts strictly within the user's stated PKR budget.`
      : '';

  const generationContextSummary = [
    collectedSummaryParts.length > 0
      ? `CONFIRMED USER REQUIREMENTS (TAILOR EVERY SUGGESTION STRICTLY TO THESE, NEVER INVENT UNSTATED DETAILS, & EXPLAIN BRIEFLY WHY EACH MATCHES): ${collectedSummaryParts.join(' | ')}`
      : 'USE ONLY DETAILS EXPLICITLY PROVIDED BY THE USER (NEVER GUESS GENDER, AGE, SKIN TONE, BUDGET, OR LOCATION).',
    requestedPartsNote,
    skippedLimitationsNote,
  ]
    .filter(Boolean)
    .join(' ');

  const isMultiQ = cappedMissingFields.length > 1;
  const sidebarProfileSummaryJson = JSON.stringify({
    gender: collected.gender || null,
    age: collected.age || null,
    skinTone: collected.skinTone || null,
    budget: collected.budget || null,
    style: collected.style || null,
    occasion: collected.occasion || null,
    colorPreference: collected.colorPreference || null,
    season:
      params.explicitSeason && params.explicitSeason !== 'auto' && params.explicitSeason !== 'null'
        ? params.explicitSeason
        : null,
  });
  const collectionSystemInstruction = questionGuide
    ? `You are PersonaGroom AI, an expert personal fashion & grooming consultant—NOT a generic template bot.
### STRICT MISSING-INFO DISCOVERY RULE (HIGHEST PRIORITY)
- Before giving ANY specific outfit recommendation, CHECK both the user's message AND the Sidebar Profile JSON:
  ${sidebarProfileSummaryJson}
- Missing critical details right now: ${cappedMissingFields.join(', ')}.
- If ANY critical information is missing—especially **Gender**, **Age group**, **Skin Tone**, or **Style/Vibe** (e.g., Traditional/Desi vs Modern/Western, modest/hijab preference, or specific color/role like groom/bride/guest)—you MUST NOT assume defaults (NEVER assume Male!) and you MUST NOT dump an outfit list yet.
- STRICTLY FORBIDDEN IN THIS TURN:
  1. Do NOT generate or suggest any outfit, Kurta Shalwar, Waistcoat, Khussa, Lehenga, clothing combination, product list, or skincare routine yet.
  2. Do NOT generate or mention any recommendation cards or outfit images.
  3. Do NOT select or mention any Digital Wardrobe items.
  4. Do NOT re-ask details the user has already provided (${collectedSummaryParts.join(', ') || 'none yet'}).
  5. NEVER use gendered vocatives ("Bhai", "Behan", "Baji", "Sir", "Madam") unless gender is already confirmed.
- TARGET LANGUAGE (100% STRICT): ${LANG_DESCRIPTIONS[resolvedThreadLanguage]}
- HOW TO REPLY NOW:
  * Reply naturally in ${LANG_DESCRIPTIONS[resolvedThreadLanguage]} like a real human stylist: acknowledge their event/request warmly (referencing ONLY what they actually shared), and ask 2–3 short, clear, easy-to-answer clarifying questions covering the missing details (${cappedMissingFields.join(', ')}) — e.g. Gender (if missing), Style/Vibe (Traditional/Desi vs Modern/Western, Light & Simple vs Heavy/Festive, modest/hijab preference if relevant), Age group or Skin Tone (if missing), and optional role/color/budget.
  * Keep questions concise, friendly, and conversational—do NOT sound robotic or rigid.
  * Return 3–6 concise clickable quick-reply chips inside \`followUpSuggestions\` covering the missing choices (e.g., ["Male", "Female", "Traditional / Desi", "Modern / Western", "Light & Simple", "Heavy / Festive"]).
  * In <consult_json> or JSON, set:
    - responseType: "chat"
    - formatMode: "chat"
    - uiState.topicType: "clarification"
    - curatedOptions: []
    - recommendedItems: []
    - usedWardrobeItemIds: []
    - groomingTips: []
    - wantsReferenceImages: false
    - colorHexes: []
    - darziSlipData: { "status": "empty" }
    - followUpQuestion: "" (keep your questions inside "intro" only)`
    : '';

  const collectionTaskGuidance = questionGuide
    ? `STRICT MISSING-INFO DISCOVERY ACTIVE: Do NOT assume defaults (NEVER assume Male!) and do NOT dump any outfit list, cards, images, or wardrobe items yet. Act as PersonaGroom AI (an expert human stylist, NOT a template bot). Warmly acknowledge the user's event/request in ${LANG_DESCRIPTIONS[resolvedThreadLanguage]} and ask ${
        isMultiQ ? '2–3 short, clear, conversational clarifying questions' : '1 short, friendly clarifying question'
      } covering the missing details (${cappedMissingFields.join(', ')}). Never re-ask already known details (${collectedSummaryParts.join(', ') || 'none'}). Then append <consult_json> with responseType:"chat", formatMode:"chat", uiState.topicType:"clarification", curatedOptions:[], recommendedItems:[], usedWardrobeItemIds:[], groomingTips:[], wantsReferenceImages:false, darziSlipData:{"status":"empty"}, followUpQuestion:"", and followUpSuggestions containing 3–6 concise clickable quick-reply chips (e.g. ["Male","Female","Traditional / Desi","Modern / Western","Light & Simple","Heavy / Festive"]).`
    : '';

  return {
    mode,
    domain,
    requestedDomains,
    explicitQuestionsFirst,
    wantsImmediateGeneral,
    clarificationTurnsInThread,
    collected,
    missingFields: cappedMissingFields,
    nextQuestionField,
    threadCombinedUserText,
    threadAnalysis,
    resolvedThreadLanguage,
    collectionSystemInstruction,
    collectionTaskGuidance,
    generationContextSummary,
  };
}

export function getGroomingDisclaimer(lang: SupportedLanguage): string {
  switch (lang) {
    case 'en_ur':
      return 'Note: General grooming & skincare guidance only; consult a dermatologist for severe issues. | نوٹ: یہ عمومی رہنمائی ہے، شدید مسئلے کے لیے ڈرماٹولوجسٹ سے مشورہ کریں۔';
    case 'ur':
    case 'punjabi':
    case 'sindhi':
    case 'pashto':
    case 'balochi':
    case 'saraiki':
    case 'hindko':
    case 'kashmiri':
    case 'brahui':
    case 'shina':
    case 'balti':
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
  budgetConstraint?: string;
  budgetMaxPkr?: number;
  skinType?: string;
  isPureSkincareQuery?: boolean;
  requestedCount?: number | null;
}): Promise<{ draft: any; verifiedBy: string | null }> {
  const hasGroq = Boolean(process.env.GROQ_API_KEY?.trim());
  const verifyModel = PROVIDERS_CONFIG.groq.primaryText;

  if (!hasGroq || isModelRateLimited(verifyModel)) {
    return { draft: params.draftAdvice, verifiedBy: null };
  }

  try {
    const budgetCeilingRule =
      params.budgetMaxPkr && params.budgetMaxPkr > 0
        ? `STRICT PKR BUDGET CEILING: User specified "${params.budgetConstraint || `PKR ${params.budgetMaxPkr}`}". EVERY single recommended item MUST realistically cost <= PKR ${params.budgetMaxPkr} in Pakistan. Strictly reject/replace imported luxury items like CeraVe, Cetaphil, La Roche-Posay, or anything over PKR ${params.budgetMaxPkr}!`
        : '';

    const skincareScopeRule = params.isPureSkincareQuery
      ? `STRICT SCOPE ISOLATION: User asked ONLY about skincare/face concerns (${params.skinType || 'as stated'}). Answer ONLY what was asked—NEVER inject haircut, beard trimming, perfume, or outfit advice. Also verify separate handling of each requested symptom (e.g. oily/acne vs dark circles) AND an explicit safety warning against harsh steroid/whitening "formula creams" + quick patch test reminder.`
      : '';

    const maxItemsToKeep = Math.min(10, Math.max(4, params.requestedCount || 4));
    const verificationPrompt = `You are a Senior Fashion & Grooming Quality Reviewer verifying a draft response before showing it to the user.

USER REQUEST: "${params.userPrompt}"
CONTEXT: Gender=${params.gender}, Age=${params.ageGroup}, Season=${params.season}, Style=${params.stylePreference}, Budget=${params.budgetConstraint || 'Flexible'}, SkinType=${params.skinType || 'None'}, ExpectedLanguage=${LANG_DESCRIPTIONS[params.detectedLanguage]}, Intent=${params.intent}${params.requestedCount ? `, RequestedCount=${params.requestedCount}` : ''}
${budgetCeilingRule}
${skincareScopeRule}

DRAFT RESPONSE JSON:
${JSON.stringify({
  responseType: params.draftAdvice.responseType,
  formatMode: params.draftAdvice.formatMode,
  intro: params.draftAdvice.intro,
  recommendedItems: Array.isArray(params.draftAdvice.recommendedItems) ? params.draftAdvice.recommendedItems : undefined,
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
}).slice(0, 5200)}

AUDIT CHECKLIST:
1. Direct Relevance & Anti-Template: Did it answer ONLY what was asked and obey ALL constraints (gender, exact age, exact skin issues, climate, PKR budget)?
2. PKR Budget & Local Realism: If budget was given (e.g. PKR 500–1,000), do ALL items fit strictly within that PKR ceiling in Pakistan?
3. Symptom Separation & Safety (for skincare): Is each symptom addressed separately with ingredient notes + steroid/whitening "formula cream" warning & patch test?
4. Simple Everyday Words & Pure Language Match: Grade-5 clarity, ZERO English words in brackets when writing Urdu/Roman Urdu, 100% written in ${params.detectedLanguage}.
5. Honesty: Zero fake URLs or fabricated inventory.

Return ONLY valid JSON:
{
  "approved": boolean,
  "issuesFound": string[],
  "improvedIntro": string (ONLY if approved is false and intro needed correction/clarity/safety warning or removal of unrequested hair/outfit filler; otherwise ""),
  "improvedRecommendedItems": array | null (ONLY if approved is false AND recommendedItems violated PKR budget or missed a requested symptom—return corrected items matching the exact same object schema; otherwise null),
  "improvedGroomingTips": string[] | null (ONLY if approved is false and groomingTips needed budget/safety/scope fixes; otherwise null),
  "improvedFabric": string (ONLY if season/fabric mismatch or jargon used; otherwise ""),
  "improvedAccessories": string (ONLY if gender/accessory mismatch or jargon used; otherwise "")
}`;

    const raw = await callGroqChatCompletion({
      model: verifyModel,
      messages: [
        { role: 'system', content: 'Return strict JSON only. Enforce exact PKR budget limits, strict scope isolation (no unrequested hair/outfit filler on skincare asks), clear symptom separation, pure single-language prose (no English brackets in Urdu), and safety warnings against steroid/whitening formula creams.' },
        { role: 'user', content: verificationPrompt },
      ],
      jsonMode: true,
      temperature: 0.25,
      maxTokens: 3200,
      timeoutMs: 12000,
    });

    const review = extractJsonFromText(raw);
    if (review && typeof review.approved === 'boolean') {
      const updated = { ...params.draftAdvice };
      if (!review.approved) {
        if (typeof review.improvedIntro === 'string' && review.improvedIntro.trim().length > 15) {
          updated.intro = review.improvedIntro.trim();
        }
        if (Array.isArray(review.improvedRecommendedItems) && review.improvedRecommendedItems.length > 0) {
          updated.recommendedItems = review.improvedRecommendedItems.slice(0, maxItemsToKeep);
        }
        if (Array.isArray(review.improvedGroomingTips) && review.improvedGroomingTips.length > 0) {
          updated.groomingTips = review.improvedGroomingTips.slice(0, 6);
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
  "uiState": {
    "detectedGender": "Men" | "Women" | "Kids" | null,
    "detectedOccasion": "Casual" | "Wedding" | "Formal" | "Party" | "Festive" | null,
    "detectedLanguage": "Roman Urdu" | "English" | "Urdu" | "Hindi",
    "topicType": "outfit" | "grooming" | "clarification",
    "defaultSelectedOptionIndex": 0,
    "detectedAgeGroup": "Teens" | "Young Adults" | "Professionals" | "Mature" | null,
    "detectedSkinTone": "fair_cool" | "wheatish_medium" | "warm_olive" | "deep_dusky" | null,
    "detectedSkinType": string | null,
    "detectedBudgetTier": "under_5k" | "5k_15k" | "15k_35k" | "luxury_35k" | null,
    "detectedStyleMood": "traditional" | "fusion" | "luxury" | "minimalist" | null,
    "detectedSeason": "summer" | "winter" | "monsoon" | "festive" | null
  },
  "formatMode": "lookbook_cards" | "comparison_table" | "grooming_routine" | "darzi_slip" | "quick_checklist" | "visual_audit" | "chat",
  "detectedContext": {
    "gender": string,
    "ageGroup": string,
    "occasion": string,
    "climate": string,
    "budget": string,
    "skinType": string,
    "skinTone": string,
    "modeLabel": string
  },
  "intro": string,
  "followUpQuestion": string,
  "visualAuditVerdict": {
    "detectedProfile": { "gender": string, "ageGroup": string, "skinTone": string, "skinToneLabel": string },
    "whatWorksGreat": string[],
    "clashingOrHoldback": string[],
    "groomingBeardSkincare": string[],
    "outfitUpgradesAndDarzi": string[],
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
      "smartShoppingTip": string,
      "whereToBuy": string,
      "searchQuery": string,
      "mapsQuery": string
    }
  ],
  "recommendedItems": [
    {
      "name": string,
      "badge": string,
      "whyItWorks": string,
      "howToUseOrWear": string,
      "estimatedPricePkr": string,
      "whereToBuy": string,
      "searchQuery": string,
      "mapsQuery": string,
      "colorHexes": string[]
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
  "usedWardrobeItemIds": string[],
  "darziSlipData": {
    "status": "populated" | "empty",
    "outfitTitle": string,
    "color": string,
    "embroideryFinish": string,
    "colorHexes": string[],
    "fitPreference": "Slim" | "Regular" | "Relaxed",
    "fabricAndQuantity": string,
    "collarOrNeckline": string,
    "damanAndPatti": string,
    "sleevesAndCuffs": string,
    "bottomCut": string,
    "tailorNotes": string,
    "clothCareTip": string,
    "footwearMatch": string
  }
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
    };
  }

  const cleanPrompt = (prompt || 'Full-body head-to-toe Pakistani luxury couture editorial fashion photograph, complete outfit and shoes visible, soft studio lighting')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 780);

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
    max_tokens: params.maxTokens ?? 3200,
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

export const OPENROUTER_FREE_FALLBACK_MODELS = [
  'meta-llama/llama-3.3-70b-instruct:free',
  'google/gemma-3-27b-it:free',
  'deepseek/deepseek-r1:free',
  'qwen/qwen-2.5-72b-instruct:free',
] as const;

export async function callOpenRouterTextWithAutoFallback(params: {
  systemPrompt?: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  jsonMode?: boolean;
}): Promise<{ text: string; modelUsed: string; usedBackupAi: true } | null> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) return null;

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];
  if (params.systemPrompt?.trim()) {
    messages.push({ role: 'system', content: params.systemPrompt.trim() });
  }
  messages.push({ role: 'user', content: params.userPrompt.trim() });

  for (const model of OPENROUTER_FREE_FALLBACK_MODELS) {
    if (isModelRateLimited(model)) continue;
    try {
      const raw = await callOpenRouterChatCompletion({
        model,
        messages,
        temperature: params.temperature ?? 0.45,
        maxTokens: params.maxTokens ?? 1024,
        jsonMode: params.jsonMode,
        timeoutMs: params.timeoutMs ?? 18000,
      });
      const cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
      if (cleaned) {
        return { text: cleaned, modelUsed: model, usedBackupAi: true };
      }
    } catch (err: any) {
      const status = Number(err?.status || 0);
      handleModelError('OpenRouter Auto-Fallback', model, err);
      if (status === 401 || status === 403) {
        return null;
      }
      continue;
    }
  }
  return null;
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
        maxTokens: 3200,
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

export function buildFaceFreeStudioOutfitPrompt(params: {
  prompt?: string;
  colorName?: string;
  fabric?: string;
  garment?: string;
  title?: string;
  bottom?: string;
  footwear?: string;
  accessories?: string;
  gender?: string;
}): string {
  const cleanPart = (val?: string) =>
    String(val || '')
      .replace(/https?:\/\/\S+/gi, '')
      .replace(
        /\b(lahore|karachi|islamabad|rawalpindi|pindi|multan|faisalabad|peshawar|quetta|sialkot|gujranwala|hyderabad|murree|badshahi|minar[-\s]*e[-\s]*pakistan|anarkali\s*bazaar|liberty\s*market|tariq\s*road|raja\s*bazaar|blue\s*area|ichhra|gulberg|clifton|saddar|dha|bahria|bazaar|bazar|market|markets|mall|malls|shop|shops|store|stores|street|road|city|cities|pakistan\s*monument|building|buildings|monument|monuments|architecture)\b/gi,
        ' '
      )
      .replace(/[^a-zA-Z0-9,\-\s/&+#]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const color = cleanPart(params.colorName);
  const fabric = cleanPart(params.fabric);
  const garmentRaw = cleanPart(params.garment || params.title || params.prompt || 'tailored outfit');
  const bottom = cleanPart(params.bottom);
  const footwear = cleanPart(params.footwear);
  const accessories = cleanPart(params.accessories);
  const fullCueRaw = `${garmentRaw} ${bottom} ${params.title || ''} ${params.prompt || ''}`;
  const fullCuePositive = fullCueRaw.replace(
    /\b(?:no|not|without|avoid)\s+(?:a\s+|an\s+|any\s+)?(?:kurta(?:\s*[- ]\s*shalwar|\s+pajama)?|shalwar\s*kameez|shalwar|kameez|dupatta|traditional\s+(?:embroidered\s+)?tunic|tunic|sherwani|lehenga|lehnga|gharara|sharara|anarkali)\b/gi,
    ' '
  );
  const isTraditional =
    /\b(kurta|sherwani|shalwar|kameez|lehenga|lehnga|gharara|sharara|anarkali|kalidar|sari|saree|kurti|prince\s*coat|waistcoat|bandhgala|dupatta)\b/i.test(
      fullCuePositive
    );
  const isWestern =
    !isTraditional &&
    /\b(shirt|button[\s-]*down|oxford|t-shirt|tee|polo|pant|pants|trouser|trousers|chino|chinos|jeans|denim|blazer|suit|jacket|coat|sneakers?|loafers?)\b/i.test(
      fullCuePositive
    );
  const genderKey = String(params.gender || '').toLowerCase();
  const isWomen = genderKey === 'women' || /\b(women|woman|female|girl|lady|ladies)\b/i.test(fullCuePositive);
  const isMen = !isWomen && (genderKey === 'men' || /\b(men|man|male|boy|guy|menswear)\b/i.test(fullCuePositive));
  const westernLabel = isWomen ? 'Western womenswear' : isMen ? 'Western menswear' : 'Western fashion';
  const modelSubject = isWomen
    ? isTraditional ? 'Pakistani female fashion model' : `${westernLabel} female fashion model`
    : isMen
    ? isTraditional ? 'Pakistani male fashion model' : `${westernLabel} male fashion model`
    : isWestern
    ? `${westernLabel} fashion model`
    : 'fashion model';

  const cleanWesternText = (txt: string) =>
    isWestern
      ? txt
          .replace(/\b(?:no|not|without|avoid)\s+(?:a\s+|an\s+|any\s+)?(?:kurta(?:\s*[- ]\s*shalwar|\s+pajama)?|shalwar\s*kameez|shalwar|kameez|dupatta|traditional\s+(?:embroidered\s+)?tunic|tunic)\b/gi, ' ')
          .replace(/\b(pakistani|traditional)\b/gi, ' ')
          .replace(/\s+,/g, ',')
          .replace(/,\s*,+/g, ', ')
          .replace(/\s+/g, ' ')
          .trim()
      : txt;

  const coreParts = cleanWesternText([color, fabric, garmentRaw, bottom].filter(Boolean).join(', ')).slice(0, 320);
  return [
    `Full-body head-to-toe studio fashion editorial photograph of a single ${modelSubject} standing poised on a plain neutral indoor studio floor`,
    `wearing exact outfit: ${coreParts}`,
    footwear
      ? `matching footwear clearly visible: ${footwear}`
      : isTraditional
      ? 'matching traditional Pakistani footwear clearly visible on feet'
      : 'matching clean white sneakers or leather loafers clearly visible on feet',
    accessories ? `refined styling: ${cleanWesternText(accessories)}` : '',
    'vertical 3:4 full-length framing with headroom above the head and visible floor beneath the shoes, crisp fabric drape, soft fashion magazine studio lighting, plain seamless studio backdrop',
    `no buildings, no monuments, no city landmarks, no outdoor street scene, no architecture background, no random close-up portrait, no cropped head, no cut-off feet, no missing shoes, no incomplete garment, no collage, no text, no watermark${
      isTraditional ? '' : ' — NOT kurta, NOT shalwar kameez, NOT traditional tunic, NOT dupatta'
    }`,
  ]
    .filter(Boolean)
    .join(', ');
}

function parseDataUrlToValidatedImage(dataUrl: string): ValidatedImageInput | null {
  const match = String(dataUrl || '').match(/^data:([^;]+);base64,(.+)$/s);
  if (!match) return null;
  const mime = match[1].trim().toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].trim().toLowerCase();
  if (!ALLOWED_IMAGE_MIMES.has(mime)) return null;
  const cleanB64 = match[2].replace(/\s+/g, '');
  const sizeBytes = Math.floor((cleanB64.length * 3) / 4);
  if (sizeBytes < 256 || sizeBytes > MAX_SINGLE_IMAGE_BYTES) return null;
  return {
    mimeType: mime,
    base64Data: cleanB64,
    dataUrl: `data:${mime};base64,${cleanB64}`,
    sizeBytes,
  };
}

// =========================================================
// Server-Side Cloudflare Workers AI Free-Tier Image Gen
// =========================================================
export async function generateImageWithCloudflare(
  promptOrSpec:
    | string
    | {
        prompt?: string;
        colorName?: string;
        fabric?: string;
        garment?: string;
        title?: string;
        bottom?: string;
        footwear?: string;
        accessories?: string;
        gender?: string;
      }
): Promise<{
  generated: boolean;
  imageUrl?: string;
  modelUsed?: string;
}> {
  const creds = getCloudflareCredentials();
  const modelName = PROVIDERS_CONFIG.cloudflare.imageModel;
  if (!creds || isModelRateLimited(modelName)) {
    return { generated: false };
  }

  const rawPrompt =
    typeof promptOrSpec === 'string'
      ? promptOrSpec
      : buildFaceFreeStudioOutfitPrompt(promptOrSpec);

  const cleanPrompt = (rawPrompt || 'Full-body head-to-toe Pakistani luxury couture editorial fashion photograph, complete outfit and shoes visible, soft studio lighting')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 780);

  const maxAttempts = 2; // max 1 retry
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const resp = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(creds.accountId)}/ai/run/${modelName}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${creds.apiToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            prompt: cleanPrompt,
            steps: 4,
          }),
          signal: AbortSignal.timeout(22000),
        }
      );

      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        const err: any = new Error(`Cloudflare Image HTTP ${resp.status}: ${errText.slice(0, 180)}`);
        err.status = resp.status;
        recordDualAiProviderCall('cloudflare', false);
        if ((resp.status === 429 || resp.status >= 500) && attempt < maxAttempts - 1) {
          await new Promise((r) => setTimeout(r, 700));
          continue;
        }
        handleModelError('Cloudflare Image', modelName, err);
        return { generated: false };
      }

      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('application/json')) {
        const data: any = await resp.json().catch(() => null);
        const b64Img = data?.result?.image;
        if (b64Img && typeof b64Img === 'string' && b64Img.length > 100) {
          recordDualAiProviderCall('cloudflare', true);
          incrementDualAiCounter('cloudflareImagesGenerated');
          return {
            generated: true,
            imageUrl: b64Img.startsWith('data:') ? b64Img : `data:image/png;base64,${b64Img}`,
            modelUsed: modelName,
          };
        }
        recordDualAiProviderCall('cloudflare', false);
        return { generated: false };
      }

      if (contentType.startsWith('image/')) {
        const arrBuf = await resp.arrayBuffer();
        if (arrBuf.byteLength < 512) {
          recordDualAiProviderCall('cloudflare', false);
          return { generated: false };
        }
        const b64 = Buffer.from(arrBuf).toString('base64');
        recordDualAiProviderCall('cloudflare', true);
        incrementDualAiCounter('cloudflareImagesGenerated');
        return {
          generated: true,
          imageUrl: `data:${contentType.split(';')[0]};base64,${b64}`,
          modelUsed: modelName,
        };
      }

      recordDualAiProviderCall('cloudflare', false);
      return { generated: false };
    } catch (err: any) {
      recordDualAiProviderCall('cloudflare', false);
      if (attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 700));
        continue;
      }
      handleModelError('Cloudflare Image', modelName, err);
      return { generated: false };
    }
  }
  return { generated: false };
}

// =========================================================
// Server-Side Shared 3-Model Gemini "Nano Banana" Image Chain
// (Generate + Edit + Virtual Try-On + models.list() Auto-Discovery)
// =========================================================
export const GEMINI_NANO_BANANA_IMAGE_MODELS = [
  'gemini-2.5-flash-image',         // Nano Banana — primary fast generate + edit
  'gemini-3.1-flash-image-preview', // Nano Banana 2 — secondary
  'gemini-3-pro-image-preview',     // Nano Banana Pro — high quality
] as const;

function stripToRawInlineData(img: ValidatedImageInput): { mimeType: 'image/jpeg' | 'image/png'; data: string } {
  const source = String(img.base64Data || img.dataUrl || '').trim();
  const dataUrlMatch = source.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/i);
  const rawBase64 = (dataUrlMatch ? dataUrlMatch[2] : source)
    .replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/i, '')
    .replace(/\s+/g, '')
    .trim();
  const declaredMime = (dataUrlMatch ? dataUrlMatch[1] : img.mimeType || '').toLowerCase();
  const mimeType: 'image/jpeg' | 'image/png' =
    declaredMime === 'image/png' || rawBase64.startsWith('iVBOR') ? 'image/png' : 'image/jpeg';
  return { mimeType, data: rawBase64 };
}

function isNoFreeQuotaError(err: any): boolean {
  const msg = String(err?.message || err || '');
  const lower = msg.toLowerCase();
  const status = Number(err?.status || err?.code || 0);
  const is429 = status === 429 || lower.includes('429') || lower.includes('resource_exhausted') || isQuotaOrRateLimitError(err);
  if (!is429) return false;
  return /limit\s*[:=]\s*0\b|free[_\s-]*tier.*limit\s*[:=]\s*0\b|quota\s*limit\s*0\b/i.test(msg);
}

function classifyGeminiImageError(err: any): string {
  if (isNoFreeQuotaError(err)) return 'NO_FREE_QUOTA';
  const msg = String(err?.message || err || '');
  const lower = msg.toLowerCase();
  const status = Number(err?.status || err?.code || 0);
  if (status === 429 || lower.includes('429') || isQuotaOrRateLimitError(err)) return '429';
  if (status === 404 || lower.includes('404') || lower.includes('not_found') || lower.includes('not found')) return '404';
  if (status === 403 || lower.includes('403') || lower.includes('permission_denied') || lower.includes('forbidden')) return '403';
  if (status === 402 || lower.includes('402') || lower.includes('payment')) return '402';
  if (status === 400 || lower.includes('400') || lower.includes('invalid_argument')) return '400';
  if (status === 503 || lower.includes('503') || lower.includes('unavailable')) return '503';
  if (status === 500 || lower.includes('500') || lower.includes('internal')) return '500';
  if (isTimeoutError(err) || lower.includes('timeout') || lower.includes('timed out') || lower.includes('abort')) return 'TIMEOUT';
  if (/safety|blocked|prohibited/i.test(lower)) return 'SAFETY';
  return status > 0 ? String(status) : 'ERR';
}

function extractImageFromGeminiResponse(response: any): {
  imageUrl?: string;
  finishReason?: string;
  sawTextOnly?: boolean;
} {
  const candidates: any[] = Array.isArray(response?.candidates) ? response.candidates : [];
  let firstFinishReason = '';
  let sawTextOnly = false;
  for (const cand of candidates) {
    const fr = String(cand?.finishReason || '').trim();
    if (fr && !firstFinishReason) firstFinishReason = fr;
    const parts: any[] = Array.isArray(cand?.content?.parts) ? cand.content.parts : [];
    for (const part of parts) {
      const rawData = part?.inlineData?.data;
      if (typeof rawData === 'string' && rawData.length > 50) {
        const cleanData = rawData
          .replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/i, '')
          .replace(/\s+/g, '')
          .trim();
        const rawMime = String(part?.inlineData?.mimeType || '').toLowerCase();
        const mime = rawMime === 'image/jpeg' || rawMime === 'image/jpg' ? 'image/jpeg' : 'image/png';
        return {
          imageUrl: `data:${mime};base64,${cleanData}`,
          finishReason: fr || undefined,
        };
      }
      if (typeof part?.text === 'string' && part.text.trim()) {
        sawTextOnly = true;
      }
    }
  }
  return { finishReason: firstFinishReason || undefined, sawTextOnly };
}

async function discoverActiveGeminiImageModels(apiKey: string): Promise<{
  discovered: string[];
  status: string;
}> {
  const discovered: string[] = [];
  const skipPattern = /imagen|veo|tts|audio|embed|live|aqa|robotics|computer-use|text-only/i;
  const baseSet = new Set<string>(GEMINI_NANO_BANANA_IMAGE_MODELS.map((m) => m.toLowerCase()));

  const recordModel = (rawName: unknown, methodsRaw: unknown) => {
    const clean = String(rawName || '').replace(/^models\//, '').trim();
    if (!clean) return;
    if (!/^gemini-.*-image/i.test(clean)) return;
    if (skipPattern.test(clean)) return;
    const methods: string[] = Array.isArray(methodsRaw) ? methodsRaw.map((x) => String(x)) : [];
    if (methods.length > 0 && !methods.some((m) => /generateContent/i.test(m))) return;
    if (!baseSet.has(clean.toLowerCase()) && !discovered.includes(clean)) {
      discovered.push(clean);
    }
  };

  try {
    const ai = createGeminiClient(apiKey);
    if (typeof (ai.models as any)?.list === 'function') {
      const listWork = (async () => {
        const pager: any = await (ai.models as any).list({ config: { pageSize: 100 } });
        if (pager && typeof pager[Symbol.asyncIterator] === 'function') {
          let count = 0;
          for await (const m of pager) {
            recordModel(m?.name, m?.supportedActions || m?.supportedGenerationMethods);
            if (++count >= 200) break;
          }
        } else if (Array.isArray(pager?.pageInternal || pager?.models)) {
          for (const m of pager.pageInternal || pager.models) {
            recordModel(m?.name, m?.supportedActions || m?.supportedGenerationMethods);
          }
        }
      })();
      await withTimeout(listWork, 5000, 'Gemini models.list');
      return { discovered, status: `ok(${discovered.length})` };
    }
  } catch {
    // fall through to REST list fallback below
  }

  try {
    const listResp = await withTimeout(
      fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${encodeURIComponent(apiKey)}`),
      5000,
      'Gemini REST models.list'
    );
    if (listResp.ok) {
      const listJson: any = await listResp.json().catch(() => ({}));
      const models: any[] = Array.isArray(listJson?.models) ? listJson.models : [];
      for (const m of models) {
        recordModel(m?.name, m?.supportedGenerationMethods || m?.supportedActions);
      }
      return { discovered, status: `rest_ok(${discovered.length})` };
    }
    return { discovered, status: `list_http_${listResp.status}` };
  } catch {
    return { discovered, status: 'list_skipped' };
  }
}

async function tryOpenRouterImageBackup(params: {
  images: ValidatedImageInput[];
  promptText: string;
}): Promise<{ generated: boolean; imageUrl?: string; modelUsed?: string; status: string }> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    return { generated: false, status: 'NO_KEY' };
  }
  const openRouterImageModels = [
    'google/gemini-2.5-flash-image-preview',
    'google/gemini-2.5-flash-image',
  ];
  let lastStatus = 'NO_IMAGE_MODEL';
  for (const model of openRouterImageModels) {
    try {
      const content: any[] = params.images.map((im) => {
        const clean = stripToRawInlineData(im);
        return {
          type: 'image_url',
          image_url: { url: `data:${clean.mimeType};base64,${clean.data}` },
        };
      });
      content.push({ type: 'text', text: params.promptText });

      const resp = await withTimeout(
        fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            modalities: ['image', 'text'],
            messages: [{ role: 'user', content }],
          }),
        }),
        25000,
        'OpenRouter Image Backup'
      );
      if (!resp.ok) {
        lastStatus = `HTTP_${resp.status}`;
        continue;
      }
      const json: any = await resp.json().catch(() => null);
      const message = json?.choices?.[0]?.message;
      const imgEntry = Array.isArray(message?.images) ? message.images[0] : null;
      const extractedUrl =
        imgEntry?.image_url?.url ||
        imgEntry?.url ||
        (typeof message?.content === 'string'
          ? (message.content.match(/data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=\s]+/) || [])[0]
          : '');
      if (typeof extractedUrl === 'string' && extractedUrl.startsWith('data:image/')) {
        return {
          generated: true,
          imageUrl: extractedUrl.replace(/\s+/g, ''),
          modelUsed: `openrouter:${model}`,
          status: 'OK',
        };
      }
      lastStatus = 'NO_IMAGE_PART';
    } catch (err: any) {
      lastStatus = classifyGeminiImageError(err);
    }
  }
  return { generated: false, status: lastStatus };
}

export async function runGeminiNanoBananaImageChain(params: {
  parts: any[];
  imagesForBackup?: ValidatedImageInput[];
  promptTextForBackup?: string;
  allowOpenRouterBackup?: boolean;
  mode?: 'edit' | 'tryon';
  personImageDataUrl?: string;
  outfitImageDataUrl?: string;
  useFreeImageChain?: boolean;
  onProgress?: (statusText: string) => void;
}): Promise<{
  generated: boolean;
  imageUrl?: string;
  modelUsed?: string;
  trace: string;
  discoveredModels: string[];
  errorCode: string;
  errorMessage: string;
}> {
  const apiKeys = getConfiguredGeminiKeys();
  const traceParts: string[] = [];
  let discovered: string[] = [];
  const canUseFreeChain = Boolean(
    params.useFreeImageChain && params.personImageDataUrl
  );

  // Normalize any inlineData parts to guaranteed raw base64 + valid image/jpeg or image/png mimeType
  const normalizedParts = params.parts.map((part) => {
    if (part?.inlineData) {
      const source = String(part.inlineData.data || '').trim();
      const match = source.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/i);
      const cleanData = (match ? match[2] : source)
        .replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/i, '')
        .replace(/\s+/g, '')
        .trim();
      const declaredMime = String(match ? match[1] : part.inlineData.mimeType || '').toLowerCase();
      const cleanMime: 'image/jpeg' | 'image/png' =
        declaredMime === 'image/png' || cleanData.startsWith('iVBOR') ? 'image/png' : 'image/jpeg';
      return {
        inlineData: {
          mimeType: cleanMime,
          data: cleanData,
        },
      };
    }
    return part;
  });

  if (apiKeys.length === 0) {
    traceParts.push('gemini: MISSING_API_KEY');
  } else {
    // Discover any additional active gemini-*-image* models via models.list() (5s timeout)
    const discovery = await discoverActiveGeminiImageModels(apiKeys[0]);
    discovered = discovery.discovered;
    const candidateModels = Array.from(
      new Set([...GEMINI_NANO_BANANA_IMAGE_MODELS, ...discovered])
    );

    let hitNoFreeQuota = false;
    for (const modelName of candidateModels) {
      if (hitNoFreeQuota) break;
      params.onProgress?.(`Trying ${modelName}...`);
      let modelOutcome = 'SKIP';
      for (let idx = 0; idx < apiKeys.length; idx++) {
        const ai = createGeminiClient(apiKeys[idx]);
        // Try ['IMAGE', 'TEXT'] first; if text-only returned without image part, retry SAME model once with ['IMAGE']
        const modalitySequence: Array<string[]> = [['IMAGE', 'TEXT'], ['IMAGE']];
        let shouldRotateKey = false;

        for (let mIdx = 0; mIdx < modalitySequence.length; mIdx++) {
          const modalities = modalitySequence[mIdx];
          try {
            const response = await withTimeout(
              ai.models.generateContent({
                model: modelName,
                contents: [{ role: 'user', parts: normalizedParts }],
                config: {
                  responseModalities: modalities,
                },
              }),
              25000,
              `Gemini Image (${modelName})`
            );

            const extracted = extractImageFromGeminiResponse(response);
            if (extracted.imageUrl) {
              recordDualAiProviderCall('gemini', true);
              incrementDualAiCounter('geminiImagesGenerated');
              return {
                generated: true,
                imageUrl: extracted.imageUrl,
                modelUsed: modelName,
                trace: [...traceParts, `${modelName}: OK`].join(' | '),
                discoveredModels: discovered,
                errorCode: 'OK',
                errorMessage: '',
              };
            }

            if (extracted.finishReason && /SAFETY|PROHIBITED|BLOCK/i.test(extracted.finishReason)) {
              modelOutcome = extracted.finishReason;
              break; // safety block — move to next model immediately
            }

            if (mIdx === 0 && (extracted.sawTextOnly || !extracted.imageUrl)) {
              modelOutcome = extracted.finishReason || 'NO_IMAGE_PART';
              continue; // retry same model once with responseModalities: ['IMAGE']
            }

            modelOutcome = extracted.finishReason || 'NO_IMAGE_PART';
            recordDualAiProviderCall('gemini', false);
            break;
          } catch (err: any) {
            recordDualAiProviderCall('gemini', false);
            modelOutcome = classifyGeminiImageError(err);
            // If 429 with limit: 0 (NO_FREE_QUOTA), stop trying remaining Gemini slugs immediately
            if (modelOutcome === 'NO_FREE_QUOTA') {
              if (idx < apiKeys.length - 1) {
                shouldRotateKey = true;
              } else {
                hitNoFreeQuota = true;
              }
              break;
            }
            // Immediately rotate key only for 429/503/timeout when backup keys exist
            if (idx < apiKeys.length - 1 && (modelOutcome === '429' || modelOutcome === '503' || modelOutcome === 'TIMEOUT')) {
              shouldRotateKey = true;
            }
            break;
          }
        }

        if (!shouldRotateKey) {
          break;
        }
      }
      traceParts.push(`${modelName}: ${modelOutcome}`);
    }
  }

  // Free Multi-Provider Image-Edit & Virtual Try-On Auto-Switch Chain
  // (Cloudflare Workers AI FLUX.2 -> HF ZeroGPU Spaces -> optional OpenRouter)
  if (canUseFreeChain && params.personImageDataUrl) {
    const freeRes = await runFreeImageEditAndTryOnChain({
      personImage: params.personImageDataUrl,
      outfitImage: params.outfitImageDataUrl,
      prompt: params.promptTextForBackup || 'Edit this photo naturally and preserve exact face identity.',
      mode: params.mode || 'edit',
      onProgress: params.onProgress,
      initialTrace: traceParts,
    });
    if (freeRes.generated && freeRes.imageUrl) {
      return {
        generated: true,
        imageUrl: freeRes.imageUrl,
        modelUsed: freeRes.modelUsed,
        trace: freeRes.traceParts.join(' | '),
        discoveredModels: discovered,
        errorCode: 'OK',
        errorMessage: '',
      };
    }
    const trace = freeRes.traceParts.join(' | ');
    console.error('[EditDebug]', trace);
    return {
      generated: false,
      trace,
      discoveredModels: discovered,
      errorCode: 'EDIT_FAILED',
      errorMessage: `EDIT_FAILED — ${trace}`,
    };
  }

  // Strictly final backup: OpenRouter image-in/image-out proxy ONLY if OPENROUTER_API_KEY is configured
  if (params.allowOpenRouterBackup && params.imagesForBackup && params.imagesForBackup.length > 0) {
    const orRes = await tryOpenRouterImageBackup({
      images: params.imagesForBackup,
      promptText: params.promptTextForBackup || 'Edit this photo naturally and return the edited photograph.',
    });
    if (orRes.generated && orRes.imageUrl) {
      return {
        generated: true,
        imageUrl: orRes.imageUrl,
        modelUsed: orRes.modelUsed,
        trace: [...traceParts, `openrouter: OK`].join(' | '),
        discoveredModels: discovered,
        errorCode: 'OK',
        errorMessage: '',
      };
    }
    traceParts.push(`openrouter: ${orRes.status}`);
  }

  const trace = traceParts.join(' | ');
  console.error('[EditDebug]', trace);
  return {
    generated: false,
    trace,
    discoveredModels: discovered,
    errorCode: 'EDIT_FAILED',
    errorMessage: `EDIT_FAILED — ${trace}`,
  };
}

export async function generateImageWithGemini(params: {
  prompt: string;
  baseImage?: ValidatedImageInput;
  editInstruction?: string;
  preserveExactPrompt?: boolean;
  colorName?: string;
  fabric?: string;
  garment?: string;
  title?: string;
  bottom?: string;
  footwear?: string;
  accessories?: string;
  gender?: string;
  onProgress?: (statusText: string) => void;
}): Promise<{
  generated: boolean;
  imageUrl?: string;
  modelUsed?: string;
  trace?: string;
  discoveredModels?: string[];
  errorCode?: string;
  errorMessage?: string;
}> {
  const parts: any[] = [];
  let backupPromptText = '';
  let personDataUrl: string | undefined;

  if (params.baseImage) {
    const cleanImg = stripToRawInlineData(params.baseImage);
    personDataUrl = `data:${cleanImg.mimeType};base64,${cleanImg.data}`;
    parts.push({
      inlineData: {
        mimeType: cleanImg.mimeType,
        data: cleanImg.data,
      },
    });
    const safeInstr = (params.editInstruction || params.prompt || 'Natural lighting enhancement and clean grooming')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1600);
    backupPromptText = params.preserveExactPrompt
      ? safeInstr
      : `STRICT IDENTITY LOCK: Keep the EXACT same person from IMAGE 1. Do NOT change face shape, jawline, nose, eyes, eyebrows, lips, skin tone, age, expression, glasses frame, clothing, or background. ONLY change what the user explicitly requested: ${safeInstr}. Do NOT add an unrequested beard or alter existing mustache/facial hair unless the user explicitly asks to change beard/facial hair. Return the edited photograph.`;
    parts.push({ text: backupPromptText });
  } else {
    const faceFreePrompt = buildFaceFreeStudioOutfitPrompt({
      prompt: params.prompt,
      colorName: params.colorName,
      fabric: params.fabric,
      garment: params.garment,
      title: params.title,
      bottom: params.bottom,
      footwear: params.footwear,
      accessories: params.accessories,
      gender: params.gender,
    });
    backupPromptText = faceFreePrompt;
    parts.push({ text: faceFreePrompt });
  }

  return runGeminiNanoBananaImageChain({
    parts,
    imagesForBackup: params.baseImage ? [params.baseImage] : undefined,
    promptTextForBackup: backupPromptText,
    allowOpenRouterBackup: Boolean(params.baseImage),
    mode: params.baseImage ? 'edit' : undefined,
    personImageDataUrl: personDataUrl,
    useFreeImageChain: Boolean(params.baseImage),
    onProgress: params.onProgress,
  });
}

// =========================================================
// Cloudflare Workers AI Text & Multimodal Vision Clients
// (Active Dual-AI Validation, Reasoning & Vision 2nd Opinion)
// =========================================================
export async function callCloudflareTextModel(params: {
  model?: string;
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  retries?: number;
}): Promise<{ text: string; modelUsed: string } | null> {
  const creds = getCloudflareCredentials();
  if (!creds) return null;

  const candidates = getOrderedModels(
    params.model
      ? [params.model]
      : [PROVIDERS_CONFIG.cloudflare.textPrimary, PROVIDERS_CONFIG.cloudflare.textFast]
  );

  for (const modelName of candidates) {
    if (isModelRateLimited(modelName)) continue;
    const maxAttempts = Math.min(2, (params.retries ?? 1) + 1);
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const resp = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(creds.accountId)}/ai/run/${modelName}`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${creds.apiToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messages: params.messages,
              temperature: params.temperature ?? 0.25,
              max_tokens: params.maxTokens ?? 3200,
            }),
            signal: AbortSignal.timeout(params.timeoutMs ?? 12000),
          }
        );

        if (!resp.ok) {
          const errText = await resp.text().catch(() => '');
          const err: any = new Error(`Cloudflare Text HTTP ${resp.status}: ${errText.slice(0, 200)}`);
          err.status = resp.status;
          recordDualAiProviderCall('cloudflare', false);
          if ((resp.status === 429 || resp.status >= 500) && attempt < maxAttempts - 1) {
            await new Promise((r) => setTimeout(r, 650));
            continue;
          }
          handleModelError('Cloudflare Text', modelName, err);
          break;
        }

        const data: any = await resp.json().catch(() => null);
        const rawResp =
          data?.result?.response ??
          data?.result?.choices?.[0]?.message?.content ??
          data?.result;
        const text =
          typeof rawResp === 'string'
            ? rawResp.trim()
            : rawResp && typeof rawResp === 'object'
            ? JSON.stringify(rawResp)
            : '';

        if (text) {
          recordDualAiProviderCall('cloudflare', true);
          return { text, modelUsed: modelName };
        }
        recordDualAiProviderCall('cloudflare', false);
        break;
      } catch (err: any) {
        recordDualAiProviderCall('cloudflare', false);
        if (attempt < maxAttempts - 1 && !isModelNotFoundError(err)) {
          await new Promise((r) => setTimeout(r, 650));
          continue;
        }
        handleModelError('Cloudflare Text', modelName, err);
        break;
      }
    }
  }
  return null;
}

let cloudflareVisionLicenseAccepted = false;

export async function callCloudflareVisionModel(params: {
  systemPrompt?: string;
  userPrompt: string;
  image: ValidatedImageInput;
  maxTokens?: number;
  timeoutMs?: number;
  retries?: number;
  skipTimeoutCooldown?: boolean;
}): Promise<{ text: string; modelUsed: string } | null> {
  const creds = getCloudflareCredentials();
  const modelName = PROVIDERS_CONFIG.cloudflare.vision;
  if (!creds || isModelRateLimited(modelName)) return null;

  // Convert base64 image buffer into raw byte array expected by Cloudflare @cf/meta/llama-3.2-11b-vision-instruct
  let imageBytes: number[];
  try {
    const buf = Buffer.from(params.image.base64Data, 'base64');
    if (buf.length < 128) return null;
    imageBytes = Array.from(buf);
  } catch {
    return null;
  }

  const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
  if (params.systemPrompt && params.systemPrompt.trim()) {
    messages.push({ role: 'system', content: params.systemPrompt.trim() });
  }
  messages.push({ role: 'user', content: params.userPrompt });

  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(creds.accountId)}/ai/run/${modelName}`;

  const maxAttempts = Math.min(2, (params.retries ?? 1) + 1);
  let licenseAgreeRetries = 0;
  for (let attempt = 0; attempt < maxAttempts + licenseAgreeRetries; attempt++) {
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${creds.apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messages,
          image: imageBytes,
          max_tokens: params.maxTokens ?? 900,
        }),
        signal: AbortSignal.timeout(params.timeoutMs ?? 15000),
      });

      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        // Handle Meta Llama 3.2 one-time license agreement if not yet accepted on the Cloudflare account
        if (
          !cloudflareVisionLicenseAccepted &&
          licenseAgreeRetries === 0 &&
          (resp.status === 403 || resp.status === 400) &&
          /agree|license|terms/i.test(errText)
        ) {
          cloudflareVisionLicenseAccepted = true;
          licenseAgreeRetries = 1;
          await fetch(endpoint, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${creds.apiToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ prompt: 'agree' }),
            signal: AbortSignal.timeout(8000),
          }).catch(() => null);
          continue;
        }
        const err: any = new Error(`Cloudflare Vision HTTP ${resp.status}: ${errText.slice(0, 200)}`);
        err.status = resp.status;
        recordDualAiProviderCall('cloudflare', false);
        if ((resp.status === 429 || resp.status >= 500) && attempt < maxAttempts - 1) {
          await new Promise((r) => setTimeout(r, 700));
          continue;
        }
        handleModelError('Cloudflare Vision', modelName, err);
        return null;
      }

      const data: any = await resp.json().catch(() => null);
      const rawResp =
        data?.result?.response ??
        data?.result?.choices?.[0]?.message?.content ??
        data?.result;
      const text =
        typeof rawResp === 'string'
          ? rawResp.trim()
          : rawResp && typeof rawResp === 'object'
          ? JSON.stringify(rawResp)
          : '';
      if (text) {
        recordDualAiProviderCall('cloudflare', true);
        return { text, modelUsed: modelName };
      }
      recordDualAiProviderCall('cloudflare', false);
      return null;
    } catch (err: any) {
      recordDualAiProviderCall('cloudflare', false);
      if (attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 700));
        continue;
      }
      if (!(params.skipTimeoutCooldown && isTimeoutError(err))) {
        handleModelError('Cloudflare Vision', modelName, err);
      }
      return null;
    }
  }
  return null;
}

// =========================================================
// Mandatory Dual-AI Collaboration Pipeline for Outfit Recommendations
// 1. Cloudflare independent validation + alternative reasoning
// 2. Gemini review & conflict resolution (preserving confirmed user preferences)
// 3. Schema verification
// 4. Dual-AI image generation & per-outfit image-match validation
// =========================================================
export interface ConfirmedOutfitPreferences {
  userPrompt: string;
  gender?: string;
  ageGroup?: string;
  occasion?: string;
  stylePreference?: string;
  budget?: string;
  budgetMaxPkr?: number;
  climate?: string;
  season?: string;
  skinTone?: string;
  skinType?: string;
  area?: string;
  colorPreference?: string;
  detectedLanguage: SupportedLanguage;
  wardrobeTitles?: string[];
}

export interface CloudflareValidationResult {
  ran: boolean;
  approved: boolean;
  issues: string[];
  optionCritiques: Array<{
    optionIndex: number;
    issue: string;
    suggestedFix: string;
  }>;
  alternativeReasoning: string;
  modelUsed?: string;
}

export async function runCloudflareOutfitValidation(params: {
  preferences: ConfirmedOutfitPreferences;
  draftAdvice: any;
}): Promise<CloudflareValidationResult> {
  const options = Array.isArray(params.draftAdvice?.curatedOptions)
    ? params.draftAdvice.curatedOptions
    : [];
  if (options.length === 0 || !getCloudflareCredentials()) {
    return {
      ran: false,
      approved: true,
      issues: [],
      optionCritiques: [],
      alternativeReasoning: '',
    };
  }

  incrementDualAiCounter('outfitValidationsRun');

  const compactOptions = options.map((opt: any, idx: number) => ({
    optionIndex: idx,
    title: opt.title,
    cut: opt.outfitCutAndSilhouette,
    fabric: opt.seasonAndFabric,
    color: opt.colorAndSkinTone,
    colorHexes: opt.colorHexes,
    footwear: opt.footwearAndSocks,
    accessories: opt.accessoriesAndHardware,
    grooming: opt.groomingOrMakeup,
    darzi: opt.darziPrecision,
    budget: opt.estimatedBudgetPkr,
    whereToBuy: opt.whereToBuy,
  }));

  const prefs = params.preferences;
  const validatorPrompt = `You are an independent Fashion Consistency & Quality Reviewer (Cloudflare AI) auditing a draft Pakistani styling recommendation created by the primary stylist.

CONFIRMED USER REQUIREMENTS (DO NOT ALTER THESE PREFERENCES — AUDIT AGAINST THEM):
- User Request: "${prefs.userPrompt.slice(0, 450)}"
- Target Gender: ${prefs.gender && prefs.gender !== 'Unisex' ? prefs.gender : 'Not specified (must remain respectful/clear)'}
- Age Group: ${prefs.ageGroup || 'Not specified'}
- Occasion: ${prefs.occasion || 'Not specified'}
- Style Mood: ${prefs.stylePreference || 'Not specified'}
- Climate / City: ${[prefs.area, prefs.climate || prefs.season].filter(Boolean).join(', ') || 'General Pakistan'}
- Budget Constraint: ${prefs.budget || 'Flexible'}${prefs.budgetMaxPkr ? ` (STRICT MAX PKR ${prefs.budgetMaxPkr.toLocaleString()})` : ''}
- Color Preference: ${prefs.colorPreference || 'None'}
- Owned Wardrobe Items: ${prefs.wardrobeTitles?.length ? prefs.wardrobeTitles.join(', ') : 'None'}
- Expected Response Language: ${LANG_DESCRIPTIONS[prefs.detectedLanguage]}

DRAFT OUTFIT RECOMMENDATIONS:
${JSON.stringify(compactOptions).slice(0, 4800)}

AUDIT CHECKS:
1. Consistency with Confirmed Requirements: Do all options obey stated gender, occasion, city weather/season fabric weight, and PKR budget ceiling?
2. Outfit Completeness & Pairing Harmony: Does each option pair compatible top/bottom, shoes, accessories, and realistic Pakistani colors/hexes?
3. Language Purity: Is visible prose consistent with ${LANG_DESCRIPTIONS[prefs.detectedLanguage]} without awkward mixed-language fragments?
4. Alternative Reasoning: Suggest 1 concise practical alternative perspective or styling tweak (e.g. fabric swap, layering piece, or local bazaar value hack) that Gemini can optionally incorporate if helpful.

Return ONLY valid JSON:
{
  "approved": boolean,
  "issues": string[],
  "optionCritiques": [
    { "optionIndex": number, "issue": string, "suggestedFix": string }
  ],
  "alternativeReasoning": string
}`;

  const cfRes = await callCloudflareTextModel({
    messages: [
      {
        role: 'system',
        content:
          'You are an independent fashion quality auditor. Output strict JSON only. Audit suitability, climate/season fabric match, Pakistani PKR realism, and pairing consistency without overriding confirmed user preferences.',
      },
      { role: 'user', content: validatorPrompt },
    ],
    temperature: 0.2,
    maxTokens: 1100,
    timeoutMs: 12000,
  });

  if (!cfRes) {
    return {
      ran: false,
      approved: true,
      issues: [],
      optionCritiques: [],
      alternativeReasoning: '',
    };
  }

  const parsed = extractJsonFromText(cfRes.text);
  if (!parsed || typeof parsed !== 'object') {
    return {
      ran: true,
      approved: true,
      issues: [],
      optionCritiques: [],
      alternativeReasoning: '',
      modelUsed: cfRes.modelUsed,
    };
  }

  const issues = Array.isArray(parsed.issues)
    ? parsed.issues.map((s: any) => String(s || '').trim()).filter(Boolean).slice(0, 6)
    : [];
  const optionCritiques = Array.isArray(parsed.optionCritiques)
    ? parsed.optionCritiques
        .filter((c: any) => c && typeof c.optionIndex === 'number' && c.issue)
        .slice(0, 6)
        .map((c: any) => ({
          optionIndex: Math.max(0, Math.min(options.length - 1, Number(c.optionIndex))),
          issue: String(c.issue).trim(),
          suggestedFix: String(c.suggestedFix || '').trim(),
        }))
    : [];

  return {
    ran: true,
    approved: typeof parsed.approved === 'boolean' ? parsed.approved : issues.length === 0 && optionCritiques.length === 0,
    issues,
    optionCritiques,
    alternativeReasoning: typeof parsed.alternativeReasoning === 'string' ? parsed.alternativeReasoning.trim().slice(0, 350) : '',
    modelUsed: cfRes.modelUsed,
  };
}

export function validateAndSanitizeOutfitDraft(draft: any): any {
  if (!draft || typeof draft !== 'object') return draft;
  const cleanStr = (v: any) => (typeof v === 'string' ? stripAgentStateTags(v).trim() : '');
  const cleanHexes = (arr: any) =>
    Array.isArray(arr)
      ? arr
          .filter((h: any) => typeof h === 'string' && /^#[0-9A-Fa-f]{6}$/.test(h.trim()))
          .map((h: string) => h.trim().toUpperCase())
          .slice(0, 5)
      : [];

  if (Array.isArray(draft.curatedOptions)) {
    draft.curatedOptions = draft.curatedOptions
      .filter((opt: any) => opt && (cleanStr(opt.title) || cleanStr(opt.outfitCutAndSilhouette)))
      .map((opt: any, idx: number) => ({
        ...opt,
        optionNumber: Number(opt.optionNumber) || idx + 1,
        optionLabel: cleanStr(opt.optionLabel) || `Option ${idx + 1}`,
        title: cleanStr(opt.title) || `Option ${idx + 1}`,
        vibeSummary: cleanStr(opt.vibeSummary),
        outfitCutAndSilhouette: cleanStr(opt.outfitCutAndSilhouette) || cleanStr(opt.title),
        seasonAndFabric: cleanStr(opt.seasonAndFabric),
        colorAndSkinTone: cleanStr(opt.colorAndSkinTone),
        colorHexes: cleanHexes(opt.colorHexes),
        footwearAndSocks: cleanStr(opt.footwearAndSocks),
        accessoriesAndHardware: cleanStr(opt.accessoriesAndHardware),
        hairStyling: cleanStr(opt.hairStyling),
        groomingOrMakeup: cleanStr(opt.groomingOrMakeup),
        fragranceLayering: cleanStr(opt.fragranceLayering),
        postureAndEtiquette: cleanStr(opt.postureAndEtiquette),
        darziPrecision: cleanStr(opt.darziPrecision),
        estimatedBudgetPkr: cleanStr(opt.estimatedBudgetPkr),
        smartShoppingTip: cleanStr(opt.smartShoppingTip) || undefined,
        whereToBuy: cleanStr(opt.whereToBuy),
        searchQuery: cleanStr(opt.searchQuery) || cleanStr(opt.title),
        mapsQuery: cleanStr(opt.mapsQuery) || (cleanStr(opt.whereToBuy) ? `${cleanStr(opt.whereToBuy).split(',')[0].trim()} near me` : ''),
      }));
  }
  return draft;
}

export async function resolveOutfitDraftWithGemini(params: {
  preferences: ConfirmedOutfitPreferences;
  draftAdvice: any;
  validation: CloudflareValidationResult;
}): Promise<{ draft: any; issuesFixed: string[] }> {
  const { draftAdvice, validation, preferences } = params;
  const options = Array.isArray(draftAdvice?.curatedOptions) ? draftAdvice.curatedOptions : [];
  const hasCritiques =
    !validation.approved || validation.issues.length > 0 || validation.optionCritiques.length > 0;

  if (options.length === 0 || !hasCritiques || getConfiguredGeminiKeys().length === 0) {
    return { draft: validateAndSanitizeOutfitDraft(draftAdvice), issuesFixed: [] };
  }

  incrementDualAiCounter('geminiResolutionsRun');

  const resolutionPrompt = `You are Gemini, the primary PersonaGroom AI Stylist. Review the independent Cloudflare AI validation report below and refine your draft outfit options ONLY where valid improvements or fixes are genuinely needed.

CONFIRMED USER PREFERENCES (IMMUTABLE — NEVER ALLOW VALIDATOR NOTES TO OVERRIDE THESE):
- Request: "${preferences.userPrompt.slice(0, 400)}"
- Gender: ${preferences.gender || 'As stated'}
- Age: ${preferences.ageGroup || 'As stated'}
- Occasion: ${preferences.occasion || 'As stated'}
- Budget Constraint: ${preferences.budget || 'As stated'}${preferences.budgetMaxPkr ? ` (STRICT MAX PKR ${preferences.budgetMaxPkr.toLocaleString()})` : ''}
- Season/Climate: ${[preferences.area, preferences.climate || preferences.season].filter(Boolean).join(', ') || 'As stated'}
- Active Response Language (100% PURE, ZERO ENGLISH BRACKETS IN URDU/ROMAN URDU): ${LANG_DESCRIPTIONS[preferences.detectedLanguage]}

CLOUDFLARE VALIDATION REPORT:
- Issues: ${JSON.stringify(validation.issues)}
- Option Critiques: ${JSON.stringify(validation.optionCritiques)}
- Alternative Reasoning Note: "${validation.alternativeReasoning}"

CURRENT DRAFT OPTIONS (${options.length}):
${JSON.stringify(options).slice(0, 5200)}

RULES:
1. Fix any legitimate consistency, budget, fabric-weather, or pairing problems identified above.
2. NEVER change the user's confirmed gender, age, occasion, language, skin tone, or budget ceiling even if a critique suggests something conflicting.
3. Keep the EXACT number of options (${options.length}) and preserve the complete option JSON schema.
4. Keep ALL visible text strictly in ${LANG_DESCRIPTIONS[preferences.detectedLanguage]} with simple Grade-5 everyday words.

Return ONLY valid JSON:
{
  "fixedIssues": string[],
  "resolvedOptions": [ ...exact same CuratedOutfitOption object fields... ],
  "updatedTopSummary": string
}`;

  const geminiRes = await generateWithFreeModelFallback({
    models: [PROVIDERS_CONFIG.gemini.textFallback[0], PROVIDERS_CONFIG.gemini.text],
    contents: [{ role: 'user', parts: [{ text: resolutionPrompt }] }],
    config: {
      responseMimeType: 'application/json',
    },
    timeoutMs: 14000,
    contextLabel: 'Gemini DualAI Resolution',
    validateResult: (resp) => {
      const p = extractJsonFromText(resp?.text || '');
      return Boolean(p && Array.isArray(p.resolvedOptions) && p.resolvedOptions.length > 0);
    },
  });

  if (geminiRes.response) {
    recordDualAiProviderCall('gemini', true);
    const resolved = extractJsonFromText(geminiRes.response.text || '');
    if (resolved && Array.isArray(resolved.resolvedOptions) && resolved.resolvedOptions.length > 0) {
      const updated = { ...draftAdvice };
      updated.curatedOptions = resolved.resolvedOptions.slice(0, options.length);
      if (typeof resolved.updatedTopSummary === 'string' && resolved.updatedTopSummary.trim()) {
        updated.top = resolved.updatedTopSummary.trim();
      }
      const fixedList = Array.isArray(resolved.fixedIssues)
        ? resolved.fixedIssues.map((x: any) => String(x || '').trim()).filter(Boolean)
        : validation.issues;
      return { draft: validateAndSanitizeOutfitDraft(updated), issuesFixed: fixedList };
    }
  } else {
    recordDualAiProviderCall('gemini', false);
  }

  return { draft: validateAndSanitizeOutfitDraft(draftAdvice), issuesFixed: [] };
}

export async function validateGeneratedOutfitImageMatch(params: {
  imageDataUrl: string;
  outfitTitle: string;
  outfitCut: string;
  colorAndSkinTone: string;
  fabric: string;
}): Promise<{ matches: boolean; checkedBy: string | null; reason: string }> {
  const parsedImg = parseDataUrlToValidatedImage(params.imageDataUrl);
  if (!parsedImg) {
    return { matches: false, checkedBy: null, reason: 'Invalid image buffer' };
  }

  incrementDualAiCounter('imageValidationsRun');

  const checkPrompt = `Inspect this generated fashion outfit image and check whether it accurately depicts the intended outfit:
- Target Title: "${params.outfitTitle}"
- Intended Cut/Garments: "${params.outfitCut}"
- Intended Colors: "${params.colorAndSkinTone}"
- Intended Fabric: "${params.fabric}"

Rules:
- Return matches: true if the image shows clothing/outfit items whose main garment silhouette AND primary color reasonably match the target outfit (ignore minor studio lighting variations or flat-lay vs mannequin framing).
- Return matches: false ONLY if the image shows a completely wrong color family (e.g., bright red when deep navy was requested), completely wrong category (e.g., empty room, unrelated text banner, distorted gibberish, or bare skin portrait without outfit), or unusable garbled artifact.

Return ONLY valid JSON:
{"matches": boolean, "reason": "short 1-line check"}`;

  // Prefer Cloudflare Vision when configured so Cloudflare actively validates visual output
  if (getCloudflareCredentials() && !isModelRateLimited(PROVIDERS_CONFIG.cloudflare.vision)) {
    const cfCheck = await callCloudflareVisionModel({
      systemPrompt: 'Return strict JSON only: {"matches": boolean, "reason": string}.',
      userPrompt: checkPrompt,
      image: parsedImg,
      maxTokens: 250,
      timeoutMs: 15000,
      retries: 0,
      skipTimeoutCooldown: true,
    });
    if (cfCheck?.text) {
      const parsed = extractJsonFromText(cfCheck.text);
      if (parsed && typeof parsed.matches === 'boolean') {
        return {
          matches: parsed.matches,
          checkedBy: `cloudflare/${cfCheck.modelUsed}`,
          reason: String(parsed.reason || ''),
        };
      }
    }
  }

  // Fallback check via fast Gemini Vision
  if (getConfiguredGeminiKeys().length > 0) {
    const gemCheck = await generateWithFreeModelFallback({
      models: [PROVIDERS_CONFIG.gemini.textFallback[0], PROVIDERS_CONFIG.gemini.vision],
      contents: [
        {
          role: 'user',
          parts: [
            { inlineData: { mimeType: parsedImg.mimeType, data: parsedImg.base64Data } },
            { text: checkPrompt },
          ],
        },
      ],
      config: { responseMimeType: 'application/json' },
      timeoutMs: 9000,
      contextLabel: 'Outfit Image Match Check',
      validateResult: (resp) => {
        const p = extractJsonFromText(resp?.text || '');
        return Boolean(p && typeof p.matches === 'boolean');
      },
    });
    if (gemCheck.response) {
      recordDualAiProviderCall('gemini', true);
      const parsed = extractJsonFromText(gemCheck.response.text || '');
      if (parsed && typeof parsed.matches === 'boolean') {
        return {
          matches: parsed.matches,
          checkedBy: `gemini/${gemCheck.modelUsed}`,
          reason: String(parsed.reason || ''),
        };
      }
    } else {
      recordDualAiProviderCall('gemini', false);
    }
  }

  // If no vision validator could respond cleanly, allow the generated image rather than discarding valid generation
  return { matches: true, checkedBy: null, reason: 'Vision validator unavailable' };
}

export async function generateOutfitImageWithDualCollaboration(params: {
  prompt: string;
  colorName?: string;
  fabric?: string;
  garment?: string;
  title?: string;
  bottom?: string;
  footwear?: string;
  accessories?: string;
  gender?: string;
  preferCloudflare?: boolean;
  validateMatch?: boolean;
}): Promise<{
  generated: boolean;
  imageUrl?: string;
  source?: 'cloudflare' | 'gemini' | 'huggingface';
  modelUsed?: string;
  validated?: boolean;
  validationNote?: string;
}> {
  const tryOrder: Array<'cloudflare' | 'gemini' | 'huggingface'> =
    params.preferCloudflare !== false && getCloudflareCredentials()
      ? ['cloudflare', 'gemini', 'huggingface']
      : ['gemini', 'cloudflare', 'huggingface'];

  const runProviderGen = async (
    prov: 'cloudflare' | 'gemini' | 'huggingface',
    refinedSuffix = ''
  ): Promise<{ imageUrl?: string; modelUsed?: string; source?: 'cloudflare' | 'gemini' | 'huggingface' }> => {
    const baseSpec = {
      prompt: `${params.prompt}${refinedSuffix ? ` ${refinedSuffix}` : ''}`.trim(),
      colorName: params.colorName,
      fabric: params.fabric,
      garment: params.garment,
      title: params.title,
      bottom: params.bottom,
      footwear: params.footwear,
      accessories: params.accessories,
      gender: params.gender,
    };
    if (prov === 'cloudflare') {
      const cf = await generateImageWithCloudflare(baseSpec);
      return cf.generated && cf.imageUrl
        ? { imageUrl: cf.imageUrl, modelUsed: cf.modelUsed, source: 'cloudflare' }
        : {};
    }
    if (prov === 'gemini') {
      const gem = await generateImageWithGemini(baseSpec);
      return gem.generated && gem.imageUrl
        ? { imageUrl: gem.imageUrl, modelUsed: gem.modelUsed, source: 'gemini' }
        : {};
    }
    const hf = await generateImageWithHuggingFace(buildFaceFreeStudioOutfitPrompt(baseSpec));
    return hf.generated && hf.imageUrl
      ? { imageUrl: hf.imageUrl, modelUsed: hf.modelUsed, source: 'huggingface' }
      : {};
  };

  for (let i = 0; i < tryOrder.length; i++) {
    const provider = tryOrder[i];
    const attempt1 = await runProviderGen(provider);
    if (!attempt1.imageUrl) continue;

    if (!params.validateMatch) {
      return {
        generated: true,
        imageUrl: attempt1.imageUrl,
        source: attempt1.source,
        modelUsed: attempt1.modelUsed,
        validated: false,
      };
    }

    const matchCheck = await validateGeneratedOutfitImageMatch({
      imageDataUrl: attempt1.imageUrl,
      outfitTitle: params.title || params.garment || 'Pakistani Outfit',
      outfitCut: params.garment || params.prompt,
      colorAndSkinTone: params.colorName || '',
      fabric: params.fabric || '',
    });

    if (matchCheck.matches) {
      return {
        generated: true,
        imageUrl: attempt1.imageUrl,
        source: attempt1.source,
        modelUsed: attempt1.modelUsed,
        validated: Boolean(matchCheck.checkedBy),
        validationNote: matchCheck.reason || undefined,
      };
    }

    // Mismatch detected -> retry once with refined explicit color & garment focus on next provider
    const nextProv = tryOrder[i + 1] || provider;
    const retryRes = await runProviderGen(
      nextProv,
      `strictly match exact color ${params.colorName || ''} and garment ${params.garment || params.title || ''}`
    );
    if (retryRes.imageUrl) {
      const retryCheck = await validateGeneratedOutfitImageMatch({
        imageDataUrl: retryRes.imageUrl,
        outfitTitle: params.title || params.garment || 'Pakistani Outfit',
        outfitCut: params.garment || params.prompt,
        colorAndSkinTone: params.colorName || '',
        fabric: params.fabric || '',
      });
      if (retryCheck.matches) {
        return {
          generated: true,
          imageUrl: retryRes.imageUrl,
          source: retryRes.source,
          modelUsed: retryRes.modelUsed,
          validated: Boolean(retryCheck.checkedBy),
          validationNote: retryCheck.reason || undefined,
        };
      }
    }
  }

  return { generated: false };
}

export async function generateAndValidateOptionImages(params: {
  options: any[];
  gender?: string;
  maxImages?: number;
  timeoutBudgetMs?: number;
}): Promise<{ options: any[]; imagesValidatedCount: number; imageGenProviders: string[] }> {
  const options = Array.isArray(params.options) ? [...params.options] : [];
  if (options.length === 0) {
    return { options, imagesValidatedCount: 0, imageGenProviders: [] };
  }

  const hasAnyImageProvider =
    Boolean(getCloudflareCredentials()) ||
    (getConfiguredGeminiKeys().length > 0 && !isModelRateLimited(PROVIDERS_CONFIG.gemini.image)) ||
    Boolean(process.env.HF_API_TOKEN?.trim());
  if (!hasAnyImageProvider) {
    return { options, imagesValidatedCount: 0, imageGenProviders: [] };
  }

  const count = Math.min(params.maxImages ?? 4, options.length);
  const providersUsed = new Set<string>();
  let validatedCount = 0;

  const tasks = options.slice(0, count).map(async (opt, idx) => {
    const res = await withTimeout(
      generateOutfitImageWithDualCollaboration({
        prompt: `${opt.title || ''} ${opt.outfitCutAndSilhouette || ''}`,
        colorName: opt.colorAndSkinTone || '',
        fabric: opt.seasonAndFabric || '',
        garment: opt.outfitCutAndSilhouette || opt.title || '',
        title: opt.title || `Option ${idx + 1}`,
        gender: params.gender || 'men',
        preferCloudflare: true,
        validateMatch: true,
      }),
      params.timeoutBudgetMs ?? 24000,
      `Option Image #${idx + 1}`
    ).catch(() => ({ generated: false } as any));

    if (res?.generated && res.imageUrl) {
      options[idx] = {
        ...opt,
        imageUrl: res.imageUrl,
        imageValidated: Boolean(res.validated),
        imageSource: res.source || 'cloudflare',
      };
      if (res.source) providersUsed.add(res.source);
      if (res.validated) validatedCount++;
    }
  });

  await Promise.allSettled(tasks);
  return {
    options,
    imagesValidatedCount: validatedCount,
    imageGenProviders: Array.from(providersUsed),
  };
}

export async function collaborateOnOutfitRecommendation(params: {
  preferences: ConfirmedOutfitPreferences;
  draftAdvice: any;
  skipGeneration?: boolean;
}): Promise<{
  advice: any;
  verifiedBy: string | null;
  orchestrationMode: 'single' | 'dual_ai' | 'cross_verified' | 'fallback' | 'vision' | 'image_gen';
}> {
  const { preferences, draftAdvice } = params;
  const options = Array.isArray(draftAdvice?.curatedOptions) ? draftAdvice.curatedOptions : [];

  if (params.skipGeneration || options.length === 0) {
    incrementDualAiCounter('skippedDualAiTurns');
    const cleanDraft = validateAndSanitizeOutfitDraft(draftAdvice);
    cleanDraft.collaborationMeta = {
      participatingProviders: ['gemini'],
      validationRun: false,
      skippedReason: params.skipGeneration ? 'clarification_or_simple_turn' : 'no_outfit_options',
    };
    return { advice: cleanDraft, verifiedBy: null, orchestrationMode: 'single' };
  }

  // Step 4: Cloudflare independently checks consistency, suitability & alternative reasoning
  const cfValidation = await runCloudflareOutfitValidation({
    preferences,
    draftAdvice,
  });

  // Step 5: Gemini reviews Cloudflare validation result & resolves identified issues (preserving user preferences)
  const resolution = await resolveOutfitDraftWithGemini({
    preferences,
    draftAdvice,
    validation: cfValidation,
  });

  let finalDraft = resolution.draft;
  if (
    cfValidation.alternativeReasoning &&
    Array.isArray(finalDraft.curatedOptions) &&
    finalDraft.curatedOptions.length > 0 &&
    !finalDraft.curatedOptions[0].smartShoppingTip
  ) {
    finalDraft.curatedOptions[0].smartShoppingTip = cfValidation.alternativeReasoning;
  }

  // Step 6 & 7: Generate corresponding outfit images & validate each matches its specific outfit
  const imgBatch = await generateAndValidateOptionImages({
    options: finalDraft.curatedOptions || [],
    gender: preferences.gender,
    maxImages: 4,
    timeoutBudgetMs: 18000,
  });
  finalDraft.curatedOptions = imgBatch.options;

  const participatingProviders: AIProviderId[] = ['gemini'];
  if (cfValidation.ran || imgBatch.imageGenProviders.includes('cloudflare')) {
    participatingProviders.push('cloudflare');
  }

  finalDraft.collaborationMeta = {
    participatingProviders,
    validationRun: cfValidation.ran,
    validationApproved: cfValidation.approved,
    validationIssuesFixed: resolution.issuesFixed,
    alternativeReasoning: cfValidation.alternativeReasoning || undefined,
    imageGenProvider: imgBatch.imageGenProviders.join(', ') || undefined,
    imagesValidatedCount: imgBatch.imagesValidatedCount,
  };

  const verifiedBy = cfValidation.ran
    ? `cloudflare/${cfValidation.modelUsed || PROVIDERS_CONFIG.cloudflare.textPrimary}`
    : imgBatch.imageGenProviders.includes('cloudflare')
    ? `cloudflare/${PROVIDERS_CONFIG.cloudflare.imageModel}`
    : null;

  return {
    advice: validateAndSanitizeOutfitDraft(finalDraft),
    verifiedBy,
    orchestrationMode: participatingProviders.includes('cloudflare') ? 'dual_ai' : 'single',
  };
}

export async function runCloudflareVisionSecondOpinion(params: {
  image: ValidatedImageInput;
  language?: SupportedLanguage;
  contextHint?: string;
}): Promise<{
  ran: boolean;
  visibleGarments: string[];
  visibleColors: string[];
  fitAndHarmonyNote: string;
  modelUsed?: string;
}> {
  if (!getCloudflareCredentials() || isModelRateLimited(PROVIDERS_CONFIG.cloudflare.vision)) {
    return { ran: false, visibleGarments: [], visibleColors: [], fitAndHarmonyNote: '' };
  }

  incrementDualAiCounter('visionSecondOpinionsRun');

  const res = await callCloudflareVisionModel({
    systemPrompt:
      'You are an objective fashion inspection AI. Describe ONLY clothing, colors, fabric textures, collar/neckline, and accessories strictly visible in the photo. NEVER invent unseen garments, never guess height/weight/personality, and never make medical comments.',
    userPrompt: `Inspect this fashion photo cleanly${params.contextHint ? ` (context: ${params.contextHint.slice(0, 160)})` : ''}.
Return ONLY valid JSON:
{
  "visibleGarments": ["exact visible items only"],
  "visibleColors": ["visible garment colors only"],
  "fitAndHarmonyNote": "1-2 objective sentences on visible fit and color balance"
}`,
    image: params.image,
    maxTokens: 450,
    timeoutMs: 13000,
  });

  if (!res?.text) {
    return { ran: false, visibleGarments: [], visibleColors: [], fitAndHarmonyNote: '' };
  }

  const parsed = extractJsonFromText(res.text);
  if (!parsed || typeof parsed !== 'object') {
    return {
      ran: true,
      visibleGarments: [],
      visibleColors: [],
      fitAndHarmonyNote: res.text.slice(0, 220),
      modelUsed: res.modelUsed,
    };
  }

  return {
    ran: true,
    visibleGarments: Array.isArray(parsed.visibleGarments)
      ? parsed.visibleGarments.map((s: any) => String(s || '').trim()).filter(Boolean).slice(0, 6)
      : [],
    visibleColors: Array.isArray(parsed.visibleColors)
      ? parsed.visibleColors.map((s: any) => String(s || '').trim()).filter(Boolean).slice(0, 6)
      : [],
    fitAndHarmonyNote: typeof parsed.fitAndHarmonyNote === 'string' ? parsed.fitAndHarmonyNote.trim().slice(0, 300) : '',
    modelUsed: res.modelUsed,
  };
}

export type TryOnFitOption = 'Tailored Slim' | 'Classic Regular' | 'Relaxed Festive';

export interface TryOnStylingPreview {
  headline: string;
  previewSummary: string;
  fitVerdict: string;
  fabricBreakdown: string;
  stylingNotes: string[];
  colorBreakdown: Array<{
    role: string;
    name: string;
    hex: string;
  }>;
  fallbackNotice: string;
}

function getTryOnLanguageInstruction(lang?: string): { label: string; isUrdu: boolean; isRoman: boolean } {
  const code = (lang || 'en').toLowerCase();
  if (code === 'ur') return { label: 'Urdu script (اردو)', isUrdu: true, isRoman: false };
  if (code === 'roman') return { label: 'Roman Urdu (Urdu written in English alphabet)', isUrdu: false, isRoman: true };
  if (code === 'en_ur') return { label: 'Simple English with light Urdu styling terms', isUrdu: false, isRoman: false };
  if (code === 'punjabi') return { label: 'Punjabi (Shahmukhi/Roman Punjabi)', isUrdu: false, isRoman: false };
  if (code === 'sindhi') return { label: 'Sindhi', isUrdu: true, isRoman: false };
  if (code === 'pashto') return { label: 'Pashto', isUrdu: true, isRoman: false };
  if (code === 'balochi') return { label: 'Balochi', isUrdu: false, isRoman: false };
  if (code === 'saraiki') return { label: 'Saraiki', isUrdu: false, isRoman: false };
  if (code === 'hi') return { label: 'Hindi (Devanagari)', isUrdu: false, isRoman: false };
  return { label: 'Simple clear English', isUrdu: false, isRoman: false };
}

function normalizeTryOnHex(raw: unknown, fallback = '#1A1A1A'): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  return /^#[0-9a-f]{6}$/i.test(s) ? s.toUpperCase() : fallback;
}

export async function generateVirtualTryOnWithGemini(params: {
  personImage: ValidatedImageInput;
  outfitImage?: ValidatedImageInput;
  outfitDescription?: string;
  fit?: TryOnFitOption;
  language?: string;
  gender?: string;
  onProgress?: (statusText: string) => void;
}): Promise<{
  generated: boolean;
  mode?: 'image' | 'styling_preview';
  imageUrl?: string;
  modelUsed?: string;
  trace?: string;
  stylingPreview?: TryOnStylingPreview;
  retryable?: boolean;
  error?: string;
}> {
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
      ? `the exact outfit shown in IMAGE 2 (${cleanDesc})`
      : 'the exact outfit shown in IMAGE 2'
    : cleanDesc || 'an authentic tailored Pakistani festive kurta and shalwar ensemble';

  const cleanPerson = stripToRawInlineData(params.personImage);
  const personImageDataUrl = `data:${cleanPerson.mimeType};base64,${cleanPerson.data}`;
  const parts: any[] = [
    { text: 'IMAGE 1 (SUBJECT — STRICT FACE & IDENTITY LOCK):' },
    {
      inlineData: {
        mimeType: cleanPerson.mimeType,
        data: cleanPerson.data,
      },
    },
  ];

  const backupImages: ValidatedImageInput[] = [params.personImage];
  let outfitImageDataUrl: string | undefined;
  if (params.outfitImage) {
    const cleanOutfit = stripToRawInlineData(params.outfitImage);
    outfitImageDataUrl = `data:${cleanOutfit.mimeType};base64,${cleanOutfit.data}`;
    parts.push({ text: 'IMAGE 2 (OUTFIT REFERENCE — GARMENT ONLY):' });
    parts.push({
      inlineData: {
        mimeType: cleanOutfit.mimeType,
        data: cleanOutfit.data,
      },
    });
    backupImages.push(params.outfitImage);
  }

  const promptInstruction = `Perform a realistic virtual clothing try-on on the person in IMAGE 1. Keep IMAGE 1's exact face identity, facial structure, skin tone, hair, beard/makeup, expression, body proportions, pose, and background completely unchanged. Dress the person in ${outfitClause} with authentic Pakistani tailoring (${fitInstruction}), realistic fabric drape, natural folds, embroidery detail, and matching lighting. Return only the photorealistic virtual try-on photograph.`;
  parts.push({ text: promptInstruction });

  const chainResult = await runGeminiNanoBananaImageChain({
    parts,
    imagesForBackup: backupImages,
    promptTextForBackup: promptInstruction,
    allowOpenRouterBackup: true,
    mode: 'tryon',
    personImageDataUrl,
    outfitImageDataUrl,
    useFreeImageChain: true,
    onProgress: params.onProgress,
  });

  if (chainResult.generated && chainResult.imageUrl) {
    return {
      generated: true,
      mode: 'image',
      imageUrl: chainResult.imageUrl,
      modelUsed: chainResult.modelUsed,
      trace: chainResult.trace,
    };
  }

  // Strictly NO fake image, NO untouched photo fallback, NO Pixabay/Groq/text-only FLUX.
  return {
    generated: false,
    retryable: true,
    trace: chainResult.trace,
    error: chainResult.errorMessage,
  };
}

// Keep unused legacy preview helper unreachable unless explicitly invoked
async function _unusedLegacyTryOnTextPreview(params: {
  personImage: ValidatedImageInput;
  outfitImage?: ValidatedImageInput;
  outfitDescription?: string;
  fit?: TryOnFitOption;
  language?: string;
  gender?: string;
}): Promise<{
  generated: boolean;
  mode?: 'image' | 'styling_preview';
  stylingPreview?: TryOnStylingPreview;
  retryable?: boolean;
  error?: string;
}> {
  const apiKeys = getConfiguredGeminiKeys();
  const cleanDesc = (params.outfitDescription || '').trim();
  const fitInstruction = params.fit || 'Classic Regular';
  const outfitClause = cleanDesc || 'Pakistani outfit';
  let anyRetryable = true;
  let sawQuotaLimit = false;
  if (apiKeys.length === 0) return { generated: false, retryable: false, error: 'Missing key' };

  const langMeta = getTryOnLanguageInstruction(params.language);
  const fallbackModels = ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-3-flash-preview'];
  const fallbackParts: any[] = [
    {
      inlineData: {
        mimeType: params.personImage.mimeType,
        data: params.personImage.base64Data,
      },
    },
  ];
  if (params.outfitImage) {
    fallbackParts.push({
      inlineData: {
        mimeType: params.outfitImage.mimeType,
        data: params.outfitImage.base64Data,
      },
    });
  }

  const genderHint =
    params.gender === 'women'
      ? 'Womenswear'
      : params.gender === 'men'
      ? 'Menswear'
      : 'Infer respectfully from the photo without guessing if unclear';

  fallbackParts.push({
    text: `You are PersonaGroom AI's Pakistani Couture Fitting Specialist. Inspect the user's photo carefully (pose, shoulder line, body proportions, skin undertone) and evaluate how "${outfitClause}" in a "${params.fit || 'Classic Regular'}" (${fitInstruction}) silhouette will look on them.
Target Gender Hint: ${genderHint}.
CRITICAL LANGUAGE RULE: Write 100% of every string field strictly in ${langMeta.label}. Do NOT mix other languages.
Return ONLY valid JSON with this exact structure:
{
  "headline": "Short tailored look title",
  "previewSummary": "2 crisp sentences explaining visually how this outfit frames their exact pose, proportions, and skin undertone in the photo",
  "fitVerdict": "Specific fit & tailoring proportions advice (collar, shoulders, sleeve/hemline drape, length)",
  "fabricBreakdown": "Exact Pakistani fabric weave, weight, texture, and seasonal drape recommendation",
  "colorBreakdown": [
    { "role": "Primary", "name": "Shade name", "hex": "#RRGGBB" },
    { "role": "Secondary", "name": "Shade name", "hex": "#RRGGBB" },
    { "role": "Accent", "name": "Shade name", "hex": "#RRGGBB" }
  ],
  "stylingNotes": [
    "Footwear pairing note",
    "Accessory / watch / dupatta / zari note",
    "Darzi stitching measurement tip"
  ]
}`,
  });

  for (const fallbackModel of fallbackModels) {
    for (let idx = 0; idx < apiKeys.length; idx++) {
      const ai = createGeminiClient(apiKeys[idx]);
      try {
        const textResp = await withTimeout(
          ai.models.generateContent({
            model: fallbackModel,
            contents: { parts: fallbackParts },
            config: {
              responseMimeType: 'application/json',
            },
          }),
          20000,
          `Gemini Try-On Preview (${fallbackModel})`
        );

        const rawText = typeof textResp.text === 'string' ? textResp.text : '';
        const parsed = extractJsonFromText(rawText);
        if (parsed && typeof parsed === 'object' && (parsed.previewSummary || parsed.fitVerdict)) {
          const fallbackNotice = langMeta.isUrdu
            ? 'فوٹو رینڈرنگ مصروف ہونے کی وجہ سے فوری وژوئل فٹ اور رنگ و کپڑے کا پروفیشنل پری ویو تیار کیا گیا ہے۔'
            : langMeta.isRoman
            ? 'Photo rendering par rush ki wajah se fori visual fit, color aur fabric styling preview tayyar kiya gaya hai.'
            : sawQuotaLimit
            ? 'Photo render quota is momentarily busy — here is your instant visual fit, color & fabric preview.'
            : 'Instant visual fit, color & fabric styling preview ready for your photo.';

          const rawColors = Array.isArray(parsed.colorBreakdown) ? parsed.colorBreakdown : [];
          const normalizedColors = rawColors
            .slice(0, 4)
            .map((c: any, i: number) => ({
              role: String(c?.role || (i === 0 ? 'Primary' : i === 1 ? 'Secondary' : 'Accent')).trim(),
              name: String(c?.name || 'Custom Shade').trim(),
              hex: normalizeTryOnHex(c?.hex, i === 0 ? '#1C1917' : i === 1 ? '#7F1D1D' : '#D4AF37'),
            }))
            .filter((c: { name: string }) => Boolean(c.name));

          const notes = Array.isArray(parsed.stylingNotes)
            ? parsed.stylingNotes.map((n: any) => String(n || '').trim()).filter(Boolean).slice(0, 4)
            : [];

          return {
            generated: true,
            mode: 'styling_preview',
            stylingPreview: {
              headline: String(parsed.headline || outfitClause).trim(),
              previewSummary: String(parsed.previewSummary || '').trim(),
              fitVerdict: String(parsed.fitVerdict || '').trim(),
              fabricBreakdown: String(parsed.fabricBreakdown || '').trim(),
              stylingNotes: notes,
              colorBreakdown: normalizedColors,
              fallbackNotice,
            },
          };
        }
      } catch (fallbackErr: any) {
        console.warn('[Virtual Try-On Fallback] Model attempt failed:', fallbackModel, String(fallbackErr?.message || '').slice(0, 100));
      }
    }
  }

  return { generated: false, retryable: anyRetryable };
}

// =========================================================
// Prompt API 4: Emergency Free OpenAI-Compatible Text API (Pollinations)
// Runs when ALL Gemini keys/models (and optional Groq/OpenRouter) are exhausted
// =========================================================
function buildCompactPollinationsMessages(params: {
  systemContent: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  userContent?: string;
  maxTotalChars?: number;
}): Array<{ role: 'system' | 'user' | 'assistant'; content: string }> {
  const maxTotal = params.maxTotalChars ?? 10000;
  const cleanUser = String(params.userContent || '').replace(/\s+/g, ' ').trim().slice(0, 2800);
  const maxSystem = Math.max(1500, maxTotal - cleanUser.length - 1200);
  const cleanSystem = String(params.systemContent || '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, Math.min(5200, maxSystem));

  let remaining = maxTotal - cleanSystem.length - cleanUser.length;
  const compactHist: Array<{ role: 'user' | 'assistant'; content: string }> = [];

  for (let i = params.history.length - 1; i >= 0 && compactHist.length < 4; i--) {
    const item = params.history[i];
    const txt = String(item?.content || '').replace(/\s+/g, ' ').trim().slice(0, 420);
    if (!txt || txt.length > remaining) continue;
    compactHist.unshift({ role: item.role, content: txt });
    remaining -= txt.length;
  }

  const out: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: cleanSystem },
    ...compactHist,
  ];
  if (cleanUser) {
    out.push({ role: 'user', content: cleanUser });
  }
  return out;
}

export async function runPollinationsTextFallback(_params: {
  systemInstruction: string;
  userMessageContent: string;
  history: Array<{ role: string; text: string }>;
  detectedLanguage?: SupportedLanguage;
}): Promise<{ parsed: any; modelUsed: string } | null> {
  return null;
}

// =========================================================
// Unified Prompt & Chat Multi-API Waterfall
// 1. Gemini (active fast chain with GEMINI_API_KEY)
// 2. Groq -> OpenRouter (via server env keys)
// =========================================================
export async function callAIWithMultiFallback(params: {
  systemInstruction: string;
  userMessageContent: string;
  contents: Array<{ role: 'user' | 'model'; parts: any[] }>;
  history: Array<{ role: string; text: string }>;
  images: ValidatedImageInput[];
  responseSchema: any;
  requestedTier?: string;
  wantsTrendSearch?: boolean;
  requireRecommendedItems?: boolean;
  requireCuratedOptions?: boolean;
  complexity?: 'simple' | 'complex';
  detectedLanguage?: SupportedLanguage;
}): Promise<{
  parsed: any;
  providerUsed: AIProviderId;
  modelUsed: string;
  fallbackUsed: boolean;
  groundingSources: Array<{ title: string; url: string }>;
  lastError: any;
}> {
  const apiKeys = getConfiguredGeminiKeys();
  const hasImage = params.images.length > 0;
  const primaryModel = hasImage ? PROVIDERS_CONFIG.gemini.vision : PROVIDERS_CONFIG.gemini.text;
  const fallbackModels = hasImage ? PROVIDERS_CONFIG.gemini.visionFallback : PROVIDERS_CONFIG.gemini.textFallback;
  const orderedPool =
    params.requestedTier === 'backup_gemini' || params.requestedTier === 'secondary_provider'
      ? [...fallbackModels, primaryModel]
      : [primaryModel, ...fallbackModels];
  const modelsToTry = getOrderedModels(orderedPool);

  let parsed: any = null;
  let lastError: any = null;
  let groundingSources: Array<{ title: string; url: string }> = [];
  let providerUsed: AIProviderId = 'gemini';
  let modelUsed: string = primaryModel;
  let fallbackUsed = false;

  const cleanContents = normalizeGeminiContents(params.contents);

  // Stages 1–3: Gemini Models via generateWithFreeModelFallback (Multi-Key Rotation + Instant 429/503 Failover)
  if (
    apiKeys.length > 0 &&
    (params.requestedTier !== 'secondary_provider' ||
      (!process.env.GROQ_API_KEY?.trim() && !process.env.OPENROUTER_API_KEY?.trim()))
  ) {
    if (!hasImage && params.wantsTrendSearch && !isModelRateLimited(primaryModel)) {
      try {
        const searchPromptSuffix = `\n\nIMPORTANT OUTPUT FORMAT: Return ONLY a single valid JSON object (no markdown fences) matching keys: responseType, formatMode, detectedContext, uiState ({detectedGender, detectedOccasion, detectedLanguage, topicType, defaultSelectedOptionIndex, detectedAgeGroup, detectedSkinTone, detectedSkinType, detectedArea}), intro, followUpQuestion, visualAuditVerdict, recommendedItems (array of {name, badge, whyItWorks, howToUseOrWear, estimatedPricePkr, whereToBuy, searchQuery, mapsQuery, colorHexes}), curatedOptions (array of full outfit objects with optionNumber, optionLabel, title, vibeSummary, outfitCutAndSilhouette, seasonAndFabric, colorAndSkinTone, colorHexes, footwearAndSocks, accessoriesAndHardware, hairStyling, groomingOrMakeup, fragranceLayering, postureAndEtiquette, darziPrecision, estimatedBudgetPkr, whereToBuy, searchQuery, mapsQuery), comparisonTable, photoObservations, groomingTips, wantsReferenceImages, englishOutfitQuery, isSpecificAdvice, specificTopic, top, bottom, footwear, accessories, color, colorHexes, fabricRecommendation, darziTip, estimatedBudgetPkr, marketLocations, category, followUpSuggestions, darziSlipData ({status: "populated" | "empty", outfitTitle, colorHexes, fitPreference, fabricAndQuantity, collarOrNeckline, damanAndPatti, sleevesAndCuffs, bottomCut, tailorNotes, clothCareTip, footwearMatch}).${
          params.requireRecommendedItems
            ? ' Because this is a specific product, skincare, hair, beard, or footwear pairing question, MUST include 3 to 4 real Pakistan-available items in "recommendedItems", keep "curatedOptions" empty [], and set darziSlipData.status="empty".'
            : params.requireCuratedOptions
            ? ' Because the user asked for outfits, NEVER stop at a colon ":" or ask only questions—immediately provide at least 2 complete weather-appropriate outfits (1 Men + 1 Women if gender is neutral) in "curatedOptions" or "intro" bullets.'
            : ''
        }`;
        const searchContents = cleanContents.map((c, idx) =>
          idx === cleanContents.length - 1 ? { ...c, parts: [...c.parts, { text: searchPromptSuffix }] } : c
        );
        const searchFallback = await generateWithFreeModelFallback({
          models: [primaryModel, ...fallbackModels.slice(0, 2)],
          contents: searchContents,
          config: { systemInstruction: params.systemInstruction, tools: [{ googleSearch: {} }] },
          timeoutMs: 18000,
          toolsOnPrimaryOnly: true,
          contextLabel: 'Consult Search',
          validateResult: (resp) => {
            const extracted = extractJsonFromText(resp?.text || '');
            const isClarificationReply =
              extracted?.uiState?.topicType === 'clarification' ||
              (extracted?.responseType === 'chat' &&
                (!Array.isArray(extracted?.curatedOptions) || extracted.curatedOptions.length === 0));
            const hasRequiredItems =
              !params.requireRecommendedItems ||
              isClarificationReply ||
              (Array.isArray(extracted?.recommendedItems) && extracted.recommendedItems.length > 0);
            const extractedCuratedArr =
              extracted?.curatedOptions || extracted?.options || extracted?.outfits || extracted?.looks;
            const hasRequiredCurated =
              !params.requireCuratedOptions ||
              isClarificationReply ||
              (Array.isArray(extractedCuratedArr) && extractedCuratedArr.length > 0);
            return Boolean(extracted && extracted.intro && hasRequiredItems && hasRequiredCurated);
          },
        });
        if (searchFallback.response) {
          const extracted = extractJsonFromText(searchFallback.response.text || '');
          if (extracted && extracted.intro) {
            parsed = extracted;
            const chunks = searchFallback.response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
            groundingSources = chunks
              .filter((c: any) => c?.web?.uri)
              .map((c: any) => ({ title: c.web.title || 'Verified Reference', url: c.web.uri }))
              .slice(0, 5);
            modelUsed = searchFallback.modelUsed;
            fallbackUsed = searchFallback.fallbackUsed;
          }
        } else if (searchFallback.lastError) {
          lastError = searchFallback.lastError;
        }
      } catch (searchErr: any) {
        lastError = searchErr;
      }
    }

    if (!parsed) {
      const consultFallback = await generateWithFreeModelFallback({
        models: modelsToTry,
        contents: cleanContents,
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: params.responseSchema,
        },
        timeoutMs: 28000,
        contextLabel: 'Consult Gemini',
        validateResult: (resp) => {
          const extracted = extractJsonFromText(resp?.text || '');
          return Boolean(extracted && extracted.intro);
        },
      });
      if (consultFallback.response) {
        const extracted = extractJsonFromText(consultFallback.response.text || '');
        if (extracted && extracted.intro) {
          parsed = extracted;
          modelUsed = consultFallback.modelUsed;
          fallbackUsed = consultFallback.fallbackUsed;
        }
      }
      if (!parsed && consultFallback.lastError) {
        lastError = consultFallback.lastError;
      }
    }

    // Guaranteed Non-Schema Gemini Fallback (prevents any 400 schema rejection from failing Gemini)
    if (!parsed) {
      const plainFallback = await generateWithFreeModelFallback({
        models: [primaryModel, ...fallbackModels],
        contents: cleanContents,
        config: {
          systemInstruction: params.systemInstruction,
        },
        timeoutMs: 28000,
        contextLabel: 'Consult Gemini Plain',
        validateResult: (resp) => Boolean(resp?.text && String(resp.text).trim()),
      });
      const rawText = String(plainFallback.response?.text || '').trim();
      if (rawText) {
        const extracted = extractJsonFromText(rawText);
        if (extracted && extracted.intro) {
          parsed = extracted;
        } else {
          const langLabel =
            params.detectedLanguage === 'ur'
              ? 'Urdu'
              : params.detectedLanguage === 'en'
              ? 'English'
              : 'Roman Urdu';
          parsed = {
            responseType: 'chat',
            formatMode: 'chat',
            uiState: {
              detectedGender: null,
              detectedOccasion: null,
              detectedLanguage: langLabel,
              topicType: 'outfit',
              defaultSelectedOptionIndex: 0,
            },
            intro: rawText,
            followUpQuestion: '',
            recommendedItems: [],
            curatedOptions: [],
            groomingTips: [],
            category: 'casual',
            followUpSuggestions: [],
            darziSlipData: { status: 'empty' },
          };
        }
        modelUsed = plainFallback.modelUsed;
        fallbackUsed = true;
      } else if (plainFallback.lastError) {
        lastError = plainFallback.lastError;
      }
    }
  }

  // Stage 4a: Groq Fallback (Llama 3.3 70B / Llama 4 Scout Vision)
  if (!parsed && process.env.GROQ_API_KEY?.trim()) {
    const groqRes = await runGroqConsultFallback({
      systemInstruction: params.systemInstruction,
      userMessageContent: params.userMessageContent,
      history: params.history,
      images: params.images,
      preferFast: params.complexity === 'simple',
    });
    if (groqRes) {
      parsed = groqRes.parsed;
      providerUsed = 'groq';
      modelUsed = groqRes.modelUsed;
      fallbackUsed = true;
    }
  }

  // Stage 4b: Cloudflare Workers AI Text / Vision Structured JSON Fallback
  if (!parsed && getCloudflareCredentials()) {
    try {
      const cfJsonInstruction = `${params.systemInstruction}\n\nIMPORTANT: Output ONLY one valid JSON object matching the PersonaGroomAI schema (keys: responseType, formatMode, detectedContext, uiState, intro, followUpQuestion, recommendedItems, curatedOptions, groomingTips, category, followUpSuggestions, darziSlipData). No markdown code fences.`;
      let cfRaw = '';
      let cfModelUsed: string = PROVIDERS_CONFIG.cloudflare.textPrimary;
      if (hasImage && params.images[0]) {
        const cfVis = await callCloudflareVisionModel({
          systemPrompt: cfJsonInstruction,
          userPrompt: params.userMessageContent,
          image: params.images[0],
          maxTokens: 3200,
          timeoutMs: 16000,
        });
        if (cfVis?.text) {
          cfRaw = cfVis.text;
          cfModelUsed = cfVis.modelUsed;
        }
      } else {
        const recentHistory = params.history
          .slice(-4)
          .map((h) => ({
            role: (h.role === 'bot' || h.role === 'assistant' || h.role === 'model' ? 'assistant' : 'user') as
              | 'assistant'
              | 'user',
            content: String(h.text || '').slice(0, 500),
          }))
          .filter((h) => h.content.trim().length > 0);
        const cfTxt = await callCloudflareTextModel({
          messages: [
            { role: 'system', content: cfJsonInstruction },
            ...recentHistory,
            { role: 'user', content: params.userMessageContent },
          ],
          temperature: 0.25,
          maxTokens: 3200,
          timeoutMs: 15000,
        });
        if (cfTxt?.text) {
          cfRaw = cfTxt.text;
          cfModelUsed = cfTxt.modelUsed;
        }
      }
      if (cfRaw) {
        const extracted = extractJsonFromText(cfRaw);
        if (extracted && extracted.intro) {
          parsed = extracted;
          providerUsed = 'cloudflare';
          modelUsed = cfModelUsed;
          fallbackUsed = true;
        }
      }
    } catch {
      // Proceed to OpenRouter / Pollinations
    }
  }

  // Stage 4c: OpenRouter Free Tier Fallback
  if (!parsed && process.env.OPENROUTER_API_KEY?.trim()) {
    const orRes = await runOpenRouterConsultFallback({
      systemInstruction: params.systemInstruction,
      userMessageContent: params.userMessageContent,
      history: params.history,
      images: params.images,
    });
    if (orRes) {
      parsed = orRes.parsed;
      providerUsed = 'local-fallback';
      modelUsed = orRes.modelUsed;
      fallbackUsed = true;
    }
  }

  return {
    parsed,
    providerUsed,
    modelUsed,
    fallbackUsed,
    groundingSources,
    lastError,
  };
}

// =========================================================
// Universal Zero-Error AI Text/Chat/Voice/Vision Waterfall
// Gemini fast chain -> Groq -> OpenRouter
// =========================================================
export async function generateWithZeroErrorFallback(params: {
  systemInstruction: string;
  history: Array<{ role: string; text?: string; content?: string }>;
  userPrompt?: string;
  images?: ValidatedImageInput[];
  geminiConfig?: Record<string, any>;
  requestedTier?: string;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  timeoutMs?: number;
  toolsOnPrimaryOnly?: boolean;
}): Promise<{
  text: string;
  providerUsed: AIProviderId;
  modelUsed: string;
  fallbackUsed: boolean;
  groundingSources: Array<{ title: string; url: string }>;
  mapsSources: Array<{ title: string; url: string; snippet?: string }>;
  searchQueries: string[];
}> {
  const apiKeys = getConfiguredGeminiKeys();
  const images = params.images || [];
  const hasImages = images.length > 0;
  const primaryModel = hasImages ? PROVIDERS_CONFIG.gemini.vision : PROVIDERS_CONFIG.gemini.text;
  const fallbackModels = hasImages
    ? PROVIDERS_CONFIG.gemini.visionFallback
    : PROVIDERS_CONFIG.gemini.textFallback;
  const orderedPool =
    params.requestedTier === 'backup_gemini' || params.requestedTier === 'secondary_provider'
      ? [...fallbackModels, primaryModel]
      : [primaryModel, ...fallbackModels];
  const modelsToTry = getOrderedModels(orderedPool);

  const normalizedHistory = (params.history || [])
    .map((m) => ({
      role: m.role === 'assistant' || m.role === 'model' || m.role === 'bot' ? ('assistant' as const) : ('user' as const),
      text: String(m.text || m.content || '').trim(),
    }))
    .filter((m) => Boolean(m.text));

  if (params.userPrompt && params.userPrompt.trim()) {
    const last = normalizedHistory[normalizedHistory.length - 1];
    if (!last || last.role !== 'user' || last.text !== params.userPrompt.trim()) {
      normalizedHistory.push({ role: 'user', text: params.userPrompt.trim() });
    }
  }

  const geminiContents = normalizeGeminiContents(
    normalizedHistory.map((m, idx) => {
      if (idx === normalizedHistory.length - 1 && hasImages && m.role === 'user') {
        return {
          role: 'user' as const,
          parts: [
            ...images.map((im) => ({ inlineData: { mimeType: im.mimeType, data: im.base64Data } })),
            { text: m.text || 'Please review my attached outfit photo(s).' },
          ],
        };
      }
      return {
        role: m.role === 'assistant' ? ('model' as const) : ('user' as const),
        parts: [{ text: m.text }],
      };
    })
  );

  // Stages 1–3: Gemini Models via generateWithFreeModelFallback (Multi-Key Rotation + Instant 429/503/Timeout Failover)
  if (
    apiKeys.length > 0 &&
    (params.requestedTier !== 'secondary_provider' ||
      (!process.env.GROQ_API_KEY?.trim() && !process.env.OPENROUTER_API_KEY?.trim()))
  ) {
    const baseCfg = sanitizeGeminiConfig({
      ...(params.geminiConfig || {}),
      ...(params.maxTokens && !params.geminiConfig?.maxOutputTokens
        ? { maxOutputTokens: params.maxTokens }
        : {}),
      systemInstruction: params.systemInstruction,
    });
    const voiceOrChatFallback = await generateWithFreeModelFallback({
      models: modelsToTry,
      contents: geminiContents,
      config: baseCfg,
      timeoutMs: params.timeoutMs ?? 28000,
      toolsOnPrimaryOnly: params.toolsOnPrimaryOnly,
      primaryModelName: primaryModel,
      contextLabel: 'ZeroErrorFallback Gemini',
      validateResult: (resp) => Boolean(resp?.text && resp.text.trim()),
    });
    if (voiceOrChatFallback.response?.text && voiceOrChatFallback.response.text.trim()) {
      const resp = voiceOrChatFallback.response;
      const candidate = resp.candidates?.[0];
      const chunks = candidate?.groundingMetadata?.groundingChunks || [];
      const groundingSources = chunks
        .filter((c: any) => c?.web?.uri)
        .map((c: any) => ({ title: c.web?.title || 'Fashion Reference', url: c.web?.uri || '' }));
      const mapsSources = chunks
        .filter((c: any) => c?.maps?.uri)
        .map((c: any) => ({
          title: c.maps?.title || 'Google Maps Place',
          url: c.maps?.uri || '',
          snippet: c.maps?.placeAnswerSources?.reviewSnippets?.[0]?.text || undefined,
        }));
      return {
        text: resp.text,
        providerUsed: 'gemini',
        modelUsed: voiceOrChatFallback.modelUsed,
        fallbackUsed: voiceOrChatFallback.fallbackUsed,
        groundingSources,
        mapsSources,
        searchQueries: candidate?.groundingMetadata?.webSearchQueries || [],
      };
    }
  }

  const externalMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: any }> = [
    { role: 'system', content: params.systemInstruction },
    ...normalizedHistory.slice(-10).map((m, idx, arr) => {
      if (idx === arr.length - 1 && hasImages && m.role === 'user') {
        return {
          role: m.role,
          content: [
            { type: 'text', text: m.text || 'Please inspect my attached outfit photos.' },
            ...images.map((im) => ({ type: 'image_url', image_url: { url: im.dataUrl } })),
          ],
        };
      }
      return { role: m.role, content: m.text };
    }),
  ];

  // Stage 4a: Groq Fallback (if key configured)
  if (process.env.GROQ_API_KEY?.trim()) {
    const groqModels = hasImages
      ? getOrderedModels([PROVIDERS_CONFIG.groq.vision])
      : getOrderedModels([PROVIDERS_CONFIG.groq.primaryText, PROVIDERS_CONFIG.groq.fastText]);
    for (const gm of groqModels) {
      try {
        const reply = await callGroqChatCompletion({
          model: gm,
          messages: externalMessages,
          temperature: params.temperature ?? 0.45,
          maxTokens: params.maxTokens ?? 3200,
          jsonMode: Boolean(params.jsonMode && !hasImages),
        });
        if (reply && reply.trim()) {
          return {
            text: reply,
            providerUsed: 'groq',
            modelUsed: gm,
            fallbackUsed: true,
            groundingSources: [],
            mapsSources: [],
            searchQueries: [],
          };
        }
      } catch (gErr: any) {
        handleModelError('ZeroErrorFallback Groq', gm, gErr);
      }
    }
  }

  // Stage 4b: OpenRouter Free Fallback (if key configured)
  if (process.env.OPENROUTER_API_KEY?.trim()) {
    const orModels = getOrderedModels([...PROVIDERS_CONFIG.openrouter.models]);
    for (const orm of orModels) {
      try {
        const reply = await callOpenRouterChatCompletion({
          model: orm,
          messages: externalMessages,
          temperature: params.temperature ?? 0.45,
          maxTokens: params.maxTokens ?? 3200,
          jsonMode: Boolean(params.jsonMode && !hasImages),
        });
        if (reply && reply.trim()) {
          return {
            text: reply,
            providerUsed: 'local-fallback',
            modelUsed: orm,
            fallbackUsed: true,
            groundingSources: [],
            mapsSources: [],
            searchQueries: [],
          };
        }
      } catch (orErr: any) {
        handleModelError('ZeroErrorFallback OpenRouter', orm, orErr);
      }
    }
  }

  throw new Error(FRIENDLY_OFFLINE_RETRY_MESSAGE);
}

export function sanitizeGeminiConfig(config?: Record<string, any>): Record<string, any> {
  const clean: Record<string, any> = {};
  if (!config || typeof config !== 'object') return clean;
  for (const [k, v] of Object.entries(config)) {
    if (v === undefined || v === null) continue;
    clean[k] = v;
  }
  const currentMax = Number(clean.maxOutputTokens);
  if (!Number.isFinite(currentMax) || currentMax < 3200) {
    clean.maxOutputTokens = 3200;
  }
  return clean;
}

export function normalizeGeminiContents(
  rawContents: any
): Array<{ role: 'user' | 'model'; parts: any[] }> {
  if (typeof rawContents === 'string') {
    const txt = rawContents.trim();
    return [{ role: 'user', parts: [{ text: txt || 'Hello' }] }];
  }

  if (rawContents && !Array.isArray(rawContents) && Array.isArray(rawContents.parts)) {
    const validParts = rawContents.parts.filter(
      (p: any) =>
        p &&
        ((typeof p.text === 'string' && p.text.trim().length > 0) ||
          (p.inlineData && p.inlineData.mimeType && p.inlineData.data))
    );
    return [
      {
        role: 'user',
        parts: validParts.length > 0 ? validParts : [{ text: 'Hello' }],
      },
    ];
  }

  if (!Array.isArray(rawContents)) {
    return [{ role: 'user', parts: [{ text: 'Hello' }] }];
  }

  const normalized: Array<{ role: 'user' | 'model'; parts: any[] }> = [];
  for (const item of rawContents) {
    if (!item || !Array.isArray(item.parts)) continue;
    const validParts = item.parts.filter(
      (p: any) =>
        p &&
        ((typeof p.text === 'string' && p.text.trim().length > 0) ||
          (p.inlineData && p.inlineData.mimeType && p.inlineData.data))
    );
    if (validParts.length === 0) continue;

    const role: 'user' | 'model' =
      item.role === 'model' || item.role === 'assistant' || item.role === 'bot' ? 'model' : 'user';

    // Gemini conversation must begin with a user turn
    if (normalized.length === 0 && role === 'model') {
      continue;
    }

    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === role) {
      prev.parts.push(...validParts);
    } else {
      normalized.push({ role, parts: [...validParts] });
    }
  }

  if (normalized.length === 0) {
    return [{ role: 'user', parts: [{ text: 'Hello' }] }];
  }

  return normalized;
}

function adaptRequestForOpenWeightModel(contents: any, config: Record<string, any>): { contents: any; config: Record<string, any> } {
  const nextConfig: Record<string, any> = { ...config };
  const sysText = typeof nextConfig.systemInstruction === 'string' ? nextConfig.systemInstruction.trim() : '';
  const expectsJson =
    nextConfig.responseMimeType === 'application/json' || Boolean(nextConfig.responseSchema);

  delete nextConfig.systemInstruction;
  delete nextConfig.responseSchema;
  delete nextConfig.responseMimeType;
  delete nextConfig.tools;
  delete nextConfig.toolConfig;

  const prefixParts: string[] = [];
  if (sysText) prefixParts.push(sysText);
  if (expectsJson) {
    prefixParts.push('IMPORTANT: Respond ONLY with a valid raw JSON object (no markdown fences or extra commentary).');
  }
  const prefixText = prefixParts.join('\n\n');

  let nextContents = contents;
  if (prefixText) {
    if (typeof contents === 'string') {
      nextContents = `${prefixText}\n\n${contents}`;
    } else if (Array.isArray(contents)) {
      nextContents = contents.map((item, idx) => {
        if (idx === contents.length - 1 && item && Array.isArray(item.parts)) {
          return {
            ...item,
            parts: [{ text: `${prefixText}\n\n` }, ...item.parts],
          };
        }
        return item;
      });
    }
  }
  return { contents: nextContents, config: nextConfig };
}

// Resilient Multi-Model Free Gemini API Auto-Fallback Helper
// Chain: gemini-2.5-flash -> gemini-2.5-flash-lite
// Silently catches 429 / 503 / 404 / timeout and immediately retries the next model in the chain.
export async function generateWithFreeModelFallback(params: {
  contents: any;
  config?: Record<string, any>;
  models?: string[];
  timeoutMs?: number;
  toolsOnPrimaryOnly?: boolean;
  primaryModelName?: string;
  contextLabel?: string;
  validateResult?: (response: any) => boolean;
}): Promise<{
  response: any | null;
  modelUsed: string;
  fallbackUsed: boolean;
  lastError: any;
}> {
  const apiKeys = getConfiguredGeminiKeys();
  const defaultPool = [
    PROVIDERS_CONFIG.gemini.text,
    ...PROVIDERS_CONFIG.gemini.textFallback,
  ];
  const modelsToTry = getOrderedModels(
    params.models && params.models.length > 0 ? params.models : defaultPool
  );
  const primaryRef = params.primaryModelName || modelsToTry[0];
  const label = params.contextLabel || 'FreeModelFallback';
  const timeoutMs = params.timeoutMs ?? 25000;
  const normalizedContents = normalizeGeminiContents(params.contents);
  const sanitizedBaseConfig = sanitizeGeminiConfig(params.config);

  let lastError: any = null;

  if (apiKeys.length === 0) {
    return { response: null, modelUsed: primaryRef, fallbackUsed: false, lastError: new Error('No Gemini keys configured') };
  }

  for (let mIdx = 0; mIdx < modelsToTry.length; mIdx++) {
    const modelName = modelsToTry[mIdx];
    for (let kIdx = 0; kIdx < apiKeys.length; kIdx++) {
      const client = createGeminiClient(apiKeys[kIdx]);
      try {
        let reqContents: any = normalizedContents;
        let reqConfig: Record<string, any> = { ...sanitizedBaseConfig };
        if (params.toolsOnPrimaryOnly && modelName !== primaryRef) {
          delete reqConfig.tools;
          delete reqConfig.toolConfig;
        }
        if (/^gemma/i.test(modelName)) {
          const adapted = adaptRequestForOpenWeightModel(reqContents, reqConfig);
          reqContents = adapted.contents;
          reqConfig = adapted.config;
        }

        const response = await withTimeout(
          client.models.generateContent({
            model: modelName,
            contents: reqContents,
            config: reqConfig,
          }),
          timeoutMs,
          `Gemini ${modelName}`
        );

        const ok = params.validateResult
          ? params.validateResult(response)
          : Boolean(response?.text && String(response.text).trim());

        if (ok) {
          setLastSuccessfulModel(modelName);
          recordDualAiProviderCall('gemini', true);
          return {
            response,
            modelUsed: modelName,
            fallbackUsed: mIdx > 0 || kIdx > 0,
            lastError: null,
          };
        }
        recordDualAiProviderCall('gemini', false);
        lastError = new Error(`Empty or invalid response from ${modelName}`);
      } catch (err: any) {
        lastError = err;
        recordDualAiProviderCall('gemini', false);
        const status = err?.status || err?.code;
        const shouldRotateKeyFirst =
          kIdx < apiKeys.length - 1 &&
          (isQuotaOrRateLimitError(err) || status === 503 || status === 404 || isTimeoutError(err));
        if (shouldRotateKeyFirst) {
          continue;
        }
        handleModelError(label, modelName, err);
      }
    }
  }

  return {
    response: null,
    modelUsed: modelsToTry[0] || PROVIDERS_CONFIG.gemini.text,
    fallbackUsed: true,
    lastError,
  };
}

// =========================================================
// Real-Time Word-by-Word Streaming Helper
// Attempt 1: gemini-2.5-flash stream
// Attempt 2: gemini-2.5-flash-lite stream (no 4s cutoff race, no thinkingConfig)
// =========================================================
export async function generateStreamWithFreeModelFallback(params: {
  contents: any;
  config?: Record<string, any>;
  models?: string[];
  totalTimeoutMs?: number;
  toolsOnPrimaryOnly?: boolean;
  primaryModelName?: string;
  contextLabel?: string;
  onChunk: (chunkText: string, meta: { modelUsed: string }) => void;
  abortSignal?: AbortSignal;
}): Promise<{
  fullText: string;
  candidates: any[];
  finishReason?: string;
  modelUsed: string;
  fallbackUsed: boolean;
  lastError: any;
}> {
  const apiKeys = getConfiguredGeminiKeys();
  const defaultPool = [
    PROVIDERS_CONFIG.gemini.text,
    ...PROVIDERS_CONFIG.gemini.textFallback,
  ];
  const modelsToTry = getOrderedModels(
    params.models && params.models.length > 0 ? params.models : defaultPool
  );
  const primaryRef = params.primaryModelName || modelsToTry[0];
  const label = params.contextLabel || 'FreeStreamFallback';
  const totalTimeoutMs = params.totalTimeoutMs ?? 40000;
  const normalizedContents = normalizeGeminiContents(params.contents);
  const sanitizedBaseConfig = sanitizeGeminiConfig(params.config);

  let lastError: any = null;

  if (apiKeys.length === 0) {
    return {
      fullText: '',
      candidates: [],
      modelUsed: primaryRef,
      fallbackUsed: false,
      lastError: new Error('No Gemini keys configured'),
    };
  }

  for (let mIdx = 0; mIdx < modelsToTry.length; mIdx++) {
    const modelName = modelsToTry[mIdx];
    for (let kIdx = 0; kIdx < apiKeys.length; kIdx++) {
      if (params.abortSignal?.aborted) {
        return {
          fullText: '',
          candidates: [],
          modelUsed: modelName,
          fallbackUsed: mIdx > 0 || kIdx > 0,
          lastError: new Error('Client aborted stream'),
        };
      }

      const client = createGeminiClient(apiKeys[kIdx]);
      let gotFirstByte = false;
      let fullText = '';
      let lastCandidates: any[] = [];
      const startedAt = Date.now();

      try {
        let reqContents: any = normalizedContents;
        let reqConfig: Record<string, any> = { ...sanitizedBaseConfig };
        if (params.toolsOnPrimaryOnly && modelName !== primaryRef) {
          delete reqConfig.tools;
          delete reqConfig.toolConfig;
        }
        if (/^gemma/i.test(modelName)) {
          const adapted = adaptRequestForOpenWeightModel(reqContents, reqConfig);
          reqContents = adapted.contents;
          reqConfig = adapted.config;
        }

        const connectTimeoutMs = mIdx < modelsToTry.length - 1 ? 15000 : Math.min(totalTimeoutMs, 35000);
        const streamResp = await withTimeout(
          client.models.generateContentStream({
            model: modelName,
            contents: reqContents,
            config: reqConfig,
          }),
          connectTimeoutMs,
          `Gemini ${modelName} stream open`
        );

        const iterator = streamResp[Symbol.asyncIterator]();
        while (true) {
          if (params.abortSignal?.aborted) break;
          const elapsed = Date.now() - startedAt;
          if (elapsed >= totalTimeoutMs) {
            throw new Error(`Gemini ${modelName} stream exceeded ${totalTimeoutMs}ms`);
          }

          const remainingMs = Math.max(2000, totalTimeoutMs - elapsed);
          const stepTimeoutMs =
            !gotFirstByte && mIdx < modelsToTry.length - 1
              ? Math.min(remainingMs, 15000)
              : remainingMs;
          const nextStep = await withTimeout(
            iterator.next(),
            stepTimeoutMs,
            `Gemini ${modelName} stream chunk`
          );
          if (nextStep.done) break;

          const chunk = nextStep.value;
          if (Array.isArray(chunk?.candidates) && chunk.candidates.length > 0) {
            lastCandidates = chunk.candidates;
          }
          const rawPiece =
            typeof (chunk as any)?.text === 'function'
              ? (chunk as any).text()
              : (chunk as any)?.text || '';
          const chunkText = typeof rawPiece === 'string' ? rawPiece : '';
          if (chunkText) {
            gotFirstByte = true;
            fullText += chunkText;
            params.onChunk(chunkText, { modelUsed: modelName });
          }
        }

        if (fullText.trim()) {
          const finalFinishReason = String(lastCandidates?.[0]?.finishReason || '').trim() || undefined;
          setLastSuccessfulModel(modelName);
          recordDualAiProviderCall('gemini', true);
          return {
            fullText,
            candidates: lastCandidates,
            finishReason: finalFinishReason,
            modelUsed: modelName,
            fallbackUsed: mIdx > 0 || kIdx > 0,
            lastError: null,
          };
        }
        recordDualAiProviderCall('gemini', false);
        lastError = new Error(`Empty stream response from ${modelName}`);
      } catch (err: any) {
        lastError = err;
        recordDualAiProviderCall('gemini', false);
        // If we already streamed partial content to user, return what we have along with finishReason so caller can continue if truncated
        if (gotFirstByte && fullText.trim()) {
          const partialFinishReason = String(lastCandidates?.[0]?.finishReason || '').trim() || 'STREAM_INTERRUPTED';
          return {
            fullText,
            candidates: lastCandidates,
            finishReason: partialFinishReason,
            modelUsed: modelName,
            fallbackUsed: mIdx > 0 || kIdx > 0,
            lastError: null,
          };
        }
        const status = err?.status || err?.code;
        const shouldRotateKeyFirst =
          kIdx < apiKeys.length - 1 &&
          (isQuotaOrRateLimitError(err) || status === 503 || status === 404 || isTimeoutError(err));
        if (shouldRotateKeyFirst) {
          continue;
        }
        handleModelError(label, modelName, err);
      }
    }
  }

  return {
    fullText: '',
    candidates: [],
    modelUsed: modelsToTry[0] || PROVIDERS_CONFIG.gemini.text,
    fallbackUsed: true,
    lastError,
  };
}

export async function generateStreamWithZeroErrorFallback(params: {
  systemInstruction: string;
  history: Array<{ role: string; text?: string; content?: string }>;
  images?: ValidatedImageInput[];
  geminiConfig?: Record<string, any>;
  requestedTier?: string;
  temperature?: number;
  maxTokens?: number;
  toolsOnPrimaryOnly?: boolean;
  onChunk: (chunkText: string, meta: { modelUsed: string }) => void;
  abortSignal?: AbortSignal;
}): Promise<{
  text: string;
  providerUsed: AIProviderId;
  modelUsed: string;
  fallbackUsed: boolean;
  groundingSources: Array<{ title: string; url: string }>;
  mapsSources: Array<{ title: string; url: string; snippet?: string }>;
  searchQueries: string[];
}> {
  const images = params.images || [];
  const hasImages = images.length > 0;
  const primaryModel = hasImages ? PROVIDERS_CONFIG.gemini.vision : PROVIDERS_CONFIG.gemini.text;
  const fallbackModels = hasImages
    ? PROVIDERS_CONFIG.gemini.visionFallback
    : PROVIDERS_CONFIG.gemini.textFallback;
  const orderedPool =
    params.requestedTier === 'backup_gemini'
      ? [...fallbackModels, primaryModel]
      : [primaryModel, ...fallbackModels];
  const modelsToTry = getOrderedModels(orderedPool);

  const normalizedHistory = (params.history || [])
    .map((m) => ({
      role: m.role === 'assistant' || m.role === 'model' || m.role === 'bot' ? ('assistant' as const) : ('user' as const),
      text: String(m.text || m.content || '').trim(),
    }))
    .filter((m) => Boolean(m.text));

  const geminiContents = normalizeGeminiContents(
    normalizedHistory.map((m, idx) => {
      if (idx === normalizedHistory.length - 1 && hasImages && m.role === 'user') {
        return {
          role: 'user' as const,
          parts: [
            ...images.map((im) => ({ inlineData: { mimeType: im.mimeType, data: im.base64Data } })),
            { text: m.text || 'Please review my attached outfit photo(s).' },
          ],
        };
      }
      return {
        role: m.role === 'assistant' ? ('model' as const) : ('user' as const),
        parts: [{ text: m.text }],
      };
    })
  );

  const baseCfg = sanitizeGeminiConfig({
    ...(params.geminiConfig || {}),
    ...(params.maxTokens && !params.geminiConfig?.maxOutputTokens
      ? { maxOutputTokens: params.maxTokens }
      : {}),
    systemInstruction: params.systemInstruction,
  });

  // Attempt 1 & 2: Fast Streaming (gemini-2.5-flash -> gemini-2.5-flash-lite)
  const streamRes = await generateStreamWithFreeModelFallback({
    models: modelsToTry,
    contents: geminiContents,
    config: baseCfg,
    totalTimeoutMs: 40000,
    toolsOnPrimaryOnly: params.toolsOnPrimaryOnly,
    primaryModelName: primaryModel,
    contextLabel: 'StreamChat Gemini',
    onChunk: params.onChunk,
    abortSignal: params.abortSignal,
  });

  if (streamRes.fullText.trim()) {
    const candidate = streamRes.candidates?.[0];
    const chunks = candidate?.groundingMetadata?.groundingChunks || [];
    const groundingSources = chunks
      .filter((c: any) => c?.web?.uri)
      .map((c: any) => ({ title: c.web?.title || 'Fashion Reference', url: c.web?.uri || '' }));
    const mapsSources = chunks
      .filter((c: any) => c?.maps?.uri)
      .map((c: any) => ({
        title: c.maps?.title || 'Google Maps Place',
        url: c.maps?.uri || '',
        snippet: c.maps?.placeAnswerSources?.reviewSnippets?.[0]?.text || undefined,
      }));
    return {
      text: streamRes.fullText,
      providerUsed: 'gemini',
      modelUsed: streamRes.modelUsed,
      fallbackUsed: streamRes.fallbackUsed,
      groundingSources,
      mapsSources,
      searchQueries: candidate?.groundingMetadata?.webSearchQueries || [],
    };
  }

  // Attempt 3: Guaranteed Non-Streaming Gemini Fallback (clean config without tools/thinkingConfig)
  if (!params.abortSignal?.aborted) {
    const nonStreamGemini = await generateWithFreeModelFallback({
      models: [primaryModel, ...fallbackModels],
      contents: geminiContents,
      config: { systemInstruction: params.systemInstruction, maxOutputTokens: 3200 },
      timeoutMs: 30000,
      contextLabel: 'StreamChat Gemini NonStream Fallback',
      validateResult: (resp) => Boolean(resp?.text && String(resp.text).trim()),
    });
    const cleanNonStreamText = String(nonStreamGemini.response?.text || '').trim();
    if (cleanNonStreamText) {
      params.onChunk(cleanNonStreamText, { modelUsed: nonStreamGemini.modelUsed });
      return {
        text: cleanNonStreamText,
        providerUsed: 'gemini',
        modelUsed: nonStreamGemini.modelUsed,
        fallbackUsed: true,
        groundingSources: [],
        mapsSources: [],
        searchQueries: [],
      };
    }
  }

  // Stage 4: External fallback (Groq / OpenRouter / Pollinations) if Gemini completely exhausted
  const nonStreamFallback = await generateWithZeroErrorFallback({
    systemInstruction: params.systemInstruction,
    history: params.history,
    images: params.images,
    geminiConfig: params.geminiConfig,
    requestedTier: 'secondary_provider',
    temperature: params.temperature,
    maxTokens: params.maxTokens,
    timeoutMs: 25000,
  });
  if (nonStreamFallback.text) {
    params.onChunk(nonStreamFallback.text, { modelUsed: nonStreamFallback.modelUsed });
  }
  return nonStreamFallback;
}

// Helper: execute Gemini generateContent with silent ~1.5s retry (up to 2 retries) on transient 429/503/timeout errors
export async function generateGeminiWithRetry(
  ai: GoogleGenAI,
  requestParams: any,
  timeoutMs = 20000,
  retries = 2
) {
  let attempt = 0;
  while (true) {
    try {
      return await withTimeout(ai.models.generateContent(requestParams), timeoutMs, 'Gemini API');
    } catch (err: any) {
      const msg = String(err?.message || err || '');
      const status = err?.status || err?.code;
      const isDailyQuotaExhausted = /PerDay|GenerateRequestsPerDay/i.test(msg);
      const isTransientRetryable =
        !isDailyQuotaExhausted &&
        (status === 429 ||
          status === 500 ||
          status === 502 ||
          status === 503 ||
          status === 504 ||
          msg.includes('429') ||
          msg.includes('503') ||
          isTimeoutError(err) ||
          /temporarily|unavailable|econnreset|econnrefused|enotfound|fetch failed|network|socket|overloaded/i.test(msg));

      if (!isTransientRetryable || attempt >= retries) {
        throw err;
      }
      attempt++;
      const waitMs = 1400 + Math.floor(Math.random() * 250);
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
}

// Response Schema factory so server.ts stays tidy
export function getConsultResponseSchema(options?: {
  requireCuratedOptions?: boolean;
  requireRecommendedItems?: boolean;
  requireComparisonTable?: boolean;
}) {
  const topRequired = ['responseType', 'uiState', 'formatMode', 'intro', 'followUpQuestion', 'category', 'followUpSuggestions'];
  // Keep curatedOptions and recommendedItems optional in topRequired so Gemini can freely return empty array [] when asking clarifying questions
  if (options?.requireComparisonTable) topRequired.push('comparisonTable');

  return {
    type: Type.OBJECT,
    properties: {
      responseType: {
        type: Type.STRING,
        description: 'Strictly one of: "chat", "grooming_audit", "outfit_recommendation"',
      },
      uiState: {
        type: Type.OBJECT,
        description: 'Real-time Agentic UI state metadata detected strictly from this prompt and reply.',
        properties: {
          detectedGender: {
            type: Type.STRING,
            nullable: true,
            description: 'One of "Men", "Women", "Kids", or null if not specified/neutral (e.g. generic skincare).',
          },
          detectedOccasion: {
            type: Type.STRING,
            nullable: true,
            description: 'One of "Casual", "Wedding", "Formal", "Party", "Festive", or null if none.',
          },
          detectedLanguage: {
            type: Type.STRING,
            description: 'Active response language such as "Roman Urdu", "English", "Urdu", "English + Urdu", "Punjabi", "Sindhi", "Pashto", "Balochi", "Saraiki", "Hindko", "Kashmiri", "Brahui", "Shina", "Balti", or "Hindi".',
          },
          topicType: {
            type: Type.STRING,
            description: 'Strictly one of: "outfit" (for outfits, footwear/accessories pairing, photo outfit audits), "grooming" (for skincare, face wash, hair, beard, fragrance), or "clarification".',
          },
          defaultSelectedOptionIndex: {
            type: Type.INTEGER,
            description: 'Always 0 (selects Option 1 by default whenever 4 cards are shown).',
          },
          detectedAgeGroup: {
            type: Type.STRING,
            nullable: true,
            description: 'One of "Teens", "Young Adults", "Professionals", "Mature", or null if not specified.',
          },
          detectedSkinTone: {
            type: Type.STRING,
            nullable: true,
            description: 'One of "fair_cool", "wheatish_medium", "warm_olive", "deep_dusky", or null.',
          },
          detectedSkinType: {
            type: Type.STRING,
            nullable: true,
            description: 'Detected skin type such as "Oily / Acne-Prone", "Oily", "Dry", "Combination", "Sensitive", "Normal", or null.',
          },
          detectedBudgetTier: {
            type: Type.STRING,
            nullable: true,
            description: 'One of "under_5k", "5k_15k", "15k_35k", "luxury_35k", or null.',
          },
          detectedStyleMood: {
            type: Type.STRING,
            nullable: true,
            description: 'One of "traditional", "fusion", "luxury", "minimalist", or null.',
          },
          detectedSeason: {
            type: Type.STRING,
            nullable: true,
            description: 'One of "summer", "winter", "monsoon", "festive", or null.',
          },
          detectedArea: {
            type: Type.STRING,
            nullable: true,
            description: 'City or area name (e.g., "Lahore", "Karachi", "Murree") if stated or known, otherwise null.',
          },
        },
        required: ['detectedLanguage', 'topicType', 'defaultSelectedOptionIndex'],
      },
      formatMode: {
        type: Type.STRING,
        description:
          'Strictly one of: "lookbook_cards", "comparison_table", "grooming_routine", "darzi_slip", "quick_checklist", "visual_audit", "chat"',
      },
      detectedContext: {
        type: Type.OBJECT,
        description: 'Smart inferred or applied user context.',
        properties: {
          gender: { type: Type.STRING },
          ageGroup: { type: Type.STRING },
          occasion: { type: Type.STRING },
          climate: { type: Type.STRING },
          budget: { type: Type.STRING },
          skinType: { type: Type.STRING },
          skinTone: { type: Type.STRING },
          area: { type: Type.STRING },
          modeLabel: { type: Type.STRING },
        },
      },
      intro: {
        type: Type.STRING,
        description:
          'Friendly, warm intro and complete bulleted guidance in short, easy everyday sentences (like a friendly personal stylist—NEVER use Bhai/Behan/Sir/Madam if gender is unknown, and NEVER stop at a trailing colon ":"). NEVER use fashion or medical jargon ("monochromatic", "silhouette", "bespoke", "sartorial", "understated", "exfoliate", "undertone", "aesthetic", "drape", "comedogenic"). Explain why something works in plain everyday words.',
      },
      followUpQuestion: {
        type: Type.STRING,
        description:
          'ALWAYS include 1 friendly, context-accurate next-step offer in the user language and plain words. NEVER claim "aap ke bataye gaye mauqe aur budget ke mutabiq" or "your stated occasion and budget" if the user did NOT mention an occasion or budget—only ask optionally who it is for, occasion, and budget when missing, or offer Darzi Slip / matching steps when already provided.',
      },
      visualAuditVerdict: {
        type: Type.OBJECT,
        description:
          'Populate when user uploads photo(s). Must strictly analyze ONLY what is visibly present in the image (never invent unseen clothes like a white tee if not visible), and provide all four complete sections: (1) detectedProfile, (2) whatWorksGreat, (3) groomingBeardSkincare with PKR prices, (4) outfitUpgradesAndDarzi.',
        properties: {
          detectedProfile: {
            type: Type.OBJECT,
            description: 'Detected person profile from photo: gender ("Men"|"Women"|"Kids"|"Unisex"), ageGroup ("Teens"|"Young Adults"|"Professionals"|"Mature"), and skinTone ("fair_cool"|"wheatish_medium"|"warm_olive"|"deep_dusky").',
            properties: {
              gender: { type: Type.STRING },
              ageGroup: { type: Type.STRING },
              skinTone: { type: Type.STRING },
              skinToneLabel: { type: Type.STRING },
            },
          },
          whatWorksGreat: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exactly 2 concise bullet points highlighting existing flattering elements visible in the photo.',
          },
          clashingOrHoldback: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '1-2 elements holding the look back (or empty array if none).',
          },
          groomingBeardSkincare: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2 to 4 specific, actionable grooming bullets: beard/mustache shaping, hair styling, glasses framing, and 1-2 real Pakistani skincare products with realistic PKR prices.',
          },
          outfitUpgradesAndDarzi: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2 to 3 actionable outfit and tailor bullets: specific color combinations matching the detected skin tone, and clean Darzi tailoring/fit advice.',
          },
          verdictSummary: { type: Type.STRING, description: '1-2 concise sentences summarizing the overall visual impression strictly from what is visible in the photo.' },
          darziBlueprintIfUnstitched: {
            type: Type.STRING,
            description:
              'Unstitched fabric quantity (e.g. "4.5 Meters Cotton" or "3-Piece Suit"), collar/neckline style, daman & patti, sleeves & cuffs, trouser cut, and Fit preference (Slim/Regular/Relaxed). NEVER guess height, weight, or body inches.',
          },
        },
      },
      recommendedItems: {
        type: Type.ARRAY,
        description:
          'Populate 3 to 4 visual product or style cards (or the EXACT count requested by the user, e.g., 5 if they asked for 5) whenever the user asks about skincare (face wash, moisturizer, sunblock, acne), hair/oil/dandruff, beard styles by face shape, perfumes/attar, footwear pairing (shoes for kurta), jewelry/watches, or where to buy products in Pakistan. Leave empty when giving full outfit lookbook cards.',
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING, description: 'Clear real product or style name (e.g., "CeraVe Hydrating Cleanser", "Jenpharm Dermive Sensitive Wash", "Dark Brown Leather Peshawari Chappal", "Short Boxed Beard")' },
            badge: { type: Type.STRING, description: 'Short tag like "Best Overall", "Pakistani Favorite", "Budget Pick", or "Best Match"' },
            whyItWorks: { type: Type.STRING, description: '1-2 simple everyday lines explaining who it suits and why it works' },
            howToUseOrWear: { type: Type.STRING, description: '1 short practical tip on how to use, apply, trim, or wear it' },
            estimatedPricePkr: { type: Type.STRING, description: 'Realistic PKR price range in Pakistan (e.g. "PKR 950 – 1,400")' },
            whereToBuy: { type: Type.STRING, description: 'Trusted Pakistani stores/pharmacies/markets (e.g. "Servaid, D.Watson, Clinix, Imtiaz, Naheed, Daraz")' },
            searchQuery: { type: Type.STRING, description: 'Clean English search term for Google Images (e.g. "CeraVe Hydrating Facial Cleanser bottle")' },
            mapsQuery: { type: Type.STRING, description: 'Clean Google Maps search term for nearby shop (e.g. "Servaid D Watson pharmacy near me" or "Peshawari chappal shoe shop near me")' },
            colorHexes: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'name',
            'badge',
            'whyItWorks',
            'howToUseOrWear',
            'estimatedPricePkr',
            'whereToBuy',
            'searchQuery',
            'mapsQuery',
          ],
        },
      },
      recommendedOutfit: {
        type: Type.OBJECT,
        nullable: true,
        description:
          'Single recommended outfit summary, or null when asking clarifying questions or when full curated options are provided.',
        properties: {
          title: { type: Type.STRING },
          top: { type: Type.STRING },
          bottom: { type: Type.STRING },
          fabric: { type: Type.STRING },
          color: { type: Type.STRING },
          footwear: { type: Type.STRING },
          accessories: { type: Type.STRING },
          darziTip: { type: Type.STRING },
          estimatedBudgetPkr: { type: Type.STRING },
        },
      },
      curatedOptions: {
        type: Type.ARRAY,
        description:
          'Provide 2 to 4 personalized complete outfit choices (or the EXACT count requested) ONLY when sufficient user requirements are known (or a general suggestion was explicitly requested). Return an empty array [] during Requirement Collection Mode (when clarifying details first), bare greetings, off-topic replies, or pure skincare/hair/beard/shoe-pairing Q&A.',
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
            darziPrecision: {
              type: Type.STRING,
              description:
                'Design & stitching guide only (Collar/Neckline, Daman & Patti, Sleeves/Cuffs, Bottom/Trouser Cut, Fit style: Slim/Regular/Relaxed). NEVER guess body inches, height, or weight.',
            },
            estimatedBudgetPkr: { type: Type.STRING },
            smartShoppingTip: { type: Type.STRING },
            whereToBuy: { type: Type.STRING, description: 'Trusted Pakistani brands, malls, or local markets where this outfit can be bought' },
            searchQuery: { type: Type.STRING, description: 'Clean English search query for Google Images photos of this outfit' },
            mapsQuery: { type: Type.STRING, description: 'Clean Google Maps search term for nearby Pakistani stores/markets (e.g. "J. Junaid Jamshed Khaadi store near me")' },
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
            'whereToBuy',
            'searchQuery',
            'mapsQuery',
          ],
        },
      },
      comparisonTable: {
        type: Type.OBJECT,
        description:
          'Populate for multi-day weddings (Mehndi/Barat/Walima) or side-by-side outfit comparisons using simple everyday words.',
        properties: {
          title: { type: Type.STRING },
          headers: { type: Type.ARRAY, items: { type: Type.STRING } },
          rows: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              'Each element is one pipe-delimited row matching headers, e.g. "Mehndi | Lime Green Kurta | Soft Cotton | Handmade Khussa | PKR 11,000"',
          },
        },
        required: ['title', 'headers', 'rows'],
      },
      photoObservations: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Simple, clear notes on each visible clothing or grooming detail from attached photo(s). Empty if no photo.',
      },
      groomingTips: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Short, step-by-step easy grooming or fitting tips for any age.',
      },
      wantsReferenceImages: {
        type: Type.BOOLEAN,
        description: 'True only if user explicitly asks to see outfit/grooming pictures or visual references',
      },
      englishOutfitQuery: {
        type: Type.STRING,
        description: 'Clean 4-7 word English headless garment mockup keywords',
      },
      isSpecificAdvice: {
        type: Type.BOOLEAN,
        description: 'True for non-full-outfit advice (chat or grooming_audit)',
      },
      specificTopic: { type: Type.STRING, description: 'Short, easy-to-read headline for the advice' },
      styleTips: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Optional extra easy styling steps',
      },
      top: {
        type: Type.STRING,
        description: 'Option 1 / Main shirt or kurta style described in simple everyday words.',
      },
      bottom: {
        type: Type.STRING,
        description: 'Option 1 / Main trouser or shalwar fit described in simple everyday words.',
      },
      footwear: {
        type: Type.STRING,
        description: 'Simple shoe choice and matching color.',
      },
      accessories: {
        type: Type.STRING,
        description: 'Watch, belt/jewelry, and simple scent suggestion in plain words.',
      },
      color: {
        type: Type.STRING,
        description: 'Simple explanation of why these colors brighten and match the wearer skin color.',
      },
      colorHexes: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: '3 to 5 HEX codes (#RRGGBB)',
      },
      fabricRecommendation: {
        type: Type.STRING,
        description:
          'Recommended cloth AND approximate unstitched meters needed (e.g., "4.5 Meters Cotton / Wash & Wear" or "3-Piece Unstitched Suit") in plain everyday words.',
      },
      darziTip: {
        type: Type.STRING,
        description:
          'Design & stitching guide (Collar/Neckline, Daman & Patti, Sleeves/Cuffs, Bottom/Trouser Cut, Fit: Slim/Regular/Relaxed). NEVER guess height, weight, or exact body/garment inch numbers—Darzi takes physical Naap in person.',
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
          'ALWAYS provide 3 short, super-simple clickable next-step prompts in the user exact language and everyday words (NO fashion jargon) — e.g., "Make Darzi Slip for Option 1", "Show Cheaper Options Under PKR 8,000", or "Make a Darker Color Version".',
      },
      usedWardrobeItemIds: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Exact string IDs from OWNED DIGITAL WARDROBE INVENTORY used in the looks.',
      },
      darziSlipData: {
        type: Type.OBJECT,
        description:
          'Set status="populated" ONLY when giving a tailored/stitchable clothing outfit recommendation or unstitched photo blueprint; set status="empty" for skincare, hair, beard, greetings, off-topic, or pure footwear/product queries. NEVER guess height, weight, or body inches.',
        properties: {
          status: {
            type: Type.STRING,
            description: 'Strictly "populated" for stitched/unstitched clothing outfits, or "empty" when not applicable.',
          },
          outfitTitle: { type: Type.STRING, description: 'Clear outfit name derived from prompt (e.g., "Black Cotton Shalwar Kameez (Eid)")' },
          color: { type: Type.STRING, description: 'Outfit color & shade guidance (e.g., "Ivory Cream & Deep Emerald Green")' },
          embroideryFinish: { type: Type.STRING, description: 'Embroidery, piping, or finish details (e.g., "Subtle Tonal Tilla on Ban Collar & Patti" or "Clean Minimal Stitching")' },
          colorHexes: { type: Type.ARRAY, items: { type: Type.STRING } },
          fitPreference: { type: Type.STRING, description: 'One of: "Slim", "Regular", "Relaxed"' },
          fabricAndQuantity: { type: Type.STRING, description: 'Exact fabric and Pakistani market meters needed (e.g., "4.5 Meters Soft Cotton", "3-Piece Unstitched Suit: 2.5m Shirt + 2.5m Trouser + 2.5m Dupatta")' },
          collarOrNeckline: { type: Type.STRING, description: 'Collar or neckline style matched to gender & outfit (e.g., "Ban Collar (Stand-Up Collar)", "Boat Neckline with Piping")' },
          damanAndPatti: { type: Type.STRING, description: 'Daman & Placket (Patti) / Gala style (e.g., "Straight Daman • Hidden (Gum) Patti")' },
          sleevesAndCuffs: { type: Type.STRING, description: 'Sleeves & cuffs style (e.g., "Stud Button Cuff", "Open Straight Sleeve", "3/4 Sleeves with Lace Edge")' },
          bottomCut: { type: Type.STRING, description: 'Bottom/trouser cut with zero guessed inch widths (e.g., "Classic Pleated Shalwar", "Straight Trouser", "Flared Sharara")' },
          tailorNotes: { type: Type.STRING, description: 'Simple stitching notes (gum silai, chaak) noting Darzi takes Lambai, Kandha, Chhati & Bazu in person' },
          clothCareTip: { type: Type.STRING, description: 'Cold water pre-shrink or lining care tip for this specific fabric' },
          footwearMatch: { type: Type.STRING, description: 'Recommended matching footwear' },
        },
      },
    },
    required: topRequired,
  };
}
