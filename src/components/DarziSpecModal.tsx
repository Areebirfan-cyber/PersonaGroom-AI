import React, { useEffect, useState } from 'react';
import { Language } from '../types';
import {
  DarziSlipData,
  EMPTY_TAILOR_NAAP,
  FitPreference,
  NAAP_FIELD_SPECS,
  TailorNaapFields,
} from '../utils/darziBlueprint';
import {
  X,
  Copy,
  Check,
  Printer,
  Scissors,
  Ruler,
  Sparkles,
  RotateCcw,
  Trash2,
  Loader2,
  Wand2,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  darziSlipData: DarziSlipData | null;
  onClearSlip: () => void;
  onAnalyzeOutfitPrompt: (prompt: string) => Promise<void>;
  isAnalyzingPrompt?: boolean;
  analyzeError?: string | null;
  language: Language;
}

const FIT_OPTIONS: Array<{ id: FitPreference; labelEn: string; labelUr: string }> = [
  { id: 'Slim', labelEn: 'Slim Fit', labelUr: 'سلم فٹ (Slim)' },
  { id: 'Regular', labelEn: 'Regular Fit', labelUr: 'ریگولر فٹ (Regular)' },
  { id: 'Relaxed', labelEn: 'Relaxed Fit', labelUr: 'آرام دہ کھلا (Relaxed)' },
];

const QUICK_OUTFIT_PROMPTS = [
  'Black cotton shalwar kameez for Eid',
  'Women pastel lawn 3-piece suit',
  'Cream kurta with dark green waistcoat',
];

