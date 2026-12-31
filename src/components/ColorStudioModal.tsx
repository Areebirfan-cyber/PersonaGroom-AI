import React, { useEffect, useState } from 'react';
import { Language, Gender, ColorSeasonResult } from '../types';
import { X, Sparkles, Palette, AlertCircle, ArrowRight, Loader2 } from 'lucide-react';
import { fetchSkinToneColorScheme } from '../services/groomingApis';

export type ColorStudioSkinTone =
  | 'fair-ivory'
  | 'light-wheatish'
  | 'warm-wheatish'
  | 'olive-dusky';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  gender: Gender;
  inferredGender?: 'men' | 'women' | 'unisex';
  initialSkinToneHint?: ColorStudioSkinTone;
  inferredOccasion?: string;
  onApplyPaletteToChat: (prompt: string) => void;
}

export const ColorStudioModal: React.FC<Props> = ({
  isOpen,
  onClose,
  language,
  gender,
  inferredGender,
  initialSkinToneHint,
  inferredOccasion,
  onApplyPaletteToChat,
}) => {
  const effectiveGender =
    gender !== 'auto'
      ? gender
      : inferredGender && inferredGender !== 'unisex'
      ? inferredGender
      : 'auto';

  const [skinTone, setSkinTone] = useState<string>(initialSkinToneHint || 'warm-wheatish');
  const [veinColor, setVeinColor] = useState('green');
  const [sunReaction, setSunReaction] = useState('tans');
  const [metalPref, setMetalPref] = useState('gold');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ColorSeasonResult | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (initialSkinToneHint && initialSkinToneHint !== skinTone) {
      setSkinTone(initialSkinToneHint);
      setResult(null);
    }
  }, [isOpen, initialSkinToneHint]);

  if (!isOpen) return null;

  const isUrdu = language === 'ur';

  const handleAnalyze = async () => {
    setLoading(true);
    const schemePromise = fetchSkinToneColorScheme({ skinTone }).catch(() => null);
    try {
      const res = await fetch('/api/agent/color-palette', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skinTone,
          veinColor,
          sunReaction,
          metalPref,
          language,
          gender: effectiveGender,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setResult(data);
      } else {
        throw new Error('Fallback to local');
      }
    } catch {
      const scheme = await schemePromise;
      const isWarm = veinColor === 'green' || metalPref === 'gold';
      const apiColors =
        scheme?.palette?.map((sw, idx) => ({
          name: sw.name,
          hex: sw.hex,
          reason:
            idx === 0
              ? 'Primary skin-matched shade for kurtas & tops'
              : idx === 1
              ? 'Harmonious secondary shade for waistcoats & dupattas'
              : 'Balanced accent tone for accessories & borders',
        })) || [];

      const defaultBest = isWarm
        ? [
            { name: 'Mustard Gold (Zard)', hex: '#D4AF37', reason: 'Makes warm skin look bright and fresh' },
            { name: 'Emerald / Dark Green (Sabz)', hex: '#1C3F3A', reason: 'Looks crisp and lively on wheatish skin' },
            { name: 'Warm Rust / Brown', hex: '#A0522D', reason: 'Adds natural warmth to your face' },
            { name: 'Deep Maroon / Jamani', hex: '#800020', reason: 'Classic Pakistani wedding favorite' },
            { name: 'Cream / Off-White', hex: '#FDFBF7', reason: 'Looks softer and cleaner than harsh white' },
          ]
        : [
            { name: 'Royal Blue', hex: '#002366', reason: 'Gives a clean, bright look on cool skin' },
            { name: 'Charcoal Grey', hex: '#2C3E50', reason: 'Easy, neat color for daily and formal wear' },
            { name: 'Soft Baby Pink', hex: '#FAD2E1', reason: 'Looks gentle and fresh on your skin' },
            { name: 'Pure White (Kora Latha)', hex: '#FFFFFF', reason: 'Always looks sharp and clean' },
            { name: 'Deep Purple', hex: '#4B0082', reason: 'Rich party color for evening events' },
          ];

      const mergedBest =
        apiColors.length > 0
          ? [...apiColors, ...defaultBest].slice(0, 5)
          : defaultBest;

      const fallbackResult: ColorSeasonResult = {
        undertone: isWarm ? 'Warm Golden Skin' : 'Cool Rosy Skin',
        season: isWarm ? 'Warm Earth & Rich Colors' : 'Crisp & Cool Jewel Colors',
        bestColors: mergedBest,
        avoidColors: isWarm
          ? [
              { name: 'Dull Light Grey', hex: '#A8A8A8', reason: 'Can make warm skin look tired' },
              { name: 'Bright Neon Green', hex: '#39FF14', reason: 'Too harsh next to natural skin' },
              { name: 'Very Pale Icy Blue', hex: '#B0E0E6', reason: 'Can make your face look washed out' },
            ]
          : [
              { name: 'Muddy Mustard', hex: '#B5A642', reason: 'Does not match cool pinkish skin well' },
              { name: 'Bright Orange', hex: '#FF7F50', reason: 'Can make skin look slightly yellow' },
              { name: 'Dull Khaki', hex: '#C3B091', reason: 'Looks a bit flat on cool skin' },
            ],
        bestMetal: isWarm ? 'Yellow Gold & Warm Brass' : 'Silver, White Gold & Pearls',
        culturalInsight:
          'Rich green, maroon, and warm cream shades reflect warm light onto South Asian skin, helping your face look fresh and bright in daylight and wedding photos.',
        summary: isWarm
          ? 'Warm earthy shades, deep greens, and gold accents suit your skin best.'
          : 'Deep blues, crisp whites, soft pinks, and silver accents suit your skin best.',
      };
      setResult(fallbackResult);
    } finally {
      setLoading(false);
    }
  };

  const applyColors = () => {
    if (!result) return;
    const names = result.bestColors.map((c) => c.name).join(', ');
    const targetAudience =
      effectiveGender === 'women'
        ? 'women'
        : effectiveGender === 'men'
        ? 'men'
        : 'everyday wear';
    const occasionNote = inferredOccasion ? ` for ${inferredOccasion}` : '';
    const prompt = `Suggest a simple outfit${occasionNote} using colors that suit my skin (${result.undertone} - ${names}) for ${targetAudience}.`;
    onApplyPaletteToChat(prompt);
    onClose();
  };

  return (
    <div className="atelier-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
      <div
        className={`liquid-glass-card atelier-modal-enter relative flex max-h-[92vh] w-full max-w-3xl flex-col rounded-[26px] border border-border text-foreground shadow-2xl overflow-hidden ${
          isUrdu ? 'font-urdu text-right' : ''
        }`}
        dir={isUrdu ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="atelier-modal-header flex items-center justify-between px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-primary/30 bg-primary/12 text-primary shrink-0">
              <Palette className="h-4 w-4" />
            </span>
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight">
              {isUrdu ? 'رنگ اور جلد کی رہنمائی' : 'Skin & Color Guide'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="liquid-glass-pill rounded-xl border p-1.5 text-muted-foreground hover:text-foreground transition cursor-pointer"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Quiz controls */}
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-bold uppercase tracking-wider text-muted-foreground mb-2">
                1. Your Skin Complexion Tone
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'fair-ivory', label: 'Fair Ivory' },
                  { id: 'light-wheatish', label: 'Light Wheatish' },
                  { id: 'warm-wheatish', label: 'Warm Wheatish (گندمی)' },
                  { id: 'olive-dusky', label: 'Deep Olive / Dusky' },
                ].map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setSkinTone(item.id)}
                    className={`rounded-xl border p-2.5 text-sm font-medium transition cursor-pointer ${
                      skinTone === item.id
                        ? 'border-primary bg-gradient-brand text-primary-foreground shadow-sm'
                        : 'liquid-glass-subcard border-border hover:border-primary/45'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className={`grid grid-cols-1 ${effectiveGender === 'women' ? 'sm:grid-cols-2' : ''} gap-4`}>
              <div>
                <label className="block text-sm font-bold uppercase tracking-wider text-muted-foreground mb-2">
                  2. Wrist Vein Color in Daylight
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'green', label: 'Greenish (Warm)' },
                    { id: 'blue', label: 'Blue/Purple (Cool)' },
                    { id: 'mixed', label: 'Both / Neutral' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      onClick={() => setVeinColor(item.id)}
                      className={`rounded-xl border p-2 text-sm font-medium transition cursor-pointer ${
                        veinColor === item.id
                          ? 'border-primary bg-gradient-brand text-primary-foreground'
                          : 'liquid-glass-subcard border-border hover:border-primary/45'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {effectiveGender === 'women' && (
                <div>
                  <label className="block text-sm font-bold uppercase tracking-wider text-muted-foreground mb-2">
                    3. Jewelry Metal Affinity
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'gold', label: 'Yellow Gold / Kundan' },
                      { id: 'silver', label: 'Silver / Polki / Pearls' },
                    ].map((item) => (
                      <button
                        key={item.id}
                        onClick={() => setMetalPref(item.id)}
                        className={`rounded-xl border p-2 text-sm font-medium transition cursor-pointer ${
                          metalPref === item.id
                            ? 'border-primary bg-gradient-brand text-primary-foreground'
                            : 'liquid-glass-subcard border-border hover:border-primary/45'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={handleAnalyze}
              disabled={loading}
              className="atelier-cta-sheen w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-brand py-3 text-sm font-semibold text-primary-foreground shadow-elegant hover:opacity-92 transition disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Analyzing Undertone & Generating Swatches...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Analyze Undertone & Reveal My Custom Palette</span>
                </>
              )}
            </button>
          </div>

          {/* Results section */}
          {result && (
            <div className="liquid-glass-subcard rounded-2xl border border-border p-5 space-y-5 animate-in fade-in duration-300">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
                <div>
                  <span className="text-sm uppercase font-bold tracking-wider text-primary">
                    Identified Season
                  </span>
                  <h3 className="font-display text-sm font-bold">{result.season}</h3>
                  <p className="text-sm text-muted-foreground">Undertone: {result.undertone}</p>
                </div>
                <div className="liquid-glass-pill rounded-xl border border-border px-3 py-1.5 text-sm font-medium text-foreground">
                  Best Metal: <strong className="text-primary">{result.bestMetal}</strong>
                </div>
              </div>

              {/* Best Colors */}
              <div>
                <p className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-2.5">
                  Top Flattering Colors for Your Complexion:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {result.bestColors.map((color, idx) => (
                    <div
                      key={idx}
                      className="liquid-glass-subcard flex items-center gap-3 rounded-xl border border-border p-2.5"
                    >
                      <span
                        className="h-9 w-9 shrink-0 rounded-lg border border-black/15 shadow-inner"
                        style={{ backgroundColor: color.hex }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold truncate text-foreground">{color.name}</p>
                        <p className="text-sm text-muted-foreground truncate">{color.hex}</p>
                        <p className="text-sm text-muted-foreground line-clamp-1">{color.reason}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Avoid Colors */}
              <div>
                <p className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-2.5 flex items-center gap-1.5">
                  <AlertCircle size={14} className="text-destructive" />
                  Colors to Avoid (Can Wash Out Skin):
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {result.avoidColors.map((color, idx) => (
                    <div
                      key={idx}
                      className="liquid-glass-subcard flex items-center gap-2.5 rounded-xl border border-border/80 p-2 opacity-85"
                    >
                      <span
                        className="h-7 w-7 shrink-0 rounded-md border border-black/15"
                        style={{ backgroundColor: color.hex }}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{color.name}</p>
                        <p className="text-sm text-muted-foreground truncate">{color.reason}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Cultural advice */}
              <div className="liquid-glass-subcard rounded-xl border border-border p-3.5 text-sm space-y-1">
                <span className="font-semibold text-primary block">Pakistani Cultural Styling Insight:</span>
                <p className="text-muted-foreground leading-relaxed">{result.culturalInsight}</p>
              </div>

              {/* Action */}
              <button
                onClick={applyColors}
                className="atelier-cta-sheen w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-brand py-2.5 text-sm font-semibold text-primary-foreground shadow-elegant hover:opacity-92 transition cursor-pointer"
              >
                <span>Style an Outfit with This Palette in AI Agent</span>
                <ArrowRight size={14} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
