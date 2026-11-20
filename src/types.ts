export type Theme = 'dark' | 'emerald' | 'light';
export type Language = 'en' | 'roman' | 'ur' | 'hi';
export type Gender = 'auto' | 'men' | 'women' | 'unisex';
export type AgeGroup = 'auto' | 'teen' | 'uni' | 'pro' | 'mature';
export type StylePreference = 'traditional' | 'minimalist' | 'fusion' | 'luxury';
export type StyleSelection = 'auto' | StylePreference;
export type SkinToneId = 'auto' | 'fair_cool' | 'wheatish_medium' | 'warm_olive' | 'deep_dusky';
export type BudgetTierId = 'auto' | 'under_5k' | '5k_15k' | '15k_35k' | 'luxury_35k';
export type AdaptiveProfileField = 'gender' | 'skinTone' | 'budgetTier' | 'styleSelection';
export type Season = 'summer' | 'winter' | 'monsoon' | 'festive';
export type SeasonOccasionFilter = 'all' | 'summer_humid' | 'winter_festive' | 'wedding_season' | 'uni_daily';
export type FormatMode =
  | 'lookbook_cards'
  | 'comparison_table'
  | 'grooming_routine'
  | 'darzi_slip'
  | 'quick_checklist'
  | 'visual_audit'
  | 'chat';

export type CategoryId =
  | 'color'
  | 'festive'
  | 'casual'
  | 'budget'
  | 'body'
  | 'weather'
  | 'shoes'
  | 'grooming'
  | 'jewelry';

export type ResponseType = 'chat' | 'grooming_audit' | 'outfit_recommendation';

export type UserIntentType =
  | 'casual_greeting'
  | 'fashion_education'
  | 'color_matching'
  | 'footwear_pairing'
  | 'grooming_skincare_hair'
  | 'single_outfit'
  | 'multi_outfit'
  | 'trend_search'
  | 'shopping_places'
  | 'photo_audit'
  | 'image_generation'
  | 'non_fashion';

export type AIProviderId = 'gemini' | 'groq' | 'huggingface' | 'local-fallback';

export interface UploadedImageAttachment {
  id: string;
  dataUrl: string;
  name?: string;
  mimeType: string;
  sizeBytes?: number;
}

export interface ProviderHealthSummary {
  gemini: { configured: boolean; primaryModel: string; fallbackModel: string; visionModel: string; cooledDownModels: string[] };
  groq: { configured: boolean; primaryModel: string; fastModel: string; visionModel: string; cooledDownModels: string[] };
  huggingface: { configured: boolean; imageModel: string; optional: true };
}

export interface ReferenceImageItem {
  url: string;
  title: string;
  sourceUrl?: string;
  groupLabel?: string;
}

export interface GroundingSource {
  title: string;
  url: string;
}

export interface MapsSource {
  title: string;
  url: string;
  snippet?: string;
}

