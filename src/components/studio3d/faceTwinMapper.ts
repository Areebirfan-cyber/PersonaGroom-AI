import * as THREE from 'three';
import { AvatarGender } from './types';
import { FaceAnalysisResult, FaceLandmarksNormalized } from './studioActions';

/**
 * Verified Rocketbox biped head UV landmark coordinates (top-to-bottom canvas space, flipY = false).
 * Measured directly via MeshoptDecoder across public/models/male.glb and public/models/female.glb.
 */
export interface RocketboxFaceUVAnchors {
  foreheadTop: [number, number];
  browLeft: [number, number];
  browCenter: [number, number];
  browRight: [number, number];
  templeLeft: [number, number];
  templeRight: [number, number];
  eyeLeft: [number, number];
  eyeRight: [number, number];
  noseBridge: [number, number];
  noseTip: [number, number];
  cheekLeft: [number, number];
  cheekRight: [number, number];
  mouthLeft: [number, number];
  mouthCenter: [number, number];
  mouthRight: [number, number];
  jawLeft: [number, number];
  jawRight: [number, number];
  chin: [number, number];
}

export function getRocketboxFaceUVAnchors(gender: AvatarGender): RocketboxFaceUVAnchors {
  const isMale = gender === 'male';
  return {
    foreheadTop: [0.500, isMale ? 0.148 : 0.144],
    browLeft: [0.422, isMale ? 0.244 : 0.246],
    browCenter: [0.500, isMale ? 0.248 : 0.250],
    browRight: [0.578, isMale ? 0.244 : 0.246],
    templeLeft: [isMale ? 0.342 : 0.354, 0.265],
    templeRight: [isMale ? 0.658 : 0.646, 0.265],
    eyeLeft: [0.429, isMale ? 0.283 : 0.284],
    eyeRight: [0.571, isMale ? 0.283 : 0.284],
    noseBridge: [0.500, 0.292],
    noseTip: [0.500, isMale ? 0.346 : 0.347],
    cheekLeft: [isMale ? 0.362 : 0.372, 0.360],
    cheekRight: [isMale ? 0.638 : 0.628, 0.360],
    mouthLeft: [0.440, 0.407],
    mouthCenter: [0.500, 0.407],
    mouthRight: [0.560, 0.407],
    jawLeft: [isMale ? 0.382 : 0.390, isMale ? 0.452 : 0.448],
    jawRight: [isMale ? 0.618 : 0.610, isMale ? 0.452 : 0.448],
    chin: [0.500, isMale ? 0.496 : 0.490],
  };
}

export function derivePhotoControlPoints(
  lm: FaceLandmarksNormalized,
  width: number,
  height: number
): Record<keyof RocketboxFaceUVAnchors, [number, number]> {
  const eyeCenterX = (lm.leftEyeX + lm.rightEyeX) * 0.5;
  const eyeCenterY = (lm.leftEyeY + lm.rightEyeY) * 0.5;
  const faceW = Math.max(0.14, lm.faceRightX - lm.faceLeftX);
  const browY = THREE.MathUtils.lerp(eyeCenterY, lm.foreheadY, 0.28);

  const px = (nx: number, ny: number): [number, number] => [
    THREE.MathUtils.clamp(nx, 0.01, 0.99) * width,
    THREE.MathUtils.clamp(ny, 0.01, 0.99) * height,
  ];

  return {
    foreheadTop: px(eyeCenterX, lm.foreheadY),
    browLeft: px(lm.leftEyeX, browY),
    browCenter: px(eyeCenterX, browY),
    browRight: px(lm.rightEyeX, browY),
    templeLeft: px(lm.faceLeftX, eyeCenterY),
    templeRight: px(lm.faceRightX, eyeCenterY),
    eyeLeft: px(lm.leftEyeX, lm.leftEyeY),
    eyeRight: px(lm.rightEyeX, lm.rightEyeY),
    noseBridge: px(eyeCenterX, THREE.MathUtils.lerp(eyeCenterY, lm.noseTipY, 0.2)),
    noseTip: px(lm.noseTipX, lm.noseTipY),
    cheekLeft: px(lm.faceLeftX + faceW * 0.14, THREE.MathUtils.lerp(eyeCenterY, lm.mouthCenterY, 0.65)),
    cheekRight: px(lm.faceRightX - faceW * 0.14, THREE.MathUtils.lerp(eyeCenterY, lm.mouthCenterY, 0.65)),
    mouthLeft: px(lm.mouthLeftX, lm.mouthLeftY),
    mouthCenter: px(lm.noseTipX, lm.mouthCenterY),
    mouthRight: px(lm.mouthRightX, lm.mouthRightY),
    jawLeft: px(lm.faceLeftX + faceW * 0.22, THREE.MathUtils.lerp(lm.mouthCenterY, lm.chinY, 0.55)),
    jawRight: px(lm.faceRightX - faceW * 0.22, THREE.MathUtils.lerp(lm.mouthCenterY, lm.chinY, 0.55)),
    chin: px(lm.chinX, lm.chinY),
  };
}

