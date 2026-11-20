import React, { useState } from 'react';
import {
  ArrowRight,
  Camera,
  Box,
  Scissors,
  Sparkles,
  Check,
  ShieldCheck,
  Palette,
} from 'lucide-react';
import { BrandMonogram } from './BrandMonogram';

export type AuthIntentTab = 'signin' | 'signup' | 'guest';

interface LandingPageProps {
  onOpenAuth: (tab?: AuthIntentTab, contextNotice?: string, pendingPrompt?: string) => void;
}

interface SampleLook {
  id: string;
  tabLabel: string;
  occasion: string;
  title: string;
  fabric: string;
  darziSpec: string;
  groomingNote: string;
  budgetPkr: string;
  imageSrc: string;
  imageAlt: string;
  swatches: Array<{ name: string; hex: string }>;
  prompt: string;
}

const SAMPLE_LOOKBOOK: SampleLook[] = [
  {
    id: 'barat',
    tabLabel: 'Barat Couture',
    occasion: 'Evening Barat · Royal Heritage',
    title: 'Royal Emerald Velvet Sherwani & Ivory Churidar',
    fabric: 'Katan Raw Silk & Hand-Dabka Velvet Collar',
    darziSpec: 'Structured Band Collar · 1.5" Placket · Tapered Churidar',
    groomingNote: 'Tapered Low Fade · Clean Khat Beard · Dark Oud & Saffron Attar',
    budgetPkr: 'PKR 24,000 – 38,000',
    imageSrc: '/assets/men_festive.jpg',
    imageAlt: 'Pakistani Royal Emerald Festive Sherwani Lookbook Sample',
    swatches: [
      { name: 'Royal Emerald', hex: '#064e3b' },
      { name: 'Pearl Ivory', hex: '#f5f0e6' },
      { name: 'Antique Gold', hex: '#c59b4f' },
    ],
    prompt:
      'Design a complete royal emerald Barat Sherwani look with ivory churidar, Darzi measurements, hair/beard grooming, and Oud fragrance pairing.',
  },
  {
    id: 'walima',
    tabLabel: 'Walima Festive',
    occasion: 'Reception Walima · Soft Pearl Elegance',
    title: 'Pearl Ivory & Champagne Chanderi Anarkali',
    fabric: 'Organza Kalidar Panel · Matte Zari Dupatta Border',
    darziSpec: 'Sweetheart Bodice · 14-Kali Flare · Churidars & Kiran Edging',
    groomingNote: 'Soft Waves · Dewy Warm-Peach Glaze · Polki Jhumkay & Rose Oud',
    budgetPkr: 'PKR 22,000 – 35,000',
    imageSrc: '/assets/women_festive.jpg',
    imageAlt: 'Pakistani Pearl Ivory and Gold Festive Anarkali Lookbook Sample',
    swatches: [
      { name: 'Pearl Ivory', hex: '#f5f0e6' },
      { name: 'Champagne Gold', hex: '#c59b4f' },
      { name: 'Deep Rosewood', hex: '#881337' },
    ],
    prompt:
      'Curate a pearl ivory and champagne gold Walima ensemble with matching Polki jewelry, makeup tones, footwear, and Darzi bodice measurements.',
  },
  {
    id: 'executive',
    tabLabel: 'Smart Casual',
    occasion: 'University & Executive · Everyday Crisp',
    title: 'Slate Sage Cotton Kurta & Textured Loafers',
    fabric: 'Breathable Egyptian Giza Cotton & Fine Self-Jacquard',
    darziSpec: 'Concealed Placket Ban Collar · Straight Hem · Slim Chinos',
    groomingNote: 'Matte Clay Textured Quiff · Trimmed Stubble · Citrus Cedar EDP',
    budgetPkr: 'PKR 6,500 – 11,500',
    imageSrc: '/assets/men_casual.jpg',
    imageAlt: 'Pakistani Smart Casual Menswear Kurta Lookbook Sample',
    swatches: [
      { name: 'Deep Sage', hex: '#2f4538' },
      { name: 'Sand Linen', hex: '#e6dec8' },
      { name: 'Burnished Tan', hex: '#8b5e34' },
    ],
    prompt:
      'Suggest 4 smart-casual Pakistani outfits for university and office under PKR 12,000 with breathable fabrics and grooming tips.',
  },
];

