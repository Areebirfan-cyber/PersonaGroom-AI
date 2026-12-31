import { Client, handle_file } from '@gradio/client';

export interface NormalizedImagePayload {
  mimeType: 'image/jpeg' | 'image/png';
  base64Data: string;
  buffer: Buffer;
  width?: number;
  height?: number;
}

export interface FreeImageChainParams {
  personImage: string; // data URL or raw base64
  outfitImage?: string; // optional data URL or raw base64
  prompt: string;
  mode: 'edit' | 'tryon';
  onProgress?: (statusText: string) => void;
}

export interface FreeImageChainResult {
  generated: boolean;
  imageUrl?: string;
  modelUsed?: string;
  provider?: 'cloudflare' | 'huggingface' | 'openrouter';
  traceParts: string[];
}

export const CLOUDFLARE_IMAGE_EDIT_MODELS = [
  { id: '@cf/black-forest-labs/flux-2-klein-4b', label: 'Trying FLUX.2 klein 4B...' },
  { id: '@cf/black-forest-labs/flux-2-klein-9b', label: 'Trying FLUX.2 klein 9B...' },
  { id: '@cf/black-forest-labs/flux-2-dev', label: 'Trying FLUX.2 dev...' },
] as const;

const CF_TIMEOUT_MS = 25000;
const HF_TIMEOUT_MS = 50000;
const OR_TIMEOUT_MS = 25000;

function withStepTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err: any = new Error(`${label} timed out`);
      err.code = 'TIMEOUT';
      reject(err);
    }, ms);
    promise
      .then((v) => {
        clearTimeout(timer);
        resolve(v);
      })
      .catch((e) => {
        clearTimeout(timer);
        reject(e);
      });
  });
}

function getSafeCloudflareCreds(): { accountId: string; apiToken: string } | null {
  const accountId = (
    process.env.CLOUDFLARE_ACCOUNT_ID ||
    process.env.CF_ACCOUNT_ID ||
    ''
  ).trim();
  const apiToken = (
    process.env.CLOUDFLARE_API_TOKEN ||
    process.env.CF_API_TOKEN ||
    ''
  ).trim();
  if (!accountId || !apiToken) return null;
  return { accountId, apiToken };
}

function getSafeHfToken(): `hf_${string}` | undefined {
  const raw = (process.env.HF_TOKEN || '').trim();
  if (raw && raw.startsWith('hf_')) return raw as `hf_${string}`;
  return undefined;
}

/**
 * Pure-TS minimal JPEG/PNG dimension reader (zero external native dependencies).
 */
function readImageDimensions(buffer: Buffer): { width?: number; height?: number } {
  try {
    // PNG: signature (8 bytes) + length (4) + 'IHDR' (4) + width (4 BE) + height (4 BE)
    if (
      buffer.length >= 24 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    ) {
      const width = buffer.readUInt32BE(16);
      const height = buffer.readUInt32BE(20);
      if (width > 0 && height > 0) return { width, height };
    }
    // JPEG: scan SOF0..SOF3/SOF5..SOF7/SOF9..SOF11/SOF13..SOF15 markers
    if (buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8) {
      let offset = 2;
      while (offset + 9 < buffer.length) {
        if (buffer[offset] !== 0xff) {
          offset++;
          continue;
        }
        const marker = buffer[offset + 1];
        if (marker === 0xd9 || marker === 0xda) break; // EOI / SOS
        if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
          offset += 2;
          continue;
        }
        const segLen = buffer.readUInt16BE(offset + 2);
        if (segLen < 2) break;
        const isSof =
          (marker >= 0xc0 && marker <= 0xc3) ||
          (marker >= 0xc5 && marker <= 0xc7) ||
          (marker >= 0xc9 && marker <= 0xcb) ||
          (marker >= 0xcd && marker <= 0xcf);
        if (isSof && offset + 9 <= buffer.length) {
          const height = buffer.readUInt16BE(offset + 5);
          const width = buffer.readUInt16BE(offset + 7);
          if (width > 0 && height > 0) return { width, height };
          break;
        }
        offset += 2 + segLen;
      }
    }
  } catch {
    // ignore malformed headers
  }
  return {};
}