export interface StylingAdvice {
  responseType?: ResponseType;
  intro: string;
  followUpQuestion?: string;
  photoObservations?: string[];
  groomingTips?: string[];
  top?: string;
  bottom?: string;
  footwear?: string;
  accessories?: string;
  color?: string;
  colorHexes?: string[];
  fabricRecommendation?: string;
  darziTip?: string;
  estimatedBudgetPkr?: string;
  marketLocations?: string;
  category: CategoryId;
  visualConceptImage?: string;
  wantsReferenceImages?: boolean;
  englishOutfitQuery?: string;
  referenceImages?: ReferenceImageItem[];
  referenceImagesNote?: string;
  imageSearchProvider?: 'google_cse' | 'open_archive' | 'none';
  imageSearchMissingConfig?: boolean;
  googleImagesSearchUrl?: string;
  groundingSources?: GroundingSource[];
  mapsSources?: MapsSource[];
  customAiImageUrl?: string;
  customAiImageCaption?: string;
  fallbackImageUrl?: string;
  dynamicPrompt?: string;
  isAiGenerated?: boolean;
  imageGenerationStatus?: 'generated' | 'token_required' | 'quota_exhausted' | 'failed';
  imageGenerationNote?: string;
  followUpSuggestions?: string[];
  isSpecificAdvice?: boolean;
  specificTopic?: string;
  topicLabel?: string;
  topicIcon?: string;
  styleTips?: string[];
  detectedIntent?: UserIntentType;
  detectedLanguage?: Language;
  modelUsed?: string;
  providerUsed?: AIProviderId;
  verifiedBy?: string | null;
  fallbackUsed?: boolean;
  orchestrationMode?: 'single' | 'cross_verified' | 'fallback' | 'vision' | 'image_gen';
  complexity?: 'simple' | 'complex';
  disclaimer?: string;
  usedWardrobeItemIds?: string[];
  formatMode?: FormatMode;
  detectedContext?: {
    gender?: string;
    ageGroup?: string;
    occasion?: string;
    climate?: string;
    budget?: string;
    modeLabel?: string;
  };
  visualAuditVerdict?: {
    whatWorksGreat?: string[];
    clashingOrHoldback?: string[];
    verdictSummary?: string;
    darziBlueprintIfUnstitched?: string;
  };
  curatedOptions?: CuratedOutfitOption[];
  comparisonTable?: {
    title?: string;
    headers: string[];
    rows: string[][];
  };
  liveCameraAnalysis?: LiveCameraOutfitAnalysis;
  adaptiveIntake?: AdaptiveIntakePrompt;
}

export interface AdaptiveIntakePrompt {
  originalPrompt: string;
  missingFields: AdaptiveProfileField[];
  selectedGender?: 'men' | 'women';
  selectedSkinTone?: Exclude<SkinToneId, 'auto'>;
  selectedBudgetTier?: Exclude<BudgetTierId, 'auto'>;
  selectedStyleSelection?: StylePreference;
  completed?: boolean;
}

export interface LiveCameraOutfitAnalysis {
  id?: string;
  summary: string;
  overallScoreLabel?: string;
  visibleClothingItems: Array<{
    item: string;
    category: string;
    fitNote: string;
    fabricGuess: string;
  }>;
  colorAnalysis: {
    dominantColors: Array<{ name: string; hex: string }>;
    paletteAssessment: string;
    contrastHarmony: string;
    colorUpgradeTip: string;
  };
  matchingAccessories: Array<{
    category: string;
    item: string;
    reason: string;
    estimatedPkr?: string;
  }>;
  stylingSuggestions: Array<{
    title: string;
    detail: string;
    impact: string;
  }>;
  occasionRecommendations: Array<{
    occasion: string;
    suitability: 'Ideal Match' | 'Good with Tweaks' | 'Needs Change';
    adjustmentNeeded: string;
    verdict: string;
  }>;
  alternativeOutfitIdeas: Array<{
    title: string;
    styleTag: string;
    top: string;
    bottom: string;
    outerwearOrDupatta?: string;
    footwear: string;
    accessories: string;
    colorHexes: string[];
    estimatedBudgetPkr: string;
    whyItWorks: string;
  }>;
  modelUsed?: string;
  providerUsed?: AIProviderId;
  cached?: boolean;
  createdAt?: string;
}

export interface CuratedOutfitOption {
  optionNumber?: number;
  optionLabel: string;
  title: string;
  vibeSummary?: string;
  outfitCutAndSilhouette: string;
  seasonAndFabric: string;
  colorAndSkinTone: string;
  colorHexes?: string[];
  footwearAndSocks: string;
  accessoriesAndHardware: string;
  hairStyling: string;
  groomingOrMakeup: string;
  fragranceLayering: string;
  postureAndEtiquette: string;
  darziPrecision: string;
  estimatedBudgetPkr: string;
  smartShoppingTip?: string;
}

export type WardrobeCategory = 'top' | 'bottom' | 'outerwear' | 'footwear' | 'dupatta' | 'accessory';

