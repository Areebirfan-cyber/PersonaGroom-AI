export type Theme = 'dark' | 'emerald' | 'light';
export type Language = 'en' | 'roman' | 'ur';
export type Gender = 'men' | 'women' | 'unisex';
export type AgeGroup = 'teen' | 'uni' | 'pro' | 'mature';
export type StylePreference = 'traditional' | 'minimalist' | 'fusion' | 'luxury';
export type Season = 'summer' | 'winter' | 'monsoon' | 'festive';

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
  followUpSuggestions?: string[];
  isSpecificAdvice?: boolean;
  specificTopic?: string;
  topicLabel?: string;
  topicIcon?: string;
  styleTips?: string[];
  detectedIntent?: UserIntentType;
  detectedLanguage?: Language;
  modelUsed?: string;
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
