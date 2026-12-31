import React, { useState } from 'react';
import { SavedLook, Language } from '../types';
import { UI_TRANSLATIONS, CATEGORIES } from '../data/fashionKnowledge';
import { StudioIcon } from './StudioIcon';
import { X, Trash2, Share2, Scissors, Check, Sparkles, Calendar, Maximize2 } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  savedLooks: SavedLook[];
  onRemoveLook: (id: string) => void;
  language: Language;
  onSelectLookForChat?: (look: SavedLook) => void;
  onOpenDarziSlip: (look: SavedLook) => void;
  onOpenLightbox?: (look: SavedLook) => void;
}

export const LookbookModal: React.FC<Props> = ({
  isOpen,
  onClose,
  savedLooks,
  onRemoveLook,
  language,
  onOpenDarziSlip,
  onOpenLightbox,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleShare = (look: SavedLook) => {
    const text = `PersonaGroom AI Look — ${look.title}
Top: ${look.advice.top}
Bottom: ${look.advice.bottom}
Footwear: ${look.advice.footwear}
Accessories: ${look.advice.accessories}
Color Logic: ${look.advice.color}
Fabric: ${look.advice.fabricRecommendation || 'Natural blend'}
Darzi Cut: ${look.advice.darziTip || 'Classic fit'}
Estimated Budget: ${look.advice.estimatedBudgetPkr || 'PKR 8,000 – 15,000'}`;

    navigator.clipboard.writeText(text);
    setCopiedId(look.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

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
  const t = UI_TRANSLATIONS[language] || UI_TRANSLATIONS.en;

  return (
    <div className="atelier-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
      <div
        className={`liquid-glass-card atelier-modal-enter relative flex max-h-[90vh] w-full max-w-3xl flex-col rounded-[26px] border border-border text-foreground shadow-2xl overflow-hidden ${
          isUrdu ? 'font-urdu text-right' : ''
        }`}
        dir={isUrdu ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="atelier-modal-header flex items-center justify-between px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-primary/30 bg-primary/12 text-primary shrink-0">
              <Sparkles className="h-4 w-4" />
            </span>
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight">
              {language === 'ur'
                ? 'میری محفوظ شدہ لوکس'
                : language === 'hi'
                ? 'मेरी सेव की गई लुक्स (लुकबुक)'
                : language === 'roman'
                ? 'Meri Saved Looks (Lookbook)'
                : language === 'en_ur'
                ? 'Saved Looks | محفوظ شدہ لباس'
                : 'Curated Lookbook & Wardrobe'}
            </h2>
            <span className="text-sm text-muted-foreground ml-2">
              ({savedLooks.length} {savedLooks.length === 1 ? 'look' : 'looks'})
            </span>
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
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {savedLooks.length === 0 ? (
            <div className="py-16 text-center text-muted-foreground">
              <Sparkles className="mx-auto h-12 w-12 opacity-30 mb-3" />
              <p className="text-sm font-medium">
                {language === 'ur'
                  ? 'آپ نے ابھی تک کوئی لُک محفوظ نہیں کی ہے۔'
                  : language === 'hi'
                  ? 'आपकी लुकबुक अभी खाली है। AI से आउटफिट पूछें और "सेव करें" दबाएँ।'
                  : language === 'roman'
                  ? 'Abhi tak koi look save nahi hui. AI se styling poochein aur "Save to Lookbook" dabayein.'
                  : 'Your lookbook is empty. Ask the AI Stylist for an outfit and tap "Save to Lookbook".'}
              </p>
            </div>
          ) : (
            savedLooks.map((look) => {
              const catObj = CATEGORIES.find((c) => c.id === look.advice.category);
              return (
                <div
                  key={look.id}
                  className="liquid-glass-subcard atelier-top-glint relative overflow-hidden rounded-[22px] border border-border/80 p-5 hover:border-primary/50 transition-all duration-300 flex flex-col gap-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border/55 pb-3.5">
                    <div className="flex items-center gap-3">
                      <span className="atelier-icon-well w-9 h-9 rounded-xl flex items-center justify-center text-primary shrink-0">
                        <StudioIcon name={catObj?.iconKey || 'sparkles'} size={17} />
                      </span>
                      <div>
                        <h3 className="font-display font-bold text-[15.5px] tracking-tight text-foreground leading-snug">
                          {look.title}
                        </h3>
                        <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                          <Calendar size={12} />
                          {new Date(look.savedAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                          <span>·</span>
                          <span className="capitalize">{look.gender}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {onOpenLightbox && (
                        <button
                          onClick={() => onOpenLightbox(look)}
                          className="atelier-btn-press liquid-glass-pill flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:border-primary/45 hover:text-primary transition cursor-pointer"
                          title="View Outfit Image Full Screen"
                        >
                          <Maximize2 size={13} className="text-primary" />
                          <span>Full View</span>
                        </button>
                      )}

                      <button
                        onClick={() => onOpenDarziSlip(look)}
                        className="atelier-btn-press liquid-glass-pill flex items-center gap-1.5 rounded-full border border-primary/35 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/15 transition cursor-pointer"
                        title="View Master Darzi Tailor Slip"
                      >
                        <Scissors size={13} className="text-primary" />
                        <span>
                          {isUrdu ? 'درزی سلائی پرچی' : language === 'hi' ? 'दर्ज़ी पर्ची' : 'Darzi Slip'}
                        </span>
                      </button>

                      <button
                        onClick={() => handleShare(look)}
                        className="atelier-btn-press liquid-glass-pill flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:border-primary/45 transition cursor-pointer"
                        title="Copy to clipboard"
                      >
                        {copiedId === look.id ? <Check size={13} className="text-primary" /> : <Share2 size={13} className="text-primary" />}
                        <span>{copiedId === look.id ? 'Copied' : 'Share'}</span>
                      </button>

                      <button
                        onClick={() => onRemoveLook(look.id)}
                        className="atelier-btn-press rounded-full border border-transparent p-2 text-muted-foreground hover:border-border hover:bg-secondary/80 hover:text-foreground transition cursor-pointer"
                        title="Delete look"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  {/* Clean Structured Outfit Summary */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                    <div className="rounded-xl border border-border/45 bg-secondary/35 p-3 space-y-0.5">
                      <span className="block text-[10.5px] font-bold uppercase tracking-[0.12em] text-primary">
                        {t.topWear}
                      </span>
                      <span className="text-[13px] text-foreground leading-relaxed">{look.advice.top}</span>
                    </div>
                    <div className="rounded-xl border border-border/45 bg-secondary/35 p-3 space-y-0.5">
                      <span className="block text-[10.5px] font-bold uppercase tracking-[0.12em] text-primary">
                        {t.bottomWear}
                      </span>
                      <span className="text-[13px] text-foreground leading-relaxed">{look.advice.bottom}</span>
                    </div>
                    <div className="rounded-xl border border-border/45 bg-secondary/35 p-3 space-y-0.5">
                      <span className="block text-[10.5px] font-bold uppercase tracking-[0.12em] text-primary">
                        {t.footwear}
                      </span>
                      <span className="text-[13px] text-foreground leading-relaxed">{look.advice.footwear}</span>
                    </div>
                    <div className="rounded-xl border border-border/45 bg-secondary/35 p-3 space-y-0.5">
                      <span className="block text-[10.5px] font-bold uppercase tracking-[0.12em] text-primary">
                        {t.accessories}
                      </span>
                      <span className="text-[13px] text-foreground leading-relaxed">{look.advice.accessories}</span>
                    </div>
                  </div>

                  {/* Palette swatches & Budget */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-border/45">
                    {look.advice.colorHexes && look.advice.colorHexes.length > 0 && (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                          Palette
                        </span>
                        <div className="flex items-center gap-1.5">
                          {look.advice.colorHexes.map((hex, idx) => (
                            <span
                              key={idx}
                              className="h-4 w-4 rounded-full border border-border/75 shadow-xs"
                              style={{ backgroundColor: hex }}
                              title={hex}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    {look.advice.estimatedBudgetPkr && (
                      <span className="rounded-full border border-primary/35 bg-primary/10 px-3 py-1 text-xs font-bold text-primary tabular-nums">
                        {look.advice.estimatedBudgetPkr}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
