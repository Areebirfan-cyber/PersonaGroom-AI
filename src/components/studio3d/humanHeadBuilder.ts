import * as THREE from 'three';
import { AvatarLandmarks } from './avatarBuilder';

export interface HumanHeadPack {
  group: THREE.Group;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
  setHairTucked: (tucked: boolean) => void;
}

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Exact inverse UV projection matching buildDetailedHumanHead's sphere parameterization:
 * u = 0.5 -> theta = PI/2 (+Z, exact center of face)
 * v = 1.0 -> yFrac = 1 (crown, canvas py = 0); v = 0.0 -> yFrac = 0 (chin, canvas py = H)
 */
function faceUVFromAngles(yFrac: number, theta: number, w: number, h: number): { x: number; y: number } {
  const clampedY = THREE.MathUtils.clamp(yFrac, 0, 1);
  const phi = Math.acos(1 - 2 * clampedY);
  const v = phi / Math.PI;
  let u = theta / (Math.PI * 2) + 0.25;
  u = ((u % 1) + 1) % 1;
  return { x: u * w, y: (1 - v) * h };
}

/**
 * High-resolution 256x256 lifelike iris texture with dark limbal ring,
 * radial stroma fibers, warm hazel-amber inner collarette, and crisp dual catchlights.
 */
function createIrisTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;

    // Deep espresso outer limbus -> rich chestnut iris -> warm amber inner ring -> deep pupil
    const grad = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.5);
    grad.addColorStop(0.0, '#070504');
    grad.addColorStop(0.24, '#090605');
    grad.addColorStop(0.29, '#6a4021');
    grad.addColorStop(0.46, '#4b2a16');
    grad.addColorStop(0.74, '#2d190d');
    grad.addColorStop(0.89, '#160d08');
    grad.addColorStop(0.96, '#0a0604');
    grad.addColorStop(1.0, '#050302');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Fine organic radial iris stroma fibers & crypts
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 120; i++) {
      const ang = (i / 120) * Math.PI * 2 + (hash2(i, 3.1) - 0.5) * 0.04;
      const rStart = size * (0.145 + hash2(i, 7.2) * 0.03);
      const rEnd = size * (0.41 + hash2(i, 11.4) * 0.05);
      const warmth = hash2(i, 19.7);
      ctx.strokeStyle =
        warmth > 0.65
          ? 'rgba(168, 108, 56, 0.28)'
          : warmth > 0.35
          ? 'rgba(110, 66, 32, 0.24)'
          : 'rgba(16, 9, 6, 0.34)';
      ctx.lineWidth = 1.0 + hash2(i, 23.3) * 1.4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * rStart, Math.sin(ang) * rStart);
      const midAng = ang + (hash2(i, 29.1) - 0.5) * 0.05;
      const rMid = (rStart + rEnd) * 0.5;
      ctx.quadraticCurveTo(
        Math.cos(midAng) * rMid,
        Math.sin(midAng) * rMid,
        Math.cos(ang) * rEnd,
        Math.sin(ang) * rEnd
      );
      ctx.stroke();
    }

    // Crisp pupil core
    ctx.fillStyle = '#040303';
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.145, 0, Math.PI * 2);
    ctx.fill();

    // Soft upper eyelid cast shadow across top of iris for authentic depth
    const topShade = ctx.createLinearGradient(0, -size * 0.5, 0, -size * 0.05);
    topShade.addColorStop(0.0, 'rgba(6, 4, 3, 0.62)');
    topShade.addColorStop(1.0, 'rgba(6, 4, 3, 0)');
    ctx.fillStyle = topShade;
    ctx.fillRect(-size * 0.5, -size * 0.5, size, size * 0.45);

    // Subtle softbox window catchlight + secondary lower fill glint
    ctx.fillStyle = 'rgba(255, 250, 242, 0.88)';
    ctx.beginPath();
    ctx.ellipse(-size * 0.13, -size * 0.14, size * 0.072, size * 0.055, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(218, 232, 255, 0.44)';
    ctx.beginPath();
    ctx.arc(size * 0.13, size * 0.12, size * 0.032, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Natural warm ivory sclera texture with soft upper-lid AO shadow & delicate corner tint.
 */
function createScleraTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#efe7dc';
    ctx.fillRect(0, 0, w, h);

    // Faint warm pinkish corner sclera blush
    const sideL = ctx.createRadialGradient(0, h * 0.5, 2, 0, h * 0.5, w * 0.36);
    sideL.addColorStop(0, 'rgba(182, 108, 102, 0.36)');
    sideL.addColorStop(1, 'rgba(182, 108, 102, 0)');
    ctx.fillStyle = sideL;
    ctx.fillRect(0, 0, w, h);

    const sideR = ctx.createRadialGradient(w, h * 0.5, 2, w, h * 0.5, w * 0.36);
    sideR.addColorStop(0, 'rgba(182, 108, 102, 0.36)');
    sideR.addColorStop(1, 'rgba(182, 108, 102, 0)');
    ctx.fillStyle = sideR;
    ctx.fillRect(0, 0, w, h);

    // Natural upper eyelid cast shadow on sclera
    const lidAO = ctx.createLinearGradient(0, 0, 0, h * 0.58);
    lidAO.addColorStop(0.0, 'rgba(42, 26, 20, 0.50)');
    lidAO.addColorStop(0.45, 'rgba(42, 26, 20, 0.16)');
    lidAO.addColorStop(1.0, 'rgba(42, 26, 20, 0)');
    ctx.fillStyle = lidAO;
    ctx.fillRect(0, 0, w, h * 0.58);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural 512x512 anisotropic hair strand texture (albedo + bump + roughness)
 * so every tapered ribbon lock reads as fine silky dark-brown/black human hair strands.
 */
function createHairTextureSet(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const s = 512;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = s;
  albedoCanvas.height = s;
  const aCtx = albedoCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = s;
  bumpCanvas.height = s;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = s;
  roughCanvas.height = s;
  const rCtx = roughCanvas.getContext('2d');

  if (aCtx && bCtx && rCtx) {
    // Rich dark espresso base with subtle root-to-tip variation
    const rootGrad = aCtx.createLinearGradient(0, 0, s, 0);
    rootGrad.addColorStop(0.0, '#100b09');
    rootGrad.addColorStop(0.18, '#1a120e');
    rootGrad.addColorStop(0.55, '#221712');
    rootGrad.addColorStop(1.0, '#140e0b');
    aCtx.fillStyle = rootGrad;
    aCtx.fillRect(0, 0, s, s);

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, s, s);

    rCtx.fillStyle = '#888888';
    rCtx.fillRect(0, 0, s, s);

    // Draw hundreds of fine horizontal strand fibers along ribbon U axis
    for (let i = 0; i < 420; i++) {
      const y = hash2(i, 1.3) * s;
      const tone = hash2(i, 4.7);
      const thick = 0.8 + hash2(i, 8.9) * 1.9;
      const waveAmp = (hash2(i, 13.1) - 0.5) * 4.5;

      const strandCol =
        tone > 0.82
          ? 'rgba(72, 49, 36, 0.55)'
          : tone > 0.52
          ? 'rgba(42, 29, 22, 0.50)'
          : 'rgba(10, 7, 5, 0.62)';
      aCtx.strokeStyle = strandCol;
      aCtx.lineWidth = thick;
      aCtx.beginPath();
      aCtx.moveTo(0, y);
      aCtx.bezierCurveTo(s * 0.33, y + waveAmp, s * 0.66, y - waveAmp, s, y);
      aCtx.stroke();

      const bVal = Math.round(92 + tone * 118);
      bCtx.strokeStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.lineWidth = thick * 1.05;
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.bezierCurveTo(s * 0.33, y + waveAmp, s * 0.66, y - waveAmp, s, y);
      bCtx.stroke();

      const rVal = Math.round(92 + (1 - tone) * 86);
      rCtx.strokeStyle = `rgb(${rVal},${rVal},${rVal})`;
      rCtx.lineWidth = thick * 1.1;
      rCtx.beginPath();
      rCtx.moveTo(0, y);
      rCtx.bezierCurveTo(s * 0.33, y + waveAmp, s * 0.66, y - waveAmp, s, y);
      rCtx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 8;

  return { map, bumpMap, roughnessMap };
}

/**
 * Generates a high-resolution 1024x1024 procedural human face albedo, roughness,
 * and micro-bump texture set aligned pixel-for-pixel to evaluateHeadPoint's UVs.
 * Includes warm blush, orbital AO, nasal wings/nostrils, natural vermilion lips,
 * feathered eyebrow hairs, hairline baby-hairs, and subtle Male jawline stubble.
 */
function createFaceTextureSet(
  lm: AvatarLandmarks,
  skinHex: string
): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const isMale = lm.gender === 'male';
  const W = 1024;
  const H = 1024;
  const base = new THREE.Color(skinHex);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = W;
  albedoCanvas.height = H;
  const ctx = albedoCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = W;
  roughCanvas.height = H;
  const rCtx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = W;
  bumpCanvas.height = H;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Base fill
  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, W, H);
  // Roughness base (~0.66 matte-satin natural skin)
  rCtx.fillStyle = 'rgb(172, 172, 172)';
  rCtx.fillRect(0, 0, W, H);
  // Bump neutral base
  bCtx.fillStyle = 'rgb(128, 128, 128)';
  bCtx.fillRect(0, 0, W, H);

  const paintSoftEllipse = (
    targetCtx: CanvasRenderingContext2D,
    yFrac: number,
    theta: number,
    rxFrac: number,
    ryFrac: number,
    rgbaInner: string,
    rgbaOuter = 'rgba(0,0,0,0)',
    rot = 0
  ) => {
    const p = faceUVFromAngles(yFrac, theta, W, H);
    const rx = rxFrac * W;
    const ry = ryFrac * H;
    targetCtx.save();
    targetCtx.translate(p.x, p.y);
    targetCtx.rotate(rot);
    targetCtx.scale(rx, ry);
    const g = targetCtx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, rgbaInner);
    g.addColorStop(1, rgbaOuter);
    targetCtx.fillStyle = g;
    targetCtx.beginPath();
    targetCtx.arc(0, 0, 1, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.restore();
  };

  // Subtle organic skin mottling & micro-imperfections (keeps skin alive, never plastic flat)
  for (let i = 0; i < 650; i++) {
    const x = hash2(i, 2.7) * W;
    const y = hash2(i, 5.9) * H;
    const r = 4 + hash2(i, 9.1) * 18;
    const light = hash2(i, 14.3) > 0.5;
    const col = light ? 'rgba(255, 232, 212, 0.030)' : 'rgba(105, 58, 40, 0.032)';
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Facial color zones (natural anatomical blood-flow warmth & olive/cool lower jaw)
  const blushCol = base.clone().lerp(new THREE.Color('#c85a4a'), isMale ? 0.34 : 0.44);
  const warmHex = (c: THREE.Color, a: number) =>
    `rgba(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}, ${a})`;
  const shadowCol = base.clone().multiplyScalar(0.62);
  const highlightCol = base.clone().lerp(new THREE.Color('#ffeedd'), 0.32);

  // Subtle warmer upper forehead & slightly cooler lower jaw/beard zone
  paintSoftEllipse(ctx, 0.72, Math.PI * 0.5, 0.14, 0.11, warmHex(highlightCol, 0.16));
  paintSoftEllipse(ctx, 0.18, Math.PI * 0.5, 0.16, 0.11, warmHex(shadowCol, isMale ? 0.16 : 0.08));
  // Submental chin underside soft AO
  paintSoftEllipse(ctx, 0.04, Math.PI * 0.5, 0.18, 0.08, warmHex(shadowCol, 0.34));

  // Cheek warmth (healthy natural subsurface flush)
  for (const side of [-1, 1] as const) {
    paintSoftEllipse(
      ctx,
      0.425,
      Math.PI * 0.5 + side * 0.62,
      0.068,
      0.058,
      warmHex(blushCol, isMale ? 0.18 : 0.30)
    );
    // Cheekbone subtle sheen highlight
    paintSoftEllipse(
      ctx,
      0.465,
      Math.PI * 0.5 + side * 0.58,
      0.048,
      0.028,
      warmHex(highlightCol, isMale ? 0.12 : 0.22)
    );
    paintSoftEllipse(rCtx, 0.465, Math.PI * 0.5 + side * 0.58, 0.052, 0.032, 'rgba(118, 118, 118, 0.58)');

    // Temple subtle shadow contour
    paintSoftEllipse(ctx, 0.64, Math.PI * 0.5 + side * 0.96, 0.055, 0.075, warmHex(shadowCol, 0.14));

    // Eye socket / orbital ambient occlusion + gentle under-eye warmth
    paintSoftEllipse(ctx, 0.535, Math.PI * 0.5 + side * 0.37, 0.046, 0.036, warmHex(shadowCol, 0.34));
    paintSoftEllipse(ctx, 0.48, Math.PI * 0.5 + side * 0.36, 0.038, 0.022, warmHex(shadowCol, 0.16));
    // Soft upper eyelid crease shadow
    const lidP0 = faceUVFromAngles(0.558, Math.PI * 0.5 + side * 0.20, W, H);
    const lidP1 = faceUVFromAngles(0.576, Math.PI * 0.5 + side * 0.38, W, H);
    const lidP2 = faceUVFromAngles(0.552, Math.PI * 0.5 + side * 0.55, W, H);
    ctx.strokeStyle = warmHex(shadowCol, isMale ? 0.42 : 0.36);
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(lidP0.x, lidP0.y);
    ctx.quadraticCurveTo(lidP1.x, lidP1.y, lidP2.x, lidP2.y);
    ctx.stroke();

    // Subtle soft nasolabial cheek fold
    const nl0 = faceUVFromAngles(0.36, Math.PI * 0.5 + side * 0.22, W, H);
    const nl1 = faceUVFromAngles(0.29, Math.PI * 0.5 + side * 0.36, W, H);
    const nl2 = faceUVFromAngles(0.22, Math.PI * 0.5 + side * 0.40, W, H);
    ctx.strokeStyle = warmHex(shadowCol, isMale ? 0.16 : 0.11);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(nl0.x, nl0.y);
    ctx.quadraticCurveTo(nl1.x, nl1.y, nl2.x, nl2.y);
    ctx.stroke();
  }

  // Nose bridge highlight, tip blush, alar shadows & realistic teardrop nostrils (zero black beads!)
  paintSoftEllipse(ctx, 0.46, Math.PI * 0.5, 0.015, 0.075, warmHex(highlightCol, 0.28));
  paintSoftEllipse(rCtx, 0.45, Math.PI * 0.5, 0.022, 0.082, 'rgba(108, 108, 108, 0.72)');
  paintSoftEllipse(ctx, 0.375, Math.PI * 0.5, 0.024, 0.022, warmHex(blushCol, 0.28));
  paintSoftEllipse(rCtx, 0.375, Math.PI * 0.5, 0.026, 0.024, 'rgba(105, 105, 105, 0.65)');
  // Underside of nose tip occlusion
  paintSoftEllipse(ctx, 0.328, Math.PI * 0.5, 0.032, 0.014, warmHex(shadowCol, 0.42));
  for (const side of [-1, 1] as const) {
    // Soft alar wing crease
    paintSoftEllipse(ctx, 0.365, Math.PI * 0.5 + side * 0.165, 0.014, 0.022, warmHex(shadowCol, 0.30));
    // Recessed teardrop nostril opening painted directly into the sculpted nose underside
    paintSoftEllipse(
      ctx,
      0.340,
      Math.PI * 0.5 + side * 0.092,
      0.012,
      0.009,
      'rgba(28, 14, 10, 0.88)',
      'rgba(28, 14, 10, 0)',
      side * -0.45
    );
  }

  // Forehead center satin lipid sheen (natural human T-zone)
  paintSoftEllipse(rCtx, 0.70, Math.PI * 0.5, 0.085, 0.068, 'rgba(122, 122, 122, 0.58)');

  // Philtrum groove & columns
  paintSoftEllipse(ctx, 0.282, Math.PI * 0.5, 0.011, 0.028, warmHex(shadowCol, 0.22));
  for (const side of [-1, 1] as const) {
    paintSoftEllipse(ctx, 0.282, Math.PI * 0.5 + side * 0.048, 0.006, 0.026, warmHex(highlightCol, 0.18));
  }

  // Sculpted painted lip vermilion blending (natural rose-terracotta Male / soft rose Female) + micro-lines
  const lipColor = isMale
    ? base.clone().lerp(new THREE.Color('#92534d'), 0.54)
    : base.clone().lerp(new THREE.Color('#b85c63'), 0.60);
  const lipDark = lipColor.clone().multiplyScalar(0.68);
  const lipHighlight = lipColor.clone().lerp(new THREE.Color('#ffdbd4'), 0.36);

  const mouthY = 0.225;
  const mouthSpan = isMale ? 0.265 : 0.252;
  const mL = faceUVFromAngles(mouthY + 0.006, Math.PI * 0.5 - mouthSpan, W, H); // subtle warm smile lift
  const mBowL = faceUVFromAngles(mouthY + 0.017, Math.PI * 0.5 - mouthSpan * 0.28, W, H);
  const mCupid = faceUVFromAngles(mouthY + 0.012, Math.PI * 0.5, W, H);
  const mBowR = faceUVFromAngles(mouthY + 0.017, Math.PI * 0.5 + mouthSpan * 0.28, W, H);
  const mR = faceUVFromAngles(mouthY + 0.006, Math.PI * 0.5 + mouthSpan, W, H);
  const mLow = faceUVFromAngles(mouthY - 0.021, Math.PI * 0.5, W, H);
  const mPartMid = faceUVFromAngles(mouthY - 0.001, Math.PI * 0.5, W, H);

  // Softly blended vermilion polygon (upper + lower lip)
  ctx.save();
  ctx.filter = 'blur(4px)';
  ctx.fillStyle = warmHex(lipColor, 0.88);
  ctx.beginPath();
  ctx.moveTo(mL.x, mL.y);
  ctx.quadraticCurveTo(mBowL.x, mBowL.y - 6, mCupid.x, mCupid.y);
  ctx.quadraticCurveTo(mBowR.x, mBowR.y - 6, mR.x, mR.y);
  ctx.quadraticCurveTo(mLow.x, mLow.y + 10, mL.x, mL.y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Lower lip natural moist sheen + upper lip darker shaded plane
  paintSoftEllipse(ctx, mouthY - 0.011, Math.PI * 0.5, 0.028, 0.012, warmHex(lipHighlight, 0.42));
  paintSoftEllipse(rCtx, mouthY - 0.006, Math.PI * 0.5, 0.044, 0.024, isMale ? 'rgba(116,116,116,0.72)' : 'rgba(84,84,84,0.82)');
  // Delicate natural mouth part line & corner dimple occlusion
  ctx.strokeStyle = warmHex(lipDark, 0.82);
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(mL.x, mL.y);
  ctx.quadraticCurveTo(mPartMid.x, mPartMid.y + 2, mR.x, mR.y);
  ctx.stroke();
  // Subtle vertical lip micro-lines on bump map
  bCtx.strokeStyle = 'rgba(92, 92, 92, 0.45)';
  bCtx.lineWidth = 1.6;
  for (let li = -16; li <= 16; li++) {
    const t = li / 16;
    const lx = mPartMid.x + t * Math.abs(mR.x - mL.x) * 0.44;
    bCtx.beginPath();
    bCtx.moveTo(lx, mBowL.y);
    bCtx.lineTo(lx + t * 2, mLow.y);
    bCtx.stroke();
  }
  // Subtle mentolabial fold shadow below lower lip
  paintSoftEllipse(ctx, 0.168, Math.PI * 0.5, 0.044, 0.014, warmHex(shadowCol, 0.24));

  // Painted Feathered Eyebrow Hairs (underneath sculpted 3D brow tufts for organic roots!)
  const browYBase = isMale ? 0.595 : 0.606;
  for (const side of [-1, 1] as const) {
    const hairCount = isMale ? 92 : 70;
    for (let k = 0; k < hairCount; k++) {
      const f = k / (hairCount - 1);
      const th = Math.PI * 0.5 + side * THREE.MathUtils.lerp(0.15, 0.60, f);
      const arch = Math.sin(f * Math.PI) * (isMale ? 0.011 : 0.021) - f * (isMale ? 0.008 : 0.006);
      const spreadY = (hash2(k, side * 11.3) - 0.5) * (isMale ? 0.022 : 0.013) * (1 - f * 0.45);
      const pStart = faceUVFromAngles(browYBase + arch + spreadY, th, W, H);
      const pEnd = faceUVFromAngles(
        browYBase + arch + spreadY + (f < 0.25 ? 0.012 : 0.005),
        th + side * (isMale ? 0.032 : 0.028),
        W,
        H
      );
      ctx.strokeStyle = k % 3 === 0 ? 'rgba(20, 14, 11, 0.68)' : 'rgba(34, 24, 19, 0.55)';
      ctx.lineWidth = isMale ? 2.4 : 1.7;
      ctx.beginPath();
      ctx.moveTo(pStart.x, pStart.y);
      ctx.lineTo(pEnd.x, pEnd.y);
      ctx.stroke();
    }
  }

  // Soft natural scalp hairline feathering & baby hairs (eliminates wig-edge look!)
  const hairEdgeY = isMale ? 0.785 : 0.775;
  ctx.save();
  for (let uPx = 0; uPx < W; uPx += 2) {
    const u = uPx / W;
    const theta = (u - 0.25) * Math.PI * 2;
    const frontFactor = Math.max(0, Math.sin(theta));
    const templeRecess = Math.pow(Math.abs(Math.cos(theta)), 2) * (isMale ? 0.03 : 0.015);
    const localHairY = frontFactor > 0.1
      ? hairEdgeY - templeRecess + Math.sin(u * Math.PI * 24) * 0.008
      : 0.46; // back & nape lower hairline
    const edgePt = faceUVFromAngles(localHairY, theta, W, H);
    const hg = ctx.createLinearGradient(0, 0, 0, edgePt.y + 18);
    hg.addColorStop(0.0, 'rgba(18, 13, 10, 0.96)');
    hg.addColorStop(0.84, 'rgba(20, 14, 11, 0.88)');
    hg.addColorStop(1.0, 'rgba(20, 14, 11, 0.0)');
    ctx.fillStyle = hg;
    ctx.fillRect(uPx, 0, 2, edgePt.y + 18);
  }
  ctx.restore();

  // Subtle Natural Male Jawline Stubble / Trimmed Beard Follicle Shading
  if (isMale) {
    for (let i = 0; i < 4800; i++) {
      const fU = hash2(i, 41.3);
      const ang = Math.PI * 0.5 + (fU - 0.5) * 2.25;
      const absOff = Math.abs(ang - Math.PI * 0.5);
      const minY = 0.06;
      const maxY = THREE.MathUtils.lerp(0.24, 0.40, THREE.MathUtils.clamp(absOff / 1.05, 0, 1));
      const yF = THREE.MathUtils.lerp(minY, maxY, hash2(i, 67.1));
      // Leave slight sculpted space right below mouth corners & keep dense chin/jawline
      if (absOff < 0.25 && yF > 0.185 && yF < 0.245) continue;
      const p = faceUVFromAngles(yF, ang, W, H);
      const fadeTop = THREE.MathUtils.smoothstep(maxY - yF, 0.0, 0.045);
      const alpha = (0.14 + hash2(i, 91.7) * 0.22) * fadeTop;
      ctx.fillStyle = `rgba(22, 16, 13, ${alpha.toFixed(3)})`;
      ctx.fillRect(p.x, p.y, 1.8, 3.0);
      bCtx.fillStyle = `rgba(110, 110, 110, ${(0.25 * fadeTop).toFixed(2)})`;
      bCtx.fillRect(p.x, p.y, 1.8, 2.2);
    }
    // Fine trimmed mustache hairs directly above upper lip
    for (let i = 0; i < 650; i++) {
      const f = hash2(i, 12.1);
      const ang = Math.PI * 0.5 + (f - 0.5) * 0.58;
      const yF = 0.252 + hash2(i, 23.8) * 0.036;
      const p = faceUVFromAngles(yF, ang, W, H);
      ctx.fillStyle = `rgba(20, 14, 11, ${(0.22 + hash2(i, 37.9) * 0.28).toFixed(2)})`;
      ctx.fillRect(p.x, p.y, 1.8, 3.4);
    }
  }

  // Faint natural dermal pores & delicate micro-freckles concentrated on nose & cheeks
  for (let i = 0; i < 1600; i++) {
    const fU = hash2(i, 77.3);
    const fV = hash2(i, 83.9);
    const yF = THREE.MathUtils.lerp(0.28, 0.58, fV);
    const th = Math.PI * 0.5 + (fU - 0.5) * 1.35;
    const p = faceUVFromAngles(yF, th, W, H);
    const pv = 96 + Math.round(hash2(i, 19.2) * 20);
    bCtx.fillStyle = `rgba(${pv}, ${pv}, ${pv}, 0.55)`;
    bCtx.fillRect(p.x, p.y, 1.6, 1.6);
    if (i % 140 === 0) {
      // Very subtle tiny natural skin speck / beauty mark variety
      ctx.fillStyle = warmHex(shadowCol, 0.20);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = 8;

  return { map, roughnessMap, bumpMap };
}

/**
 * Shared exact head surface equation so eyes, brows, nose, lips, ears, beard,
 * volumetric tapered hair ribbons, and accessories all sit flush with zero gaps.
 */
function evaluateHeadPoint(lm: AvatarLandmarks, yFrac: number, theta: number): THREE.Vector3 {
  const isMale = lm.gender === 'male';
  const h = lm.headHeight;
  const headW = h * (isMale ? 0.356 : 0.328);
  const headD = h * (isMale ? 0.438 : 0.406);

  const clampedY = THREE.MathUtils.clamp(yFrac, 0, 1);
  const phi = Math.acos(1 - 2 * clampedY);
  const y = clampedY * h;
  const rPole = Math.sin(phi);

  const jawTaper = THREE.MathUtils.lerp(
    isMale ? 0.82 : 0.70,
    1.0,
    THREE.MathUtils.smoothstep(clampedY, 0.04, 0.56)
  );
  const cranialSwell = 1.0 + 0.085 * Math.exp(-Math.pow((clampedY - 0.62) / 0.27, 2));
  const depthProfile = THREE.MathUtils.lerp(
    0.90,
    1.04,
    THREE.MathUtils.smoothstep(clampedY, 0.08, 0.58)
  );

  const ringRx = headW * rPole * jawTaper * cranialSwell;
  const ringRz = headD * rPole * depthProfile;

  const centerZ =
    h *
    (-0.048 * Math.exp(-Math.pow((clampedY - 0.56) / 0.28, 2)) +
      0.024 * Math.exp(-Math.pow((clampedY - 0.14) / 0.16, 2)));

  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  // Sharper mandibular jaw angle (gonial corner) for Male, graceful oval curve for Female
  const jawMask = Math.exp(-Math.pow((clampedY - 0.24) / 0.12, 2));
  const cheekMask = Math.exp(-Math.pow((clampedY - 0.45) / 0.12, 2));
  const templeMask = Math.exp(-Math.pow((clampedY - 0.68) / 0.10, 2));
  const buccalMask = Math.exp(-Math.pow((clampedY - 0.30) / 0.075, 2));
  const sideSin = Math.max(0, 1 - Math.abs(sinT));
  const jawSquare = isMale
    ? 1.0 + 0.068 * jawMask * Math.pow(Math.abs(cosT), 1.35) * Math.max(0, sinT + 0.35)
    : 1.0 - 0.036 * jawMask * sideSin;
  // Subtle natural temple flattening on outer forehead sides
  const templeHollow = 1.0 - 0.022 * templeMask * Math.pow(Math.abs(cosT), 2.0) * Math.max(0, sinT + 0.2);

  let x = ringRx * jawSquare * templeHollow * cosT;
  let z = centerZ + ringRz * sinT;

  const frontFacing = Math.max(0, sinT);
  if (frontFacing > 0.02) {
    const frontSmooth = Math.pow(frontFacing, 1.5);
    // Malar cheekbones + subtle buccal hollow for sculpted realism
    z += h * (isMale ? 0.024 : 0.020) * cheekMask * frontSmooth * rPole;
    if (isMale) {
      const buccalX = Math.exp(-Math.pow((Math.abs(cosT) - 0.56) / 0.16, 2));
      z -= h * 0.011 * buccalMask * buccalX * frontSmooth;
    }

    // Brow ridge / glabella arch
    const browY = Math.exp(-Math.pow((clampedY - 0.602) / 0.052, 2));
    const browSpan = Math.exp(-Math.pow(cosT / 0.62, 2));
    z += h * (isMale ? 0.029 : 0.019) * browY * browSpan * frontSmooth;

    // Deeper realistic recessed orbital eye sockets
    const orbitY = Math.exp(-Math.pow((clampedY - 0.512) / 0.050, 2));
    const leftEye = Math.exp(-Math.pow((cosT + 0.365) / 0.21, 2));
    const rightEye = Math.exp(-Math.pow((cosT - 0.365) / 0.21, 2));
    z -= h * 0.030 * orbitY * (leftEye + rightEye) * frontSmooth;

    // Sculpted Anatomical Nose: nasion dip -> slender dorsal bridge -> rounded tip -> flaring alae (wings)
    const fp3 = Math.pow(frontFacing, 3.0);
    const nasionDip = Math.exp(-Math.pow((clampedY - 0.558) / 0.028, 2)) * Math.exp(-Math.pow(cosT / 0.13, 2));
    z -= h * 0.012 * nasionDip * fp3;

    const bridgeY =
      clampedY >= 0.325 && clampedY <= 0.575
        ? Math.sin(((clampedY - 0.325) / 0.25) * Math.PI) *
          (0.68 + 0.72 * Math.exp(-Math.pow((clampedY - 0.382) / 0.052, 2)))
        : 0;
    const bridgeX = Math.exp(-Math.pow(cosT / 0.115, 2));
    z += h * (isMale ? 0.088 : 0.072) * bridgeY * bridgeX * fp3;

    // Flared alae (nostril wings)
    const alarY = Math.exp(-Math.pow((clampedY - 0.365) / 0.032, 2));
    const alarL = Math.exp(-Math.pow((cosT + 0.122) / 0.068, 2));
    const alarR = Math.exp(-Math.pow((cosT - 0.122) / 0.068, 2));
    z += h * (isMale ? 0.028 : 0.022) * alarY * (alarL + alarR) * fp3;
    // Slight outward push on alar wings
    x += Math.sign(cosT) * h * 0.008 * alarY * (alarL + alarR) * fp3;

    // Subtle undercut right under nose tip
    const subTip = Math.exp(-Math.pow((clampedY - 0.326) / 0.018, 2)) * Math.exp(-Math.pow(cosT / 0.14, 2));
    z -= h * 0.016 * subTip * fp3;

    // Philtrum groove
    const philtrumY = Math.exp(-Math.pow((clampedY - 0.282) / 0.032, 2));
    const philtrumX = Math.exp(-Math.pow(cosT / 0.048, 2));
    z -= h * 0.007 * philtrumY * philtrumX * fp3;

    // Sculpted Upper & Lower Lip Plane + Cupid's Bow + Mentolabial Chin Fold
    const upperLipY = Math.exp(-Math.pow((clampedY - 0.242) / 0.022, 2));
    const lowerLipY = Math.exp(-Math.pow((clampedY - 0.205) / 0.024, 2));
    const lipSpanX = Math.exp(-Math.pow(cosT / 0.23, 2));
    const mouthCornerDip =
      Math.exp(-Math.pow((clampedY - 0.224) / 0.020, 2)) *
      Math.exp(-Math.pow((Math.abs(cosT) - 0.26) / 0.045, 2));
    z += h * (isMale ? 0.026 : 0.030) * upperLipY * lipSpanX * fp3;
    z += h * (isMale ? 0.028 : 0.032) * lowerLipY * Math.exp(-Math.pow(cosT / 0.20, 2)) * fp3;
    z -= h * 0.012 * mouthCornerDip * fp3;

    // Mentolabial fold dip + subtle chin prominence
    const foldY = Math.exp(-Math.pow((clampedY - 0.165) / 0.024, 2)) * Math.exp(-Math.pow(cosT / 0.18, 2));
    const chinY = Math.exp(-Math.pow((clampedY - 0.105) / 0.048, 2)) * Math.exp(-Math.pow(cosT / 0.19, 2));
    z -= h * 0.014 * foldY * fp3;
    z += h * (isMale ? 0.022 : 0.014) * chinY * fp3;
  }

  return new THREE.Vector3(x, y, z);
}

/**
 * Builds a smooth, tapered volumetric hair lock ribbon along a 3D CatmullRomCurve3
 * that swells organically along mid-length and tapers smoothly to a silky wispy tip.
 * Eliminates the chunky tubular/dreadlock appearance of TubeGeometry.
 */
function createHairRibbonGeometry(
  curve: THREE.CatmullRomCurve3,
  baseWidth: number,
  midWidth: number,
  tipWidth: number,
  thickness: number,
  segs = 24,
  widthSegs = 6,
  twistRad = 0
): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  const p = new THREE.Vector3();
  const tang = new THREE.Vector3();
  const side = new THREE.Vector3();
  const norm = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 0, 1);

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, p);
    curve.getTangentAt(t, tang).normalize();

    // Compute stable frame aligned away from skull center
    const radialHint = new THREE.Vector3(p.x, (p.y - 0.12) * 0.25, p.z);
    if (radialHint.lengthSq() < 1e-6) radialHint.copy(worldUp);
    radialHint.normalize();

    side.crossVectors(tang, radialHint);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
    norm.crossVectors(side, tang).normalize();

    if (twistRad !== 0) {
      const ang = twistRad * t;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const sx = side.x * ca + norm.x * sa;
      const sy = side.y * ca + norm.y * sa;
      const sz = side.z * ca + norm.z * sa;
      const nx = -side.x * sa + norm.x * ca;
      const ny = -side.y * sa + norm.y * ca;
      const nz = -side.z * sa + norm.z * ca;
      side.set(sx, sy, sz);
      norm.set(nx, ny, nz);
    }

    const wHalf =
      t < 0.4
        ? THREE.MathUtils.lerp(baseWidth, midWidth, Math.sin((t / 0.4) * Math.PI * 0.5)) * 0.5
        : THREE.MathUtils.lerp(midWidth, tipWidth, Math.pow((t - 0.4) / 0.6, 1.35)) * 0.5;
    const thickCur = thickness * (1 - 0.72 * Math.pow(t, 1.4));

    for (let j = 0; j <= widthSegs; j++) {
      const f = j / widthSegs; // 0..1 across width
      const sOff = (f - 0.5) * 2; // -1..1
      // Gently arched lens-like ribbon cross-section (thicker in middle, feathery thin at edges)
      const arch = Math.cos(sOff * Math.PI * 0.5);
      const vx = p.x + side.x * (sOff * wHalf) + norm.x * (arch * thickCur);
      const vy = p.y + side.y * (sOff * wHalf) + norm.y * (arch * thickCur);
      const vz = p.z + side.z * (sOff * wHalf) + norm.z * (arch * thickCur);
      pos.push(vx, vy, vz);
      uv.push(t, f);
    }
  }

  const stride = widthSegs + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < widthSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      idx.push(a, b, d);
      idx.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a realistic South Asian procedural 3D human head with sculpted facial anatomy
 * (eyes with corneal dome, eyelids, feathered lashes & brows, sculpted nose & nostrils,
 * Cupid's-bow lips, anatomical ears), procedural skin albedo/roughness/bump maps,
 * and volumetric strand-textured tapered ribbon hairstyles (tuck-ready for headwear).
 */
export function buildDetailedHumanHead(
  lm: AvatarLandmarks,
  headSkinMat: THREE.MeshPhysicalMaterial,
  weldWrapNormals: (
    geo: THREE.BufferGeometry,
    startVertex: number,
    rows: number,
    cols: number,
    weldBottomPole?: boolean,
    weldTopPole?: boolean
  ) => void
): HumanHeadPack {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const isMale = lm.gender === 'male';
  const h = lm.headHeight;
  const skinHex = (headSkinMat.userData?.skinHex as string) || '#d8a987';
  const baseSkinColor = new THREE.Color(skinHex);

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  // Attach procedural high-resolution painted face map + region roughness + micro-pore bump
  const faceTexSet = createFaceTextureSet(lm, skinHex);
  trackTex(faceTexSet.map);
  trackTex(faceTexSet.roughnessMap);
  trackTex(faceTexSet.bumpMap);

  headSkinMat.color.set('#ffffff');
  headSkinMat.map = faceTexSet.map;
  headSkinMat.roughnessMap = faceTexSet.roughnessMap;
  headSkinMat.bumpMap = faceTexSet.bumpMap;
  headSkinMat.bumpScale = 0.00038;
  headSkinMat.needsUpdate = true;

  // Separate solid skin material for sculpted anatomical ears (no face-UV distortion!)
  const earWarmColor = baseSkinColor.clone().lerp(new THREE.Color('#d2765d'), 0.16);
  const earSkinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: earWarmColor,
      roughness: 0.60,
      metalness: 0.0,
      sheen: 0.34,
      sheenRoughness: 0.72,
      sheenColor: baseSkinColor.clone().lerp(new THREE.Color('#f49072'), 0.55),
      envMapIntensity: 0.44,
    })
  );
  const conchaShadowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: baseSkinColor.clone().multiplyScalar(0.56),
      roughness: 0.85,
      metalness: 0.0,
    })
  );

  // 1. High-Resolution Sculpted Cranium & Face Geometry (80x96 for crisp anatomical nose, lids, lips)
  const vSegs = 80;
  const uSegs = 96;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (let i = 0; i <= vSegs; i++) {
    const v = i / vSegs;
    const phi = v * Math.PI;
    const yFrac = 0.5 * (1 - Math.cos(phi));
    for (let j = 0; j <= uSegs; j++) {
      const u = j / uSegs;
      const theta = (u - 0.25) * Math.PI * 2;
      const p = evaluateHeadPoint(lm, yFrac, theta);
      pos.push(p.x, p.y, p.z);
      uv.push(u, v);
    }
  }
  const stride = uSegs + 1;
  for (let i = 0; i < vSegs; i++) {
    for (let j = 0; j < uSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      idx.push(a, b, d);
      idx.push(b, c, d);
    }
  }

  const headGeo = trackGeo(new THREE.BufferGeometry());
  headGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  headGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  headGeo.setIndex(idx);
  headGeo.computeVertexNormals();
  weldWrapNormals(headGeo, 0, vSegs, uSegs, true, true);

  const headMesh = new THREE.Mesh(headGeo, headSkinMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  group.add(headMesh);

  // Shared Facial Feature Materials
  const irisTex = trackTex(createIrisTexture());
  const scleraTex = trackTex(createScleraTexture());
  const hairTexSet = createHairTextureSet();
  trackTex(hairTexSet.map);
  trackTex(hairTexSet.bumpMap);
  trackTex(hairTexSet.roughnessMap);

  const scleraMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: scleraTex,
      roughness: 0.14,
      metalness: 0.0,
      clearcoat: 0.85,
      clearcoatRoughness: 0.08,
    })
  );
  const irisMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: irisTex,
      roughness: 0.08,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
    })
  );
  const corneaMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.12,
      roughness: 0.02,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.01,
      depthWrite: false,
    })
  );
  const caruncleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#b86862',
      roughness: 0.35,
      metalness: 0.0,
    })
  );
  const lashMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#150f0c',
      roughness: 0.56,
      metalness: 0.02,
    })
  );
  const lidSkinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: baseSkinColor.clone().lerp(new THREE.Color('#b06c58'), 0.22),
      roughness: 0.58,
      metalness: 0.0,
      sheen: 0.25,
      sheenRoughness: 0.72,
    })
  );
  const browMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1a120e',
      roughness: 0.74,
      metalness: 0.0,
    })
  );
  const hairMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: hairTexSet.map,
      bumpMap: hairTexSet.bumpMap,
      bumpScale: 0.0014,
      roughness: 0.78,
      roughnessMap: hairTexSet.roughnessMap,
      metalness: 0.04,
      sheen: 0.58,
      sheenRoughness: 0.44,
      sheenColor: new THREE.Color('#5a4232'),
      side: THREE.DoubleSide,
    })
  );
  const hairDarkMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: hairTexSet.map,
      bumpMap: hairTexSet.bumpMap,
      bumpScale: 0.0011,
      color: '#b8a89e',
      roughness: 0.85,
      roughnessMap: hairTexSet.roughnessMap,
      metalness: 0.02,
      sheen: 0.38,
      sheenRoughness: 0.52,
      sheenColor: new THREE.Color('#3b2a20'),
      side: THREE.DoubleSide,
    })
  );

  // 2. Photorealistic Recessed Human Eyes (Sclera + Textured Iris + Glossy Cornea + Sculpted Lids + Wispy Lashes)
  const eyeYFrac = 0.514;
  const eyeThetaOff = 0.375;
  const eyeR = h * (isMale ? 0.050 : 0.053);
  const eyeSphereGeo = trackGeo(new THREE.SphereGeometry(eyeR, 24, 18));
  const irisDiscGeo = trackGeo(new THREE.CircleGeometry(eyeR * 0.55, 28));
  const corneaGeo = trackGeo(new THREE.SphereGeometry(eyeR * 0.565, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.45));
  corneaGeo.rotateX(Math.PI * 0.5);
  const caruncleGeo = trackGeo(new THREE.SphereGeometry(eyeR * 0.14, 8, 8));

  for (const side of [-1, 1] as const) {
    const theta = Math.PI * 0.5 + side * eyeThetaOff;
    const p = evaluateHeadPoint(lm, eyeYFrac, theta);

    const eyeGroup = new THREE.Group();
    // Recessed naturally into orbital socket so eyes sit INSIDE the head
    eyeGroup.position.set(p.x, p.y, p.z + h * 0.005);
    eyeGroup.rotation.y = side * -0.17;

    const sclera = new THREE.Mesh(eyeSphereGeo, scleraMat);
    sclera.scale.set(1.22, 0.72, 0.50);
    eyeGroup.add(sclera);

    const iris = new THREE.Mesh(irisDiscGeo, irisMat);
    iris.position.set(side * -eyeR * 0.04, 0.001, eyeR * 0.505);
    eyeGroup.add(iris);

    const cornea = new THREE.Mesh(corneaGeo, corneaMat);
    cornea.position.set(side * -eyeR * 0.04, 0.001, eyeR * 0.445);
    cornea.scale.set(1, 1, 0.24);
    eyeGroup.add(cornea);

    // Subtle pink inner tear duct (medial canthus)
    const caruncle = new THREE.Mesh(caruncleGeo, caruncleMat);
    caruncle.position.set(side * -eyeR * 0.96, -eyeR * 0.04, eyeR * 0.25);
    caruncle.scale.set(0.85, 0.65, 0.7);
    eyeGroup.add(caruncle);

    // Sculpted skin-toned upper eyelid hugging the top edge of the eyeball
    const upperLidPts = [
      new THREE.Vector3(-eyeR * 1.18, eyeR * 0.04, eyeR * 0.24),
      new THREE.Vector3(-eyeR * 0.58, eyeR * 0.54, eyeR * 0.47),
      new THREE.Vector3(0, eyeR * 0.62, eyeR * 0.52),
      new THREE.Vector3(eyeR * 0.58, eyeR * 0.52, eyeR * 0.46),
      new THREE.Vector3(eyeR * 1.18, eyeR * 0.04, eyeR * 0.24),
    ];
    const upperLid = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(upperLidPts), 18, eyeR * 0.19, 8, false)),
      lidSkinMat
    );
    upperLid.scale.set(1, 0.92, 0.76);
    eyeGroup.add(upperLid);

    // Soft sculpted lower eyelid fold
    const lowerLidPts = [
      new THREE.Vector3(-eyeR * 1.10, -eyeR * 0.10, eyeR * 0.23),
      new THREE.Vector3(-eyeR * 0.42, -eyeR * 0.36, eyeR * 0.44),
      new THREE.Vector3(eyeR * 0.42, -eyeR * 0.36, eyeR * 0.44),
      new THREE.Vector3(eyeR * 1.10, -eyeR * 0.10, eyeR * 0.23),
    ];
    const lowerLid = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lowerLidPts), 16, eyeR * 0.125, 7, false)),
      lidSkinMat
    );
    lowerLid.scale.set(1, 0.85, 0.72);
    eyeGroup.add(lowerLid);

    // Fine tapered upper lash line + wispy fanned corner lashes
    const lashBasePts = [
      new THREE.Vector3(-eyeR * 1.12, eyeR * 0.05, eyeR * 0.27),
      new THREE.Vector3(-eyeR * 0.52, eyeR * 0.46, eyeR * 0.51),
      new THREE.Vector3(0, eyeR * 0.53, eyeR * 0.55),
      new THREE.Vector3(eyeR * 0.52, eyeR * 0.45, eyeR * 0.50),
      new THREE.Vector3(eyeR * 1.12, eyeR * 0.04, eyeR * 0.26),
    ];
    const lashCurve = new THREE.CatmullRomCurve3(lashBasePts);
    const lashRibbon = new THREE.Mesh(
      trackGeo(
        createHairRibbonGeometry(
          lashCurve,
          eyeR * (isMale ? 0.065 : 0.095),
          eyeR * (isMale ? 0.095 : 0.145),
          eyeR * (isMale ? 0.055 : 0.08),
          eyeR * 0.032,
          16,
          4,
          0
        )
      ),
      lashMat
    );
    eyeGroup.add(lashRibbon);

    // Delicate individual outer lash flicks (subtle Male, softly feathered Female)
    const flickCount = isMale ? 5 : 8;
    for (let lf = 0; lf < flickCount; lf++) {
      const fT = 0.28 + (lf / (flickCount - 1)) * 0.65;
      const basePt = lashCurve.getPointAt(fT);
      const flickDir = side > 0 ? 1 : -1;
      const len = eyeR * (isMale ? 0.12 : 0.22) * (0.7 + 0.5 * fT);
      const flickCurve = new THREE.CatmullRomCurve3([
        basePt,
        basePt.clone().add(new THREE.Vector3(flickDir * len * 0.4, len * 0.52, len * 0.4)),
      ]);
      const flick = new THREE.Mesh(
        trackGeo(new THREE.TubeGeometry(flickCurve, 4, eyeR * 0.018, 4, false)),
        lashMat
      );
      eyeGroup.add(flick);
    }

    group.add(eyeGroup);
  }

  // 3. Natural Feathered Tapered 3D Eyebrow Clusters (over painted hair-stroke brow base)
  const browYBase = isMale ? 0.595 : 0.606;
  for (const side of [-1, 1] as const) {
    const tInner = Math.PI * 0.5 + side * 0.16;
    const tMid = Math.PI * 0.5 + side * 0.37;
    const tOuter = Math.PI * 0.5 + side * 0.59;

    const p0 = evaluateHeadPoint(lm, browYBase - (isMale ? 0.006 : 0.004), tInner);
    const p1 = evaluateHeadPoint(lm, browYBase + (isMale ? 0.009 : 0.021), tMid);
    const p2 = evaluateHeadPoint(lm, browYBase - (isMale ? 0.010 : 0.008), tOuter);

    p0.z += h * 0.005;
    p1.z += h * 0.006;
    p2.z += h * 0.004;

    const browCurve = new THREE.CatmullRomCurve3([p0, p1, p2]);
    const browRibbon = new THREE.Mesh(
      trackGeo(
        createHairRibbonGeometry(
          browCurve,
          h * (isMale ? 0.026 : 0.019),
          h * (isMale ? 0.024 : 0.017),
          h * 0.006,
          h * 0.0045,
          14,
          4
        )
      ),
      browMat
    );
    group.add(browRibbon);
  }

  // 4. Sculpted Anatomical Multi-Part Ears (Helix + Antihelix + Concha Depression + Tragus + Seamless Lobe)
  const earY = h * 0.455;
  const earZ = h * -0.026;
  const earSidePt = evaluateHeadPoint(lm, 0.455, 0);
  const helixGeo = trackGeo(new THREE.TorusGeometry(h * 0.070, h * 0.016, 12, 26, Math.PI * 1.48));
  helixGeo.scale(0.55, 1.38, 0.85);
  const antiHelixGeo = trackGeo(new THREE.TorusGeometry(h * 0.044, h * 0.012, 10, 18, Math.PI * 1.12));
  antiHelixGeo.scale(0.50, 1.25, 0.72);
  const conchaGeo = trackGeo(new THREE.SphereGeometry(h * 0.042, 12, 10));
  conchaGeo.scale(0.28, 0.92, 0.68);
  const tragusGeo = trackGeo(new THREE.SphereGeometry(h * 0.018, 10, 8));
  tragusGeo.scale(0.65, 1.05, 0.75);
  const lobeGeo = trackGeo(new THREE.SphereGeometry(h * 0.036, 14, 12));
  lobeGeo.scale(0.48, 0.92, 0.78);

  for (const side of [-1, 1] as const) {
    const earGroup = new THREE.Group();
    earGroup.position.set(side * (earSidePt.x - h * 0.008), earY, earZ);
    earGroup.rotation.y = side * Math.PI * 0.47;
    earGroup.rotation.z = side * -0.09;

    const helix = new THREE.Mesh(helixGeo, earSkinMat);
    helix.rotation.z = side < 0 ? -Math.PI * 0.22 : Math.PI * 0.22;
    helix.castShadow = true;
    helix.receiveShadow = true;
    earGroup.add(helix);

    const antiHelix = new THREE.Mesh(antiHelixGeo, earSkinMat);
    antiHelix.position.set(h * 0.004, h * 0.004, h * -0.004);
    antiHelix.rotation.z = side < 0 ? -Math.PI * 0.14 : Math.PI * 0.14;
    earGroup.add(antiHelix);

    const concha = new THREE.Mesh(conchaGeo, conchaShadowMat);
    concha.position.set(-h * 0.002, -h * 0.010, h * 0.010);
    earGroup.add(concha);

    const tragus = new THREE.Mesh(tragusGeo, earSkinMat);
    tragus.position.set(h * 0.005, -h * 0.022, h * 0.034);
    earGroup.add(tragus);

    const lobe = new THREE.Mesh(lobeGeo, earSkinMat);
    lobe.position.set(0, -h * 0.076, h * 0.012);
    lobe.castShadow = true;
    earGroup.add(lobe);

    group.add(earGroup);
  }

  // 5. Realistic Volumetric Strand-Textured Tapered Ribbon Hairstyles (Preserves exact existing style & color!)
  const hairGroup = new THREE.Group();
  hairGroup.name = isMale ? 'male_hair_group' : 'female_hair_group';
  const topHairVolume = new THREE.Group();
  hairGroup.add(topHairVolume);

  const headW = h * (isMale ? 0.356 : 0.328);
  const headD = h * (isMale ? 0.438 : 0.406);

  // Fitted upper scalp base so zero bald patches show through layered strands
  const capGeo = trackGeo(
    new THREE.SphereGeometry(1, 36, 24, 0, Math.PI * 2, 0, Math.PI * (isMale ? 0.56 : 0.62))
  );
  capGeo.scale(headW * 1.07, h * 0.455, headD * 1.07);
  const capMesh = new THREE.Mesh(capGeo, hairDarkMat);
  capMesh.position.set(0, h * 0.585, -h * 0.048);
  capMesh.rotation.x = -0.22;
  capMesh.castShadow = true;
  topHairVolume.add(capMesh);

  if (isMale) {
    // Groomed side-parted modern quiff built from 18 fine layered tapered sweeping ribbon locks
    for (let s = 0; s < 18; s++) {
      const f = (s / 17) * 2 - 1; // -1..1 across scalp
      const layerLift = (s % 3) * 0.012;
      const startPt = evaluateHeadPoint(lm, 0.745 + (s % 2) * 0.025, Math.PI * 0.5 + f * 0.78);
      const liftY = h * (0.985 + (1 - Math.abs(f)) * 0.052 + layerLift);
      const midPt = new THREE.Vector3(
        startPt.x * 0.88 + h * 0.042,
        liftY,
        h * (0.045 - Math.abs(f) * 0.03)
      );
      const endPt = evaluateHeadPoint(lm, 0.71 - (s % 3) * 0.035, -Math.PI * 0.5 - f * 0.62);
      endPt.multiplyScalar(1.045 + (s % 2) * 0.014);

      const strandCurve = new THREE.CatmullRomCurve3([
        startPt.clone().add(new THREE.Vector3(0, h * 0.012, h * 0.012)),
        midPt,
        endPt,
      ]);
      const ribbon = new THREE.Mesh(
        trackGeo(
          createHairRibbonGeometry(
            strandCurve,
            h * 0.048,
            h * 0.056,
            h * 0.018,
            h * 0.014,
            22,
            6,
            f * 0.18
          )
        ),
        s % 3 === 0 ? hairDarkMat : hairMat
      );
      ribbon.castShadow = true;
      topHairVolume.add(ribbon);
    }

    // Tapered back & side fade locks wrapping cleanly to the nape
    for (let k = -5; k <= 5; k++) {
      const ang = -Math.PI * 0.5 + (k / 5) * 1.18;
      const pTop = evaluateHeadPoint(lm, 0.78, ang).multiplyScalar(1.03);
      const pMid = evaluateHeadPoint(lm, 0.54, ang).multiplyScalar(1.03);
      const pLow = evaluateHeadPoint(lm, 0.36, ang).multiplyScalar(1.015);
      const fadeCurve = new THREE.CatmullRomCurve3([pTop, pMid, pLow]);
      const fadeLock = new THREE.Mesh(
        trackGeo(createHairRibbonGeometry(fadeCurve, h * 0.068, h * 0.062, h * 0.022, h * 0.010, 14, 5)),
        hairDarkMat
      );
      fadeLock.castShadow = true;
      hairGroup.add(fadeLock);
    }
  } else {
    // Female: Lush layered shoulder-length dark-brown/black waves (28 fine tapered flowing ribbon strands!)
    for (const side of [-1, 1] as const) {
      // Layered cascading side waves (inner + outer layers for realistic hair volume & soft movement)
      for (let layer = 0; layer < 5; layer++) {
        const lOff = layer / 4; // 0 front -> 1 back-side
        const waveX = Math.sin(lOff * Math.PI * 1.6) * h * 0.016;
        const crownCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * h * 0.012, h * 0.995, h * (0.065 - lOff * 0.095)),
          new THREE.Vector3(side * headW * (0.86 + lOff * 0.14), h * (0.84 - lOff * 0.04), h * (0.06 - lOff * 0.14)),
          new THREE.Vector3(side * headW * (1.14 + lOff * 0.06), h * 0.48, -h * (0.01 + lOff * 0.18)),
          new THREE.Vector3(side * headW * (1.20 + waveX * 2), h * 0.05, -h * (0.06 + lOff * 0.18)),
          new THREE.Vector3(side * headW * (1.08 + waveX * 2), -h * (0.36 + lOff * 0.08), -h * (0.08 + lOff * 0.14)),
        ]);
        const waveRibbon = new THREE.Mesh(
          trackGeo(
            createHairRibbonGeometry(
              crownCurve,
              h * 0.066,
              h * 0.082,
              h * 0.022,
              h * 0.016,
              28,
              6,
              side * 0.25
            )
          ),
          layer % 2 === 0 ? hairMat : hairDarkMat
        );
        waveRibbon.castShadow = true;
        topHairVolume.add(waveRibbon);
      }

      // Delicate wispy face-framing front locks curving naturally past cheekbones
      for (let wIdx = 0; wIdx < 3; wIdx++) {
        const wf = wIdx / 2;
        const start = evaluateHeadPoint(lm, 0.84 - wf * 0.05, Math.PI * 0.5 + side * (0.38 + wf * 0.28));
        const frameCurve = new THREE.CatmullRomCurve3([
          start.clone().add(new THREE.Vector3(0, h * 0.015, h * 0.018)),
          new THREE.Vector3(side * headW * (0.98 + wf * 0.08), h * 0.62, h * (0.14 - wf * 0.04)),
          new THREE.Vector3(side * headW * (1.07 + wf * 0.05), h * 0.28, h * (0.10 - wf * 0.05)),
          new THREE.Vector3(side * headW * (1.01 + wf * 0.06), -h * (0.10 + wf * 0.14), h * (0.04 - wf * 0.06)),
        ]);
        const frameRibbon = new THREE.Mesh(
          trackGeo(createHairRibbonGeometry(frameCurve, h * 0.042, h * 0.046, h * 0.012, h * 0.010, 22, 5, side * -0.18)),
          hairMat
        );
        frameRibbon.castShadow = true;
        topHairVolume.add(frameRibbon);
      }
    }

    // Lush layered back wave cascade across upper back/shoulders (11 tapered flowing locks!)
    for (let k = -5; k <= 5; k++) {
      const f = k / 5;
      const xOff = f * headW * 0.92;
      const zCurve = Math.cos(f * Math.PI * 0.45);
      const backCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(xOff * 0.56, h * 0.90, -headD * (0.50 + zCurve * 0.12)),
        new THREE.Vector3(xOff * 0.88, h * 0.52, -headD * (1.04 + zCurve * 0.16)),
        new THREE.Vector3(xOff * 0.98 + Math.sin(k * 1.4) * h * 0.012, h * 0.06, -headD * (1.02 + zCurve * 0.14)),
        new THREE.Vector3(xOff * 1.06, -h * (0.48 - Math.abs(f) * 0.10), -headD * (0.90 + zCurve * 0.12)),
      ]);
      const backRibbon = new THREE.Mesh(
        trackGeo(createHairRibbonGeometry(backCurve, h * 0.062, h * 0.078, h * 0.020, h * 0.015, 24, 6, f * 0.2)),
        k % 2 === 0 ? hairMat : hairDarkMat
      );
      backRibbon.castShadow = true;
      topHairVolume.add(backRibbon);
    }
  }

  group.add(hairGroup);

  return {
    group,
    geometries,
    materials,
    textures,
    setHairTucked: (tucked: boolean) => {
      if (tucked) {
        topHairVolume.scale.set(0.86, 0.82, 0.86);
        topHairVolume.position.y = h * 0.06;
        if (!isMale) topHairVolume.visible = false;
      } else {
        topHairVolume.scale.set(1, 1, 1);
        topHairVolume.position.y = 0;
        topHairVolume.visible = true;
      }
    },
  };
}