/**
 * Cap width/height cleanly to max 768px preserving aspect ratio, rounded to multiples of 16.
 */
function computeCappedDimensions(srcW?: number, srcH?: number, maxDim = 768): { width: number; height: number } {
  const w = srcW && srcW > 0 ? srcW : 768;
  const h = srcH && srcH > 0 ? srcH : 768;
  const scale = Math.min(1, maxDim / Math.max(w, h));
  const round16 = (val: number) => Math.max(256, Math.min(maxDim, Math.round((val * scale) / 16) * 16));
  return {
    width: round16(w),
    height: round16(h),
  };
}

export function normalizeBase64Image(raw: string): NormalizedImagePayload {
  const trimmed = String(raw || '').trim();
  const dataUrlMatch = trimmed.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/i);
  const rawBase64 = (dataUrlMatch ? dataUrlMatch[2] : trimmed)
    .replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/i, '')
    .replace(/\s+/g, '')
    .trim();
  const declaredMime = (dataUrlMatch ? dataUrlMatch[1] : '').toLowerCase();
  const mimeType: 'image/jpeg' | 'image/png' =
    declaredMime === 'image/png' || rawBase64.startsWith('iVBOR') ? 'image/png' : 'image/jpeg';
  const buffer = Buffer.from(rawBase64, 'base64');
  const dims = readImageDimensions(buffer);
  return {
    mimeType,
    base64Data: rawBase64,
    buffer,
    width: dims.width,
    height: dims.height,
  };
}

function classifyShortError(err: any, isHf = false): string {
  const raw = String(err?.message || err || '');
  const lower = raw.toLowerCase();
  if (err?.code === 'TIMEOUT' || /timed?\s*out|aborted|abort/i.test(lower)) {
    return isHf ? 'QUEUE_TIMEOUT' : 'TIMEOUT';
  }
  if (isHf && /zerogpu|gpu\s*quota|exceeded.*quota|quota.*exceeded|daily\s*limit|free\s*gpu/i.test(lower)) {
    return 'HF_QUOTA';
  }
  const httpMatch = raw.match(/\b(400|401|402|403|404|408|422|429|500|502|503|504)\b/);
  if (httpMatch) return `HTTP_${httpMatch[1]}`;
  if (/queue.*full|busy|overload/i.test(lower)) return 'QUEUE_BUSY';
  if (/sleeping|paused|runtime_error|build_error|config_error/i.test(lower)) return 'SPACE_UNAVAILABLE';
  const compact = raw
    .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]')
    .replace(/hf_[A-Za-z0-9]+/g, '[HF_TOKEN]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48);
  return compact || 'ERR';
}

function ensureFaceLockPrompt(prompt: string, hasOutfitImage: boolean): string {
  const clean = String(prompt || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1600);
  if (
    /STRICT IDENTITY LOCK/i.test(clean) &&
    (!hasOutfitImage || /IMAGE 2/i.test(clean))
  ) {
    return clean;
  }
  if (/IMAGE 1/i.test(clean) && (!hasOutfitImage || /IMAGE 2/i.test(clean))) {
    return clean;
  }
  if (hasOutfitImage) {
    return `IMAGE 1 is the subject: keep IMAGE 1's exact face identity, facial structure, skin tone, hair, expression, pose, and background completely unchanged. IMAGE 2 is the outfit reference: dress the person in IMAGE 1 with the exact garment from IMAGE 2. ${clean || 'Realistic natural fabric drape and matching lighting.'}`;
  }
  return `STRICT IDENTITY LOCK: Keep the EXACT same person from IMAGE 1. Do NOT change face shape, jawline, nose, eyes, eyebrows, lips, skin tone, age, expression, glasses frame, clothing, or background. Apply ONLY the requested edit naturally: ${clean || 'Natural lighting enhancement and clean grooming.'}`;
}

