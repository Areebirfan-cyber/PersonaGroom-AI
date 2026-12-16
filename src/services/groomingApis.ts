// ============================================================================
// Free, Zero-API-Key, CORS-Safe Pakistani Fashion & Grooming External APIs
// Every external call is wrapped in try/catch + 4000ms AbortController timeout
// so no API failure ever breaks or slows down PersonaGroom AI.
// ============================================================================

export interface MatchedColorSwatch {
  hex: string;
  name: string;
}

export interface SkinToneColorHarmonyResult {
  primary: MatchedColorSwatch;
  secondary: MatchedColorSwatch;
  accent: MatchedColorSwatch;
  palette: MatchedColorSwatch[];
  skinToneLabel: string;
  source: 'thecolorapi' | 'fallback';
}

export interface OpenBeautyProductInfo {
  productName: string;
  brand: string;
  keyIngredients: string[];
  skinTypeSuitability: string;
}

export interface OpenBeautyFactsResult {
  query: string;
  products: OpenBeautyProductInfo[];
  promptContextSummary: string;
  source: 'openbeautyfacts';
}

export interface DetectedCityResult {
  city: string;
  country?: string;
  countryCode?: string;
  isPakistan: boolean;
  lat?: number;
  lon?: number;
  source: 'ipwho.is' | 'geojs.io' | 'ipapi.co' | 'fallback';
}

export interface NearbyPakistaniPlace {
  title: string;
  url: string;
  snippet?: string;
  address?: string;
  category?: string;
}

const API_TIMEOUT_MS = 4000;
const THIRTY_MIN_TTL_MS = 30 * 60 * 1000;
const GEO_CACHE_KEY = 'personagroom_geo_cache_v2';
const COLOR_API_CACHE_PREFIX = 'personagroom_colorapi_v1_';
const OBF_CACHE_PREFIX = 'personagroom_obf_v2_';

function readTimedLocalCache<T>(key: string, ttlMs = THIRTY_MIN_TTL_MS): T | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.timestamp === 'number' &&
      Date.now() - parsed.timestamp < ttlMs &&
      'data' in parsed
    ) {
      return parsed.data as T;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeTimedLocalCache<T>(key: string, data: T): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify({ timestamp: Date.now(), data }));
  } catch {
    // ignore quota/storage errors
  }
}

async function fetchJsonWithShortTimeout<T = any>(
  url: string,
  timeoutMs = API_TIMEOUT_MS
): Promise<T | null> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    return (await resp.json().catch(() => null)) as T | null;
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

function normalizeHex(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^#/, '');
  if (/^[0-9A-Fa-f]{6}$/.test(cleaned)) {
    return cleaned.toUpperCase();
  }
  return null;
}

function normalizeSkinToneBucket(
  rawSkinTone?: string | null
): 'fair' | 'wheatish' | 'medium' | 'dusky' {
  const s = String(rawSkinTone || '').toLowerCase();
  if (/fair|ivory|gora|gori|cool/.test(s)) return 'fair';
  if (/deep|dusky|dark|sanwla|sanwali|sanwala/.test(s)) return 'dusky';
  if (/olive|medium|gandumi|warm_olive/.test(s)) return 'medium';
  return 'wheatish';
}

const SKIN_TONE_BASE_PALETTES: Record<
  'fair' | 'wheatish' | 'medium' | 'dusky',
  {
    label: string;
    seedHex: string;
    fallback: MatchedColorSwatch[];
  }
> = {
  fair: {
    label: 'Fair',
    seedHex: '0F4C81',
    fallback: [
      { hex: '#0F4C81', name: 'Royal Sapphire' },
      { hex: '#1B5E5A', name: 'Deep Teal' },
      { hex: '#D4AF37', name: 'Soft Gold' },
      { hex: '#F4EFE6', name: 'Warm Ivory' },
    ],
  },
  wheatish: {
    label: 'Wheatish / Sanwali',
    seedHex: '1C4E44',
    fallback: [
      { hex: '#1C4E44', name: 'Emerald Pine' },
      { hex: '#800020', name: 'Rich Maroon' },
      { hex: '#D4AF37', name: 'Mustard Gold' },
      { hex: '#FAF6EE', name: 'Cream Off-White' },
    ],
  },
  medium: {
    label: 'Medium / Olive',
    seedHex: '6B1D2F',
    fallback: [
      { hex: '#6B1D2F', name: 'Wine Maroon' },
      { hex: '#1F4E5F', name: 'Peacock Blue' },
      { hex: '#C89B3C', name: 'Antique Gold' },
      { hex: '#EFE6D5', name: 'Sandstone Cream' },
    ],
  },
  dusky: {
    label: 'Dusky',
    seedHex: 'B8860B',
    fallback: [
      { hex: '#B8860B', name: 'Burnished Gold' },
      { hex: '#0F5257', name: 'Deep Peacock' },
      { hex: '#9E2A2B', name: 'Rust Crimson' },
      { hex: '#F7F1E3', name: 'Warm Pearl' },
    ],
  },
};

