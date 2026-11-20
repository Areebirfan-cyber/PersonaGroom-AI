import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  TrendingUp,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  ArrowUpRight,
} from 'lucide-react';
import { Gender, Season } from '../types';

export interface WeeklyTrendColor {
  name: string;
  hex: string;
  occasion: string;
  fabric: string;
  pairing: string;
}

export interface WeeklyTrendsResponse {
  weekLabel: string;
  headline: string;
  weddingColors: WeeklyTrendColor[];
  seasonalColors: WeeklyTrendColor[];
  editorialInsights: string[];
  sources: Array<{ title: string; url: string }>;
  searchQueries?: string[];
  season?: string;
  updatedAt?: string;
  fromCache?: boolean;
}

interface WeeklyTrendsPanelProps {
  season: Season;
  gender: Gender;
  onConsultTrend: (params: {
    category: 'wedding' | 'seasonal';
    trend: WeeklyTrendColor;
  }) => void;
}

const TRENDS_STORAGE_PREFIX = 'pg_weekly_trends_cache_v1_';
const TRENDS_CACHE_TTL_MS = 20 * 60 * 1000;

const CURATED_WEDDING_COLORS: WeeklyTrendColor[] = [
  {
    name: 'Deep Maroon & Antique Gold',
    hex: '#7A1C24',
    occasion: 'Barat',
    fabric: 'Raw Silk / Velvet',
    pairing: 'Antique zardozi accents, tan leather khussa & oud fragrance',
  },
  {
    name: 'Royal Emerald & Champagne',
    hex: '#064E3B',
    occasion: 'Walima / Nikkah',
    fabric: 'Jamawar / Organza',
    pairing: 'Champagne tissue accents, brushed brass hardware & suede loafers',
  },
  {
    name: 'Burnt Terracotta & Rust',
    hex: '#B45309',
    occasion: 'Mehndi / Dholki',
    fabric: 'Cotton Karandi / Raw Silk',
    pairing: 'Handwoven shawl, earthy Peshawari chappal & saffron amber',
  },
  {
    name: 'Plum & Silver Zari',
    hex: '#581C87',
    occasion: 'Evening Reception',
    fabric: 'Velvet / Katan Silk',
    pairing: 'Silver tilla trim, pearl studs & dark espresso dress shoes',
  },
  {
    name: 'Ivory Pearl & Rose Gold',
    hex: '#F5F0E6',
    occasion: 'Daytime Nikkah',
    fabric: 'Boski / Tissue Silk',
    pairing: 'Rose-gold watch, ivory churidar & white musk attar',
  },
];

const CURATED_SEASONAL_COLORS: WeeklyTrendColor[] = [
  {
    name: 'Powder Blue & Crisp White',
    hex: '#93C5FD',
    occasion: 'Daytime Smart',
    fabric: 'Swiss Lawn / Giza Cotton',
    pairing: 'Tan suede loafers, silver dial watch & bergamot mist',
  },
  {
    name: 'Olive Sage & Sand',
    hex: '#4D7C0F',
    occasion: 'Uni & Smart Casual',
    fabric: 'Wash & Wear / Linen',
    pairing: 'Sandstone chinos or shalwar with matte brown moccasins',
  },
  {
    name: 'Charcoal Slate & Espresso',
    hex: '#334155',
    occasion: 'Corporate / Evening',
    fabric: 'Karandi / Tropical Wool',
    pairing: 'Espresso Chelsea boots, leather belt & cedarwood scent',
  },
  {
    name: 'Mustard Ochre & Cream',
    hex: '#D97706',
    occasion: 'Daytime Festive',
    fabric: 'Textured Cotton / Khaddar',
    pairing: 'Cream straight trouser, handcrafted khussa & warm spices',
  },
  {
    name: 'Classic Midnight Navy',
    hex: '#1E3A8A',
    occasion: 'Formal & Jummah',
    fabric: 'Boski / Fine Suiting',
    pairing: 'Crisp pocket square, cognac oxfords & clean taper fit',
  },
];

function getCuratedTrendsPayload(season: Season): WeeklyTrendsResponse {
  const dateLabel = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return {
    weekLabel: `${dateLabel} Couture Edit`,
    headline: 'Pakistani couture pairs jewel heritage shades with crisp luminous neutrals.',
    weddingColors: CURATED_WEDDING_COLORS,
    seasonalColors: CURATED_SEASONAL_COLORS,
    editorialInsights: [
      'Clean matte textures with tonal resham and restrained antique gold borders define current Lahore & Karachi runways.',
      'Tailored mandarin ban collars paired with crisp ankle-length trousers keep both festive and seasonal looks sharp.',
    ],
    sources: [],
    season,
    updatedAt: new Date().toISOString(),
  };
}

