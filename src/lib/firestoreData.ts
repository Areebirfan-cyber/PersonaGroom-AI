import {
  db,
  doc,
  collection,
  setDoc,
  getDocFromServer,
  getDocs,
  deleteDoc,
  query,
  where,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { SavedLook, AdviceRating, ChatMessage, Gender, AgeGroup, Language, Theme, StylePreference, WardrobeItem, WardrobeCategory, Season, LiveCameraOutfitAnalysis, SavedTryOnLook } from '../types';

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

/**
 * Recursively strips `undefined` keys and cleans arrays for Firestore compatibility.
 * Firestore `setDoc()` and `updateDoc()` strictly reject payloads containing any `undefined` value.
 */
export function sanitizeForFirestore<T>(data: T): T {
  if (data === null || data === undefined) {
    return null as unknown as T;
  }
  if (Array.isArray(data)) {
    return data
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (typeof data === 'object') {
    if (data instanceof Date) {
      return data.toISOString() as unknown as T;
    }
    const cleanObj: Record<string, any> = {};
    for (const [key, val] of Object.entries(data)) {
      if (val !== undefined) {
        cleanObj[key] = sanitizeForFirestore(val);
      }
    }
    return cleanObj as T;
  }
  return data;
}

// ==========================================
// 1. User Profiles Persistence
// ==========================================
export async function saveUserProfileToFirestore(userId: string, profile: Partial<UserProfileRecord>) {
  // Always mirror to localStorage for instant F5 restoration
  try {
    localStorage.setItem(`pg_user_profile_${userId}`, JSON.stringify(profile));
  } catch {
    // ignore
  }

  if (userId.startsWith('guest_')) return;

  const path = `users/${userId}`;
  try {
    const payload = sanitizeForFirestore({
      ...profile,
      uid: userId,
      updatedAt: new Date().toISOString(),
    });
    await setDoc(doc(db, 'users', userId), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchUserProfileFromFirestore(userId: string): Promise<Partial<UserProfileRecord> | null> {
  // Check LocalStorage cache first
  try {
    const cached = localStorage.getItem(`pg_user_profile_${userId}`);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (userId.startsWith('guest_')) return parsed;
    }
  } catch {
    // ignore
  }

  if (userId.startsWith('guest_')) return null;

  const path = `users/${userId}`;
  try {
    const snap = await getDocFromServer(doc(db, 'users', userId));
    if (snap.exists()) {
      const data = snap.data() as Partial<UserProfileRecord>;
      try {
        localStorage.setItem(`pg_user_profile_${userId}`, JSON.stringify(data));
      } catch {
        // ignore
      }
      return data;
    }
  } catch (err) {
    console.warn('Could not fetch user profile from Firestore, using local cache:', err);
  }
  return null;
}

// ==========================================
// 2. Chat Sessions Persistence (Real-Time Auto-Sync)
// ==========================================
export async function saveChatSessionToFirestore(userId: string, messages: ChatMessage[], sessionId: string = 'default_session') {
  // Instant LocalStorage mirror
  try {
    localStorage.setItem(`pg_chat_session_${userId}_${sessionId}`, JSON.stringify(messages));
    localStorage.setItem(`pg_last_active_session_${userId}`, sessionId);
  } catch {
    // ignore
  }

  if (userId.startsWith('guest_')) return;

  const path = `users/${userId}/chat_sessions/${sessionId}`;
  try {
    const payload = sanitizeForFirestore({
      sessionId,
      userId,
      messages,
      updatedAt: new Date().toISOString(),
    });
    await setDoc(doc(db, 'users', userId, 'chat_sessions', sessionId), payload);
  } catch (err) {
    console.warn('Chat session Firestore sync warning:', err);
  }
}

export async function saveChatMessageToFirestore(
  userId: string,
  message: ChatMessage,
  modelUsed?: string,
  groundingSources?: any[]
) {
  if (userId.startsWith('guest_')) return;
  const path = `users/${userId}/chats/${message.id}`;
  try {
    const payload = sanitizeForFirestore({
      id: String(message.id),
      userId,
      role: message.role,
      text: message.text,
      modelUsed: modelUsed || 'gemini-3.8-flash',
      groundingSources: groundingSources || [],
      timestamp: message.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAt: new Date().toISOString(),
    });
    await setDoc(doc(db, 'users', userId, 'chats', String(message.id)), payload);
  } catch (err) {
    console.warn('saveChatMessageToFirestore warning:', err);
  }
}

export async function fetchChatSessionFromFirestore(userId: string, sessionId: string = 'default_session'): Promise<ChatMessage[]> {
  // Check LocalStorage cache
  try {
    const cached = localStorage.getItem(`pg_chat_session_${userId}_${sessionId}`);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed) && parsed.length > 0) {
        if (userId.startsWith('guest_')) return parsed;
      }
    }
  } catch {
    // ignore
  }

  if (userId.startsWith('guest_')) return [];

  const path = `users/${userId}/chat_sessions/${sessionId}`;
  try {
    const snap = await getDocFromServer(doc(db, 'users', userId, 'chat_sessions', sessionId));
    if (snap.exists()) {
      const data = snap.data() as ChatSessionRecord;
      if (data && Array.isArray(data.messages)) {
        try {
          localStorage.setItem(`pg_chat_session_${userId}_${sessionId}`, JSON.stringify(data.messages));
        } catch {
          // ignore
        }
        return data.messages;
      }
    }
  } catch (err) {
    console.warn('Could not fetch chat session from Firestore, using local:', err);
  }

  // Fallback to local storage if network offline
  try {
    const cached = localStorage.getItem(`pg_chat_session_${userId}_${sessionId}`);
    if (cached) return JSON.parse(cached);
  } catch {
    // ignore
  }
  return [];
}

// ==========================================
// 3. Saved Studio Persistence (3D Runway, Darzi Slips, Lookbook)
// ==========================================
export async function saveStudioItemToFirestore(userId: string, item: StudioItemRecord) {
  // Mirror to localStorage
  try {
    const key = `pg_studio_${userId}`;
    const existing = JSON.parse(localStorage.getItem(key) || '[]');
    const filtered = existing.filter((i: StudioItemRecord) => i.id !== item.id);
    localStorage.setItem(key, JSON.stringify([item, ...filtered]));
  } catch {
    // ignore
  }

  if (userId.startsWith('guest_')) return;

  const path = `users/${userId}/saved_studio/${item.id}`;
  try {
    const payload = sanitizeForFirestore(item);
    await setDoc(doc(db, 'users', userId, 'saved_studio', item.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteStudioItemFromFirestore(userId: string, itemId: string) {
  // Remove from localStorage
  try {
    const key = `pg_studio_${userId}`;
    const existing = JSON.parse(localStorage.getItem(key) || '[]');
    localStorage.setItem(key, JSON.stringify(existing.filter((i: StudioItemRecord) => i.id !== itemId)));
  } catch {
    // ignore
  }

  if (userId.startsWith('guest_')) return;

  const path = `users/${userId}/saved_studio/${itemId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'saved_studio', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchStudioItemsFromFirestore(userId: string): Promise<StudioItemRecord[]> {
  try {
    const local = JSON.parse(localStorage.getItem(`pg_studio_${userId}`) || '[]');
    if (userId.startsWith('guest_')) return local;
  } catch {
    // ignore
  }

  if (userId.startsWith('guest_')) return [];

  const path = `users/${userId}/saved_studio`;
  try {
    const snap = await getDocs(collection(db, 'users', userId, 'saved_studio'));
    const items = snap.docs.map((d) => d.data() as StudioItemRecord);
    try {
      localStorage.setItem(`pg_studio_${userId}`, JSON.stringify(items));
    } catch {
      // ignore
    }
    return items;
  } catch (err) {
    console.warn('Fetch studio items from Firestore warning:', err);
    try {
      return JSON.parse(localStorage.getItem(`pg_studio_${userId}`) || '[]');
    } catch {
      return [];
    }
  }
}

// ==========================================
// 4. Saved Looks & Wardrobe
// ==========================================
export async function saveLookToFirestore(userId: string, look: SavedLook) {
  // Mirror to LocalStorage
  try {
    const key = `pg_saved_looks_${userId}`;
    const existing = JSON.parse(localStorage.getItem(key) || '[]');
    const filtered = existing.filter((l: SavedLook) => l.id !== look.id);
    localStorage.setItem(key, JSON.stringify([look, ...filtered]));
  } catch {
    // ignore
  }

  if (userId.startsWith('guest_')) return;

  const path = `users/${userId}/saved_looks/${look.id}`;
  try {
    const payload = sanitizeForFirestore({
      ...look,
      userId,
    });
    await setDoc(doc(db, 'users', userId, 'saved_looks', look.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteLookFromFirestore(userId: string, lookId: string) {
  try {
    const key = `pg_saved_looks_${userId}`;
    const existing = JSON.parse(localStorage.getItem(key) || '[]');
    localStorage.setItem(key, JSON.stringify(existing.filter((l: SavedLook) => l.id !== lookId)));
  } catch {
    // ignore
  }

  if (userId.startsWith('guest_')) return;

  const path = `users/${userId}/saved_looks/${lookId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'saved_looks', lookId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchSavedLooksFromFirestore(userId: string): Promise<SavedLook[]> {
  try {
    const local = JSON.parse(localStorage.getItem(`pg_saved_looks_${userId}`) || '[]');
    if (userId.startsWith('guest_')) return local;
  } catch {
    // ignore
  }

  if (userId.startsWith('guest_')) return [];

  const path = `users/${userId}/saved_looks`;
  try {
    const snap = await getDocs(collection(db, 'users', userId, 'saved_looks'));
    const items = snap.docs.map((d) => d.data() as SavedLook);
    try {
      localStorage.setItem(`pg_saved_looks_${userId}`, JSON.stringify(items));
    } catch {
      // ignore
    }
    return items;
  } catch (err) {
    console.warn('Could not fetch saved looks from Firestore, falling back to local:', err);
    try {
      return JSON.parse(localStorage.getItem(`pg_saved_looks_${userId}`) || '[]');
    } catch {
      return [];
    }
  }
}

// ==========================================
// 5. Ratings & Stylist Feedback
// ==========================================
export async function saveRatingToFirestore(userId: string, rating: AdviceRating) {
  try {
    const key = `pg_ratings_${userId}`;
    const existing = JSON.parse(localStorage.getItem(key) || '[]');
    const filtered = existing.filter((r: AdviceRating) => r.id !== rating.id);
    localStorage.setItem(key, JSON.stringify([rating, ...filtered]));
  } catch {
    // ignore
  }

  if (userId.startsWith('guest_')) return;

  const path = `users/${userId}/ratings/${rating.id}`;
  try {
    const payload = sanitizeForFirestore({
      ...rating,
      userId,
    });
    await setDoc(doc(db, 'users', userId, 'ratings', rating.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchRatingsFromFirestore(userId: string): Promise<AdviceRating[]> {
  try {
    const local = JSON.parse(localStorage.getItem(`pg_ratings_${userId}`) || '[]');
    if (userId.startsWith('guest_')) return local;
  } catch {
    // ignore
  }

  if (userId.startsWith('guest_')) return [];

  const path = `users/${userId}/ratings`;
  try {
    const snap = await getDocs(collection(db, 'users', userId, 'ratings'));
    const items = snap.docs.map((d) => d.data() as AdviceRating);
    try {
      localStorage.setItem(`pg_ratings_${userId}`, JSON.stringify(items));
    } catch {
      // ignore
    }
    return items;
  } catch (err) {
    console.warn('Could not fetch ratings from Firestore:', err);
    try {
      return JSON.parse(localStorage.getItem(`pg_ratings_${userId}`) || '[]');
    } catch {
      return [];
    }
  }
}

// ==========================================
// 6. Generated Images Record
// ==========================================
export async function saveGeneratedImageToFirestore(userId: string, img: GeneratedImageRecord) {
  try {
    const key = `pg_images_${userId}`;
    const existing = JSON.parse(localStorage.getItem(key) || '[]');
    localStorage.setItem(key, JSON.stringify([img, ...existing.slice(0, 30)]));
  } catch {
    // ignore
  }

  if (userId.startsWith('guest_')) return;

  const path = `users/${userId}/images/${img.id}`;
  try {
    const payload = sanitizeForFirestore({
      id: img.id,
      userId,
      prompt: img.prompt || '',
      ...(img.editInstruction ? { editInstruction: img.editInstruction } : {}),
      imageUrl: img.imageUrl,
      modelUsed: img.modelUsed || 'gemini-nano-banana-2.1',
      createdAt: img.createdAt || new Date().toISOString(),
    });
    await setDoc(doc(db, 'users', userId, 'images', img.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchGeneratedImagesFromFirestore(userId: string): Promise<GeneratedImageRecord[]> {
  try {
    const local = JSON.parse(localStorage.getItem(`pg_images_${userId}`) || '[]');
    if (userId.startsWith('guest_')) return local;
  } catch {
    // ignore
  }

  if (userId.startsWith('guest_')) return [];

  const path = `users/${userId}/images`;
  try {
    const snap = await getDocs(collection(db, 'users', userId, 'images'));
    return snap.docs.map((d) => d.data() as GeneratedImageRecord);
  } catch (err) {
    return [];
  }
}

// ==========================================
// 8. Live Camera Stylist AI Analyses
// ==========================================
export interface LiveStylistAnalysisRecord extends LiveCameraOutfitAnalysis {
  id: string;
  userId: string;
  thumbnailDataUrl?: string;
  gender?: string;
  season?: string;
  language?: string;
  createdAt: string;
}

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
    overallScoreLabel: analysis.overallScoreLabel ? String(analysis.overallScoreLabel).slice(0, 120) : 'Style Audited',
    visibleClothingItems: Array.isArray(analysis.visibleClothingItems) ? analysis.visibleClothingItems.slice(0, 15) : [],
    colorAnalysis: analysis.colorAnalysis || {
      dominantColors: [],
      paletteAssessment: '',
      contrastHarmony: '',
      colorUpgradeTip: '',
    },
    matchingAccessories: Array.isArray(analysis.matchingAccessories) ? analysis.matchingAccessories.slice(0, 15) : [],
    stylingSuggestions: Array.isArray(analysis.stylingSuggestions) ? analysis.stylingSuggestions.slice(0, 15) : [],
    occasionRecommendations: Array.isArray(analysis.occasionRecommendations) ? analysis.occasionRecommendations.slice(0, 12) : [],
    alternativeOutfitIdeas: Array.isArray(analysis.alternativeOutfitIdeas) ? analysis.alternativeOutfitIdeas.slice(0, 8) : [],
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
    const filtered = existing.filter((item) => item.id !== safeId);
    localStorage.setItem(key, JSON.stringify([boundedRecord, ...filtered].slice(0, 20)));
  } catch {
    // ignore storage quota errors
  }

  if (userId.startsWith('guest_')) return boundedRecord;

  const path = `users/${userId}/live_stylist_analyses/${safeId}`;
  try {
    const payload = sanitizeForFirestore(boundedRecord);
    await setDoc(doc(db, 'users', userId, 'live_stylist_analyses', safeId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
  return boundedRecord;
}

export async function fetchLiveStylistAnalysesFromFirestore(userId: string): Promise<LiveStylistAnalysisRecord[]> {
  try {
    const local: LiveStylistAnalysisRecord[] = JSON.parse(localStorage.getItem(`pg_live_analyses_${userId}`) || '[]');
    if (userId.startsWith('guest_')) return local;
  } catch {
    // ignore
  }

  if (userId.startsWith('guest_')) return [];

  const path = `users/${userId}/live_stylist_analyses`;
  try {
    const q = query(collection(db, 'users', userId, 'live_stylist_analyses'), where('userId', '==', userId));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as LiveStylistAnalysisRecord);
    items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return items;
  } catch (err) {
    console.warn(`Could not fetch live analyses from Firestore (${path}):`, err);
    return [];
  }
}

// ==========================================
// 7. Digital Wardrobe Snapshots Persistence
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
  const safeId = String(item.id || `ward_${Date.now()}`)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120) || `ward_${Date.now()}`;
  const rawHex = String(item.colorHex || '').trim();
  const validHex = /^#[0-9A-Fa-f]{6}$/.test(rawHex) ? rawHex.toUpperCase() : '#334155';
  const rawCat = String(item.category || 'top') as WardrobeCategory;
  const safeCategory: WardrobeCategory = VALID_WARDROBE_CATEGORIES.has(rawCat) ? rawCat : 'top';
  const nowIso = new Date().toISOString();

  const normalizedSeasons = Array.isArray(item.seasons)
    ? Array.from(new Set(item.seasons.map((s) => String(s).toLowerCase() as Season).filter((s) => VALID_SEASONS.has(s)))).slice(0, 4)
    : [];

  const normalizedOccasions = Array.isArray(item.occasions)
    ? Array.from(new Set(item.occasions.map((o) => String(o || '').trim().slice(0, 40)).filter(Boolean))).slice(0, 8)
    : [];

  return {
    id: safeId,
    userId,
    title: (String(item.title || 'Wardrobe Piece').trim() || 'Wardrobe Piece').slice(0, 120),
    category: safeCategory,
    colorName: (String(item.colorName || 'Classic Neutral').trim() || 'Classic Neutral').slice(0, 60),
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

export async function saveWardrobeItemToFirestore(userId: string, item: WardrobeItem): Promise<WardrobeItem> {
  const cleanItem = normalizeWardrobeItemForStorage(userId, item);

  // Instant LocalStorage mirror
  try {
    const key = `pg_wardrobe_${userId}`;
    const existing: WardrobeItem[] = JSON.parse(localStorage.getItem(key) || '[]');
    const filtered = existing.filter((w) => w.id !== cleanItem.id);
    localStorage.setItem(key, JSON.stringify([cleanItem, ...filtered]));
  } catch {
    // ignore storage quota errors
  }

  if (userId.startsWith('guest_')) return cleanItem;

  const path = `users/${userId}/wardrobe/${cleanItem.id}`;
  try {
    const payload = sanitizeForFirestore(cleanItem);
    await setDoc(doc(db, 'users', userId, 'wardrobe', cleanItem.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
  return cleanItem;
}

export async function deleteWardrobeItemFromFirestore(userId: string, itemId: string) {
  try {
    const key = `pg_wardrobe_${userId}`;
    const existing: WardrobeItem[] = JSON.parse(localStorage.getItem(key) || '[]');
    localStorage.setItem(key, JSON.stringify(existing.filter((w) => w.id !== itemId)));
  } catch {
    // ignore
  }

  if (userId.startsWith('guest_')) return;

  const path = `users/${userId}/wardrobe/${itemId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'wardrobe', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchWardrobeItemsFromFirestore(userId: string): Promise<WardrobeItem[]> {
  try {
    const local: WardrobeItem[] = JSON.parse(localStorage.getItem(`pg_wardrobe_${userId}`) || '[]');
    if (userId.startsWith('guest_')) return local;
  } catch {
    // ignore
  }

  if (userId.startsWith('guest_')) return [];

  const path = `users/${userId}/wardrobe`;
  try {
    // Strictly includes where('userId', '==', userId) to match Firestore rule Pillar 8 list constraint
    const q = query(collection(db, 'users', userId, 'wardrobe'), where('userId', '==', userId));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as WardrobeItem);
    items.sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime());
    try {
      localStorage.setItem(`pg_wardrobe_${userId}`, JSON.stringify(items));
    } catch {
      // ignore
    }
    return items;
  } catch (err) {
    console.warn(`Could not fetch wardrobe from Firestore (${path}), using local cache:`, err);
    try {
      return JSON.parse(localStorage.getItem(`pg_wardrobe_${userId}`) || '[]');
    } catch {
      return [];
    }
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
    title: (String(look.title || 'Virtual Try-On Look').trim() || 'Virtual Try-On Look').slice(0, 140),
    catalogOutfitId: String(look.catalogOutfitId || 'custom_look').slice(0, 120),
    silhouette: look.silhouette || 'kurta_shalwar',
    gender: look.gender === 'men' || look.gender === 'women' ? look.gender : 'unisex',
    primaryHex: sanitizeHex(look.primaryHex, '#0F766E'),
    secondaryHex: sanitizeHex(look.secondaryHex, '#F8FAFC'),
    trimHex: sanitizeHex(look.trimHex, '#D4AF37'),
    ...(look.fabric ? { fabric: String(look.fabric).slice(0, 120) } : {}),
    ...(look.estimatedBudgetPkr ? { estimatedBudgetPkr: String(look.estimatedBudgetPkr).slice(0, 80) } : {}),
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
    const filtered = existing.filter((item) => item.id !== safeId);
    localStorage.setItem(key, JSON.stringify([boundedLook, ...filtered].slice(0, 20)));
  } catch {
    // ignore storage quota errors
  }

  if (userId.startsWith('guest_')) return boundedLook;

  const path = `users/${userId}/tryon_looks/${safeId}`;
  try {
    const payload = sanitizeForFirestore(boundedLook);
    await setDoc(doc(db, 'users', userId, 'tryon_looks', safeId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
  return boundedLook;
}

export async function fetchTryOnLooksFromFirestore(userId: string): Promise<SavedTryOnLook[]> {
  try {
    const local: SavedTryOnLook[] = JSON.parse(localStorage.getItem(`pg_tryon_looks_${userId}`) || '[]');
    if (userId.startsWith('guest_')) return local;
  } catch {
    // ignore
  }

  if (userId.startsWith('guest_')) return [];

  const path = `users/${userId}/tryon_looks`;
  try {
    const q = query(collection(db, 'users', userId, 'tryon_looks'), where('userId', '==', userId));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as SavedTryOnLook);
    items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    try {
      localStorage.setItem(`pg_tryon_looks_${userId}`, JSON.stringify(items.slice(0, 20)));
    } catch {
      // ignore
    }
    return items;
  } catch (err) {
    console.warn(`Could not fetch try-on looks from Firestore (${path}), using local cache:`, err);
    try {
      return JSON.parse(localStorage.getItem(`pg_tryon_looks_${userId}`) || '[]');
    } catch {
      return [];
    }
  }
}

export async function deleteTryOnLookFromFirestore(userId: string, tryOnId: string) {
  try {
    const key = `pg_tryon_looks_${userId}`;
    const existing: SavedTryOnLook[] = JSON.parse(localStorage.getItem(key) || '[]');
    localStorage.setItem(key, JSON.stringify(existing.filter((item) => item.id !== tryOnId)));
  } catch {
    // ignore
  }

  if (userId.startsWith('guest_')) return;

  const path = `users/${userId}/tryon_looks/${tryOnId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'tryon_looks', tryOnId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
