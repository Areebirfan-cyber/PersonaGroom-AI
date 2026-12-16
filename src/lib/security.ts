/**
 * Security, Sanitization, Password Strength & Safe Storage Utilities for PersonaGroomAI
 * Blocks XSS, caps prompt inputs, and ensures all browser storage access is exception-safe.
 */

export const MAX_CHAT_MESSAGE_LENGTH = 1500;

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

  // Strip script/style blocks, HTML tags, dangerous URI/event vectors, control chars & bidi overrides
  return String(input)
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .replace(/\b(?:javascript|vbscript)\s*:/gi, '')
    .replace(/\bdata\s*:\s*text\/html/gi, '')
    .replace(/\bon[a-z]+\s*=/gi, '')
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
// Password Strength Evaluation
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
