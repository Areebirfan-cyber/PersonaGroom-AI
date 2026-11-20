import { Gender, StylePreference, StylingAdvice } from '../types';

export interface FreeImageGenOptions {
  gender?: Gender;
  stylePreference?: StylePreference;
  advice?: Partial<StylingAdvice>;
}

export interface FreeImageGenResult {
  imageUrl: string;
  caption: string;
}

const MIN_VALID_IMAGE_BYTES = 45 * 1024; // 45 KB minimum to block rate-limit placeholder banners
const BUSY_STUDIO_MESSAGE =
  'Atelier studio is busy for a moment—please tap Generate again in a few seconds';

function buildEnhancedFashionPrompt(
  rawPrompt: string,
  options: FreeImageGenOptions = {}
): string {
  const { gender = 'men', stylePreference = 'traditional', advice } = options;
  const cleanUser = (rawPrompt || advice?.top || 'Pakistani luxury couture outfit')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 260);

  const audience =
    gender === 'women'
      ? 'Pakistani womenswear couture editorial'
      : gender === 'men'
      ? 'Pakistani menswear couture editorial'
      : 'South Asian luxury couture editorial';

  const extras = [advice?.top, advice?.bottom, advice?.fabricRecommendation]
    .filter(Boolean)
    .join(', ')
    .slice(0, 140);

  return [
    cleanUser,
    extras,
    audience,
    `${stylePreference} silhouette`,
    'realistic luxury studio fashion photography, crisp fabric texture, high-resolution, clean studio backdrop, no text, no watermark',
  ]
    .filter(Boolean)
    .join(', ');
}

function isYellowWarningPixel(r: number, g: number, b: number): boolean {
  return r > 230 && g > 185 && b < 125;
}

/**
 * Draws an Image onto an offscreen canvas (`crossOrigin="anonymous"`) and rejects
 * any image whose top corners match Pollinations' solid yellow "Free limit reached" banner.
 */
function inspectImageOnCanvas(img: HTMLImageElement): { valid: boolean; dataUrl?: string } {
  if (img.naturalWidth < 64 || img.naturalHeight < 64) {
    return { valid: false };
  }

  const maxDim = 1024;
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
  if (!ctx) {
    return { valid: true };
  }

  ctx.drawImage(img, 0, 0, w, h);

  // Sample top-left, top-right, and upper-banner coordinates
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
    const matched = isYellowWarningPixel(pixel[0], pixel[1], pixel[2]);
    if (matched) {
      yellowHits++;
      if (idx === 0) topLeftYellow = true;
      if (idx === 1) topRightYellow = true;
    }
  });

  if ((topLeftYellow && topRightYellow) || yellowHits >= 3) {
    return { valid: false };
  }

  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.9);
  return { valid: true, dataUrl: jpegDataUrl };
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
      reject(new Error('Image load timed out'));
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

/**
 * Validates a fetched image Blob (size >= 45 KB + offscreen canvas yellow-banner check)
 * and returns a clean, verified JPEG data URL ready for display & storage.
 */
async function validateImageBlob(blob: Blob): Promise<string> {
  if (!blob || !blob.type.startsWith('image/')) {
    throw new Error('Invalid image MIME type');
  }
  if (blob.size < MIN_VALID_IMAGE_BYTES) {
    throw new Error('Image payload below 45 KB threshold');
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await loadImageElement(objectUrl, 10000);
    const inspected = inspectImageOnCanvas(img);
    if (!inspected.valid || !inspected.dataUrl) {
      throw new Error('Rejected placeholder warning image');
    }
    return inspected.dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function validateReturnedImageUrl(imageUrl: string, timeoutMs = 12000): Promise<string> {
  const img = await loadImageElement(imageUrl, timeoutMs);
  const inspected = inspectImageOnCanvas(img);
  if (!inspected.valid) {
    throw new Error('Rejected placeholder warning image');
  }
  // Keep compact JPEG dataUrl if original base64 is oversized for Firestore
  if (imageUrl.startsWith('data:') && imageUrl.length > 680_000 && inspected.dataUrl) {
    return inspected.dataUrl;
  }
  return inspected.dataUrl || imageUrl;
}

async function fetchAndValidateRemoteImage(url: string, timeoutMs = 16000): Promise<string> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      mode: 'cors',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const blob = await resp.blob();
    return await validateImageBlob(blob);
  } finally {
    window.clearTimeout(timer);
  }
}

async function callServerImageEndpoint(payload: Record<string, any>, timeoutMs = 28000): Promise<string> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch('/api/agent/free-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = await resp.json().catch(() => ({}));
    if (resp.ok && data?.imageUrl) {
      return await validateReturnedImageUrl(String(data.imageUrl), 12000);
    }
    throw new Error('Image endpoint unavailable');
  } finally {
    window.clearTimeout(timer);
  }
}

