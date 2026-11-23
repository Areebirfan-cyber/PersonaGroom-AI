export type TryOnFit = 'Tailored Slim' | 'Classic Regular' | 'Relaxed Festive';

export interface VirtualTryOnRequest {
  personImage: string;
  outfitImage?: string | null;
  outfitDescription?: string;
  fit?: TryOnFit;
}

export interface VirtualTryOnResult {
  imageUrl: string;
}

const BUSY_TRYON_MESSAGE =
  'Fitting studio is momentarily busy—please tap Try On again in a few seconds';
const MIN_TRYON_BYTES = 45 * 1024; // Reject malformed tiny or placeholder banners

function isYellowWarningPixel(r: number, g: number, b: number): boolean {
  return r > 230 && g > 185 && b < 125;
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const b64 = dataUrl.slice(commaIdx + 1).replace(/\s+/g, '');
  return Math.floor((b64.length * 3) / 4);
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

  // Normalize large PNGs to crisp JPEG for snappy display and lightweight downloads
  if (imageUrl.startsWith('data:') && imageUrl.length > 900_000) {
    return canvas.toDataURL('image/jpeg', 0.92);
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
  timeoutMs = 32000
): Promise<VirtualTryOnResult> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch('/api/agent/virtual-try-on', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        personImage: payload.personImage,
        outfitImage: payload.outfitImage || undefined,
        outfitDescription: payload.outfitDescription?.trim() || undefined,
        fit: payload.fit || 'Classic Regular',
      }),
      signal: controller.signal,
    });

    const data = await resp.json().catch(() => ({}));

    if (resp.status === 400) {
      throw new ClientValidationError(
        typeof data?.error === 'string' && data.error.trim()
          ? data.error
          : 'Please provide both your photo and an outfit to try on.'
      );
    }

    if (resp.status === 429 || resp.status === 503 || resp.status === 504 || resp.status === 408) {
      throw new RetryableTryOnError(BUSY_TRYON_MESSAGE);
    }

    if (!resp.ok || !data?.imageUrl) {
      throw new RetryableTryOnError(BUSY_TRYON_MESSAGE);
    }

    const validatedUrl = await validateTryOnOutputImage(String(data.imageUrl));
    return { imageUrl: validatedUrl };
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

/**
 * Virtual Try-On client service with 100% silent single retry on transient errors/429/timeouts.
 * Never surfaces model names, third-party provider text, or raw API traces.
 */
export async function generateVirtualTryOn(
  payload: VirtualTryOnRequest
): Promise<VirtualTryOnResult> {
  try {
    return await performTryOnRequest(payload, 32000);
  } catch (err: any) {
    if (err instanceof ClientValidationError) {
      throw err;
    }
    // Silent automatic retry once after brief pause
    await new Promise((resolve) => window.setTimeout(resolve, 1100));
    try {
      return await performTryOnRequest(payload, 32000);
    } catch (retryErr: any) {
      if (retryErr instanceof ClientValidationError) {
        throw retryErr;
      }
      throw new Error(BUSY_TRYON_MESSAGE);
    }
  }
}
