import { LiveCameraOutfitAnalysis, StylingAdvice } from '../types';
import { compressImageDataUrlForUpload } from '../lib/imageUpload';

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

export const FRIENDLY_OFFLINE_RETRY_MSG =
  'انٹرنیٹ چیک کر کے دوبارہ کوشش کریں | Check internet and tap Retry';

export function sanitizeFriendlyErrorMessage(raw?: unknown): string {
  const msg =
    typeof raw === 'string'
      ? raw.trim()
      : raw && typeof raw === 'object' && 'message' in (raw as any)
      ? String((raw as any).message || '').trim()
      : String(raw || '').trim();

  if (!msg) return FRIENDLY_OFFLINE_RETRY_MSG;

  const lower = msg.toLowerCase();
  const looksLikeRawJsonOrTech =
    msg.startsWith('{') ||
    msg.includes('{"error"') ||
    msg.includes('http 5') ||
    msg.includes('http 429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('unavailable') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('aborterror') ||
    lower.includes('timed out') ||
    lower.includes('timeout') ||
    lower.includes('503') ||
    lower.includes('502') ||
    lower.includes('500') ||
    lower.includes('429');

  return looksLikeRawJsonOrTech ? FRIENDLY_OFFLINE_RETRY_MSG : msg;
}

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
  timeoutMs = 45000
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

const inFlightFailoverRequests = new Map<string, Promise<any>>();

async function prepareCompressedPayload(payload: Record<string, any>): Promise<Record<string, any>> {
  const next = { ...payload };
  if (typeof next.image === 'string' && next.image.startsWith('data:image/')) {
    next.image = await compressImageDataUrlForUpload(next.image, 800, 0.78);
  }
  if (typeof next.base64Image === 'string' && next.base64Image.startsWith('data:image/')) {
    next.base64Image = await compressImageDataUrlForUpload(next.base64Image, 800, 0.78);
  }
  if (Array.isArray(next.images) && next.images.length > 0) {
    next.images = await Promise.all(
      next.images.map((img: any) =>
        typeof img === 'string' && img.startsWith('data:image/')
          ? compressImageDataUrlForUpload(img, 800, 0.78)
          : img
      )
    );
    if (!next.image && typeof next.images[0] === 'string') {
      next.image = next.images[0];
    }
  }
  return next;
}

function buildRequestDedupKey(endpoint: string, payload: Record<string, any>): string {
  const promptPart = String(payload.prompt || '').trim().slice(0, 300);
  const lastMsg = Array.isArray(payload.messages) && payload.messages.length > 0
    ? String(payload.messages[payload.messages.length - 1]?.text || '').trim().slice(0, 300)
    : '';
  const imgSig = typeof payload.image === 'string'
    ? `${payload.image.length}:${payload.image.slice(0, 32)}`
    : typeof payload.base64Image === 'string'
    ? `${payload.base64Image.length}:${payload.base64Image.slice(0, 32)}`
    : '';
  const imgsSig = Array.isArray(payload.images)
    ? payload.images.map((im: any) => `${String(im || '').length}`).join(',')
    : '';
  return `${endpoint}::${promptPart}::${lastMsg}::${payload.role || ''}::${payload.language || ''}::${imgSig}::${imgsSig}`;
}

/**
 * Silent 3-Step Chat Consultation Failover with Exponential Jitter & 25s AbortController Timeout:
 * 1) Primary model tier (server-side)
 * 2) Backup Gemini Flash-Lite tier on 429/503/timeout (~800ms jitter)
 * 3) Secondary free providers (~2000ms jitter) using exact PersonaGroomAI instructions
 * Never emits model names, fallback notifications, or raw stack traces.
 */
export async function executeConsultWithFailover(
  payload: Record<string, any>,
  options?: FailoverCallOptions
): Promise<StylingAdvice> {
  const compressedPayload = await prepareCompressedPayload(payload);
  const dedupKey = buildRequestDedupKey('/api/agent/consult', compressedPayload);
  const active = inFlightFailoverRequests.get(dedupKey);
  if (active) {
    return active as Promise<StylingAdvice>;
  }

  const runPromise = (async () => {
    const timeoutMs = options?.timeoutMs ?? 90000;
    let lastErrorMsg = FRIENDLY_OFFLINE_RETRY_MSG;
    let lastErrorDetail = '';

    for (let i = 0; i < FAILOVER_SEQUENCE.length; i++) {
      const attemptTier = FAILOVER_SEQUENCE[i];
      try {
        const { ok, status, data } = await fetchJsonWithTimeout<any>(
          '/api/agent/consult',
          { ...compressedPayload, attemptTier },
          timeoutMs
        );

        if (ok && data && data.intro) {
          return data as StylingAdvice;
        }

        const rawErrMsg = String(data?.error || `HTTP ${status}`);
        lastErrorMsg = sanitizeFriendlyErrorMessage(rawErrMsg);
        if (data?.errorDetail || rawErrMsg) {
          lastErrorDetail = String(data?.errorDetail || rawErrMsg).trim();
        }

        if (status === 400) {
          const err: any = new Error(sanitizeFriendlyErrorMessage(data?.error || 'Please check your input and try again.'));
          err.status = 400;
          err.errorDetail = lastErrorDetail;
          throw err;
        }

        if (i < FAILOVER_SEQUENCE.length - 1 && isSilentRetryableError(status, rawErrMsg)) {
          options?.onStatusChange?.('Retrying request...');
          await waitWithExponentialJitter(i);
          continue;
        }
      } catch (err: any) {
        if (err?.status === 400) {
          throw err;
        }
        if (err?.message) {
          lastErrorMsg = sanitizeFriendlyErrorMessage(err.message);
          if (err?.errorDetail || !lastErrorDetail) {
            lastErrorDetail = String(err?.errorDetail || err.message).trim();
          }
        }
        if (i < FAILOVER_SEQUENCE.length - 1) {
          options?.onStatusChange?.('Retrying request...');
          await waitWithExponentialJitter(i);
          continue;
        }
      }
    }

    const finalErr: any = new Error(sanitizeFriendlyErrorMessage(lastErrorMsg));
    if (lastErrorDetail) finalErr.errorDetail = lastErrorDetail;
    throw finalErr;
  })();

  inFlightFailoverRequests.set(dedupKey, runPromise);
  try {
    return await runPromise;
  } finally {
    inFlightFailoverRequests.delete(dedupKey);
  }
}

/**
 * Silent 3-Step Multi-Turn Trends & Places Chat Failover (/api/agent/chat)
 * Includes 25-second timeout and randomized exponential jitter backoff.
 */
export async function executeChatWithFailover(
  payload: Record<string, any>,
  options?: FailoverCallOptions
): Promise<any> {
  const compressedPayload = await prepareCompressedPayload(payload);
  const dedupKey = buildRequestDedupKey('/api/agent/chat', compressedPayload);
  const active = inFlightFailoverRequests.get(dedupKey);
  if (active) {
    return active;
  }

  const runPromise = (async () => {
    const timeoutMs = options?.timeoutMs ?? 45000;
    let lastErrorMsg = FRIENDLY_OFFLINE_RETRY_MSG;
    let lastErrorDetail = '';

    for (let i = 0; i < FAILOVER_SEQUENCE.length; i++) {
      const attemptTier = FAILOVER_SEQUENCE[i];
      try {
        const { ok, status, data } = await fetchJsonWithTimeout<any>(
          '/api/agent/chat',
          { ...compressedPayload, attemptTier },
          timeoutMs
        );

        if (ok && data && data.reply) {
          return data;
        }

        const rawErrMsg = String(data?.error || `HTTP ${status}`);
        lastErrorMsg = sanitizeFriendlyErrorMessage(rawErrMsg);
        if (data?.errorDetail || rawErrMsg) {
          lastErrorDetail = String(data?.errorDetail || rawErrMsg).trim();
        }

        if (status === 400) {
          const err: any = new Error(sanitizeFriendlyErrorMessage(data?.error || 'Please refine your message and try again.'));
          err.status = 400;
          err.errorDetail = lastErrorDetail;
          throw err;
        }

        if (i < FAILOVER_SEQUENCE.length - 1 && isSilentRetryableError(status, rawErrMsg)) {
          options?.onStatusChange?.('Retrying request...');
          await waitWithExponentialJitter(i);
          continue;
        }
      } catch (err: any) {
        if (err?.status === 400) {
          throw err;
        }
        if (err?.message) {
          lastErrorMsg = sanitizeFriendlyErrorMessage(err.message);
          if (err?.errorDetail || !lastErrorDetail) {
            lastErrorDetail = String(err?.errorDetail || err.message).trim();
          }
        }
        if (i < FAILOVER_SEQUENCE.length - 1) {
          options?.onStatusChange?.('Retrying request...');
          await waitWithExponentialJitter(i);
          continue;
        }
      }
    }

    const finalErr: any = new Error(sanitizeFriendlyErrorMessage(lastErrorMsg));
    if (lastErrorDetail) finalErr.errorDetail = lastErrorDetail;
    throw finalErr;
  })();

  inFlightFailoverRequests.set(dedupKey, runPromise);
  try {
    return await runPromise;
  } finally {
    inFlightFailoverRequests.delete(dedupKey);
  }
}

/**
 * Silent Live Camera Analysis Failover (/api/agent/live-camera-analyze)
 */
export async function executeLiveCameraAnalysisWithFailover(
  payload: Record<string, any>
): Promise<LiveCameraOutfitAnalysis> {
  const compressedPayload = await prepareCompressedPayload(payload);
  const dedupKey = buildRequestDedupKey('/api/agent/live-camera-analyze', compressedPayload);
  const active = inFlightFailoverRequests.get(dedupKey);
  if (active) {
    return active as Promise<LiveCameraOutfitAnalysis>;
  }

  const runPromise = (async () => {
    let lastErrorMsg = FRIENDLY_OFFLINE_RETRY_MSG;
    for (let i = 0; i < 2; i++) {
      try {
        const { ok, status, data } = await fetchJsonWithTimeout<any>(
          '/api/agent/live-camera-analyze',
          compressedPayload,
          25000
        );

        if (ok && data && data.summary) {
          return data as LiveCameraOutfitAnalysis;
        }

        const rawErrMsg = String(data?.error || `HTTP ${status}`);
        lastErrorMsg = sanitizeFriendlyErrorMessage(rawErrMsg);

        if (status === 400) {
          const err: any = new Error(sanitizeFriendlyErrorMessage(data?.error || 'Please upload a valid outfit photo.'));
          err.status = 400;
          throw err;
        }

        if (i === 0 && isSilentRetryableError(status, rawErrMsg)) {
          await waitWithExponentialJitter(0);
          continue;
        }
      } catch (err: any) {
        if (err?.status === 400) throw err;
        if (err?.message) lastErrorMsg = sanitizeFriendlyErrorMessage(err.message);
        if (i === 0) {
          await waitWithExponentialJitter(0);
          continue;
        }
      }
    }

    throw new Error(sanitizeFriendlyErrorMessage(lastErrorMsg));
  })();

  inFlightFailoverRequests.set(dedupKey, runPromise);
  try {
    return await runPromise;
  } finally {
    inFlightFailoverRequests.delete(dedupKey);
  }
}

/**
 * Dedicated Agentic Darzi Slip Analyzer (/api/agent/darzi-slip)
 * Analyzes any outfit prompt and returns structured Tailor Design & Fabric Blueprint data.
 */
export async function executeDarziSlipAnalysis(
  payload: Record<string, any>,
  options?: FailoverCallOptions
): Promise<{ darziSlipData: any; uiState?: StylingAdvice['uiState'] }> {
  const timeoutMs = options?.timeoutMs ?? 20000;
  let lastErrorMsg = FRIENDLY_OFFLINE_RETRY_MSG;

  for (let i = 0; i < 2; i++) {
    try {
      const { ok, status, data } = await fetchJsonWithTimeout<any>(
        '/api/agent/darzi-slip',
        payload,
        timeoutMs
      );

      if (ok && data && data.darziSlipData && data.darziSlipData.outfitTitle) {
        return {
          darziSlipData: data.darziSlipData,
          uiState: data.uiState,
        };
      }

      const rawErrMsg = String(data?.error || `HTTP ${status}`);
      lastErrorMsg = sanitizeFriendlyErrorMessage(rawErrMsg);

      if (status === 400) {
        const err: any = new Error(
          sanitizeFriendlyErrorMessage(
            data?.error || 'Please describe an outfit or clothing style to generate a Tailor Blueprint.'
          )
        );
        err.status = 400;
        throw err;
      }

      if (i === 0 && isSilentRetryableError(status, rawErrMsg)) {
        await waitWithExponentialJitter(0);
        continue;
      }
    } catch (err: any) {
      if (err?.status === 400) throw err;
      if (err?.message) lastErrorMsg = sanitizeFriendlyErrorMessage(err.message);
      if (i === 0) {
        await waitWithExponentialJitter(0);
        continue;
      }
    }
  }

  throw new Error(sanitizeFriendlyErrorMessage(lastErrorMsg));
}

export interface StreamFailoverCallOptions extends FailoverCallOptions {
  onChunk?: (accumulatedVisibleText: string, deltaText: string) => void;
}

async function consumeSseStream<T>(
  url: string,
  body: Record<string, any>,
  timeoutMs: number,
  onDelta: (delta: string) => void
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  let receivedAnyDelta = false;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      const err: any = new Error(errData?.error || `HTTP ${response.status}`);
      err.status = response.status;
      err.errorDetail = errData?.errorDetail || errData?.error || `HTTP ${response.status}`;
      throw err;
    }

    const contentType = String(response.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/event-stream') || !response.body) {
      const jsonFallback = (await response.json().catch(() => null)) as T | null;
      if (jsonFallback) return jsonFallback;
      throw new Error('Streaming unavailable');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalPayload: T | null = null;
    let streamError: string | null = null;
    let streamErrorDetail: string | null = null;

    const processEventBlock = (rawBlock: string) => {
      const lines = rawBlock.split('\n');
      let eventName = 'message';
      const dataLines: string[] = [];
      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim());
        }
      }
      if (dataLines.length === 0) return;
      const dataStr = dataLines.join('\n');
      let parsed: any = null;
      try {
        parsed = JSON.parse(dataStr);
      } catch {
        parsed = { text: dataStr };
      }

      if (eventName === 'delta' && typeof parsed?.text === 'string' && parsed.text) {
        receivedAnyDelta = true;
        onDelta(parsed.text);
      } else if (eventName === 'done') {
        finalPayload = parsed as T;
      } else if (eventName === 'error') {
        streamError = String(parsed?.error || 'Streaming failed');
        streamErrorDetail = String(parsed?.errorDetail || parsed?.error || 'Streaming failed');
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() || '';
      for (const blk of blocks) {
        if (blk.trim()) processEventBlock(blk);
      }
    }

    if (buffer.trim()) {
      processEventBlock(buffer);
    }

    if (streamError) {
      const err: any = new Error(streamError);
      err.errorDetail = streamErrorDetail || streamError;
      err.receivedAnyDelta = receivedAnyDelta;
      throw err;
    }
    if (!finalPayload) {
      const err: any = new Error('Stream closed before completion');
      err.errorDetail = 'Stream closed before completion';
      err.receivedAnyDelta = receivedAnyDelta;
      throw err;
    }
    return finalPayload;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Real-Time Word-by-Word Streaming Consultation (/api/agent/consult/stream)
 * Streams visible Markdown text immediately (< 1.5s first byte), then resolves
 * with the full StylingAdvice object. Silently falls back to standard consult
 * only if the stream fails before any tokens arrive.
 */
