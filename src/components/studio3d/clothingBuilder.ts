import * as THREE from 'three';
import {
  FabricType,
  FitType,
  FootwearStyle,
  GarmentDefinition,
  SIZE_OPTIONS,
  SizeCode,
} from './types';
import {
  AvatarLandmarks,
  AvatarRig,
  BONE_INDEX,
  buildFootwearSkinnedMeshes,
  computeArmSkinWeights,
  computeLegSkinWeights,
  computeTorsoSkinWeights,
  evaluateArmCrossSection,
  evaluateTorsoAngleMod,
  evaluateTorsoRing,
  weldWrapNormals,
} from './avatarBuilder';
import {
  createFabricMaterial,
  createTrimMaterial,
  getSilkTieTexture,
  getZariPlacketTexture,
} from './materials';
import { ProductCustomizationOverrides } from './studioActions';

export interface ClothingBuildConfig {
  garment: GarmentDefinition;
  companionBottom?: GarmentDefinition | null;
  fabric: FabricType;
  upperColor: string;
  lowerColor: string;
  footwearStyle?: FootwearStyle;
  shoeColor?: string;
  accessoryColor?: string;
  size: SizeCode;
  fit: FitType;
  photoTexture?: THREE.Texture | null;
  patternTexture?: THREE.Texture | null;
  productOverrides?: ProductCustomizationOverrides;
  shortenLeftSleeveForWrist?: boolean;
}

export interface BuiltOutfitHandles {
  meshes: THREE.Object3D[];
  dispose: () => void;
}

// Clean +0.022 radial clearance over skin pelvis/crotch and +0.032 tailored upper garment clearance over trouser waist
const TROUSER_PELVIS_CLEARANCE = 0.022;
const UPPER_WAIST_CLEARANCE = 0.032;

function getTailoredEase(size: SizeCode, fit: FitType) {
  const sizeObj = SIZE_OPTIONS.find((s) => s.id === size) || SIZE_OPTIONS[2];
  const sizeEase = (sizeObj.scale - 1.0) * 0.085;

  const fitMap: Record<FitType, { ease: number; shoulderPad: number; drapeFlare: number }> = {
    slim: { ease: 0.004, shoulderPad: 0.002, drapeFlare: 1.0 },
    regular: { ease: 0.007, shoulderPad: 0.0045, drapeFlare: 1.025 },
    relaxed: { ease: 0.012, shoulderPad: 0.0075, drapeFlare: 1.06 },
    oversized: { ease: 0.0185, shoulderPad: 0.012, drapeFlare: 1.1 },
  };
  const f = fitMap[fit];
  return {
    ease: Math.max(0.0035, f.ease + sizeEase),
    shoulderPad: f.shoulderPad,
    drapeFlare: f.drapeFlare,
  };
}

/**
 * Computes radial offset for upper garments so collars fit cleanly around neck
 * while chest, torso, waist, and hem maintain a guaranteed >= +0.035 radial clearance
 * over the inner torso/trouser waist & belt.
 */
function getUpperGarmentRadialAtY(
  lm: AvatarLandmarks,
  worldY: number,
  targetTorsoClearance: number,
  isOuterLayer = false
): number {
  // Keep outer blazers, suits & waistcoats cleanly outside the inner shirt all the way up to the collar/shoulders
  const neckCap = isOuterLayer ? 0.023 : 0.010;
  const neckOffset = Math.min(targetTorsoClearance, neckCap);
  // Smoothly expand from tailored neckline below clavicle down to full clearance across chest/waist/hem
  const t = THREE.MathUtils.smoothstep(
    lm.neckBaseY - worldY,
    0.015,
    Math.max(0.12, lm.neckBaseY - lm.chestY + 0.03)
  );
  return THREE.MathUtils.lerp(neckOffset, targetTorsoClearance, t);
}

interface SkinnedBufferBuilder {
  positions: number[];
  uvs: number[];
  skinIndices: number[];
  skinWeights: number[];
  indices: number[];
  pushVertex: (
    x: number,
    y: number,
    z: number,
    u: number,
    v: number,
    bi: [number, number, number, number],
    bw: [number, number, number, number]
  ) => number;
  toGeometry: () => THREE.BufferGeometry;
}

function createSkinnedBuffer(): SkinnedBufferBuilder {
  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  return {
    positions,
    uvs,
    skinIndices,
    skinWeights,
    indices,
    pushVertex: (x, y, z, u, v, bi, bw) => {
      positions.push(x, y, z);
      uvs.push(u, v);
      skinIndices.push(bi[0], bi[1], bi[2], bi[3]);
      skinWeights.push(bw[0], bw[1], bw[2], bw[3]);
      return positions.length / 3 - 1;
    },
    toGeometry: () => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
      geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    },
  };
}

/**
 * Evaluates a point on the torso garment shell cleanly conforming to body curvature
 * with subtle tailored waist & hem drape folds.
 */
function sampleGarmentTorsoPoint(
  lm: AvatarLandmarks,
  worldY: number,
  theta: number,
  radialOffset: number,
  flareFactor = 1.0,
  foldAmp = 0.0022
): THREE.Vector3 {
  const sampleY = Math.max(worldY, lm.hipY - 0.04);
  const ring = evaluateTorsoRing(lm, sampleY);

  let hemSpread = 1.0;
  if (worldY < lm.hipY - 0.015) {
    const belowHip = lm.hipY - 0.015 - worldY;
    hemSpread = 1.0 + belowHip * 0.25 * flareFactor;
  }

  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  const mod = evaluateTorsoAngleMod(lm, sampleY, cosT, sinT);

  // Realistic subtle waist & lower-hem vertical drape folds (strictly >= 0 so hem never dips inward into pants)
  const waistDist = Math.abs(worldY - lm.waistY);
  const hemBoost = worldY < lm.waistY ? THREE.MathUtils.clamp((lm.waistY - worldY) / 0.28, 0, 1) : 0;
  const foldWave =
    foldAmp *
    (0.4 * Math.exp(-Math.pow(waistDist / 0.14, 2)) + 0.7 * hemBoost) *
    (0.5 + 0.5 * Math.sin(theta * 9 + worldY * 14));

  let baseRx = ring.rx * mod.radialMul * hemSpread;
  if (worldY <= lm.hipY + 0.035 && radialOffset >= UPPER_WAIST_CLEARANCE) {
    // Prevent upper-thigh/trouser sides from poking through shirt/kurta/blazer hems at wide hip settings
    const hipWeight = THREE.MathUtils.smoothstep(lm.hipY + 0.035 - worldY, 0, 0.07);
    const minHipClearRx = (lm.hipOffsetX + lm.thighR * 1.03) * 0.985;
    baseRx = Math.max(baseRx, THREE.MathUtils.lerp(baseRx, minHipClearRx, hipWeight));
  }
  const rx = baseRx + radialOffset + foldWave;
  const zScale = sinT >= 0 ? ring.frontScale : ring.backScale;
  const rz = ring.rz * mod.radialMul * zScale * hemSpread + radialOffset + foldWave;

  return new THREE.Vector3(rx * cosT, worldY, ring.offsetZ + rz * sinT + mod.zAdd);
}

/**
 * Builds a tailored torso garment SkinnedMesh with uniform world-metric UVs,
 * subtle hem drape, and optional contoured bottom hem thickness.
 */
function buildSkinnedTorsoShell(
  rig: AvatarRig,
  mat: THREE.Material,
  opts: {
    yBottom: number;
    yTop: number;
    radialOffset: number;
    useUpperClearanceProfile?: boolean;
    isOuterLayer?: boolean;
    flareFactor?: number;
    foldAmp?: number;
    frontCutawayHalfAngleFn?: (worldY: number) => number;
    rows?: number;
    cols?: number;
  }
): { mesh: THREE.SkinnedMesh; geo: THREE.BufferGeometry } {
  const lm = rig.landmarks;
  const rows = opts.rows ?? 44;
  const cols = opts.cols ?? 52;
  const b = createSkinnedBuffer();

  const verticalSpanM = Math.max(0.15, opts.yTop - opts.yBottom);
  const avgChestCircM = Math.PI * (lm.chestRx + lm.chestRz) * 1.15;
  const uvTileMeters = 0.85;

  for (let i = 0; i <= rows; i++) {
    const vNorm = i / rows;
    const y = THREE.MathUtils.lerp(opts.yBottom, opts.yTop, vNorm);
    const sw = computeTorsoSkinWeights(lm, y);
    const gapHalf = opts.frontCutawayHalfAngleFn ? opts.frontCutawayHalfAngleFn(y) : 0;

    const baseRad = opts.useUpperClearanceProfile
      ? getUpperGarmentRadialAtY(lm, y, opts.radialOffset, opts.isOuterLayer)
      : opts.radialOffset;
    // Slight hem band stiffening thickness at bottom 1.6cm edge
    const hemLip = vNorm < 0.04 ? (1 - vNorm / 0.04) * 0.0024 : 0;

    const startTheta = Math.PI * 0.5 + gapHalf;
    const spanTheta = Math.PI * 2 - gapHalf * 2;
    const arcFrac = spanTheta / (Math.PI * 2);

    for (let j = 0; j <= cols; j++) {
      const uNorm = j / cols;
      const theta = startTheta + uNorm * spanTheta;
      const pt = sampleGarmentTorsoPoint(
        lm,
        y,
        theta,
        baseRad + hemLip,
        opts.flareFactor ?? 1.0,
        opts.foldAmp ?? 0.0022
      );
      const uWorld = uNorm * arcFrac * (avgChestCircM / uvTileMeters);
      const vWorld = vNorm * (verticalSpanM / uvTileMeters);
      b.pushVertex(pt.x, pt.y, pt.z, uWorld, vWorld, sw.indices, sw.weights);
    }
  }

  const stride = cols + 1;
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const idx0 = i * stride + j;
      const idx1 = (i + 1) * stride + j;
      const idx2 = (i + 1) * stride + (j + 1);
      const idx3 = i * stride + (j + 1);
      b.indices.push(idx0, idx1, idx3);
      b.indices.push(idx1, idx2, idx3);
    }
  }

  const geo = b.toGeometry();
  if (!opts.frontCutawayHalfAngleFn) {
    weldWrapNormals(geo, 0, rows, cols);
  }
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.bind(rig.skeleton);
  return { mesh, geo };
}

/**
 * Builds sculpted 3D folded blazer notched lapels + collar roll with outer thickness.
 */