const colorHarmonyCache = new Map<string, SkinToneColorHarmonyResult>();

// ============================================================================
// API 1 — Fashion Color Harmony Engine (TheColorAPI, Free, No Key)
// Endpoint: https://www.thecolorapi.com/scheme?hex=${cleanHex}&mode=analogic-complement&count=4
// ============================================================================
export async function fetchSkinToneColorScheme(params?: {
  skinTone?: string | null;
  baseHex?: string | null;
  occasion?: string | null;
}): Promise<SkinToneColorHarmonyResult> {
  const bucket = normalizeSkinToneBucket(params?.skinTone);
  const preset = SKIN_TONE_BASE_PALETTES[bucket];
  const explicitHex = normalizeHex(params?.baseHex);
  const cleanHex = explicitHex || preset.seedHex;
  const cacheKey = `${bucket}:${cleanHex}`;
  const storageKey = `${COLOR_API_CACHE_PREFIX}${bucket}_${cleanHex}`;

  const cached = colorHarmonyCache.get(cacheKey);
  if (cached) return cached;

  const localCached = readTimedLocalCache<SkinToneColorHarmonyResult>(storageKey);
  if (localCached?.primary?.hex) {
    colorHarmonyCache.set(cacheKey, localCached);
    return localCached;
  }

  try {
    const data = await fetchJsonWithShortTimeout<{
      colors?: Array<{
        hex?: { value?: string };
        name?: { value?: string };
      }>;
    }>(
      `https://www.thecolorapi.com/scheme?hex=${cleanHex}&mode=analogic-complement&count=4`,
      API_TIMEOUT_MS
    );

    const apiSwatches: MatchedColorSwatch[] = Array.isArray(data?.colors)
      ? data!.colors
          .map((c) => {
            const hex = normalizeHex(c?.hex?.value);
            const name = String(c?.name?.value || '').trim();
            return hex ? { hex: `#${hex}`, name: name || `#${hex}` } : null;
          })
          .filter((item): item is MatchedColorSwatch => Boolean(item))
      : [];

    if (apiSwatches.length >= 3) {
      const palette = apiSwatches.slice(0, 4);
      const res: SkinToneColorHarmonyResult = {
        primary: palette[0],
        secondary: palette[1],
        accent: palette[2],
        palette,
        skinToneLabel: preset.label,
        source: 'thecolorapi',
      };
      colorHarmonyCache.set(cacheKey, res);
      writeTimedLocalCache(storageKey, res);
      return res;
    }
  } catch {
    // Silent fallback below
  }

  const fallbackResult: SkinToneColorHarmonyResult = {
    primary: preset.fallback[0],
    secondary: preset.fallback[1],
    accent: preset.fallback[2],
    palette: preset.fallback,
    skinToneLabel: preset.label,
    source: 'fallback',
  };
  colorHarmonyCache.set(cacheKey, fallbackResult);
  return fallbackResult;
}

/**
 * 0ms Synchronous Color Harmony lookup from memory/localStorage or instant skin-tone palette.
 * Refreshes TheColorAPI silently in background when uncached.
 */
