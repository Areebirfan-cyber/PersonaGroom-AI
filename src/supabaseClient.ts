import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl =
  typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_SUPABASE_URL
    ? String((import.meta as any).env.VITE_SUPABASE_URL).trim()
    : '';
const supabaseAnonKey =
  typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_SUPABASE_ANON_KEY
    ? String((import.meta as any).env.VITE_SUPABASE_ANON_KEY).trim()
    : '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

const LOCAL_STORAGE_PREFIX = 'pg_anon_v1_';

function stripDataImagesDeep(input: unknown): unknown {
  if (typeof input === 'string') {
    if (/^data:image\//i.test(input.trim())) return '';
    return input;
  }
  if (Array.isArray(input)) {
    return input.map(stripDataImagesDeep);
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (typeof v === 'string' && /^data:image\//i.test(v.trim())) {
        continue;
      }
      out[k] = stripDataImagesDeep(v);
    }
    return out;
  }
  return input;
}

function readLocalFallback<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(`${LOCAL_STORAGE_PREFIX}${key}`);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalFallback<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(
      `${LOCAL_STORAGE_PREFIX}${key}`,
      JSON.stringify(stripDataImagesDeep(value))
    );
  } catch {
    // Ignore storage quota or private mode failures silently
  }
}

let cachedAnonUserId: string | null = null;
let anonSignInPromise: Promise<string | null> | null = null;

export async function ensureAnonymousSession(): Promise<string | null> {
  if (!supabase) return null;
  if (cachedAnonUserId) return cachedAnonUserId;
  if (anonSignInPromise) return anonSignInPromise;

  anonSignInPromise = (async () => {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData?.session?.user?.id) {
        cachedAnonUserId = sessionData.session.user.id;
        return cachedAnonUserId;
      }
      const { data, error } = await supabase.auth.signInAnonymously();
      if (error || !data?.user?.id) {
        return null;
      }
      cachedAnonUserId = data.user.id;
      return cachedAnonUserId;
    } catch {
      return null;
    } finally {
      anonSignInPromise = null;
    }
  })();

  return anonSignInPromise;
}

export async function saveUserProfile(profile: Record<string, unknown>): Promise<void> {
  const sanitized = stripDataImagesDeep(profile) as Record<string, unknown>;
  writeLocalFallback('user_profile', sanitized);

  const userId = await ensureAnonymousSession();
  if (!supabase || !userId) return;

  try {
    await supabase.from('user_profiles').upsert(
      {
        user_id: userId,
        ...sanitized,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
  } catch {
    // Silent fallback to localStorage
  }
}

export async function saveChatMessageRecord(payload: {
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const sanitizedMeta = stripDataImagesDeep(payload.metadata || {}) as Record<string, unknown>;
  const existing = readLocalFallback<Array<Record<string, unknown>>>(`messages_${payload.sessionId}`, []);
  existing.push({
    session_id: payload.sessionId,
    role: payload.role,
    content: payload.content,
    metadata: sanitizedMeta,
    created_at: new Date().toISOString(),
  });
  writeLocalFallback(`messages_${payload.sessionId}`, existing.slice(-100));

  const userId = await ensureAnonymousSession();
  if (!supabase || !userId) return;

  try {
    await supabase.from('chat_sessions').upsert(
      {
        id: payload.sessionId,
        user_id: userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    await supabase.from('chat_messages').insert({
      user_id: userId,
      session_id: payload.sessionId,
      role: payload.role,
      content: payload.content,
      metadata: sanitizedMeta,
    });
  } catch {
    // Silent fallback to localStorage
  }
}

export async function saveWardrobeRecord(item: Record<string, unknown>): Promise<void> {
  const sanitized = stripDataImagesDeep(item) as Record<string, unknown>;
  const list = readLocalFallback<Array<Record<string, unknown>>>('saved_wardrobe', []);
  writeLocalFallback('saved_wardrobe', [sanitized, ...list].slice(0, 100));

  const userId = await ensureAnonymousSession();
  if (!supabase || !userId) return;

  try {
    await supabase.from('saved_wardrobe').insert({
      user_id: userId,
      title: String(sanitized.title || 'Saved Piece'),
      category: String(sanitized.category || 'outfit'),
      color_name: String(sanitized.colorName || ''),
      fabric: String(sanitized.fabric || ''),
      metadata: sanitized,
    });
  } catch {
    // Silent fallback to localStorage
  }
}

export async function saveFavoriteOutfitRecord(look: Record<string, unknown>): Promise<void> {
  const sanitized = stripDataImagesDeep(look) as Record<string, unknown>;
  const list = readLocalFallback<Array<Record<string, unknown>>>('favorite_outfits', []);
  writeLocalFallback('favorite_outfits', [sanitized, ...list].slice(0, 100));

  const userId = await ensureAnonymousSession();
  if (!supabase || !userId) return;

  try {
    await supabase.from('favorite_outfits').insert({
      user_id: userId,
      title: String(sanitized.title || 'Saved Look'),
      occasion: String(sanitized.occasion || ''),
      estimated_budget: String(sanitized.estimatedBudgetPkr || ''),
      metadata: sanitized,
    });
  } catch {
    // Silent fallback to localStorage
  }
}