function buildSkinnedBlazerLapels(
  rig: AvatarRig,
  mat: THREE.Material,
  radialOffset: number,
  buttonY: number,
  vHalfAngleFn: (y: number) => number
): { mesh: THREE.SkinnedMesh; geo: THREE.BufferGeometry } {
  const lm = rig.landmarks;
  const b = createSkinnedBuffer();
  const rows = 22;
  const yStart = buttonY;
  const yEnd = lm.neckBaseY + 0.014;

  for (const side of [-1, 1] as const) {
    const startIdx = b.positions.length / 3;
    for (let i = 0; i <= rows; i++) {
      const t = i / rows;
      const y = THREE.MathUtils.lerp(yStart, yEnd, t);
      const radAtY = getUpperGarmentRadialAtY(lm, y, radialOffset, true);
      const gap = vHalfAngleFn(y);
      const innerTheta = Math.PI * 0.5 - side * gap;
      // Distinct tailored V-notch cutout around t = 0.68..0.76
      const notchCut = t > 0.64 && t < 0.76 ? -0.11 * Math.sin(((t - 0.64) / 0.12) * Math.PI) : 0;
      const lapelWidth = Math.sin(t * Math.PI) * 0.30 + notchCut;
      const outerTheta = innerTheta - side * Math.max(0.055, lapelWidth);

      const pInner = sampleGarmentTorsoPoint(lm, y, innerTheta, radAtY + 0.003, 1.0, 0);
      const pOuter = sampleGarmentTorsoPoint(lm, y, outerTheta, radAtY + 0.011, 1.0, 0);
      const sw = computeTorsoSkinWeights(lm, y);

      b.pushVertex(pInner.x, pInner.y, pInner.z, 0, t * 0.5, sw.indices, sw.weights);
      b.pushVertex(pOuter.x, pOuter.y, pOuter.z, 0.16, t * 0.5, sw.indices, sw.weights);
    }

    for (let i = 0; i < rows; i++) {
      const a = startIdx + i * 2;
      const b0 = startIdx + i * 2 + 1;
      const c = startIdx + (i + 1) * 2;
      const d = startIdx + (i + 1) * 2 + 1;
      if (side === 1) {
        b.indices.push(a, b0, c);
        b.indices.push(b0, d, c);
      } else {
        b.indices.push(a, c, b0);
        b.indices.push(b0, c, d);
      }
    }
  }

  // Sculpted back collar roll connecting left and right lapels neatly around the neck (outside inner shirt spread collar!)
  const colStart = b.positions.length / 3;
  const colSegs = 22;
  const neckRad = getUpperGarmentRadialAtY(lm, lm.neckBaseY, radialOffset, true);
  for (let j = 0; j <= colSegs; j++) {
    const u = j / colSegs;
    const theta = THREE.MathUtils.lerp(Math.PI * 0.72, Math.PI * 2.28, u);
    const pLow = sampleGarmentTorsoPoint(lm, lm.neckBaseY - 0.012, theta, neckRad + 0.003, 1, 0);
    const pHigh = sampleGarmentTorsoPoint(lm, lm.neckBaseY + 0.028, theta, neckRad + 0.0095, 1, 0);
    const sw = computeTorsoSkinWeights(lm, lm.neckBaseY);
    b.pushVertex(pLow.x, pLow.y, pLow.z, u * 0.45, 0, sw.indices, sw.weights);
    b.pushVertex(pHigh.x, pHigh.y, pHigh.z, u * 0.45, 0.06, sw.indices, sw.weights);
  }
  for (let j = 0; j < colSegs; j++) {
    const a = colStart + j * 2;
    const b0 = colStart + j * 2 + 1;
    const c = colStart + (j + 1) * 2;
    const d = colStart + (j + 1) * 2 + 1;
    b.indices.push(a, b0, c);
    b.indices.push(b0, d, c);
  }

  const geo = b.toGeometry();
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.bind(rig.skeleton);
  return { mesh, geo };
}

/**
 * Builds a contoured curved surface patch (pockets, pocket square, placket, belt, pouch)
 * respecting upper garment clearance profiles cleanly.
 */
function buildSkinnedCurvedPatch(
  rig: AvatarRig,
  mat: THREE.Material,
  yMin: number,
  yMax: number,
  thetaCenter: number,
  thetaHalfWidth: number,
  radialOffset: number,
  thickness = 0.004,
  useUpperClearanceProfile = false
): { mesh: THREE.SkinnedMesh; geo: THREE.BufferGeometry } {
  const lm = rig.landmarks;
  const b = createSkinnedBuffer();
  const rows = 10;
  const cols = 10;
  const spanY = Math.max(0.02, yMax - yMin);

  for (let i = 0; i <= rows; i++) {
    const v = i / rows;
    const y = THREE.MathUtils.lerp(yMin, yMax, v);
    const sw = computeTorsoSkinWeights(lm, y);
    const radBase = useUpperClearanceProfile
      ? getUpperGarmentRadialAtY(lm, y, radialOffset)
      : radialOffset;
    for (let j = 0; j <= cols; j++) {
      const u = j / cols;
      const theta = thetaCenter + (u - 0.5) * 2 * thetaHalfWidth;
      const edgeFade = Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
      const pt = sampleGarmentTorsoPoint(
        lm,
        y,
        theta,
        radBase + thickness * (0.35 + 0.65 * Math.pow(edgeFade, 0.35)),
        1.0,
        0
      );
      b.pushVertex(pt.x, pt.y, pt.z, u * 0.2, v * (spanY / 0.85), sw.indices, sw.weights);
    }
  }

  const stride = cols + 1;
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * stride + j;
      const b0 = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      b.indices.push(a, b0, d);
      b.indices.push(b0, c, d);
    }
  }

  const geo = b.toGeometry();
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.bind(rig.skeleton);
  return { mesh, geo };
}

/**
 * Builds true 3D cylindrical domed buttons skinned to spine bones so buttons
 * stand out in 3D relief along the front placket and track Walk animation cleanly.
 */
function buildSkinned3DButtons(
  rig: AvatarRig,
  mat: THREE.Material,
  yPositions: number[],
  radialOffset: number,
  theta = Math.PI * 0.5,
  radius = 0.0072,
  useUpperClearanceProfile = true
): { mesh: THREE.SkinnedMesh; geo: THREE.BufferGeometry } {
  const lm = rig.landmarks;
  const b = createSkinnedBuffer();
  const segs = 12;
  const depth = 0.0042;

  for (const y of yPositions) {
    const radBase = useUpperClearanceProfile
      ? getUpperGarmentRadialAtY(lm, y, radialOffset)
      : radialOffset;
    const basePt = sampleGarmentTorsoPoint(lm, y, theta, radBase + 0.001, 1.0, 0);
    const outPt = sampleGarmentTorsoPoint(lm, y, theta, radBase + 0.001 + depth, 1.0, 0);
    const normal = outPt.clone().sub(basePt).normalize();
    const tangentX = new THREE.Vector3(1, 0, 0);
    const upY = new THREE.Vector3(0, 1, 0);
    const sw = computeTorsoSkinWeights(lm, y);

    const ringStart = b.positions.length / 3;
    // Back rim ring, front beveled rim ring
    for (let ring = 0; ring < 2; ring++) {
      const rScale = ring === 0 ? 1.0 : 0.88;
      const center = ring === 0 ? basePt : outPt;
      for (let s = 0; s <= segs; s++) {
        const ang = (s / segs) * Math.PI * 2;
        const px = center.x + Math.cos(ang) * radius * rScale * tangentX.x;
        const py = center.y + Math.sin(ang) * radius * rScale * upY.y;
        const pz = center.z + Math.cos(ang) * radius * rScale * tangentX.z;
        b.pushVertex(px, py, pz, s / segs, ring, sw.indices, sw.weights);
      }
    }
    const stride = segs + 1;
    for (let s = 0; s < segs; s++) {
      const a = ringStart + s;
      const b0 = ringStart + stride + s;
      const c = ringStart + stride + s + 1;
      const d = ringStart + s + 1;
      b.indices.push(a, b0, d);
      b.indices.push(b0, c, d);
    }

    // Domed front face center
    const domePt = outPt.clone().addScaledVector(normal, 0.0014);
    const capIdx = b.pushVertex(domePt.x, domePt.y, domePt.z, 0.5, 1, sw.indices, sw.weights);
    for (let s = 0; s < segs; s++) {
      b.indices.push(ringStart + stride + s, capIdx, ringStart + stride + s + 1);
    }
  }

  const geo = b.toGeometry();
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  mesh.bind(rig.skeleton);
  return { mesh, geo };
}

/**
 * Builds a realistic 3D sculpted Silk Necktie (Windsor Knot + Tapered Blade) hugging chest contour!
 */
function buildSkinnedNecktie(
  rig: AvatarRig,
  tieMat: THREE.Material,
  shirtClearance: number
): { mesh: THREE.SkinnedMesh; geo: THREE.BufferGeometry } {
  const lm = rig.landmarks;
  const b = createSkinnedBuffer();
  const rows = 20;
  const yTop = lm.neckBaseY + 0.008;
  const yBottom = lm.waistY + 0.02;

  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const y = THREE.MathUtils.lerp(yBottom, yTop, t);
    const sw = computeTorsoSkinWeights(lm, y);
    const shirtRad = getUpperGarmentRadialAtY(lm, y, shirtClearance);

    let halfAngle = 0.075;
    let bulge = 0.0055;
    if (t < 0.08) {
      halfAngle = THREE.MathUtils.lerp(0.004, 0.095, t / 0.08);
    } else if (t < 0.86) {
      halfAngle = THREE.MathUtils.lerp(0.095, 0.042, (t - 0.08) / 0.78);
    } else if (t < 0.93) {
      halfAngle = THREE.MathUtils.lerp(0.042, 0.092, (t - 0.86) / 0.07);
      bulge = 0.011;
    } else {
      halfAngle = THREE.MathUtils.lerp(0.092, 0.12, (t - 0.93) / 0.07);
      bulge = 0.013;
    }

    const pLeft = sampleGarmentTorsoPoint(lm, y, Math.PI * 0.5 - halfAngle, shirtRad + 0.002, 1, 0);
    const pCenter = sampleGarmentTorsoPoint(lm, y, Math.PI * 0.5, shirtRad + bulge, 1, 0);
    const pRight = sampleGarmentTorsoPoint(lm, y, Math.PI * 0.5 + halfAngle, shirtRad + 0.002, 1, 0);

    b.pushVertex(pLeft.x, pLeft.y, pLeft.z, 0, t, sw.indices, sw.weights);
    b.pushVertex(pCenter.x, pCenter.y, pCenter.z, 0.5, t, sw.indices, sw.weights);
    b.pushVertex(pRight.x, pRight.y, pRight.z, 1, t, sw.indices, sw.weights);
  }

  for (let i = 0; i < rows; i++) {
    const r0 = i * 3;
    const r1 = (i + 1) * 3;
    b.indices.push(r0, r1, r0 + 1);
    b.indices.push(r0 + 1, r1, r1 + 1);
    b.indices.push(r0 + 1, r1 + 1, r0 + 2);
    b.indices.push(r0 + 2, r1 + 1, r1 + 2);
  }

  const geo = b.toGeometry();
  const mesh = new THREE.SkinnedMesh(geo, tieMat);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  mesh.bind(rig.skeleton);
  return { mesh, geo };
}

/**
 * Builds distinct, volumetric 3D Collars:
 * - 'mandarin': structured Ban/Mandarin double-walled collar band for Kurtas/Sherwani
 * - 'spread': two-piece folded collar stand + turned-down pointed collar leaves for Shirts
 * - 'crew': ribbed knit crew neckband
 * - 'hood': draped 3D hoodie cowl
 */
