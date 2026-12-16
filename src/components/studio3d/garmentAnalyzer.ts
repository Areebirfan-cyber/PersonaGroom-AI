import {
  AvatarGender,
  FabricType,
  GarmentDefinition,
  GarmentGeometryArchetype,
  getGarmentsForGender,
} from './types';

export interface AnalyzedUploadedGarment {
  garmentArchetype: GarmentGeometryArchetype;
  bottomArchetype: 'formal-trousers' | 'jeans' | 'skirt' | 'none';
  recommendedFabric: FabricType;
  upperColorHex: string;
  lowerColorHex: string;
  isStriped: boolean;
  hasDistinctPattern: boolean;
  isComplexUnmatched: boolean;
  detectedLabel: string;
  conversionNote: string;
  swatchTileUrl: string;
  matchedGarment: GarmentDefinition;
  matchedBottom?: GarmentDefinition;
}

const VALID_ARCHETYPES: GarmentGeometryArchetype[] = [
  'formal-suit',
  'blazer',
  'dress-shirt',
  'casual-shirt',
  'tshirt',
  'polo-shirt',
  'sweater',
  'kurta',
  'shalwar-kameez',
  'formal-trousers',
  'jeans',
  'waistcoat',
  'hoodie',
  'jacket',
  'sherwani',
  'tunic',
  'long-dress',
  'evening-gown',
  'abaya',
  'skirt',
  'anarkali',
  'gharara',
];

const VALID_FABRICS: FabricType[] = [
  'wool',
  'cotton',
  'denim',
  'silk',
  'linen',
  'polyester',
  'velvet',
  'leather',
  'satin',
];

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
  );
}

/**
 * Extracts a clean 256x256 seamless mirrored center textile swatch from a 2D garment photo,
 * avoiding studio walls/backgrounds/collars so uploaded photos NEVER plaster onto the 3D body as stickers.
 */
