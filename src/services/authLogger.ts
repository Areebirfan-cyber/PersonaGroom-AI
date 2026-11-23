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
export const LOCKOUT_DURATION_MS = 60_000;

const SESSION_LOGS_KEY = 'pg_auth_session_logs_v1';
const SESSION_LOCKOUT_KEY = 'pg_auth_lockout_state_v1';
const MAX_SESSION_LOG_ENTRIES = 50;

// In-memory session store (mirrored safely to sessionStorage so refresh within the same tab retains protection)
let inMemoryAuthLogs: AuthLogEntry[] | null = null;
let inMemoryLockout: { failedAttempts: number; lockoutUntil: number } | null = null;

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

function hydrateLockoutFromSession(): { failedAttempts: number; lockoutUntil: number } {
  if (inMemoryLockout !== null) return inMemoryLockout;
  try {
    const raw = safeSessionGet(SESSION_LOCKOUT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      inMemoryLockout = {
        failedAttempts: Math.max(0, Number(parsed?.failedAttempts) || 0),
        lockoutUntil: Math.max(0, Number(parsed?.lockoutUntil) || 0),
      };
      return inMemoryLockout;
    }
  } catch {
    // ignore malformed session lockout storage
  }
  inMemoryLockout = { failedAttempts: 0, lockoutUntil: 0 };
  return inMemoryLockout;
}

function persistLockout(state: { failedAttempts: number; lockoutUntil: number }): void {
  inMemoryLockout = state;
  try {
    if (state.failedAttempts === 0 && state.lockoutUntil === 0) {
      safeSessionRemove(SESSION_LOCKOUT_KEY);
    } else {
      safeSessionSet(SESSION_LOCKOUT_KEY, JSON.stringify(state));
    }
  } catch {
    // ignore storage error
  }
}

function buildLockoutSnapshot(raw: { failedAttempts: number; lockoutUntil: number }): BruteForceLockoutState {
  const now = Date.now();
  if (raw.lockoutUntil > 0 && now >= raw.lockoutUntil) {
    const reset = { failedAttempts: 0, lockoutUntil: 0 };
    persistLockout(reset);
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

export function getBruteForceLockoutState(): BruteForceLockoutState {
  const raw = hydrateLockoutFromSession();
  return buildLockoutSnapshot(raw);
}

export function getSessionAuthLogs(): AuthLogEntry[] {
  return [...hydrateLogsFromSession()];
}

export function clearBruteForceLockout(): BruteForceLockoutState {
  const reset = { failedAttempts: 0, lockoutUntil: 0 };
  persistLockout(reset);
  return buildLockoutSnapshot(reset);
}

export function logAuthAttempt(params: {
  method: AuthEventMethod;
  outcome: AuthEventOutcome;
  identifier?: string | null;
  reason?: string;
}): { entry: AuthLogEntry; lockoutState: BruteForceLockoutState } {
  const nowMs = Date.now();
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

  // Update brute-force protection state based on structured auth events
  let currentLock = hydrateLockoutFromSession();
  // Expire elapsed lockout before evaluating new attempt
  if (currentLock.lockoutUntil > 0 && nowMs >= currentLock.lockoutUntil) {
    currentLock = { failedAttempts: 0, lockoutUntil: 0 };
  }

  if (params.outcome === 'success' && (params.method === 'email' || params.method === 'google')) {
    currentLock = { failedAttempts: 0, lockoutUntil: 0 };
  } else if (params.outcome === 'failure' && params.method === 'email') {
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
        reason: 'max_failed_attempts_exceeded_60s',
      });
    } else {
      currentLock = { failedAttempts: nextFailed, lockoutUntil: 0 };
    }
  }

  persistLogs(logs);
  persistLockout(currentLock);

  return {
    entry,
    lockoutState: buildLockoutSnapshot(currentLock),
  };
}
