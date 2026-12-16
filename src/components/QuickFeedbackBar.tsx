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
      className="mt-2.5 liquid-glass-subcard rounded-xl border px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2.5 transition"
    >
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => handleThumbClick('up')}
          aria-label="Thumbs up"
          title="Helpful / Like this style"
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition cursor-pointer ${
            sentiment === 'up'
              ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
              : 'border-border bg-secondary/60 text-foreground hover:border-primary/40'
          }`}
        >
          <ThumbsUp size={15} strokeWidth={1.75} />
          <span>Helpful</span>
        </button>

        <button
          type="button"
          onClick={() => handleThumbClick('down')}
          aria-label="Thumbs down"
          title="Needs adjustment"
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition cursor-pointer ${
            sentiment === 'down'
              ? 'border-rose-500/60 bg-rose-500/20 text-rose-700 dark:text-rose-300'
              : 'border-border bg-secondary/60 text-foreground hover:border-primary/40'
          }`}
        >
          <ThumbsDown size={15} strokeWidth={1.75} />
          <span>Adjust</span>
        </button>
      </div>

      <div className="flex flex-1 items-center gap-2 min-w-0">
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
          className="w-full min-w-0 rounded-full border border-border bg-card/85 px-3.5 py-1.5 text-sm text-foreground placeholder:text-muted-foreground/75 focus:border-primary/60 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!correction.trim() && !sentiment}
          className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/15 px-3.5 py-1.5 text-sm font-semibold text-primary hover:bg-primary/25 transition disabled:opacity-40 cursor-pointer"
        >
          {savedNotice ? <Check size={14} /> : <Sparkles size={14} />}
          <span>{savedNotice ? 'Saved' : 'Remember'}</span>
        </button>
      </div>
    </form>
  );
};