async function runCloudflareFluxEditChain(params: {
  person: NormalizedImagePayload;
  outfit?: NormalizedImagePayload;
  prompt: string;
  onProgress?: (statusText: string) => void;
  traceParts: string[];
}): Promise<{ generated: boolean; imageUrl?: string; modelUsed?: string }> {
  const creds = getSafeCloudflareCreds();
  if (!creds) {
    params.traceParts.push('cf-flux: NO_CF_KEYS');
    return { generated: false };
  }

  const dims = computeCappedDimensions(params.person.width, params.person.height, 768);
  const personExt = params.person.mimeType === 'image/png' ? 'png' : 'jpg';
  const outfitExt = params.outfit?.mimeType === 'image/png' ? 'png' : 'jpg';

  for (const model of CLOUDFLARE_IMAGE_EDIT_MODELS) {
    params.onProgress?.(model.label);
    const shortName = model.id.split('/').pop() || model.id;
    try {
      const formData = new FormData();
      formData.append('prompt', params.prompt);
      formData.append('width', String(dims.width));
      formData.append('height', String(dims.height));
      formData.append(
        'input_image_0',
        new Blob([new Uint8Array(params.person.buffer)], { type: params.person.mimeType }),
        `person.${personExt}`
      );
      if (params.outfit) {
        formData.append(
          'input_image_1',
          new Blob([new Uint8Array(params.outfit.buffer)], { type: params.outfit.mimeType }),
          `outfit.${outfitExt}`
        );
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), CF_TIMEOUT_MS);
      let resp: Response;
      try {
        resp = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(creds.accountId)}/ai/run/${model.id}`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${creds.apiToken}`,
            },
            body: formData,
            signal: controller.signal,
          }
        );
      } finally {
        clearTimeout(timeoutId);
      }

      if (!resp.ok) {
        params.traceParts.push(`${shortName}: HTTP_${resp.status}`);
        continue;
      }

      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      if (contentType.startsWith('image/')) {
        const arrBuf = await resp.arrayBuffer();
        if (arrBuf.byteLength > 256) {
          const mime = contentType.split(';')[0].trim() || 'image/jpeg';
          const b64 = Buffer.from(arrBuf).toString('base64');
          params.traceParts.push(`${shortName}: OK`);
          return {
            generated: true,
            imageUrl: `data:${mime};base64,${b64}`,
            modelUsed: model.id,
          };
        }
        params.traceParts.push(`${shortName}: EMPTY_IMG`);
        continue;
      }

      const json: any = await resp.json().catch(() => null);
      const rawImg = json?.result?.image || json?.image || '';
      if (typeof rawImg === 'string' && rawImg.length > 100) {
        const clean = rawImg.trim();
        const dataUrl = clean.startsWith('data:image/')
          ? clean.replace(/\s+/g, '')
          : `data:${clean.startsWith('iVBOR') ? 'image/png' : 'image/jpeg'};base64,${clean.replace(/\s+/g, '')}`;
        params.traceParts.push(`${shortName}: OK`);
        return {
          generated: true,
          imageUrl: dataUrl,
          modelUsed: model.id,
        };
      }
      params.traceParts.push(`${shortName}: NO_IMAGE`);
    } catch (err: any) {
      params.traceParts.push(`${shortName}: ${classifyShortError(err, false)}`);
    }
  }

  return { generated: false };
}

