import { LiveCameraOutfitAnalysis, StylingAdvice } from '../types';

export type FailoverTier = 'primary' | 'backup_gemini' | 'secondary_provider';

export interface FailoverCallOptions {
  onStatusChange?: (status: string) => void;
  timeoutMs?: number;
}

const FAILOVER_SEQUENCE: FailoverTier[] = [
  'primary',
  'backup_gemini',
  'secondary_provider',
];

// Randomized exponential jitter schedule (~800ms, ~2000ms, ~3500ms) for high-traffic resilience
const JITTER_BASE_WINDOWS_MS = [
  { min: 650, span: 300 },   // ~800ms
  { min: 1750, span: 500 },  // ~2000ms
  { min: 3150, span: 700 },  // ~3500ms
];

const RETRYABLE_HTTP_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

function isSilentRetryableError(status: number, message: string): boolean {
  if (RETRYABLE_HTTP_STATUSES.has(status)) return true;
  const lower = (message || '').toLowerCase();
  return (
    lower.includes('429') ||
    lower.includes('503') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('resource_exhausted') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('temporarily') ||
    lower.includes('unavailable')
  );
}

async function waitWithExponentialJitter(attemptIndex: number): Promise<void> {
  const win = JITTER_BASE_WINDOWS_MS[Math.min(attemptIndex, JITTER_BASE_WINDOWS_MS.length - 1)];
  const delayMs = win.min + Math.floor(Math.random() * win.span);
  await new Promise((resolve) => window.setTimeout(resolve, delayMs));
}

async function fetchJsonWithTimeout<T>(
  url: string,
  body: Record<string, any>,
  timeoutMs = 25000
): Promise<{ ok: boolean; status: number; data: T }> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = (await response.json().catch(() => ({}))) as T;
    return { ok: response.ok, status: response.status, data };
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Silent 3-Step Chat Consultation Failover with Exponential Jitter & 25s AbortController Timeout:
 * 1) Primary model tier (server-side)
 * 2) Backup Gemini Flash-Lite tier on 429/503/quota/timeout (~800ms jitter)
 * 3) Secondary free providers (~2000ms jitter) using exact PersonaGroomAI instructions
 * Never emits model names, fallback notifications, or raw stack traces.
 */
export async function executeConsultWithFailover(
  payload: Record<string, any>,
  options?: FailoverCallOptions
): Promise<StylingAdvice> {
  const timeoutMs = options?.timeoutMs ?? 25000;

  for (let i = 0; i < FAILOVER_SEQUENCE.length; i++) {
    const attemptTier = FAILOVER_SEQUENCE[i];
    try {
      const { ok, status, data } = await fetchJsonWithTimeout<any>(
        '/api/agent/consult',
        { ...payload, attemptTier },
        timeoutMs
      );

      if (ok && data && data.intro) {
        return data as StylingAdvice;
      }

      if (status === 400) {
        const err: any = new Error(data?.error || 'Please check your input and try again.');
        err.status = 400;
        throw err;
      }

      const rawErrMsg = String(data?.error || `HTTP ${status}`);
      if (i < FAILOVER_SEQUENCE.length - 1 && isSilentRetryableError(status, rawErrMsg)) {
        options?.onStatusChange?.('High studio demand — finalizing your look...');
        await waitWithExponentialJitter(i);
        continue;
      }
    } catch (err: any) {
      if (err?.status === 400) {
        throw err;
      }
      if (i < FAILOVER_SEQUENCE.length - 1) {
        options?.onStatusChange?.('High studio demand — finalizing your look...');
        await waitWithExponentialJitter(i);
        continue;
      }
    }
  }

  throw new Error('We are experiencing high demand right now. Please tap Consult to try again.');
}

/**
 * Silent 3-Step Multi-Turn Trends & Places Chat Failover (/api/agent/chat)
 * Includes 25-second timeout and randomized exponential jitter backoff.
 */
export async function executeChatWithFailover(
  payload: Record<string, any>,
  options?: FailoverCallOptions
): Promise<any> {
  const timeoutMs = options?.timeoutMs ?? 25000;

  for (let i = 0; i < FAILOVER_SEQUENCE.length; i++) {
    const attemptTier = FAILOVER_SEQUENCE[i];
    try {
      const { ok, status, data } = await fetchJsonWithTimeout<any>(
        '/api/agent/chat',
        { ...payload, attemptTier },
        timeoutMs
      );

      if (ok && data && data.reply) {
        return data;
      }

      if (status === 400) {
        const err: any = new Error(data?.error || 'Please refine your message and try again.');
        err.status = 400;
        throw err;
      }

      const rawErrMsg = String(data?.error || `HTTP ${status}`);
      if (i < FAILOVER_SEQUENCE.length - 1 && isSilentRetryableError(status, rawErrMsg)) {
        options?.onStatusChange?.('High studio demand — finalizing your look...');
        await waitWithExponentialJitter(i);
        continue;
      }
    } catch (err: any) {
      if (err?.status === 400) {
        throw err;
      }
      if (i < FAILOVER_SEQUENCE.length - 1) {
        options?.onStatusChange?.('High studio demand — finalizing your look...');
        await waitWithExponentialJitter(i);
        continue;
      }
    }
  }

  throw new Error('Our styling studio is momentarily busy. Please send your message again.');
}

/**
 * Silent Live Camera Analysis Failover (/api/agent/live-camera-analyze)
 */
export async function executeLiveCameraAnalysisWithFailover(
  payload: Record<string, any>
): Promise<LiveCameraOutfitAnalysis> {
  for (let i = 0; i < 2; i++) {
    try {
      const { ok, status, data } = await fetchJsonWithTimeout<any>(
        '/api/agent/live-camera-analyze',
        payload,
        25000
      );

      if (ok && data && data.summary) {
        return data as LiveCameraOutfitAnalysis;
      }

      if (status === 400) {
        const err: any = new Error(data?.error || 'Please upload a valid outfit photo.');
        err.status = 400;
        throw err;
      }

      if (i === 0 && isSilentRetryableError(status, String(data?.error || ''))) {
        await waitWithExponentialJitter(0);
        continue;
      }
    } catch (err: any) {
      if (err?.status === 400) throw err;
      if (i === 0) {
        await waitWithExponentialJitter(0);
        continue;
      }
    }
  }

  throw new Error('Unable to complete your outfit analysis right now. Please tap Retry.');
}
