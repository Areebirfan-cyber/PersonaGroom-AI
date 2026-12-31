export type Theme = 'dark' | 'light';
export type Language =
  | 'en'
  | 'roman'
  | 'ur'
  | 'en_ur'
  | 'punjabi'
  | 'sindhi'
  | 'pashto'
  | 'balochi'
  | 'saraiki'
  | 'hindko'
  | 'kashmiri'
  | 'brahui'
  | 'shina'
  | 'balti'
  | 'hi';
export type Gender = 'auto' | 'men' | 'women' | 'unisex' | null;
export type AgeGroup = 'auto' | 'teen' | 'uni' | 'pro' | 'mature' | null;
export type StylePreference = 'traditional' | 'minimalist' | 'fusion' | 'luxury';
export type StyleSelection = 'auto' | StylePreference | null;
export type SkinToneId = 'auto' | 'fair_cool' | 'wheatish_medium' | 'warm_olive' | 'deep_dusky' | null;
export type BudgetTierId = 'auto' | 'under_5k' | '5k_15k' | '15k_35k' | 'luxury_35k' | null;
export type AdaptiveProfileField = 'gender' | 'skinTone' | 'budgetTier' | 'styleSelection';
export type Season = 'auto' | 'summer' | 'winter' | 'monsoon' | 'festive' | null;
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
  | 'clarification'
  | 'non_fashion';

export type AIProviderId = 'gemini' | 'cloudflare' | 'groq' | 'huggingface' | 'local-fallback';

export interface UploadedImageAttachment {
  id: string;
  dataUrl: string;
  name?: string;
  mimeType: string;
  sizeBytes?: number;
}

export interface DualAiUsageMetrics {
  geminiCalls: number;
  geminiSuccesses: number;
  geminiFailures: number;
  cloudflareCalls: number;
  cloudflareSuccesses: number;
  cloudflareFailures: number;
  outfitValidationsRun: number;
  geminiResolutionsRun: number;
  cloudflareImagesGenerated: number;
  geminiImagesGenerated: number;
  imageValidationsRun: number;
  visionSecondOpinionsRun: number;
  skippedDualAiTurns: number;
}

