import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Shirt,
  Upload,
  Sparkles,
  Download,
  RefreshCw,
  Trash2,
  CheckCircle2,
  Palette,
  Scissors,
  Columns2,
  Eye,
  AlertCircle,
  Loader2,
  Image as ImageIcon,
} from 'lucide-react';
import { Gender, Language, StylingAdvice } from '../types';
import { triggerHaptic } from '../lib/haptics';
import {
  TryOnFit,
  TryOnStylingPreview,
  VirtualTryOnResult,
  compressTryOnFileWithCanvas,
  generateVirtualTryOn,
} from '../services/virtualTryOn';

export interface TryOnOutfitPrefill {
  imageUrl?: string | null;
  description?: string;
  title?: string;
  advice?: Partial<StylingAdvice>;
  nonce?: number;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  gender: Gender;
  prefillOutfit?: TryOnOutfitPrefill | null;
}

interface CopyPack {
  isRtl: boolean;
  title: string;
  subtitle: string;
  personLabel: string;
  personHint: string;
  uploadPersonBtn: string;
  changePhoto: string;
  outfitPhotoLabel: string;
  outfitPhotoHint: string;
  uploadOutfitBtn: string;
  outfitDescLabel: string;
  outfitDescPlaceholder: string;
  quickPresetsLabel: string;
  fitLabel: string;
  fits: Record<TryOnFit, string>;
  generateBtn: string;
  generatingBtn: string;
  generatingNote: string;
  emptyResultTitle: string;
  emptyResultDesc: string;
  viewAfter: string;
  viewBefore: string;
  viewSplit: string;
  downloadBtn: string;
  retryPhotoBtn: string;
  fitVerdictTitle: string;
  colorPaletteTitle: string;
  fabricTitle: string;
  stylingNotesTitle: string;
  missingPersonErr: string;
  missingOutfitErr: string;
  readyImageBadge: string;
  readyPreviewBadge: string;
  compressedLabel: string;
  presets: string[];
}

