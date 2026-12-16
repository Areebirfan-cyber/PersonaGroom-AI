import { LiveAreaWeatherInfo } from '../types';

const API_TIMEOUT_MS = 4000;
const CURRENCY_CACHE_KEY = 'personagroom_pkr_rates_v1';
const CURRENCY_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const THIRTY_MIN_TTL_MS = 30 * 60 * 1000;
const GEO_CACHE_KEY = 'personagroom_geo_cache_v2';
const WEATHER_CACHE_PREFIX = 'personagroom_weather_aqi_v2_';
const COLOR_SCHEME_CACHE_PREFIX = 'personagroom_colorapi_scheme_v1_';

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
    // ignore storage quota errors
  }
}

async function fetchJsonWithAbort<T = any>(url: string, timeoutMs = API_TIMEOUT_MS): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    return (await resp.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// 1. Pakistani & International City Detection + Smart Auto-Location
// ---------------------------------------------------------------------------
const CITY_PATTERNS: Array<{ canonical: string; rx: RegExp }> = [
  { canonical: 'Lahore', rx: /\b(lahore|lhr)\b/i },
  { canonical: 'Karachi', rx: /\b(karachi|khi)\b/i },
  { canonical: 'Islamabad', rx: /\b(islamabad|isb)\b/i },
  { canonical: 'Rawalpindi', rx: /\b(rawalpindi|pindi)\b/i },
  { canonical: 'Murree', rx: /\b(murree|muree|marree)\b/i },
  { canonical: 'Swat', rx: /\b(swat|mingora|malam\s*jabba|kalam)\b/i },
  { canonical: 'Hunza', rx: /\b(hunza|karimabad)\b/i },
  { canonical: 'Skardu', rx: /\b(skardu)\b/i },
  { canonical: 'Gilgit', rx: /\b(gilgit)\b/i },
  { canonical: 'Chitral', rx: /\b(chitral)\b/i },
  { canonical: 'Naran', rx: /\b(naran|kaghan)\b/i },
  { canonical: 'Abbottabad', rx: /\b(abbottabad|abbotabad|nathia\s*gali|ayubia)\b/i },
  { canonical: 'Muzaffarabad', rx: /\b(muzaffarabad)\b/i },
  { canonical: 'Multan', rx: /\b(multan)\b/i },
  { canonical: 'Faisalabad', rx: /\b(faisalabad|faislabad|lyallpur)\b/i },
  { canonical: 'Peshawar', rx: /\b(peshawar|peshawer)\b/i },
  { canonical: 'Quetta', rx: /\b(quetta)\b/i },
  { canonical: 'Sialkot', rx: /\b(sialkot)\b/i },
  { canonical: 'Gujranwala', rx: /\b(gujranwala)\b/i },
  { canonical: 'Gujrat', rx: /\b(gujrat)\b/i },
  { canonical: 'Bahawalpur', rx: /\b(bahawalpur)\b/i },
  { canonical: 'Hyderabad', rx: /\b(hyderabad)\b/i },
  { canonical: 'Sukkur', rx: /\b(sukkur)\b/i },
  { canonical: 'Sargodha', rx: /\b(sargodha)\b/i },
  { canonical: 'Mardan', rx: /\b(mardan)\b/i },
  { canonical: 'Larkana', rx: /\b(larkana)\b/i },
  { canonical: 'Mirpur', rx: /\b(mirpur)\b/i },
  { canonical: 'Sheikhupura', rx: /\b(sheikhupura)\b/i },
  { canonical: 'Jhelum', rx: /\b(jhelum)\b/i },
  { canonical: 'Chakwal', rx: /\b(chakwal)\b/i },
  { canonical: 'Attock', rx: /\b(attock)\b/i },
  { canonical: 'Sahiwal', rx: /\b(sahiwal)\b/i },
  { canonical: 'Okara', rx: /\b(okara)\b/i },
  { canonical: 'Kasur', rx: /\b(kasur)\b/i },
  { canonical: 'Rahim Yar Khan', rx: /\b(rahim\s*yar\s*khan|ryk)\b/i },
  { canonical: 'Dera Ghazi Khan', rx: /\b(dera\s*ghazi\s*khan|dg\s*khan)\b/i },
  { canonical: 'Gwadar', rx: /\b(gwadar)\b/i },
  { canonical: 'Ziarat', rx: /\b(ziarat)\b/i },
  { canonical: 'Dubai', rx: /\b(dubai)\b/i },
  { canonical: 'Abu Dhabi', rx: /\b(abu\s*dhabi)\b/i },
  { canonical: 'Riyadh', rx: /\b(riyadh)\b/i },
  { canonical: 'Jeddah', rx: /\b(jeddah)\b/i },
  { canonical: 'London', rx: /\b(london)\b/i },
  { canonical: 'Manchester', rx: /\b(manchester)\b/i },
  { canonical: 'Toronto', rx: /\b(toronto)\b/i },
  { canonical: 'New York', rx: /\b(new\s*york|nyc)\b/i },
];

export function detectCityInPrompt(prompt: string): string | null {
  const text = String(prompt || '').trim();
  if (!text) return null;
  for (const entry of CITY_PATTERNS) {
    if (entry.rx.test(text)) {
      return entry.canonical;
    }
  }
  return null;
}

export function shouldAutoDetectLocation(prompt: string): boolean {
  const text = String(prompt || '').toLowerCase();
  if (!text) return false;
  return /\b(near\s*me|mere\s*shehar|mere\s*shehr|mere\s*city|my\s*city|my\s*area|current\s*location|mere\s*ilaqe|yahan\s*ka\s*mausam|idhar\s*ka\s*mausam|where\s*i\s*am|nearby)\b/i.test(
    text
  );
}

export async function detectUserArea(): Promise<{
  area: string;
  country?: string;
  lat?: number;
  lon?: number;
  source: string;
} | null> {
  const cached = readTimedLocalCache<{ city?: string; country?: string; lat?: number; lon?: number; source?: string }>(GEO_CACHE_KEY);
  if (cached?.city) {
    return {
      area: cached.city,
      country: cached.country,
      lat: cached.lat,
      lon: cached.lon,
      source: cached.source || 'cache',
    };
  }

  // Tier 1: ipwho.is
  try {
    const data = await fetchJsonWithAbort<any>('https://ipwho.is/', API_TIMEOUT_MS);
    const city = String(data?.city || data?.region || '').trim();
    if (data?.success !== false && city) {
      const result = {
        area: city,
        country: data?.country ? String(data.country) : undefined,
        lat: typeof data?.latitude === 'number' ? data.latitude : undefined,
        lon: typeof data?.longitude === 'number' ? data.longitude : undefined,
        source: 'ipwho.is',
      };
      writeTimedLocalCache(GEO_CACHE_KEY, {
        city: result.area,
        country: result.country,
        countryCode: String(data?.country_code || '').toUpperCase(),
        isPakistan: String(data?.country_code || '').toUpperCase() === 'PK',
        lat: result.lat,
        lon: result.lon,
        source: 'ipwho.is',
      });
      return result;
    }
  } catch {
    // fallback next
  }

  // Tier 2: get.geojs.io
  try {
    const data = await fetchJsonWithAbort<any>('https://get.geojs.io/v1/ip/geo.json', API_TIMEOUT_MS);
    const city = String(data?.city || data?.region || '').trim();
    if (city) {
      const latNum = parseFloat(String(data?.latitude));
      const lonNum = parseFloat(String(data?.longitude));
      const result = {
        area: city,
        country: data?.country ? String(data.country) : undefined,
        lat: Number.isFinite(latNum) ? latNum : undefined,
        lon: Number.isFinite(lonNum) ? lonNum : undefined,
        source: 'geojs.io',
      };
      writeTimedLocalCache(GEO_CACHE_KEY, {
        city: result.area,
        country: result.country,
        countryCode: String(data?.country_code || '').toUpperCase(),
        isPakistan: String(data?.country_code || '').toUpperCase() === 'PK',
        lat: result.lat,
        lon: result.lon,
        source: 'geojs.io',
      });
      return result;
    }
  } catch {
    // fallback next
  }

  // Tier 3: ipapi.co
  try {
    const data = await fetchJsonWithAbort<any>('https://ipapi.co/json/', API_TIMEOUT_MS);
    const city = String(data?.city || data?.region || '').trim();
    if (city) {
      const result = {
        area: city,
        country: data?.country_name ? String(data.country_name) : undefined,
        lat: typeof data?.latitude === 'number' ? data.latitude : undefined,
        lon: typeof data?.longitude === 'number' ? data.longitude : undefined,
        source: 'ipapi.co',
      };
      writeTimedLocalCache(GEO_CACHE_KEY, {
        city: result.area,
        country: result.country,
        countryCode: String(data?.country_code || '').toUpperCase(),
        isPakistan: String(data?.country_code || '').toUpperCase() === 'PK',
        lat: result.lat,
        lon: result.lon,
        source: 'ipapi.co',
      });
      return result;
    }
  } catch {
    // fallback next
  }

  // Tier 4: Silent Lahore fallback
  const fallbackArea = {
    area: 'Lahore',
    country: 'Pakistan',
    lat: 31.5204,
    lon: 74.3587,
    source: 'fallback',
  };
  writeTimedLocalCache(GEO_CACHE_KEY, {
    city: 'Lahore',
    country: 'Pakistan',
    countryCode: 'PK',
    isPakistan: true,
    lat: 31.5204,
    lon: 74.3587,
    source: 'fallback',
  });
  return fallbackArea;
}

// ---------------------------------------------------------------------------
// 2. Built-in 45+ Pakistani Cities Coordinates & 3-API Live Weather Waterfall
//    (Open-Meteo -> wttr.in -> 7Timer! -> Offline Seasonal Climate Fallback)
// ---------------------------------------------------------------------------
export const PAKISTAN_CITY_COORDS: Record<string, { canonical: string; lat: number; lon: number }> = {
  lahore: { canonical: 'Lahore', lat: 31.5204, lon: 74.3587 },
  lhr: { canonical: 'Lahore', lat: 31.5204, lon: 74.3587 },
  karachi: { canonical: 'Karachi', lat: 24.8607, lon: 67.0011 },
  khi: { canonical: 'Karachi', lat: 24.8607, lon: 67.0011 },
  islamabad: { canonical: 'Islamabad', lat: 33.6844, lon: 73.0479 },
  isb: { canonical: 'Islamabad', lat: 33.6844, lon: 73.0479 },
  rawalpindi: { canonical: 'Rawalpindi', lat: 33.5651, lon: 73.0169 },
  pindi: { canonical: 'Rawalpindi', lat: 33.5651, lon: 73.0169 },
  murree: { canonical: 'Murree', lat: 33.907, lon: 73.3943 },
  swat: { canonical: 'Swat', lat: 35.2227, lon: 72.4258 },
  mingora: { canonical: 'Mingora', lat: 34.7717, lon: 72.36 },
  kalam: { canonical: 'Kalam', lat: 35.4902, lon: 72.5796 },
  'malam jabba': { canonical: 'Malam Jabba', lat: 34.7999, lon: 72.5722 },
  hunza: { canonical: 'Hunza', lat: 36.3167, lon: 74.65 },
  karimabad: { canonical: 'Karimabad', lat: 36.322, lon: 74.664 },
  skardu: { canonical: 'Skardu', lat: 35.2971, lon: 75.6333 },
  gilgit: { canonical: 'Gilgit', lat: 35.9208, lon: 74.308 },
  chitral: { canonical: 'Chitral', lat: 35.8518, lon: 71.7864 },
  naran: { canonical: 'Naran', lat: 34.9093, lon: 73.6507 },
  kaghan: { canonical: 'Kaghan', lat: 34.777, lon: 73.526 },
  abbottabad: { canonical: 'Abbottabad', lat: 34.1688, lon: 73.2215 },
  'nathia gali': { canonical: 'Nathia Gali', lat: 34.0729, lon: 73.3812 },
  muzaffarabad: { canonical: 'Muzaffarabad', lat: 34.37, lon: 73.4711 },
  multan: { canonical: 'Multan', lat: 30.1575, lon: 71.5249 },
  faisalabad: { canonical: 'Faisalabad', lat: 31.4504, lon: 73.135 },
  peshawar: { canonical: 'Peshawar', lat: 34.0151, lon: 71.5249 },
  quetta: { canonical: 'Quetta', lat: 30.1798, lon: 66.975 },
  sialkot: { canonical: 'Sialkot', lat: 32.4945, lon: 74.5229 },
  gujranwala: { canonical: 'Gujranwala', lat: 32.1877, lon: 74.1945 },
  gujrat: { canonical: 'Gujrat', lat: 32.5731, lon: 74.075 },
  bahawalpur: { canonical: 'Bahawalpur', lat: 29.3544, lon: 71.6911 },
  hyderabad: { canonical: 'Hyderabad', lat: 25.396, lon: 68.3578 },
  sukkur: { canonical: 'Sukkur', lat: 27.7052, lon: 68.8574 },
  sargodha: { canonical: 'Sargodha', lat: 32.074, lon: 72.6861 },
  mardan: { canonical: 'Mardan', lat: 34.1986, lon: 72.0404 },
  larkana: { canonical: 'Larkana', lat: 27.557, lon: 68.2028 },
  mirpur: { canonical: 'Mirpur', lat: 33.1478, lon: 73.7518 },
  sheikhupura: { canonical: 'Sheikhupura', lat: 31.7167, lon: 73.985 },
  jhelum: { canonical: 'Jhelum', lat: 32.9425, lon: 73.7257 },
  chakwal: { canonical: 'Chakwal', lat: 32.9328, lon: 72.863 },
  attock: { canonical: 'Attock', lat: 33.766, lon: 72.3609 },
  sahiwal: { canonical: 'Sahiwal', lat: 30.6682, lon: 73.1114 },
  okara: { canonical: 'Okara', lat: 30.809, lon: 73.4508 },
  kasur: { canonical: 'Kasur', lat: 31.1179, lon: 74.4408 },
  'rahim yar khan': { canonical: 'Rahim Yar Khan', lat: 28.4212, lon: 70.2989 },
  ryk: { canonical: 'Rahim Yar Khan', lat: 28.4212, lon: 70.2989 },
  'dera ghazi khan': { canonical: 'Dera Ghazi Khan', lat: 30.0489, lon: 70.6455 },
  'dg khan': { canonical: 'Dera Ghazi Khan', lat: 30.0489, lon: 70.6455 },
  gwadar: { canonical: 'Gwadar', lat: 25.1264, lon: 62.3225 },
  ziarat: { canonical: 'Ziarat', lat: 30.3824, lon: 67.7256 },
  mansehra: { canonical: 'Mansehra', lat: 34.3313, lon: 73.198 },
  swabi: { canonical: 'Swabi', lat: 34.1202, lon: 72.4698 },
  nowshera: { canonical: 'Nowshera', lat: 34.0153, lon: 71.9747 },
  kohat: { canonical: 'Kohat', lat: 33.5889, lon: 71.4429 },
  bannu: { canonical: 'Bannu', lat: 32.9861, lon: 70.6042 },
  kotli: { canonical: 'Kotli', lat: 33.5184, lon: 73.9022 },
  vehari: { canonical: 'Vehari', lat: 30.0442, lon: 72.3441 },
  jhang: { canonical: 'Jhang', lat: 31.2681, lon: 72.3181 },
  sadiqabad: { canonical: 'Sadiqabad', lat: 28.3062, lon: 70.1307 },
  jacobabad: { canonical: 'Jacobabad', lat: 28.2819, lon: 68.4376 },
  turbat: { canonical: 'Turbat', lat: 26.0023, lon: 63.044 },
  nawabshah: { canonical: 'Nawabshah', lat: 26.2442, lon: 68.41 },
  dadu: { canonical: 'Dadu', lat: 26.7303, lon: 67.7769 },
  mirpurkhas: { canonical: 'Mirpurkhas', lat: 25.5276, lon: 69.0159 },
};

function resolveCityCoordsFromDictionary(
  areaName: string
): { canonical: string; lat: number; lon: number } | null {
  const norm = String(areaName || '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!norm) return null;
  if (PAKISTAN_CITY_COORDS[norm]) return PAKISTAN_CITY_COORDS[norm];
  for (const [key, entry] of Object.entries(PAKISTAN_CITY_COORDS)) {
    if (norm.includes(key)) return entry;
  }
  return null;
}

function classifyTempAndCondition(
  tempC: number | null,
  rawWeatherCode?: number,
  rawConditionText?: string
): {
  condition: string;
  seasonTag: 'summer' | 'winter' | 'monsoon' | 'festive';
} {
  const desc = String(rawConditionText || '').toLowerCase();
  const isRainCode =
    typeof rawWeatherCode === 'number' &&
    ((rawWeatherCode >= 51 && rawWeatherCode <= 67) ||
      (rawWeatherCode >= 80 && rawWeatherCode <= 82) ||
      (rawWeatherCode >= 95 && rawWeatherCode <= 99));
  const isSnowCode =
    typeof rawWeatherCode === 'number' &&
    ((rawWeatherCode >= 71 && rawWeatherCode <= 77) || rawWeatherCode === 85 || rawWeatherCode === 86);

  if (tempC === null || Number.isNaN(tempC)) {
    if (desc.includes('rain') || desc.includes('drizzle') || desc.includes('shower')) {
      return { condition: 'Rainy / Humid', seasonTag: 'monsoon' };
    }
    if (desc.includes('snow') || desc.includes('cold') || desc.includes('freez')) {
      return { condition: 'Cold', seasonTag: 'winter' };
    }
    return { condition: 'Mild', seasonTag: 'festive' };
  }

  if (isSnowCode || tempC < 15) {
    return { condition: isSnowCode ? 'Cold & Snowy' : 'Cold', seasonTag: 'winter' };
  }
  if (isRainCode || desc.includes('rain') || desc.includes('thunder') || desc.includes('shower')) {
    return {
      condition: tempC >= 26 ? 'Humid & Rainy' : 'Cool & Rainy',
      seasonTag: 'monsoon',
    };
  }
  if (tempC <= 21) {
    return { condition: 'Cool & Crisp', seasonTag: 'festive' };
  }
  if (tempC <= 27) {
    return { condition: 'Mild / Pleasant', seasonTag: 'festive' };
  }
  if (tempC <= 34) {
    return { condition: 'Warm', seasonTag: 'summer' };
  }
  return { condition: 'Hot', seasonTag: 'summer' };
}

function buildGeographicClimateFallback(areaName: string): LiveAreaWeatherInfo {
  const cleanArea = areaName.trim() || 'Pakistan';
  const lower = cleanArea.toLowerCase();
  const month = new Date().getMonth(); // 0=Jan .. 11=Dec

  const isNorthernColdHills =
    /\b(murree|muree|swat|hunza|skardu|gilgit|chitral|naran|kaghan|abbottabad|muzaffarabad|ziarat|kalam|nathia|quetta)\b/i.test(
      lower
    );
  const isCoastalHot = /\b(karachi|hyderabad|gwadar|sukkur|multan|bahawalpur|larkana|rahim\s*yar\s*khan|turbat|jacobabad)\b/i.test(lower);
  const isMonsoonMonth = month === 6 || month === 7; // Jul-Aug
  const isWinterMonth = month === 11 || month === 0 || month === 1; // Dec-Feb
  const isPeakSummerMonth = month >= 4 && month <= 8; // May-Sep

  let estimatedTemp = 24;
  let condition = 'Mild / Pleasant';
  let seasonTag: LiveAreaWeatherInfo['seasonTag'] = 'festive';

  if (isNorthernColdHills) {
    estimatedTemp = isWinterMonth ? 6 : isPeakSummerMonth ? 19 : 13;
    if (estimatedTemp < 15) {
      condition = 'Cold';
      seasonTag = 'winter';
    } else {
      condition = 'Cool & Pleasant';
      seasonTag = 'festive';
    }
  } else if (isCoastalHot) {
    estimatedTemp = isWinterMonth ? 22 : isMonsoonMonth ? 32 : isPeakSummerMonth ? 35 : 29;
    if (isMonsoonMonth) {
      condition = 'Warm & Humid';
      seasonTag = 'monsoon';
    } else if (estimatedTemp >= 28) {
      condition = estimatedTemp >= 34 ? 'Hot' : 'Warm';
      seasonTag = 'summer';
    } else {
      condition = 'Pleasant';
      seasonTag = 'festive';
    }
  } else {
    estimatedTemp = isWinterMonth ? 12 : isMonsoonMonth ? 33 : isPeakSummerMonth ? 35 : 24;
    if (estimatedTemp < 15) {
      condition = 'Cold';
      seasonTag = 'winter';
    } else if (isMonsoonMonth) {
      condition = 'Warm & Humid';
      seasonTag = 'monsoon';
    } else if (estimatedTemp >= 28) {
      condition = estimatedTemp >= 34 ? 'Hot' : 'Warm';
      seasonTag = 'summer';
    } else {
      condition = 'Mild / Pleasant';
      seasonTag = 'festive';
    }
  }

  return {
    area: cleanArea,
    tempC: estimatedTemp,
    condition,
    seasonTag,
    source: 'climate_fallback',
    summary: `${cleanArea} • ~${estimatedTemp}°C (${condition} seasonal estimate)`,
  };
}

function classifySmogLevel(pm25: number | null, usAqi: number | null): 'Low' | 'Moderate' | 'High' | 'Hazardous' | null {
  if (pm25 === null && usAqi === null) return null;
  if ((pm25 !== null && pm25 >= 150) || (usAqi !== null && usAqi >= 201)) return 'Hazardous';
  if ((pm25 !== null && pm25 >= 55) || (usAqi !== null && usAqi >= 151)) return 'High';
  if ((pm25 !== null && pm25 >= 25) || (usAqi !== null && usAqi >= 75)) return 'Moderate';
  return 'Low';
}

async function fetchOpenMeteoAirQuality(lat: number, lon: number): Promise<{
  pm25: number | null;
  usAqi: number | null;
  smogLevel: 'Low' | 'Moderate' | 'High' | 'Hazardous' | null;
}> {
  try {
    const aqiUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=pm2_5,us_aqi`;
    const aqiData = await fetchJsonWithAbort<any>(aqiUrl, API_TIMEOUT_MS);
    const rawPm25 = aqiData?.current?.pm2_5;
    const rawUsAqi = aqiData?.current?.us_aqi;
    const pm25 = typeof rawPm25 === 'number' && Number.isFinite(rawPm25) ? Math.round(rawPm25 * 10) / 10 : null;
    const usAqi = typeof rawUsAqi === 'number' && Number.isFinite(rawUsAqi) ? Math.round(rawUsAqi) : null;
    return {
      pm25,
      usAqi,
      smogLevel: classifySmogLevel(pm25, usAqi),
    };
  } catch {
    return { pm25: null, usAqi: null, smogLevel: null };
  }
}

export async function fetchAreaWeather(areaName: string): Promise<LiveAreaWeatherInfo> {
  const cleanArea = String(areaName || '').trim();
  if (!cleanArea) {
    return buildGeographicClimateFallback('Pakistan');
  }

  const cacheKey = `${WEATHER_CACHE_PREFIX}${cleanArea.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
  const cachedWeather = readTimedLocalCache<LiveAreaWeatherInfo>(cacheKey);
  if (cachedWeather?.area) {
    return cachedWeather;
  }

  const dictCoords = resolveCityCoordsFromDictionary(cleanArea);
  let resolvedCoords: { canonical: string; lat: number; lon: number } | null = dictCoords;

  // Weather API 1: Open-Meteo Forecast + Air Quality (PM2.5 Smog & Humidity/Habs)
  try {
    if (!resolvedCoords) {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        cleanArea
      )}&count=1&format=json`;
      const geoData = await fetchJsonWithAbort<any>(geoUrl, API_TIMEOUT_MS);
      const place = Array.isArray(geoData?.results) ? geoData.results[0] : null;
      if (place && typeof place.latitude === 'number' && typeof place.longitude === 'number') {
        resolvedCoords = {
          canonical: String(place.name || cleanArea).trim(),
          lat: place.latitude,
          lon: place.longitude,
        };
      }
    }

    if (resolvedCoords) {
      const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${resolvedCoords.lat}&longitude=${resolvedCoords.lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&current_weather=true`;
      const [forecast, airQuality] = await Promise.all([
        fetchJsonWithAbort<any>(forecastUrl, API_TIMEOUT_MS),
        fetchOpenMeteoAirQuality(resolvedCoords.lat, resolvedCoords.lon),
      ]);
      const rawTemp = forecast?.current?.temperature_2m ?? forecast?.current_weather?.temperature;
      const weatherCode = forecast?.current?.weather_code ?? forecast?.current_weather?.weathercode;
      const rawHumidity = forecast?.current?.relative_humidity_2m;
      const rawWind = forecast?.current?.wind_speed_10m ?? forecast?.current_weather?.windspeed;
      const humidityPct =
        typeof rawHumidity === 'number' && Number.isFinite(rawHumidity) ? Math.round(rawHumidity) : null;
      const windKmh =
        typeof rawWind === 'number' && Number.isFinite(rawWind) ? Math.round(rawWind) : null;

      if (typeof rawTemp === 'number' && Number.isFinite(rawTemp)) {
        const tempC = Math.round(rawTemp);
        let { condition, seasonTag } = classifyTempAndCondition(tempC, weatherCode);
        if (humidityPct !== null && humidityPct >= 68 && tempC >= 27 && seasonTag === 'summer') {
          condition = 'Warm & Humid (Habs)';
          seasonTag = 'monsoon';
        }
        const result: LiveAreaWeatherInfo = {
          area: resolvedCoords.canonical,
          tempC,
          condition,
          seasonTag,
          humidityPct,
          windKmh,
          pm25: airQuality.pm25,
          usAqi: airQuality.usAqi,
          smogLevel: airQuality.smogLevel,
          source: 'open-meteo',
          summary: `${resolvedCoords.canonical} • ${tempC}°C (${condition})`,
        };
        writeTimedLocalCache(cacheKey, result);
        return result;
      }
    }
  } catch {
    // Silent fallback to wttr.in
  }

  // Weather API 2: wttr.in Free JSON Weather API
  try {
    const wttrUrl = `https://wttr.in/${encodeURIComponent(resolvedCoords?.canonical || cleanArea)}?format=j1`;
    const [wttrData, airQuality] = await Promise.all([
      fetchJsonWithAbort<any>(wttrUrl, API_TIMEOUT_MS),
      resolvedCoords
        ? fetchOpenMeteoAirQuality(resolvedCoords.lat, resolvedCoords.lon)
        : Promise.resolve({ pm25: null, usAqi: null, smogLevel: null }),
    ]);
    const current = Array.isArray(wttrData?.current_condition) ? wttrData.current_condition[0] : null;
    if (current && current.temp_C !== undefined) {
      const tempC = Math.round(parseFloat(String(current.temp_C)));
      const humidityRaw = parseFloat(String(current.humidity));
      const windRaw = parseFloat(String(current.windspeedKmph));
      const desc = current?.weatherDesc?.[0]?.value || '';
      const { condition, seasonTag } = classifyTempAndCondition(
        Number.isFinite(tempC) ? tempC : null,
        undefined,
        desc
      );
      const label = resolvedCoords?.canonical || cleanArea;
      const result: LiveAreaWeatherInfo = {
        area: label,
        tempC: Number.isFinite(tempC) ? tempC : null,
        condition,
        seasonTag,
        humidityPct: Number.isFinite(humidityRaw) ? Math.round(humidityRaw) : null,
        windKmh: Number.isFinite(windRaw) ? Math.round(windRaw) : null,
        pm25: airQuality.pm25,
        usAqi: airQuality.usAqi,
        smogLevel: airQuality.smogLevel,
        source: 'wttr',
        summary: `${label} • ${Number.isFinite(tempC) ? `${tempC}°C ` : ''}(${condition})`,
      };
      writeTimedLocalCache(cacheKey, result);
      return result;
    }
  } catch {
    // Silent fallback to 7Timer!
  }

  // Weather API 3: 7Timer! Free Zero-Key Forecast API
  if (resolvedCoords) {
    try {
      const sevenTimerUrl = `https://www.7timer.info/bin/civillight.php?lon=${resolvedCoords.lon}&lat=${resolvedCoords.lat}&ac=0&unit=metric&output=json`;
      const [stData, airQuality] = await Promise.all([
        fetchJsonWithAbort<any>(sevenTimerUrl, API_TIMEOUT_MS),
        fetchOpenMeteoAirQuality(resolvedCoords.lat, resolvedCoords.lon),
      ]);
      const today = Array.isArray(stData?.dataseries) ? stData.dataseries[0] : null;
      const tMax = Number(today?.temp2m?.max);
      const tMin = Number(today?.temp2m?.min);
      const rawWeather = String(today?.weather || '').toLowerCase();
      if (Number.isFinite(tMax) || Number.isFinite(tMin)) {
        const tempC =
          Number.isFinite(tMax) && Number.isFinite(tMin)
            ? Math.round((tMax + tMin) / 2)
            : Math.round(Number.isFinite(tMax) ? tMax : tMin);
        const mappedDesc = rawWeather.includes('rain') || rawWeather.includes('shower') || rawWeather.includes('ts')
          ? 'rain'
          : rawWeather.includes('snow')
          ? 'snow'
          : rawWeather;
        const { condition, seasonTag } = classifyTempAndCondition(tempC, undefined, mappedDesc);
        const result: LiveAreaWeatherInfo = {
          area: resolvedCoords.canonical,
          tempC,
          condition,
          seasonTag,
          pm25: airQuality.pm25,
          usAqi: airQuality.usAqi,
          smogLevel: airQuality.smogLevel,
          source: '7timer',
          summary: `${resolvedCoords.canonical} • ${tempC}°C (${condition})`,
        };
        writeTimedLocalCache(cacheKey, result);
        return result;
      }
    } catch {
      // Silent fallback to geographic climate object
    }
  }

  // Final Fallback: Geographic climate estimate (never throws)
  return buildGeographicClimateFallback(resolvedCoords?.canonical || cleanArea);
}

/**
 * 0ms Synchronous Weather & Area Cache Reader (never awaits network calls).
 * Reads 30-min localStorage cache; if absent for a known city, uses instant
 * seasonal estimate and refreshes live Open-Meteo/AQI silently in background.
 */
export function getCachedAreaAndWeatherSync(preferredArea?: string | null): {
  area: string | null;
  weather: LiveAreaWeatherInfo | null;
} {
  const cachedGeo = readTimedLocalCache<{ city?: string }>(GEO_CACHE_KEY);
  const targetArea =
    (typeof preferredArea === 'string' && preferredArea.trim()) ||
    cachedGeo?.city ||
    null;

  if (!targetArea) {
    return { area: null, weather: null };
  }

  const cacheKey = `${WEATHER_CACHE_PREFIX}${targetArea.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
  const cachedWeather = readTimedLocalCache<LiveAreaWeatherInfo>(cacheKey);
  if (cachedWeather?.area) {
    return { area: cachedWeather.area, weather: cachedWeather };
  }

  // Trigger live weather fetch silently in background for subsequent turns
  void fetchAreaWeather(targetArea).catch(() => null);
  const fallback = buildGeographicClimateFallback(targetArea);
  return { area: fallback.area, weather: fallback };
}

// ---------------------------------------------------------------------------
// 3. Color Harmony API (TheColorAPI + Local HSL Complementary/Neutral Fallback)
// ---------------------------------------------------------------------------
function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function hslToHex(h: number, s: number, l: number): string {
  const sNorm = Math.max(0, Math.min(100, s)) / 100;
  const lNorm = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * lNorm - 1)) * sNorm;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = lNorm - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;
  if (h >= 0 && h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }

  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function computeLocalColorHarmony(hexColor: string): {
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
} {
  const cleanMatch = String(hexColor || '').trim().match(/^#?([0-9a-f]{6})$/i);
  const primaryHex = cleanMatch ? `#${cleanMatch[1].toUpperCase()}` : '#0F4C3A';
  const { h, s, l } = hexToHsl(primaryHex);

  // Pakistani couture-friendly contrast: dark rich tones pair with warm ivory/gold, light tones pair with deep complementary slate/emerald
  const secondaryHex = l < 42 ? '#F4EFE6' : l > 78 ? '#1E293B' : hslToHex((h + 30) % 360, Math.max(15, s - 18), l > 50 ? 24 : 84);
  const accentHex = s < 20 ? '#C89B3C' : hslToHex((h + 180) % 360, Math.min(68, Math.max(30, s)), l < 45 ? 64 : 36);

  return { primaryHex, secondaryHex, accentHex };
}

export async function fetchColorHarmony(hexColor: string): Promise<{
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  palette: string[];
}> {
  const local = computeLocalColorHarmony(hexColor);
  const cleanHex = local.primaryHex.replace('#', '');
  const storageKey = `${COLOR_SCHEME_CACHE_PREFIX}${cleanHex}`;

  const cached = readTimedLocalCache<{
    primaryHex: string;
    secondaryHex: string;
    accentHex: string;
    palette: string[];
  }>(storageKey);
  if (cached?.primaryHex) {
    return cached;
  }

  try {
    const url = `https://www.thecolorapi.com/scheme?hex=${cleanHex}&mode=analogic&count=3`;
    const data = await fetchJsonWithAbort<any>(url, API_TIMEOUT_MS);
    const colors = Array.isArray(data?.colors)
      ? data.colors
          .map((c: any) => String(c?.hex?.value || '').trim().toUpperCase())
          .filter((h: string) => /^#[0-9A-F]{6}$/.test(h))
      : [];

    if (colors.length >= 2) {
      const secondaryCandidate = colors.find((c: string) => c !== local.primaryHex) || local.secondaryHex;
      const accentCandidate = colors[2] || local.accentHex;
      const result = {
        primaryHex: local.primaryHex,
        secondaryHex: secondaryCandidate,
        accentHex: accentCandidate,
        palette: Array.from(new Set([local.primaryHex, secondaryCandidate, accentCandidate])),
      };
      writeTimedLocalCache(storageKey, result);
      return result;
    }
  } catch {
    // Silent fallback to local HSL harmony math
  }

  return {
    ...local,
    palette: [local.primaryHex, local.secondaryHex, local.accentHex],
  };
}

// ---------------------------------------------------------------------------
// 4. Live PKR Currency Converter (ExchangeRate API + 12h localStorage Cache)
// ---------------------------------------------------------------------------
const STATIC_TO_PKR_RATES: Record<string, number> = {
  USD: 278.5,
  GBP: 353.0,
  EUR: 301.0,
  AED: 75.8,
  SAR: 74.2,
  CAD: 201.0,
  AUD: 181.0,
  INR: 3.32,
};

async function getPkrExchangeRates(): Promise<Record<string, number>> {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const cachedRaw = window.localStorage.getItem(CURRENCY_CACHE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        if (
          cached &&
          typeof cached.timestamp === 'number' &&
          Date.now() - cached.timestamp < CURRENCY_CACHE_TTL_MS &&
          cached.rates &&
          typeof cached.rates === 'object'
        ) {
          return cached.rates;
        }
      }
    }
  } catch {
    // ignore storage errors
  }

  try {
    const data = await fetchJsonWithAbort<any>('https://open.er-api.com/v6/latest/PKR', API_TIMEOUT_MS);
    if (data?.result === 'success' && data?.rates && typeof data.rates === 'object') {
      const toPkr: Record<string, number> = { ...STATIC_TO_PKR_RATES };
      for (const code of Object.keys(STATIC_TO_PKR_RATES)) {
        const pkrToForeign = Number(data.rates[code]);
        if (Number.isFinite(pkrToForeign) && pkrToForeign > 0) {
          toPkr[code] = 1 / pkrToForeign;
        }
      }
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(
            CURRENCY_CACHE_KEY,
            JSON.stringify({ timestamp: Date.now(), rates: toPkr })
          );
        }
      } catch {
        // ignore storage errors
      }
      return toPkr;
    }
  } catch {
    // Silent fallback to static rates
  }

  return STATIC_TO_PKR_RATES;
}