async function extractClothSwatchAndProfile(file: File): Promise<{
  resizedDataUrl: string;
  swatchTileUrl: string;
  upperHex: string;
  lowerHex: string;
  isStriped: boolean;
  hasDistinctPattern: boolean;
}> {
  const imgUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unable to decode uploaded garment image.'));
      el.src = imgUrl;
    });

    // 1. Resized image for Vision classification (max 640px)
    const maxDim = 640;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
    const w = Math.max(64, Math.round(img.width * scale));
    const h = Math.max(64, Math.round(img.height * scale));
    const analysisCanvas = document.createElement('canvas');
    analysisCanvas.width = w;
    analysisCanvas.height = h;
    const aCtx = analysisCanvas.getContext('2d');
    if (!aCtx) {
      throw new Error('2D canvas unavailable for garment sampling.');
    }
    aCtx.drawImage(img, 0, 0, w, h);
    const resizedDataUrl = analysisCanvas.toDataURL('image/jpeg', 0.86);

    // 2. Sample center torso cloth zone (x: 36%..64%, y: 28%..56%) ignoring neutral white studio backgrounds
    const sampleRegionColor = (rx: number, ry: number, rw: number, rh: number) => {
      const sx = Math.max(0, Math.floor(rx * w));
      const sy = Math.max(0, Math.floor(ry * h));
      const sw = Math.max(8, Math.floor(rw * w));
      const sh = Math.max(8, Math.floor(rh * h));
      const pixels = aCtx.getImageData(sx, sy, sw, sh).data;

      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let count = 0;

      let rAll = 0;
      let gAll = 0;
      let bAll = 0;
      let total = 0;

      for (let i = 0; i < pixels.length; i += 4) {
        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];
        const a = pixels[i + 3];
        if (a < 30) continue;
        rAll += r;
        gAll += g;
        bAll += b;
        total++;

        // Prefer non-bright-white background pixels when cloth sits on white studio backdrop
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        if (luma < 242) {
          rSum += r;
          gSum += g;
          bSum += b;
          count++;
        }
      }

      if (count > total * 0.18) {
        return { hex: rgbToHex(rSum / count, gSum / count, bSum / count), pixels, sw, sh };
      }
      if (total > 0) {
        return { hex: rgbToHex(rAll / total, gAll / total, bAll / total), pixels, sw, sh };
      }
      return { hex: '#1e3a8a', pixels, sw, sh };
    };

    const upperSample = sampleRegionColor(0.37, 0.28, 0.26, 0.26);
    const lowerSample = sampleRegionColor(0.38, 0.64, 0.24, 0.22);

    // Detect stripes vs high-frequency print vs solid weave
    let vertDiff = 0;
    let horizDiff = 0;
    let varAccum = 0;
    const { pixels: upPx, sw, sh } = upperSample;
    for (let y = 1; y < sh - 1; y += 2) {
      for (let x = 1; x < sw - 1; x += 2) {
        const idx = (y * sw + x) * 4;
        const right = (y * sw + (x + 1)) * 4;
        const down = ((y + 1) * sw + x) * 4;
        const lC = 0.3 * upPx[idx] + 0.59 * upPx[idx + 1] + 0.11 * upPx[idx + 2];
        const lR = 0.3 * upPx[right] + 0.59 * upPx[right + 1] + 0.11 * upPx[right + 2];
        const lD = 0.3 * upPx[down] + 0.59 * upPx[down + 1] + 0.11 * upPx[down + 2];
        horizDiff += Math.abs(lC - lR);
        vertDiff += Math.abs(lC - lD);
        varAccum += Math.abs(lC - lR) + Math.abs(lC - lD);
      }
    }
    const samplePts = Math.max(1, Math.floor((sw / 2) * (sh / 2)));
    const avgVar = varAccum / samplePts;
    const isStriped =
      avgVar > 7 && (horizDiff > vertDiff * 1.45 || vertDiff > horizDiff * 1.45);
    const hasDistinctPattern = avgVar > 13.5 && !isStriped;

    // 3. Build 4-way mirror-tiled seamless 256x256 fabric swatch (no hard seams or borders!)
    const tileCanvas = document.createElement('canvas');
    tileCanvas.width = 256;
    tileCanvas.height = 256;
    const tCtx = tileCanvas.getContext('2d');
    let swatchTileUrl = resizedDataUrl;
    if (tCtx) {
      const cropX = Math.floor(img.width * 0.38);
      const cropY = Math.floor(img.height * 0.3);
      const cropW = Math.max(24, Math.floor(img.width * 0.24));
      const cropH = Math.max(24, Math.floor(img.height * 0.24));

      // Top-left normal
      tCtx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, 128, 128);
      // Top-right mirrored X
      tCtx.save();
      tCtx.translate(256, 0);
      tCtx.scale(-1, 1);
      tCtx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, 128, 128);
      tCtx.restore();
      // Bottom-left mirrored Y
      tCtx.save();
      tCtx.translate(0, 256);
      tCtx.scale(1, -1);
      tCtx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, 128, 128);
      tCtx.restore();
      // Bottom-right mirrored XY
      tCtx.save();
      tCtx.translate(256, 256);
      tCtx.scale(-1, -1);
      tCtx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, 128, 128);
      tCtx.restore();

      swatchTileUrl = tileCanvas.toDataURL('image/jpeg', 0.88);
    }

    return {
      resizedDataUrl,
      swatchTileUrl,
      upperHex: upperSample.hex,
      lowerHex: lowerSample.hex,
      isStriped,
      hasDistinctPattern,
    };
  } finally {
    URL.revokeObjectURL(imgUrl);
  }
}