function buildSkinnedCollar(
  rig: AvatarRig,
  mat: THREE.Material,
  style: 'spread' | 'mandarin' | 'crew' | 'hood',
  targetTorsoClearance: number
): { mesh: THREE.SkinnedMesh; geo: THREE.BufferGeometry } {
  const lm = rig.landmarks;
  const b = createSkinnedBuffer();
  const neckRad = getUpperGarmentRadialAtY(lm, lm.neckBaseY, targetTorsoClearance);

  if (style === 'crew') {
    const rows = 8;
    const cols = 32;
    for (let i = 0; i <= rows; i++) {
      const v = i / rows;
      const y = THREE.MathUtils.lerp(lm.neckBaseY - 0.016, lm.neckBaseY + 0.009, v);
      const sw = computeTorsoSkinWeights(lm, y);
      for (let j = 0; j <= cols; j++) {
        const u = j / cols;
        const theta = u * Math.PI * 2;
        const rib = Math.sin(v * Math.PI) * 0.0055;
        const pt = sampleGarmentTorsoPoint(lm, y, theta, neckRad + rib, 1, 0);
        b.pushVertex(pt.x, pt.y, pt.z, u * 0.35, v * 0.08, sw.indices, sw.weights);
      }
    }
    const stride = cols + 1;
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const a = i * stride + j;
        const b0 = (i + 1) * stride + j;
        const c = (i + 1) * stride + (j + 1);
        const d = i * stride + (j + 1);
        b.indices.push(a, b0, d);
        b.indices.push(b0, c, d);
      }
    }
  } else if (style === 'mandarin') {
    // Sleek tailored Ban / Mandarin stand collar
    const cols = 32;
    const gap = 0.11;
    const startT = Math.PI * 0.5 + gap;
    const spanT = Math.PI * 2 - gap * 2;
    const profilePts: { y: number; r: number }[] = [
      { y: lm.neckBaseY - 0.002, r: neckRad + 0.002 },
      { y: lm.neckBaseY + 0.012, r: neckRad + 0.003 },
      { y: lm.neckBaseY + 0.024, r: neckRad + 0.0025 },
      { y: lm.neckBaseY + 0.025, r: neckRad + 0.0005 },
    ];
    const rows = profilePts.length - 1;
    for (let i = 0; i <= rows; i++) {
      const prof = profilePts[i];
      const sw = computeTorsoSkinWeights(lm, lm.neckBaseY + 0.01);
      for (let j = 0; j <= cols; j++) {
        const u = j / cols;
        const theta = startT + u * spanT;
        const tipTaper = Math.sin(u * Math.PI);
        const pt = sampleGarmentTorsoPoint(
          lm,
          prof.y - (1 - tipTaper) * 0.002,
          theta,
          prof.r,
          1,
          0
        );
        b.pushVertex(pt.x, pt.y, pt.z, u * 0.4, (i / rows) * 0.08, sw.indices, sw.weights);
      }
    }
    const stride = cols + 1;
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const a = i * stride + j;
        const b0 = (i + 1) * stride + j;
        const c = (i + 1) * stride + (j + 1);
        const d = i * stride + (j + 1);
        b.indices.push(a, b0, d);
        b.indices.push(b0, c, d);
      }
    }
  } else if (style === 'spread') {
    // Sleek 2-piece folded dress/casual shirt collar
    const cols = 34;
    const gap = 0.14;
    const startT = Math.PI * 0.5 + gap;
    const spanT = Math.PI * 2 - gap * 2;
    const sw = computeTorsoSkinWeights(lm, lm.neckBaseY + 0.008);

    // Part A: Collar stand
    const standStart = b.positions.length / 3;
    for (let i = 0; i <= 2; i++) {
      const v = i / 2;
      const y = THREE.MathUtils.lerp(lm.neckBaseY - 0.002, lm.neckBaseY + 0.02, v);
      for (let j = 0; j <= cols; j++) {
        const u = j / cols;
        const theta = startT + u * spanT;
        const pt = sampleGarmentTorsoPoint(lm, y, theta, neckRad + 0.002, 1, 0);
        b.pushVertex(pt.x, pt.y, pt.z, u * 0.42, v * 0.05, sw.indices, sw.weights);
      }
    }
    const sStride = cols + 1;
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < cols; j++) {
        const a = standStart + i * sStride + j;
        const b0 = standStart + (i + 1) * sStride + j;
        const c = standStart + (i + 1) * sStride + (j + 1);
        const d = standStart + i * sStride + (j + 1);
        b.indices.push(a, b0, d);
        b.indices.push(b0, c, d);
      }
    }

    // Part B: Turned-over folded collar leaf resting smoothly on upper chest
    const leafStart = b.positions.length / 3;
    const leafRows = 4;
    for (let i = 0; i <= leafRows; i++) {
      const v = i / leafRows;
      for (let j = 0; j <= cols; j++) {
        const u = j / cols;
        const theta = startT + u * spanT;
        const frontWeight = Math.pow(Math.max(0, Math.sin(theta)), 0.85);
        const leafDrop = THREE.MathUtils.lerp(0.02, 0.036, frontWeight) * v;
        const y = lm.neckBaseY + 0.021 - leafDrop;
        const spreadR = neckRad + 0.0035 + v * (0.011 + 0.007 * frontWeight);
        const pt = sampleGarmentTorsoPoint(lm, y, theta, spreadR, 1, 0);
        b.pushVertex(pt.x, pt.y, pt.z, u * 0.42, v * 0.08, sw.indices, sw.weights);
      }
    }
    for (let i = 0; i < leafRows; i++) {
      for (let j = 0; j < cols; j++) {
        const a = leafStart + i * sStride + j;
        const b0 = leafStart + (i + 1) * sStride + j;
        const c = leafStart + (i + 1) * sStride + (j + 1);
        const d = leafStart + i * sStride + (j + 1);
        b.indices.push(a, d, b0);
        b.indices.push(b0, d, c);
      }
    }
  } else if (style === 'hood') {
    const rows = 12;
    const cols = 28;
    for (let i = 0; i <= rows; i++) {
      const v = i / rows;
      const sw = computeTorsoSkinWeights(lm, lm.neckBaseY);
      for (let j = 0; j <= cols; j++) {
        const u = j / cols;
        const theta = THREE.MathUtils.lerp(Math.PI * 0.62, Math.PI * 2.38, u);
        const backWeight = Math.max(0, -Math.sin(theta));
        const y =
          lm.neckBaseY +
          v * 0.058 +
          backWeight * Math.sin(v * Math.PI) * 0.022;
        const radial =
          neckRad + 0.012 + Math.sin(v * Math.PI) * (0.022 + backWeight * 0.056);
        const pt = sampleGarmentTorsoPoint(lm, y, theta, radial, 1, 0);
        b.pushVertex(pt.x, pt.y, pt.z, u * 0.5, v * 0.2, sw.indices, sw.weights);
      }
    }
    const stride = cols + 1;
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const a = i * stride + j;
        const b0 = (i + 1) * stride + j;
        const c = (i + 1) * stride + (j + 1);
        const d = i * stride + (j + 1);
        b.indices.push(a, b0, d);
        b.indices.push(b0, c, d);
      }
    }
  }

  const geo = b.toGeometry();
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.bind(rig.skeleton);
  return { mesh, geo };
}

/**
 * Builds seamless bone-weighted tapered garment sleeves with visible 3D wrist/rolled cuffs
 * and optional cuff buttons, mapped with uniform world-metric UVs so stripes stay crisp.
 */
function buildSkinnedSleeves(
  rig: AvatarRig,
  mat: THREE.Material,
  radialOffset: number,
  mode: 'full' | 'suit-jacket' | 'short' | 'rolled' | 'bell' | 'cap',
  cuffMat?: THREE.Material,
  cuffButtonMat?: THREE.Material,
  shortenLeftSleeve = false
): { meshes: THREE.SkinnedMesh[]; geometries: THREE.BufferGeometry[] } {
  const lm = rig.landmarks;
  const maxT =
    mode === 'cap'
      ? 0.16
      : mode === 'short'
      ? 0.34
      : mode === 'rolled'
      ? 0.72
      : mode === 'suit-jacket'
      ? 0.955
      : 1.008;

  const canClearWrist =
    shortenLeftSleeve &&
    (mode === 'full' || mode === 'suit-jacket' || mode === 'rolled' || mode === 'bell');
  const getSideMaxT = (side: -1 | 1): number =>
    canClearWrist && side === -1 ? maxT * 0.86 : maxT;

  const armRings = 32;
  const armCols = 26;
  const b = createSkinnedBuffer();
  const sleeveStarts: number[] = [];

  const totalArmLen = lm.upperArmLen + lm.forearmLen;
  const sleeveLenM = Math.max(0.1, totalArmLen * maxT);
  const sleeveCircumM = Math.PI * 2 * lm.upperArmR;
  const uvTileMeters = 0.85;

  // Smooth shoulder-to-sleeve transition ease aligned cleanly with torso drape
  const sleeveEase = Math.min(radialOffset * 0.44 + 0.004, 0.019);

  for (const side of [-1, 1] as const) {
    const sideMaxT = getSideMaxT(side);
    const tCap = evaluateArmCrossSection(lm, side, -0.05).tCap;
    const startIdx = b.positions.length / 3;
    sleeveStarts.push(startIdx);

    for (let i = 0; i <= armRings; i++) {
      const frac = i / armRings;
      const t = THREE.MathUtils.lerp(tCap, sideMaxT, frac);
      const sec = evaluateArmCrossSection(lm, side, t);
      const sw = computeArmSkinWeights(side, t);

      let extraR = sleeveEase;
      let extraCy = 0;

      if (t < 0) {
        const domeU = THREE.MathUtils.clamp((t - tCap) / Math.max(0.0001, -tCap), 0, 1);
        const phi = domeU * Math.PI * 0.5;
        extraR = sleeveEase * Math.pow(Math.sin(phi), 0.78);
        extraCy = sleeveEase * 0.65 * Math.cos(phi);
      } else {
        if (t < 0.14) {
          // Gentle shoulder-head rounding blending cleanly into upper sleeve without blocky ridges
          const shU = THREE.MathUtils.smoothstep(t, 0, 0.14);
          extraR = THREE.MathUtils.lerp(sleeveEase * 0.92, sleeveEase, shU);
        }
        if (mode === 'bell' && t > 0.55) {
          extraR += ((t - 0.55) / 0.42) * 0.034;
        } else if ((mode === 'rolled' || mode === 'full') && frac > 0.9) {
          // Crisp visible stepped sleeve cuff band
          extraR += 0.004;
        } else if (mode === 'cap' && frac > 0.85) {
          extraR = Math.max(0.0025, extraR - (frac - 0.85) * 0.015);
        } else if (t > 0.48 && mode !== 'bell') {
          // Subtle tailored sleeve taper from elbow to wrist
          const taperT = (t - 0.48) / Math.max(0.1, maxT - 0.48);
          extraR = THREE.MathUtils.lerp(sleeveEase, Math.max(0.006, sleeveEase * 0.78), taperT);
        }
      }

      const elbowFold = t > 0 ? Math.exp(-Math.pow((t - 0.52) / 0.08, 2)) * 0.0018 : 0;

      for (let j = 0; j <= armCols; j++) {
        const uNorm = j / armCols;
        const theta = uNorm * Math.PI * 2;
        const wave = Math.sin(theta * 6) * elbowFold;
        const ox = Math.cos(theta) * (sec.rx + extraR + wave);
        const oz = Math.sin(theta) * (sec.rz + extraR + wave);

        const wx = sec.cx + ox * sec.cosA;
        const wy = sec.cy + extraCy + ox * sec.sinA;
        const wz = sec.cz + oz;
        b.pushVertex(
          wx,
          wy,
          wz,
          uNorm * (sleeveCircumM / uvTileMeters),
          frac * (sleeveLenM / uvTileMeters),
          sw.indices,
          sw.weights
        );
      }
    }

    const stride = armCols + 1;
    for (let i = 0; i < armRings; i++) {
      for (let j = 0; j < armCols; j++) {
        const a = startIdx + i * stride + j;
        const b0 = startIdx + (i + 1) * stride + j;
        const c = startIdx + (i + 1) * stride + (j + 1);
        const d = startIdx + i * stride + (j + 1);
        b.indices.push(a, d, b0);
        b.indices.push(b0, d, c);
      }
    }
  }

  const geo = b.toGeometry();
  for (const sIdx of sleeveStarts) {
    weldWrapNormals(geo, sIdx, armRings, armCols, true, false);
  }
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.bind(rig.skeleton);

  const meshes = [mesh];
  const geometries = [geo];

  // Add distinct 3D layered Sleeve Cuffs (dress shirt peeking cuffs on suit-jacket, or tailored cuffs on full/rolled sleeves)
  const hasVisibleCuffBand =
    mode === 'suit-jacket' || mode === 'full' || mode === 'rolled';

  if (hasVisibleCuffBand) {
    const cuffMaterial = mode === 'suit-jacket' && cuffMat ? cuffMat : mat;
    const cuffB = createSkinnedBuffer();
    const cuffStarts: number[] = [];
    const cuffRows = 6; // extra row folds inward at cuff mouth for real 3D fabric thickness
    const cuffCols = 22;
    const tStart = mode === 'suit-jacket' ? 0.915 : maxT - 0.088;
    const tEnd = mode === 'suit-jacket' ? 1.002 : maxT + 0.008;

    for (const side of [-1, 1] as const) {
      const sideMaxT = getSideMaxT(side);
      const sideTStart =
        mode === 'suit-jacket' ? sideMaxT - 0.04 : sideMaxT - 0.088;
      const sideTEnd =
        mode === 'suit-jacket' ? sideMaxT + 0.006 : sideMaxT + 0.008;
      const startIdx = cuffB.positions.length / 3;
      cuffStarts.push(startIdx);

      for (let i = 0; i <= cuffRows; i++) {
        const isInnerLip = i === cuffRows;
        const frac = isInnerLip ? 0.86 : i / (cuffRows - 1);
        const t = THREE.MathUtils.lerp(sideTStart, sideTEnd, frac);
        const sec = evaluateArmCrossSection(lm, side, t);
        const sw = computeArmSkinWeights(side, Math.min(t, 1.0));
        const outerEase =
          mode === 'suit-jacket'
            ? Math.max(0.0072, sleeveEase * 0.56)
            : Math.max(0.0088, sleeveEase * 0.85) + 0.0044 * Math.sin(Math.min(frac * 1.15, 1) * Math.PI * 0.85);

        const rxTarget = isInnerLip ? Math.max(sec.rx * 0.88, lm.wristR * 0.92) : sec.rx + outerEase;
        const rzTarget = isInnerLip ? Math.max(sec.rz * 0.88, lm.wristR * 0.76) : sec.rz + outerEase;

        for (let j = 0; j <= cuffCols; j++) {
          const uNorm = j / cuffCols;
          const theta = uNorm * Math.PI * 2;
          const ox = Math.cos(theta) * rxTarget;
          const oz = Math.sin(theta) * rzTarget;
          cuffB.pushVertex(
            sec.cx + ox * sec.cosA,
            sec.cy + ox * sec.sinA,
            sec.cz + oz,
            uNorm * (sleeveCircumM / uvTileMeters),
            frac * 0.08,
            sw.indices,
            sw.weights
          );
        }
      }
      const stride = cuffCols + 1;
      for (let i = 0; i < cuffRows; i++) {
        for (let j = 0; j < cuffCols; j++) {
          const a = startIdx + i * stride + j;
          const b0 = startIdx + (i + 1) * stride + j;
          const c = startIdx + (i + 1) * stride + (j + 1);
          const d = startIdx + i * stride + (j + 1);
          cuffB.indices.push(a, d, b0);
          cuffB.indices.push(b0, d, c);
        }
      }
    }

    const cuffGeo = cuffB.toGeometry();
    for (const cIdx of cuffStarts) {
      weldWrapNormals(cuffGeo, cIdx, cuffRows, cuffCols);
    }
    const cuffMesh = new THREE.SkinnedMesh(cuffGeo, cuffMaterial);
    cuffMesh.castShadow = true;
    cuffMesh.receiveShadow = true;
    cuffMesh.frustumCulled = false;
    cuffMesh.bind(rig.skeleton);
    meshes.push(cuffMesh);
    geometries.push(cuffGeo);

    // Add tiny 3D cuff button on outer wrist when cuffButtonMat is supplied
    if (cuffButtonMat && mode !== 'suit-jacket') {
      const btnB = createSkinnedBuffer();
      const tMid = (tStart + tEnd) * 0.5;
      const btnR = 0.0052;
      const segs = 10;
      for (const side of [-1, 1] as const) {
        const sideMaxT = getSideMaxT(side);
        const tMid = sideMaxT - 0.04;
        const sec = evaluateArmCrossSection(lm, side, tMid);
        const sw = computeArmSkinWeights(side, Math.min(tMid, 1.0));
        const rOut = sec.rx + Math.max(0.0085, sleeveEase * 0.85) + 0.0055;
        const bx = sec.cx + side * rOut * sec.cosA;
        const by = sec.cy + side * rOut * sec.sinA;
        const bz = sec.cz - sec.rz * 0.35;

        const centerIdx = btnB.pushVertex(
          bx + side * 0.0025,
          by,
          bz,
          0.5,
          0.5,
          sw.indices,
          sw.weights
        );
        const rimStart = btnB.positions.length / 3;
        for (let s = 0; s <= segs; s++) {
          const ang = (s / segs) * Math.PI * 2;
          btnB.pushVertex(
            bx,
            by + Math.sin(ang) * btnR,
            bz + Math.cos(ang) * btnR,
            0.5,
            0.5,
            sw.indices,
            sw.weights
          );
        }
        for (let s = 0; s < segs; s++) {
          btnB.indices.push(centerIdx, rimStart + s, rimStart + s + 1);
        }
      }
      const btnGeo = btnB.toGeometry();
      const btnMesh = new THREE.SkinnedMesh(btnGeo, cuffButtonMat);
      btnMesh.frustumCulled = false;
      btnMesh.bind(rig.skeleton);
      meshes.push(btnMesh);
      geometries.push(btnGeo);
    }
  }

  return { meshes, geometries };
}