export async function convertToPKR(amount: number, currency: string): Promise<number> {
  const cleanCode = String(currency || '').trim().toUpperCase();
  const rates = await getPkrExchangeRates();
  const rate = rates[cleanCode] || STATIC_TO_PKR_RATES[cleanCode] || 1;
  return Math.round(amount * rate);
}

export async function convertBudgetTextToPKR(promptText: string): Promise<{
  summary: string | null;
  convertedMaxPkr?: number;
}> {
  const text = String(promptText || '');
  if (!text) return { summary: null };

  const matches: Array<{ amount: number; currency: string; raw: string }> = [];

  // Prefix symbols: $100, £50, €80
  const prefixRx = /([$£€])\s*(\d{1,5}(?:[,\d]*)?(?:\.\d+)?)/g;
  let m: RegExpExecArray | null;
  while ((m = prefixRx.exec(text)) !== null) {
    const num = parseFloat(m[2].replace(/,/g, ''));
    if (Number.isFinite(num) && num > 0) {
      const currency = m[1] === '$' ? 'USD' : m[1] === '£' ? 'GBP' : 'EUR';
      matches.push({ amount: num, currency, raw: m[0] });
    }
  }

  // Suffix/Code patterns: 100 USD, 200 AED, 300 SAR, 50 GBP, 100 dollars, 50 pounds, 200 dirhams, 300 riyals
  const codeRx =
    /\b(\d{1,6}(?:[,\d]*)?(?:\.\d+)?)\s*(usd|dollars?|gbp|pounds?|aed|dirhams?|sar|riyals?|eur|euros?|cad|aud)\b/gi;
  while ((m = codeRx.exec(text)) !== null) {
    const num = parseFloat(m[1].replace(/,/g, ''));
    if (!Number.isFinite(num) || num <= 0) continue;
    const rawUnit = m[2].toLowerCase();
    const currency = rawUnit.startsWith('usd') || rawUnit.startsWith('dollar')
      ? 'USD'
      : rawUnit.startsWith('gbp') || rawUnit.startsWith('pound')
      ? 'GBP'
      : rawUnit.startsWith('aed') || rawUnit.startsWith('dirham')
      ? 'AED'
      : rawUnit.startsWith('sar') || rawUnit.startsWith('riyal')
      ? 'SAR'
      : rawUnit.startsWith('eur')
      ? 'EUR'
      : rawUnit.toUpperCase();
    matches.push({ amount: num, currency, raw: m[0] });
  }

  if (matches.length === 0) return { summary: null };

  const conversions: string[] = [];
  let maxPkr = 0;
  for (const item of matches.slice(0, 3)) {
    const pkr = await convertToPKR(item.amount, item.currency);
    if (pkr > 0) {
      maxPkr = Math.max(maxPkr, pkr);
      conversions.push(`${item.amount} ${item.currency} ≈ PKR ${pkr.toLocaleString()}`);
    }
  }

  if (conversions.length === 0) return { summary: null };
  return {
    summary: conversions.join(', '),
    convertedMaxPkr: maxPkr > 0 ? maxPkr : undefined,
  };
}

