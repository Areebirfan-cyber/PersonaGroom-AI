import {
  SavedLook,
  AdviceRating,
  ChatMessage,
  Gender,
  AgeGroup,
  Language,
  Theme,
  StylePreference,
  WardrobeItem,
  WardrobeCategory,
  Season,
  LiveCameraOutfitAnalysis,
  SavedTryOnLook,
} from '../types';

export interface UserProfileRecord {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  preferredGender: Gender;
  ageGroup: AgeGroup;
  stylePreference: StylePreference;
  language: Language;
  theme: Theme;
  updatedAt: string;
}

export interface ChatSessionRecord {
  sessionId: string;
  userId: string;
  messages: ChatMessage[];
  updatedAt: string;
}

export interface StudioItemRecord {
  id: string;
  userId: string;
  type: 'runway_look' | 'darzi_slip' | 'lookbook';
  title: string;
  data: any;
  createdAt: string;
}

export interface GeneratedImageRecord {
  id: string;
  userId: string;
  prompt: string;
  editInstruction?: string;
  imageUrl: string;
  modelUsed: string;
  createdAt: string;
}

export interface LiveStylistAnalysisRecord extends LiveCameraOutfitAnalysis {
  id: string;
  userId: string;
  thumbnailDataUrl?: string;
  gender?: string;
  season?: string;
  language?: string;
  createdAt: string;
}