export interface WardrobeItem {
  id: string;
  userId?: string;
  title: string;
  category: WardrobeCategory;
  colorName: string;
  colorHex: string;
  fabric: string;
  seasons: Season[];
  occasions: string[];
  notes?: string;
  imageDataUrl: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdviceRating {
  id: string;
  messageId: number | string;
  score: number; // 1 to 5
  sentiment: 'positive' | 'negative' | 'neutral';
  tags: string[];
  comment?: string;
  category: CategoryId;
  stylePreference: StylePreference;
  adviceHighlights: {
    top?: string;
    bottom?: string;
    color?: string;
    fabric?: string;
    darziTip?: string;
    footwear?: string;
  };
  createdAt: string;
}

export interface UserLearningProfile {
  totalRatings: number;
  averageScore: number;
  satisfactionRate: number; // percentage 0 - 100
  topLikedTags: Array<{ tag: string; count: number }>;
  topDislikedTags: Array<{ tag: string; count: number }>;
  likedElements: string[];
  dislikedElements: string[];
  recentNotes: string[];
}

export interface UserStyleMemory {
  liked: string[];
  disliked: string[];
  corrections: string[];
  updatedAt?: string;
}

export interface ChatMessage {
  id: number | string;
  role: 'user' | 'bot';
  text?: string;
  image?: string;
  images?: string[];
  advice?: StylingAdvice;
  error?: string;
  isError?: boolean;
  failedPrompt?: string;
  timestamp?: string;
  rating?: AdviceRating;
}

export interface SavedLook {
  id: string;
  title: string;
  advice: StylingAdvice;
  gender: Gender;
  ageGroup: AgeGroup;
  savedAt: string;
  notes?: string;
}

export interface ColorSeasonResult {
  undertone: string;
  season: string;
  bestColors: Array<{ name: string; hex: string; reason: string }>;
  avoidColors: Array<{ name: string; hex: string; reason: string }>;
  bestMetal: string;
  culturalInsight: string;
  summary: string;
}

export type TryOnSilhouette =
  | 'sherwani'
  | 'prince_coat'
  | 'waistcoat_kurta'
  | 'kurta_shalwar'
  | 'anarkali_frock'
  | 'kurti_trouser'
  | 'sharara_set'
  | 'lehenga_choli'
  | 'saree_drape'
  | 'dupatta_shawl';

export interface TryOnOverlayTransform {
  offsetX: number; // Normalized 0..1 center X on photo
  offsetY: number; // Normalized 0..1 anchor Y on photo
  scale: number; // 0.35..2.0
  widthScale: number; // 0.6..1.5
  heightScale: number; // 0.6..1.5
  rotationDeg: number; // -25..25
  opacity: number; // 0.35..1.0
  layerMode: 'full' | 'top_only';
}

export interface TryOnCatalogOutfit {
  id: string;
  title: string;
  subtitle: string;
  category: CategoryId;
  gender: 'men' | 'women' | 'unisex';
  silhouette: TryOnSilhouette;
  primaryHex: string;
  secondaryHex: string;
  trimHex: string;
  fabric: string;
  estimatedBudgetPkr: string;
  topDesc: string;
  bottomDesc: string;
  footwearDesc: string;
  accessoriesDesc: string;
  darziTip: string;
  hasGoldTrim?: boolean;
  source: 'catalog' | 'wardrobe' | 'ai_alternative';
  wardrobeImageUrl?: string;
}

export interface SavedTryOnLook {
  id: string;
  userId?: string;
  title: string;
  catalogOutfitId: string;
  silhouette: TryOnSilhouette;
  gender: 'men' | 'women' | 'unisex';
  primaryHex: string;
  secondaryHex: string;
  trimHex: string;
  fabric?: string;
  estimatedBudgetPkr?: string;
  transform: TryOnOverlayTransform;
  afterThumbnailDataUrl: string;
  notes?: string;
  createdAt: string;
}

