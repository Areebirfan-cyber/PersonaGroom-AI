import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { safeGetEnv } from './security';

/**
 * Unified Supabase Backend Configuration
 */
export const SUPABASE_URL =
  safeGetEnv('VITE_SUPABASE_URL') || 'https://waonmxqcbvkldfdepyom.supabase.co';
export const SUPABASE_ANON_KEY =
  safeGetEnv('VITE_SUPABASE_ANON_KEY') ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Indhb25teHFjYnZrbGRmZGVweW9tIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU3ODA4OTAsImV4cCI6MjExMTM1Njg5MH0.Y8uZHG6SFclq6PY3VmWRA3PFX-eNHIlh_MjOmo_16Hw';

export function isSupabaseConfigured(): boolean {
  return (
    Boolean(SUPABASE_URL) &&
    Boolean(SUPABASE_ANON_KEY) &&
    /^https?:\/\/[a-z0-9.-]+/i.test(SUPABASE_URL) &&
    SUPABASE_ANON_KEY.length > 20
  );
}

export const SUPABASE_NOT_CONFIGURED_MESSAGE =
  'Unable to reach authentication service right now. Please try again or use 1-Click Guest Mode.';

export const supabase: SupabaseClient | null = isSupabaseConfigured()
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
