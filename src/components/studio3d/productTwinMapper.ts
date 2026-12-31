import * as THREE from 'three';
import { WardrobeItem } from '../../types';
import { AvatarGender, FabricType, FootwearStyle, GarmentGeometryArchetype } from './types';
import {
  FaceAnalysisResult,
  PatternType3D,
  ProductAnalysisResult,
  Studio3DAction,
  Studio3DCommandResult,
} from './studioActions';

function normalizeHex(hex: string | undefined, fallback: string): string {
  if (!hex) return fallback;
  const trimmed = hex.trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  return fallback;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) * 0.5
    : sorted[mid];
}

/**
 * Extracts the true dominant garment color from the center region of an uploaded photo
 * while ignoring bright/white backgrounds and dark edge shadows via quantized clustering + median.
 */
export async function extractDominantGarmentColorHex(
  imageDataUrl: string
): Promise<string | null> {
  if (!imageDataUrl || typeof document === 'undefined') return null;

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load garment image'));
      el.src = imageDataUrl;
    });

    const maxDim = 144;
    const scale = Math.min(1, maxDim / Math.max(1, img.naturalWidth || img.width, img.naturalHeight || img.height));
    const w = Math.max(16, Math.round((img.naturalWidth || img.width) * scale));
    const h = Math.max(16, Math.round((img.naturalHeight || img.height) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);

    const { data } = ctx.getImageData(0, 0, w, h);

    // Focus strictly on the center garment region to exclude studio borders/props
    const x0 = Math.floor(w * 0.24);
    const x1 = Math.ceil(w * 0.76);
    const y0 = Math.floor(h * 0.22);
    const y1 = Math.ceil(h * 0.78);
    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.hypot(w * 0.28, h * 0.30) || 1;

    type Sample = { r: number; g: number; b: number; weight: number };
    const collectSamples = (filterBg: boolean): Sample[] => {
      const out: Sample[] = [];
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * w + x) * 4;
          const a = data[i + 3];
          if (a < 180) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const maxC = Math.max(r, g, b);
          const minC = Math.min(r, g, b);
          const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
          const luma = 0.299 * r + 0.587 * g + 0.114 * b;

          if (filterBg) {
            // Skip bright/white studio backdrops and harsh edge shadows
            const isBrightNeutralBg = (luma > 224 && sat < 0.18) || (r > 214 && g > 214 && b > 214 && sat < 0.14);
            const isNearBlackShadow = luma < 14;
            if (isBrightNeutralBg || isNearBlackShadow) continue;
          }

          const distNorm = Math.min(1, Math.hypot(x - cx, y - cy) / maxR);
          const centerWeight = 1.25 - distNorm * 0.55;
          const satBoost = 0.85 + Math.min(0.45, sat * 0.55);
          out.push({ r, g, b, weight: centerWeight * satBoost });
        }
      }
      return out;
    };

    let samples = collectSamples(true);
    if (samples.length < 30) {
      // Fallback for genuinely white or jet-black garments
      samples = collectSamples(false);
    }
    if (samples.length === 0) return null;

    // Quantize into 16-unit RGB clusters to identify the dominant garment tone
    const bin = 16;
    const clusters = new Map<string, { score: number; rs: number[]; gs: number[]; bs: number[] }>();
    for (const s of samples) {
      const kr = Math.min(255, Math.round(s.r / bin) * bin);
      const kg = Math.min(255, Math.round(s.g / bin) * bin);
      const kb = Math.min(255, Math.round(s.b / bin) * bin);
      const key = `${kr},${kg},${kb}`;
      let entry = clusters.get(key);
      if (!entry) {
        entry = { score: 0, rs: [], gs: [], bs: [] };
        clusters.set(key, entry);
      }
      entry.score += s.weight;
      entry.rs.push(s.r);
      entry.gs.push(s.g);
      entry.bs.push(s.b);
    }

    let best: { score: number; rs: number[]; gs: number[]; bs: number[] } | null = null;
    for (const entry of clusters.values()) {
      if (!best || entry.score > best.score) best = entry;
    }
    if (!best) return null;

    // Gather nearby samples within Euclidean RGB distance 28 of winning median for clean, stable median color
    const seedR = computeMedian(best.rs);
    const seedG = computeMedian(best.gs);
    const seedB = computeMedian(best.bs);
    const rs: number[] = [];
    const gs: number[] = [];
    const bs: number[] = [];
    for (const s of samples) {
      const d = Math.hypot(s.r - seedR, s.g - seedG, s.b - seedB);
      if (d <= 28) {
        rs.push(s.r);
        gs.push(s.g);
        bs.push(s.b);
      }
    }

    const finalR = rs.length > 0 ? computeMedian(rs) : seedR;
    const finalG = gs.length > 0 ? computeMedian(gs) : seedG;
    const finalB = bs.length > 0 ? computeMedian(bs) : seedB;
    return rgbToHex(finalR, finalG, finalB);
  } catch {
    return null;
  }
}