const FACE_TRIANGLES: Array<[keyof RocketboxFaceUVAnchors, keyof RocketboxFaceUVAnchors, keyof RocketboxFaceUVAnchors]> = [
  ['foreheadTop', 'templeLeft', 'browLeft'],
  ['foreheadTop', 'browLeft', 'browCenter'],
  ['foreheadTop', 'browCenter', 'browRight'],
  ['foreheadTop', 'browRight', 'templeRight'],
  ['templeLeft', 'eyeLeft', 'browLeft'],
  ['browLeft', 'eyeLeft', 'noseBridge'],
  ['browLeft', 'noseBridge', 'browCenter'],
  ['browCenter', 'noseBridge', 'browRight'],
  ['browRight', 'noseBridge', 'eyeRight'],
  ['browRight', 'eyeRight', 'templeRight'],
  ['templeLeft', 'cheekLeft', 'eyeLeft'],
  ['eyeLeft', 'cheekLeft', 'noseTip'],
  ['eyeLeft', 'noseTip', 'noseBridge'],
  ['noseBridge', 'noseTip', 'eyeRight'],
  ['eyeRight', 'noseTip', 'cheekRight'],
  ['eyeRight', 'cheekRight', 'templeRight'],
  ['cheekLeft', 'mouthLeft', 'noseTip'],
  ['noseTip', 'mouthLeft', 'mouthCenter'],
  ['noseTip', 'mouthCenter', 'mouthRight'],
  ['noseTip', 'mouthRight', 'cheekRight'],
  ['cheekLeft', 'jawLeft', 'mouthLeft'],
  ['mouthLeft', 'jawLeft', 'chin'],
  ['mouthLeft', 'chin', 'mouthCenter'],
  ['mouthCenter', 'chin', 'mouthRight'],
  ['mouthRight', 'chin', 'jawRight'],
  ['cheekRight', 'mouthRight', 'jawRight'],
];

