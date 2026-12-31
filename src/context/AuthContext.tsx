import React, { createContext, useContext, useEffect, useState } from 'react';
import type { User as SupabaseAuthUser } from '@supabase/supabase-js';
import {
  isSupabaseConfigured,
  supabase,
  SUPABASE_NOT_CONFIGURED_MESSAGE,
} from '../lib/supabase';
import {
  safeStorageGet,
  safeStorageRemove,
  safeStorageSet,
  sanitizeInput,
} from '../lib/security';
import {
  AuthLogEntry,
  BruteForceLockoutState,
  clearEmailLockout,
  getEmailLockoutState,
  getSessionAuthLogs,
  logAuthAttempt,
} from '../services/authLogger';
import { Gender, AgeGroup, StylePreference, Language, Theme } from '../types';

export interface CloudUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  isGuest?: false;
}

export type LocalUser = CloudUser;

export interface GuestUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  isGuest: true;
}

export type AuthUser = CloudUser | GuestUser;

export interface UserProfile {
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

export interface SignUpResult {
  requiresEmailConfirmation: boolean;
  email: string;
}

interface AuthContextType {
  user: CloudUser | null;
  guestUser: GuestUser | null;
  currentUser: AuthUser | null;
  isAuthenticated: boolean;
  loading: boolean;
  supabaseConfigured: boolean;
  isPasswordRecovery: boolean;
  userProfile: Partial<UserProfile> | null;
  authLogs: AuthLogEntry[];
  getLockoutStateForEmail: (email: string) => BruteForceLockoutState;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, pass: string) => Promise<void>;
  signUpWithEmail: (email: string, pass: string, name?: string) => Promise<SignUpResult>;
  sendPasswordResetEmail: (email: string) => Promise<void>;
  updateRecoveredPassword: (newPassword: string) => Promise<void>;
  cancelPasswordRecovery: () => void;
  signInAsGuest: (customName?: string) => void;
  signOut: () => Promise<void>;
  syncProfilePreferences: (prefs: {
    preferredGender?: Gender;
    ageGroup?: AgeGroup;
    stylePreference?: StylePreference;
    language?: Language;
    theme?: Theme;
  }) => Promise<void>;
}

const DEFAULT_LOCKOUT: BruteForceLockoutState = {
  failedAttempts: 0,
  maxAttempts: 5,
  lockoutUntil: 0,
  isLockedOut: false,
  remainingSeconds: 0,
};

const AuthContext = createContext<AuthContextType>({
  user: null,
  guestUser: null,
  currentUser: null,
  isAuthenticated: false,
  loading: false,
  supabaseConfigured: false,
  isPasswordRecovery: false,
  userProfile: null,
  authLogs: [],
  getLockoutStateForEmail: () => DEFAULT_LOCKOUT,
  signInWithGoogle: async () => {},
  signInWithEmail: async () => {},
  signUpWithEmail: async () => ({ requiresEmailConfirmation: false, email: '' }),
  sendPasswordResetEmail: async () => {},
  updateRecoveredPassword: async () => {},
  cancelPasswordRecovery: () => {},
  signInAsGuest: () => {},
  signOut: async () => {},
  syncProfilePreferences: async () => {},
});

const GUEST_STORAGE_KEY = 'pg_guest_session_user';
const PROFILE_STORAGE_PREFIX = 'pg_user_profile_';

function readStoredGuestUser(): GuestUser | null {
  try {
    const saved = safeStorageGet(GUEST_STORAGE_KEY);
    if (!saved) return null;
    const parsed = JSON.parse(saved);
    if (parsed && typeof parsed.uid === 'string') {
      return {
        uid: parsed.uid,
        email: sanitizeInput(parsed.email || '', 254) || 'guest@personagroom.local',
        displayName: sanitizeInput(parsed.displayName || '', 60) || 'Guest Stylist',
        isGuest: true,
      };
    }
  } catch {
    // ignore malformed guest storage
  }
  return null;
}

function deriveNameFromEmail(email: string): string {
  const localPart = (email.split('@')[0] || 'Stylist').replace(/[._-]+/g, ' ').trim();
  if (!localPart) return 'Studio Member';
  return localPart
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
    .slice(0, 40);
}

function mapSupabaseUser(sbUser: SupabaseAuthUser): CloudUser {
  const cleanEmail = sanitizeInput(sbUser.email || '', 254).toLowerCase();
  const rawFullName =
    (sbUser.user_metadata?.full_name as string | undefined) ||
    (sbUser.user_metadata?.name as string | undefined) ||
    '';
  const cleanName =
    sanitizeInput(rawFullName, 80) || deriveNameFromEmail(cleanEmail || 'stylist@personagroom.ai');
  const avatar =
    typeof sbUser.user_metadata?.avatar_url === 'string'
      ? sbUser.user_metadata.avatar_url
      : undefined;

  return {
    uid: sbUser.id,
    email: cleanEmail,
    displayName: cleanName,
    ...(avatar ? { photoURL: avatar } : {}),
  };
}