export async function executeConsultStreamWithFailover(
  payload: Record<string, any>,
  options?: StreamFailoverCallOptions
): Promise<StylingAdvice> {
  const compressedPayload = await prepareCompressedPayload(payload);
  const timeoutMs = options?.timeoutMs ?? 90000;
  let accumulatedText = '';
  let streamErrDetail = '';

  try {
    const doneEvent = await consumeSseStream<{ advice?: StylingAdvice }>(
      '/api/agent/consult/stream',
      compressedPayload,
      timeoutMs,
      (delta) => {
        accumulatedText += delta;
        options?.onChunk?.(accumulatedText, delta);
      }
    );
    if (doneEvent?.advice) {
      return doneEvent.advice;
    }
  } catch (err: any) {
    if (err?.status === 400) {
      throw err;
    }
    streamErrDetail = String(err?.errorDetail || err?.message || '').trim();
    // If stream already rendered partial text, return a graceful finalized object instead of duplicating
    if (accumulatedText.trim().length > 0) {
      return {
        responseType: 'chat',
        category: payload.category || 'casual',
        intro: accumulatedText.trim(),
      };
    }
  }

  // Silent fallback to standard 3-tier consult if SSE failed before first byte
  try {
    return await executeConsultWithFailover(compressedPayload, options);
  } catch (fallbackErr: any) {
    if (!fallbackErr?.errorDetail && streamErrDetail) {
      fallbackErr.errorDetail = streamErrDetail;
    }
    throw fallbackErr;
  }
}

