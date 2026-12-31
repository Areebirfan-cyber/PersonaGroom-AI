import React from 'react';
import { AdviceRating, UserLearningProfile, Language } from '../types';
import { UI_TRANSLATIONS, FEEDBACK_TAGS } from '../data/fashionKnowledge';
import { StudioIcon } from './StudioIcon';
import { X, Brain, Sparkles, ThumbsUp, ThumbsDown, Star, Trash2, Award, CheckCircle2 } from 'lucide-react';

interface StylistMemoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserLearningProfile;
  ratings: AdviceRating[];
  language: Language;
  onResetMemory: () => void;
}

export const StylistMemoryModal: React.FC<StylistMemoryModalProps> = ({
  isOpen,
  onClose,
  profile,
  ratings,
  language,
  onResetMemory,
}) => {
  if (!isOpen) return null;

  const t = UI_TRANSLATIONS[language] || UI_TRANSLATIONS.en;
  const isUrdu = language === 'ur';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="atelier-modal-backdrop fixed inset-0 transition-opacity"
        onClick={onClose}
      />

      {/* Modal Dialog */}
      <div
        className="liquid-glass-card atelier-modal-enter relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-[26px] border border-border p-5 sm:p-6 text-foreground shadow-2xl"
        dir={isUrdu ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-border/60 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-primary/12 p-2 text-primary border border-primary/30 shrink-0">
              <Brain size={20} />
            </div>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-foreground flex flex-wrap items-center gap-2">
                <span>{t.stylistMemoryTitle}</span>
                <span className="rounded-full bg-primary/12 border border-primary/25 px-2 py-0.5 text-xs font-sans font-semibold text-primary">
                  Active Learning Engine
                </span>
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                {t.stylistMemorySubtitle}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="liquid-glass-pill rounded-xl border p-1.5 text-muted-foreground hover:text-foreground transition cursor-pointer"
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Analytics & Satisfaction Stats Banner */}
        <div className="my-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="liquid-glass-subcard rounded-2xl border border-border p-3.5 flex flex-col items-center justify-center text-center">
            <span className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
              {t.totalRatedLooks}
            </span>
            <span className="mt-1 font-display text-sm font-bold text-foreground">
              {profile.totalRatings}
            </span>
            <span className="text-sm text-muted-foreground">Recorded Consultations</span>
          </div>

          <div className="liquid-glass-subcard rounded-2xl border border-border p-3.5 flex flex-col items-center justify-center text-center">
            <span className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
              {t.satisfactionRate}
            </span>
            <span className="mt-1 font-display text-sm font-bold text-foreground">
              {profile.totalRatings > 0 ? `${profile.satisfactionRate}%` : 'N/A'}
            </span>
            <div className="mt-1 w-full bg-border rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-primary h-full rounded-full transition-all duration-500"
                style={{ width: `${profile.satisfactionRate}%` }}
              />
            </div>
          </div>

          <div className="liquid-glass-subcard rounded-2xl border border-border p-3.5 flex flex-col items-center justify-center text-center">
            <span className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
              Average Rating
            </span>
            <div className="mt-1 flex items-center gap-1 font-display text-sm font-bold text-foreground">
              <Star size={20} className="fill-primary text-primary" />
              <span>{profile.totalRatings > 0 ? `${profile.averageScore}` : '0.0'}</span>
              <span className="text-sm text-muted-foreground font-normal">/ 5.0</span>
            </div>
            <span className="text-sm text-muted-foreground">Quality Score</span>
          </div>
        </div>

        {profile.totalRatings === 0 ? (
          /* Empty State */
          <div className="rounded-xl border border-dashed border-border p-8 text-center my-4">
            <Award className="mx-auto h-10 w-10 text-muted-foreground/40 mb-2" />
            <h3 className="text-sm font-semibold text-foreground">No Rated Consultations Yet</h3>
            <p className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto">
              Rate any styling suggestion with 1 to 5 stars to train PersonaGroom AI. The agent will
              automatically learn your favorite fabrics, color preferences, and tailoring cuts.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* What AI Learned About You */}
            <div className="liquid-glass-subcard rounded-2xl border border-border p-4">
              <h3 className="text-sm font-bold uppercase tracking-wider text-foreground mb-3 flex items-center gap-1.5">
                <Sparkles size={14} className="text-primary" />
                <span>Learned Personal Styling Taste</span>
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                {/* Praised Elements */}
                <div className="rounded-xl bg-secondary/50 border border-border p-3">
                  <div className="flex items-center gap-1.5 font-bold text-foreground mb-1.5">
                    <ThumbsUp size={13} className="text-primary" />
                    <span>Favored Elements & Preferences</span>
                  </div>
                  {profile.likedElements.length > 0 ? (
                    <ul className="space-y-1 text-muted-foreground text-sm">
                      {profile.likedElements.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <CheckCircle2 size={12} className="text-primary mt-0.5 shrink-0" />
                          <span className="text-foreground">{item}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground italic">
                      Give 4-5 stars on your favorite looks to add favored cuts & fabrics here.
                    </p>
                  )}
                </div>

                {/* Disliked / Avoid Elements */}
                <div className="rounded-xl bg-secondary/50 border border-border p-3">
                  <div className="flex items-center gap-1.5 font-bold text-foreground mb-1.5">
                    <ThumbsDown size={13} className="text-muted-foreground" />
                    <span>Avoidances & Critiques</span>
                  </div>
                  {profile.dislikedElements.length > 0 ? (
                    <ul className="space-y-1 text-muted-foreground text-sm">
                      {profile.dislikedElements.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span className="text-primary shrink-0 font-bold">•</span>
                          <span className="text-foreground">{item}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground italic">
                      Give 1-3 stars on outfits that don't suit you to teach the AI what to avoid.
                    </p>
                  )}
                </div>
              </div>

              {/* Tag Breakdown */}
              {profile.topLikedTags.length > 0 && (
                <div className="mt-3 pt-3 border-t border-border/50">
                  <span className="text-sm font-bold uppercase tracking-wider text-muted-foreground block mb-1.5">
                    Top Praise Themes:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {profile.topLikedTags.map(({ tag, count }) => {
                      const config = FEEDBACK_TAGS.find((t) => t.id === tag);
                      return (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1.5 rounded-full bg-secondary border border-border px-2.5 py-0.5 text-sm text-foreground font-medium"
                        >
                          <StudioIcon name={config?.iconKey || 'sparkles'} size={12} className="text-primary" />
                          <span>{config?.label[language] || config?.label.en || tag}</span>
                          <span className="text-sm text-primary font-bold">×{count}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* User Notes */}
              {profile.recentNotes.length > 0 && (
                <div className="mt-3 pt-3 border-t border-border/50">
                  <span className="text-sm font-bold uppercase tracking-wider text-muted-foreground block mb-1.5">
                    Direct Stylist Instructions You Shared:
                  </span>
                  <div className="space-y-1">
                    {profile.recentNotes.map((note, idx) => (
                      <div
                        key={idx}
                        className="rounded bg-secondary/40 px-2.5 py-1 text-sm text-foreground italic border-l-2 border-primary"
                      >
                        "{note}"
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Ratings History List */}
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-2">
                Recent Rated Consultations ({ratings.length})
              </h3>
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {ratings.slice().reverse().map((r) => (
                  <div
                    key={r.id}
                    className="liquid-glass-subcard rounded-xl border border-border p-2.5 text-sm flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5 max-w-[70%]">
                      <div className="flex items-center gap-1.5">
                        <div className="flex items-center text-primary">
                          {Array.from({ length: r.score }).map((_, i) => (
                            <Star key={i} size={12} className="fill-primary text-primary" />
                          ))}
                        </div>
                        <span className="font-semibold text-foreground text-sm">
                          {r.score}/5 · {r.stylePreference.toUpperCase()}
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {new Date(r.createdAt).toLocaleDateString([], {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      </div>
                      <p className="text-sm text-muted-foreground truncate">
                        {r.adviceHighlights.top}
                      </p>
                      {r.comment && (
                        <p className="text-sm text-foreground italic">"{r.comment}"</p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {r.tags.slice(0, 2).map((tId) => {
                        const conf = FEEDBACK_TAGS.find((f) => f.id === tId);
                        return (
                          <span
                            key={tId}
                            className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-sm text-muted-foreground"
                          >
                            <StudioIcon name={conf?.iconKey || 'sparkles'} size={10} className="text-primary" />
                            <span>{conf?.label[language] || tId}</span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-4">
          {profile.totalRatings > 0 ? (
            <button
              onClick={() => {
                if (window.confirm('Are you sure you want to reset your AI stylist learned memory?')) {
                  onResetMemory();
                }
              }}
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition cursor-pointer"
            >
              <Trash2 size={13} />
              <span>{t.clearMemory}</span>
            </button>
          ) : (
            <div />
          )}

          <button
            onClick={onClose}
            className="atelier-cta-sheen rounded-xl bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-92 transition shadow-xs cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