function findImageUrlInGradioValue(val: any): string | null {
  if (!val) return null;
  if (typeof val === 'string') {
    if (val.startsWith('data:image/')) return val.replace(/\s+/g, '');
    if (/^https?:\/\//i.test(val)) return val;
    return null;
  }
  if (Array.isArray(val)) {
    for (const item of val) {
      const found = findImageUrlInGradioValue(item);
      if (found) return found;
    }
    return null;
  }
  if (typeof val === 'object') {
    if (typeof val.url === 'string' && /^https?:\/\//i.test(val.url)) return val.url;
    if (val.image) {
      const found = findImageUrlInGradioValue(val.image);
      if (found) return found;
    }
    if (val.value) {
      const found = findImageUrlInGradioValue(val.value);
      if (found) return found;
    }
    if (val.path && typeof val.path === 'string' && /^https?:\/\//i.test(val.path)) return val.path;
  }
  return null;
}

async function gradioOutputToDataUrl(
  outputData: any,
  hfToken?: `hf_${string}`
): Promise<string | null> {
  if (!outputData) return null;
  if (outputData instanceof Blob) {
    const ab = await outputData.arrayBuffer();
    if (ab.byteLength < 256) return null;
    const mime = outputData.type?.startsWith('image/') ? outputData.type : 'image/png';
    return `data:${mime};base64,${Buffer.from(ab).toString('base64')}`;
  }
  const found = findImageUrlInGradioValue(outputData);
  if (!found) return null;
  if (found.startsWith('data:image/')) return found;

  // Fetch remote image URL returned by HF Space and convert to base64 data URL on server
  let parsed: URL;
  try {
    parsed = new URL(found);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.toLowerCase();
  const isHfHost = host.endsWith('.hf.space') || host === 'huggingface.co' || host.endsWith('.huggingface.co');
  const headers: Record<string, string> = {};
  if (hfToken && isHfHost) {
    headers.Authorization = `Bearer ${hfToken}`;
  }

  const resp = await withStepTimeout(
    fetch(parsed.toString(), { headers }),
    15000,
    'Fetch HF output image'
  );
  if (!resp.ok) return null;
  const ct = (resp.headers.get('content-type') || '').toLowerCase();
  const ab = await resp.arrayBuffer();
  if (ab.byteLength < 256) return null;
  const mime = ct.startsWith('image/') ? ct.split(';')[0].trim() : 'image/png';
  return `data:${mime};base64,${Buffer.from(ab).toString('base64')}`;
}

function isFileLikeParam(p: any): boolean {
  const comp = String(p?.component || '').toLowerCase();
  const pType = String(p?.python_type?.type || p?.type || '').toLowerCase();
  return (
    comp === 'image' ||
    comp === 'imageeditor' ||
    comp === 'file' ||
    pType.includes('image') ||
    pType.includes('filepath') ||
    pType.includes('filedata')
  );
}

function isGalleryParam(p: any): boolean {
  const comp = String(p?.component || '').toLowerCase();
  const pType = String(p?.python_type?.type || p?.type || '').toLowerCase();
  return comp === 'gallery' || pType.includes('list[') && pType.includes('image');
}

function pickBestGradioEndpoint(
  namedEndpoints: Record<string, any>,
  mode: 'vton' | 'edit'
): { endpoint: string; parameters: any[] } | null {
  const entries = Object.entries(namedEndpoints || {});
  if (entries.length === 0) return null;

  const scored = entries
    .filter(([, info]) => Array.isArray(info?.parameters) && info.parameters.length > 0)
    .map(([ep, info]) => {
      const lowerEp = ep.toLowerCase();
      const params: any[] = info.parameters;
      const imgCount = params.filter((p) => isFileLikeParam(p) || isGalleryParam(p)).length;
      const hasText = params.some((p) => {
        const comp = String(p?.component || '').toLowerCase();
        const pt = String(p?.python_type?.type || p?.type || '').toLowerCase();
        return comp === 'textbox' || pt === 'str';
      });
      let score = 0;
      if (mode === 'vton') {
        if (imgCount >= 2) score += 10;
        if (/try.?on|vton|run|infer|predict|generate/i.test(lowerEp)) score += 6;
      } else {
        if (imgCount >= 1) score += 10;
        if (hasText) score += 6;
        if (/infer|edit|run|generate|predict|apply/i.test(lowerEp)) score += 5;
      }
      if (/example|load|clear|reset|update|toggle|info|preset|list/i.test(lowerEp)) score -= 8;
      return { endpoint: ep, parameters: params, score };
    })
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0 || scored[0].score < 1) return null;
  return { endpoint: scored[0].endpoint, parameters: scored[0].parameters };
}

function buildPayloadFromGradioSchema(params: {
  endpointParams: any[];
  personBlob: Blob;
  outfitBlob?: Blob;
  prompt: string;
  mode: 'vton' | 'edit';
}): Record<string, any> | any[] {
  const personFile = handle_file(params.personBlob);
  const outfitFile = params.outfitBlob ? handle_file(params.outfitBlob) : undefined;
  const useArray = params.endpointParams.some((p) => !p?.parameter_name);
  const namedPayload: Record<string, any> = {};
  const arrayPayload: any[] = [];
  let unassignedImgIdx = 0;
  let promptAssigned = false;

  for (const p of params.endpointParams) {
    const rawName = String(p?.parameter_name || '');
    const lowerName = `${rawName} ${String(p?.label || '')}`.toLowerCase();
    const comp = String(p?.component || '').toLowerCase();
    let value: any = p?.parameter_has_default ? p.parameter_default : undefined;

    if (isGalleryParam(p)) {
      const files = outfitFile ? [personFile, outfitFile] : [personFile];
      value = files.map((f) => ({ image: f }));
      unassignedImgIdx += files.length;
    } else if (isFileLikeParam(p)) {
      if (comp === 'imageeditor') {
        value = { background: personFile, layers: [], composite: null };
        unassignedImgIdx++;
      } else if (params.mode === 'vton') {
        if (/garm|garment|outfit|cloth|dress|shirt|top|apparel|ref|target/i.test(lowerName) && outfitFile) {
          value = outfitFile;
        } else if (/person|human|model|vton|subject|user|src|source|body/i.test(lowerName)) {
          value = personFile;
        } else {
          value = unassignedImgIdx === 0 ? personFile : outfitFile ?? personFile;
          unassignedImgIdx++;
        }
      } else {
        if (/image.?2|outfit|garment|cloth|ref|style|second/i.test(lowerName) && outfitFile) {
          value = outfitFile;
        } else {
          value = unassignedImgIdx === 0 ? personFile : outfitFile ?? personFile;
          unassignedImgIdx++;
        }
      }
    } else if (params.mode === 'edit' && !promptAssigned && (comp === 'textbox' || /prompt|instruct|text|caption/i.test(lowerName))) {
      value = params.prompt;
      promptAssigned = true;
    } else if (params.mode === 'vton' && value === undefined && /category|garment_type/i.test(lowerName)) {
      value = 'tops';
    } else if (value === undefined) {
      if (comp === 'slider' || comp === 'number') {
        value = typeof p?.parameter_default === 'number' ? p.parameter_default : undefined;
      } else if (comp === 'checkbox') {
        value = Boolean(p?.parameter_default ?? true);
      } else if (comp === 'radio' || comp === 'dropdown') {
        value = p?.parameter_default ?? undefined;
      }
    }

    if (useArray) {
      arrayPayload.push(value);
    } else if (rawName) {
      if (value !== undefined) {
        namedPayload[rawName] = value;
      } else if (p?.parameter_has_default) {
        namedPayload[rawName] = p.parameter_default;
      }
    }
  }

  return useArray ? arrayPayload : namedPayload;
}

async function runSingleHuggingFaceSpace(params: {
  spaceId: string;
  label: string;
  person: NormalizedImagePayload;
  outfit?: NormalizedImagePayload;
  prompt: string;
  mode: 'vton' | 'edit';
  hfToken?: `hf_${string}`;
  onProgress?: (statusText: string) => void;
  traceParts: string[];
}): Promise<{ generated: boolean; imageUrl?: string; modelUsed?: string }> {
  params.onProgress?.(params.label);
  const shortName = params.spaceId.split('/').pop() || params.spaceId;
  const clientRef: { current: Client | null } = { current: null };
  try {
    const work = async () => {
      const opts = params.hfToken ? { token: params.hfToken } : undefined;
      const connected = await Client.connect(params.spaceId, opts);
      clientRef.current = connected;
      const apiInfo: any = await connected.view_api();
      const picked = pickBestGradioEndpoint(apiInfo?.named_endpoints || {}, params.mode);
      if (!picked) {
        throw new Error('NO_COMPAT_ENDPOINT');
      }

      const personBlob = new Blob([new Uint8Array(params.person.buffer)], {
        type: params.person.mimeType,
      });
      const outfitBlob = params.outfit
        ? new Blob([new Uint8Array(params.outfit.buffer)], { type: params.outfit.mimeType })
        : undefined;

      const payload = buildPayloadFromGradioSchema({
        endpointParams: picked.parameters,
        personBlob,
        outfitBlob,
        prompt: params.prompt,
        mode: params.mode,
      });

      const prediction = await connected.predict(picked.endpoint, payload);
      const dataUrl = await gradioOutputToDataUrl(prediction?.data, params.hfToken);
      if (!dataUrl) {
        throw new Error('NO_IMAGE_OUTPUT');
      }
      return dataUrl;
    };

    const imageUrl = await withStepTimeout(work(), HF_TIMEOUT_MS, params.spaceId);
    params.traceParts.push(`${shortName}: OK`);
    return {
      generated: true,
      imageUrl,
      modelUsed: params.spaceId,
    };
  } catch (err: any) {
    params.traceParts.push(`${shortName}: ${classifyShortError(err, true)}`);
    return { generated: false };
  } finally {
    try {
      clientRef.current?.close();
    } catch {
      // ignore close errors
    }
  }
}

async function runOpenRouterFinalBackup(params: {
  person: NormalizedImagePayload;
  outfit?: NormalizedImagePayload;
  prompt: string;
  onProgress?: (statusText: string) => void;
  traceParts: string[];
}): Promise<{ generated: boolean; imageUrl?: string; modelUsed?: string }> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    params.traceParts.push('openrouter: NO_KEY');
    return { generated: false };
  }
  params.onProgress?.('Trying OpenRouter image backup...');
  const openRouterImageModels = [
    'google/gemini-2.5-flash-image-preview',
    'google/gemini-2.5-flash-image',
  ];
  let lastStatus = 'NO_IMAGE_MODEL';
  for (const model of openRouterImageModels) {
    try {
      const content: any[] = [
        {
          type: 'image_url',
          image_url: { url: `data:${params.person.mimeType};base64,${params.person.base64Data}` },
        },
      ];
      if (params.outfit) {
        content.push({
          type: 'image_url',
          image_url: { url: `data:${params.outfit.mimeType};base64,${params.outfit.base64Data}` },
        });
      }
      content.push({ type: 'text', text: params.prompt });

      const resp = await withStepTimeout(
        fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            modalities: ['image', 'text'],
            messages: [{ role: 'user', content }],
          }),
        }),
        OR_TIMEOUT_MS,
        'OpenRouter Image Backup'
      );
      if (!resp.ok) {
        lastStatus = `HTTP_${resp.status}`;
        continue;
      }
      const json: any = await resp.json().catch(() => null);
      const message = json?.choices?.[0]?.message;
      const imgEntry = Array.isArray(message?.images) ? message.images[0] : null;
      const extractedUrl =
        imgEntry?.image_url?.url ||
        imgEntry?.url ||
        (typeof message?.content === 'string'
          ? (message.content.match(/data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=\s]+/) || [])[0]
          : '');
      if (typeof extractedUrl === 'string' && extractedUrl.startsWith('data:image/')) {
        params.traceParts.push('openrouter: OK');
        return {
          generated: true,
          imageUrl: extractedUrl.replace(/\s+/g, ''),
          modelUsed: `openrouter:${model}`,
        };
      }
      lastStatus = 'NO_IMAGE_PART';
    } catch (err: any) {
      lastStatus = classifyShortError(err, false);
    }
  }
  params.traceParts.push(`openrouter: ${lastStatus}`);
  return { generated: false };
}

