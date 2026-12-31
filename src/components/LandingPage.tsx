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
  Sun,
  Moon,
} from 'lucide-react';
import { BrandMonogram } from './BrandMonogram';
import { Theme } from '../types';

export type AuthIntentTab = 'signin' | 'signup' | 'guest';

interface LandingPageProps {
  onOpenAuth: (tab?: AuthIntentTab, contextNotice?: string, pendingPrompt?: string) => void;
  theme?: Theme;
  onToggleTheme?: () => void;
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
      'Suggest a royal emerald green Barat Sherwani (long wedding coat) look with cream pants, simple tailor measurements, easy hair and beard tips, and warm oud scent.',
  },
  {
    id: 'walima',
    tabLabel: 'Walima Festive',
    occasion: 'Reception Walima · Soft Pearl Look',
    title: 'Cream White & Gold Anarkali Dress',
    fabric: 'Soft Light Organza · Subtle Gold Border',
    darziSpec: 'Neat Neckline · Wide Flared Skirt · Fitted Pants',
    groomingNote: 'Soft Waves · Natural Fresh Makeup · Gold Earrings & Rose Scent',
    budgetPkr: 'PKR 22,000 – 35,000',
    imageSrc: '/assets/women_festive.jpg',
    imageAlt: 'Pakistani Pearl Ivory and Gold Festive Anarkali Lookbook Sample',
    swatches: [
      { name: 'Pearl Cream', hex: '#f5f0e6' },
      { name: 'Soft Gold', hex: '#c59b4f' },
      { name: 'Deep Rose', hex: '#881337' },
    ],
    prompt:
      'Suggest a cream white and soft gold Walima dress with matching earrings, light makeup shades, shoes, and simple tailor tips.',
  },
  {
    id: 'executive',
    tabLabel: 'Smart Casual',
    occasion: 'College & Office · Everyday Neat Look',
    title: 'Light Green Cotton Kurta & Brown Loafers',
    fabric: 'Soft Breathable Cotton',
    darziSpec: 'Clean Stand-Up Collar · Straight Hem · Slim Pants',
    groomingNote: 'Neat Short Hair · Clean Trimmed Beard · Fresh Light Perfume',
    budgetPkr: 'PKR 6,500 – 11,500',
    imageSrc: '/assets/men_casual.jpg',
    imageAlt: 'Pakistani Smart Casual Menswear Kurta Lookbook Sample',
    swatches: [
      { name: 'Deep Sage', hex: '#2f4538' },
      { name: 'Sand Cream', hex: '#e6dec8' },
      { name: 'Warm Brown', hex: '#8b5e34' },
    ],
    prompt:
      'Suggest 4 neat everyday outfits for college and office under PKR 12,000 with cool breathable cloth and easy grooming tips.',
  },
];

const FEATURE_HIGHLIGHTS = [
  {
    num: '01',
    id: 'styling-feature',
    icon: Sparkles,
    title: 'Head-to-Toe Outfit Help',
    subtitle: '4 easy outfit ideas with cloth, shoes, hair, beard or makeup, and scent',
    description:
      'Get four complete outfit ideas picked for your skin shade, weather, and event in simple English, Roman Urdu, or Urdu.',
    actionLabel: 'Explore Styling',
    notice: 'Sign in to get your personalized Pakistani outfit and grooming tips.',
    prompt: 'Suggest 4 complete outfit ideas for a family dinner with soft cloth, matching shoes, easy grooming, and scent.',
  },
  {
    num: '02',
    id: 'audit-feature',
    icon: Camera,
    title: 'Photo & Camera Check',
    subtitle: 'Snap or upload an outfit photo for instant feedback',
    description:
      'Take a quick camera photo or upload a picture of your clothes or unstitched cloth to check color matching, fit, and easy upgrades.',
    actionLabel: 'Open Photo Check',
    notice: 'Sign in to open the Photo Check and Live Camera Stylist.',
    prompt: 'I want to check a photo of my outfit and find matching colors and shoes.',
  },
  {
    num: '03',
    id: 'runway-feature',
    icon: Box,
    title: '3D Outfit Preview',
    subtitle: 'See cuts and colors in 3D before buying',
    description:
      'Check Pakistani sherwanis, shalwar kameez, waistcoats, and prince coats on a 3D model so you know how the cut and colors look.',
    actionLabel: 'Preview 3D Studio',
    notice: 'Sign in to open the 3D Outfit Preview.',
    prompt: 'Show me a dark green and gold sherwani (long wedding coat) look for 3D preview.',
  },
  {
    num: '04',
    id: 'darzi-feature',
    icon: Scissors,
    title: 'Easy Darzi Slip & Budget Guide',
    subtitle: 'Simple tailor instructions & PKR cost plan',
    description:
      'Make a simple, ready-to-share Tailor (Darzi) note with collar, sleeve, and trouser fit details plus a clear PKR budget.',
    actionLabel: 'Build Darzi Slip',
    notice: 'Sign in to build your Tailor (Darzi) Slip and PKR budget plan.',
    prompt: 'Make a simple Darzi (tailor) measurement slip and PKR budget plan for a custom shalwar kameez.',
  },
] as const;

