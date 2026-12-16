import React, { useState } from 'react';
import { StylingAdvice, AdviceRating, Language, StylePreference } from '../types';
import { FEEDBACK_TAGS, UI_TRANSLATIONS } from '../data/fashionKnowledge';
import { StudioIcon } from './StudioIcon';
import { Star, ThumbsUp, ThumbsDown, Check, Sparkles, MessageSquare, ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';

interface AdviceRatingCardProps {
  messageId: string | number;
  advice: StylingAdvice;
  language: Language;
  stylePreference: StylePreference;
  existingRating?: AdviceRating;
  onSaveRating: (rating: AdviceRating) => void;
}

export const AdviceRatingCard: React.FC<AdviceRatingCardProps> = ({
  messageId,
  advice,
  language,
  stylePreference,
  existingRating,
  onSaveRating,
}) => {
  const [hoveredScore, setHoveredScore] = useState<number | null>(null);
  const [score, setScore] = useState<number>(existingRating?.score || 0);
  const [selectedTags, setSelectedTags] = useState<string[]>(existingRating?.tags || []);
  const [comment, setComment] = useState<string>(existingRating?.comment || '');
  const [isExpanded, setIsExpanded] = useState<boolean>(!existingRating);
  const [isEditing, setIsEditing] = useState<boolean>(!existingRating);
  const [isSubmitted, setIsSubmitted] = useState<boolean>(!!existingRating);
  const [showCommentBox, setShowCommentBox] = useState<boolean>(!!existingRating?.comment);

  const t = UI_TRANSLATIONS[language] || UI_TRANSLATIONS.en;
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

  const handleSelectStar = (val: number) => {
    setScore(val);
    setIsEditing(true);
    setIsExpanded(true);

    // Auto-preselect default tags if none chosen yet
    if (selectedTags.length === 0) {
      if (val >= 4) {
        setSelectedTags(['perfect_colors']);
      } else if (val <= 2) {
        setSelectedTags(['impractical_fabric']);
      }
    }
  };

  const handleToggleTag = (tagId: string) => {
    setSelectedTags((prev) =>
      prev.includes(tagId) ? prev.filter((t) => t !== tagId) : [...prev, tagId]
    );
  };

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (score === 0) return;

    const ratingObj: AdviceRating = {
      id: existingRating?.id || `rating_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      messageId,
      score,
      sentiment: score >= 4 ? 'positive' : score <= 2 ? 'negative' : 'neutral',
      tags: selectedTags,
      comment: comment.trim() || undefined,
      category: advice.category,
      stylePreference,
      adviceHighlights: {
        top: advice.top || undefined,
        bottom: advice.bottom || undefined,
        color: advice.color || undefined,
        fabric: advice.fabricRecommendation,
        darziTip: advice.darziTip,
        footwear: advice.footwear,
      },
      createdAt: existingRating?.createdAt || new Date().toISOString(),
    };

    onSaveRating(ratingObj);
    setIsSubmitted(true);
    setIsEditing(false);
  };

  const relevantTags = FEEDBACK_TAGS.filter((tag) =>
    score >= 4 ? tag.type === 'positive' : score <= 3 ? tag.type === 'negative' : true
  );

  return (
    <div
      className={`mt-3 rounded-xl border transition-all duration-300 ${
        isSubmitted && !isEditing
          ? 'border-primary/30 bg-primary/5 p-3.5'
          : 'border-border bg-card/70 p-4 shadow-xs'
      }`}
      dir={isUrdu ? 'rtl' : 'ltr'}
    >
      {/* Header bar: Stars & Status */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold text-foreground flex items-center gap-1.5">
            <Sparkles size={14} className="text-primary" />
            <span>{t.rateLook}</span>
          </span>

          {/* Interactive 5-Star Row */}
          <div className="flex items-center gap-1" onMouseLeave={() => setHoveredScore(null)}>
            {[1, 2, 3, 4, 5].map((starVal) => {
              const active = (hoveredScore !== null ? hoveredScore : score) >= starVal;
              return (
                <button
                  key={starVal}
                  type="button"
                  onClick={() => handleSelectStar(starVal)}
                  onMouseEnter={() => setHoveredScore(starVal)}
                  className="p-0.5 transition-transform hover:scale-120 focus:outline-none cursor-pointer"
                  aria-label={`Rate ${starVal} out of 5 stars`}
                  title={`${starVal} Star${starVal > 1 ? 's' : ''}`}
                >
                  <Star
                    size={18}
                    className={`transition-colors ${
                      active
                        ? 'fill-amber-400 text-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.5)]'
                        : 'text-muted-foreground/45 hover:text-amber-300'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {score > 0 && (
            <span className="text-sm font-semibold text-foreground">
              {score}/5
              {score >= 4 ? (
                <span className="ml-1 text-sm text-emerald-600 dark:text-emerald-400 font-normal">
                  (Loved it)
                </span>
              ) : score <= 2 ? (
                <span className="ml-1 text-sm text-rose-500 font-normal">(Needs adjustment)</span>
              ) : (
                <span className="ml-1 text-sm text-amber-500 font-normal">(Good)</span>
              )}
            </span>
          )}
        </div>

        {/* Status / Toggle Controls */}
        <div className="flex items-center gap-2">
          {isSubmitted && !isEditing ? (
            <div className="flex items-center gap-1 text-sm text-emerald-600 dark:text-emerald-400 font-medium">
              <Check size={14} />
              <span>{t.feedbackSaved}</span>
            </div>
          ) : (
            <span className="text-sm text-muted-foreground hidden sm:inline">
              {t.rateHelpText}
            </span>
          )}

          {isSubmitted && !isEditing ? (
            <button
              onClick={() => {
                setIsEditing(true);
                setIsExpanded(true);
              }}
              className="text-sm font-medium text-primary hover:underline flex items-center gap-1 ml-1 cursor-pointer"
            >
              <RotateCcw size={13} />
              <span>{t.changeRating}</span>
            </button>
          ) : (
            score > 0 && (
              <button
                onClick={() => setIsExpanded(!isExpanded)}
                className="text-muted-foreground hover:text-foreground p-1 rounded transition cursor-pointer"
                aria-label="Toggle details"
              >
                {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
            )
          )}
        </div>
      </div>

      {/* Expanded Feedback Tags & Note Box */}
      {isExpanded && score > 0 && (
        <div className="mt-3 space-y-3 pt-3 border-t border-border/50 text-sm">
          {/* Quick Feedback Tags */}
          <div>
            <p className="text-sm font-bold text-foreground mb-2">
              {score >= 4
                ? 'What made this look stand out for you?'
                : score <= 2
                ? 'What should the AI stylist avoid or change next time?'
                : 'Help refine this look:'}
            </p>
            <div className="flex flex-wrap gap-2">
              {relevantTags.map((tag) => {
                const isSelected = selectedTags.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => handleToggleTag(tag.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition cursor-pointer ${
                      isSelected
                        ? tag.type === 'positive'
                          ? 'border border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                          : 'border border-rose-500/50 bg-rose-500/15 text-rose-700 dark:text-rose-300 font-semibold'
                        : 'border border-border bg-secondary/50 text-foreground hover:bg-secondary'
                    }`}
                  >
                    <StudioIcon name={tag.iconKey} size={14} />
                    <span>{tag.label[language] || tag.label.en}</span>
                    {isSelected && <Check size={13} className="ml-0.5" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Note / Text input */}
          {showCommentBox ? (
            <div>
              <label className="block text-sm font-bold text-foreground mb-1.5">
                {t.tellStylist}
              </label>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={
                  isUrdu
                    ? 'مثلاً: مجھے یہ کڑھائی زیادہ لگی، آئندہ سادہ کرتا تجویز کریں۔'
                    : language === 'hi'
                    ? 'उदाहरण: रंग अच्छा लगा, अगली बार हल्का कॉटन कुर्ता सुझाएँ।'
                    : language === 'roman'
                    ? 'Jaise: Resham embroidery zyada hai, next time plain cotton latha suggest karein.'
                    : 'e.g. Love the mint shade, but prefer cigarette pants over loose shalwar next time.'
                }
                rows={2}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/65 focus:border-primary focus:outline-none"
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowCommentBox(true)}
              className="text-sm text-muted-foreground hover:text-primary transition flex items-center gap-1.5 cursor-pointer"
            >
              <MessageSquare size={14} />
              <span>+ Add a custom note for AI stylist</span>
            </button>
          )}

          {/* Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-sm text-muted-foreground">
              {score >= 4 ? (
                <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <ThumbsUp size={13} /> Will favor this aesthetic in future suggestions
                </span>
              ) : score <= 2 ? (
                <span className="text-rose-500 flex items-center gap-1">
                  <ThumbsDown size={13} /> Will avoid these elements in future looks
                </span>
              ) : (
                'Helps refine future suggestions'
              )}
            </span>

            <div className="flex items-center gap-2">
              {isSubmitted && (
                <button
                  type="button"
                  onClick={() => setIsExpanded(false)}
                  className="rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-secondary cursor-pointer"
                >
                  Close
                </button>
              )}

              <button
                type="button"
                onClick={() => handleSubmit()}
                className="rounded-md bg-primary px-3.5 py-1.5 text-sm font-semibold text-[#F9FAFB] shadow-xs hover:bg-primary/90 transition flex items-center gap-1.5 cursor-pointer"
              >
                <Check size={14} />
                <span>Save Feedback</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compact summary when collapsed after rating */}
      {isSubmitted && !isExpanded && !isEditing && selectedTags.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 pt-2 border-t border-border/40">
          <span className="text-sm text-muted-foreground font-semibold">Learned:</span>
          {selectedTags.map((tagId) => {
            const config = FEEDBACK_TAGS.find((t) => t.id === tagId);
            return (
              <span
                key={tagId}
                className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-sm text-foreground font-medium"
              >
                <StudioIcon name={config?.iconKey || 'sparkles'} size={12} className="text-primary" />
                <span>{config?.label[language] || config?.label.en || tagId}</span>
              </span>
            );
          })}
          {comment && (
            <span className="text-sm text-muted-foreground italic truncate max-w-[240px]">
              "{comment}"
            </span>
          )}
        </div>
      )}
    </div>
  );
};