function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement,
  s0: [number, number],
  s1: [number, number],
  s2: [number, number],
  d0: [number, number],
  d1: [number, number],
  d2: [number, number]
): void {
  const denom = s0[0] * (s1[1] - s2[1]) + s1[0] * (s2[1] - s0[1]) + s2[0] * (s0[1] - s1[1]);
  if (Math.abs(denom) < 1e-4) return;

  // Slightly expand destination triangle outward (~0.6px) to eliminate anti-aliased hairline gaps
  const cx = (d0[0] + d1[0] + d2[0]) / 3;
  const cy = (d0[1] + d1[1] + d2[1]) / 3;
  const expand = (p: [number, number]): [number, number] => {
    const dx = p[0] - cx;
    const dy = p[1] - cy;
    const len = Math.hypot(dx, dy) || 1;
    return [p[0] + (dx / len) * 0.75, p[1] + (dy / len) * 0.75];
  };
  const e0 = expand(d0);
  const e1 = expand(d1);
  const e2 = expand(d2);

  const a = (d0[0] * (s1[1] - s2[1]) + d1[0] * (s2[1] - s0[1]) + d2[0] * (s0[1] - s1[1])) / denom;
  const b = (d0[1] * (s1[1] - s2[1]) + d1[1] * (s2[1] - s0[1]) + d2[1] * (s0[1] - s1[1])) / denom;
  const c = (d0[0] * (s2[0] - s1[0]) + d1[0] * (s0[0] - s2[0]) + d2[0] * (s1[0] - s0[0])) / denom;
  const d = (d0[1] * (s2[0] - s1[0]) + d1[1] * (s0[0] - s2[0]) + d2[1] * (s1[0] - s0[0])) / denom;
  const e =
    (d0[0] * (s1[0] * s2[1] - s2[0] * s1[1]) +
      d1[0] * (s2[0] * s0[1] - s0[0] * s2[1]) +
      d2[0] * (s0[0] * s1[1] - s1[0] * s0[1])) /
    denom;
  const f =
    (d0[1] * (s1[0] * s2[1] - s2[0] * s1[1]) +
      d1[1] * (s2[0] * s0[1] - s0[0] * s2[1]) +
      d2[1] * (s0[0] * s1[1] - s1[0] * s0[1])) /
    denom;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(e0[0], e0[1]);
  ctx.lineTo(e1[0], e1[1]);
  ctx.lineTo(e2[0], e2[1]);
  ctx.closePath();
  ctx.clip();
  ctx.transform(a, b, c, d, e, f);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function sampleRegionAvgRgb(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  cx: number,
  cy: number,
  radiusPx: number
): [number, number, number] {
  const x0 = Math.max(0, Math.floor(cx - radiusPx));
  const x1 = Math.min(w - 1, Math.ceil(cx + radiusPx));
  const y0 = Math.max(0, Math.floor(cy - radiusPx));
  const y1 = Math.min(h - 1, Math.ceil(cy + radiusPx));
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;
  for (let y = y0; y <= y1; y += 2) {
    for (let x = x0; x <= x1; x += 2) {
      const i = (y * w + x) * 4;
      if (data[i + 3] < 20) continue;
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
      count++;
    }
  }
  if (!count) return [196, 152, 124];
  return [r / count, g / count, b / count];
}

/**
 * Crops the uploaded photo into an aspect-ratio-preserved square canvas centered on the detected
 * face so non-square photos never stretch vertically or horizontally during UV warping.
 */
function createCenteredFaceCropCanvas(
  img: HTMLImageElement,
  lm: FaceLandmarksNormalized
): { canvas: HTMLCanvasElement; landmarks: FaceLandmarksNormalized } {
  const srcW = Math.max(1, img.naturalWidth || img.width);
  const srcH = Math.max(1, img.naturalHeight || img.height);

  const eyeCenterX = (lm.leftEyeX + lm.rightEyeX) * 0.5 * srcW;
  const eyeCenterY = (lm.leftEyeY + lm.rightEyeY) * 0.5 * srcH;
  const rawFaceW = Math.max(srcW * 0.12, (lm.faceRightX - lm.faceLeftX) * srcW);
  const coreEyeSpan = Math.max(srcW * 0.08, Math.abs(lm.rightEyeX - lm.leftEyeX) * srcW);
  const coreVertical = Math.max(srcH * 0.10, (lm.mouthCenterY - (lm.leftEyeY + lm.rightEyeY) * 0.5) * srcH);

  // Tight square crop centered on eyes-nose-lips core (excludes hair & background edges)
  const side = Math.max(coreEyeSpan * 2.55, coreVertical * 2.35, rawFaceW * 1.18, 64);
  const centerX = THREE.MathUtils.lerp(eyeCenterX, lm.noseTipX * srcW, 0.35);
  const centerY = eyeCenterY * 0.42 + lm.noseTipY * srcH * 0.24 + lm.mouthCenterY * srcH * 0.34;

  const cropX = centerX - side * 0.5;
  const cropY = centerY - side * 0.5;

  const outSize = 512;
  const scale = outSize / side;
  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = outSize;
  cropCanvas.height = outSize;
  const cCtx = cropCanvas.getContext('2d');
  if (cCtx) {
    // Fill edge-padding with a neutral warm skin-adjacent fallback only if crop extends outside photo
    cCtx.fillStyle = '#c89b7d';
    cCtx.fillRect(0, 0, outSize, outSize);
    cCtx.drawImage(
      img,
      -cropX * scale,
      -cropY * scale,
      srcW * scale,
      srcH * scale
    );
  }

  const remapX = (nx: number): number =>
    THREE.MathUtils.clamp((nx * srcW - cropX) / side, 0.02, 0.98);
  const remapY = (ny: number): number =>
    THREE.MathUtils.clamp((ny * srcH - cropY) / side, 0.02, 0.98);

  return {
    canvas: cropCanvas,
    landmarks: {
      leftEyeX: remapX(lm.leftEyeX),
      leftEyeY: remapY(lm.leftEyeY),
      rightEyeX: remapX(lm.rightEyeX),
      rightEyeY: remapY(lm.rightEyeY),
      noseTipX: remapX(lm.noseTipX),
      noseTipY: remapY(lm.noseTipY),
      mouthLeftX: remapX(lm.mouthLeftX),
      mouthLeftY: remapY(lm.mouthLeftY),
      mouthRightX: remapX(lm.mouthRightX),
      mouthRightY: remapY(lm.mouthRightY),
      mouthCenterY: remapY(lm.mouthCenterY),
      chinX: remapX(lm.chinX),
      chinY: remapY(lm.chinY),
      foreheadY: remapY(lm.foreheadY),
      faceLeftX: remapX(lm.faceLeftX),
      faceRightX: remapX(lm.faceRightX),
    },
  };
}

/**
 * Generates an accurate piecewise-warped, tone-calibrated, softly feathered Rocketbox face UV composite
 * onto a cloned 2D canvas preserving original scalp, ears, eyes, and neck seams cleanly.
 */
export async function buildRocketboxFaceTwinTexture(params: {
  baseHeadMap: THREE.Texture | null;
  gender: AvatarGender;
  photoDataUrl: string;
  analysis: FaceAnalysisResult;
  blendIntensity?: number;
  fitOffsetX?: number;
  fitOffsetY?: number;
  fitScale?: number;
  targetSkinHex?: string;
}): Promise<{
  texture: THREE.CanvasTexture;
  previewDataUrl: string;
  sampledSkinHex: string;
}> {
  const {
    baseHeadMap,
    gender,
    photoDataUrl,
    analysis,
    blendIntensity = 0.6,
    fitOffsetX = 0,
    fitOffsetY = 0,
    fitScale = 1,
    targetSkinHex,
  } = params;
  const userImg = await loadHtmlImage(photoDataUrl);
  const { canvas: centeredCrop, landmarks: croppedLm } = createCenteredFaceCropCanvas(
    userImg,
    analysis.landmarks
  );

  const texSize = 1024;
  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = texSize;
  baseCanvas.height = texSize;
  const baseCtx = baseCanvas.getContext('2d');
  if (!baseCtx) throw new Error('2D canvas unavailable');

  // Draw original Rocketbox head albedo texture into baseCanvas
  const baseImage = baseHeadMap?.image as
    | HTMLImageElement
    | HTMLCanvasElement
    | ImageBitmap
    | undefined;
  if (baseImage) {
    baseCtx.drawImage(baseImage as CanvasImageSource, 0, 0, texSize, texSize);
  } else {
    baseCtx.fillStyle = targetSkinHex || analysis.skinToneHex || '#d8a987';
    baseCtx.fillRect(0, 0, texSize, texSize);
  }

  // Render piecewise triangle-warped user face onto temporary layer using aspect-preserved crop
  const warpCanvas = document.createElement('canvas');
  warpCanvas.width = texSize;
  warpCanvas.height = texSize;
  const warpCtx = warpCanvas.getContext('2d');
  if (!warpCtx) throw new Error('2D canvas unavailable');

  const uvAnchors = getRocketboxFaceUVAnchors(gender);
  const srcPts = derivePhotoControlPoints(croppedLm, centeredCrop.width, centeredCrop.height);

  // Automatic optimal UV scale & centering derived from detected face proportions
  const srcFaceW = Math.max(0.08, croppedLm.faceRightX - croppedLm.faceLeftX);
  const srcEyeToMouth = Math.max(0.08, croppedLm.mouthCenterY - (croppedLm.leftEyeY + croppedLm.rightEyeY) * 0.5);
  const srcAspect = srcFaceW / srcEyeToMouth;
  const uvFaceW = uvAnchors.templeRight[0] - uvAnchors.templeLeft[0];
  const uvEyeToMouth = uvAnchors.mouthCenter[1] - uvAnchors.eyeLeft[1];
  const uvAspect = uvFaceW / Math.max(0.04, uvEyeToMouth);
  const autoScale = THREE.MathUtils.clamp(1.0 + (uvAspect / Math.max(1.2, srcAspect) - 1.0) * 0.14, 0.94, 1.06);

  const srcEyeMidX = (croppedLm.leftEyeX + croppedLm.rightEyeX) * 0.5;
  const srcFaceMidX = (croppedLm.faceLeftX + croppedLm.faceRightX) * 0.5;
  const autoShiftX = THREE.MathUtils.clamp((srcFaceMidX - srcEyeMidX) * 0.35, -0.02, 0.02) * texSize * 0.25;
  const autoShiftY = THREE.MathUtils.clamp(((croppedLm.foreheadY + croppedLm.chinY) * 0.5 - 0.5) * 0.18, -0.02, 0.02) * texSize * 0.25;

  const safeScale = THREE.MathUtils.clamp(fitScale * autoScale, 0.85, 1.2);
  const safeOffsetX = THREE.MathUtils.clamp(fitOffsetX, -0.18, 0.18) * texSize * 0.25 + autoShiftX;
  const safeOffsetY = THREE.MathUtils.clamp(fitOffsetY, -0.18, 0.18) * texSize * 0.25 + autoShiftY;

  const baseCenterX = 0.50 * texSize;
  const baseCenterY = 0.328 * texSize;

  const dstPts = {} as Record<keyof RocketboxFaceUVAnchors, [number, number]>;
  (Object.keys(uvAnchors) as Array<keyof RocketboxFaceUVAnchors>).forEach((k) => {
    const ux = uvAnchors[k][0] * texSize;
    const uy = uvAnchors[k][1] * texSize;
    dstPts[k] = [
      baseCenterX + (ux - baseCenterX) * safeScale + safeOffsetX,
      baseCenterY + (uy - baseCenterY) * safeScale + safeOffsetY,
    ];
  });

  for (const [k0, k1, k2] of FACE_TRIANGLES) {
    drawTexturedTriangle(
      warpCtx,
      centeredCrop,
      srcPts[k0],
      srcPts[k1],
      srcPts[k2],
      dstPts[k0],
      dstPts[k1],
      dstPts[k2]
    );
  }

  // Color-match warped cheek luminance/warmth smoothly toward original Rocketbox base albedo
  // (with gentle warmth bias from targetSkinHex when auto-match is enabled) so the head shader
  // blends cleanly with neck, ears, and hands without overly bright/washed-out patches.
  const baseImgData = baseCtx.getImageData(0, 0, texSize, texSize);
  const warpImgData = warpCtx.getImageData(0, 0, texSize, texSize);

  const lCheekDst = dstPts.cheekLeft;
  const rCheekDst = dstPts.cheekRight;
  const baseL = sampleRegionAvgRgb(baseImgData.data, texSize, texSize, uvAnchors.cheekLeft[0] * texSize, uvAnchors.cheekLeft[1] * texSize, 22);
  const baseR = sampleRegionAvgRgb(baseImgData.data, texSize, texSize, uvAnchors.cheekRight[0] * texSize, uvAnchors.cheekRight[1] * texSize, 22);
  const baseAvg: [number, number, number] = [
    (baseL[0] + baseR[0]) * 0.5,
    (baseL[1] + baseR[1]) * 0.5,
    (baseL[2] + baseR[2]) * 0.5,
  ];

  const warpL = sampleRegionAvgRgb(warpImgData.data, texSize, texSize, lCheekDst[0], lCheekDst[1], 22);
  const warpR = sampleRegionAvgRgb(warpImgData.data, texSize, texSize, rCheekDst[0], rCheekDst[1], 22);
  const warpAvg: [number, number, number] = [
    (warpL[0] + warpR[0]) * 0.5,
    (warpL[1] + warpR[1]) * 0.5,
    (warpL[2] + warpR[2]) * 0.5,
  ];

  // Subtle warmth ratio harmonization toward matched swatch (avoiding double-tint with material.color)
  let warmthMulR = 1.0;
  let warmthMulG = 1.0;
  let warmthMulB = 1.0;
  if (targetSkinHex && /^#[0-9a-f]{6}$/i.test(targetSkinHex)) {
    const tr = parseInt(targetSkinHex.slice(1, 3), 16);
    const tg = parseInt(targetSkinHex.slice(3, 5), 16);
    const tb = parseInt(targetSkinHex.slice(5, 7), 16);
    const tLuma = Math.max(18, 0.299 * tr + 0.587 * tg + 0.114 * tb);
    const bLuma = Math.max(18, 0.299 * baseAvg[0] + 0.587 * baseAvg[1] + 0.114 * baseAvg[2]);
    // Extract chromaticity balance only (keeps albedo brightness aligned with base texture)
    warmthMulR = THREE.MathUtils.lerp(1.0, (tr / tLuma) / Math.max(0.4, baseAvg[0] / bLuma), 0.18);
    warmthMulG = THREE.MathUtils.lerp(1.0, (tg / tLuma) / Math.max(0.4, baseAvg[1] / bLuma), 0.18);
    warmthMulB = THREE.MathUtils.lerp(1.0, (tb / tLuma) / Math.max(0.4, baseAvg[2] / bLuma), 0.18);
  }

  // Conservative gain clamp prevents bright flash photos from washing out or dark shadows from clipping
  const rawGainR = (baseAvg[0] / Math.max(28, warpAvg[0])) * warmthMulR;
  const rawGainG = (baseAvg[1] / Math.max(28, warpAvg[1])) * warmthMulG;
  const rawGainB = (baseAvg[2] / Math.max(28, warpAvg[2])) * warmthMulB;
  const gainR = THREE.MathUtils.clamp(THREE.MathUtils.lerp(1.0, rawGainR, 0.88), 0.66, 1.28);
  const gainG = THREE.MathUtils.clamp(THREE.MathUtils.lerp(1.0, rawGainG, 0.88), 0.66, 1.28);
  const gainB = THREE.MathUtils.clamp(THREE.MathUtils.lerp(1.0, rawGainB, 0.88), 0.66, 1.28);

  // Tight eyes-nose-lips core elliptical feather mask (lets 3D head jawline, hair & lighting show through)
  const maskCenterX = baseCenterX + safeOffsetX * 0.55;
  const maskCenterY = baseCenterY + 0.012 * texSize + safeOffsetY * 0.55;
  const maskScale = THREE.MathUtils.clamp(safeScale, 0.85, 1.12);
  const rx = 0.108 * texSize * maskScale;
  const ry = 0.122 * texSize * maskScale;

  const outData = baseImgData.data;
  const srcData = warpImgData.data;
  const alphaBoost = THREE.MathUtils.clamp(blendIntensity, 0.3, 0.85);

  for (let y = 0; y < texSize; y++) {
    for (let x = 0; x < texSize; x++) {
      const idx = (y * texSize + x) * 4;
      const sa = srcData[idx + 3];
      if (sa < 8) continue;

      // Soft radial elliptical feather centered on the eyes-nose-lips core region
      const dx = (x - maskCenterX) / rx;
      const dy = (y - maskCenterY) / ry;
      const d = Math.hypot(dx, dy);
      if (d >= 1.0) continue;

      const edgeFeather =
        d < 0.36
          ? 1.0
          : Math.max(0, Math.min(1, 1 - (d - 0.36) / 0.64));
      const smoothStep = edgeFeather * edgeFeather * (3 - 2 * edgeFeather);
      const smoothW = Math.pow(smoothStep, 1.35) * (sa / 255) * alphaBoost;

      // Protect Rocketbox eye sclera/eyelid geometry smoothly around eye slits
      const leDist = Math.hypot((x - dstPts.eyeLeft[0]) / (0.025 * texSize), (y - dstPts.eyeLeft[1]) / (0.013 * texSize));
      const reDist = Math.hypot((x - dstPts.eyeRight[0]) / (0.025 * texSize), (y - dstPts.eyeRight[1]) / (0.013 * texSize));
      const eyeInnerDist = Math.min(leDist, reDist);
      const eyeMaskWeight =
        eyeInnerDist < 0.82
          ? 0.22
          : eyeInnerDist < 1.28
            ? THREE.MathUtils.lerp(0.22, 1.0, (eyeInnerDist - 0.82) / 0.46)
            : 1.0;

      const w = smoothW * eyeMaskWeight;
      if (w <= 0.005) continue;

      let tr = srcData[idx] * gainR;
      let tg = srcData[idx + 1] * gainG;
      let tb = srcData[idx + 2] * gainB;

      // Subtle contrast + warmth so studio key light preserves skin richness instead of washing out
      tr = (124 + (tr - 124) * 1.08) * 1.03;
      tg = (124 + (tg - 124) * 1.08) * 1.0;
      tb = (124 + (tb - 124) * 1.08) * 0.95;

      // 0.82 brightness multiplier prevents white glare blowout under showroom lighting
      tr *= 0.82;
      tg *= 0.82;
      tb *= 0.82;

      // Gentle highlight soft-knee compression for forehead/cheek/nose highlights
      const luma = 0.299 * tr + 0.587 * tg + 0.114 * tb;
      if (luma > 165) {
        const compressed = 165 + (luma - 165) * 0.42;
        const k = compressed / luma;
        tr *= k;
        tg *= k;
        tb *= k;
      }

      tr = THREE.MathUtils.clamp(THREE.MathUtils.lerp(luma, tr, 0.96), 0, 255);
      tg = THREE.MathUtils.clamp(THREE.MathUtils.lerp(luma, tg, 0.96), 0, 255);
      tb = THREE.MathUtils.clamp(THREE.MathUtils.lerp(luma, tb, 0.96), 0, 255);

      outData[idx] = Math.round(outData[idx] * (1 - w) + tr * w);
      outData[idx + 1] = Math.round(outData[idx + 1] * (1 - w) + tg * w);
      outData[idx + 2] = Math.round(outData[idx + 2] * (1 - w) + tb * w);
    }
  }

  baseCtx.putImageData(baseImgData, 0, 0);

  const composedTexture = new THREE.CanvasTexture(baseCanvas);
  composedTexture.colorSpace = THREE.SRGBColorSpace;
  composedTexture.flipY = false;
  composedTexture.needsUpdate = true;

  // Generate crisp front-face core preview (u: 0.36..0.64, v: 0.19..0.49)
  const previewCanvas = document.createElement('canvas');
  previewCanvas.width = 256;
  previewCanvas.height = 256;
  const pCtx = previewCanvas.getContext('2d');
  if (pCtx) {
    pCtx.drawImage(
      baseCanvas,
      0.36 * texSize,
      0.19 * texSize,
      0.28 * texSize,
      0.30 * texSize,
      0,
      0,
      256,
      256
    );
  }

  const rHex = Math.round(THREE.MathUtils.clamp(warpAvg[0], 0, 255))
    .toString(16)
    .padStart(2, '0');
  const gHex = Math.round(THREE.MathUtils.clamp(warpAvg[1], 0, 255))
    .toString(16)
    .padStart(2, '0');
  const bHex = Math.round(THREE.MathUtils.clamp(warpAvg[2], 0, 255))
    .toString(16)
    .padStart(2, '0');

  return {
    texture: composedTexture,
    previewDataUrl: previewCanvas.toDataURL('image/jpeg', 0.88),
    sampledSkinHex: `#${rHex}${gHex}${bHex}`,
  };
}

/**
 * Generates an accurate target-vs-base RGB skin tone multiplier so ANY chosen or extracted
 * skin tone hex renders faithfully across face (excluding eye sclera), hands, neck, forearms, and ankles.
 */
export function computeSkinScaleColor(
  targetHex: string,
  baseSkin: THREE.Color
): THREE.Color {
  if (!targetHex || targetHex.toLowerCase() === '#ffffff') {
    return new THREE.Color('#ffffff');
  }
  const target = new THREE.Color(targetHex);
  const eps = 0.04;
  // Compare in linear RGB because Three.js Material.color multiplies linear texture texels!
  const rRatio = THREE.MathUtils.clamp(target.r / Math.max(eps, baseSkin.r), 0.22, 1.85);
  const gRatio = THREE.MathUtils.clamp(target.g / Math.max(eps, baseSkin.g), 0.22, 1.85);
  const bRatio = THREE.MathUtils.clamp(target.b / Math.max(eps, baseSkin.b), 0.22, 1.85);
  const out = new THREE.Color();
  out.setRGB(rRatio, gRatio, bRatio, THREE.LinearSRGBColorSpace);
  return out;
}