function buildDefaultProfile(
  uid: string,
  email: string,
  displayName: string,
  cloudPrefs?: Partial<UserProfile> | null
): UserProfile {
  try {
    const existingRaw = safeStorageGet(`${PROFILE_STORAGE_PREFIX}${uid}`);
    if (existingRaw) {
      const existing = JSON.parse(existingRaw);
      if (existing && typeof existing === 'object') {
        return {
          uid,
          email: existing.email || email,
          displayName: existing.displayName || displayName,
          preferredGender:
            cloudPrefs?.preferredGender ||
            existing.preferredGender ||
            (safeStorageGet('persona_gender_v2') as Gender) ||
            null,
          ageGroup:
            cloudPrefs?.ageGroup ||
            existing.ageGroup ||
            (safeStorageGet('persona_age_v2') as AgeGroup) ||
            null,
          stylePreference:
            cloudPrefs?.stylePreference ||
            existing.stylePreference ||
            (safeStorageGet('persona_style_preference') as StylePreference) ||
            'traditional',
          language:
            cloudPrefs?.language ||
            existing.language ||
            (safeStorageGet('persona_lang') as Language) ||
            'en',
          theme:
            (cloudPrefs?.theme === 'dark'
              ? 'dark'
              : cloudPrefs?.theme === 'light'
              ? 'light'
              : existing.theme === 'dark'
              ? 'dark'
              : existing.theme === 'light'
              ? 'light'
              : safeStorageGet('persona_theme') === 'dark'
              ? 'dark'
              : 'light') as Theme,
          updatedAt: new Date().toISOString(),
        };
      }
    }
  } catch {
    // fallback to defaults
  }

  return {
    uid,
    email,
    displayName,
    preferredGender:
      cloudPrefs?.preferredGender || (safeStorageGet('persona_gender_v2') as Gender) || null,
    ageGroup: cloudPrefs?.ageGroup || (safeStorageGet('persona_age_v2') as AgeGroup) || null,
    stylePreference:
      cloudPrefs?.stylePreference ||
      (safeStorageGet('persona_style_preference') as StylePreference) ||
      'traditional',
    language: cloudPrefs?.language || (safeStorageGet('persona_lang') as Language) || 'en',
    theme:
      (cloudPrefs?.theme === 'dark'
        ? 'dark'
        : cloudPrefs?.theme === 'light'
        ? 'light'
        : safeStorageGet('persona_theme') === 'dark'
        ? 'dark'
        : 'light') as Theme,
    updatedAt: new Date().toISOString(),
  };
}

