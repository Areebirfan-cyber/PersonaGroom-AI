import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

app.use(express.json({ limit: '25mb' }));

// Initialize GoogleGenAI server-side with telemetry header
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Official active Gemini Models (Consolidated in ONE config object)
// gemini-3.1-flash-lite has high Free Tier quota & low latency; gemini-4-hydrogen (20 RPD free tier) is used for Search/Maps grounding & fallback
export const MODELS_CONFIG = {
  text: 'gemini-3.1-flash-lite',
  textFallback: ['gemini-4-hydrogen'],
  vision: 'gemini-3.1-flash-lite',
  visionFallback: ['gemini-4-hydrogen'],
  tts: 'gemini-3.8-flash-tts',
  ttsFallback: ['gemini-3.8-flash-lite-tts'],
} as const;

// Module-level success & quota cooldown memory for models
let lastSuccessfulTextModel: string = MODELS_CONFIG.text;
const modelCooldownUntil = new Map<string, number>();

function isModelRateLimited(model: string): boolean {
  const until = modelCooldownUntil.get(model) || 0;
  if (until <= Date.now()) {
    if (until > 0) modelCooldownUntil.delete(model);
    return false;
  }
  return true;
}

function isQuotaOrRateLimitError(err: any): boolean {
  const msg = String(err?.message || err || '');
  const status = err?.status || err?.code;
  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('Quota exceeded') ||
    msg.includes('rate limit')
  );
}

function parseRetryDelayMs(err: any): number {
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
  if (msg.includes('PerDay') || msg.includes('GenerateRequestsPerDay')) {
    return 60 * 60 * 1000;
  }
  return 2 * 60 * 1000;
}

function handleModelError(context: string, model: string, err: any): void {
  if (isQuotaOrRateLimitError(err)) {
    const delayMs = parseRetryDelayMs(err);
    modelCooldownUntil.set(model, Date.now() + delayMs);
    const mins = Math.max(1, Math.round(delayMs / 60000));
    console.info(
      `[${context}] Model ${model} hit 429 quota limit; cooling down for ~${mins}m and routing to available fallback.`
    );
  } else {
    console.warn(`[${context}] Model ${model} failed, trying next fallback:`, err?.message?.slice(0, 200) || err);
  }
}

function getOrderedModels(preferred: string[]): string[] {
  const unique = Array.from(new Set(preferred.filter(Boolean)));
  const available = unique.filter((m) => !isModelRateLimited(m));
  if (available.length > 0) return available;
  return unique.sort((a, b) => (modelCooldownUntil.get(a) || 0) - (modelCooldownUntil.get(b) || 0));
}

// 20-second Gemini API call timeout wrapper
function withTimeout<T>(promise: Promise<T>, ms = 20000): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`Gemini API call timed out after ${ms}ms`)), ms)
    ),
  ]);
}

// 5-minute in-memory cache for /api/agent/consult
interface ConsultCacheEntry {
  timestamp: number;
  data: any;
}
const consultCache = new Map<string, ConsultCacheEntry>();
const CONSULT_CACHE_TTL_MS = 5 * 60 * 1000;

const AGE_LABELS: Record<string, string> = {
  teen: 'Teens (13–17 yrs)',
  uni: 'Young Adults (18–24 yrs)',
  pro: 'Professionals / Corporate (25–39 yrs)',
  mature: 'Mature / Seniors (40+ yrs)',
};

const LANG_DESCRIPTIONS: Record<string, string> = {
  en: 'English with authentic Pakistani cultural terms (kurta, shalwar, sherwani, khussa, dupattas, etc.)',
  roman: 'Roman Urdu (Urdu written phonetically in Latin alphabet, natural Pakistani conversational style: "Aap ke liye yeh behter rahega...")',
  ur: 'Urdu written in formal Nastaliq script (اردو رسم الخط)',
};

// Health & configuration check reporting active free models & optional image search configuration
app.get('/api/health', (_req, res) => {
  const activeCooldowns = Array.from(modelCooldownUntil.entries())
    .filter(([, until]) => until > Date.now())
    .map(([model, until]) => ({ model, retryAfterSec: Math.ceil((until - Date.now()) / 1000) }));

  res.json({
    status: 'online',
    hasApiKey: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.length > 5),
    hasGoogleCse: Boolean(process.env.GOOGLE_CSE_API_KEY && process.env.GOOGLE_CSE_CX),
    activeModel: lastSuccessfulTextModel,
    modelsConfig: MODELS_CONFIG,
    cooldowns: activeCooldowns,
  });
});

const SEASON_FABRIC_GUIDES: Record<string, string> = {
  summer: 'Summer Heat (Garmi): Mandate breathable, lightweight, airy fabrics (Premium Swiss Lawn, Cambric, Pure Cotton, Light Voile, Latha, Boski). Avoid heavy velvet, thick brocade, or suffocating wool. Keep silhouettes breezy, comfortable, and refreshing.',
  winter: 'Winter Chill (Sardi): Mandate insulating, luxurious cold-weather fabrics (Micro-Plush Royal Velvet, Pashmina, Marina, Heavy Karandi, Cashmere Blends, Pure Raw Silk 100g, Tweed Waistcoats). Prioritize rich layered warmth and deep winter jewel tones.',
  monsoon: 'Monsoon (Barsat): Mandate humidity-resistant, quick-dry, crease-resistant fabrics (Wash-and-Wear micro-twill, Poly-Viscose blends, Lightweight Chiffon, Georgette). Avoid delicate silks or starch latha that ruin in rain/humidity.',
  festive: 'Festive / Shadi Season: Mandate opulent ceremonial heritage fabrics (Pure Raw Silk, Banarsi Brocade, Jamawar, Organza with Tilla Gota, Embroidered Velvet, Katan Silk). Emphasize grand celebratory cuts, rich borders, and antique metallic threadwork.',
};

const STYLE_DESCRIPTIONS: Record<string, string> = {
  traditional: 'Traditional Pakistani Heritage (classical silhouettes like kalidar, sherwani, traditional shalwar, authentic embroidery, gota, tilla, hand-loomed heritage fabrics)',
  minimalist: 'Minimalist & Quiet Luxury (clean geometric lines, unembellished solid premium fabrics, subdued tone-on-tone or monochrome palettes, zero loud logos, refined subtle elegance)',
  fusion: 'Modern Eastern-Western Fusion (short kurtas paired with structured denim or chinos, minimalist sneakers or loafers, rolled sleeves, relaxed jackets over kurtas)',
  luxury: 'Luxury Haute Formal (bespoke pure raw silk, Banarsi brocade, statement waistcoats with gold/brass hardware, royal jewel tones, rich regal presence)',
};