const SEASONAL_CAPSULES = [
  {
    title: 'Cool Summer Cotton & Lawn',
    detail: 'Light breathable cloth · Cream, Sage & Mint · Simple summer skin care',
    budget: 'PKR 4,500 – 12,000',
    image: '/assets/women_casual.jpg',
    alt: 'Summer Pakistani Casual Cotton Look',
    prompt: 'Show 4 cool summer cotton and lawn outfit ideas with colors that brighten my skin.',
  },
  {
    title: 'Party Jewelry & Earrings',
    detail: 'Traditional Chokers · Jhumka Earrings · Matching Clutch & Khussa Shoes',
    budget: 'PKR 8,000 – 28,000',
    image: '/assets/women_jewelry.jpg',
    alt: 'Traditional Pakistani Jewelry & Ornaments Styling',
    prompt: 'What simple earrings, necklaces, and shoes look best for a Mehndi night?',
  },
  {
    title: 'Traditional Leather Shoes',
    detail: 'Peshawari Chappal (Leather Sandals) · Velvet Khussa · Clean Loafers',
    budget: 'PKR 5,000 – 16,000',
    image: '/assets/shoes_craft.jpg',
    alt: 'Handcrafted Pakistani Formal Footwear',
    prompt: 'What traditional khussas, Peshawari chappals, or loafers match party and office clothes best?',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  onOpenAuth,
  theme = 'light',
  onToggleTheme,
}) => {
  const [selectedLookId, setSelectedLookId] = useState<string>(SAMPLE_LOOKBOOK[0].id);
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});

  const activeLook =
    SAMPLE_LOOKBOOK.find((item) => item.id === selectedLookId) || SAMPLE_LOOKBOOK[0];

  const markImageError = (key: string) => {
    setImageErrors((prev) => ({ ...prev, [key]: true }));
  };

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden font-sans text-foreground selection:bg-primary selection:text-primary-foreground transition-colors duration-200">
      {/* Slim 3-Zone Floating Glassmorphic Top Navbar */}
      <div className="sticky top-0 z-30 w-full px-2 sm:px-6 lg:px-10 pt-2.5">
        <header className="liquid-glass-navbar w-full max-w-7xl mx-auto rounded-2xl border">
          <div className="w-full box-border px-3 sm:px-5 py-2 flex items-center justify-between gap-2 sm:gap-4 overflow-hidden">
          {/* Brand Wordmark */}
          <a
            href="#top"
            className="flex items-center gap-1.5 sm:gap-2.5 whitespace-nowrap min-w-0 shrink rounded-xl"
          >
            <BrandMonogram className="w-8 h-8 sm:w-11 sm:h-11 shrink-0" svgClassName="w-8 h-8 sm:w-11 sm:h-11 drop-shadow-sm" />
            <span className="font-display text-base sm:text-[22px] font-bold tracking-tight text-foreground truncate">
              Persona
              <span className={theme === 'light' ? 'text-[#6B1D2F]' : 'text-[#D6B36A]'}>
                Groom
              </span>{' '}
              <span className="text-foreground/90 font-semibold">AI</span>
            </span>
          </a>

          {/* Single-Line Navigation Links */}
          <nav
            aria-label="Studio sections"
            className="hidden md:flex items-center gap-1 rounded-full border border-border/65 bg-secondary/45 p-1 backdrop-blur-md text-sm font-medium text-muted-foreground"
          >
            <a
              href="#features"
              className="whitespace-nowrap shrink-0 rounded-full px-3.5 py-1 hover:bg-background/75 hover:text-foreground transition-colors"
            >
              Capabilities
            </a>
            <a
              href="#lookbook-preview"
              className="whitespace-nowrap shrink-0 rounded-full px-3.5 py-1 hover:bg-background/75 hover:text-foreground transition-colors"
            >
              Lookbook
            </a>
            <a
              href="#capsules"
              className="whitespace-nowrap shrink-0 rounded-full px-3.5 py-1 hover:bg-background/75 hover:text-foreground transition-colors"
            >
              Craft &amp; Darzi
            </a>
          </nav>

          {/* Auth Action Buttons + Compact Theme Toggle */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                title={theme === 'dark' ? 'Switch to Luxury Light' : 'Switch to Luxury Dark'}
                aria-label={theme === 'dark' ? 'Switch to Luxury Light' : 'Switch to Luxury Dark'}
                className="atelier-btn-press liquid-glass-pill flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full border border-border text-foreground hover:text-primary transition cursor-pointer"
              >
                {theme === 'dark' ? (
                  <Sun size={13.5} className="text-[#D6B36A]" />
                ) : (
                  <Moon size={13.5} className="text-[#6B1D2F]" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenAuth('signin', 'Sign in to access your saved Wardrobe & Lookbook.')}
              className="whitespace-nowrap shrink-0 rounded-full px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-foreground hover:bg-secondary transition-colors cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenAuth('signup', 'Create your PersonaGroomAI studio profile or continue as a guest.')
              }
              className="atelier-cta-sheen whitespace-nowrap shrink-0 inline-flex items-center gap-1 sm:gap-1.5 rounded-full bg-gradient-brand px-3 py-1.5 sm:px-5 sm:py-2.5 text-xs sm:text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-94 transition cursor-pointer"
            >
              <span>Get Started</span>
              <ArrowRight size={14} strokeWidth={2} className="hidden sm:inline-block" />
            </button>
          </div>
          </div>
        </header>
      </div>

      {/* Hero Split Section */}
      <main id="top" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10 pt-10 pb-20 sm:pt-14 lg:pt-16">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
          {/* Left Hero Copy + Primary CTA */}
          <div className="lg:col-span-7 flex flex-col justify-center space-y-7">
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-medium tracking-wide text-muted-foreground">
              <span className="text-primary font-semibold">Pakistani Fashion Intelligence</span>
              <span aria-hidden="true" className="opacity-50">·</span>
              <span>Personal Grooming Studio</span>
              <span aria-hidden="true" className="opacity-50">·</span>
              <span>English, Roman Urdu &amp; اردو</span>
            </div>

            <div className="space-y-3 max-w-2xl">
              <h1 className="font-display text-[clamp(2.5rem,4.8vw,4.25rem)] font-bold leading-[1.04] tracking-tight text-foreground text-balance">
                Your Personal Pakistani Fashion Stylist &amp;{' '}
                <span className={theme === 'light' ? 'text-[#6B1D2F]' : 'text-[#D6B36A]'}>
                  Grooming Studio
                </span>
              </h1>
              {/* Signature Curved Golden Brush Underline (Reference Image 1) */}
              <svg
                aria-hidden="true"
                viewBox="0 0 260 16"
                className="h-3 w-48 sm:w-64 opacity-95"
                fill="none"
              >
                <path
                  d="M3 12 C68 3.5, 168 2.5, 257 9.5"
                  stroke="#C9A55A"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            <p className="text-base leading-[1.7] text-muted-foreground max-w-xl">
              Get easy head-to-toe outfit ideas, skin-friendly colors, 3D outfit previews, and
              simple tailor (Darzi) slips made for Pakistani weather, weddings, and budgets in PKR.
            </p>

            {/* Primary CTA */}
            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <button
                type="button"
                onClick={() =>
                  onOpenAuth('signin', 'Sign in to start your personal styling consultation.')
                }
                className="atelier-cta-sheen inline-flex items-center justify-center gap-2.5 rounded-full bg-gradient-brand px-7 py-3.5 text-sm font-semibold text-primary-foreground shadow-lg hover:opacity-94 transition cursor-pointer"
              >
                <span>Start Styling Now</span>
                <ArrowRight size={17} strokeWidth={2} />
              </button>

              <button
                type="button"
                onClick={() =>
                  onOpenAuth('guest', 'Continue instantly in Guest Mode or sign in with Google/Email.')
                }
                className="liquid-glass-pill inline-flex items-center justify-center gap-2 rounded-full border border-border px-6 py-3.5 text-sm font-semibold text-foreground hover:text-primary transition cursor-pointer"
              >
                <span>Guest Studio Preview</span>
              </button>
            </div>

            {/* Clean Prompt Triggers (click triggers login & queues prompt) */}
            <div className="pt-5 border-t border-border space-y-3">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground">
                Try asking a simple question:
              </p>
              <div className="flex flex-wrap gap-2.5">
                {[
                  'What color shalwar kameez looks best for a wedding?',
                  'How do I take care of dry skin and hair?',
                  'Show cool summer kurta ideas under PKR 9,000',
                ].map((samplePrompt) => (
                  <button
                    key={samplePrompt}
                    type="button"
                    onClick={() =>
                      onOpenAuth(
                        'signin',
                        `Sign in to ask PersonaGroomAI: "${samplePrompt}"`,
                        samplePrompt
                      )
                    }
                    className="liquid-glass-subcard rounded-xl border border-border px-3.5 py-2.5 text-sm font-medium text-foreground hover:border-primary/50 hover:text-primary transition cursor-pointer text-left"
                  >
                    {samplePrompt}
                  </button>
                ))}
              </div>
            </div>

            {/* Unboxed Editorial Proof Metrics */}
            <div className="grid grid-cols-3 gap-6 pt-3 max-w-xl">
              <div>
                <p className="font-display text-2xl sm:text-[28px] font-bold leading-none text-foreground tabular-nums">
                  4 Looks
                </p>
                <p className="text-xs sm:text-sm text-muted-foreground mt-1.5">Curated options per consultation</p>
              </div>
              <div>
                <p className="font-display text-2xl sm:text-[28px] font-bold leading-none text-foreground tabular-nums">
                  3D &amp; Canvas
                </p>
                <p className="text-xs sm:text-sm text-muted-foreground mt-1.5">Runway &amp; Virtual Try-On</p>
              </div>
              <div>
                <p className="font-display text-2xl sm:text-[28px] font-bold leading-none text-primary tabular-nums">
                  PKR Slips
                </p>
                <p className="text-xs sm:text-sm text-muted-foreground mt-1.5">Darzi tailoring specs included</p>
              </div>
            </div>
          </div>

          {/* Right Column — Interactive Sample Lookbook Preview Card */}
          <div id="lookbook-preview" className="lg:col-span-5 flex">
            <div className="liquid-glass-card atelier-top-glint animate-fade-in-up relative flex w-full flex-col justify-between rounded-[30px] border p-5 sm:p-7">
              {/* Segmented Lookbook Selector Tabs */}
              <div className="flex items-center justify-between gap-2 pb-4">
                <div
                  role="tablist"
                  aria-label="Sample Lookbook Previews"
                  className="liquid-glass-subcard flex flex-1 items-center gap-1 rounded-xl border p-1"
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
                        className={`flex-1 whitespace-nowrap rounded-lg px-2.5 py-2 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                          active
                            ? 'atelier-cta-sheen bg-gradient-brand text-primary-foreground shadow-sm'
                            : 'text-muted-foreground hover:text-foreground'
                        } atelier-btn-press`}
                      >
                        {item.tabLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Lookbook Photo Container */}
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-border bg-secondary">
                {!imageErrors[activeLook.id] ? (
                  <img
                    src={activeLook.imageSrc}
                    alt={activeLook.imageAlt}
                    referrerPolicy="no-referrer"
                    onError={() => markImageError(activeLook.id)}
                    className="h-full w-full object-cover object-top transition-opacity duration-300"
                  />
                ) : (
                  <div className="atelier-feature-banner flex h-full w-full flex-col items-center justify-center gap-2.5 p-6 text-center">
                    <BrandMonogram />
                    <p className="font-display text-xl font-semibold">{activeLook.title}</p>
                  </div>
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/48 to-transparent p-5 pt-14 text-white">
                  <p className="text-xs font-medium tracking-wide text-white/75">{activeLook.occasion}</p>
                  <h2 className="font-display text-xl sm:text-2xl font-bold leading-snug text-white mt-0.5">
                    {activeLook.title}
                  </h2>
                </div>
              </div>

              {/* Clean Typographic Specs (No Nested Cards) */}
              <div className="mt-4 divide-y divide-border/70 text-sm">
                <div className="flex items-center justify-between gap-3 py-3">
                  <span className="font-medium text-muted-foreground shrink-0">Palette</span>
                  <div className="flex items-center gap-2.5 min-w-0">
                    {activeLook.swatches.map((swatch) => (
                      <span
                        key={swatch.name}
                        className="inline-flex items-center gap-1.5 text-foreground font-medium text-xs sm:text-sm"
                      >
                        <span
                          className="h-3 w-3 rounded-full border border-border shrink-0"
                          style={{ backgroundColor: swatch.hex }}
                          aria-hidden="true"
                        />
                        <span className="hidden sm:inline">{swatch.name}</span>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-start justify-between gap-4 py-3">
                  <span className="font-medium text-muted-foreground shrink-0">Darzi Cut</span>
                  <span className="text-right text-foreground font-medium leading-snug">
                    {activeLook.darziSpec}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-4 py-3">
                  <span className="font-medium text-muted-foreground shrink-0">Grooming &amp; Oud</span>
                  <span className="text-right text-foreground font-medium leading-snug">
                    {activeLook.groomingNote}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 py-3">
                  <span className="font-medium text-muted-foreground">Estimated PKR</span>
                  <span className="font-bold text-primary tabular-nums">{activeLook.budgetPkr}</span>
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
                className="atelier-cta-sheen mt-3 w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-brand px-4 py-3 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-94 transition cursor-pointer"
              >
                <span>Consult &amp; Customize This Look</span>
                <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </section>

        {/* Feature Highlights Grid (4 Frosted-Glass Cards) */}
        <section id="features" className="mt-20 sm:mt-28 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border pb-6">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs sm:text-sm font-semibold tracking-wide text-primary">
                Studio Architecture · Four Integrated Capabilities
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-foreground text-balance">
                Everything Needed From Fabric Selection to Final Stitch
              </h2>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground max-w-md">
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
                  className="scenario-glass-card group flex flex-col justify-between rounded-3xl border border-border p-6 text-left cursor-pointer"
                >
                  <div className="space-y-5">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-xl font-bold text-primary tabular-nums">
                        {feature.num}.
                      </span>
                      <span className="atelier-icon-well flex h-10 w-10 items-center justify-center rounded-xl text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                        <Icon size={18} strokeWidth={1.75} />
                      </span>
                    </div>

                    <div className="space-y-2">
                      <h3 className="font-display text-2xl font-bold text-foreground leading-snug">
                        {feature.title}
                      </h3>
                      <p className="text-sm font-semibold text-primary leading-relaxed">
                        {feature.subtitle}
                      </p>
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        {feature.description}
                      </p>
                    </div>
                  </div>

                  <div className="mt-6 pt-4 border-t border-border/70 flex items-center justify-between text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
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
        <section id="capsules" className="mt-20 sm:mt-28 space-y-8">
          <div className="atelier-feature-banner atelier-top-glint relative overflow-hidden rounded-[32px] border p-6 sm:p-10 lg:p-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              <div className="lg:col-span-5 space-y-5">
                <p className="text-xs sm:text-sm font-semibold tracking-wide text-[#DFC07A] uppercase">
                  Obsidian Glass &amp; Bespoke Atelier
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold leading-tight text-balance text-[#FAF6F0]">
                  Made for Pakistani Skin Shades, Weather &amp; Tailors
                </h2>
                <p className="text-sm sm:text-[15px] leading-relaxed text-[#A8A39B]">
                  Whether you are picking colors for a daytime Nikkah or writing simple sleeve
                  measurements for your local tailor (Darzi), everything saves cleanly to your
                  personal Lookbook &amp; Wardrobe.
                </p>

                <ul className="space-y-3 pt-1 text-sm text-[#FAF6F0]/90">
                  <li className="flex items-center gap-2.5">
                    <Palette size={15} className="text-[#D6B36A] shrink-0" />
                    <span>Easy Color Matching for Fair, Wheatish &amp; Deeper Skin</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check size={15} className="text-[#D6B36A] shrink-0" />
                    <span>Free-Tier Live Camera Stylist &amp; Canvas Virtual Try-On</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <ShieldCheck size={15} className="text-[#D6B36A] shrink-0" />
                    <span>Google, Email, or 1-Click Guest Vault Access</span>
                  </li>
                </ul>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenAuth('signin', 'Sign in to unlock your full PersonaGroomAI workspace.')
                    }
                    className="atelier-cta-sheen atelier-btn-press inline-flex items-center gap-2 rounded-full border border-[#D6B36A]/45 bg-gradient-to-r from-[#E7CB89] via-[#D6B36A] to-[#B89149] px-6 py-3 text-sm font-bold text-[#090A0D] hover:opacity-95 transition cursor-pointer shadow-[0_14px_30px_-12px_rgba(214,179,106,0.34)]"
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
                    className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-[#D6B36A]/22 bg-white/[0.045] backdrop-blur-xl text-left hover:border-[#D6B36A]/50 hover:bg-[#D6B36A]/[0.08] transition cursor-pointer"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-black/40">
                      {!imageErrors[capsule.title] ? (
                        <img
                          src={capsule.image}
                          alt={capsule.alt}
                          referrerPolicy="no-referrer"
                          onError={() => markImageError(capsule.title)}
                          className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#FAF6F0]/80">
                          <Sparkles size={22} />
                        </div>
                      )}
                    </div>
                    <div className="p-4 space-y-1.5">
                      <h3 className="font-display text-lg font-bold text-[#FAF6F0] leading-snug">
                        {capsule.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#A8A39B] leading-relaxed">{capsule.detail}</p>
                      <p className="text-sm font-semibold text-[#DFC07A] pt-1 tabular-nums">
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

      {/* Quiet Frosted Glass Footer */}
      <footer className="liquid-glass-navbar border-t border-b-0 border-x-0">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-4 px-4 sm:px-6 lg:px-10 py-6 text-sm text-muted-foreground">
          <div className="flex items-center gap-2.5">
            <BrandMonogram className="w-8 h-8" svgClassName="w-8 h-8 drop-shadow-sm" />
            <span className="font-semibold text-foreground">PersonaGroomAI</span>
            <span aria-hidden="true">·</span>
            <span>Pakistani Fashion Intelligence &amp; Personal Grooming Studio</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => onOpenAuth('signin')}
              className="font-semibold text-foreground hover:text-primary transition-colors cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="font-semibold text-primary hover:underline underline-offset-4 cursor-pointer"
            >
              Get Started
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
