import { safeSessionGet, safeSessionSet, safeSessionRemove, sanitizeInput } from '../lib/security';

export type AuthEventMethod = 'email' | 'google' | 'guest' | 'signup' | 'password_reset';
export type AuthEventOutcome = 'success' | 'failure' | 'lockout_triggered' | 'lockout_blocked';

export interface AuthLogEntry {
  id: string;
  timestamp: string;
  timestampMs: number;
  method: AuthEventMethod;
  outcome: AuthEventOutcome;
  identifierMasked: string;
  reason?: string;
}

export interface BruteForceLockoutState {
  failedAttempts: number;
  maxAttempts: number;
  lockoutUntil: number;
  isLockedOut: boolean;
  remainingSeconds: number;
}

export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 15_000;

const SESSION_LOGS_KEY = 'pg_auth_session_logs_v1';
const SESSION_LOCKOUT_MAP_KEY = 'pg_auth_lockout_by_email_v1';
const MAX_SESSION_LOG_ENTRIES = 50;

type EmailLockoutRecord = { failedAttempts: number; lockoutUntil: number };

let inMemoryAuthLogs: AuthLogEntry[] | null = null;
let inMemoryLockoutMap: Record<string, EmailLockoutRecord> | null = null;

function maskIdentifier(raw?: string | null): string {
  const clean = sanitizeInput(raw || '', 254).toLowerCase();
  if (!clean) return 'unknown';
  const atIdx = clean.indexOf('@');
  if (atIdx > 0) {
    const local = clean.slice(0, atIdx);
    const domain = clean.slice(atIdx + 1);
    const prefix = local.slice(0, Math.min(2, local.length));
    return `${prefix}***@${domain}`;
  }
  return clean.length <= 3 ? '***' : `${clean.slice(0, 2)}***`;
}

function normalizeEmailKey(email?: string | null): string {
  return sanitizeInput(email || '', 254).toLowerCase() || '_default';
}

function hydrateLogsFromSession(): AuthLogEntry[] {
  if (inMemoryAuthLogs !== null) return inMemoryAuthLogs;
  try {
    const raw = safeSessionGet(SESSION_LOGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        inMemoryAuthLogs = parsed.slice(-MAX_SESSION_LOG_ENTRIES);
        return inMemoryAuthLogs;
      }
    }
  } catch {
    // ignore malformed session log storage
  }
  inMemoryAuthLogs = [];
  return inMemoryAuthLogs;
}

function persistLogs(logs: AuthLogEntry[]): void {
  inMemoryAuthLogs = logs.slice(-MAX_SESSION_LOG_ENTRIES);
  try {
    safeSessionSet(SESSION_LOGS_KEY, JSON.stringify(inMemoryAuthLogs));
  } catch {
    // ignore storage quota failure
  }
}

function hydrateLockoutMapFromSession(): Record<string, EmailLockoutRecord> {
  if (inMemoryLockoutMap !== null) return inMemoryLockoutMap;
  try {
    const raw = safeSessionGet(SESSION_LOCKOUT_MAP_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const cleanMap: Record<string, EmailLockoutRecord> = {};
        for (const [key, val] of Object.entries(parsed)) {
          const rec = val as EmailLockoutRecord;
          cleanMap[key] = {
            failedAttempts: Math.max(0, Number(rec?.failedAttempts) || 0),
            lockoutUntil: Math.max(0, Number(rec?.lockoutUntil) || 0),
          };
        }
        inMemoryLockoutMap = cleanMap;
        return inMemoryLockoutMap;
      }
    }
  } catch {
    // ignore malformed session lockout storage
  }
  inMemoryLockoutMap = {};
  return inMemoryLockoutMap;
}

function persistLockoutMap(map: Record<string, EmailLockoutRecord>): void {
  inMemoryLockoutMap = map;
  try {
    if (Object.keys(map).length === 0) {
      safeSessionRemove(SESSION_LOCKOUT_MAP_KEY);
    } else {
      safeSessionSet(SESSION_LOCKOUT_MAP_KEY, JSON.stringify(map));
    }
  } catch {
    // ignore storage error
  }
}

function buildLockoutSnapshot(
  emailKey: string,
  map: Record<string, EmailLockoutRecord>
): BruteForceLockoutState {
  const now = Date.now();
  const raw = map[emailKey] || { failedAttempts: 0, lockoutUntil: 0 };

  if (raw.lockoutUntil > 0 && now >= raw.lockoutUntil) {
    const nextMap = { ...map };
    delete nextMap[emailKey];
    persistLockoutMap(nextMap);
    return {
      failedAttempts: 0,
      maxAttempts: MAX_FAILED_LOGIN_ATTEMPTS,
      lockoutUntil: 0,
      isLockedOut: false,
      remainingSeconds: 0,
    };
  }

  const remainingSeconds = raw.lockoutUntil > now ? Math.ceil((raw.lockoutUntil - now) / 1000) : 0;
  return {
    failedAttempts: raw.failedAttempts,
    maxAttempts: MAX_FAILED_LOGIN_ATTEMPTS,
    lockoutUntil: raw.lockoutUntil,
    isLockedOut: remainingSeconds > 0,
    remainingSeconds,
  };
}