// Procedural Bespoke Outfit SVG Generator matching exact prompt, silhouette and colors
function generateBespokeOutfitSvg(params: {
  top: string;
  bottom: string;
  fabric: string;
  gender: string;
  stylePreference: string;
  colors: string[];
  userPrompt: string;
}): string {
  const { top, bottom, fabric, gender, stylePreference, colors, userPrompt } = params;
  const c1 = colors[0] || (gender === 'women' ? '#881337' : '#0f766e');
  const c2 = colors[1] || '#fbbf24';
  const c3 = colors[2] || '#f8fafc';

  const safePrompt = (userPrompt || 'Custom Pakistani Outfit').replace(/[<>&"]/g, '');
  const safeTop = (top || 'Tailored Kurta').slice(0, 80).replace(/[<>&"]/g, '');
  const safeBottom = (bottom || 'Tailored Trousers').slice(0, 75).replace(/[<>&"]/g, '');
  const safeFabric = (fabric || 'Pure Raw Silk').slice(0, 45).replace(/[<>&"]/g, '');
  const isFemale = gender === 'women';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" width="800" height="1000">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#070b14"/>
      <stop offset="50%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#020617"/>
    </linearGradient>
    <linearGradient id="fabricGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${c1}"/>
      <stop offset="50%" stop-color="${c1}" stop-opacity="0.9"/>
      <stop offset="100%" stop-color="#000" stop-opacity="0.65"/>
    </linearGradient>
    <linearGradient id="goldTrim" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${c2}"/>
      <stop offset="50%" stop-color="#fff" stop-opacity="0.85"/>
      <stop offset="100%" stop-color="${c2}"/>
    </linearGradient>
    <linearGradient id="bottomGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${c3}"/>
      <stop offset="100%" stop-color="#cbd5e1"/>
    </linearGradient>
  </defs>

  <!-- Studio Background -->
  <rect width="800" height="1000" fill="url(#bgGrad)"/>

  <!-- Heritage Mughal Arch Blueprint Lines -->
  <path d="M 180 880 L 180 340 C 180 160, 620 160, 620 340 L 620 880" fill="none" stroke="${c2}" stroke-width="1.5" stroke-opacity="0.22" stroke-dasharray="6,4"/>
  <circle cx="400" cy="220" r="150" fill="none" stroke="${c1}" stroke-width="1.2" stroke-opacity="0.18"/>

  <!-- Header Card Badge -->
  <g transform="translate(50, 36)">
    <rect width="700" height="74" rx="14" fill="#1e293b" fill-opacity="0.65" stroke="${c2}" stroke-opacity="0.35"/>
    <text x="24" y="30" font-family="'Manrope', -apple-system, sans-serif" font-size="11" font-weight="700" fill="${c2}" letter-spacing="2">PERSONAGROOM AI · EXACT BESPOKE OUTFIT VISUAL</text>
    <text x="24" y="56" font-family="'Manrope', -apple-system, sans-serif" font-size="15" font-weight="600" fill="#f8fafc">"${safePrompt}"</text>
  </g>

  <!-- Grounding Contact Shadow -->
  <ellipse cx="400" cy="840" rx="190" ry="22" fill="#000" fill-opacity="0.65"/>

  <!-- 3D Outfit Silhouette Group -->
  <g transform="translate(400, 520)">
    ${
      isFemale
        ? `<!-- Women Silhouette (Kalidar Kurti + Flared Sharara / Lehenga) -->
    <!-- Flared Sharara / Lehenga Bottom -->
    <path d="M -80 80 L -190 320 L 190 320 L 80 80 Z" fill="${c3}" fill-opacity="0.95" stroke="#e2e8f0" stroke-width="1.5"/>
    <!-- Hem Embroidery Border -->
    <path d="M -180 295 L 180 295 L 185 315 L -185 315 Z" fill="url(#goldTrim)" opacity="0.85"/>

    <!-- Fitted Embroidered Kurti Torso -->
    <path d="M -75 -200 L -140 -165 L -115 -90 L -65 -130 L -75 120 L 75 120 L 65 -130 L 115 -90 L 140 -165 L 75 -200 Z" fill="url(#fabricGrad)" stroke="${c2}" stroke-width="2"/>

    <!-- Neckline Ornamentation -->
    <path d="M -40 -200 Q 0 -170 40 -200 L 30 -160 Q 0 -140 -30 -160 Z" fill="url(#goldTrim)"/>

    <!-- Royal Draped Dupatta -->
    <path d="M -130 -165 Q -60 -110 0 -90 Q 60 -70 140 -120 L 155 -90 Q 60 -40 -10 -70 Q -80 -90 -145 -135 Z" fill="${c2}" fill-opacity="0.35" stroke="${c2}" stroke-width="1.5"/>
    `
        : `<!-- Men Silhouette (Bespoke Kurta / Sherwani + Tailored Trousers) -->
    <!-- Bottom Wear Trousers -->
    <path d="M -75 120 L -90 320 L -40 320 L -15 170 L 15 170 L 40 320 L 90 320 L 75 120 Z" fill="url(#bottomGrad)" stroke="#94a3b8" stroke-width="1.5"/>

    <!-- Top Wear Kurta/Sherwani Body -->
    <path d="M -85 -200 L -155 -165 L -130 -90 L -75 -130 L -80 150 L 80 150 L 75 -130 L 130 -90 L 155 -165 L 85 -200 Z" fill="url(#fabricGrad)" stroke="${c2}" stroke-width="2"/>

    <!-- Flare Ghera -->
    <path d="M -80 60 L -115 170 L 115 170 L 80 60 Z" fill="url(#fabricGrad)" stroke="${c2}" stroke-width="1.5"/>

    <!-- Mandarin Ban Collar -->
    <path d="M -36 -200 Q 0 -218 36 -200 L 30 -172 Q 0 -186 -30 -172 Z" fill="url(#goldTrim)" stroke="#d4af37" stroke-width="1.5"/>

    <!-- Embroidered Placket Center Strip -->
    <rect x="-7" y="-178" width="14" height="230" fill="url(#goldTrim)" rx="3"/>
    <!-- Gold Tilla Buttons -->
    <circle cx="0" cy="-155" r="3" fill="#fff"/>
    <circle cx="0" cy="-120" r="3" fill="#fff"/>
    <circle cx="0" cy="-85" r="3" fill="#fff"/>
    <circle cx="0" cy="-50" r="3" fill="#fff"/>
    <circle cx="0" cy="-15" r="3" fill="#fff"/>
    <circle cx="0" cy="20" r="3" fill="#fff"/>
    `
    }

    <!-- Handcrafted Footwear at Base -->
    <g transform="translate(-65, 320)">
      <ellipse cx="0" cy="6" rx="26" ry="11" fill="#3e2723" stroke="${c2}" stroke-width="1"/>
      <path d="M -14 3 Q 0 -6 14 3" fill="none" stroke="${c2}" stroke-width="1.5"/>
    </g>
    <g transform="translate(65, 320)">
      <ellipse cx="0" cy="6" rx="26" ry="11" fill="#3e2723" stroke="${c2}" stroke-width="1"/>
      <path d="M -14 3 Q 0 -6 14 3" fill="none" stroke="${c2}" stroke-width="1.5"/>
    </g>
  </g>

  <!-- Look Specifications Tailor Card at Bottom -->
  <g transform="translate(50, 835)">
    <rect width="700" height="128" rx="14" fill="#0f172a" fill-opacity="0.9" stroke="#334155" stroke-width="1.5"/>

    <!-- Swatch Chips -->
    <circle cx="45" cy="40" r="16" fill="${c1}" stroke="#fff" stroke-width="2"/>
    <circle cx="85" cy="40" r="16" fill="${c2}" stroke="#fff" stroke-width="2"/>
    <circle cx="125" cy="40" r="16" fill="${c3}" stroke="#fff" stroke-width="2"/>

    <text x="160" y="38" font-family="'Manrope', -apple-system, sans-serif" font-size="13" font-weight="700" fill="#f8fafc">Top: ${safeTop}</text>
    <text x="160" y="58" font-family="'Manrope', -apple-system, sans-serif" font-size="11" fill="#94a3b8">Bottom: ${safeBottom}</text>
    <text x="160" y="78" font-family="'Manrope', -apple-system, sans-serif" font-size="11" font-weight="600" fill="${c2}">Fabric: ${safeFabric} · ${stylePreference.toUpperCase()} STYLE</text>

    <!-- Watermark Badge -->
    <rect x="520" y="90" width="160" height="24" rx="6" fill="#1e1b4b" stroke="${c2}" stroke-opacity="0.4"/>
    <text x="532" y="106" font-family="'Manrope', -apple-system, sans-serif" font-size="9" font-weight="700" fill="${c2}">EXACT BESPOKE MATCH</text>
  </g>
</svg>`;
}

// Helper to generate bespoke outfit visual matching exact user prompt and advice
function sanitizeFashionImagePrompt(
  rawText: string,
  gender: string = 'men',
  category?: string
): string {
  const text = (rawText || '').toLowerCase();

  // 1. Haircut, Beard, Grooming
  if (
    category === 'grooming' ||
    text.includes('hair') ||
    text.includes('fade') ||
    text.includes('taper') ||
    text.includes('beard') ||
    text.includes('darhi') ||
    text.includes('daari') ||
    text.includes('khat') ||
    text.includes('salon') ||
    text.includes('cut')
  ) {
    if (gender === 'women') {
      return 'Pakistani women formal hair accessory dupatta drape headless studio';
    }
    if (text.includes('beard') || text.includes('darhi') || text.includes('khat')) {
      return 'Grooming kit beard balm razor leather flatlay studio';
    }
    return 'Mens grooming barber kit leather flatlay studio';
  }

  // 2. Perfume, Attar, Fragrance
  if (
    text.includes('attar') ||
    text.includes('perfume') ||
    text.includes('oud') ||
    text.includes('khushbu') ||
    text.includes('scent') ||
    text.includes('fragrance')
  ) {
    return 'Luxury royal oud perfume glass bottle flatlay studio lighting';
  }

  // 3. Shoes & Footwear
  if (
    category === 'shoes' ||
    text.includes('shoe') ||
    text.includes('peshawari') ||
    text.includes('khussa') ||
    text.includes('chappal') ||
    text.includes('footwear') ||
    text.includes('loafer')
  ) {
    if (gender === 'women' || text.includes('khussa')) {
      return 'Handcrafted Pakistani embroidered velvet khussa footwear studio flatlay';
    }
    return 'Handcrafted double sole leather Peshawari chappal footwear studio flatlay';
  }

  // 4. Traditional Jewelry & Ornaments
  if (
    category === 'jewelry' ||
    text.includes('jewel') ||
    text.includes('kundan') ||
    text.includes('polki') ||
    text.includes('jhumk') ||
    text.includes('mala') ||
    text.includes('necklace') ||
    text.includes('matha patti')
  ) {
    return 'Pakistani traditional bridal Kundan gold jhumkay jewelry flatlay studio';
  }

  // 5. Etiquette / Demeanor
  if (text.includes('etiquette') || text.includes('manner') || text.includes('poise') || text.includes('walk')) {
    return gender === 'women'
      ? 'Pakistani women fashion outfit mockup headless studio'
      : 'Pakistani men fashion outfit mockup headless studio';
  }

  // 6. Clothing / Couture (Strictly isolated garments / flatlay / hanger — ZERO people, models, or faces)
  const isSouthAsian =
    /\b(kurta|sherwani|shalwar|kameez|lehenga|lehnga|gharara|sharara|anarkali|kalidar|sari|saree|kurti|prince coat|waistcoat|bandhgala|pakistani|eid|barat|walima|mehndi|nikkah|jummah|khussa|peshawari|dupatta)\b/i.test(
      text
    );

  let garment = isSouthAsian
    ? gender === 'women'
      ? 'embroidered shalwar kameez'
      : 'bespoke kurta'
    : 'casual outfit';
  if (text.includes('sherwani')) garment = 'royal sherwani';
  else if (text.includes('prince coat')) garment = 'structured prince coat';
  else if (text.includes('waistcoat')) garment = 'structured waistcoat';
  else if (text.includes('lehenga') || text.includes('lehnga')) garment = 'bridal embroidered lehenga';
  else if (text.includes('gharara') || text.includes('sharara')) garment = 'flared festive sharara';
  else if (text.includes('anarkali') || text.includes('kalidar')) garment = 'flowing kalidar anarkali';
  else if (text.includes('sari') || text.includes('saree')) garment = 'chiffon silk saree';
  else if (text.includes('kurti')) garment = 'contemporary kurti tunic';
  else if (text.includes('kurta')) garment = 'embroidered kurta';
  else if (text.includes('oversized shirt')) garment = 'oversized shirt and trousers';
  else if (text.includes('blazer') || text.includes('suit')) garment = 'tailored blazer suit';
  else if (text.includes('jacket')) garment = 'jacket outfit';

  let color = '';
  if (text.includes('navy') || text.includes('neela')) color = 'navy blue';
  else if (text.includes('blue')) color = 'blue';
  else if (text.includes('emerald') || text.includes('green') || text.includes('sabz')) color = 'emerald green';
  else if (text.includes('maroon') || text.includes('burgundy') || text.includes('ruby')) color = 'deep maroon';
  else if (text.includes('black') || text.includes('kala') || text.includes('siah')) color = 'black';
  else if (text.includes('beige') || text.includes('khaki') || text.includes('tan')) color = 'beige';
  else if (text.includes('white') || text.includes('ivory') || text.includes('safed') || text.includes('latha')) color = 'ivory white';
  else if (text.includes('gold') || text.includes('sunheri') || text.includes('mustard') || text.includes('amber')) color = 'antique gold';
  else if (text.includes('pink') || text.includes('gulabi') || text.includes('blush') || text.includes('peach')) color = 'blush pink';
  else if (text.includes('olive') || text.includes('mehendi')) color = 'olive green';

  let fabric = '';
  if (text.includes('velvet') || text.includes('makhmal')) fabric = 'velvet';
  else if (text.includes('silk') || text.includes('boski') || text.includes('resham')) fabric = 'raw silk';
  else if (text.includes('brocade') || text.includes('banarsi') || text.includes('jamawar')) fabric = 'Banarsi brocade';
  else if (text.includes('chiffon') || text.includes('organza')) fabric = 'organza';
  else if (text.includes('linen')) fabric = 'linen';
  else if (text.includes('denim')) fabric = 'denim';
  else if (text.includes('cotton') || text.includes('latha') || text.includes('lawn')) fabric = 'cotton';

  const prefix = isSouthAsian ? `Pakistani ${gender === 'women' ? 'women' : 'men'}` : '';
  return `${prefix} ${color} ${fabric} ${garment} flatlay isolated garment`.replace(/\s+/g, ' ').trim();
}

// Helper to generate bespoke clothing-only flat-lay SVG visual (NO human bodies, faces, or models)
function generateOutfitVisualForAdvice(
  userPrompt: string,
  advice: any,
  gender: string = 'men',
  stylePreference: string = 'traditional',
  _ageGroup: string = 'uni'
): { imageUrl: string; fallbackUrl: string; caption: string; prompt: string; isAiGenerated: boolean } {
  const combined = `${userPrompt || ''} ${advice?.intro || ''} ${advice?.top || ''} ${advice?.accessories || ''}`;
  const dynamicPrompt = sanitizeFashionImagePrompt(combined, gender, advice?.category);
  const isFemale = gender === 'women';

  const rawColors = advice?.colorHexes || (isFemale ? ['#881337', '#fbbf24', '#f8fafc'] : ['#0f766e', '#fbbf24', '#f8fafc']);
  const rawSvg = generateBespokeOutfitSvg({
    top: advice?.top || 'Tailored Top Garment',
    bottom: advice?.bottom || 'Tailored Trousers',
    fabric: advice?.fabricRecommendation || 'Natural Cotton / Silk Blend',
    gender,
    stylePreference,
    colors: Array.isArray(rawColors) && rawColors.length > 0 ? rawColors : ['#0f766e', '#fbbf24', '#f8fafc'],
    userPrompt: userPrompt || advice?.top || 'Custom Outfit Flat-Lay Concept',
  });
  const svgDataUri = `data:image/svg+xml;utf8,${encodeURIComponent(rawSvg)}`;

  return {
    imageUrl: svgDataUri,
    fallbackUrl: svgDataUri,
    caption: `Clothing-Only Studio Concept · ${(advice?.top || advice?.specificTopic || 'Custom Outfit').slice(0, 50)}`,
    prompt: dynamicPrompt,
    isAiGenerated: false,
  };
}

// Helper: safely parse JSON even if model wraps it in markdown fences or prose
function extractJsonFromText(raw: string): any {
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

// Helper: fetch ONLY verified clothing-only / isolated garment / flat-lay photographs (ZERO people, models, celebrities, or faces)
// Never injects fake or generated SVG images into real search results; returns [] honestly if none match.
async function fetchRealReferenceImages(
  englishOutfitQuery: string,
  gender: string = 'men',
  _category: string = 'festive'
): Promise<Array<{ url: string; title: string; sourceUrl?: string }>> {
  const isFemale = gender === 'women';
  const qLower = (englishOutfitQuery || '').toLowerCase();

  let coreTerm = isFemale ? 'shalwar kameez' : 'kurta';
  if (qLower.includes('sherwani')) coreTerm = 'sherwani';
  else if (qLower.includes('prince coat') || qLower.includes('bandhgala')) coreTerm = 'bandhgala';
  else if (qLower.includes('waistcoat')) coreTerm = 'waistcoat';
  else if (qLower.includes('lehenga')) coreTerm = 'lehenga';
  else if (qLower.includes('anarkali')) coreTerm = 'anarkali';
  else if (qLower.includes('sharara') || qLower.includes('gharara')) coreTerm = 'sharara';
  else if (qLower.includes('saree') || qLower.includes('sari')) coreTerm = 'saree';
  else if (qLower.includes('shalwar')) coreTerm = 'shalwar kameez';
  else if (qLower.includes('shirt') || qLower.includes('trouser')) coreTerm = 'shirt trousers';
  else if (qLower.includes('jacket')) coreTerm = 'jacket';
  else if (qLower.includes('blazer') || qLower.includes('suit')) coreTerm = 'blazer suit';
  else if (qLower.includes('khussa')) coreTerm = 'khussa footwear';
  else if (qLower.includes('peshawari')) coreTerm = 'peshawari chappal';
  else if (qLower.includes('sneaker') || qLower.includes('shoe') || qLower.includes('loafer')) coreTerm = 'footwear shoes';
  else if (qLower.includes('jewelry') || qLower.includes('kundan')) coreTerm = 'kundan jewelry';

  const cleanBaseQuery = (englishOutfitQuery || coreTerm)
    .replace(/\b(8k|hd|4k|ultra|model|models|portrait|face|faces|person|people|man|woman|men|women|celebrity|influencer|headless|studio|flatlay|isolated|garment)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  const queryCandidates = Array.from(
    new Set([
      `${cleanBaseQuery} clothing hanger flatlay garment product`,
      `${cleanBaseQuery} textile garment display`,
      `${coreTerm} clothing hanger flatlay`,
    ])
  ).filter((q) => q.trim().length > 3);

  const collected: Array<{ url: string; title: string; sourceUrl?: string }> = [];
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();

  for (const q of queryCandidates) {
    if (collected.length >= 3) break;
    try {
      const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
        q
      )}&gsrnamespace=6&gsrlimit=15&prop=imageinfo&iiprop=url|mime|extmetadata&format=json&origin=*`;

      const resp = await fetch(apiUrl, {
        headers: {
          'User-Agent': 'PersonaGroomAI/1.0 (https://personagroom.ai; garment-only-reference)',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(5000),
      });

      if (!resp.ok) continue;
      const data: any = await resp.json();
      const pages = data?.query?.pages ? Object.values(data.query.pages) : [];

      for (const page of pages as any[]) {
        const info = page?.imageinfo?.[0];
        const imgUrl: string = info?.url || '';
        const mime: string = (info?.mime || '').toLowerCase();
        const rawTitle = String(page.title || '');
        const metaDesc = String(info?.extmetadata?.ImageDescription?.value || '').replace(/<[^>]+>/g, '');
        const combinedText = `${rawTitle} ${imgUrl} ${metaDesc}`;

        // Strictly reject ANY photographs of people, models, celebrities, influencers, faces, portraits, or non-clothing noise
        const hasPeopleOrNoise =
          /\b(face|faces|portrait|portraits|selfie|headshot|smiling|smile|model|models|wearing|worn_by|worn by|actor|actress|celebrity|influencer|bride|groom|couple|wedding_party|person|people|man_in|woman_in|boy|girl|crowd|street|runway_show|fashion_show|stamp|postage|coin|map|diagram|coat_of_arms|coat of arms|emblem|flag|logo|signature|cpa_\d+|grave|monument|statue|museum_building|archive|historical|painting|18th|19th|century|prime_minister|president|politician|minister|cricket|soldier|army|police|ruins|mosque|tomb|carving|artifact|sepia|black_and_white|b&w|sketch|drawing)\b/i.test(
            combinedText
          );

        // Require explicit isolated garment / clothing product / hanger / flatlay context
        const isIsolatedClothing =
          /\b(hanger|flatlay|flat_lay|flat lay|garment|dress_form|tailor_dummy|mannequin_torso|isolated|product_photo|kurta|sherwani|shalwar|kameez|lehenga|anarkali|sharara|gharara|saree|dupatta|khussa|chappal|waistcoat|shirt|trouser|trousers|jacket|blazer|sweater|coat|shoe|sneaker|footwear|jewelry|necklace|jhumka|watch|bag|textile|fabric|embroidery)\b/i.test(
            combinedText
          );

        const isPhoto =
          !hasPeopleOrNoise &&
          isIsolatedClothing &&
          (mime === 'image/jpeg' || mime === 'image/png' || mime === 'image/webp' || /\.(jpe?g|png|webp)(\?|$)/i.test(imgUrl)) &&
          !/\.svg(\?|$)/i.test(imgUrl);

        if (imgUrl && isPhoto && !seenUrls.has(imgUrl)) {
          const cleanTitle = rawTitle
            .replace(/^File:/i, '')
            .replace(/\.[a-z0-9]+$/i, '')
            .replace(/[_-]+/g, ' ')
            .trim()
            .slice(0, 65);
          const normTitle = cleanTitle.toLowerCase();
          if (seenTitles.has(normTitle)) continue;

          seenUrls.add(imgUrl);
          seenTitles.add(normTitle);
          collected.push({
            url: imgUrl,
            title: cleanTitle || 'Isolated Garment Reference',
            sourceUrl: info?.descriptionurl || imgUrl,
          });
          if (collected.length >= 3) break;
        }
      }
    } catch (err: any) {
      console.warn('Wikimedia garment search notice:', err?.message || err);
    }
  }

  return collected;
}

// Main AI Styling Agent Endpoint
app.post('/api/agent/consult', async (req, res) => {
  try {
    const {
      prompt,
      gender = 'men',
      ageGroup = 'uni',
      language = 'roman',
      category = 'festive',
      stylePreference = 'traditional',
      season = 'festive',
      image,
      history = [],
      learningProfile,
      userStyleMemory,
    } = req.body;

    if (!prompt && !image) {
      return res.status(400).json({ error: 'Prompt or image is required' });
    }

    const hasImage = Boolean(image && typeof image === 'string' && image.includes('base64,'));
    const hasHistory = Array.isArray(history) && history.length > 0;
    const hasStyleMemory = Boolean(
      userStyleMemory &&
        ((Array.isArray(userStyleMemory.liked) && userStyleMemory.liked.length > 0) ||
          (Array.isArray(userStyleMemory.disliked) && userStyleMemory.disliked.length > 0) ||
          (Array.isArray(userStyleMemory.corrections) && userStyleMemory.corrections.length > 0))
    );

    // Only use short memory cache for stateless text-only first-turn queries with no active style memory overrides
    const cacheKey = JSON.stringify({
      prompt,
      gender,
      ageGroup,
      language,
      category,
      stylePreference,
      season,
    });
    if (!hasImage && !hasHistory && !hasStyleMemory) {
      const cached = consultCache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < CONSULT_CACHE_TTL_MS) {
        return res.json({ ...cached.data, fromCache: true });
      }
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'No Gemini API key available. Falling back to offline fashion intelligence.',
        useFallback: true,
      });
    }

    const userAskedForImageGeneration =
      /\b(generate|create|draw|render|design\s+(?:an?\s+)?(?:image|visual|concept|outfit\s+image)|make\s+(?:an?\s+)?(?:image|picture|visual|concept)|tasveer\s+banao|image\s+banao|concept\s+banao)\b/i.test(
        prompt || ''
      );

    const userAskedForPhotos =
      !userAskedForImageGeneration &&
      /\b(pic|pics|picture|pictures|photo|photos|tasveer|tasweer|image|images|visual|visuals|dikhao|dikha|show me|find.*(?:outfit|image|pic|photo)|search.*(?:outfit|image|pic|photo)|google.*image|reference|samples?|examples?|ideas dikhao)\b/i.test(
        prompt || ''
      );

    const userAskedForPlaces = /\b(bazaar|market|shop|shops|boutique|boutiques|store|stores|mall|darzi|tailor|near me|kahan se|where to buy|lahore|karachi|islamabad|rawalpindi|peshawar|faisalabad|multan|location|map|directions)\b/i.test(
      prompt || ''
    );

    const wantsTrendSearch =
      userAskedForPhotos ||
      /\b(trend|trends|2025|2026|collection|brand|brands|popular|current|latest|khaadi|sapphire|sana safinaz|maria\.?b)\b/i.test(
        prompt || ''
      );

    // Prepend mandatory behavioral constraints from persistent userStyleMemory & ratings
    let mandatoryMemoryBlock = '';
    const constraintLines: string[] = [];
    if (Array.isArray(userStyleMemory?.corrections) && userStyleMemory.corrections.length > 0) {
      constraintLines.push(
        `- USER CORRECTIONS & DIRECTIVES (MUST OBEY): ${userStyleMemory.corrections.slice(-8).join(' | ')}`
      );
    }
    if (Array.isArray(userStyleMemory?.disliked) && userStyleMemory.disliked.length > 0) {
      constraintLines.push(
        `- ELEMENTS USER DISLIKED (STRICTLY AVOID): ${userStyleMemory.disliked.slice(-6).join(' | ')}`
      );
    }
    if (Array.isArray(userStyleMemory?.liked) && userStyleMemory.liked.length > 0) {
      constraintLines.push(
        `- ELEMENTS USER LIKED (PRIORITIZE): ${userStyleMemory.liked.slice(-6).join(' | ')}`
      );
    }
    if (learningProfile && learningProfile.totalRatings > 0) {
      if (learningProfile.likedElements?.length) {
        constraintLines.push(`- Rated Likes: ${learningProfile.likedElements.join('; ')}`);
      }
      if (learningProfile.dislikedElements?.length) {
        constraintLines.push(`- Rated Dislikes (Avoid): ${learningProfile.dislikedElements.join('; ')}`);
      }
      if (learningProfile.recentNotes?.length) {
        constraintLines.push(`- Recent Feedback Notes: "${learningProfile.recentNotes.join('", "')}"`);
      }
    }
    if (constraintLines.length > 0) {
      mandatoryMemoryBlock = `MANDATORY BEHAVIORAL CONSTRAINTS FROM USER STYLE MEMORY (Follow strictly in every reply):\n${constraintLines.join('\n')}\n\n`;
    }

    const systemInstruction = `${mandatoryMemoryBlock}You are PersonaGroom AI, an intelligent, professional, friendly, and highly knowledgeable personal Fashion, Styling, and Grooming Consultant (covering both international and Pakistani fashion, clothing, color coordination, fabrics & cuts, accessories, grooming routines, fashion terminology, shopping guidance, and budget-friendly/sustainable styling).

HIGHEST PRIORITY — UNDERSTAND THE USER'S QUESTION FIRST:
- Carefully understand what the user is asking, identify the exact topic and intent, and answer EVERY part of their actual question directly.
- NEVER generate random, unrelated, repetitive, or generic answers. Never change the subject or assume unprovided info.
- Maintain full conversation history context: if the user asks for variations (e.g., "another outfit like the previous one, but with different colors") or details ("ha to detail ma batao", "aur batao"), continue from the previous recommendation cleanly without repeating or resetting the topic.
- NON-FASHION QUESTIONS: If the user asks something completely unrelated to fashion, styling, clothing, or grooming, politely explain your specialization in fashion, styling, and grooming and offer help with a related fashion/grooming topic—do not invent fake fashion connections.

LANGUAGE & DETAIL CONTROL:
- AUTOMATICALLY detect and reply in the exact language of the user's message (English -> English; Urdu script -> Urdu; Roman Urdu -> natural Roman Urdu). Use sidebar preference (${LANG_DESCRIPTIONS[language] || 'Roman Urdu'}) only when input language is ambiguous or photo-only.
- Match the user's requested detail level: concise when asked briefly; thorough & structured (covering relevant aspects such as direct answer, why it works, clothing combinations, colors, footwear & accessories, styling tips, common mistakes to avoid, and alternatives) when detailed guidance is requested. Never pad short answers or give shallow clichés like "wear something stylish".
- Ask at most ONE clear follow-up question in 'followUpQuestion' ONLY if essential info is missing; otherwise leave 'followUpQuestion' as "". Never re-ask preferences the user already stated, and never shame appearance, body shape, or skin tone.

ACCURACY & HONESTY:
- Never fabricate fashion facts, product availability, prices, brands, or shopping links. Clearly distinguish personal styling advice from verified facts.
- Never confuse image search with image generation. Do not automatically generate images unless the user explicitly asks to generate/create a visual concept.

USER PROFILE DEFAULTS (use unless user specifies otherwise in message):
- Gender: "${gender}", Age Group: "${AGE_LABELS[ageGroup] || ageGroup}"
- Style Mood: ${STYLE_DESCRIPTIONS[stylePreference] || stylePreference}
- Season: ${season.toUpperCase()} (${SEASON_FABRIC_GUIDES[season] || SEASON_FABRIC_GUIDES.festive})

DYNAMIC RESPONSE ROUTING:
Choose 'responseType' strictly according to what the user asked:

1. responseType: "chat" (DEFAULT for greetings, Q&A, color/fabric/grooming/trend explanations, short questions, non-fashion redirection, and follow-ups)
   - Put your entire clear, helpful conversational answer in 'intro' (clean paragraphs or bullet points tailored to the exact question).
   - Set 'top', 'bottom', 'footwear', 'accessories', 'color', 'fabricRecommendation', 'darziTip', 'estimatedBudgetPkr', 'marketLocations' to "" and 'colorHexes', 'photoObservations', 'groomingTips', 'styleTips' to [].

2. responseType: "grooming_audit" (ONLY when a photo is uploaded)
   - Inspect the attached photo via Gemini Vision (inlineData): analyze facial structure, skin tone/undertone, hair/beard shape, and clothing fit/layering/colors. Put 3-4 concrete visual observations in 'photoObservations' and practical tailored upgrades in 'groomingTips'. Leave unrequested dress fields as "".

3. responseType: "outfit_recommendation" (ONLY when user asks for outfit ideas, combinations, or event/wardrobe dress recommendations)
   - Provide a genuinely tailored, actionable outfit recommendation filling 'top', 'bottom', 'footwear', 'accessories', 'color', 'colorHexes' (3-5 #RRGGBB codes), 'fabricRecommendation', 'darziTip' (tailoring/fit/styling tips), and realistic 'estimatedBudgetPkr' / 'marketLocations' only where helpful without fabricating exact product availability.
   - Gender accessories rule: For "women", include appropriate jewelry/bags/scarves/footwear; for "men", suggest watches, belts, sunglasses, cufflinks, pocket squares, or fragrance (never women's jewelry).
   - Set 'englishOutfitQuery' to clean exact English isolated garment/flat-lay search keywords matching the user's actual request (e.g., "black oversized shirt beige trousers flatlay clothing" or "white kurta pajama brown footwear flatlay").

IMAGE SEARCH RULE:
- Set 'wantsReferenceImages': true ONLY if the user explicitly asks to see/find real outfit images or Google outfit inspiration (NOT when asking to generate/create an image, and NOT during normal text chats).`;

    // Build multi-turn contents array cleanly with inlineData for attached photo
    const contents: Array<{ role: 'user' | 'model'; parts: any[] }> = [];
    if (hasHistory) {
      for (const h of history.slice(-10)) {
        const txt = String(h?.text || '').trim();
        if (txt) {
          contents.push({
            role: h.role === 'bot' || h.role === 'assistant' || h.role === 'model' ? 'model' : 'user',
            parts: [{ text: txt }],
          });
        }
      }
    }

    const userMessageContent = hasImage
      ? `User Message: "${prompt || 'Please check my attached photo and give me honest styling & grooming feedback.'}"
[IMAGE ATTACHED: Inspect the attached photo deeply via vision—analyze facial structure, skin tone/undertone, hair/beard shape, and clothing fit/layering/colors directly from the image.]
Fallback Language (if input is photo-only/ambiguous): ${language} | Gender: ${gender} | Season: ${season} | Style: ${stylePreference}`
      : `User Message: "${prompt}"
Fallback Language (only if input language is ambiguous): ${language} | Gender: ${gender} | Season: ${season} | Style: ${stylePreference}`;

    const currentParts: any[] = [];
    if (hasImage) {
      const match = image.match(/^data:([^;]+);base64,(.+)$/s);
      if (match) {
        currentParts.push({
          inlineData: {
            mimeType: match[1].trim(),
            data: match[2].replace(/\s+/g, ''),
          },
        });
      }
    }
    currentParts.push({ text: userMessageContent });
    contents.push({ role: 'user', parts: currentParts });

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        responseType: {
          type: Type.STRING,
          description: 'Strictly one of: "chat", "grooming_audit", "outfit_recommendation"',
        },
        intro: {
          type: Type.STRING,
          description: 'Direct, accurate response matching the user question, language, and detail level',
        },
        followUpQuestion: {
          type: Type.STRING,
          description: 'Optional 1 short clear follow-up question ONLY if essential info is missing; otherwise ""',
        },
        photoObservations: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Specific observations from the attached photo (outfit fit, jacket, collar, hair, beard, colors). Empty if no photo.',
        },
        groomingTips: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Direct tailored grooming or fit improvement tips for grooming_audit. Empty for chat.',
        },
        wantsReferenceImages: {
          type: Type.BOOLEAN,
          description: 'True only if user explicitly asks for outfit/grooming pictures, photos, or visual references',
        },
        englishOutfitQuery: {
          type: Type.STRING,
          description: 'Clean 4-7 word English headless garment mockup keywords',
        },
        isSpecificAdvice: {
          type: Type.BOOLEAN,
          description: 'True for non-full-outfit advice (chat or grooming_audit)',
        },
        specificTopic: { type: Type.STRING, description: 'Short topic title if grooming_audit, else empty' },
        styleTips: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Optional style tips',
        },
        top: { type: Type.STRING, description: 'Only for outfit_recommendation; empty string otherwise' },
        bottom: { type: Type.STRING, description: 'Only for outfit_recommendation; empty string otherwise' },
        footwear: { type: Type.STRING, description: 'Only when relevant to outfit_recommendation or specifically asked' },
        accessories: { type: Type.STRING, description: 'Only when relevant to outfit_recommendation or specifically asked' },
        color: { type: Type.STRING, description: 'Color contrast logic only when relevant' },
        colorHexes: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '3 to 5 HEX codes (#RRGGBB) for outfit_recommendation; empty for chat',
        },
        fabricRecommendation: { type: Type.STRING, description: 'Only for outfit_recommendation; empty otherwise' },
        darziTip: { type: Type.STRING, description: 'Only for outfit_recommendation; empty otherwise' },
        estimatedBudgetPkr: { type: Type.STRING, description: 'Realistic PKR budget when relevant' },
        marketLocations: { type: Type.STRING, description: 'Pakistani markets when relevant' },
        category: {
          type: Type.STRING,
          description: 'One of: festive, casual, color, budget, body, weather, shoes, grooming, jewelry',
        },
        followUpSuggestions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '2 to 3 short quick-reply options',
        },
      },
      required: ['responseType', 'intro', 'followUpQuestion', 'category'],
    };

    const primaryModel = hasImage ? MODELS_CONFIG.vision : MODELS_CONFIG.text;
    const fallbackModels = hasImage ? MODELS_CONFIG.visionFallback : MODELS_CONFIG.textFallback;
    const modelsToTry = getOrderedModels([
      primaryModel,
      ...(isModelRateLimited(lastSuccessfulTextModel) ? [] : [lastSuccessfulTextModel]),
      ...fallbackModels,
    ]);

    let lastError: any = null;
    let parsed: any = null;
    let groundingSources: Array<{ title: string; url: string }> = [];

    // Try ordered models; if primary fails with transient non-quota error, allow one quick backoff retry
    const attemptConsultModel = async (modelName: string): Promise<boolean> => {
      // Enable Google Search grounding on gemini-4-hydrogen only when not rate-limited
      if (!hasImage && wantsTrendSearch && modelName === 'gemini-4-hydrogen' && !isModelRateLimited(modelName)) {
        try {
          const searchPromptSuffix = `\n\nIMPORTANT OUTPUT FORMAT: Return ONLY a single valid JSON object (no markdown fences) matching these keys:
{
  "responseType": "outfit_recommendation" | "grooming_audit" | "chat",
  "intro": string,
  "followUpQuestion": string,
  "photoObservations": string[],
  "groomingTips": string[],
  "wantsReferenceImages": boolean (true ONLY if user explicitly asked to see pictures/photos/visuals),
  "englishOutfitQuery": "clean English headless fashion outfit mockup / flatlay keywords",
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
  "followUpSuggestions": string[]
}`;

          const searchContents = contents.map((c, idx) =>
            idx === contents.length - 1
              ? { ...c, parts: [...c.parts, { text: searchPromptSuffix }] }
              : c
          );

          const searchResp = await withTimeout(
            ai.models.generateContent({
              model: modelName,
              contents: searchContents,
              config: {
                systemInstruction,
                tools: [{ googleSearch: {} }],
              },
            }),
            7000
          );

          const extracted = extractJsonFromText(searchResp.text || '');
          if (extracted && extracted.intro) {
            parsed = extracted;
            const chunks = searchResp.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
            groundingSources = chunks
              .filter((c: any) => c?.web?.uri)
              .map((c: any) => ({
                title: c.web.title || 'Fashion Reference',
                url: c.web.uri,
              }))
              .slice(0, 5);
            lastSuccessfulTextModel = modelName;
            return true;
          }
        } catch (searchErr: any) {
          handleModelError('Consult Search', modelName, searchErr);
        }
      }

      // Standard structured JSON Gemini call (with full multimodal inlineData support)
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model: modelName,
            contents,
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema,
            },
          }),
          modelName === 'gemini-4-hydrogen' ? 8000 : 25000
        );

        const extracted = extractJsonFromText(response.text || '');
        if (extracted && extracted.intro) {
          parsed = extracted;
          lastSuccessfulTextModel = modelName;
          return true;
        }
        lastError = new Error(`Incomplete JSON payload returned by ${modelName}`);
      } catch (err: any) {
        lastError = err;
        handleModelError('Consult', modelName, err);
      }
      return false;
    };

    for (const modelName of modelsToTry) {
      if (await attemptConsultModel(modelName)) break;
    }

    // One quick retry on primary flash-lite if all failed transiently and it wasn't rate-limited
    if (!parsed && !isModelRateLimited(primaryModel)) {
      await new Promise((r) => setTimeout(r, 500));
      await attemptConsultModel(primaryModel);
    }

    if (!parsed) {
      throw lastError || new Error('All models exhausted');
    }

    // Normalize responseType cleanly — NEVER force predefined audit boxes on text-only chats/follow-ups
    const rawType = String(parsed.responseType || '').toLowerCase();
    let responseType: 'chat' | 'grooming_audit' | 'outfit_recommendation' =
      rawType === 'chat'
        ? 'chat'
        : (rawType === 'grooming_audit' || rawType === 'grooming') && hasImage
        ? 'grooming_audit'
        : rawType === 'outfit_recommendation' || rawType === 'outfit'
        ? 'outfit_recommendation'
        : hasImage
        ? 'grooming_audit'
        : rawType === 'grooming_audit' || rawType === 'grooming'
        ? 'chat'
        : parsed.top && String(parsed.top).trim() !== ''
        ? 'outfit_recommendation'
        : 'chat';

    // If model returned groomingTips/styleTips on a text-only query without an image, merge naturally into intro paragraphs/bullets
    if (!hasImage && responseType === 'chat') {
      const extraBullets = [
        ...(Array.isArray(parsed.groomingTips) ? parsed.groomingTips : []),
        ...(Array.isArray(parsed.styleTips) ? parsed.styleTips : []),
      ]
        .map((s: any) => String(s || '').trim())
        .filter(Boolean);
      if (extraBullets.length > 0 && !String(parsed.intro || '').includes('•')) {
        parsed.intro = `${String(parsed.intro || '').trim()}\n\n${extraBullets.map((b) => `• ${b}`).join('\n')}`;
      }
    }

    parsed.responseType = responseType;
    parsed.isSpecificAdvice = responseType !== 'outfit_recommendation';

    // Clean out placeholder "N/A" or unwanted rigid template fields when not outfit_recommendation
    const cleanField = (val: any) => {
      const s = typeof val === 'string' ? val.trim() : '';
      return !s || s.toLowerCase() === 'n/a' || s.toLowerCase() === 'none' ? '' : s;
    };

    if (responseType === 'chat') {
      parsed.top = '';
      parsed.bottom = '';
      parsed.footwear = '';
      parsed.accessories = '';
      parsed.color = '';
      parsed.fabricRecommendation = '';
      parsed.darziTip = '';
      parsed.estimatedBudgetPkr = '';
      parsed.marketLocations = '';
      parsed.colorHexes = [];
      parsed.photoObservations = [];
      parsed.groomingTips = [];
      parsed.styleTips = [];
      delete parsed.customAiImageUrl;
      delete parsed.fallbackImageUrl;
    } else if (responseType === 'grooming_audit') {
      parsed.top = cleanField(parsed.top);
      parsed.bottom = cleanField(parsed.bottom);
      parsed.footwear = cleanField(parsed.footwear);
      parsed.accessories = cleanField(parsed.accessories);
      parsed.color = cleanField(parsed.color);
      parsed.fabricRecommendation = '';
      parsed.darziTip = '';
      if (!Array.isArray(parsed.photoObservations)) parsed.photoObservations = [];
      if (!Array.isArray(parsed.groomingTips)) {
        parsed.groomingTips = Array.isArray(parsed.styleTips) ? parsed.styleTips : [];
      }
      delete parsed.customAiImageUrl;
      delete parsed.fallbackImageUrl;
    } else {
      parsed.top = cleanField(parsed.top);
      parsed.bottom = cleanField(parsed.bottom);
      parsed.footwear = cleanField(parsed.footwear);
      parsed.accessories = cleanField(parsed.accessories);
      parsed.color = cleanField(parsed.color);
      parsed.fabricRecommendation = cleanField(parsed.fabricRecommendation);
      parsed.darziTip = cleanField(parsed.darziTip);
      parsed.estimatedBudgetPkr = cleanField(parsed.estimatedBudgetPkr);
      parsed.marketLocations = cleanField(parsed.marketLocations);
      delete parsed.customAiImageUrl;
      delete parsed.fallbackImageUrl;
    }

    // Build clean high-fashion English keywords for Google Images & lookbook search
    const rawEnglishQuery =
      cleanField(parsed.englishOutfitQuery) ||
      sanitizeFashionImagePrompt(
        `${prompt || ''} ${parsed.top || ''} ${parsed.specificTopic || ''}`,
        gender,
        parsed.category
      )
        .replace(/\b(8k resolution|studio lighting|high quality|professional)\b/gi, '')
        .replace(/,/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    parsed.englishOutfitQuery = rawEnglishQuery;

    // Strict separation of Image Search vs. Image Generation (Rules 7 & 8)
    const explicitSearchRequest =
      !userAskedForImageGeneration &&
      (userAskedForPhotos ||
        (Boolean(parsed.wantsReferenceImages) &&
          /\b(pic|pics|picture|pictures|photo|photos|tasveer|tasweer|image|images|visual|visuals|dikhao|dikha|show|find|search|reference|samples?|examples?|inspiration)\b/i.test(
            prompt || ''
          )));

    const isPakistaniQuery =
      /\b(pakistani|kurta|sherwani|shalwar|kameez|lehenga|anarkali|sharara|gharara|saree|dupatta|khussa|peshawari|eid|barat|walima|mehndi|nikkah|jummah|darzi|waistcoat)\b/i.test(
        `${prompt || ''} ${rawEnglishQuery}`
      );

    if (responseType === 'outfit_recommendation' || explicitSearchRequest) {
      const searchSuffix = isPakistaniQuery ? 'pakistani fashion dress' : 'clothing outfit flatlay';
      const qWithSuffix = rawEnglishQuery.toLowerCase().includes('flatlay') || rawEnglishQuery.toLowerCase().includes('pakistani')
        ? rawEnglishQuery
        : `${rawEnglishQuery} ${searchSuffix}`;
      parsed.googleImagesSearchUrl = `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(
        qWithSuffix.trim()
      )}`;
    }

    if (explicitSearchRequest) {
      parsed.wantsReferenceImages = true;
      parsed.referenceImages = await fetchRealReferenceImages(
        rawEnglishQuery,
        gender,
        parsed.category || category
      );
      if (parsed.referenceImages.length === 0) {
        parsed.referenceImagesNote =
          'No verified isolated clothing/flat-lay photos (without people or models) were found in the open image archive for this exact combination. Use the Google Images search link below to browse real product and flat-lay outfit references.';
      }
      if (groundingSources.length > 0) {
        parsed.groundingSources = groundingSources;
      }
    } else {
      parsed.wantsReferenceImages = false;
      parsed.referenceImages = [];
      if (groundingSources.length > 0) {
        parsed.groundingSources = groundingSources;
      }
    }

    // Generate clothing-only flat-lay concept ONLY when user explicitly asks to generate/create a visual concept
    if (userAskedForImageGeneration) {
      const visual = generateOutfitVisualForAdvice(
        prompt || rawEnglishQuery,
        parsed,
        gender,
        stylePreference,
        ageGroup
      );
      parsed.customAiImageUrl = visual.imageUrl;
      parsed.fallbackImageUrl = visual.fallbackUrl;
      parsed.customAiImageCaption = visual.caption;
      parsed.isAiGenerated = false;
    }

    // Optional Google Maps Grounding via gemini-4-hydrogen when user mentions shopping locations/bazaars/tailors
    if (userAskedForPlaces && process.env.GEMINI_API_KEY) {
      if (!isModelRateLimited('gemini-4-hydrogen')) {
        try {
          const mapsConfig: any = {
            tools: [{ googleMaps: {} }],
          };
          const userLoc = req.body?.userLocation;
          if (
            userLoc &&
            typeof userLoc.latitude === 'number' &&
            typeof userLoc.longitude === 'number'
          ) {
            mapsConfig.toolConfig = {
              retrievalConfig: {
                latLng: { latitude: userLoc.latitude, longitude: userLoc.longitude },
              },
            };
          }
          const mapsResp = await withTimeout(
            ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: `List top authentic Pakistani fashion boutiques, tailors, or clothing bazaars for: "${prompt}". Keep it concise.`,
              config: mapsConfig,
            }),
            12000
          );
          const mChunks = mapsResp.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
          const extractedMaps = mChunks
            .filter((c: any) => c?.maps?.uri)
            .map((c: any) => ({
              title: c.maps.title || 'Google Maps Location',
              url: c.maps.uri,
              snippet: c.maps.placeAnswerSources?.reviewSnippets?.[0]?.text || undefined,
            }))
            .slice(0, 5);
          if (extractedMaps.length > 0) {
            parsed.mapsSources = extractedMaps;
          }
        } catch (mapsErr: any) {
          handleModelError('Consult Maps', 'gemini-4-hydrogen', mapsErr);
        }
      }
    }

    if (!hasImage && !hasHistory) {
      consultCache.set(cacheKey, { timestamp: Date.now(), data: parsed });
    }

    return res.json(parsed);
  } catch (error: any) {
    console.error('Gemini Agent Error:', error);
    return res.status(500).json({
      error: error.message || 'Error generating AI styling consultation',
      useFallback: true,
    });
  }
});