/**
 * Builds seamless, tailored bone-weighted Trousers / Jeans / Shalwar / Churidar
 * resting naturally atop shoes with tight inner waist so upper garments NEVER clip.
 */
function buildSkinnedTrousers(
  rig: AvatarRig,
  lowerMat: THREE.Material,
  kind: 'formal-trousers' | 'jeans' | 'shalwar' | 'churidar' | 'gharara',
  ease: number,
  beltMat: THREE.Material,
  buckleMat: THREE.Material,
  stitchMat?: THREE.Material,
  includeBelt = true,
  trimMat?: THREE.Material
): { meshes: THREE.SkinnedMesh[]; geometries: THREE.BufferGeometry[] } {
  const lm = rig.landmarks;
  const meshes: THREE.SkinnedMesh[] = [];
  const geometries: THREE.BufferGeometry[] = [];

  const isShalwar = kind === 'shalwar';
  const isChuridar = kind === 'churidar';
  const isJeans = kind === 'jeans';
  const isFormal = kind === 'formal-trousers';
  const isGharara = kind === 'gharara';

  // Keep tucked waistband sleek inside +0.036 upper garments, while pelvis/crotch gets full +0.025 clearance over skin
  const waistInnerEase = Math.max(0.004, ease * 0.45);

  // 1. Waistband + Full Pelvis/Crotch Shell (+0.025 radial outer clearance over inner skin pelvis)
  const pelvisB = createSkinnedBuffer();
  const pRows = 16;
  const pCols = 44;
  const yLow = lm.hipY - 0.088;
  const yWaist = lm.waistY - 0.012;

  for (let i = 0; i <= pRows; i++) {
    const v = i / pRows;
    const y = THREE.MathUtils.lerp(yLow, yWaist, v);
    const sw = computeTorsoSkinWeights(lm, y);
    // Full +0.025 clearance over entire pelvis/hip zone, tapering smoothly inward only near tucked waist
    const waistTaper = THREE.MathUtils.smoothstep(y, lm.hipY + 0.01, yWaist);
    const baseClearance = THREE.MathUtils.lerp(
      TROUSER_PELVIS_CLEARANCE,
      waistInnerEase,
      waistTaper
    );
    const extra = isShalwar
      ? baseClearance + 0.006 * (1 - waistTaper * 0.75)
      : baseClearance;

    for (let j = 0; j <= pCols; j++) {
      const u = j / pCols;
      const theta = u * Math.PI * 2;
      const pt = sampleGarmentTorsoPoint(lm, y, theta, extra, 1.0, 0);
      pelvisB.pushVertex(pt.x, pt.y, pt.z, u * 0.9, v * 0.25, sw.indices, sw.weights);
    }
  }
  const pStride = pCols + 1;
  for (let i = 0; i < pRows; i++) {
    for (let j = 0; j < pCols; j++) {
      const a = i * pStride + j;
      const b0 = (i + 1) * pStride + j;
      const c = (i + 1) * pStride + (j + 1);
      const d = i * pStride + (j + 1);
      pelvisB.indices.push(a, b0, d);
      pelvisB.indices.push(b0, c, d);
    }
  }
  // Closed crotch saddle cap beneath the inner skin pelvis cap so ZERO skin triangles can poke through between legs
  const crotchCapIdx = pelvisB.pushVertex(
    0,
    yLow - 0.018,
    -0.002,
    0.5,
    0,
    [BONE_INDEX.Hips, 0, 0, 0],
    [1, 0, 0, 0]
  );
  for (let j = 0; j < pCols; j++) {
    pelvisB.indices.push(crotchCapIdx, j, j + 1);
  }

  const pelvisGeo = pelvisB.toGeometry();
  weldWrapNormals(pelvisGeo, 0, pRows, pCols, true, false);
  const pelvisMesh = new THREE.SkinnedMesh(pelvisGeo, lowerMat);
  pelvisMesh.castShadow = true;
  pelvisMesh.receiveShadow = true;
  pelvisMesh.frustumCulled = false;
  pelvisMesh.bind(rig.skeleton);
  meshes.push(pelvisMesh);
  geometries.push(pelvisGeo);

  // 2. Seamless Left & Right Trouser Legs weighted continuously across Hips -> UpLeg -> Leg -> Foot
  const totalLegLen = lm.thighLen + lm.calfLen;
  const legRows = isGharara ? 36 : 30;
  const legCols = isGharara ? 32 : 26;
  const legB = createSkinnedBuffer();

  for (const side of [-1, 1] as const) {
    const hx = side * lm.hipOffsetX;
    const hy = lm.hipY;
    const startIdx = legB.positions.length / 3;

    for (let i = 0; i <= legRows; i++) {
      const frac = i / legRows;
      const t = THREE.MathUtils.lerp(-0.04, isChuridar ? 0.985 : 1.02, frac);
      const y = Math.max(0.032, hy - t * totalLegLen);

      let r = lm.thighR;
      let oz = 0;
      if (t < 0.505) {
        const u = THREE.MathUtils.clamp(t / 0.505, 0, 1);
        r = THREE.MathUtils.lerp(lm.thighR * 1.04, lm.kneeR, Math.pow(u, 0.88));
      } else {
        const u = (t - 0.505) / 0.495;
        const calfCurve = Math.sin(Math.pow(Math.min(u, 1), 0.75) * Math.PI) * lm.calfR * 0.25;
        r = THREE.MathUtils.lerp(lm.kneeR, lm.ankleR, Math.min(u, 1)) + calfCurve;
        oz = -Math.sin(Math.pow(Math.min(u, 1), 0.75) * Math.PI) * 0.01;
      }

      // Guarantee clean radial outer clearance over skin thighs/hip/crotch so NO skin triangle pokes through
      const hipTuckBlend = THREE.MathUtils.smoothstep(t, 0.08, 0.30);
      let clothR = r + THREE.MathUtils.lerp(TROUSER_PELVIS_CLEARANCE, Math.max(0.015, ease * 0.85 + 0.013), hipTuckBlend);
      if (isShalwar) {
        const baggy = Math.sin((1 - Math.min(frac, 1)) * Math.PI * 0.85) * 0.030 * hipTuckBlend;
        clothR += baggy;
      } else if (isGharara) {
        // Fitted above the knee, then dramatic gathered flare from knee to ankle
        if (t > 0.46) {
          const flareU = THREE.MathUtils.clamp((t - 0.46) / 0.56, 0, 1);
          clothR += Math.pow(flareU, 0.85) * 0.092;
        }
      } else if (isFormal) {
        const minHemR = lm.ankleR * 1.48 + ease;
        if (t > 0.55) {
          clothR = Math.max(clothR + 0.008, THREE.MathUtils.lerp(clothR + 0.008, minHemR, (t - 0.55) / 0.48));
        } else {
          clothR += 0.006 * hipTuckBlend;
        }
      } else if (isJeans) {
        const minHemR = lm.ankleR * 1.38 + ease;
        if (t > 0.6) {
          clothR = Math.max(clothR + 0.005, THREE.MathUtils.lerp(clothR + 0.005, minHemR, (t - 0.6) / 0.43));
        } else {
          clothR += 0.004 * hipTuckBlend;
        }
      }

      const sw = computeLegSkinWeights(side, Math.min(t, 1.0));
      for (let j = 0; j <= legCols; j++) {
        const u = j / legCols;
        const theta = u * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        let creaseBump = 0;
        if (isFormal && Math.abs(cosT) < 0.16) {
          creaseBump = 0.0032 * (1 - Math.abs(cosT) / 0.16);
        }
        const ghararaPleat =
          isGharara && t > 0.46
            ? Math.sin(theta * 14) * 0.008 * THREE.MathUtils.clamp((t - 0.46) / 0.56, 0, 1)
            : 0;
        const kneeFold =
          Math.exp(-Math.pow((t - 0.5) / 0.06, 2)) * 0.0018 * Math.sin(theta * 5);

        const x = hx + cosT * (clothR + kneeFold + ghararaPleat);
        const z = oz + sinT * (clothR * 1.03 + creaseBump + kneeFold + ghararaPleat);
        legB.pushVertex(x, y, z, u * 0.55, frac * 1.15, sw.indices, sw.weights);
      }
    }

    const stride = legCols + 1;
    for (let i = 0; i < legRows; i++) {
      for (let j = 0; j < legCols; j++) {
        const a = startIdx + i * stride + j;
        const b0 = startIdx + (i + 1) * stride + j;
        const c = startIdx + (i + 1) * stride + (j + 1);
        const d = startIdx + i * stride + (j + 1);
        legB.indices.push(a, d, b0);
        legB.indices.push(b0, d, c);
      }
    }
  }

  const legGeo = legB.toGeometry();
  const legStride = legCols + 1;
  const perLegVerts = (legRows + 1) * legStride;
  weldWrapNormals(legGeo, 0, legRows, legCols);
  weldWrapNormals(legGeo, perLegVerts, legRows, legCols);
  const legMesh = new THREE.SkinnedMesh(legGeo, lowerMat);
  legMesh.castShadow = true;
  legMesh.receiveShadow = true;
  legMesh.frustumCulled = false;
  legMesh.bind(rig.skeleton);
  meshes.push(legMesh);
  geometries.push(legGeo);

  // Gharara knee & hem zari trim bands
  if (isGharara && trimMat) {
    const bandB = createSkinnedBuffer();
    const bCols = 28;
    const bands = [
      { t0: 0.45, t1: 0.49, extraR: 0.022 },
      { t0: 0.94, t1: 1.02, extraR: 0.095 },
    ];
    for (const band of bands) {
      for (const side of [-1, 1] as const) {
        const hx = side * lm.hipOffsetX;
        const hy = lm.hipY;
        const startIdx = bandB.positions.length / 3;
        for (let rI = 0; rI <= 1; rI++) {
          const t = rI === 0 ? band.t0 : band.t1;
          const y = Math.max(0.032, hy - t * totalLegLen);
          const uLeg = THREE.MathUtils.clamp((t - 0.505) / 0.495, 0, 1);
          const baseR =
            t < 0.505
              ? THREE.MathUtils.lerp(lm.thighR * 1.04, lm.kneeR, Math.pow(t / 0.505, 0.88))
              : THREE.MathUtils.lerp(lm.kneeR, lm.ankleR, uLeg) +
                Math.sin(Math.pow(uLeg, 0.75) * Math.PI) * lm.calfR * 0.25;
          const oz = t >= 0.505 ? -Math.sin(Math.pow(uLeg, 0.75) * Math.PI) * 0.01 : 0;
          const rad = baseR + Math.max(0.02, ease * 0.85) + band.extraR;
          const sw = computeLegSkinWeights(side, Math.min(t, 1.0));
          for (let j = 0; j <= bCols; j++) {
            const u = j / bCols;
            const theta = u * Math.PI * 2;
            const pleat = band.t0 > 0.8 ? Math.sin(theta * 14) * 0.008 : 0;
            bandB.pushVertex(
              hx + Math.cos(theta) * (rad + pleat),
              y,
              oz + Math.sin(theta) * (rad * 1.03 + pleat),
              u,
              rI * 0.15,
              sw.indices,
              sw.weights
            );
          }
        }
        const stride = bCols + 1;
        for (let j = 0; j < bCols; j++) {
          const a = startIdx + j;
          const b0 = startIdx + stride + j;
          const c = startIdx + stride + j + 1;
          const d = startIdx + j + 1;
          bandB.indices.push(a, d, b0);
          bandB.indices.push(b0, d, c);
        }
      }
    }
    const bandGeo = bandB.toGeometry();
    const bandMesh = new THREE.SkinnedMesh(bandGeo, trimMat);
    bandMesh.castShadow = true;
    bandMesh.frustumCulled = false;
    bandMesh.bind(rig.skeleton);
    meshes.push(bandMesh);
    geometries.push(bandGeo);
  }

  // 3. Tailored Leather Belt & Brushed Buckle kept snug well inside +0.035 upper clearance
  if (includeBelt && (isFormal || isJeans)) {
    const beltPatch = buildSkinnedCurvedPatch(
      rig,
      beltMat,
      yWaist - 0.032,
      yWaist - 0.006,
      Math.PI * 1.5,
      Math.PI * 0.99,
      waistInnerEase + 0.0012,
      0.0022
    );
    meshes.push(beltPatch.mesh);
    geometries.push(beltPatch.geo);

    const bucklePatch = buildSkinnedCurvedPatch(
      rig,
      buckleMat,
      yWaist - 0.033,
      yWaist - 0.004,
      Math.PI * 0.5,
      0.12,
      waistInnerEase + 0.0024,
      0.0032
    );
    meshes.push(bucklePatch.mesh);
    geometries.push(bucklePatch.geo);

    if (isJeans && stitchMat) {
      for (const side of [-1, 1] as const) {
        const pocket = buildSkinnedCurvedPatch(
          rig,
          lowerMat,
          lm.hipY - 0.035,
          yWaist - 0.045,
          Math.PI * 1.5 + side * 0.42,
          0.22,
          waistInnerEase + 0.0015,
          0.0024
        );
        meshes.push(pocket.mesh);
        geometries.push(pocket.geo);

        const topTrim = buildSkinnedCurvedPatch(
          rig,
          stitchMat,
          yWaist - 0.048,
          yWaist - 0.043,
          Math.PI * 1.5 + side * 0.42,
          0.21,
          waistInnerEase + 0.0032,
          0.0012
        );
        meshes.push(topTrim.mesh);
        geometries.push(topTrim.geo);
      }
    }
  }

  return { meshes, geometries };
}