export function getEmailLockoutState(email?: string | null): BruteForceLockoutState {
  const emailKey = normalizeEmailKey(email);
  const map = hydrateLockoutMapFromSession();
  return buildLockoutSnapshot(emailKey, map);
}

export function getBruteForceLockoutState(): BruteForceLockoutState {
  const map = hydrateLockoutMapFromSession();
  const keys = Object.keys(map);
  if (keys.length === 0) {
    return {
      failedAttempts: 0,
      maxAttempts: MAX_FAILED_LOGIN_ATTEMPTS,
      lockoutUntil: 0,
      isLockedOut: false,
      remainingSeconds: 0,
    };
  }
  const latestKey = keys.sort(
    (a, b) => (map[b]?.lockoutUntil || 0) - (map[a]?.lockoutUntil || 0)
  )[0];
  return buildLockoutSnapshot(latestKey, map);
}

export function getSessionAuthLogs(): AuthLogEntry[] {
  return [...hydrateLogsFromSession()];
}

export function clearEmailLockout(email?: string | null): BruteForceLockoutState {
  const emailKey = normalizeEmailKey(email);
  const nextMap = { ...hydrateLockoutMapFromSession() };
  delete nextMap[emailKey];
  persistLockoutMap(nextMap);
  return {
    failedAttempts: 0,
    maxAttempts: MAX_FAILED_LOGIN_ATTEMPTS,
    lockoutUntil: 0,
    isLockedOut: false,
    remainingSeconds: 0,
  };
}

export function clearBruteForceLockout(): BruteForceLockoutState {
  persistLockoutMap({});
  return {
    failedAttempts: 0,
    maxAttempts: MAX_FAILED_LOGIN_ATTEMPTS,
    lockoutUntil: 0,
    isLockedOut: false,
    remainingSeconds: 0,
  };
}

export function logAuthAttempt(params: {
  method: AuthEventMethod;
  outcome: AuthEventOutcome;
  identifier?: string | null;
  reason?: string;
}): { entry: AuthLogEntry; lockoutState: BruteForceLockoutState } {
  const nowMs = Date.now();
  const emailKey = normalizeEmailKey(params.identifier);
  const entry: AuthLogEntry = {
    id: `authlog_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date(nowMs).toISOString(),
    timestampMs: nowMs,
    method: params.method,
    outcome: params.outcome,
    identifierMasked: maskIdentifier(params.identifier),
    ...(params.reason ? { reason: sanitizeInput(params.reason, 80) } : {}),
  };

  const logs = [...hydrateLogsFromSession(), entry];
  const nextMap = { ...hydrateLockoutMapFromSession() };
  let currentLock = nextMap[emailKey] || { failedAttempts: 0, lockoutUntil: 0 };

  if (currentLock.lockoutUntil > 0 && nowMs >= currentLock.lockoutUntil) {
    currentLock = { failedAttempts: 0, lockoutUntil: 0 };
  }

  if (
    params.outcome === 'success' &&
    (params.method === 'email' || params.method === 'google' || params.method === 'password_reset')
  ) {
    delete nextMap[emailKey];
    persistLogs(logs);
    persistLockoutMap(nextMap);
    return {
      entry,
      lockoutState: {
        failedAttempts: 0,
        maxAttempts: MAX_FAILED_LOGIN_ATTEMPTS,
        lockoutUntil: 0,
        isLockedOut: false,
        remainingSeconds: 0,
      },
    };
  }

  if (params.outcome === 'failure' && params.method === 'email') {
    const nextFailed = currentLock.failedAttempts + 1;
    if (nextFailed >= MAX_FAILED_LOGIN_ATTEMPTS) {
      const lockoutUntil = nowMs + LOCKOUT_DURATION_MS;
      currentLock = { failedAttempts: nextFailed, lockoutUntil };
      logs.push({
        id: `authlog_${nowMs}_lock`,
        timestamp: new Date(nowMs).toISOString(),
        timestampMs: nowMs,
        method: 'email',
        outcome: 'lockout_triggered',
        identifierMasked: entry.identifierMasked,
        reason: 'max_failed_attempts_exceeded_15s',
      });
    } else {
      currentLock = { failedAttempts: nextFailed, lockoutUntil: 0 };
    }
    nextMap[emailKey] = currentLock;
  }

  persistLogs(logs);
  persistLockoutMap(nextMap);

  return {
    entry,
    lockoutState: buildLockoutSnapshot(emailKey, nextMap),
  };
}
