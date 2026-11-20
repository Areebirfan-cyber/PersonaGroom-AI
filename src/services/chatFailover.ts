import { LiveCameraOutfitAnalysis, StylingAdvice } from '../types';

export type FailoverTier = 'primary' | 'backup_gemini' | 'secondary_provider';

const FAILOVER_SEQUENCE: FailoverTier[] = [
  'primary',
  'backup_gemini',
  'secondary_provider',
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

async function fetchJsonWithTimeout<T>(
  url: string,
  body: Record<string, any>,
  timeoutMs = 28000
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
 * Silent 3-Step Chat Consultation Failover:
 * 1) Primary Gemini model (server-side)
 * 2) Backup Gemini model on 429/503/quota/timeout
 * 3) Secondary free providers (Groq / OpenRouter) using exact PersonaGroomAI instructions
 * Never emits model names, fallback notifications, or status alerts.
 */
export async function executeConsultWithFailover(
  payload: Record<string, any>
): Promise<StylingAdvice> {
  for (let i = 0; i < FAILOVER_SEQUENCE.length; i++) {
    const attemptTier = FAILOVER_SEQUENCE[i];
    try {
      const { ok, status, data } = await fetchJsonWithTimeout<any>(
        '/api/agent/consult',
        { ...payload, attemptTier },
        32000
      );

      if (ok && data && data.intro) {
        return data as StylingAdvice;
      }

      // Immediately propagate genuine client validation errors (e.g., invalid/oversized image)
      if (status === 400) {
        const err: any = new Error(data?.error || 'Please check your input and try again.');
        err.status = 400;
        throw err;
      }

      const rawErrMsg = String(data?.error || `HTTP ${status}`);
      if (i < FAILOVER_SEQUENCE.length - 1 && isSilentRetryableError(status, rawErrMsg)) {
        continue;
      }
    } catch (err: any) {
      if (err?.status === 400) {
        throw err;
      }
      // Silently catch AbortError / timeout / network / retryable error and advance chain
      if (i < FAILOVER_SEQUENCE.length - 1) {
        continue;
      }
    }
  }

  throw new Error('We are experiencing high demand right now. Please tap Consult to try again.');
}

/**
 * Silent 3-Step Multi-Turn Trends & Places Chat Failover (/api/agent/chat)
 */
export async function executeChatWithFailover(
  payload: Record<string, any>
): Promise<any> {
  for (let i = 0; i < FAILOVER_SEQUENCE.length; i++) {
    const attemptTier = FAILOVER_SEQUENCE[i];
    try {
      const { ok, status, data } = await fetchJsonWithTimeout<any>(
        '/api/agent/chat',
        { ...payload, attemptTier },
        28000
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
        continue;
      }
    } catch (err: any) {
      if (err?.status === 400) {
        throw err;
      }
      if (i < FAILOVER_SEQUENCE.length - 1) {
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
        30000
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
        continue;
      }
    } catch (err: any) {
      if (err?.status === 400) throw err;
      if (i === 0) continue;
    }
  }

  throw new Error('Unable to complete your outfit analysis right now. Please tap Retry.');
}