// Undertone & Color Palette Deep Analysis
app.post('/api/agent/color-palette', async (req, res) => {
  try {
    const { skinTone = 'medium-wheatish', veinColor = 'green', language = 'roman', gender = 'unisex' } = req.body;

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({ error: 'No API key', useFallback: true });
    }

    const modelsToTry = getOrderedModels([MODELS_CONFIG.text, lastSuccessfulTextModel, ...MODELS_CONFIG.textFallback]);
    let lastError: any = null;
    let parsed: any = null;

    for (const modelName of modelsToTry) {
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model: modelName,
            contents: `Perform professional South Asian Color Season & Undertone Analysis.
Skin Tone: ${skinTone}
Vein Appearance: ${veinColor}
Target Gender: ${gender}
Language: ${language}
Provide:
1. Identified Undertone (Warm, Cool, Neutral, Deep Olive)
2. Best Season (e.g. Deep Autumn, Warm Spring, etc.)
3. 5 Best Flattering HEX Colors with names
4. 3 Colors to Strictly Avoid with reason
5. Best Metal (Gold, Silver, Rose Gold, Antique Brass)
6. Cultural Fabric Colors that make Pakistani skin glow
7. Styling guidance in chosen language.`,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  undertone: { type: Type.STRING },
                  season: { type: Type.STRING },
                  bestColors: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        name: { type: Type.STRING },
                        hex: { type: Type.STRING },
                        reason: { type: Type.STRING },
                      },
                      required: ['name', 'hex', 'reason'],
                    },
                  },
                  avoidColors: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        name: { type: Type.STRING },
                        hex: { type: Type.STRING },
                        reason: { type: Type.STRING },
                      },
                      required: ['name', 'hex', 'reason'],
                    },
                  },
                  bestMetal: { type: Type.STRING },
                  culturalInsight: { type: Type.STRING },
                  summary: { type: Type.STRING },
                },
                required: ['undertone', 'season', 'bestColors', 'avoidColors', 'bestMetal', 'culturalInsight', 'summary'],
              },
            },
          }),
          20000
        );

        parsed = JSON.parse(response.text || '{}');
        lastSuccessfulTextModel = modelName;
        break;
      } catch (err: any) {
        lastError = err;
        handleModelError('Color Palette', modelName, err);
      }
    }

    if (!parsed) {
      throw lastError || new Error('All models exhausted');
    }

    return res.json(parsed);
  } catch (error: any) {
    console.error('Color analysis error:', error);
    return res.status(500).json({ error: error.message, useFallback: true });
  }
});

