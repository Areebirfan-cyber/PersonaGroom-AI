import React, { useState } from 'react';
import { ThumbsUp, ThumbsDown, Check, Sparkles } from 'lucide-react';
import { StylingAdvice, Language } from '../types';

interface QuickFeedbackBarProps {
  messageId: string | number;
  advice: StylingAdvice;
  language: Language;
  initialSentiment?: 'up' | 'down' | null;
  initialCorrection?: string;
  onSubmitFeedback: (payload: {
    messageId: string | number;
    sentiment: 'up' | 'down' | null;
    correction: string;
    advice: StylingAdvice;
  }) => void;
}

export const QuickFeedbackBar: React.FC<QuickFeedbackBarProps> = ({
  messageId,
  advice,
  language,
  initialSentiment = null,
  initialCorrection = '',
  onSubmitFeedback,
}) => {
  const [sentiment, setSentiment] = useState<'up' | 'down' | null>(initialSentiment);
  const [correction, setCorrection] = useState<string>(initialCorrection);
  const [savedNotice, setSavedNotice] = useState<boolean>(
    Boolean(initialSentiment || initialCorrection)
  );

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

  const commitFeedback = (nextSentiment: 'up' | 'down' | null, nextCorrection: string) => {
    setSentiment(nextSentiment);
    onSubmitFeedback({
      messageId,
      sentiment: nextSentiment,
      correction: nextCorrection.trim(),
      advice,
    });
    setSavedNotice(true);
  };

  const handleThumbClick = (dir: 'up' | 'down') => {
    const nextSentiment = sentiment === dir ? null : dir;
    commitFeedback(nextSentiment, correction);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!correction.trim() && !sentiment) return;
    commitFeedback(sentiment, correction);
  };

  return (
    <form
      onSubmit={handleFormSubmit}
      dir={isUrdu ? 'rtl' : 'ltr'}
      className="mt-3 w-full max-w-full min-w-0 liquid-glass-subcard rounded-2xl border border-border/80 px-3.5 py-2.5 flex flex-wrap items-center gap-2 transition"
    >
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => handleThumbClick('up')}
          aria-label="Thumbs up"
          title="Helpful / Like this style"
          className={`atelier-btn-press shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold tracking-wide transition cursor-pointer ${
            sentiment === 'up'
              ? 'atelier-cta-sheen border-primary bg-gradient-brand text-primary-foreground shadow-xs'
              : 'liquid-glass-pill border-border text-foreground hover:border-primary/45 hover:text-primary'
          }`}
        >
          <ThumbsUp size={13} strokeWidth={1.85} />
          <span>Helpful</span>
        </button>

        <button
          type="button"
          onClick={() => handleThumbClick('down')}
          aria-label="Thumbs down"
          title="Needs adjustment"
          className={`atelier-btn-press shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold tracking-wide transition cursor-pointer ${
            sentiment === 'down'
              ? 'border-primary/50 bg-primary/14 text-foreground shadow-xs'
              : 'liquid-glass-pill border-border text-foreground hover:border-primary/45 hover:text-primary'
          }`}
        >
          <ThumbsDown size={13} strokeWidth={1.85} />
          <span>Adjust</span>
        </button>
      </div>

      <div className="flex flex-1 flex-wrap sm:flex-nowrap items-center gap-2 min-w-[140px]">
        <input
          type="text"
          value={correction}
          onChange={(e) => {
            setCorrection(e.target.value);
            if (savedNotice) setSavedNotice(false);
          }}
          placeholder={
            language === 'hi'
              ? 'आपको क्या पसंद आया या क्या बदलवाना चाहेंगे?'
              : isUrdu
              ? 'آپ کو کیا پسند آیا یا کیا تبدیلی چاہیں گے؟'
              : 'What did you like or want changed?'
          }
          className="liquid-glass-input w-full min-w-[140px] flex-1 rounded-full border px-3.5 py-1.5 text-xs sm:text-sm text-foreground placeholder:text-muted-foreground/75 focus:border-primary/60 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!correction.trim() && !sentiment}
          className={`atelier-btn-press shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold tracking-wide transition disabled:opacity-40 cursor-pointer ${
            savedNotice
              ? 'atelier-cta-sheen border-primary/70 bg-gradient-brand text-primary-foreground shadow-sm'
              : 'border-primary/45 bg-primary/14 text-primary hover:bg-primary/24'
          }`}
        >
          {savedNotice ? <Check size={13} /> : <Sparkles size={13} />}
          <span>{savedNotice ? 'Saved' : 'Remember'}</span>
        </button>
      </div>
    </form>
  );
};