/**
 * Shared Free Multi-Provider Image-Edit & Virtual Try-On Auto-Switch Chain:
 * Step 1: Cloudflare Workers AI (flux-2-klein-4b -> flux-2-klein-9b -> flux-2-dev)
 * Step 2: Hugging Face ZeroGPU Spaces via @gradio/client:
 *   - tryon mode w/ person + garment: fashn-ai/fashn-vton-1.5 FIRST
 *   - Qwen/Qwen-Image-Edit-2511 (fallback: prithivMLmods/Qwen-Image-Edit-2511-LoRAs-Fast)
 *   - black-forest-labs/FLUX.1-Kontext-Dev
 * Step 3: Optional OpenRouter image proxy (only if OPENROUTER_API_KEY configured)
 */
export async function runFreeImageEditAndTryOnChain(
  params: FreeImageChainParams & { initialTrace?: string[] }
): Promise<FreeImageChainResult> {
  const traceParts: string[] = [...(params.initialTrace || [])];
  const person = normalizeBase64Image(params.personImage);
  const outfit = params.outfitImage ? normalizeBase64Image(params.outfitImage) : undefined;
  const faceLockedPrompt = ensureFaceLockPrompt(params.prompt, Boolean(outfit));
  const hfToken = getSafeHfToken();

  // Step 1: Cloudflare Workers AI FLUX.2 edit / multi-ref chain (25s timeout per model)
  const cfRes = await runCloudflareFluxEditChain({
    person,
    outfit,
    prompt: faceLockedPrompt,
    onProgress: params.onProgress,
    traceParts,
  });
  if (cfRes.generated && cfRes.imageUrl) {
    return {
      generated: true,
      imageUrl: cfRes.imageUrl,
      modelUsed: cfRes.modelUsed,
      provider: 'cloudflare',
      traceParts,
    };
  }

  // Step 2: Hugging Face ZeroGPU Spaces via @gradio/client (50s timeout per Space)
  if (params.mode === 'tryon' && outfit) {
    const vtonRes = await runSingleHuggingFaceSpace({
      spaceId: 'fashn-ai/fashn-vton-1.5',
      label: 'Trying FASHN VTON...',
      person,
      outfit,
      prompt: '',
      mode: 'vton',
      hfToken,
      onProgress: params.onProgress,
      traceParts,
    });
    if (vtonRes.generated && vtonRes.imageUrl) {
      return {
        generated: true,
        imageUrl: vtonRes.imageUrl,
        modelUsed: vtonRes.modelUsed,
        provider: 'huggingface',
        traceParts,
      };
    }
  }

  const editSpaces: Array<{ id: string; label: string }> = [
    { id: 'Qwen/Qwen-Image-Edit-2511', label: 'Trying Qwen Image Edit...' },
    { id: 'prithivMLmods/Qwen-Image-Edit-2511-LoRAs-Fast', label: 'Trying Qwen Image Edit Fast...' },
    { id: 'black-forest-labs/FLUX.1-Kontext-Dev', label: 'Trying FLUX.1 Kontext...' },
  ];
  for (const space of editSpaces) {
    const hfRes = await runSingleHuggingFaceSpace({
      spaceId: space.id,
      label: space.label,
      person,
      outfit,
      prompt: faceLockedPrompt,
      mode: 'edit',
      hfToken,
      onProgress: params.onProgress,
      traceParts,
    });
    if (hfRes.generated && hfRes.imageUrl) {
      return {
        generated: true,
        imageUrl: hfRes.imageUrl,
        modelUsed: hfRes.modelUsed,
        provider: 'huggingface',
        traceParts,
      };
    }
  }

  // Step 3: Optional OpenRouter final backup (appends openrouter: NO_KEY if missing)
  const orRes = await runOpenRouterFinalBackup({
    person,
    outfit,
    prompt: faceLockedPrompt,
    onProgress: params.onProgress,
    traceParts,
  });
  if (orRes.generated && orRes.imageUrl) {
    return {
      generated: true,
      imageUrl: orRes.imageUrl,
      modelUsed: orRes.modelUsed,
      provider: 'openrouter',
      traceParts,
    };
  }

  return {
    generated: false,
    traceParts,
  };
}
