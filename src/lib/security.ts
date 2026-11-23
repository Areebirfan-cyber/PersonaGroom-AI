/**
 * Security, Sanitization, Password Hashing & Safe Storage Utilities for PersonaGroomAI
 * Blocks XSS, caps prompt inputs, protects credentials with Web Crypto salted SHA-256,
 * and ensures all browser storage access is exception-safe.
 */

export const MAX_CHAT_MESSAGE_LENGTH = 1500;
const LOCAL_AUTH_VAULT_KEY = 'pg_local_auth_vault_v1';

export interface LocalVaultCredential {
  emailNormalized: string;
  displayName: string;
  saltHex: string;
  passwordHashHex: string;
  updatedAt: string;
}

export interface PasswordStrengthResult {
  valid: boolean;
  score: number; // 0 to 4
  label: 'Weak' | 'Fair' | 'Good' | 'Strong';
  checks: {
    length: boolean;
    upper: boolean;
    lower: boolean;
    number: boolean;
  };
}

export function sanitizeInput(
  input: string | null | undefined,
  maxLength: number = MAX_CHAT_MESSAGE_LENGTH
): string {
  if (!input) return '';

  // Strip ASCII control chars & Unicode bidi override chars, trim, and cap length
  return String(input)
    .replace(/[\u0000-\u0008\u000B-\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Validates external URLs to allow only http/https protocols and block javascript:/data: payloads.
 */
export function safeExternalUrl(rawUrl: string | null | undefined): string {
  const cleaned = String(rawUrl || '').trim();
  if (!cleaned) return '#';
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Reject malformed or dangerous URL schemes
  }
  return '#';
}

/**
 * Decodes sanitized text safely for display inside React text nodes without executing HTML
 */
export function unescapeForDisplay(input: string | null | undefined): string {
  if (!input) return '';
  return String(input)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'");
}

/**
 * Safely reads environment variables without ever logging secrets to console
 */
export function safeGetEnv(key: string, fallback: string = ''): string {
  try {
    const val = (import.meta as any).env?.[key];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  } catch {
    // ignore
  }
  return fallback;
}

// ==========================================
// Exception-Safe Local & Session Storage
// ==========================================

export function safeStorageGet(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeStorageSet(key: string, value: string): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function safeStorageRemove(key: string): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function safeSessionGet(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSessionSet(key: string, value: string): boolean {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return false;
    window.sessionStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function safeSessionRemove(key: string): boolean {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return false;
    window.sessionStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

// ==========================================
// Password Strength & Web Crypto Salted SHA-256
// ==========================================

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const val = String(password || '');
  const checks = {
    length: val.length >= 8,
    upper: /[A-Z]/.test(val),
    lower: /[a-z]/.test(val),
    number: /[0-9]/.test(val),
  };
  const score = [checks.length, checks.upper, checks.lower, checks.number].filter(Boolean).length;
  const valid = checks.length && checks.upper && checks.lower && checks.number;
  const label: PasswordStrengthResult['label'] =
    score <= 1 ? 'Weak' : score === 2 ? 'Fair' : score === 3 ? 'Good' : 'Strong';
  return { valid, score, label, checks };
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateRandomSalt(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

export async function hashPasswordWithSalt(password: string, saltHex: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Secure Web Crypto hashing is unavailable in this browser.');
  }
  const encoder = new TextEncoder();
  const payload = encoder.encode(`${saltHex}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', payload);
  return bytesToHex(new Uint8Array(digest));
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function readLocalVaultMap(): Record<string, LocalVaultCredential> {
  try {
    const raw = safeStorageGet(LOCAL_AUTH_VAULT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalVaultMap(map: Record<string, LocalVaultCredential>): boolean {
  try {
    return safeStorageSet(LOCAL_AUTH_VAULT_KEY, JSON.stringify(map));
  } catch {
    return false;
  }
}

export function hasLocalVaultAccount(email: string): boolean {
  const norm = sanitizeInput(email, 254).toLowerCase();
  if (!norm) return false;
  const vault = readLocalVaultMap();
  return Boolean(vault[norm]);
}

export async function saveLocalVaultAccount(
  email: string,
  password: string,
  displayName?: string
): Promise<LocalVaultCredential> {
  const norm = sanitizeInput(email, 254).toLowerCase();
  const cleanName = sanitizeInput(displayName || '', 80) || 'Pakistani Fashion Enthusiast';
  const saltHex = generateRandomSalt();
  const passwordHashHex = await hashPasswordWithSalt(password, saltHex);

  const record: LocalVaultCredential = {
    emailNormalized: norm,
    displayName: cleanName,
    saltHex,
    passwordHashHex,
    updatedAt: new Date().toISOString(),
  };

  const vault = readLocalVaultMap();
  vault[norm] = record;
  writeLocalVaultMap(vault);
  return record;
}

export async function verifyLocalVaultAccount(
  email: string,
  password: string
): Promise<LocalVaultCredential | null> {
  const norm = sanitizeInput(email, 254).toLowerCase();
  if (!norm || !password) return null;
  const vault = readLocalVaultMap();
  const record = vault[norm];
  if (!record || !record.saltHex || !record.passwordHashHex) return null;

  const computedHash = await hashPasswordWithSalt(password, record.saltHex);
  if (!constantTimeHexEqual(computedHash, record.passwordHashHex)) {
    return null;
  }
  return record;
}

export async function updateLocalVaultPassword(
  email: string,
  newPassword: string
): Promise<LocalVaultCredential> {
  const norm = sanitizeInput(email, 254).toLowerCase();
  const vault = readLocalVaultMap();
  const existing = vault[norm];
  const saltHex = generateRandomSalt();
  const passwordHashHex = await hashPasswordWithSalt(newPassword, saltHex);

  const updated: LocalVaultCredential = {
    emailNormalized: norm,
    displayName: existing?.displayName || 'Pakistani Fashion Enthusiast',
    saltHex,
    passwordHashHex,
    updatedAt: new Date().toISOString(),
  };
  vault[norm] = updated;
  writeLocalVaultMap(vault);
  return updated;
}