export function getCachedSkinToneColorSchemeSync(params?: {
  skinTone?: string | null;
  baseHex?: string | null;
  occasion?: string | null;
}): SkinToneColorHarmonyResult {
  const bucket = normalizeSkinToneBucket(params?.skinTone);
  const preset = SKIN_TONE_BASE_PALETTES[bucket];
  const explicitHex = normalizeHex(params?.baseHex);
  const cleanHex = explicitHex || preset.seedHex;
  const cacheKey = `${bucket}:${cleanHex}`;
  const storageKey = `${COLOR_API_CACHE_PREFIX}${bucket}_${cleanHex}`;

  const cached = colorHarmonyCache.get(cacheKey);
  if (cached) return cached;

  const localCached = readTimedLocalCache<SkinToneColorHarmonyResult>(storageKey);
  if (localCached?.primary?.hex) {
    colorHarmonyCache.set(cacheKey, localCached);
    return localCached;
  }

  void fetchSkinToneColorScheme(params).catch(() => null);
  return {
    primary: preset.fallback[0],
    secondary: preset.fallback[1],
    accent: preset.fallback[2],
    palette: preset.fallback,
    skinToneLabel: preset.label,
    source: 'fallback',
  };
}

// ============================================================================
// API 2 — Skincare, Hair & Beard Product Database (Open Beauty Facts, Free, No Key)
// Endpoint: https://world.openbeautyfacts.org/cgi/search.pl?...&page_size=3
// ============================================================================
export function shouldQueryOpenBeautyFacts(prompt: string): boolean {
  const text = String(prompt || '').toLowerCase();
  if (!text.trim()) return false;
  return /\b(face\s*wash|facewash|cleanser|moisturizer|moisturiser|lotion|sunblock|sunscreen|spf|acne|pimple|pimples|breakout|blackhead|whitehead|dana|danay|daane|dry\s*skin|oily\s*skin|combination\s*skin|sensitive\s*skin|khushk|chiknai|chikni|beard\s*oil|beard\s*wash|beard\s*balm|darhi|hair\s*wax|hair\s*gel|shampoo|conditioner|hair\s*oil|hair\s*fall|dandruff|serum|toner|scrub|skincare|skin\s*care|jild|dark\s*circles|rings|under\s*eye|cream)\b/i.test(
    text
  ) || /(فیس واش|موئسچرائزر|سن بلاک|کیل مہاسے|دانے|خشک جلد|چکنی جلد|داڑھی|شیمپو|ہیئر ویکس)/.test(prompt);
}

function buildBeautyFactsSearchQuery(prompt: string): string {
  const lower = String(prompt || '').toLowerCase();
  if (/beard\s*oil|darhi\s*(ka\s*)?oil|داڑھی/.test(lower)) return 'beard oil';
  if (/hair\s*wax|hair\s*clay|hair\s*pomade|ہیئر ویکس/.test(lower)) return 'hair styling wax';
  if (/shampoo|dandruff|hair\s*fall|شیمپو/.test(lower)) return 'anti dandruff shampoo';
  if (/sunblock|sunscreen|spf|سن بلاک/.test(lower)) return 'sunscreen spf';
  if (/moisturizer|moisturiser|dry\s*skin|khushk|lotion|خشک جلد|موئسچرائزر/.test(lower)) {
    return 'hydrating moisturizer dry skin';
  }
  if (/acne|pimple|pimples|oily|dana|danay|chiknai|کیل مہاسے|دانے|چکنی جلد/.test(lower)) {
    return 'salicylic acid acne face wash';
  }
  if (/face\s*wash|facewash|cleanser|فیس واش/.test(lower)) return 'gentle face wash cleanser';
  if (/dark\s*circles|under\s*eye/.test(lower)) return 'caffeine under eye gel';
  return 'gentle facial cleanser skincare';
}

function extractShortIngredients(rawIngredients?: string): string[] {
  if (!rawIngredients || typeof rawIngredients !== 'string') return [];
  const notableKeywords = [
    { rx: /salicylic/i, label: 'Salicylic Acid' },
    { rx: /niacinamide/i, label: 'Niacinamide' },
    { rx: /hyaluronic/i, label: 'Hyaluronic Acid' },
    { rx: /glycerin/i, label: 'Glycerin' },
    { rx: /ceramide/i, label: 'Ceramides' },
    { rx: /tea\s*tree|melaleuca/i, label: 'Tea Tree' },
    { rx: /aloe/i, label: 'Aloe Vera' },
    { rx: /panthenol|vitamin\s*b5/i, label: 'Panthenol (Vitamin B5)' },
    { rx: /zinc/i, label: 'Zinc' },
    { rx: /argan/i, label: 'Argan Oil' },
    { rx: /jojoba/i, label: 'Jojoba Oil' },
    { rx: /shea\s*butter/i, label: 'Shea Butter' },
    { rx: /caffeine/i, label: 'Caffeine' },
    { rx: /vitamin\s*c|ascorb/i, label: 'Vitamin C' },
    { rx: /vitamin\s*e|tocopher/i, label: 'Vitamin E' },
  ];

  const found: string[] = [];
  for (const item of notableKeywords) {
    if (item.rx.test(rawIngredients)) {
      found.push(item.label);
    }
    if (found.length >= 4) break;
  }

  if (found.length > 0) return found;

  return rawIngredients
    .split(',')
    .map((part) => part.replace(/\([^)]*\)/g, '').trim())
    .filter((part) => part.length > 2 && part.length < 32)
    .slice(0, 3);
}