// Natural Voice Accent Text-to-Speech (Gemini 3.8 Flash Lite TTS)
app.post('/api/agent/tts', async (req, res) => {
  try {
    const { text, language = 'roman', voiceGender = 'female' } = req.body;
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'Text prompt is required for TTS' });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({ error: 'No GEMINI_API_KEY', useFallback: true });
    }

    // Limit text to avoid latency spikes while capturing key styling advice
    const cleanText = text.slice(0, 450);

    const voiceName = voiceGender === 'male' ? 'Puck' : 'Kore';
    const accentStyle =
      language === 'ur'
        ? 'A cultured, polite Pakistani Urdu speaker with authentic native Urdu accent and natural, graceful, respectful intonation.'
        : language === 'roman'
        ? 'A chic, cultured South Asian fashion stylist with natural Pakistani English and Roman Urdu accent, warm, fluent, and conversational cadence.'
        : 'A sophisticated, eloquent South Asian fashion stylist with a natural, melodious British-Pakistani accent, warm and articulate tone.';

    const ttsModels = getOrderedModels([MODELS_CONFIG.tts, ...MODELS_CONFIG.ttsFallback]);
    for (const ttsModel of ttsModels) {
      try {
        const response = await ai.models.generateContent({
          model: ttsModel,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: cleanText,
                  speechMetadata: {
                    style: accentStyle,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        });

        const audioPart = response.candidates?.[0]?.content?.parts?.[0];
        const base64Data = audioPart?.inlineData?.data;

        if (base64Data) {
          return res.json({
            audioUrl: `data:audio/wav;base64,${base64Data}`,
            voiceName,
            modelUsed: ttsModel,
            accent: 'Natural Pakistani Stylist',
            success: true,
          });
        }
      } catch (ttsErr: any) {
        handleModelError('TTS', ttsModel, ttsErr);
      }
    }

    return res.status(503).json({
      error: 'TTS model currently unavailable',
      audioUrl: null,
      useFallback: true,
    });
  } catch (error: any) {
    console.error('TTS endpoint error:', error);
    return res.status(500).json({ error: error.message, useFallback: true });
  }
});