/**
 * Real-Time Word-by-Word Streaming Trends & Vision Chat (/api/agent/chat/stream)
 */
export async function executeChatStreamWithFailover(
  payload: Record<string, any>,
  options?: StreamFailoverCallOptions
): Promise<any> {
  const compressedPayload = await prepareCompressedPayload(payload);
  const timeoutMs = options?.timeoutMs ?? 45000;
  let accumulatedText = '';
  let streamErrDetail = '';

  try {
    const doneData = await consumeSseStream<any>(
      '/api/agent/chat/stream',
      compressedPayload,
      timeoutMs,
      (delta) => {
        accumulatedText += delta;
        options?.onChunk?.(accumulatedText, delta);
      }
    );
    if (doneData && (doneData.reply || accumulatedText.trim())) {
      return {
        ...doneData,
        reply: doneData.reply || accumulatedText.trim(),
      };
    }
  } catch (err: any) {
    if (err?.status === 400) {
      throw err;
    }
    streamErrDetail = String(err?.errorDetail || err?.message || '').trim();
    if (accumulatedText.trim().length > 0) {
      return {
        reply: accumulatedText.trim(),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
    }
  }

  try {
    return await executeChatWithFailover(compressedPayload, options);
  } catch (fallbackErr: any) {
    if (!fallbackErr?.errorDetail && streamErrDetail) {
      fallbackErr.errorDetail = streamErrDetail;
    }
    throw fallbackErr;
  }
}