function inferSkinSuitability(
  productText: string,
  ingredients: string[],
  searchQuery: string
): string {
  const combined = `${productText} ${ingredients.join(' ')} ${searchQuery}`.toLowerCase();
  if (/salicylic|tea tree|zinc|acne|oily/.test(combined)) {
    return 'Oily & acne-prone skin';
  }
  if (/ceramide|glycerin|hyaluronic|shea|dry|hydrat/.test(combined)) {
    return 'Dry & sensitive skin';
  }
  if (/sunscreen|sunblock|spf/.test(combined)) {
    return 'Daily UV protection (all skin types)';
  }
  if (/beard|argan|jojoba/.test(combined)) {
    return 'Coarse beard hair & underlying skin';
  }
  if (/shampoo|dandruff|wax/.test(combined)) {
    return 'Scalp & hair care';
  }
  return 'Normal to combination skin';
}

const openBeautyCache = new Map<string, OpenBeautyFactsResult | null>();

export async function fetchOpenBeautyFactsProducts(
  userPrompt: string
): Promise<OpenBeautyFactsResult | null> {
  if (!shouldQueryOpenBeautyFacts(userPrompt)) return null;
  const searchQuery = buildBeautyFactsSearchQuery(userPrompt);
  if (openBeautyCache.has(searchQuery)) {
    return openBeautyCache.get(searchQuery) || null;
  }

  const storageKey = `${OBF_CACHE_PREFIX}${searchQuery.replace(/\s+/g, '_')}`;
  const localCached = readTimedLocalCache<OpenBeautyFactsResult>(storageKey);
  if (localCached?.products?.length) {
    openBeautyCache.set(searchQuery, localCached);
    return localCached;
  }

  try {
    const v2Url = `https://world.openbeautyfacts.org/api/v2/search?search_terms=${encodeURIComponent(
      searchQuery
    )}&fields=product_name,product_name_en,generic_name,brands,ingredients_text,ingredients_text_en,categories_tags&page_size=3`;
    let data = await fetchJsonWithShortTimeout<{ products?: any[] }>(v2Url, API_TIMEOUT_MS);

    if (!Array.isArray(data?.products) || data!.products.length === 0) {
      const legacyUrl = `https://world.openbeautyfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(
        searchQuery
      )}&search_simple=1&action=process&json=1&page_size=3`;
      data = await fetchJsonWithShortTimeout<{ products?: any[] }>(legacyUrl, API_TIMEOUT_MS);
    }

    const rawProducts = Array.isArray(data?.products) ? data!.products : [];
    const products: OpenBeautyProductInfo[] = rawProducts
      .map((p) => {
        const productName = String(
          p?.product_name_en || p?.product_name || p?.generic_name || ''
        ).trim();
        const brand = String(p?.brands || '').split(',')[0].trim();
        if (!productName) return null;
        const ingredients = extractShortIngredients(
          p?.ingredients_text_en || p?.ingredients_text || ''
        );
        const suitability = inferSkinSuitability(
          `${productName} ${Array.isArray(p?.categories_tags) ? p.categories_tags.join(' ') : ''}`,
          ingredients,
          searchQuery
        );
        return {
          productName: productName.slice(0, 80),
          brand: brand.slice(0, 40),
          keyIngredients: ingredients,
          skinTypeSuitability: suitability,
        };
      })
      .filter((item): item is OpenBeautyProductInfo => Boolean(item))
      .slice(0, 3);

    if (products.length === 0) {
      openBeautyCache.set(searchQuery, null);
      return null;
    }

    const lines = products.map((p) => {
      const ingText =
        p.keyIngredients.length > 0 ? `Ingredients: ${p.keyIngredients.join(', ')}` : 'Gentle formula';
      return `${p.brand ? `${p.brand} ` : ''}${p.productName} (${ingText}; Best for: ${p.skinTypeSuitability})`;
    });

    const result: OpenBeautyFactsResult = {
      query: searchQuery,
      products,
      promptContextSummary: `Open Beauty Facts reference (${searchQuery}): ${lines.join(' | ')}`,
      source: 'openbeautyfacts',
    };
    openBeautyCache.set(searchQuery, result);
    writeTimedLocalCache(storageKey, result);
    return result;
  } catch {
    openBeautyCache.set(searchQuery, null);
    return null;
  }
}