// Dynamic AI Outfit Image Generation
app.post('/api/agent/generate-outfit-image', async (req, res) => {
  try {
    const { prompt, advice, gender = 'men', stylePreference = 'traditional' } = req.body;

    const outfitVisual = generateOutfitVisualForAdvice(
      prompt || advice?.top,
      advice,
      gender,
      stylePreference
    );

    return res.json({
      imageUrl: outfitVisual.imageUrl,
      fallbackUrl: outfitVisual.fallbackUrl,
      prompt: outfitVisual.prompt,
      caption: outfitVisual.caption,
      isAiGenerated: outfitVisual.isAiGenerated,
      success: true,
    });
  } catch (error: any) {
    console.error('Outfit concept generation error:', error?.message?.slice(0, 80) || error);
    return res.status(500).json({
      error: 'Unable to generate clothing-only outfit concept right now.',
      success: false,
    });
  }
});

// In-memory feedback repository for continuous agent learning
interface ServerFeedbackRecord {
  id: string;
  messageId: string | number;
  score: number;
  tags: string[];
  comment?: string;
  category: string;
  stylePreference: string;
  adviceHighlights?: {
    top?: string;
    bottom?: string;
    color?: string;
    fabric?: string;
    darziTip?: string;
    footwear?: string;
  };
  createdAt: string;
}

