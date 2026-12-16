import { UploadedImageAttachment } from '../types';

export const MAX_CHAT_IMAGES = 4;
export const MAX_RAW_FILE_BYTES = 8 * 1024 * 1024;
export const ACCEPTED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Unable to read "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

export function compressImageDataUrlForUpload(
  rawDataUrl: string,
  maxDim = 800,
  quality = 0.78
): Promise<string> {
  if (!rawDataUrl || !rawDataUrl.startsWith('data:image/')) {
    return Promise.resolve(rawDataUrl);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const out = canvas.toDataURL('image/jpeg', quality);
          canvas.width = 0;
          canvas.height = 0;
          resolve(out || rawDataUrl);
        } else {
          resolve(rawDataUrl);
        }
      } catch {
        resolve(rawDataUrl);
      } finally {
        img.onload = null;
        img.onerror = null;
        img.src = '';
      }
    };
    img.onerror = () => {
      img.onload = null;
      img.onerror = null;
      img.src = '';
      resolve(rawDataUrl);
    };
    img.src = rawDataUrl;
  });
}

function resizeDataUrlIfNeeded(rawDataUrl: string, _mimeType: string, _rawSize: number): Promise<string> {
  return compressImageDataUrlForUpload(rawDataUrl, 800, 0.78);
}

export async function processImageFiles(
  fileList: FileList | File[],
  existingCount = 0,
  replaceMode = false
): Promise<{ attachments: UploadedImageAttachment[]; errors: string[] }> {
  const files = Array.from(fileList || []);
  const errors: string[] = [];
  const attachments: UploadedImageAttachment[] = [];

  const availableSlots = replaceMode ? 1 : Math.max(0, MAX_CHAT_IMAGES - existingCount);
  if (availableSlots <= 0) {
    errors.push(`Maximum ${MAX_CHAT_IMAGES} images allowed per message. Remove an image to add another.`);
    return { attachments, errors };
  }

  if (!replaceMode && files.length > availableSlots) {
    errors.push(`Only ${availableSlots} more photo${availableSlots === 1 ? '' : 's'} can be attached (max ${MAX_CHAT_IMAGES}).`);
  }

  for (const file of files.slice(0, availableSlots)) {
    const normalizedType = (file.type || '').toLowerCase();
    const extAllowed = /\.(jpe?g|png|webp)$/i.test(file.name || '');
    if (!ACCEPTED_IMAGE_MIMES.has(normalizedType) && !(normalizedType === '' && extAllowed)) {
      errors.push(`"${file.name}" is unsupported. Please use JPG, PNG, or WEBP images.`);
      continue;
    }

    if (file.size > MAX_RAW_FILE_BYTES) {
      errors.push(`"${file.name}" exceeds the 8MB limit. Please choose a smaller photo.`);
      continue;
    }

    try {
      const rawDataUrl = await readFileAsDataUrl(file);
      if (!rawDataUrl || !rawDataUrl.startsWith('data:image/')) {
        errors.push(`"${file.name}" could not be processed as a valid image.`);
        continue;
      }
      const effectiveMime = normalizedType === 'image/jpg' ? 'image/jpeg' : normalizedType || 'image/jpeg';
      const finalDataUrl = await resizeDataUrlIfNeeded(rawDataUrl, effectiveMime, file.size);
      const resultMimeMatch = finalDataUrl.match(/^data:(image\/[a-z0-9+.-]+);base64,/i);
      attachments.push({
        id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        dataUrl: finalDataUrl,
        name: file.name,
        mimeType: resultMimeMatch ? resultMimeMatch[1].toLowerCase() : effectiveMime,
        sizeBytes: Math.round((finalDataUrl.length * 3) / 4),
      });
    } catch {
      errors.push(`Failed to read "${file.name}".`);
    }
  }

  return { attachments, errors };
}

export function normalizeDataUrlToAttachment(dataUrl: string, name = 'studio-image.png'): UploadedImageAttachment {
  const mimeMatch = (dataUrl || '').match(/^data:(image\/[a-z0-9+.-]+);/i);
  return {
    id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    dataUrl,
    name,
    mimeType: mimeMatch ? mimeMatch[1].toLowerCase() : 'image/png',
    sizeBytes: Math.round(((dataUrl || '').length * 3) / 4),
  };
}

/**
 * Compresses a user garment snapshot to <= 560px JPEG (and <= 280KB base64 chars)
 * so it remains sharp for Vision AI and UI cards while fitting comfortably within
 * Firestore's 1MB document boundary and localStorage quotas.
 */
export async function compressWardrobeSnapshot(file: File): Promise<{ dataUrl?: string; error?: string }> {
  const normalizedType = (file.type || '').toLowerCase();
  const extAllowed = /\.(jpe?g|png|webp)$/i.test(file.name || '');
  if (!ACCEPTED_IMAGE_MIMES.has(normalizedType) && !(normalizedType === '' && extAllowed)) {
    return { error: `"${file.name}" is unsupported. Please use JPG, PNG, or WEBP photos.` };
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    return { error: `"${file.name}" exceeds the 8MB upload limit.` };
  }

  try {
    const rawDataUrl = await readFileAsDataUrl(file);
    if (!rawDataUrl.startsWith('data:image/')) {
      return { error: 'Could not decode image file.' };
    }

    const compressed = await new Promise<string>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const tryCompress = (maxDim: number, quality: number): string => {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) return rawDataUrl;
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          return canvas.toDataURL('image/jpeg', quality);
        };

        let result = tryCompress(560, 0.78);
        if (result.length > 280000) {
          result = tryCompress(440, 0.68);
        }
        if (result.length > 320000) {
          result = tryCompress(360, 0.58);
        }
        resolve(result);
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    });

    if (compressed.length > 345000) {
      return { error: 'Compressed image still exceeded safe wardrobe storage bounds. Please try a closer crop.' };
    }
    return { dataUrl: compressed };
  } catch {
    return { error: `Failed to process "${file.name}".` };
  }
}

/**
 * Shrinks an existing captured/uploaded image Data URL under ~300KB JPEG
 * for safe Firestore document storage (strictly within Firestore's 1MB cap).
 */
export function compressDataUrlForFirestore(rawDataUrl: string): Promise<string> {
  if (!rawDataUrl || !rawDataUrl.startsWith('data:image/')) {
    return Promise.resolve('');
  }
  if (rawDataUrl.length <= 300000 && rawDataUrl.startsWith('data:image/jpeg')) {
    return Promise.resolve(rawDataUrl);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const attempt = (maxDim: number, quality: number): string => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return '';
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/jpeg', quality);
      };
      let out = attempt(520, 0.76);
      if (out.length > 300000) out = attempt(400, 0.66);
      if (out.length > 340000) out = attempt(320, 0.56);
      resolve(out.length <= 345000 ? out : '');
    };
    img.onerror = () => resolve('');
    img.src = rawDataUrl;
  });
}