export async function analyzeFacePhoto(
  imageDataUrl: string,
  consentAccepted: boolean
): Promise<FaceAnalysisResult> {
  const res = await fetch('/api/studio3d/analyze-face', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ base64Image: imageDataUrl, consentAccepted }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new Error(data?.error || 'Could not analyze face photograph.');
  }
  return data as FaceAnalysisResult;
}

export async function analyzeProductImage(
  imageDataUrl: string,
  avatarGender: AvatarGender,
  fileName?: string
): Promise<ProductAnalysisResult> {
  const [res, dominantHex] = await Promise.all([
    fetch('/api/studio3d/analyze-product', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        base64Image: imageDataUrl,
        avatarGender,
        fileName: fileName || '',
      }),
    }),
    extractDominantGarmentColorHex(imageDataUrl),
  ]);
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new Error(data?.error || 'Could not analyze product photograph.');
  }
  const result = data as ProductAnalysisResult;
  const proceduralCategories = new Set([
    'watch',
    'glasses',
    'bag',
    'belt',
    'footwear',
    'upper-garment',
    'lower-garment',
    'full-outfit',
    'jewelry',
    'headwear',
  ]);
  if (proceduralCategories.has(result.productCategory)) {
    result.canMapCleanlyTo3D = true;
  }
  const skipMedianForMetallicAccessory =
    result.productCategory === 'watch' || result.productCategory === 'jewelry';
  if (
    dominantHex &&
    !skipMedianForMetallicAccessory &&
    result.canMapCleanlyTo3D &&
    result.productCategory !== 'unsupported'
  ) {
    result.primaryColorHex = dominantHex;
  }
  return result;
}

export interface StudioCommandPayload {
  prompt: string;
  currentState: {
    gender: AvatarGender;
    outfitMode: 'original' | 'modular';
    garmentId: string;
    garmentName: string;
    garmentArchetype: string;
    bottomId?: string;
    fabric: FabricType;
    patternType: PatternType3D;
    upperColor: string;
    lowerColor: string;
    footwearStyle: FootwearStyle;
    shoeColor: string;
    skinToneHex?: string;
    selectedAccessories: string[];
    hasUploadedFace: boolean;
    hasFaceConsent?: boolean;
    wardrobeTitles: string[];
    measurements: {
      heightCm: number;
      weightKg: number;
      chestCm: number;
      waistCm: number;
      hipCm: number;
    };
  };
}

export async function sendStudio3DCommand(
  payload: StudioCommandPayload
): Promise<Studio3DCommandResult> {
  const res = await fetch('/api/studio3d/command', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: payload.prompt,
      currentStateSummary: payload.currentState,
      hasFacePhoto: payload.currentState.hasUploadedFace,
      hasFaceConsent: Boolean(payload.currentState.hasFaceConsent),
      wardrobeSummary: payload.currentState.wardrobeTitles,
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new Error(data?.error || 'Could not process styling command.');
  }
  return data as Studio3DCommandResult;
}

/**
 * Generates crisp procedural seamless fabric pattern textures for 3D garments.
 * Returns null for 'solid' so default PBR fabric weave renders untouched.
 */