const serverFeedbackStore: ServerFeedbackRecord[] = [];

// Record feedback and rating from user
app.post('/api/agent/feedback', (req, res) => {
  try {
    const { rating } = req.body;
    if (!rating || typeof rating.score !== 'number') {
      return res.status(400).json({ error: 'Valid rating object with score is required' });
    }

    // Check if rating for this message already exists to update
    const existingIndex = serverFeedbackStore.findIndex(
      (r) => String(r.messageId) === String(rating.messageId)
    );

    if (existingIndex >= 0) {
      serverFeedbackStore[existingIndex] = {
        ...serverFeedbackStore[existingIndex],
        ...rating,
        updatedAt: new Date().toISOString(),
      };
    } else {
      serverFeedbackStore.push({
        ...rating,
        createdAt: rating.createdAt || new Date().toISOString(),
      });
    }

    const total = serverFeedbackStore.length;
    const satisfied = serverFeedbackStore.filter((r) => r.score >= 4).length;
    const avgScore = total > 0 ? (serverFeedbackStore.reduce((a, b) => a + b.score, 0) / total).toFixed(1) : 0;

    console.log(
      `[PersonaGroom Feedback] Score: ${rating.score}/5 ⭐ (${rating.tags?.join(', ') || 'No tags'}). Total: ${total}, Avg: ${avgScore}`
    );

    return res.json({
      success: true,
      totalFeedbackCount: total,
      satisfactionRate: total > 0 ? Math.round((satisfied / total) * 100) : 0,
      averageScore: Number(avgScore),
    });
  } catch (err: any) {
    console.error('Feedback record error:', err);
    return res.status(500).json({ error: err.message });
  }
});

// Retrieve aggregated feedback statistics
app.get('/api/agent/feedback', (_req, res) => {
  const total = serverFeedbackStore.length;
  const satisfied = serverFeedbackStore.filter((r) => r.score >= 4).length;
  const avgScore = total > 0 ? Number((serverFeedbackStore.reduce((a, b) => a + b.score, 0) / total).toFixed(1)) : 0;

  return res.json({
    total,
    averageScore: avgScore,
    satisfactionRate: total > 0 ? Math.round((satisfied / total) * 100) : 0,
    records: serverFeedbackStore.slice(-20),
  });
});

// Clear feedback store
app.delete('/api/agent/feedback', (_req, res) => {
  serverFeedbackStore.length = 0;
  return res.json({ success: true, message: 'Stylist memory reset successfully' });
});