const FEATURE_HIGHLIGHTS = [
  {
    num: '01',
    id: 'styling-feature',
    icon: Sparkles,
    title: '360° Head-to-Toe Styling',
    subtitle: '4 curated options with fabric, shoes, hair, beard/makeup & fragrance',
    description:
      'Receive four complete seasonal combinations balanced for your skin undertone, occasion, and climate in English, Roman Urdu, or Urdu.',
    actionLabel: 'Explore Styling',
    notice: 'Sign in to generate your personalized 360° Pakistani fashion consultation.',
    prompt: 'Curate 4 complete 360° outfit options for a festive evening dinner with fabric, shoes, grooming, and fragrance pairing.',
  },
  {
    num: '02',
    id: 'audit-feature',
    icon: Camera,
    title: 'Visual Photo Audit',
    subtitle: 'Upload outfits or unstitched fabric for instant feedback',
    description:
      'Capture a live photo or upload unstitched fabric swatches to audit color harmony, fit balance, accessories, and virtual canvas try-ons.',
    actionLabel: 'Open Photo Audit',
    notice: 'Sign in to launch the Visual Photo Audit and Live Camera Stylist.',
    prompt: 'I want to audit an outfit photo and match accessories plus color harmony.',
  },
  {
    num: '03',
    id: 'runway-feature',
    icon: Box,
    title: 'Interactive 3D Runway',
    subtitle: 'Preview silhouettes and colors in 3D',
    description:
      'Inspect Pakistani sherwanis, shalwar kameez, waistcoats, prince coats, and festive drapes on an interactive 3D studio mannequin.',
    actionLabel: 'Preview 3D Studio',
    notice: 'Sign in to launch the interactive 3D Runway Visualizer.',
    prompt: 'Preview a Midnight Emerald and Antique Gold sherwani silhouette for 3D styling.',
  },
  {
    num: '04',
    id: 'darzi-feature',
    icon: Scissors,
    title: 'Smart Darzi Slip & Budget Planner',
    subtitle: 'Tailor-ready measurements in PKR',
    description:
      'Generate crisp Darzi tailoring slips covering collar cuts, cuff styles, trouser taper, and transparent PKR fabric & stitching budgets.',
    actionLabel: 'Build Darzi Slip',
    notice: 'Sign in to customize your Darzi Measurement Slip and PKR budget breakdown.',
    prompt: 'Create a complete Darzi tailoring measurement slip and PKR budget breakdown for a custom shalwar kameez.',
  },
] as const;