async function tryClientOptionalEnvKeys(enhancedPrompt: string): Promise<string | null> {
  const env = (import.meta as any)?.env || {};
  const hfToken = typeof env.VITE_HF_TOKEN === 'string' ? env.VITE_HF_TOKEN.trim() : '';

  if (hfToken) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 24000);
    try {
      const resp = await fetch(
        'https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${hfToken}`,
            'Content-Type': 'application/json',
            Accept: 'image/png',
          },
          body: JSON.stringify({
            inputs: enhancedPrompt.slice(0, 450),
          }),
          signal: controller.signal,
        }
      );
      if (resp.ok) {
        const blob = await resp.blob();
        return await validateImageBlob(blob);
      }
    } catch {
      // Silent advance to next option
    } finally {
      window.clearTimeout(timer);
    }
  }

  const cfAccountId = typeof env.VITE_CF_ACCOUNT_ID === 'string' ? env.VITE_CF_ACCOUNT_ID.trim() : '';
  const cfToken = typeof env.VITE_CF_API_TOKEN === 'string' ? env.VITE_CF_API_TOKEN.trim() : '';

  if (cfAccountId && cfToken) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 24000);
    try {
      const resp = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfAccountId)}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            prompt: enhancedPrompt.slice(0, 450),
            steps: 4,
          }),
          signal: controller.signal,
        }
      );
      if (resp.ok) {
        const contentType = (resp.headers.get('content-type') || '').toLowerCase();
        if (contentType.includes('application/json')) {
          const data = await resp.json().catch(() => null);
          const b64Img = data?.result?.image;
          if (typeof b64Img === 'string' && b64Img.length > 100) {
            const dataUrl = b64Img.startsWith('data:') ? b64Img : `data:image/png;base64,${b64Img}`;
            return await validateReturnedImageUrl(dataUrl, 10000);
          }
        } else if (contentType.startsWith('image/')) {
          const blob = await resp.blob();
          return await validateImageBlob(blob);
        }
      }
    } catch {
      // Silent advance
    } finally {
      window.clearTimeout(timer);
    }
  }

  return null;
}

/**
 * Silent Free Image Generation Failover Chain (Best Free Models First):
 * Priority 1: GEMINI_API_KEY via server-side gemini-2.5-flash-image (responseModalities: ['IMAGE'])
 * Priority 2: Optional free keys (VITE_HF_TOKEN / VITE_CF_* and server-side HF_API_TOKEN / Cloudflare Workers AI)
 * Priority 3: Zero-key Pollinations.ai backup (flux -> turbo) with strict >= 45 KB & yellow-banner rejection
 */
export async function generateImageWithFailover(
  prompt: string,
  options: FreeImageGenOptions = {}
): Promise<FreeImageGenResult> {
  const enhancedPrompt = buildEnhancedFashionPrompt(prompt, options);

  // Priority 1: Gemini Free Tier image generation
  try {
    const geminiUrl = await callServerImageEndpoint({
      tier: 'gemini',
      prompt: enhancedPrompt,
      advice: options.advice,
      gender: options.gender || 'men',
      stylePreference: options.stylePreference || 'traditional',
    });
    return { imageUrl: geminiUrl, caption: 'Bespoke Studio Look' };
  } catch {
    // Silent failover to Priority 2
  }

  // Priority 2: Optional Free Keys (Client VITE_* if present, then server HF/Cloudflare tokens)
  const clientEnvImg = await tryClientOptionalEnvKeys(enhancedPrompt);
  if (clientEnvImg) {
    return { imageUrl: clientEnvImg, caption: 'Bespoke Studio Look' };
  }

  try {
    const serverOptionalUrl = await callServerImageEndpoint({
      tier: 'optional_keys',
      prompt: enhancedPrompt,
      advice: options.advice,
      gender: options.gender || 'men',
      stylePreference: options.stylePreference || 'traditional',
    });
    return { imageUrl: serverOptionalUrl, caption: 'Bespoke Studio Look' };
  } catch {
    // Silent failover to Priority 3
  }

  // Priority 3: Zero-Key Backup (Pollinations.ai flux -> turbo) with yellow banner detection
  const seed = Date.now();
  const encoded = encodeURIComponent(enhancedPrompt);

  const fluxUrl = `https://image.pollinations.ai/prompt/${encoded}?width=1024&height=1024&model=flux&nologo=true&seed=${seed}`;
  try {
    const verifiedFlux = await fetchAndValidateRemoteImage(fluxUrl, 16000);
    return { imageUrl: verifiedFlux, caption: 'Bespoke Studio Look' };
  } catch {
    // Silent failover to Pollinations turbo
  }

  const turboUrl = `https://image.pollinations.ai/prompt/${encoded}?width=1024&height=1024&model=turbo&nologo=true&seed=${seed + 1}`;
  try {
    const verifiedTurbo = await fetchAndValidateRemoteImage(turboUrl, 16000);
    return { imageUrl: verifiedTurbo, caption: 'Bespoke Studio Look' };
  } catch {
    // All providers exhausted or cooling down
  }

  throw new Error(BUSY_STUDIO_MESSAGE);
}

/**
 * Priority 1 Gemini Free-Tier Image Editing for "Edit Existing Outfit Image".
 */
export async function editImageWithFailover(
  baseImage: string,
  editInstruction: string,
  options: FreeImageGenOptions = {}
): Promise<FreeImageGenResult> {
  try {
    const editedUrl = await callServerImageEndpoint(
      {
        tier: 'gemini',
        baseImage,
        editInstruction: editInstruction.trim(),
        prompt: editInstruction.trim(),
        gender: options.gender || 'men',
        stylePreference: options.stylePreference || 'traditional',
      },
      30000
    );
    return { imageUrl: editedUrl, caption: 'Edited Studio Look' };
  } catch {
    throw new Error(BUSY_STUDIO_MESSAGE);
  }
}
