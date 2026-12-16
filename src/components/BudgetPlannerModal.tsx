import React, { useEffect, useState } from 'react';
import { Language, Gender } from '../types';
import { X, DollarSign, Sparkles, MapPin, CheckCircle2, ArrowRight } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  gender: Gender;
  inferredGender?: 'men' | 'women' | 'unisex';
  initialBudgetPkr?: number;
  inferredOccasion?: string;
  onApplyBudgetToChat: (prompt: string) => void;
}

export const BudgetPlannerModal: React.FC<Props> = ({
  isOpen,
  onClose,
  language,
  gender,
  inferredGender,
  initialBudgetPkr,
  inferredOccasion,
  onApplyBudgetToChat,
}) => {
  const [budgetTier, setBudgetTier] = useState<number>(initialBudgetPkr || 15000);

  useEffect(() => {
    if (!isOpen) return;
    if (initialBudgetPkr) {
      setBudgetTier(initialBudgetPkr);
    }
  }, [isOpen, initialBudgetPkr]);

  if (!isOpen) return null;

  const isUrdu = language === 'ur';

  const formatPKR = (amt: number) => `PKR ${amt.toLocaleString()}`;

  const fabricBudget = Math.round(budgetTier * 0.42);
  const stitchingBudget = Math.round(budgetTier * 0.22);
  const footwearBudget = Math.round(budgetTier * 0.22);
  const accessoriesBudget = Math.round(budgetTier * 0.14);

  const getShoppingTips = (budget: number) => {
    if (budget <= 10000) {
      return {
        strategy: 'Local Bazaars & Unstitched Cloth Savings',
        tips: [
          'Buy unstitched wash-and-wear cloth from local wholesale markets — it costs much less than ready-made brands.',
          'Ask your local tailor for clean straight stitching without costly extra piping or fancy work.',
          'Pick one versatile brown Peshawari chappal (leather sandals) or plain gold khussa (flat shoes) that goes with every outfit.',
        ],
        markets: 'Ichhra & Anarkali (Lahore), Zainab Market (Karachi), Raja Bazaar (Rawalpindi)',
      };
    } else if (budget <= 25000) {
      return {
        strategy: 'Brand Sale Pieces + Custom Fit',
        tips: [
          'Shop during seasonal sales at J., Sapphire, or Gul Ahmed (often up to 40% off).',
          'Ask your tailor for a clean ban collar (stand-up collar) and neat tapered trousers.',
          'Buy durable genuine leather shoes from Borjan or Servis that last multiple seasons.',
        ],
        markets: 'Liberty Market & Fortress (Lahore), Tariq Road & Dolmen (Karachi), F-7 Jinnah Super (Islamabad)',
      };
    } else {
      return {
        strategy: 'Premium Party Outfits & Custom Tailoring',
        tips: [
          'Choose soft Egyptian cotton, Boski (light smooth silk-feel cloth), or raw silk with neat embroidery.',
          'Add a well-fitted Jamawar or Banarsi waistcoat (sleeveless vest) with clean metal buttons.',
          'Pair with comfortable velvet khussas (traditional flat shoes) and a warm oud or rose scent.',
        ],
        markets: 'MM Alam Road (Lahore), Zamzama & Clifton (Karachi), Beverly Centre (Islamabad)',
      };
    }
  };

  const currentPlan = getShoppingTips(budgetTier);

  const effectiveGender =
    gender !== 'auto'
      ? gender
      : inferredGender && inferredGender !== 'unisex'
      ? inferredGender
      : 'auto';

  const handleApply = () => {
    const targetAudience =
      effectiveGender === 'women'
        ? 'women'
        : effectiveGender === 'men'
        ? 'men'
        : 'everyday wear';
    const occasionNote = inferredOccasion ? ` for ${inferredOccasion}` : '';
    const prompt = `Show me a complete, affordable outfit plan${occasionNote} within ${formatPKR(
      budgetTier
    )} for ${targetAudience}. Include simple clothing ideas, cloth types, easy tailor (Darzi) instructions, and where to shop.`;
    onApplyBudgetToChat(prompt);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className={`relative flex max-h-[92vh] w-full max-w-2xl flex-col rounded-2xl border border-border bg-card text-foreground shadow-2xl overflow-hidden ${
          isUrdu ? 'font-urdu text-right' : ''
        }`}
        dir={isUrdu ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4 bg-muted/40">
          <div className="flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-primary" />
            <h2 className="font-display text-sm font-bold">
              {isUrdu ? 'پاکستانی بجٹ آؤٹ فٹ پلانر' : 'Budget Outfit Planner (PKR)'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-muted-foreground hover:bg-secondary hover:text-foreground transition"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Preset Buttons */}
          <div>
            <label className="block text-sm font-bold uppercase tracking-wider text-muted-foreground mb-2">
              Select Your Outfit Budget (PKR)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[8000, 15000, 30000, 60000].map((tier) => (
                <button
                  key={tier}
                  onClick={() => setBudgetTier(tier)}
                  className={`rounded-xl border p-3 text-center transition ${
                    budgetTier === tier
                      ? 'border-primary bg-primary text-primary-foreground shadow-md'
                      : 'border-border bg-card hover:border-primary/40'
                  }`}
                >
                  <span className="block text-sm font-bold">{formatPKR(tier)}</span>
                  <span className="block text-sm opacity-80">
                    {tier <= 10000 ? 'Essential' : tier <= 20000 ? 'Smart Value' : tier <= 40000 ? 'Premium' : 'Wedding'}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Allocation Breakdown */}
          <div className="rounded-xl border border-border bg-muted/20 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <span className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                Smart Budget Split
              </span>
              <span className="text-sm font-bold text-primary">{formatPKR(budgetTier)}</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-card p-3 rounded-lg border border-border">
                <span className="text-sm text-muted-foreground uppercase block">Fabrics & Tops (42%)</span>
                <span className="text-sm font-bold text-foreground">{formatPKR(fabricBudget)}</span>
                <span className="text-sm text-muted-foreground block mt-0.5">2–3 suits unstitched</span>
              </div>
              <div className="bg-card p-3 rounded-lg border border-border">
                <span className="text-sm text-muted-foreground uppercase block">Tailor Silai (22%)</span>
                <span className="text-sm font-bold text-foreground">{formatPKR(stitchingBudget)}</span>
                <span className="text-sm text-muted-foreground block mt-0.5">Master darzi charges</span>
              </div>
              <div className="bg-card p-3 rounded-lg border border-border">
                <span className="text-sm text-muted-foreground uppercase block">Footwear (22%)</span>
                <span className="text-sm font-bold text-foreground">{formatPKR(footwearBudget)}</span>
                <span className="text-sm text-muted-foreground block mt-0.5">Peshawari / Khussa</span>
              </div>
              <div className="bg-card p-3 rounded-lg border border-border">
                <span className="text-sm text-muted-foreground uppercase block">Accessories (14%)</span>
                <span className="text-sm font-bold text-foreground">{formatPKR(accessoriesBudget)}</span>
                <span className="text-sm text-muted-foreground block mt-0.5">Attar, watch, brooch</span>
              </div>
            </div>

            {/* Strategy & Tips */}
            <div className="bg-card p-4 rounded-lg border border-border space-y-2.5">
              <div className="flex items-center gap-1.5 text-sm font-bold text-primary">
                <Sparkles size={14} />
                <span>Strategy: {currentPlan.strategy}</span>
              </div>
              <ul className="space-y-1.5 text-sm text-muted-foreground">
                {currentPlan.tips.map((tip, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 size={13} className="text-primary shrink-0 mt-0.5" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground pt-2 border-t border-border/60">
                <MapPin size={13} className="text-primary shrink-0" />
                <span>Recommended Markets: <strong>{currentPlan.markets}</strong></span>
              </div>
            </div>
          </div>

          {/* Action */}
          <button
            onClick={handleApply}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground shadow-elegant hover:opacity-90 transition"
          >
            <span>Ask AI Agent to Build This {formatPKR(budgetTier)} Capsule</span>
            <ArrowRight size={15} />
          </button>
        </div>
      </div>
    </div>
  );
};