/**
 * Builds pleated A-Line SkinnedMesh skirts (Knee Skirt, Long Dress, Evening Gown, Abaya, Anarkali)
 */
function buildSkinnedPleatedSkirt(
  rig: AvatarRig,
  mat: THREE.Material,
  yTop: number,
  yBottom: number,
  topOffset: number,
  hemMultiplier: number,
  pleatCount: number,
  pleatDepth: number
): { mesh: THREE.SkinnedMesh; geo: THREE.BufferGeometry } {
  const lm = rig.landmarks;
  const b = createSkinnedBuffer();
  const rows = 22;
  const cols = 58;

  for (let i = 0; i <= rows; i++) {
    const v = i / rows;
    const y = THREE.MathUtils.lerp(yBottom, yTop, v);
    const downFrac = 1 - v;

    const baseRing = evaluateTorsoRing(lm, Math.max(y, lm.hipY - 0.02));
    const spread = THREE.MathUtils.lerp(1.0, hemMultiplier, Math.pow(downFrac, 0.88));
    const currentPleat = pleatDepth * downFrac;
    const wHips = THREE.MathUtils.lerp(0.95, 0.42, downFrac);

    for (let j = 0; j <= cols; j++) {
      const u = j / cols;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const flute = 1 + Math.sin(theta * pleatCount) * currentPleat;

      const rx = (baseRing.rx + topOffset) * spread * flute;
      const rz = (baseRing.rz * (sinT >= 0 ? baseRing.frontScale : baseRing.backScale) + topOffset) * spread * flute;

      const x = rx * cosT;
      const z = baseRing.offsetZ + rz * sinT;

      const legSideWeight = (1 - wHips) * Math.max(0, Math.abs(cosT));
      const sideBone = cosT < 0 ? BONE_INDEX.LeftUpLeg : BONE_INDEX.RightUpLeg;
      const bi: [number, number, number, number] = [BONE_INDEX.Hips, sideBone, 0, 0];
      const bw: [number, number, number, number] = [1 - legSideWeight, legSideWeight, 0, 0];

      b.pushVertex(x, y, z, u * 1.4, v * 1.2, bi, bw);
    }
  }

  const stride = cols + 1;
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * stride + j;
      const b0 = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      b.indices.push(a, b0, d);
      b.indices.push(b0, c, d);
    }
  }

  const geo = b.toGeometry();
  weldWrapNormals(geo, 0, rows, cols);
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.bind(rig.skeleton);
  return { mesh, geo };
}

/**
 * Builds a tailored diagonal draped Dupatta sash from left shoulder across chest/waist.
 */
function buildSkinnedDupattaSash(
  rig: AvatarRig,
  mat: THREE.Material,
  radialOffset: number
): { mesh: THREE.SkinnedMesh; geo: THREE.BufferGeometry } {
  const lm = rig.landmarks;
  const b = createSkinnedBuffer();
  const rows = 24;
  const cols = 8;

  for (let i = 0; i <= rows; i++) {
    const v = i / rows;
    const y = THREE.MathUtils.lerp(lm.hipY - 0.14, lm.neckBaseY + 0.008, v);
    const sw = computeTorsoSkinWeights(lm, y);
    const radBase = getUpperGarmentRadialAtY(lm, y, radialOffset);

    const thetaCenter = THREE.MathUtils.lerp(Math.PI * 0.2, Math.PI * 0.72, Math.pow(v, 0.85));
    const halfWidth = THREE.MathUtils.lerp(0.24, 0.14, v);
    const drapeLift = Math.sin(v * Math.PI) * 0.004;

    for (let j = 0; j <= cols; j++) {
      const u = j / cols;
      const theta = thetaCenter + (u - 0.5) * 2 * halfWidth;
      const pleat = Math.sin(u * Math.PI * 5) * 0.0022;
      const pt = sampleGarmentTorsoPoint(
        lm,
        y,
        theta,
        radBase + 0.006 + drapeLift + pleat,
        1.04,
        0
      );
      b.pushVertex(pt.x, pt.y, pt.z, u * 0.3, v * 0.8, sw.indices, sw.weights);
    }
  }

  const stride = cols + 1;
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * stride + j;
      const b0 = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      b.indices.push(a, b0, d);
      b.indices.push(b0, c, d);
    }
  }

  const geo = b.toGeometry();
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.bind(rig.skeleton);
  return { mesh, geo };
}

export function resolveFootwearStyleForOutfit(
  garment: GarmentDefinition,
  companionBottom?: GarmentDefinition | null
): FootwearStyle {
  const arch = garment.archetype;
  if (
    arch === 'kurta' ||
    arch === 'shalwar-kameez' ||
    arch === 'sherwani' ||
    arch === 'anarkali' ||
    arch === 'gharara' ||
    arch === 'tunic'
  ) {
    if (garment.gender === 'female' || arch === 'anarkali' || arch === 'gharara') {
      return 'khussa';
    }
    return 'peshawari-chappal';
  }
  if (
    arch === 'casual-shirt' ||
    arch === 'tshirt' ||
    arch === 'polo-shirt' ||
    arch === 'hoodie' ||
    arch === 'sweater' ||
    arch === 'jeans' ||
    companionBottom?.archetype === 'jeans'
  ) {
    return 'sneakers';
  }
  return garment.gender === 'female' ? 'loafers' : 'oxford';
}