function getTryOnCopy(language: Language): CopyPack {
  if (language === 'ur') {
    return {
      isRtl: true,
      title: 'فوٹو ٹرائی آن اسٹوڈیو',
      subtitle: 'اپنی تصویر اور لباس منتخب کریں — فوری وژوئل ٹرائی آن تیار پائیں',
      personLabel: '1. آپ کی تصویر (لازمی)',
      personHint: 'صاف سامنے کی تصویر اپ لوڈ کریں (فوری کمپریشن)',
      uploadPersonBtn: 'اپنی تصویر اپ لوڈ کریں',
      changePhoto: 'تصویر بدلیں',
      outfitPhotoLabel: '2. لباس کی تصویر (اختیاری)',
      outfitPhotoHint: 'اگر کسی خاص لباس کی تصویر ہے تو یہاں لگائیں',
      uploadOutfitBtn: 'لباس کی تصویر لگائیں',
      outfitDescLabel: '3. لباس کی تفصیل لکھیں',
      outfitDescPlaceholder: 'مثال: سیاہ شلوار قمیض اور میرون واسکٹ، یا ایمرلڈ سلک انارکلی...',
      quickPresetsLabel: 'تیز انتخاب:',
      fitLabel: 'فٹنگ کا انداز',
      fits: {
        'Tailored Slim': 'سلم فٹ',
        'Classic Regular': 'کلاسک ریگولر',
        'Relaxed Festive': 'کھلا تہواری انداز',
      },
      generateBtn: 'فوری ٹرائی آن بنائیں',
      generatingBtn: 'ٹرائی آن تیار ہو رہا ہے...',
      generatingNote: 'آپ کی تصویر اور پوز کو محفوظ رکھتے ہوئے لباس تیار کیا جا رہا ہے...',
      emptyResultTitle: 'ٹرائی آن رزلٹ یہاں نظر آئے گا',
      emptyResultDesc: 'بائیں جانب اپنی تصویر اپ لوڈ کریں اور لباس کی تفصیل یا تصویر شامل کر کے بٹن دبائیں۔',
      viewAfter: 'ٹرائی آن لُک',
      viewBefore: 'اصل تصویر',
      viewSplit: 'آمنے سامنے',
      downloadBtn: 'تصویر ڈاؤن لوڈ کریں',
      retryPhotoBtn: 'فوٹو رینڈر دوبارہ آزمائیں',
      fitVerdictTitle: 'فٹنگ اور تناسب کا جائزہ',
      colorPaletteTitle: 'رنگوں کا امتزاج',
      fabricTitle: 'کپڑا اور ڈریپ',
      stylingNotesTitle: 'درزی اور اسٹائلنگ ٹپس',
      missingPersonErr: 'پہلے اپنی تصویر اپ لوڈ کریں۔',
      missingOutfitErr: 'براہ کرم لباس کی تصویر لگائیں یا لباس کی تفصیل لکھیں۔',
      readyImageBadge: 'فوری ٹرائی آن تیار',
      readyPreviewBadge: 'فوری فٹ و اسٹائل پری ویو',
      compressedLabel: 'تیز اپ لوڈ',
      presets: [
        'سیاہ شلوار قمیض اور میرون واسکٹ',
        'سبز سلک انارکلی اور گولڈ دوپٹہ',
        'آف وائٹ بوسکی کرتا اور پشاوری چپل',
        'پیسٹل منٹ آرگینزا فارمل سوٹ',
      ],
    };
  }

  if (language === 'roman') {
    return {
      isRtl: false,
      title: 'Photo Try-On Studio',
      subtitle: 'Apni photo upload karein aur seconds mein outfit try-on dekhein',
      personLabel: '1. Aap Ki Photo (Zaroori)',
      personHint: 'Saaf front-facing photo lagayein (instant compression)',
      uploadPersonBtn: 'Apni Photo Upload Karein',
      changePhoto: 'Photo Badlein',
      outfitPhotoLabel: '2. Outfit Ki Photo (Optional)',
      outfitPhotoHint: 'Agar kisi dress ki tasveer hai toh yahan upload karein',
      uploadOutfitBtn: 'Outfit Photo Lagayein',
      outfitDescLabel: '3. Outfit Ki Tafseel Likhein',
      outfitDescPlaceholder: 'Maslan: Black Shalwar Kameez with Maroon Waistcoat...',
      quickPresetsLabel: 'Quick Ideas:',
      fitLabel: 'Fitting Ka Style',
      fits: {
        'Tailored Slim': 'Tailored Slim',
        'Classic Regular': 'Classic Regular',
        'Relaxed Festive': 'Relaxed Festive',
      },
      generateBtn: 'Try-On Banayein',
      generatingBtn: 'Try-On Ban Raha Hai...',
      generatingNote: 'Aap ka face aur pose bilkul same rakh kar naya outfit lagaya ja raha hai...',
      emptyResultTitle: 'Aap Ka Try-On Result Yahan Aayega',
      emptyResultDesc: 'Apni photo upload karein, outfit likhein ya photo lagayein, aur Try-On Banayein par click karein.',
      viewAfter: 'Try-On Look',
      viewBefore: 'Asal Photo',
      viewSplit: 'Before / After',
      downloadBtn: 'Photo Download Karein',
      retryPhotoBtn: 'Photo Render Dobara Try Karein',
      fitVerdictTitle: 'Fit Aur Proportions Ka Jaiza',
      colorPaletteTitle: 'Rangon Ka Match',
      fabricTitle: 'Kapra Aur Drape',
      stylingNotesTitle: 'Darzi Aur Styling Mashwaray',
      missingPersonErr: 'Pehle apni photo upload karein.',
      missingOutfitErr: 'Meherbani karke outfit ki photo lagayein ya description likhein.',
      readyImageBadge: 'Try-On Tayyar',
      readyPreviewBadge: 'Instant Fit & Style Preview',
      compressedLabel: 'Fast Ready',
      presets: [
        'Black Shalwar Kameez with Maroon Waistcoat',
        'Emerald Silk Anarkali with Gold Dupatta',
        'Ivory Boski Kurta & Brown Peshawari Chappal',
        'Pastel Mint Organza Formal Suit',
      ],
    };
  }

  return {
    isRtl: false,
    title: 'Photo Try-On Studio',
    subtitle: 'Upload your photo and preview Pakistani outfits directly in seconds',
    personLabel: '1. Your Photo (Required)',
    personHint: 'Clear front or half-body portrait (auto-compressed under 1s)',
    uploadPersonBtn: 'Upload Your Photo',
    changePhoto: 'Change Photo',
    outfitPhotoLabel: '2. Outfit Photo (Optional)',
    outfitPhotoHint: 'Attach a garment photo or rely on text description below',
    uploadOutfitBtn: 'Upload Outfit Photo',
    outfitDescLabel: '3. Outfit Description',
    outfitDescPlaceholder: 'e.g., Black Shalwar Kameez with Maroon Waistcoat',
    quickPresetsLabel: 'Quick Presets:',
    fitLabel: 'Tailoring Fit',
    fits: {
      'Tailored Slim': 'Tailored Slim',
      'Classic Regular': 'Classic Regular',
      'Relaxed Festive': 'Relaxed Festive',
    },
    generateBtn: 'Generate Try-On',
    generatingBtn: 'Generating Try-On...',
    generatingNote: 'Preserving your face, pose, and proportions while tailoring your look...',
    emptyResultTitle: 'Your Try-On Preview Appears Here',
    emptyResultDesc: 'Upload your photo, add an outfit photo or description, and click Generate Try-On.',
    viewAfter: 'Try-On Look',
    viewBefore: 'Original',
    viewSplit: 'Side by Side',
    downloadBtn: 'Download Photo',
    retryPhotoBtn: 'Retry Photo Render',
    fitVerdictTitle: 'Fit & Proportions Verdict',
    colorPaletteTitle: 'Color & Undertone Breakdown',
    fabricTitle: 'Fabric & Drape Breakdown',
    stylingNotesTitle: 'Tailoring & Styling Notes',
    missingPersonErr: 'Please upload your photo first.',
    missingOutfitErr: 'Please upload an outfit photo or enter an outfit description.',
    readyImageBadge: 'Try-On Ready',
    readyPreviewBadge: 'Instant Fit & Styling Preview',
    compressedLabel: 'Fast Ready',
    presets: [
      'Black Shalwar Kameez with Maroon Waistcoat',
      'Emerald Silk Anarkali with Gold Dupatta',
      'Ivory Boski Kurta & Brown Peshawari Chappal',
      'Pastel Mint Organza Formal Suit',
    ],
  };
}

