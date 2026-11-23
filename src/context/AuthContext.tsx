import React, { createContext, useContext, useState } from 'react';
import {
  safeStorageGet,
  safeStorageRemove,
  safeStorageSet,
  sanitizeInput,
  saveLocalVaultAccount,
  updateLocalVaultPassword,
} from '../lib/security';
import {
  AuthLogEntry,
  getSessionAuthLogs,
  logAuthAttempt,
} from '../services/authLogger';
import { Gender, AgeGroup, StylePreference, Language, Theme } from '../types';

export interface LocalUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  isGuest?: false;
}

export interface GuestUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  isGuest: true;
}

export type AuthUser = LocalUser | GuestUser;

export interface LocalUserProfile {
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

interface AuthContextType {
  user: LocalUser | null;
  guestUser: GuestUser | null;
  currentUser: AuthUser | null;
  isAuthenticated: boolean;
  loading: boolean;
  userProfile: Partial<LocalUserProfile> | null;
  authLogs: AuthLogEntry[];
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, pass: string) => Promise<void>;
  signUpWithEmail: (email: string, pass: string, name?: string) => Promise<void>;
  resetLocalPassword: (email: string, newPassword: string) => Promise<void>;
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

const AuthContext = createContext<AuthContextType>({
  user: null,
  guestUser: null,
  currentUser: null,
  isAuthenticated: false,
  loading: false,
  userProfile: null,
  authLogs: [],
  signInWithGoogle: async () => {},
  signInWithEmail: async () => {},
  signUpWithEmail: async () => {},
  resetLocalPassword: async () => {},
  signInAsGuest: () => {},
  signOut: async () => {},
  syncProfilePreferences: async () => {},
});

const ACTIVE_USER_STORAGE_KEY = 'pg_local_session_user_v1';
const GUEST_STORAGE_KEY = 'pg_guest_session_user';
const PROFILE_STORAGE_PREFIX = 'pg_user_profile_';

function buildLocalUserId(emailNormalized: string): string {
  let hash = 0;
  for (let i = 0; i < emailNormalized.length; i++) {
    hash = (hash * 31 + emailNormalized.charCodeAt(i)) >>> 0;
  }
  return `local_${hash.toString(36)}`;
}

function readStoredLocalUser(): LocalUser | null {
  try {
    const saved = safeStorageGet(ACTIVE_USER_STORAGE_KEY);
    if (!saved) return null;
    const parsed = JSON.parse(saved);
    if (parsed && typeof parsed.uid === 'string' && typeof parsed.email === 'string') {
      return {
        uid: parsed.uid,
        email: parsed.email,
        displayName: parsed.displayName || 'Studio Member',
      };
    }
  } catch {
    // ignore malformed session
  }
  return null;
}

function readStoredGuestUser(): GuestUser | null {
  try {
    const saved = safeStorageGet(GUEST_STORAGE_KEY);
    if (!saved) return null;
    const parsed = JSON.parse(saved);
    if (parsed && typeof parsed.uid === 'string') {
      return {
        uid: parsed.uid,
        email: parsed.email || 'guest@personagroom.local',
        displayName: parsed.displayName || 'Guest Stylist',
        isGuest: true,
      };
    }
  } catch {
    // ignore malformed session
  }
  return null;
}

function buildDefaultProfile(uid: string, email: string, displayName: string): LocalUserProfile {
  try {
    const existingRaw = safeStorageGet(`${PROFILE_STORAGE_PREFIX}${uid}`);
    if (existingRaw) {
      const existing = JSON.parse(existingRaw);
      if (existing && typeof existing === 'object') {
        return {
          uid,
          email: existing.email || email,
          displayName: existing.displayName || displayName,
          preferredGender: existing.preferredGender || (safeStorageGet('persona_gender_v2') as Gender) || 'auto',
          ageGroup: existing.ageGroup || (safeStorageGet('persona_age_v2') as AgeGroup) || 'auto',
          stylePreference:
            existing.stylePreference || (safeStorageGet('persona_style_preference') as StylePreference) || 'traditional',
          language: existing.language || (safeStorageGet('persona_lang') as Language) || 'roman',
          theme: existing.theme || (safeStorageGet('persona_theme') as Theme) || 'dark',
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
    preferredGender: (safeStorageGet('persona_gender_v2') as Gender) || 'auto',
    ageGroup: (safeStorageGet('persona_age_v2') as AgeGroup) || 'auto',
    stylePreference: (safeStorageGet('persona_style_preference') as StylePreference) || 'traditional',
    language: (safeStorageGet('persona_lang') as Language) || 'roman',
    theme: (safeStorageGet('persona_theme') as Theme) || 'dark',
    updatedAt: new Date().toISOString(),
  };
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

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<LocalUser | null>(() => readStoredLocalUser());
  const [guestUser, setGuestUser] = useState<GuestUser | null>(() =>
    readStoredLocalUser() ? null : readStoredGuestUser()
  );
  const [userProfile, setUserProfile] = useState<Partial<LocalUserProfile> | null>(() => {
    const active = readStoredLocalUser() || readStoredGuestUser();
    return active ? buildDefaultProfile(active.uid, active.email, active.displayName) : null;
  });
  const [authLogs, setAuthLogs] = useState<AuthLogEntry[]>(() => getSessionAuthLogs());

  const activateRegisteredSession = (emailNormalized: string, displayName: string) => {
    const localUser: LocalUser = {
      uid: buildLocalUserId(emailNormalized),
      email: emailNormalized,
      displayName: displayName || deriveNameFromEmail(emailNormalized),
    };
    safeStorageRemove(GUEST_STORAGE_KEY);
    safeStorageSet(ACTIVE_USER_STORAGE_KEY, JSON.stringify(localUser));

    const profile = buildDefaultProfile(localUser.uid, localUser.email, localUser.displayName);
    safeStorageSet(`${PROFILE_STORAGE_PREFIX}${localUser.uid}`, JSON.stringify(profile));

    setGuestUser(null);
    setUser(localUser);
    setUserProfile(profile);
  };

  const signInWithGoogle = async () => {
    const googleEmail = 'google.stylist@personagroom.local';
    const googleName = 'Google Stylist';
    activateRegisteredSession(googleEmail, googleName);
    logAuthAttempt({ method: 'google', outcome: 'success', identifier: googleEmail });
    setAuthLogs(getSessionAuthLogs());
  };

  const signInWithEmail = async (email: string, pass: string) => {
    const cleanEmail = sanitizeInput(email, 254).toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    if (!pass || pass.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }

    // Read any saved display name from local vault if previously registered
    let savedDisplayName = '';
    try {
      const vaultRaw = safeStorageGet('pg_local_auth_vault_v1');
      if (vaultRaw) {
        const vault = JSON.parse(vaultRaw);
        savedDisplayName = vault?.[cleanEmail]?.displayName || '';
      }
    } catch {
      // ignore parse errors
    }

    // Ensure salted SHA-256 credential record exists without storing plaintext
    if (!savedDisplayName) {
      savedDisplayName = deriveNameFromEmail(cleanEmail);
      await saveLocalVaultAccount(cleanEmail, pass, savedDisplayName).catch(() => null);
    }

    activateRegisteredSession(cleanEmail, savedDisplayName);
    logAuthAttempt({ method: 'email', outcome: 'success', identifier: cleanEmail });
    setAuthLogs(getSessionAuthLogs());
  };

  const signUpWithEmail = async (email: string, pass: string, name?: string) => {
    const cleanEmail = sanitizeInput(email, 254).toLowerCase();
    const cleanName = sanitizeInput(name || '', 80) || deriveNameFromEmail(cleanEmail);

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    if (!pass || pass.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }

    await saveLocalVaultAccount(cleanEmail, pass, cleanName).catch(() => null);
    activateRegisteredSession(cleanEmail, cleanName);
    logAuthAttempt({ method: 'signup', outcome: 'success', identifier: cleanEmail });
    setAuthLogs(getSessionAuthLogs());
  };

  const resetLocalPassword = async (email: string, newPassword: string) => {
    const cleanEmail = sanitizeInput(email, 254).toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    if (!newPassword || newPassword.length < 6) {
      throw new Error('New password must be at least 6 characters.');
    }

    await updateLocalVaultPassword(cleanEmail, newPassword).catch(() => null);
    logAuthAttempt({ method: 'password_reset', outcome: 'success', identifier: cleanEmail });
    setAuthLogs(getSessionAuthLogs());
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

    safeStorageRemove(ACTIVE_USER_STORAGE_KEY);
    safeStorageSet(GUEST_STORAGE_KEY, JSON.stringify(guest));

    const profile = buildDefaultProfile(guest.uid, guest.email, guest.displayName);
    safeStorageSet(`${PROFILE_STORAGE_PREFIX}${guest.uid}`, JSON.stringify(profile));

    setUser(null);
    setGuestUser(guest);
    setUserProfile(profile);

    logAuthAttempt({ method: 'guest', outcome: 'success', identifier: cleanName });
    setAuthLogs(getSessionAuthLogs());
  };

  const signOut = async () => {
    setUser(null);
    setGuestUser(null);
    setUserProfile(null);
    safeStorageRemove(ACTIVE_USER_STORAGE_KEY);
    safeStorageRemove(GUEST_STORAGE_KEY);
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

    const updated: Partial<LocalUserProfile> = {
      ...(userProfile || {}),
      ...prefs,
      uid: activeUid,
      updatedAt: new Date().toISOString(),
    };
    safeStorageSet(`${PROFILE_STORAGE_PREFIX}${activeUid}`, JSON.stringify(updated));
    setUserProfile(updated);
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
        loading: false,
        userProfile,
        authLogs,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resetLocalPassword,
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