function safeExtractTrendsPayload(raw: string, season: Season): WeeklyTrendsResponse | null {
  try {
    const direct = JSON.parse(raw);
    if (direct && (Array.isArray(direct.weddingColors) || Array.isArray(direct.seasonalColors))) {
      return normalizeTrendsPayload(direct, season);
    }
  } catch {
    const match = raw.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
    if (match) {
      try {
        const extracted = JSON.parse(match[0]);
        if (Array.isArray(extracted)) {
          return normalizeTrendsPayload({ weddingColors: extracted, seasonalColors: [] }, season);
        }
        if (extracted && (Array.isArray(extracted.weddingColors) || Array.isArray(extracted.seasonalColors))) {
          return normalizeTrendsPayload(extracted, season);
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

function normalizeTrendsPayload(raw: any, season: Season): WeeklyTrendsResponse {
  const fallback = getCuratedTrendsPayload(season);
  const normalizeList = (arr: any[], defaults: WeeklyTrendColor[]) => {
    const src = Array.isArray(arr) && arr.length > 0 ? arr : defaults;
    return src.slice(0, 5).map((item, idx) => {
      const fb = defaults[idx % defaults.length];
      const hex = String(item?.hex || '').trim();
      return {
        name: String(item?.name || fb.name).trim(),
        hex: /^#[0-9A-Fa-f]{6}$/.test(hex) ? hex : fb.hex,
        occasion: String(item?.occasion || fb.occasion).trim(),
        fabric: String(item?.fabric || fb.fabric).trim(),
        pairing: String(item?.pairing || fb.pairing).trim(),
      };
    });
  };

  return {
    weekLabel: String(raw?.weekLabel || fallback.weekLabel).trim(),
    headline: String(raw?.headline || fallback.headline).trim(),
    weddingColors: normalizeList(raw?.weddingColors, CURATED_WEDDING_COLORS),
    seasonalColors: normalizeList(raw?.seasonalColors, CURATED_SEASONAL_COLORS),
    editorialInsights:
      Array.isArray(raw?.editorialInsights) && raw.editorialInsights.length > 0
        ? raw.editorialInsights.map((s: any) => String(s || '').trim()).filter(Boolean).slice(0, 3)
        : fallback.editorialInsights,
    sources: Array.isArray(raw?.sources) ? raw.sources.slice(0, 3) : [],
    searchQueries: Array.isArray(raw?.searchQueries) ? raw.searchQueries : [],
    season,
    updatedAt: raw?.updatedAt || new Date().toISOString(),
  };
}

function readCachedTrends(season: Season, gender: Gender): { data: WeeklyTrendsResponse; fresh: boolean } | null {
  try {
    const raw = localStorage.getItem(`${TRENDS_STORAGE_PREFIX}${season}_${gender}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.data) return null;
    const normalized = normalizeTrendsPayload(parsed.data, season);
    const fresh = typeof parsed.timestamp === 'number' && Date.now() - parsed.timestamp < TRENDS_CACHE_TTL_MS;
    return { data: normalized, fresh };
  } catch {
    return null;
  }
}

function writeCachedTrends(season: Season, gender: Gender, data: WeeklyTrendsResponse): void {
  try {
    localStorage.setItem(
      `${TRENDS_STORAGE_PREFIX}${season}_${gender}`,
      JSON.stringify({ timestamp: Date.now(), data })
    );
  } catch {
    // ignore storage quota limits
  }
}

export const WeeklyTrendsPanel: React.FC<WeeklyTrendsPanelProps> = ({
  season,
  gender,
  onConsultTrend,
}) => {
  const [activeTab, setActiveTab] = useState<'wedding' | 'seasonal'>('wedding');
  const [isExpanded, setIsExpanded] = useState(true);
  const [trends, setTrends] = useState<WeeklyTrendsResponse>(() => {
    const cached = readCachedTrends(season, gender);
    return cached?.data || getCuratedTrendsPayload(season);
  });
  const [isLoading, setIsLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const fetchWeeklyTrends = useCallback(
    async (forceRefresh = false) => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      const cached = readCachedTrends(season, gender);
      if (!forceRefresh && cached?.fresh) {
        setTrends(cached.data);
        return;
      }

      setIsLoading(true);
      try {
        const res = await fetch('/api/agent/weekly-trends', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            season,
            gender,
            forceRefresh,
          }),
        });
        const rawText = await res.text();
        const parsed = res.ok ? safeExtractTrendsPayload(rawText, season) : null;

        if (parsed) {
          setTrends(parsed);
          writeCachedTrends(season, gender, parsed);
        } else {
          setTrends(cached?.data || getCuratedTrendsPayload(season));
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setTrends(cached?.data || getCuratedTrendsPayload(season));
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    },
    [season, gender]
  );

  useEffect(() => {
    const cached = readCachedTrends(season, gender);
    setTrends(cached?.data || getCuratedTrendsPayload(season));
    fetchWeeklyTrends(false);
    return () => {
      abortRef.current?.abort();
    };
  }, [season, gender, fetchWeeklyTrends]);

  const activeList =
    activeTab === 'wedding' ? trends.weddingColors || [] : trends.seasonalColors || [];

  return (
    <section
      aria-label="Weekly Fashion Trends"
      className="rounded-2xl border border-primary/25 bg-card/75 backdrop-blur-xl p-3 space-y-2.5 shadow-sm"
    >
      {/* Panel Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          className="flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
        >
          <TrendingUp size={13} className="text-primary shrink-0" strokeWidth={2} />
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary truncate">
            Weekly Fashion Trends
          </span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => fetchWeeklyTrends(true)}
            disabled={isLoading}
            title="Refresh weekly fashion trends"
            aria-label="Refresh weekly fashion trends"
            className="rounded-lg p-1 text-muted-foreground hover:bg-secondary hover:text-primary transition cursor-pointer disabled:opacity-45"
          >
            <RefreshCw size={12} className={isLoading ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-label={isExpanded ? 'Collapse Weekly Fashion Trends' : 'Expand Weekly Fashion Trends'}
            className="rounded-lg p-1 text-muted-foreground hover:bg-secondary hover:text-foreground transition cursor-pointer"
          >
            {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        </div>
      </div>

      {/* Collapsed Quick Preview */}
      {!isExpanded && (
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[11px] text-muted-foreground truncate">{trends.weekLabel}</span>
          <div className="flex items-center gap-1 shrink-0">
            {[...(trends.weddingColors || []), ...(trends.seasonalColors || [])]
              .slice(0, 5)
              .map((c, idx) => (
                <span
                  key={`${c.name}-${idx}`}
                  className="h-3.5 w-3.5 rounded-full border border-white/25 shadow-xs"
                  style={{ backgroundColor: c.hex }}
                  title={c.name}
                />
              ))}
          </div>
        </div>
      )}

      {/* Expanded Body */}
      {isExpanded && (
        <div className="space-y-2.5">
          {/* Sub-header & Week Headline */}
          {trends.weekLabel && (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
                <span className="font-semibold text-foreground/85 truncate">{trends.weekLabel}</span>
                <span className="shrink-0 capitalize">{season} Edit</span>
              </div>
              {trends.headline && (
                <p className="text-[11px] text-muted-foreground leading-snug">{trends.headline}</p>
              )}
            </div>
          )}

          {/* Segmented Wedding / Seasonal Color Switch */}
          <div
            role="tablist"
            aria-label="Trend Color Category"
            className="grid grid-cols-2 gap-1 rounded-xl bg-secondary/70 border border-border/70 p-0.5 text-[11px]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'wedding'}
              onClick={() => setActiveTab('wedding')}
              className={`rounded-lg py-1 font-semibold transition cursor-pointer ${
                activeTab === 'wedding'
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Wedding Colors
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'seasonal'}
              onClick={() => setActiveTab('seasonal')}
              className={`rounded-lg py-1 font-semibold transition cursor-pointer ${
                activeTab === 'seasonal'
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Seasonal Colors
            </button>
          </div>

          {/* Color Swatch List */}
          {activeList.length > 0 && (
            <div className="space-y-1.5">
              {activeList.map((item, idx) => (
                <button
                  key={`${item.name}-${idx}`}
                  type="button"
                  onClick={() =>
                    onConsultTrend({
                      category: activeTab,
                      trend: item,
                    })
                  }
                  className="group w-full flex items-start gap-2.5 rounded-xl border border-border/80 bg-background/45 p-2 text-left hover:border-primary/50 hover:bg-secondary/60 transition cursor-pointer"
                >
                  <span
                    className="mt-0.5 h-7 w-7 rounded-lg border border-white/25 shadow-sm shrink-0"
                    style={{ backgroundColor: item.hex }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold text-foreground truncate group-hover:text-primary transition-colors">
                        {item.name}
                      </span>
                      <ArrowUpRight
                        size={12}
                        className="text-muted-foreground group-hover:text-primary shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                      />
                    </div>
                    <p className="text-[10px] font-medium text-primary/90 truncate">
                      {item.occasion} · {item.fabric}
                    </p>
                    <p className="text-[10px] text-muted-foreground leading-snug line-clamp-2">
                      {item.pairing}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Editorial High-Fashion Insights */}
          {trends.editorialInsights && trends.editorialInsights.length > 0 && (
            <div className="border-t border-border/60 pt-2 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                High-Fashion Runway Notes
              </p>
              <ul className="space-y-1">
                {trends.editorialInsights.map((insight, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-1.5 text-[10px] text-muted-foreground leading-relaxed"
                  >
                    <span className="text-primary font-semibold shrink-0" aria-hidden="true">
                      ·
                    </span>
                    <span>{insight}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Grounded Google Search Sources */}
          {trends.sources && trends.sources.length > 0 && (
            <div className="border-t border-border/60 pt-2 space-y-1">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground/85">
                Editorial References
              </p>
              <div className="flex flex-col gap-1">
                {trends.sources.slice(0, 3).map((src, idx) => (
                  <a
                    key={idx}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[10px] text-primary hover:underline truncate"
                  >
                    <ExternalLink size={10} className="shrink-0" />
                    <span className="truncate">{src.title}</span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