/**
 * 0ms Synchronous Open Beauty Facts lookup from memory/localStorage.
 * If missing, kicks off background fetch without blocking chat send.
 */
export function getCachedBeautyFactsSync(userPrompt: string): OpenBeautyFactsResult | null {
  if (!shouldQueryOpenBeautyFacts(userPrompt)) return null;
  const searchQuery = buildBeautyFactsSearchQuery(userPrompt);
  if (openBeautyCache.has(searchQuery)) {
    return openBeautyCache.get(searchQuery) || null;
  }

  const storageKey = `${OBF_CACHE_PREFIX}${searchQuery.replace(/\s+/g, '_')}`;
  const localCached = readTimedLocalCache<OpenBeautyFactsResult>(storageKey);
  if (localCached?.products?.length) {
    openBeautyCache.set(searchQuery, localCached);
    return localCached;
  }

  void fetchOpenBeautyFactsProducts(userPrompt).catch(() => null);
  return null;
}

// ============================================================================
// API 3 — 3-Tier Free IP Geolocation Cascade + 30-Min localStorage Cache
// ipwho.is -> get.geojs.io -> ipapi.co -> silent Lahore fallback
// ============================================================================
export async function detectPakistaniCitySilently(): Promise<DetectedCityResult | null> {
  const cached = readTimedLocalCache<DetectedCityResult>(GEO_CACHE_KEY);
  if (cached?.city) return cached;

  // Tier 1: ipwho.is
  try {
    const ipwho = await fetchJsonWithShortTimeout<any>('https://ipwho.is/', API_TIMEOUT_MS);
    if (ipwho && ipwho.success !== false && typeof ipwho.city === 'string' && ipwho.city.trim()) {
      const countryCode = String(ipwho.country_code || '').toUpperCase();
      const res: DetectedCityResult = {
        city: ipwho.city.trim(),
        country: ipwho.country ? String(ipwho.country).trim() : undefined,
        countryCode,
        isPakistan: countryCode === 'PK',
        lat: typeof ipwho.latitude === 'number' ? ipwho.latitude : undefined,
        lon: typeof ipwho.longitude === 'number' ? ipwho.longitude : undefined,
        source: 'ipwho.is',
      };
      writeTimedLocalCache(GEO_CACHE_KEY, res);
      return res;
    }
  } catch {
    // fallback next
  }

  // Tier 2: get.geojs.io
  try {
    const geojs = await fetchJsonWithShortTimeout<any>('https://get.geojs.io/v1/ip/geo.json', API_TIMEOUT_MS);
    if (geojs && typeof geojs.city === 'string' && geojs.city.trim()) {
      const countryCode = String(geojs.country_code || '').toUpperCase();
      const latNum = parseFloat(String(geojs.latitude));
      const lonNum = parseFloat(String(geojs.longitude));
      const res: DetectedCityResult = {
        city: geojs.city.trim(),
        country: geojs.country ? String(geojs.country).trim() : undefined,
        countryCode,
        isPakistan: countryCode === 'PK',
        lat: Number.isFinite(latNum) ? latNum : undefined,
        lon: Number.isFinite(lonNum) ? lonNum : undefined,
        source: 'geojs.io',
      };
      writeTimedLocalCache(GEO_CACHE_KEY, res);
      return res;
    }
  } catch {
    // fallback next
  }

  // Tier 3: ipapi.co/json/
  try {
    const ipapi = await fetchJsonWithShortTimeout<any>('https://ipapi.co/json/', API_TIMEOUT_MS);
    if (ipapi && !ipapi.error && typeof ipapi.city === 'string' && ipapi.city.trim()) {
      const countryCode = String(ipapi.country_code || ipapi.country || '').toUpperCase();
      const res: DetectedCityResult = {
        city: ipapi.city.trim(),
        country: ipapi.country_name ? String(ipapi.country_name).trim() : undefined,
        countryCode,
        isPakistan: countryCode === 'PK',
        lat: typeof ipapi.latitude === 'number' ? ipapi.latitude : undefined,
        lon: typeof ipapi.longitude === 'number' ? ipapi.longitude : undefined,
        source: 'ipapi.co',
      };
      writeTimedLocalCache(GEO_CACHE_KEY, res);
      return res;
    }
  } catch {
    // fallback next
  }

  // Tier 4: Silent Lahore fallback
  const fallbackCity: DetectedCityResult = {
    city: 'Lahore',
    country: 'Pakistan',
    countryCode: 'PK',
    isPakistan: true,
    lat: 31.5204,
    lon: 74.3587,
    source: 'fallback',
  };
  writeTimedLocalCache(GEO_CACHE_KEY, fallbackCity);
  return fallbackCity;
}