function classifyByFilenameFallback(
  fileName: string,
  gender: AvatarGender,
  isStriped: boolean
): { archetype: GarmentGeometryArchetype; fabric: FabricType; bottom: 'formal-trousers' | 'jeans' | 'skirt' } {
  const n = fileName.toLowerCase();
  if (n.includes('suit') || n.includes('tux')) {
    return { archetype: 'formal-suit', fabric: 'wool', bottom: 'formal-trousers' };
  }
  if (n.includes('blazer') || n.includes('coat')) {
    return { archetype: 'blazer', fabric: 'wool', bottom: 'formal-trousers' };
  }
  if (n.includes('sherwani')) {
    return { archetype: 'sherwani', fabric: 'velvet', bottom: 'formal-trousers' };
  }
  if (n.includes('shalwar') || n.includes('kameez')) {
    return { archetype: 'shalwar-kameez', fabric: 'cotton', bottom: 'formal-trousers' };
  }
  if (n.includes('kurta') || n.includes('kurti')) {
    return { archetype: 'kurta', fabric: 'cotton', bottom: 'formal-trousers' };
  }
  if (n.includes('abaya')) {
    return { archetype: 'abaya', fabric: 'silk', bottom: 'formal-trousers' };
  }
  if (n.includes('gown')) {
    return { archetype: 'evening-gown', fabric: 'satin', bottom: 'skirt' };
  }
  if (n.includes('gharara') || n.includes('sharara')) {
    return { archetype: gender === 'female' ? 'gharara' : 'kurta', fabric: 'silk', bottom: 'formal-trousers' };
  }
  if (n.includes('anarkali') || n.includes('lehenga')) {
    return { archetype: 'anarkali', fabric: 'velvet', bottom: 'skirt' };
  }
  if (n.includes('dress') || n.includes('maxi')) {
    return { archetype: gender === 'female' ? 'long-dress' : 'casual-shirt', fabric: 'silk', bottom: 'skirt' };
  }
  if (n.includes('skirt')) {
    return { archetype: 'skirt', fabric: 'satin', bottom: 'skirt' };
  }
  if (n.includes('hoodie')) {
    return { archetype: 'hoodie', fabric: 'cotton', bottom: 'jeans' };
  }
  if (n.includes('sweater') || n.includes('knit') || n.includes('jumper')) {
    return { archetype: 'sweater', fabric: 'wool', bottom: 'jeans' };
  }
  if (n.includes('jacket') || n.includes('leather') || n.includes('bomber')) {
    return { archetype: 'jacket', fabric: 'leather', bottom: 'jeans' };
  }
  if (n.includes('jean') || n.includes('denim')) {
    return { archetype: 'jeans', fabric: 'denim', bottom: 'jeans' };
  }
  if (n.includes('trouser') || n.includes('pant') || n.includes('chino')) {
    return { archetype: 'formal-trousers', fabric: 'wool', bottom: 'formal-trousers' };
  }
  if (n.includes('polo')) {
    return { archetype: 'polo-shirt', fabric: 'cotton', bottom: 'formal-trousers' };
  }
  if (n.includes('tshirt') || n.includes('t-shirt') || n.includes('tee')) {
    return { archetype: 'tshirt', fabric: 'cotton', bottom: 'jeans' };
  }
  if (isStriped || n.includes('stripe') || n.includes('casual')) {
    return { archetype: 'casual-shirt', fabric: 'cotton', bottom: 'jeans' };
  }
  return {
    archetype: gender === 'female' ? 'dress-shirt' : 'casual-shirt',
    fabric: 'cotton',
    bottom: 'jeans',
  };
}

function resolveCompatibleGarment(
  archetype: GarmentGeometryArchetype,
  bottomArchetype: 'formal-trousers' | 'jeans' | 'skirt' | 'none',
  gender: AvatarGender
): { garment: GarmentDefinition; bottom?: GarmentDefinition } {
  const list = getGarmentsForGender(gender);

  // Map gender-specific synonyms cleanly
  let targetArch = archetype;
  if (gender === 'male') {
    if (targetArch === 'long-dress' || targetArch === 'evening-gown' || targetArch === 'abaya' || targetArch === 'anarkali') {
      targetArch = 'sherwani';
    } else if (targetArch === 'skirt' || targetArch === 'tunic' || targetArch === 'gharara') {
      targetArch = 'kurta';
    }
  } else {
    if (targetArch === 'sherwani') targetArch = 'anarkali';
    if (targetArch === 'waistcoat' || targetArch === 'formal-suit') targetArch = 'blazer';
    if (targetArch === 'polo-shirt' || targetArch === 'casual-shirt') targetArch = 'dress-shirt';
  }

  const garment =
    list.find((g) => g.archetype === targetArch) ||
    list.find((g) => g.archetype === 'casual-shirt') ||
    list[0];

  const desiredBottom =
    bottomArchetype !== 'none'
      ? list.find((g) => g.archetype === bottomArchetype && g.slot === 'bottom')
      : undefined;
  const fallbackBottom =
    (garment.defaultBottomId && list.find((g) => g.id === garment.defaultBottomId)) ||
    list.find((g) => g.slot === 'bottom');

  return {
    garment,
    bottom: desiredBottom || fallbackBottom,
  };
}