/**
 * 0ms Synchronous PKR Currency Converter using cached rates or instant static rates.
 * Refreshes ExchangeRate API silently in background when cache is missing/stale.
 */
export function convertBudgetTextToPKRSync(promptText: string): {
  summary: string | null;
  convertedMaxPkr?: number;
} {
  const text = String(promptText || '');
  if (!text) return { summary: null };

  let rates: Record<string, number> = STATIC_TO_PKR_RATES;
  let needsRefresh = true;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const cachedRaw = window.localStorage.getItem(CURRENCY_CACHE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        if (
          cached &&
          typeof cached.timestamp === 'number' &&
          Date.now() - cached.timestamp < CURRENCY_CACHE_TTL_MS &&
          cached.rates &&
          typeof cached.rates === 'object'
        ) {
          rates = cached.rates;
          needsRefresh = false;
        }
      }
    }
  } catch {
    // ignore storage errors
  }

  const matches: Array<{ amount: number; currency: string }> = [];
  const prefixRx = /([$£€])\s*(\d{1,5}(?:[,\d]*)?(?:\.\d+)?)/g;
  let m: RegExpExecArray | null;
  while ((m = prefixRx.exec(text)) !== null) {
    const num = parseFloat(m[2].replace(/,/g, ''));
    if (Number.isFinite(num) && num > 0) {
      const currency = m[1] === '$' ? 'USD' : m[1] === '£' ? 'GBP' : 'EUR';
      matches.push({ amount: num, currency });
    }
  }

  const codeRx =
    /\b(\d{1,6}(?:[,\d]*)?(?:\.\d+)?)\s*(usd|dollars?|gbp|pounds?|aed|dirhams?|sar|riyals?|eur|euros?|cad|aud)\b/gi;
  while ((m = codeRx.exec(text)) !== null) {
    const num = parseFloat(m[1].replace(/,/g, ''));
    if (!Number.isFinite(num) || num <= 0) continue;
    const rawUnit = m[2].toLowerCase();
    const currency = rawUnit.startsWith('usd') || rawUnit.startsWith('dollar')
      ? 'USD'
      : rawUnit.startsWith('gbp') || rawUnit.startsWith('pound')
      ? 'GBP'
      : rawUnit.startsWith('aed') || rawUnit.startsWith('dirham')
      ? 'AED'
      : rawUnit.startsWith('sar') || rawUnit.startsWith('riyal')
      ? 'SAR'
      : rawUnit.startsWith('eur')
      ? 'EUR'
      : rawUnit.toUpperCase();
    matches.push({ amount: num, currency });
  }

  if (matches.length === 0) return { summary: null };

  if (needsRefresh) {
    void getPkrExchangeRates().catch(() => null);
  }

  const conversions: string[] = [];
  let maxPkr = 0;
  for (const item of matches.slice(0, 3)) {
    const rate = rates[item.currency] || STATIC_TO_PKR_RATES[item.currency] || 1;
    const pkr = Math.round(item.amount * rate);
    if (pkr > 0) {
      maxPkr = Math.max(maxPkr, pkr);
      conversions.push(`${item.amount} ${item.currency} ≈ PKR ${pkr.toLocaleString()}`);
    }
  }

  if (conversions.length === 0) return { summary: null };
  return {
    summary: conversions.join(', '),
    convertedMaxPkr: maxPkr > 0 ? maxPkr : undefined,
  };
}