/**
 * Main ClothingManager assembly: generates tailored SkinnedMesh outfits directly onto AvatarRig
 * with guaranteed +0.035 upper garment waist clearance, polygonOffset depth priority,
 * 3D collars/cuffs/plackets/buttons, and outfit-matched footwear at y = 0.
 */
export function buildOutfitOnRig(
  rig: AvatarRig,
  config: ClothingBuildConfig
): BuiltOutfitHandles {
  rig.garmentContainer.clear();

  const createdGeos: THREE.BufferGeometry[] = [];
  const createdMats: THREE.Material[] = [];
  const createdMeshes: THREE.Object3D[] = [];
  const cleanupCallbacks: (() => void)[] = [];

  const addPart = (mesh: THREE.Object3D, geo: THREE.BufferGeometry) => {
    rig.garmentContainer.add(mesh);
    createdMeshes.push(mesh);
    createdGeos.push(geo);
  };

  const lm = rig.landmarks;
  const { ease, shoulderPad, drapeFlare } = getTailoredEase(config.size, config.fit);
  const arch = config.garment.archetype;

  // Guaranteed +0.032 outer radial clearance over inner torso & trouser waist;
  // outer coats/blazers/waistcoats sit a generous +14mm+ outside the inner white shirt so zero white ever bleeds through!
  const upperBaseClearance = ease + UPPER_WAIST_CLEARANCE;
  const outerCoatClearance = upperBaseClearance + 0.014 + shoulderPad;

  const activeUpperTex = config.photoTexture || config.patternTexture || null;
  const upperMat = createFabricMaterial(config.fabric, config.upperColor, {
    photoTexture: activeUpperTex,
    doubleSided: true,
    polygonOffsetUnits: -3,
    polygonOffsetFactor: -2,
    striped:
      config.garment.stripedPattern &&
      config.fabric === 'cotton' &&
      !activeUpperTex,
  });
  const outerShellMat = createFabricMaterial(config.fabric, config.upperColor, {
    photoTexture: activeUpperTex,
    doubleSided: true,
    polygonOffsetUnits: -5,
    polygonOffsetFactor: -3,
    striped:
      config.garment.stripedPattern &&
      config.fabric === 'cotton' &&
      !activeUpperTex,
  });

  const bottomFabric =
    arch === 'jeans' || config.companionBottom?.archetype === 'jeans'
      ? 'denim'
      : arch === 'formal-suit'
      ? config.fabric
      : config.companionBottom?.recommendedFabric || config.fabric;
  const lowerMat = createFabricMaterial(bottomFabric, config.lowerColor, {
    doubleSided: true,
    polygonOffsetUnits: 2,
    polygonOffsetFactor: 2,
  });

  const crispShirtMat = createFabricMaterial('cotton', '#f8fafc', {
    doubleSided: true,
    polygonOffsetUnits: -2,
    polygonOffsetFactor: -1,
  });

  // Positive depth offset keeps the tucked inner shirt strictly BEHIND dark suit/blazer/waistcoat shells
  const innerShirtMat = createFabricMaterial('cotton', '#f8fafc', {
    doubleSided: true,
    polygonOffsetUnits: 1,
    polygonOffsetFactor: 1,
  });

  const hasCustomAccessoryHex =
    Boolean(config.accessoryColor) && /^#[0-9a-f]{6}$/i.test(config.accessoryColor!);
  const tieColorHex = hasCustomAccessoryHex
    ? config.accessoryColor!
    : config.upperColor.toLowerCase() === '#7f1d1d'
    ? '#1e3a8a'
    : '#7f1d1d';
  const tieMat = new THREE.MeshPhysicalMaterial({
    map: getSilkTieTexture(tieColorHex),
    roughness: 0.3,
    metalness: 0.06,
    sheen: 0.8,
    sheenColor: new THREE.Color('#ffffff'),
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -4,
  });

  const beltLeatherMat = createFabricMaterial(
    'leather',
    config.productOverrides?.beltStrapHex && /^#[0-9a-f]{6}$/i.test(config.productOverrides.beltStrapHex)
      ? config.productOverrides.beltStrapHex
      : '#1b1410',
    {
      polygonOffsetUnits: 2,
      polygonOffsetFactor: 2,
    }
  );
  const buckleMetalMat = createTrimMaterial(
    config.productOverrides?.beltBuckleHex && /^#[0-9a-f]{6}$/i.test(config.productOverrides.beltBuckleHex)
      ? config.productOverrides.beltBuckleHex
      : '#cbd5e1',
    true,
    2
  );
  const buttonMat = createTrimMaterial('#2a2624', false, -6);
  const pearlButtonMat = createTrimMaterial('#e5e7eb', false, -6);
  const goldButtonMat = createTrimMaterial('#d4af37', true, -6);
  const denimStitchMat = createTrimMaterial('#c88b3a', false, 2);
  const pocketSquareMat = createFabricMaterial(
    'silk',
    hasCustomAccessoryHex ? config.accessoryColor! : '#f8fafc',
    {
      doubleSided: true,
      polygonOffsetUnits: -6,
      polygonOffsetFactor: -3,
    }
  );
  const zariMat = new THREE.MeshStandardMaterial({
    map: getZariPlacketTexture(),
    color: new THREE.Color(hasCustomAccessoryHex ? config.accessoryColor! : '#e6c25a'),
    roughness: 0.34,
    metalness: 0.56,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -5,
  });

  createdMats.push(
    upperMat,
    outerShellMat,
    lowerMat,
    crispShirtMat,
    innerShirtMat,
    tieMat,
    beltLeatherMat,
    buckleMetalMat,
    buttonMat,
    pearlButtonMat,
    goldButtonMat,
    denimStitchMat,
    pocketSquareMat,
    zariMat
  );

  // Build selected or outfit-matched footwear grounded at y = 0
  const footwearStyle =
    config.footwearStyle || resolveFootwearStyleForOutfit(config.garment, config.companionBottom);
  const shoeHex =
    config.shoeColor ||
    (footwearStyle === 'sneakers'
      ? '#1e293b'
      : footwearStyle === 'peshawari-chappal' || footwearStyle === 'loafers'
      ? '#5c3a21'
      : footwearStyle === 'khussa'
      ? '#7f1d1d'
      : '#14171f');
  const outfitFootwear = buildFootwearSkinnedMeshes(
    lm,
    rig.skeleton,
    shoeHex,
    footwearStyle,
    rig.bodySkinMaterial,
    {
      soleColorHex: config.productOverrides?.shoeSoleHex,
      accentColorHex: config.productOverrides?.shoeAccentHex,
    }
  );
  rig.setDefaultFootwearVisible(false);
  outfitFootwear.meshes.forEach((m) => {
    rig.garmentContainer.add(m);
    createdMeshes.push(m);
  });
  createdGeos.push(...outfitFootwear.geometries);
  createdMats.push(...outfitFootwear.materials);
  cleanupCallbacks.push(outfitFootwear.cleanup);

  const activeBottomKind: 'formal-trousers' | 'jeans' | 'skirt' =
    config.companionBottom?.archetype === 'jeans'
      ? 'jeans'
      : config.companionBottom?.archetype === 'skirt'
      ? 'skirt'
      : 'formal-trousers';

  // Helper: Crisp tucked Dress Shirt + Tie under Blazers / Suits / Waistcoats
  const addInnerFormalShirtAndTie = (withTie: boolean, withCuffsInSleeve: boolean) => {
    const shirt = buildSkinnedTorsoShell(rig, innerShirtMat, {
      yBottom: lm.waistY - 0.04,
      yTop: lm.neckBaseY + 0.005,
      radialOffset: upperBaseClearance,
      useUpperClearanceProfile: true,
      flareFactor: 1.0,
      foldAmp: 0.0008,
    });
    addPart(shirt.mesh, shirt.geo);

    const collar = buildSkinnedCollar(rig, innerShirtMat, 'spread', upperBaseClearance);
    addPart(collar.mesh, collar.geo);

    if (withTie) {
      const tie = buildSkinnedNecktie(rig, tieMat, upperBaseClearance);
      addPart(tie.mesh, tie.geo);
    }

    if (!withCuffsInSleeve) {
      const sleeves = buildSkinnedSleeves(
        rig,
        innerShirtMat,
        upperBaseClearance,
        'full',
        undefined,
        pearlButtonMat,
        Boolean(config.shortenLeftSleeveForWrist)
      );
      sleeves.meshes.forEach((m, idx) => addPart(m, sleeves.geometries[idx]));
    }
  };

  if (arch === 'formal-trousers' || arch === 'jeans' || arch === 'skirt') {
    const shirt = buildSkinnedTorsoShell(rig, crispShirtMat, {
      yBottom: lm.waistY - 0.035,
      yTop: lm.neckBaseY + 0.004,
      radialOffset: upperBaseClearance,
      useUpperClearanceProfile: true,
      foldAmp: 0.0022,
    });
    addPart(shirt.mesh, shirt.geo);
    const collar = buildSkinnedCollar(rig, crispShirtMat, 'spread', upperBaseClearance);
    addPart(collar.mesh, collar.geo);
    const sleeves = buildSkinnedSleeves(
      rig,
      crispShirtMat,
      upperBaseClearance,
      lm.gender === 'female' ? 'short' : 'full',
      undefined,
      pearlButtonMat,
      Boolean(config.shortenLeftSleeveForWrist)
    );
    sleeves.meshes.forEach((m, idx) => addPart(m, sleeves.geometries[idx]));

    const placket = buildSkinnedCurvedPatch(
      rig,
      crispShirtMat,
      lm.waistY - 0.015,
      lm.neckBaseY - 0.008,
      Math.PI * 0.5,
      0.062,
      upperBaseClearance + 0.002,
      0.0025,
      true
    );
    addPart(placket.mesh, placket.geo);
    const btnYs = Array.from({ length: 5 }, (_, i) => lm.neckBaseY - 0.048 - i * 0.064).filter(
      (by) => by > lm.waistY + 0.005
    );
    const btns = buildSkinned3DButtons(rig, pearlButtonMat, btnYs, upperBaseClearance + 0.003);
    addPart(btns.mesh, btns.geo);

    if (arch === 'skirt') {
      const skirt = buildSkinnedPleatedSkirt(
        rig,
        lowerMat,
        lm.waistY - 0.004,
        lm.kneeY - 0.05,
        ease * 0.9,
        1.78,
        16,
        0.065
      );
      addPart(skirt.mesh, skirt.geo);
    } else {
      const tr = buildSkinnedTrousers(
        rig,
        lowerMat,
        arch,
        ease,
        beltLeatherMat,
        buckleMetalMat,
        denimStitchMat,
        false
      );
      tr.meshes.forEach((m, idx) => addPart(m, tr.geometries[idx]));
    }
  } else if (arch === 'formal-suit' || arch === 'blazer') {
    const buttonStanceY = lm.waistY + 0.02;

    // Never put a men's necktie on Female blazer/suit outfits
    addInnerFormalShirtAndTie(lm.gender === 'male', true);

    if (arch === 'blazer' && activeBottomKind === 'skirt') {
      const skirt = buildSkinnedPleatedSkirt(
        rig,
        lowerMat,
        lm.waistY - 0.004,
        lm.kneeY - 0.05,
        ease * 0.9,
        1.78,
        16,
        0.065
      );
      addPart(skirt.mesh, skirt.geo);
    } else {
      const tr = buildSkinnedTrousers(
        rig,
        arch === 'formal-suit' ? upperMat : lowerMat,
        arch === 'blazer' && activeBottomKind === 'jeans' ? 'jeans' : 'formal-trousers',
        ease,
        beltLeatherMat,
        buckleMetalMat,
        denimStitchMat,
        false
      );
      tr.meshes.forEach((m, idx) => addPart(m, tr.geometries[idx]));
    }

    const blazerHemY = lm.hipY - (lm.gender === 'male' ? 0.115 : 0.09);
    const lowerButtonY = buttonStanceY - 0.085;
    const vGapFn = (y: number) => {
      if (y < lowerButtonY) {
        const bt = THREE.MathUtils.clamp(
          (lowerButtonY - y) / Math.max(0.01, lowerButtonY - blazerHemY),
          0,
          1
        );
        return THREE.MathUtils.lerp(0.015, 0.14, Math.pow(bt, 1.15));
      }
      if (y <= buttonStanceY) return 0.015;
      const t = THREE.MathUtils.clamp(
        (y - buttonStanceY) / Math.max(0.01, lm.neckBaseY - buttonStanceY),
        0,
        1
      );
      return THREE.MathUtils.lerp(0.04, 0.38, Math.pow(t, 0.85));
    };

    const blazerShell = buildSkinnedTorsoShell(rig, outerShellMat, {
      yBottom: blazerHemY,
      yTop: lm.neckBaseY + 0.006,
      radialOffset: outerCoatClearance,
      useUpperClearanceProfile: true,
      isOuterLayer: true,
      flareFactor: 1.04 * drapeFlare,
      frontCutawayHalfAngleFn: vGapFn,
      foldAmp: 0.0014,
    });
    addPart(blazerShell.mesh, blazerShell.geo);

    const lapels = buildSkinnedBlazerLapels(
      rig,
      outerShellMat,
      outerCoatClearance,
      buttonStanceY,
      vGapFn
    );
    addPart(lapels.mesh, lapels.geo);

    const sleeves = buildSkinnedSleeves(
      rig,
      outerShellMat,
      outerCoatClearance,
      'suit-jacket',
      crispShirtMat,
      undefined,
      Boolean(config.shortenLeftSleeveForWrist)
    );
    sleeves.meshes.forEach((m, idx) => addPart(m, sleeves.geometries[idx]));

    const blazerBtns = buildSkinned3DButtons(
      rig,
      buttonMat,
      [buttonStanceY, buttonStanceY - 0.085],
      outerCoatClearance + 0.002,
      Math.PI * 0.52,
      0.0086
    );
    addPart(blazerBtns.mesh, blazerBtns.geo);

    const chestPocket = buildSkinnedCurvedPatch(
      rig,
      outerShellMat,
      lm.chestY + 0.01,
      lm.chestY + 0.025,
      Math.PI * 0.5 - 0.44,
      0.16,
      outerCoatClearance + 0.0015,
      0.0035,
      true
    );
    addPart(chestPocket.mesh, chestPocket.geo);

    const pocketSq = buildSkinnedCurvedPatch(
      rig,
      pocketSquareMat,
      lm.chestY + 0.023,
      lm.chestY + 0.045,
      Math.PI * 0.5 - 0.44,
      0.12,
      outerCoatClearance + 0.0022,
      0.0028,
      true
    );
    addPart(pocketSq.mesh, pocketSq.geo);

    for (const side of [-1, 1]) {
      const hipFlap = buildSkinnedCurvedPatch(
        rig,
        outerShellMat,
        lm.hipY + 0.015,
        lm.hipY + 0.046,
        Math.PI * 0.5 + side * 0.48,
        0.2,
        outerCoatClearance + 0.0015,
        0.0038,
        true
      );
      addPart(hipFlap.mesh, hipFlap.geo);
    }
  } else if (arch === 'waistcoat') {
    addInnerFormalShirtAndTie(true, false);

    const tr = buildSkinnedTrousers(
      rig,
      lowerMat,
      activeBottomKind === 'jeans' ? 'jeans' : 'formal-trousers',
      ease,
      beltLeatherMat,
      buckleMetalMat,
      denimStitchMat,
      false
    );
    tr.meshes.forEach((m, idx) => addPart(m, tr.geometries[idx]));

    const vGapFn = (y: number) => {
      if (y <= lm.chestY - 0.05) return 0.02;
      const t = THREE.MathUtils.clamp(
        (y - (lm.chestY - 0.05)) / (lm.neckBaseY - lm.chestY + 0.05),
        0,
        1
      );
      return THREE.MathUtils.lerp(0.03, 0.36, t);
    };

    const vest = buildSkinnedTorsoShell(rig, outerShellMat, {
      yBottom: lm.waistY - 0.065,
      yTop: lm.neckBaseY + 0.002,
      radialOffset: outerCoatClearance,
      useUpperClearanceProfile: true,
      isOuterLayer: true,
      frontCutawayHalfAngleFn: vGapFn,
      foldAmp: 0.0012,
    });
    addPart(vest.mesh, vest.geo);

    const btnYs = Array.from({ length: 5 }, (_, idx) => lm.chestY - 0.06 - idx * 0.046);
    const vestBtns = buildSkinned3DButtons(
      rig,
      goldButtonMat,
      btnYs,
      outerCoatClearance + 0.002,
      Math.PI * 0.5,
      0.0072
    );
    addPart(vestBtns.mesh, vestBtns.geo);
  } else if (arch === 'dress-shirt' || arch === 'casual-shirt') {
    const isCasual = arch === 'casual-shirt';
    const shirtBottomY = isCasual ? lm.hipY - 0.075 : lm.waistY - 0.045;

    const shirt = buildSkinnedTorsoShell(rig, upperMat, {
      yBottom: shirtBottomY,
      yTop: lm.neckBaseY + 0.004,
      radialOffset: upperBaseClearance,
      useUpperClearanceProfile: true,
      flareFactor: isCasual ? 1.04 : 1.01,
      foldAmp: 0.0024,
    });
    addPart(shirt.mesh, shirt.geo);

    const collar = buildSkinnedCollar(rig, upperMat, 'spread', upperBaseClearance);
    addPart(collar.mesh, collar.geo);

    const sleeves = buildSkinnedSleeves(
      rig,
      upperMat,
      upperBaseClearance,
      isCasual ? 'rolled' : 'full',
      undefined,
      pearlButtonMat,
      Boolean(config.shortenLeftSleeveForWrist)
    );
    sleeves.meshes.forEach((m, idx) => addPart(m, sleeves.geometries[idx]));

    // 3D Center Placket & 3D Domed Buttons
    const placket = buildSkinnedCurvedPatch(
      rig,
      upperMat,
      shirtBottomY + 0.015,
      lm.neckBaseY - 0.008,
      Math.PI * 0.5,
      0.065,
      upperBaseClearance + 0.0022,
      0.003,
      true
    );
    addPart(placket.mesh, placket.geo);
    const btnYs = Array.from({ length: 7 }, (_, i) => lm.neckBaseY - 0.045 - i * 0.062).filter(
      (by) => by > shirtBottomY + 0.03
    );
    const shirtBtns = buildSkinned3DButtons(
      rig,
      pearlButtonMat,
      btnYs,
      upperBaseClearance + 0.0035,
      Math.PI * 0.5,
      0.0056
    );
    addPart(shirtBtns.mesh, shirtBtns.geo);

    if (isCasual) {
      const pocket = buildSkinnedCurvedPatch(
        rig,
        upperMat,
        lm.chestY - 0.055,
        lm.chestY + 0.025,
        Math.PI * 0.5 - 0.42,
        0.16,
        upperBaseClearance + 0.002,
        0.0028,
        true
      );
      addPart(pocket.mesh, pocket.geo);
    }

    if (activeBottomKind === 'skirt') {
      const skirt = buildSkinnedPleatedSkirt(
        rig,
        lowerMat,
        lm.waistY - 0.004,
        lm.kneeY - 0.05,
        ease * 0.9,
        1.78,
        16,
        0.065
      );
      addPart(skirt.mesh, skirt.geo);
    } else {
      const tr = buildSkinnedTrousers(
        rig,
        lowerMat,
        activeBottomKind === 'jeans' ? 'jeans' : 'formal-trousers',
        ease,
        beltLeatherMat,
        buckleMetalMat,
        denimStitchMat,
        false
      );
      tr.meshes.forEach((m, idx) => addPart(m, tr.geometries[idx]));
    }
  } else if (arch === 'tshirt' || arch === 'polo-shirt') {
    const isPolo = arch === 'polo-shirt';
    const tee = buildSkinnedTorsoShell(rig, upperMat, {
      yBottom: lm.hipY - 0.07,
      yTop: lm.neckBaseY + 0.003,
      radialOffset: upperBaseClearance,
      useUpperClearanceProfile: true,
      flareFactor: 1.02,
      foldAmp: 0.002,
    });
    addPart(tee.mesh, tee.geo);

    const collar = buildSkinnedCollar(
      rig,
      upperMat,
      isPolo ? 'spread' : 'crew',
      upperBaseClearance
    );
    addPart(collar.mesh, collar.geo);

    const sleeves = buildSkinnedSleeves(rig, upperMat, upperBaseClearance, 'short');
    sleeves.meshes.forEach((m, idx) => addPart(m, sleeves.geometries[idx]));

    if (isPolo) {
      const placket = buildSkinnedCurvedPatch(
        rig,
        upperMat,
        lm.chestY - 0.03,
        lm.neckBaseY - 0.008,
        Math.PI * 0.5,
        0.065,
        upperBaseClearance + 0.002,
        0.003,
        true
      );
      addPart(placket.mesh, placket.geo);
      const poloBtns = buildSkinned3DButtons(
        rig,
        pearlButtonMat,
        [lm.neckBaseY - 0.04, lm.neckBaseY - 0.08],
        upperBaseClearance + 0.0035,
        Math.PI * 0.5,
        0.0055
      );
      addPart(poloBtns.mesh, poloBtns.geo);
    }

    const tr = buildSkinnedTrousers(
      rig,
      lowerMat,
      activeBottomKind === 'jeans' ? 'jeans' : 'formal-trousers',
      ease,
      beltLeatherMat,
      buckleMetalMat,
      denimStitchMat,
      false
    );
    tr.meshes.forEach((m, idx) => addPart(m, tr.geometries[idx]));
  } else if (arch === 'sweater') {
    const knitClearance = upperBaseClearance + 0.004;
    const body = buildSkinnedTorsoShell(rig, upperMat, {
      yBottom: lm.hipY - 0.06,
      yTop: lm.neckBaseY + 0.006,
      radialOffset: knitClearance,
      useUpperClearanceProfile: true,
      flareFactor: 0.99,
      foldAmp: 0.0018,
    });
    addPart(body.mesh, body.geo);

    const collar = buildSkinnedCollar(rig, upperMat, 'crew', knitClearance);
    addPart(collar.mesh, collar.geo);

    const ribHem = buildSkinnedTorsoShell(rig, upperMat, {
      yBottom: lm.hipY - 0.065,
      yTop: lm.hipY - 0.015,
      radialOffset: knitClearance + 0.0024,
      useUpperClearanceProfile: true,
      flareFactor: 0.98,
      foldAmp: 0.0008,
      rows: 8,
    });
    addPart(ribHem.mesh, ribHem.geo);

    const sleeves = buildSkinnedSleeves(
      rig,
      upperMat,
      knitClearance,
      'full',
      undefined,
      undefined,
      Boolean(config.shortenLeftSleeveForWrist)
    );
    sleeves.meshes.forEach((m, idx) => addPart(m, sleeves.geometries[idx]));

    if (activeBottomKind === 'skirt') {
      const skirt = buildSkinnedPleatedSkirt(
        rig,
        lowerMat,
        lm.waistY - 0.004,
        lm.kneeY - 0.05,
        ease * 0.9,
        1.78,
        16,
        0.065
      );
      addPart(skirt.mesh, skirt.geo);
    } else {
      const tr = buildSkinnedTrousers(
        rig,
        lowerMat,
        activeBottomKind === 'jeans' ? 'jeans' : 'formal-trousers',
        ease,
        beltLeatherMat,
        buckleMetalMat,
        denimStitchMat,
        false
      );
      tr.meshes.forEach((m, idx) => addPart(m, tr.geometries[idx]));
    }
  } else if (arch === 'hoodie') {
    const hoodClearance = upperBaseClearance + 0.007;
    const body = buildSkinnedTorsoShell(rig, upperMat, {
      yBottom: lm.hipY - 0.09,
      yTop: lm.neckBaseY + 0.008,
      radialOffset: hoodClearance,
      useUpperClearanceProfile: true,
      flareFactor: 1.03,
      foldAmp: 0.0024,
    });
    addPart(body.mesh, body.geo);

    const hood = buildSkinnedCollar(rig, upperMat, 'hood', hoodClearance);
    addPart(hood.mesh, hood.geo);

    const sleeves = buildSkinnedSleeves(
      rig,
      upperMat,
      hoodClearance,
      'full',
      undefined,
      undefined,
      Boolean(config.shortenLeftSleeveForWrist)
    );
    sleeves.meshes.forEach((m, idx) => addPart(m, sleeves.geometries[idx]));

    const pouch = buildSkinnedCurvedPatch(
      rig,
      upperMat,
      lm.hipY - 0.025,
      lm.waistY - 0.01,
      Math.PI * 0.5,
      0.46,
      hoodClearance + 0.0025,
      0.0065,
      true
    );
    addPart(pouch.mesh, pouch.geo);

    const tr = buildSkinnedTrousers(
      rig,
      lowerMat,
      activeBottomKind === 'jeans' ? 'jeans' : 'formal-trousers',
      ease,
      beltLeatherMat,
      buckleMetalMat,
      denimStitchMat,
      false
    );
    tr.meshes.forEach((m, idx) => addPart(m, tr.geometries[idx]));
  } else if (arch === 'jacket') {
    const innerTee = buildSkinnedTorsoShell(rig, crispShirtMat, {
      yBottom: lm.waistY - 0.025,
      yTop: lm.neckBaseY + 0.002,
      radialOffset: upperBaseClearance,
      useUpperClearanceProfile: true,
    });
    addPart(innerTee.mesh, innerTee.geo);

    const jacket = buildSkinnedTorsoShell(rig, outerShellMat, {
      yBottom: lm.hipY - 0.065,
      yTop: lm.neckBaseY + 0.005,
      radialOffset: outerCoatClearance,
      useUpperClearanceProfile: true,
      flareFactor: 1.02 * drapeFlare,
      foldAmp: 0.0016,
    });
    addPart(jacket.mesh, jacket.geo);

    const collar = buildSkinnedCollar(rig, outerShellMat, 'mandarin', outerCoatClearance);
    addPart(collar.mesh, collar.geo);

    const sleeves = buildSkinnedSleeves(
      rig,
      outerShellMat,
      outerCoatClearance,
      'full',
      undefined,
      undefined,
      Boolean(config.shortenLeftSleeveForWrist)
    );
    sleeves.meshes.forEach((m, idx) => addPart(m, sleeves.geometries[idx]));

    const zipTrack = buildSkinnedCurvedPatch(
      rig,
      buckleMetalMat,
      lm.hipY - 0.05,
      lm.neckBaseY + 0.01,
      Math.PI * 0.5,
      0.025,
      outerCoatClearance + 0.002,
      0.0032,
      true
    );
    addPart(zipTrack.mesh, zipTrack.geo);

    const tr = buildSkinnedTrousers(
      rig,
      lowerMat,
      activeBottomKind === 'jeans' ? 'jeans' : 'formal-trousers',
      ease,
      beltLeatherMat,
      buckleMetalMat,
      denimStitchMat,
      false
    );
    tr.meshes.forEach((m, idx) => addPart(m, tr.geometries[idx]));
  } else if (
    arch === 'tunic' ||
    arch === 'kurta' ||
    arch === 'shalwar-kameez' ||
    arch === 'sherwani' ||
    arch === 'gharara'
  ) {
    const isSherwani = arch === 'sherwani';
    const isShalwarKameez = arch === 'shalwar-kameez';
    const isTunic = arch === 'tunic';
    const isGharara = arch === 'gharara';

    const hemY = isGharara
      ? lm.hipY - 0.045
      : isTunic
      ? lm.hipY - lm.thighLen * 0.34
      : isSherwani
      ? lm.hipY - lm.thighLen * 0.85
      : lm.hipY - lm.thighLen * 0.65;

    const flare = isSherwani ? 1.12 : isTunic || isGharara ? 1.14 : 1.09;
    const coatClearance = isSherwani ? outerCoatClearance : upperBaseClearance + 0.003;

    const bottomKind = isGharara
      ? 'gharara'
      : isShalwarKameez
      ? 'shalwar'
      : isSherwani
      ? 'churidar'
      : activeBottomKind === 'jeans'
      ? 'jeans'
      : 'formal-trousers';
    const tr = buildSkinnedTrousers(
      rig,
      lowerMat,
      bottomKind,
      ease,
      beltLeatherMat,
      buckleMetalMat,
      denimStitchMat,
      false,
      isGharara ? zariMat : undefined
    );
    tr.meshes.forEach((m, idx) => addPart(m, tr.geometries[idx]));

    const shell = buildSkinnedTorsoShell(rig, upperMat, {
      yBottom: hemY,
      yTop: lm.neckBaseY + 0.005,
      radialOffset: coatClearance,
      useUpperClearanceProfile: true,
      flareFactor: flare,
      foldAmp: 0.0026,
    });
    addPart(shell.mesh, shell.geo);

    const collar = buildSkinnedCollar(
      rig,
      isSherwani || isGharara ? zariMat : upperMat,
      'mandarin',
      coatClearance
    );
    addPart(collar.mesh, collar.geo);

    const sleeves = buildSkinnedSleeves(
      rig,
      upperMat,
      coatClearance,
      'full',
      undefined,
      isSherwani || isGharara ? goldButtonMat : pearlButtonMat,
      Boolean(config.shortenLeftSleeveForWrist)
    );
    sleeves.meshes.forEach((m, idx) => addPart(m, sleeves.geometries[idx]));

    const patti = buildSkinnedCurvedPatch(
      rig,
      isSherwani || isGharara ? zariMat : upperMat,
      lm.chestY - 0.14,
      lm.neckBaseY + 0.005,
      Math.PI * 0.5,
      isSherwani || isGharara ? 0.095 : 0.072,
      coatClearance + 0.0022,
      0.003,
      true
    );
    addPart(patti.mesh, patti.geo);

    if (isSherwani) {
      const btnYs = Array.from({ length: 6 }, (_, i) => lm.neckBaseY - 0.045 - i * 0.065);
      const sherwaniBtns = buildSkinned3DButtons(
        rig,
        goldButtonMat,
        btnYs,
        coatClearance + 0.0035,
        Math.PI * 0.5,
        0.0076
      );
      addPart(sherwaniBtns.mesh, sherwaniBtns.geo);

      const sq = buildSkinnedCurvedPatch(
        rig,
        pocketSquareMat,
        lm.chestY + 0.015,
        lm.chestY + 0.045,
        Math.PI * 0.5 - 0.44,
        0.13,
        coatClearance + 0.002,
        0.0028,
        true
      );
      addPart(sq.mesh, sq.geo);
    } else {
      // Kurta / Kameez / Kurti front patti 3D buttons
      const kurtaBtnYs = [
        lm.neckBaseY - 0.045,
        lm.neckBaseY - 0.105,
        lm.neckBaseY - 0.165,
      ];
      const kurtaBtns = buildSkinned3DButtons(
        rig,
        isGharara ? goldButtonMat : pearlButtonMat,
        kurtaBtnYs,
        coatClearance + 0.0035,
        Math.PI * 0.5,
        0.0056
      );
      addPart(kurtaBtns.mesh, kurtaBtns.geo);
    }

    if ((isShalwarKameez || isGharara) && lm.gender === 'female') {
      const dupatta = buildSkinnedDupattaSash(rig, zariMat, coatClearance);
      addPart(dupatta.mesh, dupatta.geo);
    }
  } else if (
    arch === 'long-dress' ||
    arch === 'evening-gown' ||
    arch === 'abaya' ||
    arch === 'anarkali'
  ) {
    const isAbaya = arch === 'abaya';
    const isGown = arch === 'evening-gown';
    const isAnarkali = arch === 'anarkali';
    const bodiceClearance = isAbaya ? upperBaseClearance + 0.006 : upperBaseClearance;

    const bodice = buildSkinnedTorsoShell(rig, upperMat, {
      yBottom: isAbaya ? lm.hipY - 0.02 : lm.waistY - 0.015,
      yTop: lm.neckBaseY + 0.002,
      radialOffset: bodiceClearance,
      useUpperClearanceProfile: true,
      foldAmp: 0.0018,
    });
    addPart(bodice.mesh, bodice.geo);

    const collar = buildSkinnedCollar(
      rig,
      isAnarkali || isAbaya ? zariMat : upperMat,
      isAbaya || isAnarkali ? 'mandarin' : 'crew',
      bodiceClearance
    );
    addPart(collar.mesh, collar.geo);

    const sleeves = buildSkinnedSleeves(
      rig,
      upperMat,
      bodiceClearance,
      isAbaya ? 'bell' : isGown ? 'cap' : 'full',
      undefined,
      undefined,
      Boolean(config.shortenLeftSleeveForWrist)
    );
    sleeves.meshes.forEach((m, idx) => addPart(m, sleeves.geometries[idx]));

    if (!isAbaya) {
      const belt = buildSkinnedCurvedPatch(
        rig,
        isAnarkali ? zariMat : goldButtonMat,
        lm.waistY - 0.018,
        lm.waistY + 0.018,
        Math.PI * 1.5,
        Math.PI * 0.99,
        bodiceClearance + 0.003,
        0.0038,
        true
      );
      addPart(belt.mesh, belt.geo);
    }

    const hemY = lm.ankleY - 0.025;
    const skirt = buildSkinnedPleatedSkirt(
      rig,
      upperMat,
      isAbaya ? lm.waistY + 0.02 : lm.waistY - 0.005,
      hemY,
      bodiceClearance,
      isGown ? 2.45 : isAnarkali ? 2.38 : isAbaya ? 1.85 : 1.95,
      isGown || isAnarkali ? 18 : 12,
      isAbaya ? 0.045 : 0.078
    );
    addPart(skirt.mesh, skirt.geo);

    if (isAnarkali || isAbaya) {
      const border = buildSkinnedPleatedSkirt(
        rig,
        isAnarkali ? zariMat : goldButtonMat,
        hemY + 0.07,
        hemY - 0.002,
        bodiceClearance + 0.003,
        isAnarkali ? 2.39 : 1.86,
        isAnarkali ? 18 : 12,
        isAbaya ? 0.045 : 0.078
      );
      addPart(border.mesh, border.geo);
    }
    if (isAnarkali) {
      const dupatta = buildSkinnedDupattaSash(rig, zariMat, bodiceClearance);
      addPart(dupatta.mesh, dupatta.geo);
    }
  }

  return {
    meshes: createdMeshes,
    dispose: () => {
      cleanupCallbacks.forEach((fn) => fn());
      rig.setDefaultFootwearVisible(true);
      rig.garmentContainer.clear();
      createdGeos.forEach((g) => g.dispose());
      createdMats.forEach((m) => m.dispose());
    },
  };
}