/**
 * Full Smart Image-to-Outfit Pipeline:
 * Extracts textile properties & calls Gemini Vision classifier so an uploaded 2D photo is
 * converted into the matching, fitted, bone-weighted 3D garment rig (never plastered as a flat decal).
 */
export async function analyzeUploadedGarmentImage(
  file: File,
  avatarGender: AvatarGender
): Promise<AnalyzedUploadedGarment> {
  const profile = await extractClothSwatchAndProfile(file);
  const fallbackGuess = classifyByFilenameFallback(file.name, avatarGender, profile.isStriped);

  let garmentArchetype: GarmentGeometryArchetype = fallbackGuess.archetype;
  let bottomArchetype: 'formal-trousers' | 'jeans' | 'skirt' | 'none' = fallbackGuess.bottom;
  let recommendedFabric: FabricType = fallbackGuess.fabric;
  let upperColorHex = profile.upperHex;
  let lowerColorHex = profile.lowerHex;
  let isStriped = profile.isStriped;
  let hasDistinctPattern = profile.hasDistinctPattern;
  let isComplexUnmatched = false;
  let detectedLabel = '';
  let conversionNote = '';

  try {
    const resp = await fetch('/api/studio3d/analyze-garment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        base64Image: profile.resizedDataUrl,
        avatarGender,
        fileName: file.name,
      }),
    });

    if (resp.ok) {
      const data = await resp.json();
      if (VALID_ARCHETYPES.includes(data.garmentArchetype)) {
        garmentArchetype = data.garmentArchetype;
      }
      if (['formal-trousers', 'jeans', 'skirt', 'none'].includes(data.bottomArchetype)) {
        bottomArchetype = data.bottomArchetype;
      }
      if (VALID_FABRICS.includes(data.recommendedFabric)) {
        recommendedFabric = data.recommendedFabric;
      }
      if (typeof data.upperColorHex === 'string' && /^#[0-9a-f]{6}$/i.test(data.upperColorHex)) {
        upperColorHex = data.upperColorHex;
      }
      if (typeof data.lowerColorHex === 'string' && /^#[0-9a-f]{6}$/i.test(data.lowerColorHex)) {
        lowerColorHex = data.lowerColorHex;
      }
      if (typeof data.isStriped === 'boolean') isStriped = data.isStriped;
      if (typeof data.hasDistinctPattern === 'boolean') hasDistinctPattern = data.hasDistinctPattern;
      if (typeof data.isComplexUnmatched === 'boolean') isComplexUnmatched = data.isComplexUnmatched;
      if (typeof data.detectedLabel === 'string') detectedLabel = data.detectedLabel;
      if (typeof data.conversionNote === 'string') conversionNote = data.conversionNote;
    }
  } catch {
    // Graceful client fallback already computed above
  }

  const { garment, bottom } = resolveCompatibleGarment(
    garmentArchetype,
    bottomArchetype,
    avatarGender
  );

  if (!detectedLabel) {
    detectedLabel = garment.name;
  }
  if (!conversionNote) {
    conversionNote = isComplexUnmatched
      ? `Complex silhouette detected — fitted onto closest ${avatarGender} 3D ${garment.name} rig. For exact custom geometry, import a .GLB asset.`
      : `2D outfit photo matched to fitted 3D ${garment.name} (${recommendedFabric}) on ${avatarGender} rig.`;
  }

  return {
    garmentArchetype: garment.archetype,
    bottomArchetype,
    recommendedFabric,
    upperColorHex,
    lowerColorHex,
    isStriped,
    hasDistinctPattern,
    isComplexUnmatched,
    detectedLabel,
    conversionNote,
    swatchTileUrl: profile.swatchTileUrl,
    matchedGarment: garment,
    matchedBottom: bottom,
  };
}