export const UnifiedTryOnModal: React.FC<Props> = ({
  isOpen,
  onClose,
  language,
  gender,
  prefillOutfit,
}) => {
  const copy = getTryOnCopy(language);

  const [personPhoto, setPersonPhoto] = useState<{
    dataUrl: string;
    meta: string;
  } | null>(null);
  const [outfitPhoto, setOutfitPhoto] = useState<{
    dataUrl: string;
    meta: string;
  } | null>(null);
  const [outfitDescription, setOutfitDescription] = useState<string>('');
  const [selectedFit, setSelectedFit] = useState<TryOnFit>('Classic Regular');

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<VirtualTryOnResult | null>(null);
  const [previewTab, setPreviewTab] = useState<'after' | 'before' | 'split'>('after');

  const personInputRef = useRef<HTMLInputElement | null>(null);
  const outfitInputRef = useRef<HTMLInputElement | null>(null);
  const appliedNonceRef = useRef<number | undefined>(undefined);

  // Sync prefill from chat card / latest look whenever opened with a new nonce
  useEffect(() => {
    if (!isOpen || !prefillOutfit) return;
    if (prefillOutfit.nonce && prefillOutfit.nonce === appliedNonceRef.current) return;
    appliedNonceRef.current = prefillOutfit.nonce;

    if (prefillOutfit.description) {
      setOutfitDescription(prefillOutfit.description);
    } else if (prefillOutfit.title) {
      setOutfitDescription(prefillOutfit.title);
    }
    if (prefillOutfit.imageUrl && prefillOutfit.imageUrl.startsWith('data:image/')) {
      setOutfitPhoto({
        dataUrl: prefillOutfit.imageUrl,
        meta: prefillOutfit.title || 'Outfit reference',
      });
    }
    setResult(null);
    setErrorMsg(null);
  }, [isOpen, prefillOutfit]);

  if (!isOpen) return null;

  const handlePersonFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const compressed = await compressTryOnFileWithCanvas(file, 800, 0.8);
      setPersonPhoto({
        dataUrl: compressed.dataUrl,
        meta: `${compressed.width}×${compressed.height} · ${compressed.sizeKb} KB`,
      });
      setResult(null);
      triggerHaptic('light');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not process your photo.');
    }
  };

  const handleOutfitFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const compressed = await compressTryOnFileWithCanvas(file, 800, 0.8);
      setOutfitPhoto({
        dataUrl: compressed.dataUrl,
        meta: `${compressed.width}×${compressed.height} · ${compressed.sizeKb} KB`,
      });
      setResult(null);
      triggerHaptic('light');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not process the outfit photo.');
    }
  };

  const handleGenerate = async () => {
    if (isGenerating) return;
    if (!personPhoto?.dataUrl) {
      setErrorMsg(copy.missingPersonErr);
      return;
    }
    if (!outfitPhoto?.dataUrl && !outfitDescription.trim()) {
      setErrorMsg(copy.missingOutfitErr);
      return;
    }

    setErrorMsg(null);
    setIsGenerating(true);
    triggerHaptic('light');

    try {
      const tryOnRes = await generateVirtualTryOn({
        personImage: personPhoto.dataUrl,
        outfitImage: outfitPhoto?.dataUrl || undefined,
        outfitDescription: outfitDescription.trim() || undefined,
        fit: selectedFit,
        language,
        gender: gender && gender !== 'auto' ? gender : 'auto',
      });
      setResult(tryOnRes);
      setPreviewTab('after');
      triggerHaptic('outfitReady');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to generate try-on right now. Please try again.');
      triggerHaptic('error');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadResult = () => {
    if (!result?.imageUrl) return;
    const link = document.createElement('a');
    link.href = result.imageUrl;
    link.download = `personagroom-tryon-${Date.now()}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    triggerHaptic('light');
  };

  const renderStylingPreviewCard = (preview: TryOnStylingPreview) => (
    <div className="space-y-3.5 text-sm">
      <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 flex items-start gap-2.5">
        <Sparkles size={16} className="text-amber-500 shrink-0 mt-0.5" />
        <div className="space-y-0.5 min-w-0">
          <p className="font-bold text-foreground">{preview.headline}</p>
          <p className="text-xs text-muted-foreground leading-relaxed">{preview.fallbackNotice}</p>
        </div>
      </div>

      {personPhoto?.dataUrl && (
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
          <div className="sm:col-span-5 overflow-hidden rounded-2xl border border-border/80 bg-black/50 flex items-center justify-center">
            <img
              src={personPhoto.dataUrl}
              alt="Your uploaded portrait"
              className="max-h-[260px] w-full object-contain"
            />
          </div>
          <div className="sm:col-span-7 space-y-2.5">
            {preview.previewSummary && (
              <div className="rounded-2xl border border-primary/25 bg-primary/8 p-3">
                <p className="text-sm font-medium text-foreground leading-relaxed">
                  {preview.previewSummary}
                </p>
              </div>
            )}

            {preview.colorBreakdown && preview.colorBreakdown.length > 0 && (
              <div className="rounded-2xl border border-border/75 bg-card/75 p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
                  <Palette size={13} />
                  <span>{copy.colorPaletteTitle}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {preview.colorBreakdown.map((c, idx) => (
                    <div
                      key={`${c.hex}-${idx}`}
                      className="inline-flex items-center gap-2 rounded-xl border border-border/75 bg-secondary/50 px-2.5 py-1.5"
                    >
                      <span
                        className="h-4 w-4 rounded-full border border-white/40 shrink-0"
                        style={{ backgroundColor: c.hex }}
                      />
                      <span className="text-xs font-semibold text-foreground">{c.name}</span>
                      <span className="text-[11px] text-muted-foreground">({c.role})</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {preview.fitVerdict && (
        <div className="rounded-2xl border border-border/75 bg-card/75 p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
            <Scissors size={13} />
            <span>{copy.fitVerdictTitle}</span>
          </div>
          <p className="text-sm text-foreground/90 leading-relaxed">{preview.fitVerdict}</p>
        </div>
      )}

      {preview.fabricBreakdown && (
        <div className="rounded-2xl border border-border/75 bg-card/75 p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
            <Shirt size={13} />
            <span>{copy.fabricTitle}</span>
          </div>
          <p className="text-sm text-foreground/90 leading-relaxed">{preview.fabricBreakdown}</p>
        </div>
      )}

      {preview.stylingNotes && preview.stylingNotes.length > 0 && (
        <div className="rounded-2xl border border-border/75 bg-card/75 p-3.5 space-y-1.5">
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            {copy.stylingNotesTitle}
          </p>
          <ul className="space-y-1 list-disc list-inside text-sm text-foreground/90">
            {preview.stylingNotes.map((note, idx) => (
              <li key={idx} className="leading-relaxed">
                {note}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex justify-end pt-1">
        <button
          type="button"
          onClick={handleGenerate}
          disabled={isGenerating}
          className="inline-flex items-center gap-1.5 rounded-full border border-primary/45 bg-primary/12 px-4 py-2 text-xs font-bold text-primary hover:bg-primary/20 transition cursor-pointer disabled:opacity-50"
        >
          <RefreshCw size={13} />
          <span>{copy.retryPhotoBtn}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={copy.title}
    >
      <div
        className={`liquid-glass-card relative flex w-full max-w-5xl max-h-[94dvh] flex-col overflow-hidden rounded-3xl border border-border/80 bg-popover/95 text-foreground shadow-2xl ${
          copy.isRtl ? 'font-urdu text-right' : ''
        }`}
        dir={copy.isRtl ? 'rtl' : 'ltr'}
      >
        {/* Top Studio Header */}
        <div className="border-b border-border/70 px-4 py-3.5 sm:px-6 bg-card/75 backdrop-blur-xl shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-primary/35 bg-primary/15 text-primary">
                <Shirt size={19} strokeWidth={1.8} />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm sm:text-base font-bold tracking-tight truncate">
                  {copy.title}
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground truncate">
                  {copy.subtitle}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-2xl border border-border/70 bg-secondary/75 p-2 text-muted-foreground hover:text-foreground hover:border-primary/40 transition cursor-pointer shrink-0"
              aria-label="Close Try-On Modal"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Hidden File Inputs */}
        <input
          ref={personInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={handlePersonFileChange}
        />
        <input
          ref={outfitInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={handleOutfitFileChange}
        />

        {/* Main 2-Column Interactive Workspace */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* LEFT COLUMN: Fast Uploads & Outfit Controls */}
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-border/70 p-4 sm:p-5 space-y-4 bg-card/45">
            {/* 1. User Photo Upload */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-bold text-foreground">{copy.personLabel}</span>
                {personPhoto && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-2 py-0.5 text-[11px] font-semibold text-emerald-500">
                    <CheckCircle2 size={11} />
                    <span>{copy.compressedLabel} ({personPhoto.meta})</span>
                  </span>
                )}
              </div>

              {!personPhoto ? (
                <button
                  type="button"
                  onClick={() => personInputRef.current?.click()}
                  className="w-full rounded-2xl border-2 border-dashed border-primary/40 bg-primary/5 hover:bg-primary/10 px-4 py-5 flex flex-col items-center justify-center gap-2 text-center transition cursor-pointer"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                    <Upload size={20} />
                  </span>
                  <span className="text-sm font-bold text-foreground">{copy.uploadPersonBtn}</span>
                  <span className="text-xs text-muted-foreground">{copy.personHint}</span>
                </button>
              ) : (
                <div className="flex items-center gap-3 rounded-2xl border border-border/80 bg-card/85 p-2.5">
                  <img
                    src={personPhoto.dataUrl}
                    alt="Uploaded portrait"
                    className="h-20 w-16 rounded-xl object-cover border border-border shrink-0 bg-black/40"
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground truncate">{personPhoto.meta}</p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => personInputRef.current?.click()}
                        className="rounded-full border border-border bg-secondary/80 px-3 py-1 text-xs font-semibold text-foreground hover:border-primary/50 cursor-pointer"
                      >
                        {copy.changePhoto}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPersonPhoto(null);
                          setResult(null);
                        }}
                        className="rounded-full border border-border/70 p-1.5 text-muted-foreground hover:text-destructive cursor-pointer"
                        aria-label="Remove photo"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Optional Outfit Photo Upload */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-bold text-foreground">{copy.outfitPhotoLabel}</span>
                {outfitPhoto && (
                  <span className="text-[11px] font-medium text-muted-foreground">{outfitPhoto.meta}</span>
                )}
              </div>

              {!outfitPhoto ? (
                <button
                  type="button"
                  onClick={() => outfitInputRef.current?.click()}
                  className="w-full rounded-2xl border border-dashed border-border bg-secondary/35 hover:border-primary/45 px-3.5 py-3 flex items-center gap-3 text-left transition cursor-pointer"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
                    <ImageIcon size={17} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-semibold text-foreground">{copy.uploadOutfitBtn}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{copy.outfitPhotoHint}</p>
                  </div>
                </button>
              ) : (
                <div className="flex items-center gap-3 rounded-2xl border border-border/80 bg-card/85 p-2">
                  <img
                    src={outfitPhoto.dataUrl}
                    alt="Outfit reference"
                    className="h-14 w-14 rounded-xl object-cover border border-border shrink-0 bg-black/40"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-foreground truncate">{outfitPhoto.meta}</p>
                    <button
                      type="button"
                      onClick={() => outfitInputRef.current?.click()}
                      className="text-xs font-semibold text-primary hover:underline cursor-pointer mt-0.5"
                    >
                      {copy.changePhoto}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOutfitPhoto(null)}
                    className="rounded-lg p-1.5 text-muted-foreground hover:text-destructive cursor-pointer"
                    aria-label="Remove outfit photo"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              )}
            </div>

            {/* 3. Outfit Text Description + Presets */}
            <div className="space-y-2">
              <label className="block text-xs sm:text-sm font-bold text-foreground">
                {copy.outfitDescLabel}
              </label>
              <textarea
                rows={2}
                value={outfitDescription}
                onChange={(e) => setOutfitDescription(e.target.value)}
                placeholder={copy.outfitDescPlaceholder}
                className="w-full rounded-2xl border border-border bg-background/70 px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-primary/60 resize-none"
              />
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-muted-foreground">{copy.quickPresetsLabel}</span>
                <div className="flex flex-wrap gap-1.5">
                  {copy.presets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setOutfitDescription(preset)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                        outfitDescription.trim() === preset
                          ? 'border-primary bg-primary/15 text-primary'
                          : 'border-border/80 bg-secondary/50 text-muted-foreground hover:text-foreground hover:border-primary/40'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 4. Fit Selector */}
            <div className="space-y-1.5">
              <span className="block text-xs sm:text-sm font-bold text-foreground">{copy.fitLabel}</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(['Tailored Slim', 'Classic Regular', 'Relaxed Festive'] as TryOnFit[]).map((fitOption) => (
                  <button
                    key={fitOption}
                    type="button"
                    onClick={() => setSelectedFit(fitOption)}
                    className={`rounded-xl border px-2 py-2 text-xs font-semibold transition cursor-pointer text-center ${
                      selectedFit === fitOption
                        ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                        : 'border-border bg-card/75 text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {copy.fits[fitOption]}
                  </button>
                ))}
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-destructive">
                <AlertCircle size={15} className="shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Primary Generate Button */}
            <button
              type="button"
              onClick={handleGenerate}
              disabled={isGenerating}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-brand px-4 py-3 text-sm font-bold text-primary-foreground shadow-md hover:opacity-95 transition cursor-pointer disabled:opacity-60"
            >
              {isGenerating ? <Loader2 size={17} className="animate-spin" /> : <Sparkles size={17} />}
              <span>{isGenerating ? copy.generatingBtn : copy.generateBtn}</span>
            </button>
          </div>

          {/* RIGHT COLUMN: Live Try-On Result Viewport */}
          <div className="lg:col-span-7 p-4 sm:p-5 flex flex-col gap-3 bg-black/10">
            {isGenerating ? (
              <div className="flex-1 min-h-[320px] rounded-3xl border border-primary/30 bg-card/55 flex flex-col items-center justify-center p-6 text-center gap-3">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                  <Loader2 size={28} className="animate-spin" />
                </div>
                <p className="text-sm font-bold text-foreground">{copy.generatingBtn}</p>
                <p className="text-xs sm:text-sm text-muted-foreground max-w-sm leading-relaxed">
                  {copy.generatingNote}
                </p>
              </div>
            ) : !result ? (
              <div className="flex-1 min-h-[320px] rounded-3xl border border-dashed border-border bg-card/35 flex flex-col items-center justify-center p-6 text-center gap-3">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/30 bg-primary/10 text-primary">
                  <Shirt size={26} />
                </div>
                <div className="space-y-1 max-w-sm">
                  <h3 className="text-sm sm:text-base font-bold text-foreground">{copy.emptyResultTitle}</h3>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                    {copy.emptyResultDesc}
                  </p>
                </div>
              </div>
            ) : result.mode === 'styling_preview' && result.stylingPreview ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-3 py-1 text-xs font-bold text-emerald-500">
                    <CheckCircle2 size={13} />
                    <span>{copy.readyPreviewBadge}</span>
                  </span>
                </div>
                {renderStylingPreviewCard(result.stylingPreview)}
              </div>
            ) : (
              <div className="flex flex-col gap-3 flex-1">
                {/* Image Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-card/85 p-1">
                    <button
                      type="button"
                      onClick={() => setPreviewTab('after')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        previewTab === 'after'
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <Sparkles size={12} />
                      <span>{copy.viewAfter}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTab('before')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        previewTab === 'before'
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <Eye size={12} />
                      <span>{copy.viewBefore}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTab('split')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        previewTab === 'split'
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <Columns2 size={12} />
                      <span>{copy.viewSplit}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleDownloadResult}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/80 px-3.5 py-1.5 text-xs font-bold text-foreground hover:border-primary/50 hover:text-primary transition cursor-pointer"
                  >
                    <Download size={13} />
                    <span>{copy.downloadBtn}</span>
                  </button>
                </div>

                {/* Output Canvas / Photos */}
                {previewTab === 'split' && personPhoto?.dataUrl ? (
                  <div className="grid grid-cols-2 gap-3 flex-1 items-stretch">
                    <div className="rounded-2xl border border-border/80 bg-card/75 p-2 flex flex-col gap-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-1">
                        {copy.viewBefore}
                      </span>
                      <div className="flex-1 overflow-hidden rounded-xl bg-black/60 flex items-center justify-center min-h-[240px] max-h-[430px]">
                        <img
                          src={personPhoto.dataUrl}
                          alt="Original uploaded photo"
                          className="max-h-full w-full object-contain"
                        />
                      </div>
                    </div>
                    <div className="rounded-2xl border border-primary/40 bg-card/75 p-2 flex flex-col gap-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-primary px-1">
                        {copy.viewAfter}
                      </span>
                      <div className="flex-1 overflow-hidden rounded-xl bg-black/60 flex items-center justify-center min-h-[240px] max-h-[430px]">
                        <img
                          src={result.imageUrl}
                          alt="Virtual try-on result"
                          className="max-h-full w-full object-contain"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-3xl border border-border/80 bg-black/70 overflow-hidden flex items-center justify-center min-h-[300px] max-h-[460px] p-2">
                    <img
                      src={previewTab === 'before' && personPhoto?.dataUrl ? personPhoto.dataUrl : result.imageUrl}
                      alt={previewTab === 'before' ? 'Original photo' : 'Generated try-on look'}
                      className="max-h-[440px] w-auto max-w-full rounded-2xl object-contain"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