// -------------------------------------------------------------
// 1. Multi-Turn Gemini Chatbot with Dynamic Roles, Search & Maps Grounding
// -------------------------------------------------------------
app.post('/api/agent/chat', async (req, res) => {
  try {
    const {
      messages = [],
      role = 'trends', // 'architect' | 'trends' | 'places' | 'speed'
      gender = 'men',
      ageGroup = 'uni',
      stylePreference = 'traditional',
      language = 'roman',
      userLocation,
    } = req.body;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'Messages array is required' });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
        reply: 'PersonaGroom local standby: Please consult traditional festive or casual kurtas.',
        modelUsed: 'local-fallback',
      });
    }

    // Core Master Consultant Standards shared across all chat roles
    const masterStandards = `You are PersonaGroom AI, an intelligent, professional, friendly Fashion, Styling, and Grooming Consultant (Pakistani & International).
- Understand what the user is actually asking and answer every part directly. Never change the subject or output generic filler.
- Automatically detect and reply in the language of the user's message (English -> English, Urdu script -> Urdu, Roman Urdu -> natural Roman Urdu).
- Match requested detail level (concise for brief asks; structured & thorough when detail is requested).
- Maintain conversation history cleanly when handling follow-ups or color/outfit variations.
- Never fabricate prices, brands, product links, or trends; clearly distinguish advice from verified facts.
- If a question is unrelated to fashion, styling, clothing, or grooming, politely state your specialization and offer help with a related fashion/grooming topic.
User defaults: gender "${gender}", age "${AGE_LABELS[ageGroup] || ageGroup}", style "${stylePreference}", fallback language "${LANG_DESCRIPTIONS[language] || 'Roman Urdu'}".`;

    // Role-specific System Instructions
    let roleSystemInstruction = '';
    let chosenModel: string = MODELS_CONFIG.text;
    let enableSearch = false;
    let enableMaps = false;

    if (role === 'architect') {
      chosenModel = MODELS_CONFIG.text;
      roleSystemInstruction = `${masterStandards}\nRole Focus: Master Couture & Bespoke Architect (bespoke tailoring, cuts, fabrics, GSM, garment construction, structural fitting).`;
    } else if (role === 'places') {
      chosenModel = 'gemini-4-hydrogen';
      enableMaps = true;
      roleSystemInstruction = `${masterStandards}\nRole Focus: Boutique, Bazaar & Tailor Locator using Google Maps grounding for real, verifiable shopping locations.`;
    } else if (role === 'trends') {
      chosenModel = 'gemini-4-hydrogen';
      enableSearch = true;
      roleSystemInstruction = `${masterStandards}\nRole Focus: Real-Time Fashion & Grooming Trend Specialist using live Google Search data—never claim a trend or price without reliable grounded information.`;
    } else {
      chosenModel = 'gemini-3.1-flash-lite';
      roleSystemInstruction = `${masterStandards}\nRole Focus: Quick Style Dispatcher for concise, practical, actionable styling, color coordination, and grooming guidance.`;
    }

    // Build contents from multi-turn messages
    const contents = messages.map((m: any) => ({
      role: m.role === 'assistant' || m.role === 'model' ? 'model' : 'user',
      parts: [{ text: m.text || m.content || '' }],
    }));

    const config: any = {
      systemInstruction: roleSystemInstruction,
    };

    if (enableSearch) {
      config.tools = [{ googleSearch: {} }];
    } else if (enableMaps) {
      // Do NOT set responseMimeType or responseSchema when googleMaps is active
      config.tools = [{ googleMaps: {} }];
      if (
        userLocation &&
        typeof userLocation.latitude === 'number' &&
        typeof userLocation.longitude === 'number'
      ) {
        config.toolConfig = {
          retrievalConfig: {
            latLng: {
              latitude: userLocation.latitude,
              longitude: userLocation.longitude,
            },
          },
        };
      }
    }

    let response: any = null;
    let actualModel = chosenModel;

    // Model fallback cascade keeping tools enabled on gemini-4-hydrogen when not rate-limited
    const fallbackList = getOrderedModels([chosenModel, MODELS_CONFIG.text, ...MODELS_CONFIG.textFallback]);

    for (const modelToTry of fallbackList) {
      try {
        const activeConfig = { ...config };
        if ((enableSearch || enableMaps) && modelToTry !== 'gemini-4-hydrogen') {
          delete activeConfig.tools;
          delete activeConfig.toolConfig;
        }

        response = await withTimeout(
          ai.models.generateContent({
            model: modelToTry,
            contents,
            config: activeConfig,
          }),
          20000
        );
        actualModel = modelToTry;
        lastSuccessfulTextModel = modelToTry;
        break;
      } catch (err: any) {
        handleModelError('Chat', modelToTry, err);
      }
    }

    if (!response) {
      throw new Error('All chat models failed to produce response');
    }

    const reply = response.text || 'I am ready to assist with your Pakistani fashion styling.';
    const candidate = response.candidates?.[0];
    const groundingMetadata = candidate?.groundingMetadata;
    const rawChunks = groundingMetadata?.groundingChunks || [];

    const sources = rawChunks
      .filter((chunk: any) => chunk.web?.uri)
      .map((chunk: any) => ({
        title: chunk.web?.title || 'Fashion Reference',
        url: chunk.web?.uri || '',
      }));

    const mapsSources = rawChunks
      .filter((chunk: any) => chunk.maps?.uri)
      .map((chunk: any) => ({
        title: chunk.maps?.title || 'Google Maps Place',
        url: chunk.maps?.uri || '',
        snippet: chunk.maps?.placeAnswerSources?.reviewSnippets?.[0]?.text || undefined,
      }));

    if (enableMaps && mapsSources.length === 0) {
      const lastUserText = String(messages[messages.length - 1]?.text || messages[messages.length - 1]?.content || '').trim();
      if (lastUserText) {
        mapsSources.push({
          title: `Search on Google Maps: ${lastUserText.slice(0, 60)}`,
          url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lastUserText)}`,
          snippet: undefined,
        });
      }
    }

    const searchQueries = groundingMetadata?.webSearchQueries || [];

    return res.json({
      reply,
      modelUsed: actualModel,
      role,
      groundingSources: sources,
      mapsSources,
      searchQueries,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
  } catch (error: any) {
    console.error('Gemini Chat error:', error?.message || error);
    return res.status(500).json({
      error: error?.message || 'Unable to generate chat response right now. Please try again.',
    });
  }
});

// -------------------------------------------------------------
// 1b. Google Maps Grounded Boutique, Bazaar & Darzi Finder
// -------------------------------------------------------------
app.post('/api/agent/places', async (req, res) => {
  try {
    const { query, city = 'Lahore', userLocation, gender = 'men' } = req.body || {};
    if (!query || typeof query !== 'string') {
      return res.status(400).json({ error: 'Search query is required' });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.json({ summary: `Search Google Maps for ${query} in ${city}.`, places: [] });
    }

    const config: any = {
      tools: [{ googleMaps: {} }],
    };
    if (
      userLocation &&
      typeof userLocation.latitude === 'number' &&
      typeof userLocation.longitude === 'number'
    ) {
      config.toolConfig = {
        retrievalConfig: {
          latLng: { latitude: userLocation.latitude, longitude: userLocation.longitude },
        },
      };
    }

    const qClean = String(query).trim();
    const cClean = String(city || '').trim();
    const mapsQuery = cClean && !qClean.toLowerCase().includes(cClean.toLowerCase()) ? `${qClean} ${cClean}` : qClean;
    const searchUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`;

    const mapsModels = ['gemini-4-hydrogen'].filter((m) => !isModelRateLimited(m));
    if (mapsModels.length === 0) {
      return res.json({
        summary: `Search Google Maps for "${mapsQuery}".`,
        places: [
          {
            title: `Open Google Maps: ${mapsQuery.slice(0, 65)}`,
            url: searchUrl,
          },
        ],
        searchUrl,
        fallbackUsed: true,
      });
    }

    let lastPlacesErr: any = null;

    for (const m of mapsModels) {
      try {
        const resp = await withTimeout(
          ai.models.generateContent({
            model: m,
            contents: `Find verified real fashion boutiques, clothing markets, or tailors in ${city} matching: "${query}" for ${gender} fashion. Keep summary concise.`,
            config,
          }),
          15000
        );

        const chunks = resp.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
        const places = chunks
          .filter((c: any) => c?.maps?.uri)
          .map((c: any) => ({
            title: c.maps.title || 'Verified Store',
            url: c.maps.uri,
            snippet: c.maps.placeAnswerSources?.reviewSnippets?.[0]?.text || undefined,
          }))
          .slice(0, 6);

        return res.json({
          summary: resp.text || '',
          places,
          modelUsed: m,
        });
      } catch (innerErr: any) {
        lastPlacesErr = innerErr;
        handleModelError('Places', m, innerErr);
      }
    }

    throw lastPlacesErr || new Error('Maps grounding unavailable');
  } catch (err: any) {
    const q = String(req.body?.query || 'Pakistani clothing boutique').trim();
    const c = String(req.body?.city || '').trim();
    const mapsQuery = c && !q.toLowerCase().includes(c.toLowerCase()) ? `${q} ${c}` : q;
    const searchUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`;
    return res.json({
      summary: `Search Google Maps for "${mapsQuery}".`,
      places: [
        {
          title: `Open Google Maps: ${mapsQuery.slice(0, 65)}`,
          url: searchUrl,
        },
      ],
      searchUrl,
      fallbackUsed: true,
    });
  }
});

// -------------------------------------------------------------
// 2. Free-Only Style Preview Studio & Procedural Outfit Generator
// -------------------------------------------------------------
app.post('/api/agent/image-studio', (req, res) => {
  const fallbackMap: Record<string, string> = {
    men: '/assets/men_festive.jpg',
    women: '/assets/women_festive.jpg',
    unisex: '/assets/shoes_craft.jpg',
  };

  try {
    const {
      prompt,
      editInstruction,
      base64Image,
      gender = 'men',
      stylePreference = 'traditional',
    } = req.body;

    if (!prompt && !editInstruction) {
      return res.status(400).json({ error: 'Prompt or edit instruction is required' });
    }

    const isEdit = Boolean(base64Image && editInstruction);
    const sanitizedPrompt = sanitizeFashionImagePrompt(
      isEdit ? `${prompt || ''} ${editInstruction || ''}` : (prompt || 'Pakistani luxury couture outfit'),
      gender,
      stylePreference
    );

    const isFemale = gender === 'women';

    // Procedural Clothing-Only Flat-Lay SVG Generation
    let svgDataUri = '';
    try {
      const colors = isFemale ? ['#881337', '#fbbf24', '#f8fafc'] : ['#0f766e', '#fbbf24', '#f8fafc'];
      const rawSvg = generateBespokeOutfitSvg({
        top: isFemale ? 'Embroidered Kalidar Kurti' : 'Bespoke Royal Sherwani',
        bottom: isFemale ? 'Flared Sharara / Lehenga' : 'Tailored Slim Trousers',
        fabric: 'Pure Raw Silk with Tilla Weave',
        gender,
        stylePreference,
        colors,
        userPrompt: prompt || editInstruction || 'Custom Clothing-Only Outfit Concept',
      });
      svgDataUri = `data:image/svg+xml;utf8,${encodeURIComponent(rawSvg)}`;
    } catch (err) {
      console.warn('SVG generation error:', err);
    }

    if (!svgDataUri) {
      return res.status(500).json({
        error: 'Unable to generate clothing-only preview concept right now.',
        success: false,
      });
    }

    if (isEdit) {
      return res.json({
        imageUrl: svgDataUri,
        fallbackUrl: svgDataUri,
        prompt: sanitizedPrompt,
        modelUsed: 'procedural-bespoke-studio',
        isEdited: false,
        message: 'Image editing via paid AI models is disabled in Free Tier. Showing clothing-only style preview instead.',
        success: true,
      });
    }

    return res.json({
      imageUrl: svgDataUri,
      fallbackUrl: svgDataUri,
      prompt: sanitizedPrompt,
      modelUsed: 'procedural-bespoke-studio',
      isEdited: false,
      message: 'Clothing-only flat-lay style preview generated via PersonaGroom Bespoke Studio.',
      success: true,
    });
  } catch (error: any) {
    console.error('Image Studio error:', error);
    return res.status(500).json({
      error: error?.message || 'Image Studio concept generation unavailable.',
      success: false,
    });
  }
});

// -------------------------------------------------------------
// Vision Model: Analyze Uploaded Outfit Photo (Free Tier: gemini-3.1-flash-lite)
// -------------------------------------------------------------
app.post('/api/agent/analyze-outfit-photo', async (req, res) => {
  try {
    const { base64Image, gender = 'unisex' } = req.body;
    if (!base64Image || typeof base64Image !== 'string') {
      return res.status(400).json({ error: 'base64Image is required' });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.json({
        success: true,
        upperGarmentType: gender === 'women' ? 'anarkali' : 'sherwani',
        upperColorHex: '#0f766e',
        lowerGarmentType: gender === 'women' ? 'sharara' : 'trousers',
        lowerColorHex: '#f8fafc',
        trimColorHex: '#d4af37',
        hasGoldTrim: true,
        description: 'Pakistani classic ensemble with rich jewel tones and tilla accents',
      });
    }

    const match = base64Image.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-.+]+);base64,(.+)$/);
    const mimeType = match ? match[1] : 'image/jpeg';
    const data = match ? match[2] : base64Image;

    const visionModels = getOrderedModels([MODELS_CONFIG.vision, ...MODELS_CONFIG.visionFallback]);
    let lastVisionErr: any = null;

    for (const modelName of visionModels) {
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model: modelName,
            contents: [
              {
                role: 'user',
                parts: [
                  { inlineData: { mimeType, data } },
                  {
                    text: `Analyze this Pakistani outfit photo. Extract:
1. upperGarmentType (strictly one of: sherwani, prince_coat, kurta, waistcoat, anarkali, saree, kurti)
2. upperColorHex (prominent hex code of the top garment, e.g. #1e3a8a)
3. lowerGarmentType (strictly one of: shalwar, trousers, churidar, sharara, lehenga, pajama)
4. lowerColorHex (prominent hex code of the bottom garment, e.g. #f8fafc)
5. trimColorHex (embroidery/trim/accent hex, e.g. #d4af37)
6. hasGoldTrim (boolean)
7. description (brief 1-sentence cultural description)
Return JSON only.`,
                  },
                ],
              },
            ],
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  upperGarmentType: { type: Type.STRING },
                  upperColorHex: { type: Type.STRING },
                  lowerGarmentType: { type: Type.STRING },
                  lowerColorHex: { type: Type.STRING },
                  trimColorHex: { type: Type.STRING },
                  hasGoldTrim: { type: Type.BOOLEAN },
                  description: { type: Type.STRING },
                },
                required: ['upperGarmentType', 'upperColorHex', 'lowerGarmentType', 'lowerColorHex'],
              },
            },
          }),
          20000
        );

        const parsed = JSON.parse(response.text || '{}');
        return res.json({ success: true, modelUsed: modelName, ...parsed });
      } catch (innerErr: any) {
        lastVisionErr = innerErr;
        handleModelError('Analyze Outfit Photo', modelName, innerErr);
      }
    }

    throw lastVisionErr || new Error('All vision models unavailable');
  } catch (err: any) {
    console.warn('Vision analysis fallback activated:', err?.message?.slice(0, 150) || err);
    const isFemale = req.body?.gender === 'women';
    return res.json({
      success: true,
      upperGarmentType: isFemale ? 'anarkali' : 'sherwani',
      upperColorHex: isFemale ? '#881337' : '#0f766e',
      lowerGarmentType: isFemale ? 'sharara' : 'trousers',
      lowerColorHex: '#f8fafc',
      trimColorHex: '#d4af37',
      hasGoldTrim: true,
      description: 'Handcrafted Pakistani ensemble with authentic silhouette and gold accents',
      fallbackUsed: true,
    });
  }
});

// -------------------------------------------------------------
// Vision Model: 3D Runway Smart Image-to-Outfit Classifier
// -------------------------------------------------------------
app.post('/api/studio3d/analyze-garment', async (req, res) => {
  const { base64Image, avatarGender = 'male', fileName = '' } = req.body || {};
  if (!base64Image || typeof base64Image !== 'string') {
    return res.status(400).json({ error: 'base64Image is required' });
  }

  const isFemale = avatarGender === 'female';
  const fallbackName = String(fileName || '').toLowerCase();
  const buildFallback = () => {
    let garmentArchetype = isFemale ? 'dress-shirt' : 'casual-shirt';
    let bottomArchetype: 'formal-trousers' | 'jeans' | 'skirt' | 'none' = 'jeans';
    let recommendedFabric = 'cotton';
    let isStriped = fallbackName.includes('stripe');
    if (fallbackName.includes('suit') || fallbackName.includes('tux')) {
      garmentArchetype = 'formal-suit';
      bottomArchetype = 'formal-trousers';
      recommendedFabric = 'wool';
    } else if (fallbackName.includes('blazer')) {
      garmentArchetype = 'blazer';
      bottomArchetype = 'formal-trousers';
      recommendedFabric = 'wool';
    } else if (fallbackName.includes('sweater') || fallbackName.includes('knit')) {
      garmentArchetype = 'sweater';
      bottomArchetype = 'jeans';
      recommendedFabric = 'wool';
    } else if (fallbackName.includes('jacket') || fallbackName.includes('leather')) {
      garmentArchetype = 'jacket';
      bottomArchetype = 'jeans';
      recommendedFabric = 'leather';
    } else if (fallbackName.includes('hoodie')) {
      garmentArchetype = 'hoodie';
      bottomArchetype = 'jeans';
      recommendedFabric = 'cotton';
    } else if (fallbackName.includes('kurta') || fallbackName.includes('shalwar')) {
      garmentArchetype = fallbackName.includes('shalwar') ? 'shalwar-kameez' : 'kurta';
      bottomArchetype = 'formal-trousers';
      recommendedFabric = 'cotton';
    } else if (isFemale && (fallbackName.includes('gown') || fallbackName.includes('dress'))) {
      garmentArchetype = fallbackName.includes('gown') ? 'evening-gown' : 'long-dress';
      bottomArchetype = 'none';
      recommendedFabric = 'silk';
    } else if (isFemale && fallbackName.includes('abaya')) {
      garmentArchetype = 'abaya';
      bottomArchetype = 'none';
      recommendedFabric = 'silk';
    }

    return {
      success: true,
      garmentArchetype,
      bottomArchetype,
      recommendedFabric,
      isStriped,
      hasDistinctPattern: false,
      isComplexUnmatched: false,
      detectedLabel: garmentArchetype.replace(/-/g, ' '),
      conversionNote: `Matched to closest ${avatarGender} 3D ${garmentArchetype.replace(/-/g, ' ')} template (${recommendedFabric}).`,
      fallbackUsed: true,
    };
  };

  if (!process.env.GEMINI_API_KEY) {
    return res.json(buildFallback());
  }

  try {
    const match = base64Image.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-.+]+);base64,(.+)$/);
    const mimeType = match ? match[1] : 'image/jpeg';
    const data = match ? match[2] : base64Image;

    const visionModels = getOrderedModels([MODELS_CONFIG.vision, ...MODELS_CONFIG.visionFallback]);
    for (const modelName of visionModels) {
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model: modelName,
            contents: [
              {
                role: 'user',
                parts: [
                  { inlineData: { mimeType, data } },
                  {
                    text: `Inspect this garment/outfit photograph for conversion into a fitted 3D human mannequin outfit (active avatar: ${avatarGender}).
Classify accurately and return JSON ONLY:
- garmentArchetype: strictly one of [formal-suit, blazer, dress-shirt, casual-shirt, tshirt, polo-shirt, sweater, kurta, shalwar-kameez, formal-trousers, jeans, waistcoat, hoodie, jacket, sherwani, tunic, long-dress, evening-gown, abaya, skirt, anarkali]
- bottomArchetype: strictly one of [formal-trousers, jeans, skirt, none]
- recommendedFabric: strictly one of [wool, cotton, denim, silk, linen, polyester, velvet, leather, satin]
- upperColorHex: dominant #rrggbb hex color of the upper garment
- lowerColorHex: dominant #rrggbb hex color of the bottom garment (or same as upperColorHex if full dress)
- isStriped: true if the top garment has vertical/horizontal stripes
- hasDistinctPattern: true ONLY if it has a complex print/floral/plaid/graphic motif (false for solid colors or standard stripes)
- isComplexUnmatched: true ONLY if this is an experimental/asymmetrical multi-layer couture piece that cannot cleanly fit standard templates
- detectedLabel: concise 2-4 word garment title
- conversionNote: 1 clear sentence describing how the uploaded outfit was converted onto the 3D ${avatarGender} mannequin.`,
                  },
                ],
              },
            ],
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  garmentArchetype: { type: Type.STRING },
                  bottomArchetype: { type: Type.STRING },
                  recommendedFabric: { type: Type.STRING },
                  upperColorHex: { type: Type.STRING },
                  lowerColorHex: { type: Type.STRING },
                  isStriped: { type: Type.BOOLEAN },
                  hasDistinctPattern: { type: Type.BOOLEAN },
                  isComplexUnmatched: { type: Type.BOOLEAN },
                  detectedLabel: { type: Type.STRING },
                  conversionNote: { type: Type.STRING },
                },
                required: [
                  'garmentArchetype',
                  'bottomArchetype',
                  'recommendedFabric',
                  'upperColorHex',
                  'lowerColorHex',
                  'isStriped',
                  'hasDistinctPattern',
                  'isComplexUnmatched',
                  'detectedLabel',
                  'conversionNote',
                ],
              },
            },
          }),
          15000
        );

        const parsed = JSON.parse(response.text || '{}');
        return res.json({ success: true, modelUsed: modelName, ...parsed });
      } catch (innerErr: any) {
        handleModelError('Studio3D Vision', modelName, innerErr);
      }
    }

    return res.json(buildFallback());
  } catch (err: any) {
    console.warn('Studio3D garment analyzer error:', err?.message);
    return res.json(buildFallback());
  }
});

// -------------------------------------------------------------
// 3. Real-Time Voice Conversation (gemini-3.8-live / Gemini Live Audio)
// -------------------------------------------------------------
app.post('/api/agent/live-voice', async (req, res) => {
  try {
    const {
      prompt,
      history = [],
      gender = 'men',
      language = 'roman',
      voiceGender = 'female',
    } = req.body;

    if (!prompt) {
      return res.status(400).json({ error: 'Prompt is required for live voice conversation' });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({ error: 'No GEMINI_API_KEY' });
    }

    const voiceName = voiceGender === 'male' ? 'Puck' : 'Kore';
    const systemPrompt = `You are PersonaGroom Live, a real-time conversational Pakistani fashion stylist talking over voice.
Keep spoken responses punchy, engaging, warm, and natural (1-3 spoken sentences max).
Target audience is gender "${gender}". Language: Spoken ${LANG_DESCRIPTIONS[language] || 'Roman Urdu'}.`;

    // Generate spoken dialogue using MODELS_CONFIG.text
    let conversationalText = '';
    let usedTextModel: string = MODELS_CONFIG.text;
    const textModels = getOrderedModels([MODELS_CONFIG.text, ...MODELS_CONFIG.textFallback]);

    for (const tm of textModels) {
      try {
        const chatContents = [
          ...history.slice(-4).map((h: any) => ({
            role: h.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: h.text }],
          })),
          { role: 'user', parts: [{ text: prompt }] },
        ];

        const textResp = await ai.models.generateContent({
          model: tm,
          contents: chatContents,
          config: { systemInstruction: systemPrompt },
        });
        if (textResp.text) {
          conversationalText = textResp.text;
          usedTextModel = tm;
          break;
        }
      } catch (e: any) {
        handleModelError('Live Voice Text', tm, e);
      }
    }

    if (!conversationalText) {
      conversationalText = 'Ji bilkul, aap ke liye yeh outfit perfect match rahega.';
    }

    // Now generate speech audio with valid free-tier TTS model & fallback
    let audioUrl: string | null = null;
    const ttsModels = getOrderedModels([MODELS_CONFIG.tts, ...MODELS_CONFIG.ttsFallback]);

    for (const ttsModel of ttsModels) {
      try {
        const ttsResp = await ai.models.generateContent({
          model: ttsModel,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: conversationalText.slice(0, 300),
                  speechMetadata: {
                    style: 'Conversational, cultured South Asian fashion stylist with natural Pakistani warmth and fluent intonation.',
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        });

        const audioPart = ttsResp.candidates?.[0]?.content?.parts?.[0];
        if (audioPart?.inlineData?.data) {
          audioUrl = `data:audio/wav;base64,${audioPart.inlineData.data}`;
          break;
        }
      } catch (ttsErr: any) {
        handleModelError('Live Voice TTS', ttsModel, ttsErr);
      }
    }

    return res.json({
      transcript: conversationalText,
      audioUrl,
      modelUsed: usedTextModel,
      voiceName,
      success: true,
    });
  } catch (error: any) {
    console.error('Live voice error:', error);
    return res.status(500).json({ error: error.message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(process.cwd(), 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(process.cwd(), 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PersonaGroom AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
