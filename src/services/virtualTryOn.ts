export type TryOnFit = 'Tailored Slim' | 'Classic Regular' | 'Relaxed Festive';

export interface TryOnStylingPreview {
  headline: string;
  previewSummary: string;
  fitVerdict: string;
  fabricBreakdown: string;
  stylingNotes: string[];
  colorBreakdown: Array<{
    role: string;
    name: string;
    hex: string;
  }>;
  fallbackNotice: string;
}

export interface VirtualTryOnRequest {
  personImage: string;
  outfitImage?: string | null;
  outfitDescription?: string;
  fit?: TryOnFit;
  language?: string;
  gender?: string;
}

export interface VirtualTryOnResult {
  mode: 'image' | 'styling_preview';
  imageUrl?: string;
  stylingPreview?: TryOnStylingPreview;
}

export interface CompressedTryOnPhoto {
  dataUrl: string;
  width: number;
  height: number;
  sizeKb: number;
}

const BUSY_TRYON_MESSAGE =
  'Fitting studio is momentarily busy—please tap Try On again in a few seconds';
const MIN_TRYON_BYTES = 35 * 1024;

function isYellowWarningPixel(r: number, g: number, b: number): boolean {
  return r > 230 && g > 185 && b < 125;
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const b64 = dataUrl.slice(commaIdx + 1).replace(/\s+/g, '');
  return Math.floor((b64.length * 3) / 4);
}

/**
 * Instant client-side HTML5 <canvas> compression (max 800px, JPEG 0.8)
 * so photo uploads finish in under 1 second.
 */
export async function compressTryOnFileWithCanvas(
  file: File,
  maxDim = 800,
  quality = 0.8
): Promise<CompressedTryOnPhoto> {
  const normalizedType = (file.type || '').toLowerCase();
  const extAllowed = /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name || '');
  if (!normalizedType.startsWith('image/') && !extAllowed) {
    throw new Error('Please upload a JPG, PNG, or WEBP photo.');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Photo exceeds 12MB limit. Please choose a smaller image.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode photo.'));
      el.src = objectUrl;
    });

    const srcW = Math.max(1, img.naturalWidth || img.width || 1);
    const srcH = Math.max(1, img.naturalHeight || img.height || 1);
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas compression unavailable.');
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    canvas.width = 0;
    canvas.height = 0;

    return {
      dataUrl,
      width: targetW,
      height: targetH,
      sizeKb: Math.max(1, Math.round(estimateDataUrlBytes(dataUrl) / 1024)),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function loadImageElement(src: string, timeoutMs = 12000): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      img.src = '';
      reject(new Error('Image decode timed out'));
    }, timeoutMs);

    img.onload = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(img);
    };

    img.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      reject(new Error('Image failed to decode'));
    };

    img.src = src;
  });
}

async function validateTryOnOutputImage(imageUrl: string): Promise<string> {
  if (!imageUrl || typeof imageUrl !== 'string') {
    throw new Error('Missing generated image');
  }

  if (imageUrl.startsWith('data:')) {
    const bytes = estimateDataUrlBytes(imageUrl);
    if (bytes < MIN_TRYON_BYTES) {
      throw new Error('Image below quality threshold');
    }
  }

  const img = await loadImageElement(imageUrl, 12000);
  if (img.naturalWidth < 128 || img.naturalHeight < 128) {
    throw new Error('Image resolution too low');
  }

  const maxDim = 1280;
  let w = img.naturalWidth;
  let h = img.naturalHeight;
  if (w > maxDim || h > maxDim) {
    if (w >= h) {
      h = Math.round((h * maxDim) / w);
      w = maxDim;
    } else {
      w = Math.round((w * maxDim) / h);
      h = maxDim;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return imageUrl;

  ctx.drawImage(img, 0, 0, w, h);

  const sampleCoords: Array<[number, number]> = [
    [Math.min(4, w - 1), Math.min(4, h - 1)],
    [Math.max(0, w - 5), Math.min(4, h - 1)],
    [Math.min(18, w - 1), Math.min(10, h - 1)],
    [Math.max(0, w - 19), Math.min(10, h - 1)],
    [Math.floor(w / 2), Math.min(6, h - 1)],
  ];

  let yellowHits = 0;
  let topLeftYellow = false;
  let topRightYellow = false;

  sampleCoords.forEach(([sx, sy], idx) => {
    const pixel = ctx.getImageData(sx, sy, 1, 1).data;
    if (isYellowWarningPixel(pixel[0], pixel[1], pixel[2])) {
      yellowHits++;
      if (idx === 0) topLeftYellow = true;
      if (idx === 1) topRightYellow = true;
    }
  });

  if ((topLeftYellow && topRightYellow) || yellowHits >= 3) {
    throw new Error('Rejected warning placeholder');
  }

  if (imageUrl.startsWith('data:') && imageUrl.length > 900_000) {
    return canvas.toDataURL('image/jpeg', 0.9);
  }

  return imageUrl;
}

class RetryableTryOnError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RetryableTryOnError';
  }
}

class ClientValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ClientValidationError';
  }
}

async function performTryOnRequest(
  payload: VirtualTryOnRequest,
  timeoutMs = 180000,
  onProgress?: (status: string) => void
): Promise<VirtualTryOnResult> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch('/api/virtual-tryon', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        personImage: payload.personImage,
        outfitImage: payload.outfitImage || undefined,
        outfitDescription: payload.outfitDescription?.trim() || undefined,
        fit: payload.fit || 'Classic Regular',
        language: payload.language || 'en',
        gender: payload.gender || 'auto',
        stream: Boolean(onProgress),
      }),
      signal: controller.signal,
    });

    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    let data: any = {};
    let httpStatus = resp.status;

    if (contentType.includes('application/x-ndjson') && resp.body) {
      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;
          try {
            const evt = JSON.parse(line);
            if (evt?.type === 'progress' && typeof evt.status === 'string') {
              onProgress?.(evt.status);
            } else if (evt?.type === 'result') {
              data = evt;
              if (typeof evt.status === 'number') httpStatus = evt.status;
            }
          } catch {
            // ignore malformed chunk
          }
        }
      }
      if (buffer.trim()) {
        try {
          const evt = JSON.parse(buffer.trim());
          if (evt?.type === 'result') {
            data = evt;
            if (typeof evt.status === 'number') httpStatus = evt.status;
          }
        } catch {}
      }
    } else {
      data = await resp.json().catch(() => ({}));
    }

    if (httpStatus === 400) {
      throw new ClientValidationError(
        typeof data?.error === 'string' && data.error.trim()
          ? data.error
          : 'Please provide both your photo and an outfit to try on.'
      );
    }

    if (data?.success === false || (!resp.ok && !data?.imageUrl)) {
      const errMsg = String(data?.error || (data?.trace ? `EDIT_FAILED — ${data.trace}` : BUSY_TRYON_MESSAGE));
      if (/^EDIT_FAILED/i.test(errMsg)) {
        console.error('[EditDebug]', data?.trace || errMsg);
        throw new ClientValidationError(errMsg);
      }
      throw new RetryableTryOnError(errMsg);
    }

    if (data?.mode === 'styling_preview' && data?.stylingPreview) {
      return {
        mode: 'styling_preview',
        stylingPreview: data.stylingPreview as TryOnStylingPreview,
      };
    }

    if (data?.imageUrl) {
      const validatedUrl = await validateTryOnOutputImage(String(data.imageUrl));
      return { mode: 'image', imageUrl: validatedUrl };
    }

    throw new RetryableTryOnError(BUSY_TRYON_MESSAGE);
  } catch (err: any) {
    if (err instanceof ClientValidationError) {
      throw err;
    }
    if (err?.name === 'AbortError') {
      throw new RetryableTryOnError(BUSY_TRYON_MESSAGE);
    }
    if (err instanceof RetryableTryOnError) {
      throw err;
    }
    throw new RetryableTryOnError(BUSY_TRYON_MESSAGE);
  } finally {
    window.clearTimeout(timer);
  }
}

export async function generateVirtualTryOn(
  payload: VirtualTryOnRequest,
  options?: { onProgress?: (status: string) => void }
): Promise<VirtualTryOnResult> {
  try {
    return await performTryOnRequest(payload, 180000, options?.onProgress);
  } catch (err: any) {
    if (err instanceof ClientValidationError) {
      throw err;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 900));
    try {
      return await performTryOnRequest(payload, 180000, options?.onProgress);
    } catch (retryErr: any) {
      if (retryErr instanceof ClientValidationError) {
        throw retryErr;
      }
      throw new Error(retryErr?.message || BUSY_TRYON_MESSAGE);
    }
  }
}