export function createPatternCanvasTexture(
  patternType: PatternType3D,
  primaryHex: string,
  secondaryHex?: string
): THREE.CanvasTexture | null {
  if (!patternType || patternType === 'solid') return null;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const base = normalizeHex(primaryHex, '#2c3e50');
  const baseColor = new THREE.Color().setStyle(base, THREE.SRGBColorSpace);
  const calibratedSrgb = baseColor.clone().convertLinearToSRGB();
  const calibratedHex = rgbToHex(
    calibratedSrgb.r * 0.88 * 255,
    calibratedSrgb.g * 0.88 * 255,
    calibratedSrgb.b * 0.88 * 255
  );
  const defaultContrast =
    baseColor.getHSL({ h: 0, s: 0, l: 0 }).l > 0.55 ? '#1f242d' : '#f1e5c8';
  const accent = normalizeHex(secondaryHex, defaultContrast);

  ctx.fillStyle = calibratedHex;
  ctx.fillRect(0, 0, size, size);

  if (patternType === 'striped') {
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.72;
    const stripeW = 14;
    const gap = 46;
    for (let x = 0; x < size; x += gap) {
      ctx.fillRect(x, 0, stripeW, size);
      ctx.globalAlpha = 0.3;
      ctx.fillRect(x + stripeW + 5, 0, 3, size);
      ctx.globalAlpha = 0.72;
    }
  } else if (patternType === 'plaid') {
    ctx.fillStyle = accent;
    for (let x = 0; x < size; x += 64) {
      ctx.globalAlpha = 0.38;
      ctx.fillRect(x, 0, 18, size);
      ctx.globalAlpha = 0.22;
      ctx.fillRect(x + 28, 0, 4, size);
    }
    for (let y = 0; y < size; y += 64) {
      ctx.globalAlpha = 0.38;
      ctx.fillRect(0, y, size, 18);
      ctx.globalAlpha = 0.22;
      ctx.fillRect(0, y + 28, size, 4);
    }
  } else if (patternType === 'floral') {
    const drawMotif = (cx: number, cy: number, r: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.55;
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.65, r * 0.28, r * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#d4af37';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    const step = 128;
    for (let y = 32; y < size; y += step) {
      for (let x = 32; x < size; x += step) {
        const shiftX = (Math.floor(y / step) % 2) * (step * 0.5);
        drawMotif((x + shiftX) % size, y, 24);
      }
    }
  } else if (patternType === 'embroidered') {
    ctx.strokeStyle = '#e5c158';
    ctx.fillStyle = accent;
    const step = 96;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const cx = x + step * 0.5;
        const cy = y + step * 0.5;
        ctx.globalAlpha = 0.65;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 26);
        ctx.lineTo(cx + 22, cy);
        ctx.lineTo(cx, cy + 26);
        ctx.lineTo(cx - 22, cy);
        ctx.closePath();
        ctx.stroke();

        ctx.globalAlpha = 0.42;
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (patternType === 'textured') {
    // Subtle herringbone / linen slub weave
    ctx.strokeStyle = accent;
    for (let y = 0; y < size; y += 8) {
      ctx.globalAlpha = y % 16 === 0 ? 0.14 : 0.08;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
    for (let x = 0; x < size; x += 12) {
      ctx.globalAlpha = x % 24 === 0 ? 0.12 : 0.06;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
  }

  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export function productAnalysisToWardrobeItem(
  analysis: ProductAnalysisResult,
  imageDataUrl: string,
  userId?: string
): WardrobeItem {
  const now = new Date().toISOString();
  return {
    id: `twin_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    userId,
    title: analysis.detectedLabel || 'Uploaded Item',
    category: analysis.suggestedWardrobeCategory || 'accessory',
    colorName: analysis.primaryColorHex,
    colorHex: normalizeHex(analysis.primaryColorHex, '#2c3e50'),
    fabric: analysis.recommendedFabric || 'cotton',
    seasons: ['summer', 'winter', 'festive'],
    occasions: ['Personal Styling'],
    notes: analysis.honestPreviewNote,
    imageDataUrl,
    productMeta: {
      productCategory: analysis.productCategory,
      garmentArchetype: analysis.garmentArchetype,
      bottomArchetype: analysis.bottomArchetype,
      footwearStyle: analysis.footwearStyle || undefined,
      accessoryType: analysis.accessoryType || undefined,
      secondaryColorHex: analysis.secondaryColorHex,
      accentColorHex: analysis.accentColorHex,
      strapColorHex: analysis.strapColorHex,
      soleColorHex: analysis.soleColorHex,
      glassTintHex: analysis.glassTintHex,
      patternType: analysis.patternType,
      materialFinish: analysis.materialFinish,
      canMapCleanlyTo3D: analysis.canMapCleanlyTo3D,
      honestPreviewNote: analysis.honestPreviewNote,
    },
    createdAt: now,
    updatedAt: now,
  };
}

const VALID_ARCHETYPES = new Set<GarmentGeometryArchetype>([
  'dress-shirt',
  'casual-shirt',
  'tshirt',
  'polo-shirt',
  'hoodie',
  'sweater',
  'blazer',
  'jacket',
  'waistcoat',
  'formal-suit',
  'kurta',
  'shalwar-kameez',
  'sherwani',
  'tunic',
  'long-dress',
  'evening-gown',
  'abaya',
  'anarkali',
  'gharara',
  'formal-trousers',
  'jeans',
  'skirt',
]);

function resolveDefaultAccessoryForCategory(
  category: string | undefined,
  gender: AvatarGender
): string | null {
  switch (category) {
    case 'watch':
      return gender === 'female' ? 'female-watch' : 'male-watch';
    case 'glasses':
      return gender === 'female'
        ? 'female-cat-eye-sunglasses'
        : 'male-aviator-sunglasses';
    case 'bag':
      return gender === 'female' ? 'female-clutch' : 'male-wallet-bag';
    case 'belt':
      return gender === 'female' ? 'female-kamarband' : 'male-belt';
    case 'jewelry':
      return gender === 'female' ? 'female-necklace' : 'male-chain';
    case 'headwear':
      return gender === 'female' ? 'female-hairpin-gajra' : 'male-pakol';
    default:
      return null;
  }
}

export function productAnalysisToStudioActions(
  analysis: ProductAnalysisResult,
  gender: AvatarGender
): { actions: Studio3DAction[]; honestFallbackNote: string | null } {
  if (!analysis.canMapCleanlyTo3D || analysis.productCategory === 'unsupported') {
    return {
      actions: [],
      honestFallbackNote:
        analysis.honestPreviewNote ||
        'This item cannot be accurately reconstructed as a 3D mesh yet. Showing the original uploaded photo preview instead.',
    };
  }

  const actions: Studio3DAction[] = [];
  const primary = normalizeHex(analysis.primaryColorHex, '#2c3e50');
  const secondary = normalizeHex(analysis.secondaryColorHex, primary);
  const accent = normalizeHex(analysis.accentColorHex, '#d4af37');

  switch (analysis.productCategory) {
    case 'footwear': {
      const style = (analysis.footwearStyle ||
        (gender === 'female' ? 'loafers' : 'sneakers')) as FootwearStyle | 'heels';
      actions.push({
        type: 'set_footwear',
        footwearStyle: style,
        colorHex: primary,
        soleColorHex: analysis.soleColorHex ? normalizeHex(analysis.soleColorHex, '#f1f5f9') : undefined,
      });
      actions.push({
        type: 'customize_product',
        target: 'shoes',
        primaryHex: primary,
        secondaryHex: analysis.soleColorHex || secondary,
        accentHex: accent,
        finish: analysis.materialFinish,
      });
      break;
    }
    case 'watch':
    case 'glasses':
    case 'bag':
    case 'belt':
    case 'jewelry':
    case 'headwear': {
      const accId =
        analysis.accessoryType ||
        resolveDefaultAccessoryForCategory(analysis.productCategory, gender);
      if (accId) {
        actions.push({
          type: 'toggle_accessory',
          accessory: accId,
          enabled: true,
          primaryHex: primary,
          secondaryHex: accent,
        });
      }
      if (analysis.productCategory !== 'headwear') {
        if (analysis.productCategory === 'watch') {
          const lumaOf = (hex: string) => {
            const c = new THREE.Color().setStyle(hex, THREE.SRGBColorSpace);
            return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
          };
          const titleLower = (analysis.detectedLabel || '').toLowerCase();
          // Pair metallic brighter/gold tone as watch case/bezel and dark matte tone as strap & dial
          const candidates = [primary, secondary, accent];
          const sortedByLuma = [...candidates].sort((a, b) => lumaOf(b) - lumaOf(a));
          const caseColor = titleLower.includes('gold')
            ? '#d4af37'
            : titleLower.includes('silver') || titleLower.includes('steel')
            ? '#dce2ea'
            : sortedByLuma[0];
          const strapColor = analysis.strapColorHex
            ? normalizeHex(analysis.strapColorHex, '#18181b')
            : titleLower.includes('black')
            ? '#18181b'
            : sortedByLuma[sortedByLuma.length - 1];
          const dialColor = titleLower.includes('black')
            ? '#18181b'
            : lumaOf(strapColor) < 0.35
            ? strapColor
            : '#18181b';

          actions.push({
            type: 'customize_product',
            target: 'watch',
            primaryHex: strapColor, // watchStrapHex
            secondaryHex: caseColor, // watchCaseHex
            accentHex: dialColor, // watchDialHex
            finish: 'metallic',
          });
        } else {
          actions.push({
            type: 'customize_product',
            target: analysis.productCategory,
            primaryHex: primary,
            secondaryHex:
              analysis.productCategory === 'glasses'
                ? analysis.glassTintHex || secondary
                : secondary,
            accentHex: accent,
            finish: analysis.materialFinish,
          });
        }
      }
      break;
    }
    case 'lower-garment': {
      if (
        analysis.bottomArchetype &&
        analysis.bottomArchetype !== 'none'
      ) {
        actions.push({
          type: 'set_bottom',
          bottom: analysis.bottomArchetype,
        });
      }
      actions.push({
        type: 'set_colors',
        secondaryHex: primary,
        target: 'lower',
      });
      break;
    }
    case 'upper-garment':
    case 'full-outfit': {
      if (
        analysis.garmentArchetype &&
        VALID_ARCHETYPES.has(analysis.garmentArchetype)
      ) {
        actions.push({
          type: 'set_garment',
          garment: analysis.garmentArchetype,
        });
      }
      actions.push({
        type: 'set_colors',
        primaryHex: primary,
        secondaryHex: secondary,
        target: analysis.productCategory === 'full-outfit' ? 'outfit' : 'upper',
      });
      if (analysis.recommendedFabric) {
        actions.push({
          type: 'set_fabric',
          fabric: analysis.recommendedFabric,
        });
      }
      if (analysis.patternType) {
        actions.push({
          type: 'set_pattern',
          patternType: analysis.patternType,
        });
      }
      break;
    }
  }

  return { actions, honestFallbackNote: null };
}

export function wardrobeItemToStudioActions(
  item: WardrobeItem,
  gender: AvatarGender
): { actions: Studio3DAction[]; honestFallbackNote: string | null } {
  const meta = item.productMeta;
  if (meta?.canMapCleanlyTo3D === false || meta?.productCategory === 'unsupported') {
    return {
      actions: [],
      honestFallbackNote:
        meta.honestPreviewNote ||
        'This saved item is shown as a 2D reference card because it cannot be cleanly mapped to the 3D avatar.',
    };
  }

  if (meta?.productCategory) {
    return productAnalysisToStudioActions(
      {
        success: true,
        productCategory: meta.productCategory as ProductAnalysisResult['productCategory'],
        garmentArchetype: meta.garmentArchetype as GarmentGeometryArchetype | undefined,
        bottomArchetype: meta.bottomArchetype as ProductAnalysisResult['bottomArchetype'],
        footwearStyle: (meta.footwearStyle || null) as FootwearStyle | 'heels' | null,
        accessoryType: meta.accessoryType || null,
        primaryColorHex: normalizeHex(item.colorHex, '#2c3e50'),
        secondaryColorHex: normalizeHex(meta.secondaryColorHex || item.colorHex, '#2c3e50'),
        accentColorHex: normalizeHex(meta.accentColorHex, '#d4af37'),
        strapColorHex: meta.strapColorHex,
        soleColorHex: meta.soleColorHex,
        glassTintHex: meta.glassTintHex,
        recommendedFabric: (item.fabric as FabricType) || 'cotton',
        patternType: (meta.patternType as PatternType3D) || 'solid',
        materialFinish: (meta.materialFinish as ProductAnalysisResult['materialFinish']) || 'matte',
        canMapCleanlyTo3D: true,
        honestPreviewNote: meta.honestPreviewNote || '',
        detectedLabel: item.title,
        suggestedWardrobeCategory: item.category,
      },
      gender
    );
  }

  // Fallback mapping for legacy WardrobeItems without productMeta
  const primary = normalizeHex(item.colorHex, '#2c3e50');
  const titleLower = `${item.title} ${item.notes || ''}`.toLowerCase();
  const actions: Studio3DAction[] = [];

  if (item.category === 'footwear') {
    const footwearStyle: FootwearStyle = titleLower.includes('sneaker')
      ? 'sneakers'
      : titleLower.includes('khussa')
      ? 'khussa'
      : titleLower.includes('chappal') || titleLower.includes('peshawari')
      ? 'peshawari-chappal'
      : titleLower.includes('loafer')
      ? 'loafers'
      : 'oxford';
    actions.push({ type: 'set_footwear', footwearStyle, colorHex: primary });
  } else if (item.category === 'bottom') {
    actions.push({
      type: 'set_bottom',
      bottom: titleLower.includes('jean') || titleLower.includes('denim')
        ? 'jeans'
        : titleLower.includes('skirt')
        ? 'skirt'
        : 'formal-trousers',
    });
    actions.push({ type: 'set_colors', secondaryHex: primary, target: 'lower' });
  } else if (item.category === 'dupatta') {
    actions.push({
      type: 'toggle_accessory',
      accessory: gender === 'female' ? 'female-chiffon-dupatta' : 'male-shawl',
      enabled: true,
      primaryHex: primary,
    });
  } else if (item.category === 'accessory') {
    const inferred = titleLower.includes('watch')
      ? 'watch'
      : titleLower.includes('glass') || titleLower.includes('sunglass') || titleLower.includes('shades')
      ? 'glasses'
      : titleLower.includes('bag') || titleLower.includes('clutch')
      ? 'bag'
      : titleLower.includes('belt')
      ? 'belt'
      : titleLower.includes('cap') || titleLower.includes('pakol') || titleLower.includes('turban')
      ? 'headwear'
      : 'jewelry';
    const accId = resolveDefaultAccessoryForCategory(inferred, gender);
    if (accId) {
      actions.push({ type: 'toggle_accessory', accessory: accId, enabled: true, primaryHex: primary });
    } else {
      return {
        actions: [],
        honestFallbackNote: 'This accessory is kept as a 2D wardrobe card because no exact 3D mesh matches it.',
      };
    }
  } else if (item.category === 'outerwear') {
    actions.push({
      type: 'set_garment',
      garment: titleLower.includes('waistcoat')
        ? 'waistcoat'
        : titleLower.includes('jacket')
        ? 'jacket'
        : 'blazer',
    });
    actions.push({ type: 'set_colors', primaryHex: primary, target: 'upper' });
  } else {
    actions.push({
      type: 'set_garment',
      garment: titleLower.includes('sherwani')
        ? 'sherwani'
        : titleLower.includes('shalwar')
        ? 'shalwar-kameez'
        : titleLower.includes('kurta')
        ? 'kurta'
        : titleLower.includes('anarkali')
        ? 'anarkali'
        : titleLower.includes('hoodie')
        ? 'hoodie'
        : titleLower.includes('sweater')
        ? 'sweater'
        : titleLower.includes('polo')
        ? 'polo-shirt'
        : titleLower.includes('t-shirt') || titleLower.includes('tshirt')
        ? 'tshirt'
        : 'casual-shirt',
    });
    actions.push({ type: 'set_colors', primaryHex: primary, target: 'upper' });
  }

  return { actions, honestFallbackNote: null };
}