/**
 * 0ms Synchronous cached IP location/coords reader.
 * Triggers silent background detection if cache is empty.
 */
export function getCachedGeoCoordsSync(): DetectedCityResult | null {
  const cached = readTimedLocalCache<DetectedCityResult>(GEO_CACHE_KEY);
  if (cached?.city) return cached;
  void detectPakistaniCitySilently().catch(() => null);
  return null;
}

// ============================================================================
// API 4 — OpenStreetMap Nominatim Nearby Shops (Free, No Key)
// Endpoint: https://nominatim.openstreetmap.org/search?format=json&q=...&limit=5
// ============================================================================
function normalizeShopSearchTerm(rawQuery: string, isGrooming?: boolean): string {
  const q = String(rawQuery || '')
    .replace(/\bnear\s+me\b/gi, '')
    .replace(/\b(in\s+pakistan|pakistan)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (isGrooming) {
    if (/pharmacy|servaid|clinix|watson|medicine|skincare|face\s*wash|acne|sunblock/i.test(q)) {
      return 'pharmacy cosmetics';
    }
    if (/salon|barber|beard|hair/i.test(q)) {
      return 'hair salon barber';
    }
    return q || 'pharmacy cosmetics';
  }

  if (/darzi|tailor|stitching|silai/i.test(q)) return 'tailor boutique';
  if (/shoe|chappal|khussa|loafer|sneaker/i.test(q)) return 'shoes market';
  if (!q || q.length > 55) return 'clothing market boutique';
  return q;
}

export async function searchNearbyPakistaniPlaces(params: {
  query: string;
  city?: string | null;
  isGrooming?: boolean;
}): Promise<NearbyPakistaniPlace[]> {
  const cleanCity = String(params.city || '').trim() || 'Lahore';
  const cleanQuery = normalizeShopSearchTerm(params.query, params.isGrooming);

  const attemptQueries = [
    `${cleanQuery} ${cleanCity} Pakistan`,
    params.isGrooming
      ? `pharmacy ${cleanCity} Pakistan`
      : `clothing market ${cleanCity} Pakistan`,
  ];

  for (const fullQ of attemptQueries) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
        fullQ
      )}&limit=5`;
      const data = await fetchJsonWithShortTimeout<any[]>(url, API_TIMEOUT_MS);
      if (Array.isArray(data) && data.length > 0) {
        return data.slice(0, 5).map((item) => {
          const displayName = String(item?.display_name || item?.name || fullQ).trim();
          const parts = displayName.split(',').map((s: string) => s.trim()).filter(Boolean);
          const shortTitle = parts.slice(0, 2).join(', ') || displayName.slice(0, 60);
          const shortAddr = parts.slice(0, 4).join(', ');
          const lat = item?.lat ? String(item.lat) : '';
          const lon = item?.lon ? String(item.lon) : '';
          const mapsTarget = lat && lon ? `${lat},${lon}` : displayName;
          return {
            title: shortTitle,
            address: shortAddr,
            snippet: shortAddr,
            category: item?.type ? String(item.type).replace(/_/g, ' ') : undefined,
            url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsTarget)}`,
          };
        });
      }
    } catch {
      // try next query cleanly
    }
  }

  return [];
}