export interface ProviderHealthSummary {
  gemini: { configured: boolean; primaryModel: string; fallbackModel: string; visionModel: string; cooledDownModels: string[] };
  cloudflare?: {
    configured: boolean;
    textModel: string;
    fastTextModel: string;
    visionModel: string;
    imageModel: string;
    cooledDownModels: string[];
  };
  groq: { configured: boolean; primaryModel: string; fastModel: string; visionModel: string; cooledDownModels: string[] };
  huggingface: { configured: boolean; imageModel: string; optional: true };
  usageTracking?: DualAiUsageMetrics;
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

export interface RecommendedItem {
  name: string;
  badge?: string;
  whyItWorks: string;
  howToUseOrWear?: string;
  estimatedPricePkr: string;
  whereToBuy: string;
  searchQuery: string;
  mapsQuery: string;
  colorHexes?: string[];
  imageUrl?: string;
}

export interface LiveAreaWeatherInfo {
  area: string;
  tempC?: number | null;
  condition: string;
  seasonTag?: 'summer' | 'winter' | 'monsoon' | 'festive';
  humidityPct?: number | null;
  windKmh?: number | null;
  pm25?: number | null;
  usAqi?: number | null;
  smogLevel?: 'Low' | 'Moderate' | 'High' | 'Hazardous' | null;
  source: 'open-meteo' | 'wttr' | '7timer' | 'climate_fallback';
  summary: string;
}

export interface UIStateMetadata {
  detectedGender: 'Men' | 'Women' | 'Kids' | null;
  detectedOccasion: 'Casual' | 'Wedding' | 'Formal' | 'Party' | 'Festive' | null;
  detectedLanguage: string;
  topicType: 'outfit' | 'grooming' | 'clarification';
  defaultSelectedOptionIndex: number;
  detectedAgeGroup?: 'Teens' | 'Young Adults' | 'Professionals' | 'Mature' | null;
  detectedSkinTone?: SkinToneId | null;
  detectedSkinType?: string | null;
  detectedBudgetTier?: Exclude<BudgetTierId, 'auto'> | null;
  detectedStyleMood?: StylePreference | null;
  detectedSeason?: Exclude<Season, 'auto'> | null;
  detectedArea?: string | null;
  intent?: 'fashion_outfit' | 'grooming_care' | 'product_info' | 'general';
}

export interface StylingAdvice {
  responseType?: ResponseType;
  uiState?: UIStateMetadata;
  intro: string;
  followUpQuestion?: string;
  recommendedItems?: RecommendedItem[];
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
  isProductPreview?: boolean;
  isRealProductPhoto?: boolean;
  productSourceUrl?: string;
  intent?: 'fashion_outfit' | 'grooming_care' | 'product_info' | 'general';
  imageGenerationStatus?: 'generated' | 'token_required' | 'quota_exhausted' | 'failed';
  imageGenerationNote?: string;
  followUpSuggestions?: string[];
  photoEditComparison?: {
    beforeUrl: string;
    afterUrl: string;
    editNote?: string;
  };
  photoEditError?: string;
  failedEditInstruction?: string;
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
  orchestrationMode?: 'single' | 'cross_verified' | 'dual_ai' | 'fallback' | 'vision' | 'image_gen';
  complexity?: 'simple' | 'complex';
  collaborationMeta?: {
    participatingProviders: AIProviderId[];
    validationRun: boolean;
    validationApproved?: boolean;
    validationIssuesFixed?: string[];
    alternativeReasoning?: string;
    visionSecondOpinionRun?: boolean;
    imageGenProvider?: string;
    imagesValidatedCount?: number;
    skippedReason?: string;
  };
  disclaimer?: string;
  usedWardrobeItemIds?: string[];
  formatMode?: FormatMode;
  liveWeather?: LiveAreaWeatherInfo | null;
  detectedContext?: {
    gender?: string;
    ageGroup?: string;
    occasion?: string;
    climate?: string;
    budget?: string;
    skinType?: string;
    skinTone?: string;
    area?: string;
    modeLabel?: string;
  };
  visualAuditVerdict?: {
    whatWorksGreat?: string[];
    clashingOrHoldback?: string[];
    verdictSummary?: string;
    darziBlueprintIfUnstitched?: string;
    detectedProfile?: {
      gender?: string;
      ageGroup?: string;
      skinTone?: string;
      skinToneLabel?: string;
    };
    groomingBeardSkincare?: string[];
    outfitUpgradesAndDarzi?: string[];
  };
  curatedOptions?: CuratedOutfitOption[];
  comparisonTable?: {
    title?: string;
    headers: string[];
    rows: string[][];
  };
  liveCameraAnalysis?: LiveCameraOutfitAnalysis;
  adaptiveIntake?: AdaptiveIntakePrompt;
  darziSlipData?: {
    status?: 'populated' | 'empty';
    outfitTitle: string;
    color?: string;
    embroideryFinish?: string;
    colorHexes?: string[];
    fitPreference: 'Slim' | 'Regular' | 'Relaxed';
    fabricAndQuantity: string;
    collarOrNeckline: string;
    damanAndPatti: string;
    sleevesAndCuffs: string;
    bottomCut: string;
    tailorNotes?: string;
    clothCareTip?: string;
    footwearMatch?: string;
    estimatedBudgetPkr?: string;
    gender?: string;
    occasion?: string;
  };
  agentState?: {
    area?: string | null;
    gender?: string | null;
    age_group?: string | null;
    language?: string | null;
    skin_tone?: string | null;
    skin_type?: string | null;
    budget?: string | null;
    budget_tier?: string | null;
    style_mood?: string | null;
    season?: string | null;
    occasion?: string | null;
    topic_type?: 'outfit' | 'grooming' | 'clarification';
    runway_3d?: {
      garment?: string;
      garment_type?: string;
      title?: string;
      look_title?: string;
      fabric?: string;
      gender?: string;
      primaryColor?: string;
      primary_color?: string;
      primary_color_hex?: string;
      primary_hex?: string;
      secondaryColor?: string;
      secondary_color?: string;
      secondary_color_hex?: string;
      secondary_hex?: string;
      colors?: string[];
    } | null;
    runway?: {
      garment?: string;
      title?: string;
      fabric?: string;
      gender?: string;
      primaryColor?: string;
      secondaryColor?: string;
      colors?: string[];
    } | null;
    darzi_slip?: {
      status: 'populated' | 'empty';
      outfitTitle?: string;
      garment_type?: string;
      fabric?: string;
      color?: string;
      embroideryFinish?: string;
      embroidery_finish?: string;
      colorHexes?: string[];
      fitPreference?: 'Slim' | 'Regular' | 'Relaxed';
      fit_silhouette?: string;
      fabricAndQuantity?: string;
      collarOrNeckline?: string;
      collar_neck?: string;
      damanAndPatti?: string;
      sleevesAndCuffs?: string;
      bottomCut?: string;
      length_details?: string;
      tailorNotes?: string;
      clothCareTip?: string;
      footwearMatch?: string;
      estimatedBudgetPkr?: string;
      gender?: string;
      occasion?: string;
    } | null;
  };
}

export interface AdaptiveIntakePrompt {
  originalPrompt: string;
  originalLanguage?: Language;
  intakeKind?: 'outfit' | 'grooming';
  missingFields: AdaptiveProfileField[];
  quickReplyChips?: string[];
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
  whereToBuy?: string;
  searchQuery?: string;
  mapsQuery?: string;
  imageUrl?: string;
  imageValidated?: boolean;
  imageSource?: string;
}

export type WardrobeCategory = 'top' | 'bottom' | 'outerwear' | 'footwear' | 'dupatta' | 'accessory';

export interface WardrobeProductMeta {
  productCategory?: string;
  garmentArchetype?: string;
  bottomArchetype?: string;
  footwearStyle?: string;
  accessoryType?: string;
  secondaryColorHex?: string;
  accentColorHex?: string;
  strapColorHex?: string;
  soleColorHex?: string;
  glassTintHex?: string;
  patternType?: string;
  materialFinish?: string;
  canMapCleanlyTo3D?: boolean;
  honestPreviewNote?: string;
  variations?: Array<{
    id: string;
    label: string;
    primaryHex: string;
    secondaryHex?: string;
    accentHex?: string;
    patternType?: string;
    materialFinish?: string;
  }>;
}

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
  productMeta?: WardrobeProductMeta;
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
  errorDetail?: string;
  isError?: boolean;
  failedPrompt?: string;
  timestamp?: string;
  rating?: AdviceRating;
  isStreaming?: boolean;
  photoEditComparison?: {
    beforeUrl: string;
    afterUrl: string;
    editNote?: string;
    feedbackBullets?: string[];
    faceAnalysis?: {
      gender?: string;
      faceShape?: string;
      existingFacialHair?: string;
    };
  };
  photoEditError?: string;
  failedEditInstruction?: string;
  autoEditStatus?: 'loading' | 'done' | 'error';
  autoEditLoadingText?: string;
  autoEditPayload?: {
    mode: 'edit' | 'tryon';
    personImage: string;
    outfitImage?: string;
    editInstruction: string;
    caption?: string;
  };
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