// ==========================================
// 1. User Profiles Persistence
// ==========================================
export async function saveUserProfileToFirestore(
  userId: string,
  profile: Partial<UserProfileRecord>
) {
  if (!userId) return;
  try {
    localStorage.setItem(
      `pg_user_profile_${userId}`,
      JSON.stringify({
        ...profile,
        uid: userId,
        updatedAt: new Date().toISOString(),
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchUserProfileFromFirestore(
  userId: string
): Promise<Partial<UserProfileRecord> | null> {
  if (!userId) return null;
  try {
    const cached = localStorage.getItem(`pg_user_profile_${userId}`);
    if (cached) {
      return JSON.parse(cached) as Partial<UserProfileRecord>;
    }
  } catch {
    // ignore malformed local cache
  }
  return null;
}

// ==========================================
// 2. Chat Sessions Persistence
// ==========================================
export async function saveChatSessionToFirestore(
  userId: string,
  messages: ChatMessage[],
  sessionId: string = 'default_session'
) {
  if (!userId) return;
  try {
    localStorage.setItem(`pg_chat_session_${userId}_${sessionId}`, JSON.stringify(messages));
    localStorage.setItem(`pg_last_active_session_${userId}`, sessionId);
  } catch {
    // ignore storage quota errors
  }
}

export async function saveChatMessageToFirestore(
  userId: string,
  message: ChatMessage,
  modelUsed?: string,
  groundingSources?: any[]
) {
  if (!userId) return;
  try {
    const key = `pg_chat_messages_${userId}`;
    const existing = JSON.parse(localStorage.getItem(key) || '[]');
    const filtered = Array.isArray(existing)
      ? existing.filter((m: any) => m?.id !== String(message.id))
      : [];
    const entry = {
      id: String(message.id),
      userId,
      role: message.role,
      text: message.text,
      modelUsed: modelUsed || 'gemini-3.8-flash',
      groundingSources: groundingSources || [],
      timestamp:
        message.timestamp ||
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAt: new Date().toISOString(),
    };
    localStorage.setItem(key, JSON.stringify([entry, ...filtered].slice(0, 100)));
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchChatSessionFromFirestore(
  userId: string,
  sessionId: string = 'default_session'
): Promise<ChatMessage[]> {
  if (!userId) return [];
  try {
    const cached = localStorage.getItem(`pg_chat_session_${userId}_${sessionId}`);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore malformed cache
  }
  return [];
}

// ==========================================
// 3. Saved Studio Persistence (3D Runway, Darzi Slips, Lookbook)
// ==========================================
export async function saveStudioItemToFirestore(userId: string, item: StudioItemRecord) {
  if (!userId) return;
  try {
    const key = `pg_studio_${userId}`;
    const existing = JSON.parse(localStorage.getItem(key) || '[]');
    const filtered = Array.isArray(existing)
      ? existing.filter((i: StudioItemRecord) => i.id !== item.id)
      : [];
    localStorage.setItem(key, JSON.stringify([item, ...filtered]));
  } catch {
    // ignore
  }
}

export async function deleteStudioItemFromFirestore(userId: string, itemId: string) {
  if (!userId) return;
  try {
    const key = `pg_studio_${userId}`;
    const existing = JSON.parse(localStorage.getItem(key) || '[]');
    localStorage.setItem(
      key,
      JSON.stringify(
        (Array.isArray(existing) ? existing : []).filter((i: StudioItemRecord) => i.id !== itemId)
      )
    );
  } catch {
    // ignore
  }
}

export async function fetchStudioItemsFromFirestore(userId: string): Promise<StudioItemRecord[]> {
  if (!userId) return [];
  try {
    const local = JSON.parse(localStorage.getItem(`pg_studio_${userId}`) || '[]');
    return Array.isArray(local) ? local : [];
  } catch {
    return [];
  }
}

// ==========================================
// 4. Saved Looks & Wardrobe
// ==========================================
export async function saveLookToFirestore(userId: string, look: SavedLook) {
  if (!userId) return;
  try {
    const key = `pg_saved_looks_${userId}`;
    const existing = JSON.parse(localStorage.getItem(key) || '[]');
    const filtered = Array.isArray(existing)
      ? existing.filter((l: SavedLook) => l.id !== look.id)
      : [];
    localStorage.setItem(key, JSON.stringify([look, ...filtered]));
  } catch {
    // ignore
  }
}

export async function deleteLookFromFirestore(userId: string, lookId: string) {
  if (!userId) return;
  try {
    const key = `pg_saved_looks_${userId}`;
    const existing = JSON.parse(localStorage.getItem(key) || '[]');
    localStorage.setItem(
      key,
      JSON.stringify(
        (Array.isArray(existing) ? existing : []).filter((l: SavedLook) => l.id !== lookId)
      )
    );
  } catch {
    // ignore
  }
}

export async function fetchSavedLooksFromFirestore(userId: string): Promise<SavedLook[]> {
  if (!userId) return [];
  try {
    const local = JSON.parse(localStorage.getItem(`pg_saved_looks_${userId}`) || '[]');
    return Array.isArray(local) ? local : [];
  } catch {
    return [];
  }
}

// ==========================================
// 5. Ratings & Stylist Feedback
// ==========================================
export async function saveRatingToFirestore(userId: string, rating: AdviceRating) {
  if (!userId) return;
  try {
    const key = `pg_ratings_${userId}`;
    const existing = JSON.parse(localStorage.getItem(key) || '[]');
    const filtered = Array.isArray(existing)
      ? existing.filter((r: AdviceRating) => r.id !== rating.id)
      : [];
    localStorage.setItem(key, JSON.stringify([rating, ...filtered]));
  } catch {
    // ignore
  }
}

export async function fetchRatingsFromFirestore(userId: string): Promise<AdviceRating[]> {
  if (!userId) return [];
  try {
    const local = JSON.parse(localStorage.getItem(`pg_ratings_${userId}`) || '[]');
    return Array.isArray(local) ? local : [];
  } catch {
    return [];
  }
}

// ==========================================
// 6. Generated Images Record
// ==========================================
export async function saveGeneratedImageToFirestore(userId: string, img: GeneratedImageRecord) {
  if (!userId) return;
  try {
    const key = `pg_images_${userId}`;
    const existing = JSON.parse(localStorage.getItem(key) || '[]');
    const safeList = Array.isArray(existing) ? existing : [];
    localStorage.setItem(key, JSON.stringify([img, ...safeList.slice(0, 30)]));
  } catch {
    // ignore
  }
}

export async function fetchGeneratedImagesFromFirestore(
  userId: string
): Promise<GeneratedImageRecord[]> {
  if (!userId) return [];
  try {
    const local = JSON.parse(localStorage.getItem(`pg_images_${userId}`) || '[]');
    return Array.isArray(local) ? local : [];
  } catch {
    return [];
  }
}

// ==========================================
// 7. Live Camera Stylist AI Analyses
// ==========================================
export async function saveLiveStylistAnalysisToFirestore(
  userId: string,
  analysis: LiveCameraOutfitAnalysis,
  meta?: { thumbnailDataUrl?: string; gender?: string; season?: string; language?: string }
): Promise<LiveStylistAnalysisRecord> {
  const safeId =
    String(analysis.id || `live_${Date.now()}`)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 120) || `live_${Date.now()}`;
  const createdAt = String(analysis.createdAt || new Date().toISOString()).slice(0, 64);

  const boundedRecord: LiveStylistAnalysisRecord = {
    id: safeId,
    userId,
    summary: String(analysis.summary || 'Live Camera outfit styling analysis').slice(0, 1500),
    overallScoreLabel: analysis.overallScoreLabel
      ? String(analysis.overallScoreLabel).slice(0, 120)
      : 'Style Audited',
    visibleClothingItems: Array.isArray(analysis.visibleClothingItems)
      ? analysis.visibleClothingItems.slice(0, 15)
      : [],
    colorAnalysis: analysis.colorAnalysis || {
      dominantColors: [],
      paletteAssessment: '',
      contrastHarmony: '',
      colorUpgradeTip: '',
    },
    matchingAccessories: Array.isArray(analysis.matchingAccessories)
      ? analysis.matchingAccessories.slice(0, 15)
      : [],
    stylingSuggestions: Array.isArray(analysis.stylingSuggestions)
      ? analysis.stylingSuggestions.slice(0, 15)
      : [],
    occasionRecommendations: Array.isArray(analysis.occasionRecommendations)
      ? analysis.occasionRecommendations.slice(0, 12)
      : [],
    alternativeOutfitIdeas: Array.isArray(analysis.alternativeOutfitIdeas)
      ? analysis.alternativeOutfitIdeas.slice(0, 8)
      : [],
    ...(meta?.thumbnailDataUrl && meta.thumbnailDataUrl.length <= 345000
      ? { thumbnailDataUrl: meta.thumbnailDataUrl }
      : {}),
    ...(meta?.gender ? { gender: String(meta.gender).slice(0, 32) } : {}),
    ...(meta?.season ? { season: String(meta.season).slice(0, 32) } : {}),
    ...(meta?.language ? { language: String(meta.language).slice(0, 16) } : {}),
    ...(analysis.modelUsed ? { modelUsed: String(analysis.modelUsed).slice(0, 80) } : {}),
    createdAt,
  };

  try {
    const key = `pg_live_analyses_${userId}`;
    const existing: LiveStylistAnalysisRecord[] = JSON.parse(localStorage.getItem(key) || '[]');
    const filtered = (Array.isArray(existing) ? existing : []).filter(
      (item) => item.id !== safeId
    );
    localStorage.setItem(key, JSON.stringify([boundedRecord, ...filtered].slice(0, 20)));
  } catch {
    // ignore storage quota errors
  }

  return boundedRecord;
}

export async function fetchLiveStylistAnalysesFromFirestore(
  userId: string
): Promise<LiveStylistAnalysisRecord[]> {
  if (!userId) return [];
  try {
    const local: LiveStylistAnalysisRecord[] = JSON.parse(
      localStorage.getItem(`pg_live_analyses_${userId}`) || '[]'
    );
    return Array.isArray(local) ? local : [];
  } catch {
    return [];
  }
}

// ==========================================
// 8. Digital Wardrobe Snapshots Persistence
// ==========================================
const VALID_WARDROBE_CATEGORIES = new Set<WardrobeCategory>([
  'top',
  'bottom',
  'outerwear',
  'footwear',
  'dupatta',
  'accessory',
]);
const VALID_SEASONS = new Set<Season>(['summer', 'winter', 'monsoon', 'festive']);

export function normalizeWardrobeItemForStorage(userId: string, item: WardrobeItem): WardrobeItem {
  const safeId =
    String(item.id || `ward_${Date.now()}`)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 120) || `ward_${Date.now()}`;
  const rawHex = String(item.colorHex || '').trim();
  const validHex = /^#[0-9A-Fa-f]{6}$/.test(rawHex) ? rawHex.toUpperCase() : '#334155';
  const rawCat = String(item.category || 'top') as WardrobeCategory;
  const safeCategory: WardrobeCategory = VALID_WARDROBE_CATEGORIES.has(rawCat) ? rawCat : 'top';
  const nowIso = new Date().toISOString();

  const normalizedSeasons = Array.isArray(item.seasons)
    ? Array.from(
        new Set(
          item.seasons
            .map((s) => String(s).toLowerCase() as Season)
            .filter((s) => VALID_SEASONS.has(s))
        )
      ).slice(0, 4)
    : [];

  const normalizedOccasions = Array.isArray(item.occasions)
    ? Array.from(
        new Set(item.occasions.map((o) => String(o || '').trim().slice(0, 40)).filter(Boolean))
      ).slice(0, 8)
    : [];

  return {
    id: safeId,
    userId,
    title: (String(item.title || 'Wardrobe Piece').trim() || 'Wardrobe Piece').slice(0, 120),
    category: safeCategory,
    colorName: (String(item.colorName || 'Classic Neutral').trim() || 'Classic Neutral').slice(
      0,
      60
    ),
    colorHex: validHex,
    fabric: (String(item.fabric || 'Cotton Blend').trim() || 'Cotton Blend').slice(0, 80),
    seasons: normalizedSeasons,
    occasions: normalizedOccasions,
    notes: String(item.notes || '').trim().slice(0, 400),
    imageDataUrl: String(item.imageDataUrl || '').slice(0, 350000),
    createdAt: String(item.createdAt || nowIso).slice(0, 64),
    updatedAt: String(item.updatedAt || nowIso).slice(0, 64),
  };
}

export async function saveWardrobeItemToFirestore(
  userId: string,
  item: WardrobeItem
): Promise<WardrobeItem> {
  const cleanItem = normalizeWardrobeItemForStorage(userId, item);
  if (!userId) return cleanItem;

  try {
    const key = `pg_wardrobe_${userId}`;
    const existing: WardrobeItem[] = JSON.parse(localStorage.getItem(key) || '[]');
    const filtered = (Array.isArray(existing) ? existing : []).filter((w) => w.id !== cleanItem.id);
    localStorage.setItem(key, JSON.stringify([cleanItem, ...filtered]));
  } catch {
    // ignore storage quota errors
  }

  return cleanItem;
}

export async function deleteWardrobeItemFromFirestore(userId: string, itemId: string) {
  if (!userId) return;
  try {
    const key = `pg_wardrobe_${userId}`;
    const existing: WardrobeItem[] = JSON.parse(localStorage.getItem(key) || '[]');
    localStorage.setItem(
      key,
      JSON.stringify(
        (Array.isArray(existing) ? existing : []).filter((w) => w.id !== itemId)
      )
    );
  } catch {
    // ignore
  }
}

export async function fetchWardrobeItemsFromFirestore(userId: string): Promise<WardrobeItem[]> {
  if (!userId) return [];
  try {
    const local: WardrobeItem[] = JSON.parse(localStorage.getItem(`pg_wardrobe_${userId}`) || '[]');
    return Array.isArray(local) ? local : [];
  } catch {
    return [];
  }
}

// ==========================================
// 9. Virtual Outfit Try-On Saved Looks
// ==========================================
function sanitizeHex(raw: string | undefined, fallback: string): string {
  const clean = String(raw || '').trim();
  return /^#[0-9A-Fa-f]{6}$/.test(clean) ? clean.toUpperCase() : fallback;
}

export async function saveTryOnLookToFirestore(
  userId: string,
  look: SavedTryOnLook
): Promise<SavedTryOnLook> {
  const safeId =
    String(look.id || `tryon_${Date.now()}`)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 120) || `tryon_${Date.now()}`;
  const createdAt = String(look.createdAt || new Date().toISOString()).slice(0, 64);

  const boundedLook: SavedTryOnLook = {
    id: safeId,
    userId,
    title: (String(look.title || 'Virtual Try-On Look').trim() || 'Virtual Try-On Look').slice(
      0,
      140
    ),
    catalogOutfitId: String(look.catalogOutfitId || 'custom_look').slice(0, 120),
    silhouette: look.silhouette || 'kurta_shalwar',
    gender: look.gender === 'men' || look.gender === 'women' ? look.gender : 'unisex',
    primaryHex: sanitizeHex(look.primaryHex, '#0F766E'),
    secondaryHex: sanitizeHex(look.secondaryHex, '#F8FAFC'),
    trimHex: sanitizeHex(look.trimHex, '#D4AF37'),
    ...(look.fabric ? { fabric: String(look.fabric).slice(0, 120) } : {}),
    ...(look.estimatedBudgetPkr
      ? { estimatedBudgetPkr: String(look.estimatedBudgetPkr).slice(0, 80) }
      : {}),
    transform: {
      offsetX: Number(look.transform?.offsetX ?? 0.5),
      offsetY: Number(look.transform?.offsetY ?? 0.56),
      scale: Number(look.transform?.scale ?? 1),
      widthScale: Number(look.transform?.widthScale ?? 1),
      heightScale: Number(look.transform?.heightScale ?? 1),
      rotationDeg: Number(look.transform?.rotationDeg ?? 0),
      opacity: Number(look.transform?.opacity ?? 0.9),
      layerMode: look.transform?.layerMode === 'top_only' ? 'top_only' : 'full',
    },
    afterThumbnailDataUrl: String(look.afterThumbnailDataUrl || '').slice(0, 348000),
    ...(look.notes ? { notes: String(look.notes).slice(0, 400) } : {}),
    createdAt,
  };

  try {
    const key = `pg_tryon_looks_${userId}`;
    const existing: SavedTryOnLook[] = JSON.parse(localStorage.getItem(key) || '[]');
    const filtered = (Array.isArray(existing) ? existing : []).filter(
      (item) => item.id !== safeId
    );
    localStorage.setItem(key, JSON.stringify([boundedLook, ...filtered].slice(0, 20)));
  } catch {
    // ignore storage quota errors
  }

  return boundedLook;
}

export async function fetchTryOnLooksFromFirestore(userId: string): Promise<SavedTryOnLook[]> {
  if (!userId) return [];
  try {
    const local: SavedTryOnLook[] = JSON.parse(
      localStorage.getItem(`pg_tryon_looks_${userId}`) || '[]'
    );
    return Array.isArray(local) ? local : [];
  } catch {
    return [];
  }
}

export async function deleteTryOnLookFromFirestore(userId: string, tryOnId: string) {
  if (!userId) return;
  try {
    const key = `pg_tryon_looks_${userId}`;
    const existing: SavedTryOnLook[] = JSON.parse(localStorage.getItem(key) || '[]');
    localStorage.setItem(
      key,
      JSON.stringify(
        (Array.isArray(existing) ? existing : []).filter((item) => item.id !== tryOnId)
      )
    );
  } catch {
    // ignore
  }
}