export const DarziSpecModal: React.FC<Props> = ({
  isOpen,
  onClose,
  darziSlipData,
  onClearSlip,
  onAnalyzeOutfitPrompt,
  isAnalyzingPrompt = false,
  analyzeError = null,
  language,
}) => {
  const [copied, setCopied] = useState(false);
  const [naap, setNaap] = useState<TailorNaapFields>(EMPTY_TAILOR_NAAP);
  const [fitPreference, setFitPreference] = useState<FitPreference>('Regular');
  const [quickPrompt, setQuickPrompt] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (darziSlipData) {
      setFitPreference(darziSlipData.fitPreference || 'Regular');
      setNaap(EMPTY_TAILOR_NAAP);
      setCopied(false);
    } else {
      setQuickPrompt('');
      setNaap(EMPTY_TAILOR_NAAP);
      setCopied(false);
    }
  }, [isOpen, darziSlipData?.id]);

  if (!isOpen) return null;

  const isUrdu = [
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
  ].includes(language);
  const isRoman = language === 'roman';
  const isHindi = language === 'hi';
  const isBilingual = language === 'en_ur';
  const hasAnyNaap = Object.values(naap).some((v) => v.trim().length > 0);

  const labels = {
    modalTitle: isUrdu
      ? 'درزی ڈیزائن اور کپڑا پرچی'
      : isBilingual
      ? 'Darzi Slip | درزی سلائی پرچی'
      : isRoman
      ? 'Darzi Design & Fabric Slip | درزی پرچی'
      : 'Darzi Design & Fabric Slip',
    subtitle: isUrdu
      ? 'پرسونا گروم اے آئی · ڈیزائن، کپڑا اور ناپ کارڈ'
      : 'PersonaGroom AI · Design, Fabric & Tailor Card | ڈیزائن اور کپڑے کی تفصیل',
    clearResetBtn: isUrdu ? 'پرچی صاف کریں' : isBilingual ? 'Clear | صاف کریں' : 'Clear / Reset Slip',
    emptyTitle: isUrdu
      ? 'ابھی کوئی لباس منتخب نہیں ہے'
      : isBilingual
      ? 'No Outfit Selected | ابھی کوئی لباس منتخب نہیں'
      : isRoman
      ? 'Koi Outfit Select Nahi Hai'
      : 'No Outfit Analyzed Yet',
    emptyDesc: isUrdu
      ? 'ابھی کوئی لباس منتخب نہیں ہے — چیٹ میں کسی ڈریس کا پوچھیں یا نیچے لکھیں تو AI خود درزی بلیو پرنٹ بنا دے گا'
      : isHindi
      ? 'अभी कोई आउटफिट चुना नहीं गया है — चैट में किसी ड्रेस के बारे में पूछें या नीचे लिखें तो AI खुद टेलर ब्लूप्रिंट बना देगा'
      : isRoman
      ? 'Abhi koi outfit select nahi hai — chat mein kisi dress ka poochein ya neeche likhein to AI khud Tailor Blueprint bana de ga'
      : 'Ask about an outfit in chat or describe one below to generate your Darzi Slip | چیٹ میں لباس پوچھیں یا نیچے تفصیل لکھیں۔',
    inputLabel: isUrdu
      ? 'اپنے کپڑوں کی تفصیل لکھیں:'
      : isRoman
      ? 'Apna Outfit Likhein (AI Tailor Blueprint Banaye Ga):'
      : 'Describe Outfit | کپڑوں کی تفصیل لکھیں:',
    inputPlaceholder: isUrdu
      ? 'مثلاً: عید کے لیے کالا کاٹن شلوار قمیض یا خواتین کا ہلکا لان سوٹ'
      : 'e.g., black cotton shalwar kameez | مثلاً: عید کا کالا کاٹن سوٹ',
    analyzeBtn: isUrdu
      ? 'تجزیہ کریں اور پرچی بنائیں'
      : isBilingual
      ? 'Generate Slip | پرچی بنائیں'
      : isRoman
      ? 'Analyze & Generate Slip'
      : 'Analyze & Generate Slip',
    analyzingBtn: isUrdu
      ? 'AI بلیو پرنٹ بنا رہا ہے...'
      : isRoman
      ? 'AI Tailor Blueprint bana raha hai...'
      : 'Building Darzi Slip | پرچی بن رہی ہے...',
    badge: isUrdu ? 'درزی کے لیے تیار' : 'Darzi Ready | درزی کے لیے تیار',
    fabricNeeded: isUrdu ? 'کپڑا اور مقدار' : 'Fabric | کپڑا اور مقدار',
    colorLabel: isUrdu ? 'رنگ' : 'Color | رنگ',
    embroideryLabel: isUrdu ? 'کڑھائی / کام' : 'Embroidery / Work | کڑھائی / کام',
    collarNeck: isUrdu ? 'گلا / کالر' : 'Collar / Neck | گلا / کالر',
    damanPatti: isUrdu ? 'دامن اور پٹی' : 'Daman & Placket | دامن اور پٹی',
    sleevesCuffs: isUrdu ? 'آستین اور کف' : 'Sleeves & Cuffs | آستین اور کف',
    bottomCut: isUrdu ? 'شلوار / ٹراؤزر کٹ' : 'Bottom / Cut | شلوار کٹ',
    fitPref: isUrdu ? 'فٹنگ' : 'Fit | فٹنگ',
    naapTitle: isUrdu
      ? 'لمبائی اور ناپ (درزی خود ناپ لے کر لکھے)'
      : isRoman
      ? 'Tailor Naap (Darzi Khud Naap Le Kar Bharein)'
      : 'Length & Naap | لمبائی اور ناپ (درزی خود بھرے گا)',
    naapHint: isUrdu
      ? 'کوئی اندازہ شدہ انچ نہیں — درزی کپڑا کاٹنے سے پہلے خود ناپ لے گا (یا آپ یہاں لکھ سکتے ہیں)۔'
      : isRoman
      ? 'Koi andaza lagaya gaya naap nahi — Darzi khud physical naap le ga (chahein toh khud likhein).'
      : 'Leave blank for your Darzi to measure in person, or enter measurements optionally.',
    clearNaap: isUrdu ? 'ناپ صاف کریں' : 'Clear Naap | ناپ صاف کریں',
    stitchingNotes: isUrdu ? 'سلائی کی ہدایات' : 'Stitching Notes | سلائی کی ہدایات',
    clothCare: isUrdu ? 'کپڑے کی تیاری اور دیکھ بھال' : 'Cloth Prep | کپڑے کی دیکھ بھال',
    printBtn: isUrdu ? 'پرنٹ پرچی' : 'Print | پرنٹ',
    copyBtn: isUrdu ? 'واٹس ایپ کے لیے کاپی کریں' : 'Copy for WhatsApp | کاپی کریں',
    copiedBtn: isUrdu ? 'کاپی ہو گیا!' : 'Copied! | کاپی ہو گیا',
  };

  const handleAnalyzeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickPrompt.trim();
    if (!trimmed || isAnalyzingPrompt) return;
    await onAnalyzeOutfitPrompt(trimmed);
  };

  const getDarziSlipText = () => {
    if (!darziSlipData) return '';
    const line = (v: string) => (v.trim() ? v.trim() : '_________');
    const colorText = darziSlipData.color || darziSlipData.colorHexes?.join(', ') || 'Matched Shades';
    const workText = darziSlipData.embroideryFinish || 'Clean Atelier Finish / سادہ نفاست';
    return `PERSONAGROOM AI — DARZI DESIGN & FABRIC SLIP (درزی پرچی)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Outfit: ${darziSlipData.outfitTitle}
Color | رنگ: ${colorText}
Fit | فٹنگ: ${fitPreference}

FABRIC BUYING GUIDE:
• Fabric | کپڑا: ${darziSlipData.fabricAndQuantity}
• Embroidery / Work | کڑھائی / کام: ${workText}

DESIGN & STITCHING DETAILS:
• Collar / Neck | گلا / کالر: ${darziSlipData.collarOrNeckline}
• Daman & Placket | دامن اور پٹی: ${darziSlipData.damanAndPatti}
• Sleeves & Cuffs | آستین اور کف: ${darziSlipData.sleevesAndCuffs}
• Bottom / Cut | شلوار کٹ: ${darziSlipData.bottomCut}

TAILOR NAAP (To Be Filled by Darzi):
• Lambai (Length | لمبائی): ${line(naap.lambai)}
• Kandha (Shoulder | کندھا): ${line(naap.kandha)}
• Chhati (Chest | چھاتی): ${line(naap.chhati)}
• Bazu (Sleeves | بازو): ${line(naap.bazu)}

NOTES & CLOTH PREP:
• Stitching Notes: ${darziSlipData.tailorNotes}
• Cloth Prep: ${darziSlipData.clothCareTip}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Footwear Match: ${darziSlipData.footwearMatch || 'Coordinated leather shoes / khussa'}
Created via PersonaGroom AI`;
  };

  const handleCopy = () => {
    if (!darziSlipData) return;
    navigator.clipboard.writeText(getDarziSlipText());
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handlePrint = () => {
    if (!darziSlipData) return;
    window.print();
  };

  return (
    <div className="atelier-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
      <div
        className={`liquid-glass-card atelier-modal-enter relative flex max-h-[92vh] w-full max-w-2xl flex-col rounded-[26px] border border-border text-foreground shadow-2xl overflow-hidden ${
          isUrdu ? 'font-urdu text-right' : ''
        }`}
        dir={isUrdu ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="atelier-modal-header flex items-center justify-between gap-2 px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-primary/30 bg-primary/12 text-primary shrink-0">
              <Scissors className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold leading-tight truncate">
                {labels.modalTitle}
              </h2>
              <p className="text-xs text-muted-foreground truncate">
                {labels.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {darziSlipData && (
              <button
                type="button"
                onClick={() => {
                  setNaap(EMPTY_TAILOR_NAAP);
                  setQuickPrompt('');
                  onClearSlip();
                }}
                className="liquid-glass-pill inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm font-semibold text-foreground hover:text-destructive hover:border-destructive/40 hover:bg-destructive/5 transition cursor-pointer"
                title={labels.clearResetBtn}
              >
                <Trash2 size={15} />
                <span>{labels.clearResetBtn}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-muted-foreground hover:bg-secondary hover:text-foreground transition cursor-pointer"
              aria-label="Close"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Body: Empty State OR Active Dynamic Blueprint */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {!darziSlipData ? (
            <div className="rounded-2xl border border-dashed border-border bg-secondary/20 p-6 sm:p-7 space-y-5">
              <div className="flex flex-col items-center text-center space-y-2.5">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-primary/30 bg-primary/10 text-primary">
                  <Wand2 size={22} />
                </div>
                <h3 className="text-sm sm:text-sm font-bold text-foreground">
                  {labels.emptyTitle}
                </h3>
                <p className="max-w-lg text-sm text-muted-foreground leading-relaxed">
                  {labels.emptyDesc}
                </p>
              </div>

              <form onSubmit={handleAnalyzeSubmit} className="space-y-3.5">
                <label className="block space-y-2">
                  <span className="text-sm font-bold text-foreground block">
                    {labels.inputLabel}
                  </span>
                  <input
                    type="text"
                    value={quickPrompt}
                    onChange={(e) => setQuickPrompt(e.target.value)}
                    disabled={isAnalyzingPrompt}
                    placeholder={labels.inputPlaceholder}
                    className="w-full rounded-xl border border-border bg-secondary/45 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/75 focus:border-primary focus:outline-none disabled:opacity-60"
                  />
                </label>

                {analyzeError && (
                  <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
                    {analyzeError}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                  <div className="flex flex-wrap gap-2">
                    {QUICK_OUTFIT_PROMPTS.map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        disabled={isAnalyzingPrompt}
                        onClick={() => setQuickPrompt(sample)}
                        className="liquid-glass-pill rounded-xl border border-border px-3 py-1.5 text-sm font-medium text-foreground hover:border-primary/45 hover:text-primary transition cursor-pointer disabled:opacity-50"
                      >
                        {sample}
                      </button>
                    ))}
                  </div>

                  <button
                    type="submit"
                    disabled={!quickPrompt.trim() || isAnalyzingPrompt}
                    className="atelier-cta-sheen inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-elegant hover:opacity-92 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ml-auto"
                  >
                    {isAnalyzingPrompt ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>{labels.analyzingBtn}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles size={16} />
                        <span>{labels.analyzeBtn}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-primary/40 bg-secondary/25 p-4 sm:p-5 space-y-4">
              {/* Title, Color Swatches & Fit Tag */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/80 pb-3.5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-foreground font-sans">
                    {darziSlipData.outfitTitle}
                  </p>
                  {darziSlipData.colorHexes && darziSlipData.colorHexes.length > 0 && (
                    <div className="mt-2 flex items-center gap-2">
                      {darziSlipData.colorHexes.slice(0, 5).map((hex, idx) => (
                        <span
                          key={`${hex}-${idx}`}
                          title={hex}
                          className="inline-block h-4 w-4 rounded-full border border-border shadow-xs"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="rounded-md bg-primary/15 text-primary px-3 py-1 text-sm font-bold">
                    {fitPreference} Fit
                  </span>
                  <span className="liquid-glass-pill rounded-lg border border-border px-3 py-1 text-sm font-semibold text-foreground">
                    {labels.badge}
                  </span>
                </div>
              </div>

              {/* Highlighted Fabric & Quantity Needed */}
              <div className="rounded-xl border border-primary/35 bg-primary/10 p-4">
                <div className="flex items-center gap-1.5 text-sm font-bold text-primary mb-1">
                  <Sparkles size={15} />
                  <span>{labels.fabricNeeded}</span>
                </div>
                <p className="text-sm font-semibold text-foreground leading-relaxed">
                  {darziSlipData.fabricAndQuantity}
                </p>
              </div>

              {/* 6 Design & Stitching Spec Cards (Color, Embroidery/Work, Collar, Daman, Sleeves, Bottom) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="liquid-glass-subcard p-3.5 rounded-xl border border-border">
                  <span className="text-muted-foreground block text-sm font-bold mb-1">
                    {labels.colorLabel}
                  </span>
                  <span className="text-sm font-semibold text-foreground leading-snug block">
                    {darziSlipData.color ||
                      (darziSlipData.colorHexes?.length
                        ? darziSlipData.colorHexes.slice(0, 3).join(' · ')
                        : 'Matched Outfit Shades')}
                  </span>
                </div>

                <div className="liquid-glass-subcard p-3.5 rounded-xl border border-border">
                  <span className="text-muted-foreground block text-sm font-bold mb-1">
                    {labels.embroideryLabel}
                  </span>
                  <span className="text-sm font-semibold text-foreground leading-snug block">
                    {darziSlipData.embroideryFinish || 'Clean Atelier Finish / سادہ نفاست'}
                  </span>
                </div>

                <div className="liquid-glass-subcard p-3.5 rounded-xl border border-border">
                  <span className="text-muted-foreground block text-sm font-bold mb-1">
                    {labels.collarNeck}
                  </span>
                  <span className="text-sm font-semibold text-foreground leading-snug block">
                    {darziSlipData.collarOrNeckline}
                  </span>
                </div>

                <div className="liquid-glass-subcard p-3.5 rounded-xl border border-border">
                  <span className="text-muted-foreground block text-sm font-bold mb-1">
                    {labels.damanPatti}
                  </span>
                  <span className="text-sm font-semibold text-foreground leading-snug block">
                    {darziSlipData.damanAndPatti}
                  </span>
                </div>

                <div className="liquid-glass-subcard p-3.5 rounded-xl border border-border">
                  <span className="text-muted-foreground block text-sm font-bold mb-1">
                    {labels.sleevesCuffs}
                  </span>
                  <span className="text-sm font-semibold text-foreground leading-snug block">
                    {darziSlipData.sleevesAndCuffs}
                  </span>
                </div>

                <div className="liquid-glass-subcard p-3.5 rounded-xl border border-border">
                  <span className="text-muted-foreground block text-sm font-bold mb-1">
                    {labels.bottomCut}
                  </span>
                  <span className="text-sm font-semibold text-foreground leading-snug block">
                    {darziSlipData.bottomCut}
                  </span>
                </div>
              </div>

              {/* Tailor Naap (To Be Filled by Darzi) + Fit Preference */}
              <div className="liquid-glass-subcard rounded-xl border border-border p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Ruler size={16} className="text-primary" />
                    <span className="text-sm font-bold text-foreground">
                      {labels.naapTitle}
                    </span>
                  </div>
                  {hasAnyNaap && (
                    <button
                      type="button"
                      onClick={() => setNaap(EMPTY_TAILOR_NAAP)}
                      className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground transition cursor-pointer"
                    >
                      <RotateCcw size={13} />
                      <span>{labels.clearNaap}</span>
                    </button>
                  )}
                </div>

                <p className="text-sm text-muted-foreground leading-relaxed">
                  {labels.naapHint}
                </p>

                {/* Fit Preference Selector */}
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <span className="text-sm font-bold text-foreground">
                    {labels.fitPref}:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {FIT_OPTIONS.map((opt) => {
                      const active = fitPreference === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setFitPreference(opt.id)}
                          className={`rounded-lg border px-3 py-1.5 text-sm font-semibold transition cursor-pointer ${
                            active
                              ? 'border-primary bg-gradient-brand text-primary-foreground shadow-xs'
                              : 'border-border bg-secondary/40 text-foreground hover:bg-secondary'
                          }`}
                        >
                          {isUrdu ? opt.labelUr : opt.labelEn}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Blank Fillable Naap Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {NAAP_FIELD_SPECS.map((field) => (
                    <label
                      key={field.key}
                      className="flex flex-col gap-1.5 rounded-lg border border-dashed border-border bg-secondary/20 px-3.5 py-2.5 focus-within:border-primary"
                    >
                      <span className="text-sm font-bold text-foreground">
                        {isUrdu ? field.labelUr : isRoman ? field.labelRoman : `${field.labelEn} | ${field.labelUr}`}
                      </span>
                      <input
                        type="text"
                        value={naap[field.key]}
                        onChange={(e) =>
                          setNaap((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        placeholder={isUrdu ? field.placeholderUr : field.placeholderEn}
                        className="w-full bg-transparent text-sm font-mono text-foreground placeholder:text-muted-foreground/70 placeholder:font-sans focus:outline-none border-b border-border/70 pb-1"
                      />
                    </label>
                  ))}
                </div>
              </div>

              {/* Stitching Notes & Cloth Care */}
              <div className="grid grid-cols-1 gap-3">
                <div className="liquid-glass-subcard p-3.5 rounded-xl border border-border space-y-1">
                  <span className="text-muted-foreground block text-sm font-bold">
                    {labels.stitchingNotes}
                  </span>
                  <p className="text-sm text-foreground leading-relaxed">
                    {darziSlipData.tailorNotes}
                  </p>
                </div>

                <div className="liquid-glass-subcard p-3.5 rounded-xl border border-border space-y-1">
                  <span className="text-muted-foreground block text-sm font-bold">
                    {labels.clothCare}
                  </span>
                  <p className="text-sm text-foreground leading-relaxed">
                    {darziSlipData.clothCareTip}
                  </p>
                </div>
              </div>

              <div className="text-sm text-muted-foreground border-t border-border/80 pt-3 flex flex-wrap items-center justify-between gap-2">
                <span>
                  {isUrdu
                    ? 'واٹس ایپ کے ذریعے اپنے درزی کو بھیجیں'
                    : 'Send to your Darzi on WhatsApp | درزی کو واٹس ایپ کریں'}
                </span>
                <span className="font-semibold text-foreground">
                  {darziSlipData.estimatedBudgetPkr
                    ? `Outfit Est: ${darziSlipData.estimatedBudgetPkr}`
                    : 'Est. Stitching: PKR 1,500 – 3,000'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {darziSlipData && (
          <div className="atelier-modal-footer flex flex-wrap items-center justify-between gap-2 px-5 py-3">
            <button
              type="button"
              onClick={handlePrint}
              className="liquid-glass-pill flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-foreground hover:bg-secondary transition cursor-pointer"
            >
              <Printer size={16} />
              <span>{labels.printBtn}</span>
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="atelier-cta-sheen flex items-center gap-2 rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-elegant hover:opacity-92 transition cursor-pointer"
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
              <span>{copied ? labels.copiedBtn : labels.copyBtn}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