const SEASONAL_CAPSULES = [
  {
    title: 'Summer Lawn & Giza Cotton',
    detail: 'Breathable weaves · Ivory, Sage & Pale Mint · Daylight sun-care notes',
    budget: 'PKR 4,500 – 12,000',
    image: '/assets/women_casual.jpg',
    alt: 'Summer Pakistani Casual Cotton Look',
    prompt: 'Show 4 breathable Pakistani summer cotton & lawn styling options with skin-tone colors.',
  },
  {
    title: 'Festive Zewarat & Polki Accents',
    detail: 'Kundan Chokers · Chandbali Jhumkay · Velvet Potli & Khussa pairing',
    budget: 'PKR 8,000 – 28,000',
    image: '/assets/women_jewelry.jpg',
    alt: 'Traditional Pakistani Jewelry & Ornaments Styling',
    prompt: 'Recommend authentic Pakistani Zewarat, Jhumkay, and footwear pairings for a Mehndi night.',
  },
  {
    title: 'Heritage Footwear & Leather Craft',
    detail: 'Hand-stitched Peshawari Chappal · Velvet Khussa · Oxford Loafers',
    budget: 'PKR 5,000 – 16,000',
    image: '/assets/shoes_craft.jpg',
    alt: 'Handcrafted Pakistani Formal Footwear',
    prompt: 'Match traditional khussay, Peshawari chappal, and formal loafers to festive and office outfits.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({ onOpenAuth }) => {
  const [selectedLookId, setSelectedLookId] = useState<string>(SAMPLE_LOOKBOOK[0].id);
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});

  const activeLook =
    SAMPLE_LOOKBOOK.find((item) => item.id === selectedLookId) || SAMPLE_LOOKBOOK[0];

  const markImageError = (key: string) => {
    setImageErrors((prev) => ({ ...prev, [key]: true }));
  };

  return (
    <div
      className="min-h-[100dvh] w-full overflow-x-hidden font-sans text-[#14201b] selection:bg-[#064e3b] selection:text-[#fdfaf5]"
      style={{
        background:
          'radial-gradient(ellipse at 14% 8%, rgba(6, 78, 59, 0.11) 0%, transparent 48%), radial-gradient(ellipse at 86% 14%, rgba(197, 155, 79, 0.16) 0%, transparent 45%), linear-gradient(180deg, #fdfaf5 0%, #f6f1e7 55%, #efe8da 100%)',
      }}
    >
      {/* Slim 3-Zone iOS Liquid Glass Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#064e3b]/12 bg-[#fdfaf5]/78 backdrop-blur-2xl backdrop-saturate-150">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
          {/* Brand Wordmark Only */}
          <a
            href="#top"
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#064e3b] rounded-xl"
          >
            <BrandMonogram className="w-9 h-9 border-[#c59b4f]/45 bg-[#064e3b]/8 text-[#064e3b]" />
            <span className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#0d281f]">
              Persona<span className="text-[#9e7726]">Groom</span>AI
            </span>
          </a>

          {/* Single-Line Navigation Links */}
          <nav
            aria-label="Studio sections"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#2d4038]"
          >
            <a
              href="#features"
              className="whitespace-nowrap shrink-0 hover:text-[#064e3b] hover:underline underline-offset-4 transition-colors"
            >
              Capabilities
            </a>
            <a
              href="#lookbook-preview"
              className="whitespace-nowrap shrink-0 hover:text-[#064e3b] hover:underline underline-offset-4 transition-colors"
            >
              Lookbook
            </a>
            <a
              href="#capsules"
              className="whitespace-nowrap shrink-0 hover:text-[#064e3b] hover:underline underline-offset-4 transition-colors"
            >
              Craft &amp; Darzi
            </a>
          </nav>

          {/* Auth Action Buttons */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('signin', 'Sign in to access your saved Wardrobe & Lookbook.')}
              className="whitespace-nowrap shrink-0 rounded-full px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-[#0d281f] hover:bg-[#064e3b]/8 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#064e3b]"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenAuth('signup', 'Create your PersonaGroomAI studio profile or continue as a guest.')
              }
              className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 rounded-full border border-[#c59b4f]/50 bg-[#064e3b] px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold text-[#fdfaf5] shadow-[0_8px_22px_-6px_rgba(6,78,59,0.45)] hover:bg-[#053d2e] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c59b4f]"
            >
              <span>Get Started</span>
              <ArrowRight size={14} strokeWidth={2} />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Split Section */}
      <main id="top" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10 pt-8 pb-16 sm:pt-12 lg:pt-14">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          {/* Left Hero Copy + Primary CTA */}
          <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wide text-[#064e3b]">
              <span>Pakistani Fashion Intelligence</span>
              <span aria-hidden="true" className="text-[#9e7726]">·</span>
              <span>Personal Grooming Studio</span>
              <span aria-hidden="true" className="text-[#9e7726]">·</span>
              <span>English, Roman Urdu &amp; اردو</span>
            </div>

            <h1 className="font-display text-[clamp(2.3rem,4.3vw,3.9rem)] font-bold leading-[1.06] tracking-tight text-[#0d281f] text-balance max-w-2xl">
              Your Personal Pakistani Fashion Stylist &amp; Grooming Studio
            </h1>

            <p className="text-base sm:text-lg leading-relaxed text-[#384a42] max-w-2xl">
              Get 360° head-to-toe outfit curation, skin-tone color matching, interactive 3D Runway
              previews, and tailor-ready Darzi measurement slips calibrated for Pakistani seasons,
              weddings, and PKR budgets.
            </p>

            {/* Primary CTA */}
            <div className="flex flex-wrap items-center gap-4 pt-1">
              <button
                type="button"
                onClick={() =>
                  onOpenAuth('signin', 'Sign in to start your personal styling consultation.')
                }
                className="inline-flex items-center justify-center gap-2.5 rounded-full border border-[#d4af37]/60 bg-[#064e3b] px-7 py-3.5 text-sm sm:text-base font-semibold text-[#fdfaf5] shadow-[0_14px_30px_-10px_rgba(6,78,59,0.55)] hover:bg-[#04392b] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c59b4f]"
              >
                <span>Start Styling Now</span>
                <ArrowRight size={17} strokeWidth={2} />
              </button>

              <button
                type="button"
                onClick={() =>
                  onOpenAuth('guest', 'Continue instantly in Guest Mode or sign in with Google/Email.')
                }
                className="inline-flex items-center justify-center gap-2 rounded-full border border-[#064e3b]/20 bg-white/70 backdrop-blur-md px-5 py-3.5 text-sm font-semibold text-[#0d281f] hover:border-[#9e7726]/60 hover:bg-white/90 transition cursor-pointer"
              >
                <span>Guest Studio Preview</span>
              </button>
            </div>

            {/* Clean Unboxed Prompt Triggers (click triggers login & queues prompt) */}
            <div className="pt-3 border-t border-[#064e3b]/12 space-y-2.5">
              <p className="text-xs font-semibold text-[#5a6c64]">
                Try a sample brief to enter the studio:
              </p>
              <div className="flex flex-wrap gap-2">
                {[
                  'Barat Emerald Sherwani & Oud Pairing',
                  'Walima Ivory Anarkali & Polki Jewelry',
                  'Summer Linen Shalwar Kameez under PKR 9,000',
                ].map((samplePrompt) => (
                  <button
                    key={samplePrompt}
                    type="button"
                    onClick={() =>
                      onOpenAuth(
                        'signin',
                        `Sign in to consult PersonaGroomAI on: "${samplePrompt}"`,
                        samplePrompt
                      )
                    }
                    className="rounded-xl border border-[#064e3b]/15 bg-white/65 backdrop-blur-md px-3.5 py-2 text-xs font-medium text-[#1b3329] hover:border-[#9e7726] hover:bg-white transition cursor-pointer text-left"
                  >
                    {samplePrompt}
                  </button>
                ))}
              </div>
            </div>

            {/* Unboxed Editorial Proof Metrics */}
            <div className="grid grid-cols-3 gap-4 pt-2 max-w-xl">
              <div>
                <p className="font-display text-2xl sm:text-3xl font-bold text-[#064e3b] tabular-nums">
                  4 Looks
                </p>
                <p className="text-xs text-[#4b5d55] mt-0.5">Curated options per consultation</p>
              </div>
              <div>
                <p className="font-display text-2xl sm:text-3xl font-bold text-[#064e3b] tabular-nums">
                  3D &amp; Canvas
                </p>
                <p className="text-xs text-[#4b5d55] mt-0.5">Runway &amp; Virtual Try-On</p>
              </div>
              <div>
                <p className="font-display text-2xl sm:text-3xl font-bold text-[#9e7726] tabular-nums">
                  PKR Slips
                </p>
                <p className="text-xs text-[#4b5d55] mt-0.5">Darzi tailoring specs included</p>
              </div>
            </div>
          </div>

          {/* Right Column — Interactive Sample Lookbook Preview Card */}
          <div id="lookbook-preview" className="lg:col-span-5 flex">
            <div className="flex w-full flex-col justify-between rounded-[28px] border border-[#064e3b]/15 bg-white/75 backdrop-blur-2xl backdrop-saturate-150 p-5 sm:p-6 shadow-[0_24px_60px_-22px_rgba(6,78,59,0.22)]">
              {/* Segmented Lookbook Selector Tabs */}
              <div className="flex items-center justify-between gap-2 pb-4">
                <div
                  role="tablist"
                  aria-label="Sample Lookbook Previews"
                  className="flex flex-1 items-center gap-1 rounded-xl bg-[#064e3b]/7 p-1"
                >
                  {SAMPLE_LOOKBOOK.map((item) => {
                    const active = item.id === activeLook.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSelectedLookId(item.id)}
                        className={`flex-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                          active
                            ? 'bg-[#064e3b] text-[#fdfaf5] shadow-sm'
                            : 'text-[#384a42] hover:text-[#0d281f]'
                        }`}
                      >
                        {item.tabLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Lookbook Photo Container */}
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#064e3b]/10 bg-[#0d281f]">
                {!imageErrors[activeLook.id] ? (
                  <img
                    src={activeLook.imageSrc}
                    alt={activeLook.imageAlt}
                    referrerPolicy="no-referrer"
                    onError={() => markImageError(activeLook.id)}
                    className="h-full w-full object-cover object-top transition-opacity duration-300"
                  />
                ) : (
                  <div
                    className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center text-[#fdfaf5]"
                    style={{
                      background:
                        'radial-gradient(circle at 30% 25%, #0b6b52 0%, #064e3b 55%, #022c22 100%)',
                    }}
                  >
                    <BrandMonogram className="w-11 h-11 text-[#e6c36e] border-[#e6c36e]/40" />
                    <p className="font-display text-lg font-semibold">{activeLook.title}</p>
                  </div>
                )}
                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-4 pt-12 text-[#fdfaf5]"
                >
                  <p className="text-[11px] font-medium text-[#e6c36e]">{activeLook.occasion}</p>
                  <h2 className="font-display text-xl font-bold leading-snug text-white">
                    {activeLook.title}
                  </h2>
                </div>
              </div>

              {/* Clean Typographic Specs (No Nested Cards) */}
              <div className="mt-4 divide-y divide-[#064e3b]/10 text-xs">
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <span className="font-semibold text-[#4b5d55] shrink-0">Palette</span>
                  <div className="flex items-center gap-2 min-w-0">
                    {activeLook.swatches.map((swatch) => (
                      <span
                        key={swatch.name}
                        className="inline-flex items-center gap-1.5 text-[#14201b] font-medium"
                      >
                        <span
                          className="h-3 w-3 rounded-full border border-black/15 shrink-0"
                          style={{ backgroundColor: swatch.hex }}
                          aria-hidden="true"
                        />
                        <span className="hidden sm:inline">{swatch.name}</span>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-start justify-between gap-4 py-2.5">
                  <span className="font-semibold text-[#4b5d55] shrink-0">Darzi Cut</span>
                  <span className="text-right text-[#14201b] font-medium leading-snug">
                    {activeLook.darziSpec}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-4 py-2.5">
                  <span className="font-semibold text-[#4b5d55] shrink-0">Grooming &amp; Oud</span>
                  <span className="text-right text-[#14201b] font-medium leading-snug">
                    {activeLook.groomingNote}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 py-2.5">
                  <span className="font-semibold text-[#4b5d55]">Estimated PKR</span>
                  <span className="font-bold text-[#064e3b] tabular-nums">{activeLook.budgetPkr}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  onOpenAuth(
                    'signin',
                    `Sign in to customize "${activeLook.title}" and print its Darzi Slip.`,
                    activeLook.prompt
                  )
                }
                className="mt-3 w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-[#c59b4f]/45 bg-[#064e3b] px-4 py-3 text-xs sm:text-sm font-semibold text-[#fdfaf5] hover:bg-[#04392b] transition cursor-pointer"
              >
                <span>Consult &amp; Customize This Look</span>
                <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </section>

        {/* Feature Highlights Grid (4 Frosted-Glass Cards) */}
        <section id="features" className="mt-16 sm:mt-24 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#064e3b]/12 pb-6">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-[#9e7726]">
                Studio Architecture · Four Integrated Capabilities
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0d281f] text-balance">
                Everything Needed From Fabric Selection to Final Stitch
              </h2>
            </div>
            <p className="text-sm text-[#4b5d55] max-w-md">
              Select any studio capability below to sign in and unlock the full PersonaGroomAI
              workspace.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {FEATURE_HIGHLIGHTS.map((feature) => {
              const Icon = feature.icon;
              return (
                <button
                  key={feature.id}
                  type="button"
                  onClick={() => onOpenAuth('signin', feature.notice, feature.prompt)}
                  className="group flex flex-col justify-between rounded-3xl border border-[#064e3b]/14 bg-white/72 backdrop-blur-2xl p-6 text-left shadow-[0_14px_34px_-18px_rgba(6,78,59,0.18)] hover:-translate-y-0.5 hover:border-[#9e7726]/55 hover:bg-white/90 transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#064e3b]"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-xl font-bold text-[#9e7726] tabular-nums">
                        {feature.num}.
                      </span>
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#064e3b]/15 bg-[#064e3b]/8 text-[#064e3b] group-hover:bg-[#064e3b] group-hover:text-[#fdfaf5] transition-colors">
                        <Icon size={18} strokeWidth={1.75} />
                      </span>
                    </div>

                    <div className="space-y-2">
                      <h3 className="font-display text-xl font-bold text-[#0d281f] leading-snug">
                        {feature.title}
                      </h3>
                      <p className="text-xs font-semibold text-[#064e3b] leading-relaxed">
                        {feature.subtitle}
                      </p>
                      <p className="text-sm text-[#4b5d55] leading-relaxed">
                        {feature.description}
                      </p>
                    </div>
                  </div>

                  <div className="mt-6 pt-4 border-t border-[#064e3b]/10 flex items-center justify-between text-xs font-semibold text-[#0d281f] group-hover:text-[#064e3b]">
                    <span>{feature.actionLabel}</span>
                    <ArrowRight
                      size={14}
                      className="transition-transform group-hover:translate-x-1"
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Craft, Skin Tone & Seasonal Capsules Showcase */}
        <section id="capsules" className="mt-16 sm:mt-24 space-y-8">
          <div className="rounded-[30px] border border-[#c59b4f]/35 bg-[#042f24] text-[#fdfaf5] p-6 sm:p-10 shadow-[0_24px_60px_-20px_rgba(2,44,34,0.55)]">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-5 space-y-4">
                <p className="text-xs font-semibold text-[#e6c36e]">
                  Deep Royal Emerald &amp; Antique Gold Atelier
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold leading-tight text-balance">
                  Calibrated for Pakistani Skin Tones, Seasons &amp; Tailors
                </h2>
                <p className="text-sm sm:text-base text-[#d5e5de] leading-relaxed">
                  Whether matching warm wheatish undertones for an afternoon Nikah or specifying
                  double-cuff measurements for your local Darzi, every detail syncs safely to your
                  personal Lookbook &amp; Digital Wardrobe.
                </p>

                <ul className="space-y-2.5 pt-1 text-xs sm:text-sm text-[#e7f1ec]">
                  <li className="flex items-center gap-2.5">
                    <Palette size={15} className="text-[#e6c36e] shrink-0" />
                    <span>Golden, Olive, Warm &amp; Cool Undertone Color Matching</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check size={15} className="text-[#e6c36e] shrink-0" />
                    <span>Free-Tier Live Camera Stylist &amp; Canvas Virtual Try-On</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <ShieldCheck size={15} className="text-[#e6c36e] shrink-0" />
                    <span>Google, Email, or 1-Click Guest Vault Access</span>
                  </li>
                </ul>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenAuth('signin', 'Sign in to unlock your full PersonaGroomAI workspace.')
                    }
                    className="inline-flex items-center gap-2 rounded-full border border-[#e6c36e]/60 bg-[#e6c36e] px-6 py-3 text-xs sm:text-sm font-bold text-[#042f24] hover:bg-[#f0d182] transition cursor-pointer"
                  >
                    <span>Unlock Full Studio</span>
                    <ArrowRight size={15} />
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
                {SEASONAL_CAPSULES.map((capsule) => (
                  <button
                    key={capsule.title}
                    type="button"
                    onClick={() =>
                      onOpenAuth(
                        'signin',
                        `Sign in to explore ${capsule.title}.`,
                        capsule.prompt
                      )
                    }
                    className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-white/8 text-left hover:border-[#e6c36e]/65 hover:bg-white/12 transition cursor-pointer"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#022c22]">
                      {!imageErrors[capsule.title] ? (
                        <img
                          src={capsule.image}
                          alt={capsule.alt}
                          referrerPolicy="no-referrer"
                          onError={() => markImageError(capsule.title)}
                          className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#e6c36e]">
                          <Sparkles size={22} />
                        </div>
                      )}
                    </div>
                    <div className="p-3.5 space-y-1.5">
                      <h3 className="font-display text-base font-bold text-white leading-snug">
                        {capsule.title}
                      </h3>
                      <p className="text-[11px] text-[#cbe0d7] leading-relaxed">{capsule.detail}</p>
                      <p className="text-[11px] font-semibold text-[#e6c36e] pt-1 tabular-nums">
                        {capsule.budget}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Site Footer */}
      <footer className="border-t border-[#064e3b]/12 bg-white/45 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-4 px-4 sm:px-6 lg:px-10 py-6 text-xs text-[#4b5d55]">
          <div className="flex items-center gap-2.5">
            <BrandMonogram className="w-7 h-7 border-[#c59b4f]/40 bg-[#064e3b]/8 text-[#064e3b]" />
            <span className="font-semibold text-[#0d281f]">PersonaGroomAI</span>
            <span aria-hidden="true">·</span>
            <span>Pakistani Fashion Intelligence &amp; Personal Grooming Studio</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => onOpenAuth('signin')}
              className="font-semibold text-[#0d281f] hover:text-[#064e3b] cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="font-semibold text-[#064e3b] hover:underline cursor-pointer"
            >
              Get Started
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