function formatSupabaseAuthError(err: any, fallback: string): string {
  const msg = String(err?.message || '').trim();
  if (!msg) return fallback;
  const lower = msg.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please check your details or use Forgot Password.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please verify your email address via the confirmation link sent to your Gmail inbox.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'An account with this email is already registered. Please Sign In or reset your password.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many requests right now. Please wait a moment and try again.';
  }
  return msg;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const supabaseConfigured = isSupabaseConfigured();

  const [user, setUser] = useState<CloudUser | null>(null);
  const [guestUser, setGuestUser] = useState<GuestUser | null>(() => readStoredGuestUser());
  const [loading, setLoading] = useState<boolean>(() => Boolean(supabase));
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.location.hash.includes('type=recovery')
  );
  const [userProfile, setUserProfile] = useState<Partial<UserProfile> | null>(() => {
    const guest = readStoredGuestUser();
    return guest ? buildDefaultProfile(guest.uid, guest.email, guest.displayName) : null;
  });
  const [authLogs, setAuthLogs] = useState<AuthLogEntry[]>(() => getSessionAuthLogs());

  const applySupabaseSessionUser = (sbUser: SupabaseAuthUser) => {
    const mapped = mapSupabaseUser(sbUser);
    const cloudPrefs =
      sbUser.user_metadata?.studio_prefs && typeof sbUser.user_metadata.studio_prefs === 'object'
        ? (sbUser.user_metadata.studio_prefs as Partial<UserProfile>)
        : null;

    safeStorageRemove(GUEST_STORAGE_KEY);
    const profile = buildDefaultProfile(mapped.uid, mapped.email, mapped.displayName, cloudPrefs);
    safeStorageSet(`${PROFILE_STORAGE_PREFIX}${mapped.uid}`, JSON.stringify(profile));

    setGuestUser(null);
    setUser(mapped);
    setUserProfile(profile);
  };

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let isMounted = true;
    const urlHasRecovery =
      typeof window !== 'undefined' && window.location.hash.includes('type=recovery');

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!isMounted) return;
        if (data.session?.user) {
          applySupabaseSessionUser(data.session.user);
          if (urlHasRecovery) {
            setIsPasswordRecovery(true);
          }
        }
      })
      .catch(() => {
        // Ignore transient session hydration failure
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!isMounted) return;

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
        if (session?.user) {
          applySupabaseSessionUser(session.user);
        }
        return;
      }

      if (
        (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') &&
        session?.user
      ) {
        applySupabaseSessionUser(session.user);
        return;
      }

      if (event === 'SIGNED_OUT') {
        setUser(null);
        setIsPasswordRecovery(false);
        const activeGuest = readStoredGuestUser();
        setGuestUser(activeGuest);
        setUserProfile(
          activeGuest
            ? buildDefaultProfile(activeGuest.uid, activeGuest.email, activeGuest.displayName)
            : null
        );
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const getLockoutStateForEmail = (email: string): BruteForceLockoutState => {
    return getEmailLockoutState(email);
  };

  const signInWithGoogle = async () => {
    if (!supabase) {
      throw new Error(SUPABASE_NOT_CONFIGURED_MESSAGE);
    }

    if (typeof window !== 'undefined' && window.self !== window.top) {
      throw new Error(
        'Google OAuth requires a standalone browser tab (blocked inside embedded preview frames). Use Email Sign In, Register, or 1-Click Guest Mode here.'
      );
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    });

    if (error) {
      throw new Error(formatSupabaseAuthError(error, 'Unable to start Google Sign In.'));
    }

    logAuthAttempt({ method: 'google', outcome: 'success', identifier: 'google_oauth' });
    setAuthLogs(getSessionAuthLogs());
  };

  const signInWithEmail = async (email: string, pass: string) => {
    const cleanEmail = sanitizeInput(email, 254).toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }

    const activeLockout = getEmailLockoutState(cleanEmail);
    if (activeLockout.isLockedOut) {
      logAuthAttempt({
        method: 'email',
        outcome: 'lockout_blocked',
        identifier: cleanEmail,
        reason: 'cooldown_active',
      });
      setAuthLogs(getSessionAuthLogs());
      throw new Error(
        `Too many incorrect attempts. Please wait ${activeLockout.remainingSeconds}s before trying again.`
      );
    }

    if (!pass || pass.length < 6) {
      throw new Error('Please enter your password (at least 6 characters).');
    }

    if (!supabase) {
      throw new Error(SUPABASE_NOT_CONFIGURED_MESSAGE);
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password: pass,
    });

    if (error || !data.user) {
      const { lockoutState } = logAuthAttempt({
        method: 'email',
        outcome: 'failure',
        identifier: cleanEmail,
        reason: error?.message || 'invalid_credentials',
      });
      setAuthLogs(getSessionAuthLogs());
      if (lockoutState.isLockedOut) {
        throw new Error(
          `Too many incorrect attempts. Please wait ${lockoutState.remainingSeconds}s before trying again.`
        );
      }
      throw new Error(formatSupabaseAuthError(error, 'Unable to sign in. Please try again.'));
    }

    clearEmailLockout(cleanEmail);
    applySupabaseSessionUser(data.user);
    logAuthAttempt({ method: 'email', outcome: 'success', identifier: cleanEmail });
    setAuthLogs(getSessionAuthLogs());
  };

  const signUpWithEmail = async (
    email: string,
    pass: string,
    name?: string
  ): Promise<SignUpResult> => {
    const cleanEmail = sanitizeInput(email, 254).toLowerCase();
    const cleanName = sanitizeInput(name || '', 80) || deriveNameFromEmail(cleanEmail);

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    if (!pass || pass.length < 8) {
      throw new Error('Password must be at least 8 characters.');
    }

    if (!supabase) {
      throw new Error(SUPABASE_NOT_CONFIGURED_MESSAGE);
    }

    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password: pass,
      options: {
        data: {
          full_name: cleanName,
        },
        emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
      },
    });

    if (error) {
      throw new Error(formatSupabaseAuthError(error, 'Registration failed. Please try again.'));
    }

    clearEmailLockout(cleanEmail);
    logAuthAttempt({ method: 'signup', outcome: 'success', identifier: cleanEmail });
    setAuthLogs(getSessionAuthLogs());

    if (data.session && data.user) {
      applySupabaseSessionUser(data.user);
      return { requiresEmailConfirmation: false, email: cleanEmail };
    }

    return { requiresEmailConfirmation: true, email: cleanEmail };
  };

  const sendPasswordResetEmail = async (email: string): Promise<void> => {
    const cleanEmail = sanitizeInput(email, 254).toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }

    if (!supabase) {
      throw new Error(SUPABASE_NOT_CONFIGURED_MESSAGE);
    }

    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
    });

    if (error) {
      throw new Error(
        formatSupabaseAuthError(error, 'Unable to dispatch password reset email right now.')
      );
    }

    logAuthAttempt({
      method: 'password_reset',
      outcome: 'success',
      identifier: cleanEmail,
      reason: 'supabase_reset_email_sent',
    });
    setAuthLogs(getSessionAuthLogs());
  };

  const updateRecoveredPassword = async (newPassword: string): Promise<void> => {
    if (!newPassword || newPassword.length < 8) {
      throw new Error('New password must be at least 8 characters.');
    }

    if (!supabase) {
      throw new Error(SUPABASE_NOT_CONFIGURED_MESSAGE);
    }

    const { data, error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (error) {
      throw new Error(
        formatSupabaseAuthError(error, 'Unable to update password. Please request a fresh link.')
      );
    }

    if (data.user) {
      applySupabaseSessionUser(data.user);
      clearEmailLockout(data.user.email || '');
      logAuthAttempt({
        method: 'password_reset',
        outcome: 'success',
        identifier: data.user.email || '',
        reason: 'password_updated',
      });
      setAuthLogs(getSessionAuthLogs());
    }

    setIsPasswordRecovery(false);
    if (typeof window !== 'undefined' && window.location.hash.includes('type=recovery')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };

  const cancelPasswordRecovery = () => {
    setIsPasswordRecovery(false);
    if (typeof window !== 'undefined' && window.location.hash.includes('type=recovery')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };

  const signInAsGuest = (customName?: string) => {
    const cleanName = sanitizeInput(customName || '', 60) || 'Guest Stylist';
    const guestId = 'guest_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);
    const guest: GuestUser = {
      uid: guestId,
      email: 'guest@personagroom.local',
      displayName: cleanName,
      isGuest: true,
    };

    safeStorageSet(GUEST_STORAGE_KEY, JSON.stringify(guest));

    const profile = buildDefaultProfile(guest.uid, guest.email, guest.displayName);
    safeStorageSet(`${PROFILE_STORAGE_PREFIX}${guest.uid}`, JSON.stringify(profile));

    setUser(null);
    setIsPasswordRecovery(false);
    setGuestUser(guest);
    setUserProfile(profile);

    logAuthAttempt({ method: 'guest', outcome: 'success', identifier: cleanName });
    setAuthLogs(getSessionAuthLogs());
  };

  const signOut = async () => {
    setUser(null);
    setGuestUser(null);
    setUserProfile(null);
    setIsPasswordRecovery(false);
    safeStorageRemove(GUEST_STORAGE_KEY);
    if (supabase) {
      try {
        await supabase.auth.signOut();
      } catch {
        // Ignore network errors on sign out
      }
    }
  };

  const syncProfilePreferences = async (prefs: {
    preferredGender?: Gender;
    ageGroup?: AgeGroup;
    stylePreference?: StylePreference;
    language?: Language;
    theme?: Theme;
  }) => {
    const activeUid = user?.uid || guestUser?.uid;
    if (!activeUid) return;

    const updated: Partial<UserProfile> = {
      ...(userProfile || {}),
      ...prefs,
      uid: activeUid,
      updatedAt: new Date().toISOString(),
    };
    safeStorageSet(`${PROFILE_STORAGE_PREFIX}${activeUid}`, JSON.stringify(updated));
    setUserProfile(updated);

    if (supabase && user) {
      try {
        await supabase.auth.updateUser({
          data: {
            studio_prefs: {
              preferredGender: updated.preferredGender,
              ageGroup: updated.ageGroup,
              stylePreference: updated.stylePreference,
              language: updated.language,
              theme: updated.theme,
            },
          },
        });
      } catch {
        // Non-blocking background sync
      }
    }
  };

  const currentUser: AuthUser | null = user || guestUser;
  const isAuthenticated = Boolean(currentUser);

  return (
    <AuthContext.Provider
      value={{
        user,
        guestUser,
        currentUser,
        isAuthenticated,
        loading,
        supabaseConfigured,
        isPasswordRecovery,
        userProfile,
        authLogs,
        getLockoutStateForEmail,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendPasswordResetEmail,
        updateRecoveredPassword,
        cancelPasswordRecovery,
        signInAsGuest,
        signOut,
        syncProfilePreferences,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
