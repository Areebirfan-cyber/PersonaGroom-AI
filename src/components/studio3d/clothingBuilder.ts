import * as THREE from 'three';
import {
  FabricType,
  FitType,
  GarmentDefinition,
  SIZE_OPTIONS,
  SizeCode,
} from './types';
import {
  AvatarLandmarks,
  AvatarRig,
  BONE_INDEX,
  computeArmSkinWeights,
  computeLegSkinWeights,
  computeTorsoSkinWeights,
  evaluateArmCrossSection,
  evaluateTorsoRing,
  weldWrapNormals,
} from './avatarBuilder';
import {
  createFabricMaterial,
  createTrimMaterial,
  getSilkTieTexture,
  getZariPlacketTexture,
} from './materials';

export interface ClothingBuildConfig {
  garment: GarmentDefinition;
  companionBottom?: GarmentDefinition | null;
  fabric: FabricType;
  upperColor: string;
  lowerColor: string;
  size: SizeCode;
  fit: FitType;
  photoTexture?: THREE.Texture | null;
}

export interface BuiltOutfitHandles {
  meshes: THREE.Object3D[];
  dispose: () => void;
}

function getTailoredEase(size: SizeCode, fit: FitType) {
  const sizeObj = SIZE_OPTIONS.find((s) => s.id === size) || SIZE_OPTIONS[2];
  // Scale adjusts cloth proportion gently relative to body
  const sizeEase = (sizeObj.scale - 1.0) * 0.09;

  const fitMap: Record<FitType, { ease: number; shoulderPad: number; drapeFlare: number }> = {
    slim: { ease: 0.0038, shoulderPad: 0.002, drapeFlare: 1.0 },
    regular: { ease: 0.0068, shoulderPad: 0.004, drapeFlare: 1.02 },
    relaxed: { ease: 0.0115, shoulderPad: 0.007, drapeFlare: 1.055 },
    oversized: { ease: 0.0185, shoulderPad: 0.012, drapeFlare: 1.1 },
  };
  const f = fitMap[fit];
  return {
    ease: Math.max(0.003, f.ease + sizeEase),
    shoulderPad: f.shoulderPad,
    drapeFlare: f.drapeFlare,
  };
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
 * Evaluates a point on the torso garment shell cleanly conforming to body curvature.
 */
function sampleGarmentTorsoPoint(
  lm: AvatarLandmarks,
  worldY: number,
  theta: number,
  radialOffset: number,
  flareFactor = 1.0,
  foldAmp = 0.0014
): THREE.Vector3 {
  // Clamp body sampling at hipLow and extend cleanly down if coat/kurta covers thighs
  const sampleY = Math.max(worldY, lm.hipY - 0.04);
  const ring = evaluateTorsoRing(lm, sampleY);

  let hemSpread = 1.0;
  if (worldY < lm.hipY - 0.02) {
    const belowHip = lm.hipY - 0.02 - worldY;
    hemSpread = 1.0 + belowHip * 0.24 * flareFactor;
  }

  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  // Natural gentle cloth fold ripples near waist & lower hem
  const waistDist = Math.abs(worldY - lm.waistY);
  const foldWave =
    foldAmp *
    Math.exp(-Math.pow(waistDist / 0.14, 2)) *
    Math.sin(theta * 10 + worldY * 18);

  const rx = ring.rx * hemSpread + radialOffset + foldWave;
  const zScale = sinT >= 0 ? ring.frontScale : ring.backScale;
  const rz = ring.rz * zScale * hemSpread + radialOffset + foldWave;

  return new THREE.Vector3(rx * cosT, worldY, ring.offsetZ + rz * sinT);
}

/**
 * Builds a tailored torso garment SkinnedMesh.
 * Supports an optional V-neck / open-front cutaway angle so Suits, Blazers & Waistcoats
 * reveal the inner dress shirt, collar, and tie cleanly without overlapping!
 */
function buildSkinnedTorsoShell(
  rig: AvatarRig,
  mat: THREE.Material,
  opts: {
    yBottom: number;
    yTop: number;
    radialOffset: number;
    flareFactor?: number;
    foldAmp?: number;
    frontCutawayHalfAngleFn?: (worldY: number) => number;
    rows?: number;
    cols?: number;
  }
): { mesh: THREE.SkinnedMesh; geo: THREE.BufferGeometry } {
  const lm = rig.landmarks;
  const rows = opts.rows ?? 42;
  const cols = opts.cols ?? 48;
  const b = createSkinnedBuffer();

  for (let i = 0; i <= rows; i++) {
    const v = i / rows;
    const y = THREE.MathUtils.lerp(opts.yBottom, opts.yTop, v);
    const sw = computeTorsoSkinWeights(lm, y);
    const gapHalf = opts.frontCutawayHalfAngleFn ? opts.frontCutawayHalfAngleFn(y) : 0;

    // Sweep theta starting just past the right front edge (PI/2 + gapHalf) all the way around back to left front edge (5*PI/2 - gapHalf)
    const startTheta = Math.PI * 0.5 + gapHalf;
    const spanTheta = Math.PI * 2 - gapHalf * 2;

    for (let j = 0; j <= cols; j++) {
      const u = j / cols;
      const theta = startTheta + u * spanTheta;
      const pt = sampleGarmentTorsoPoint(
        lm,
        y,
        theta,
        opts.radialOffset,
        opts.flareFactor ?? 1.0,
        opts.foldAmp ?? 0.0014
      );
      b.pushVertex(pt.x, pt.y, pt.z, u, v, sw.indices, sw.weights);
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
 * Builds sculpted 3D folded blazer lapels + back collar roll directly from torso contour!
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
  const rows = 20;
  const yStart = buttonY;
  const yEnd = lm.neckBaseY + 0.012;

  for (const side of [-1, 1] as const) {
    const startIdx = b.positions.length / 3;
    for (let i = 0; i <= rows; i++) {
      const t = i / rows;
      const y = THREE.MathUtils.lerp(yStart, yEnd, t);
      const gap = vHalfAngleFn(y);
      const innerTheta = Math.PI * 0.5 - side * gap;
      // Lapel width expands neatly up toward mid-chest notch then narrows smoothly into collar around neck
      const notchProfile = Math.sin(t * Math.PI) * 0.28 + (t > 0.62 && t < 0.72 ? -0.09 : 0);
      const outerTheta = innerTheta - side * Math.max(0.05, notchProfile);

      const pInner = sampleGarmentTorsoPoint(lm, y, innerTheta, radialOffset + 0.002, 1.0, 0);
      const pOuter = sampleGarmentTorsoPoint(lm, y, outerTheta, radialOffset + 0.0085, 1.0, 0);
      const sw = computeTorsoSkinWeights(lm, y);

      b.pushVertex(pInner.x, pInner.y, pInner.z, 0, t, sw.indices, sw.weights);
      b.pushVertex(pOuter.x, pOuter.y, pOuter.z, 1, t, sw.indices, sw.weights);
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

  // Back collar roll connecting left and right lapels neatly around the neck
  const colStart = b.positions.length / 3;
  const colSegs = 20;
  for (let j = 0; j <= colSegs; j++) {
    const u = j / colSegs;
    const theta = THREE.MathUtils.lerp(Math.PI * 0.75, Math.PI * 2.25, u);
    const pLow = sampleGarmentTorsoPoint(lm, lm.neckBaseY - 0.01, theta, radialOffset + 0.002, 1, 0);
    const pHigh = sampleGarmentTorsoPoint(lm, lm.neckBaseY + 0.026, theta, radialOffset + 0.007, 1, 0);
    const sw = computeTorsoSkinWeights(lm, lm.neckBaseY);
    b.pushVertex(pLow.x, pLow.y, pLow.z, u, 0, sw.indices, sw.weights);
    b.pushVertex(pHigh.x, pHigh.y, pHigh.z, u, 1, sw.indices, sw.weights);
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
 * Builds a contoured curved surface patch (pockets, pocket square, placket, belt, kangaroo pouch)
 * hugging the exact body contour so ZERO flat rectangular blocks ever poke off the chest/waist!
 */
function buildSkinnedCurvedPatch(
  rig: AvatarRig,
  mat: THREE.Material,
  yMin: number,
  yMax: number,
  thetaCenter: number,
  thetaHalfWidth: number,
  radialOffset: number,
  thickness = 0.004
): { mesh: THREE.SkinnedMesh; geo: THREE.BufferGeometry } {
  const lm = rig.landmarks;
  const b = createSkinnedBuffer();
  const rows = 8;
  const cols = 10;

  for (let i = 0; i <= rows; i++) {
    const v = i / rows;
    const y = THREE.MathUtils.lerp(yMin, yMax, v);
    const sw = computeTorsoSkinWeights(lm, y);
    for (let j = 0; j <= cols; j++) {
      const u = j / cols;
      const theta = thetaCenter + (u - 0.5) * 2 * thetaHalfWidth;
      // Subtle bevel edge taper at corners
      const edgeFade = Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
      const pt = sampleGarmentTorsoPoint(
        lm,
        y,
        theta,
        radialOffset + thickness * (0.35 + 0.65 * Math.pow(edgeFade, 0.35)),
        1.0,
        0
      );
      b.pushVertex(pt.x, pt.y, pt.z, u, v, sw.indices, sw.weights);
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
 * Builds a realistic 3D sculpted Silk Necktie (Windsor Knot + Tapered Blade) hugging chest contour!
 */
function buildSkinnedNecktie(
  rig: AvatarRig,
  tieMat: THREE.Material,
  shirtOffset: number
): { mesh: THREE.SkinnedMesh; geo: THREE.BufferGeometry } {
  const lm = rig.landmarks;
  const b = createSkinnedBuffer();
  const rows = 20;
  const yTop = lm.neckBaseY + 0.008;
  const yBottom = lm.waistY + 0.02;

  for (let i = 0; i <= rows; i++) {
    const t = i / rows; // 0 = bottom tip, 1 = top collar knot
    const y = THREE.MathUtils.lerp(yBottom, yTop, t);
    const sw = computeTorsoSkinWeights(lm, y);

    // Classic necktie profile: diamond tip -> tapered blade -> slim neck -> triangular Windsor knot
    let halfAngle = 0.075;
    let bulge = 0.0045;
    if (t < 0.08) {
      halfAngle = THREE.MathUtils.lerp(0.004, 0.095, t / 0.08);
    } else if (t < 0.86) {
      halfAngle = THREE.MathUtils.lerp(0.095, 0.042, (t - 0.08) / 0.78);
    } else if (t < 0.93) {
      halfAngle = THREE.MathUtils.lerp(0.042, 0.092, (t - 0.86) / 0.07);
      bulge = 0.0095;
    } else {
      halfAngle = THREE.MathUtils.lerp(0.092, 0.12, (t - 0.93) / 0.07);
      bulge = 0.0115;
    }

    const pLeft = sampleGarmentTorsoPoint(lm, y, Math.PI * 0.5 - halfAngle, shirtOffset + 0.002, 1, 0);
    const pCenter = sampleGarmentTorsoPoint(lm, y, Math.PI * 0.5, shirtOffset + bulge, 1, 0);
    const pRight = sampleGarmentTorsoPoint(lm, y, Math.PI * 0.5 + halfAngle, shirtOffset + 0.002, 1, 0);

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
 * Builds crisp folded Spread Collar or upright Mandarin Collar weighted cleanly to Neck & Spine2.
 */
function buildSkinnedCollar(
  rig: AvatarRig,
  mat: THREE.Material,
  style: 'spread' | 'mandarin' | 'crew' | 'hood',
  radialOffset: number
): { mesh: THREE.SkinnedMesh; geo: THREE.BufferGeometry } {
  const lm = rig.landmarks;
  const b = createSkinnedBuffer();

  if (style === 'crew') {
    const rows = 8;
    const cols = 32;
    for (let i = 0; i <= rows; i++) {
      const v = i / rows;
      const y = THREE.MathUtils.lerp(lm.neckBaseY - 0.016, lm.neckBaseY + 0.008, v);
      const sw = computeTorsoSkinWeights(lm, y);
      for (let j = 0; j <= cols; j++) {
        const u = j / cols;
        const theta = u * Math.PI * 2;
        const rib = Math.sin(v * Math.PI) * 0.005;
        const pt = sampleGarmentTorsoPoint(lm, y, theta, radialOffset + rib, 1, 0);
        b.pushVertex(pt.x, pt.y, pt.z, u, v, sw.indices, sw.weights);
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
  } else if (style === 'mandarin' || style === 'spread') {
    const isSpread = style === 'spread';
    const rows = 10;
    const cols = 32;
    const gap = isSpread ? 0.14 : 0.1;
    const startT = Math.PI * 0.5 + gap;
    const spanT = Math.PI * 2 - gap * 2;

    for (let i = 0; i <= rows; i++) {
      const v = i / rows;
      const y = THREE.MathUtils.lerp(lm.neckBaseY - 0.004, lm.neckBaseY + 0.032, v);
      const sw = computeTorsoSkinWeights(lm, lm.neckBaseY + 0.01);
      for (let j = 0; j <= cols; j++) {
        const u = j / cols;
        const theta = startT + u * spanT;
        // Spread collar flares slightly outward at top front tips
        const frontDist = Math.max(0, Math.sin(theta));
        const foldOut = isSpread && v > 0.55 ? (v - 0.55) * 0.032 * (0.4 + 0.6 * frontDist) : 0;
        const pt = sampleGarmentTorsoPoint(lm, y, theta, radialOffset + 0.002 + foldOut, 1, 0);
        b.pushVertex(pt.x, pt.y, pt.z, u, v, sw.indices, sw.weights);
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
  } else if (style === 'hood') {
    // Soft contoured hoodie cowl draping naturally over upper back/neck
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
          v * 0.055 +
          backWeight * Math.sin(v * Math.PI) * 0.02;
        const radial =
          radialOffset + 0.008 + Math.sin(v * Math.PI) * (0.02 + backWeight * 0.055);
        const pt = sampleGarmentTorsoPoint(lm, y, theta, radial, 1, 0);
        b.pushVertex(pt.x, pt.y, pt.z, u, v, sw.indices, sw.weights);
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
 * Builds seamless bone-weighted garment sleeves (NO elbow sphere joints, NO floating tubes!).
 */
function buildSkinnedSleeves(
  rig: AvatarRig,
  mat: THREE.Material,
  radialOffset: number,
  mode: 'full' | 'suit-jacket' | 'short' | 'rolled' | 'bell' | 'cap',
  cuffMat?: THREE.Material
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
      ? 0.935 // Leaves ~1.5cm room at wrist for inner crisp dress shirt cuff!
      : 0.975;

  const armRings = 30;
  const armCols = 26;
  const b = createSkinnedBuffer();
  const sleeveStarts: number[] = [];

  for (const side of [-1, 1] as const) {
    const tCap = evaluateArmCrossSection(lm, side, -0.05).tCap;
    const startIdx = b.positions.length / 3;
    sleeveStarts.push(startIdx);

    for (let i = 0; i <= armRings; i++) {
      const frac = i / armRings;
      // Cover the entire deltoid shoulder crown smoothly from pole (tCap) down to sleeve hem
      const t = THREE.MathUtils.lerp(tCap, maxT, frac);
      const sec = evaluateArmCrossSection(lm, side, t);
      const sw = computeArmSkinWeights(side, t);

      let extraR = radialOffset;
      let extraCy = 0;

      if (t < 0) {
        // Uniform normal inflation over the rounded deltoid dome so crown is cleanly closed above skin
        const domeU = THREE.MathUtils.clamp((t - tCap) / Math.max(0.0001, -tCap), 0, 1);
        const phi = domeU * Math.PI * 0.5;
        extraR = radialOffset * Math.sin(phi);
        extraCy = radialOffset * Math.cos(phi);
      } else {
        if (mode === 'bell' && t > 0.55) {
          extraR += ((t - 0.55) / 0.42) * 0.032;
        } else if ((mode === 'rolled' || mode === 'full') && frac > 0.92) {
          extraR += 0.004;
        } else if (mode === 'cap' && frac > 0.85) {
          extraR = Math.max(0.0025, extraR - (frac - 0.85) * 0.015);
        }
      }

      const elbowFold =
        t > 0 ? Math.exp(-Math.pow((t - 0.52) / 0.08, 2)) * 0.0016 : 0;

      for (let j = 0; j <= armCols; j++) {
        const u = j / armCols;
        const theta = u * Math.PI * 2;
        const wave = Math.sin(theta * 6) * elbowFold;
        const ox = Math.cos(theta) * (sec.rx + extraR + wave);
        const oz = Math.sin(theta) * (sec.rz + extraR + wave);

        const wx = sec.cx + ox * sec.cosA;
        const wy = sec.cy + extraCy + ox * sec.sinA;
        const wz = sec.cz + oz;
        b.pushVertex(wx, wy, wz, u, frac, sw.indices, sw.weights);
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

  // If suit-jacket mode, render crisp white dress-shirt cuffs peeking cleanly below blazer sleeves!
  if (mode === 'suit-jacket' && cuffMat) {
    const cuffB = createSkinnedBuffer();
    const cuffStarts: number[] = [];
    for (const side of [-1, 1] as const) {
      const startIdx = cuffB.positions.length / 3;
      cuffStarts.push(startIdx);

      for (let i = 0; i <= 4; i++) {
        const frac = i / 4;
        const t = THREE.MathUtils.lerp(0.91, 0.975, frac);
        const sec = evaluateArmCrossSection(lm, side, t);
        const sw = computeArmSkinWeights(side, t);
        const cuffEase = radialOffset * 0.45;

        for (let j = 0; j <= 18; j++) {
          const theta = (j / 18) * Math.PI * 2;
          const ox = Math.cos(theta) * (sec.rx + cuffEase);
          const oz = Math.sin(theta) * (sec.rz + cuffEase);
          cuffB.pushVertex(
            sec.cx + ox * sec.cosA,
            sec.cy + ox * sec.sinA,
            sec.cz + oz,
            j / 18,
            frac,
            sw.indices,
            sw.weights
          );
        }
      }
      const stride = 19;
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 18; j++) {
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
      weldWrapNormals(cuffGeo, cIdx, 4, 18);
    }
    const cuffMesh = new THREE.SkinnedMesh(cuffGeo, cuffMat);
    cuffMesh.castShadow = true;
    cuffMesh.frustumCulled = false;
    cuffMesh.bind(rig.skeleton);
    meshes.push(cuffMesh);
    geometries.push(cuffGeo);
  }

  return { meshes, geometries };
}

/**
 * Builds seamless, tailored bone-weighted Trousers / Jeans / Shalwar / Churidar
 * resting naturally atop the shoes (never floating above shoes, zero knee spheres!).
 */
function buildSkinnedTrousers(
  rig: AvatarRig,
  lowerMat: THREE.Material,
  kind: 'formal-trousers' | 'jeans' | 'shalwar' | 'churidar',
  ease: number,
  beltMat: THREE.Material,
  buckleMat: THREE.Material,
  stitchMat?: THREE.Material
): { meshes: THREE.SkinnedMesh[]; geometries: THREE.BufferGeometry[] } {
  const lm = rig.landmarks;
  const meshes: THREE.SkinnedMesh[] = [];
  const geometries: THREE.BufferGeometry[] = [];

  const isShalwar = kind === 'shalwar';
  const isChuridar = kind === 'churidar';
  const isJeans = kind === 'jeans';
  const isFormal = kind === 'formal-trousers';

  // 1. Waistband + Pelvis Bridge (from crouch/hipBase up to natural waist)
  const pelvisB = createSkinnedBuffer();
  const pRows = 12;
  const pCols = 40;
  const yLow = lm.hipY - 0.05;
  const yWaist = lm.waistY - 0.008;

  for (let i = 0; i <= pRows; i++) {
    const v = i / pRows;
    const y = THREE.MathUtils.lerp(yLow, yWaist, v);
    const sw = computeTorsoSkinWeights(lm, y);
    const extra = isShalwar ? ease + 0.022 * (1 - v * 0.5) : ease * 0.88;

    for (let j = 0; j <= pCols; j++) {
      const u = j / pCols;
      const theta = u * Math.PI * 2;
      const pt = sampleGarmentTorsoPoint(lm, y, theta, extra, 1.0, 0.0012);
      pelvisB.pushVertex(pt.x, pt.y, pt.z, u, v, sw.indices, sw.weights);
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
  const pelvisGeo = pelvisB.toGeometry();
  weldWrapNormals(pelvisGeo, 0, pRows, pCols);
  const pelvisMesh = new THREE.SkinnedMesh(pelvisGeo, lowerMat);
  pelvisMesh.castShadow = true;
  pelvisMesh.receiveShadow = true;
  pelvisMesh.frustumCulled = false;
  pelvisMesh.bind(rig.skeleton);
  meshes.push(pelvisMesh);
  geometries.push(pelvisGeo);

  // 2. Seamless Left & Right Trouser Legs weighted continuously across Hips -> UpLeg -> Leg -> Foot
  const totalLegLen = lm.thighLen + lm.calfLen;
  const legRows = 28;
  const legCols = 26;
  const legB = createSkinnedBuffer();

  for (const side of [-1, 1] as const) {
    const hx = side * lm.hipOffsetX;
    const hy = lm.hipY;
    const startIdx = legB.positions.length / 3;

    for (let i = 0; i <= legRows; i++) {
      const frac = i / legRows;
      // Extend down to 1.03 so trouser hem breaks naturally right over top of shoe vamp!
      const t = THREE.MathUtils.lerp(-0.02, isChuridar ? 0.99 : 1.025, frac);
      const y = Math.max(0.028, hy - t * totalLegLen);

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

      // Tailored trouser silhouette shaping
      let clothR = r + ease;
      if (isShalwar) {
        const baggy = Math.sin((1 - Math.min(frac, 1)) * Math.PI * 0.85) * 0.036;
        clothR += baggy;
      } else if (isFormal) {
        // Tailored straight-leg hang from calf down to shoe break
        const minHemR = lm.ankleR * 1.48 + ease;
        if (t > 0.55) {
          clothR = Math.max(clothR + 0.008, THREE.MathUtils.lerp(clothR + 0.008, minHemR, (t - 0.55) / 0.48));
        } else {
          clothR += 0.007;
        }
      } else if (isJeans) {
        const minHemR = lm.ankleR * 1.38 + ease;
        if (t > 0.6) {
          clothR = Math.max(clothR + 0.005, THREE.MathUtils.lerp(clothR + 0.005, minHemR, (t - 0.6) / 0.43));
        } else {
          clothR += 0.0045;
        }
      }

      const sw = computeLegSkinWeights(side, Math.min(t, 1.0));
      for (let j = 0; j <= legCols; j++) {
        const u = j / legCols;
        const theta = u * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        // Pressed front & rear crease ridge on formal trousers
        let creaseBump = 0;
        if (isFormal && Math.abs(cosT) < 0.16) {
          creaseBump = 0.0032 * (1 - Math.abs(cosT) / 0.16);
        }
        // Subtle denim knee whiskers & hem break
        const kneeFold =
          Math.exp(-Math.pow((t - 0.5) / 0.06, 2)) * 0.0018 * Math.sin(theta * 5);

        const x = hx + cosT * (clothR + kneeFold);
        const z = oz + sinT * (clothR * 1.03 + creaseBump + kneeFold);
        legB.pushVertex(x, y, z, u, frac, sw.indices, sw.weights);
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

  // 3. Tailored Leather Belt & Brushed Buckle (Formal Trousers & Jeans)
  if (isFormal || isJeans) {
    const beltPatch = buildSkinnedCurvedPatch(
      rig,
      beltMat,
      yWaist - 0.032,
      yWaist - 0.004,
      Math.PI * 1.5,
      Math.PI * 0.99,
      ease * 0.92,
      0.0035
    );
    meshes.push(beltPatch.mesh);
    geometries.push(beltPatch.geo);

    const bucklePatch = buildSkinnedCurvedPatch(
      rig,
      buckleMat,
      yWaist - 0.034,
      yWaist - 0.002,
      Math.PI * 0.5,
      0.13,
      ease * 0.95 + 0.002,
      0.0055
    );
    meshes.push(bucklePatch.mesh);
    geometries.push(bucklePatch.geo);

    if (isJeans && stitchMat) {
      // Jeans back pocket curved patches
      for (const side of [-1, 1] as const) {
        const pocket = buildSkinnedCurvedPatch(
          rig,
          lowerMat,
          lm.hipY - 0.035,
          yWaist - 0.045,
          Math.PI * 1.5 + side * 0.42,
          0.22,
          ease * 0.9 + 0.002,
          0.0028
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
          ease * 0.9 + 0.0045,
          0.0015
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
 * weighted gently across Hips + LeftUpLeg/RightUpLeg so walking legs sweep inside cleanly!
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
  const rows = 20;
  const cols = 56;
  const totalSpan = Math.max(0.05, yTop - yBottom);

  for (let i = 0; i <= rows; i++) {
    const v = i / rows; // 0 = bottom hem, 1 = waist top
    const y = THREE.MathUtils.lerp(yBottom, yTop, v);
    const downFrac = 1 - v; // 0 at top -> 1 at hem

    const baseRing = evaluateTorsoRing(lm, Math.max(y, lm.hipY - 0.02));
    const spread = THREE.MathUtils.lerp(1.0, hemMultiplier, Math.pow(downFrac, 0.88));
    const currentPleat = pleatDepth * downFrac;

    // Gentle leg-follow weighting on lower skirt so walking legs gently sway the skirt!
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

      // Blend leg influence softly on left vs right side of skirt
      const legSideWeight = (1 - wHips) * Math.max(0, Math.abs(cosT));
      const sideBone = cosT < 0 ? BONE_INDEX.LeftUpLeg : BONE_INDEX.RightUpLeg;
      const bi: [number, number, number, number] = [BONE_INDEX.Hips, sideBone, 0, 0];
      const bw: [number, number, number, number] = [1 - legSideWeight, legSideWeight, 0, 0];

      b.pushVertex(x, y, z, u * 2, v, bi, bw);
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
 * Builds a tailored diagonal draped Dupatta sash from left shoulder across chest/waist
 * for Female Pakistani Shalwar Kameez & Anarkali couture.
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
    const v = i / rows; // 0 = lower hip fall, 1 = left shoulder crest
    const y = THREE.MathUtils.lerp(lm.hipY - 0.14, lm.neckBaseY + 0.008, v);
    const sw = computeTorsoSkinWeights(lm, y);

    // Sweeps diagonally from right-side hip (+X/front) across torso up over left shoulder (-X) down back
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
        radialOffset + 0.006 + drapeLift + pleat,
        1.04,
        0
      );
      b.pushVertex(pt.x, pt.y, pt.z, u, v, sw.indices, sw.weights);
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
 * Main ClothingManager assembly: generates tailored SkinnedMesh outfits directly onto AvatarRig.
 */
export function buildOutfitOnRig(
  rig: AvatarRig,
  config: ClothingBuildConfig
): BuiltOutfitHandles {
  // Cleanly remove previous garments from rig container
  rig.garmentContainer.clear();

  const createdGeos: THREE.BufferGeometry[] = [];
  const createdMats: THREE.Material[] = [];
  const createdMeshes: THREE.Object3D[] = [];

  const addPart = (mesh: THREE.SkinnedMesh, geo: THREE.BufferGeometry) => {
    rig.garmentContainer.add(mesh);
    createdMeshes.push(mesh);
    createdGeos.push(geo);
  };

  const lm = rig.landmarks;
  const { ease, shoulderPad, drapeFlare } = getTailoredEase(config.size, config.fit);
  const arch = config.garment.archetype;

  const upperMat = createFabricMaterial(config.fabric, config.upperColor, {
    photoTexture: config.photoTexture,
    doubleSided: true,
    striped: config.garment.stripedPattern && config.fabric === 'cotton' && !config.photoTexture,
  });
  const bottomFabric =
    arch === 'jeans' || config.companionBottom?.archetype === 'jeans'
      ? 'denim'
      : arch === 'formal-suit'
      ? config.fabric
      : config.companionBottom?.recommendedFabric || config.fabric;
  const lowerMat = createFabricMaterial(bottomFabric, config.lowerColor, {
    doubleSided: true,
  });
  const crispShirtMat = createFabricMaterial('cotton', '#f8fafc', { doubleSided: true });
  const tieColorHex =
    config.upperColor.toLowerCase() === '#7f1d1d' ? '#1e3a8a' : '#7f1d1d';
  const tieMat = new THREE.MeshPhysicalMaterial({
    map: getSilkTieTexture(tieColorHex),
    roughness: 0.3,
    metalness: 0.06,
    sheen: 0.8,
    sheenColor: new THREE.Color('#ffffff'),
    side: THREE.DoubleSide,
  });
  const beltLeatherMat = createFabricMaterial('leather', '#1b1410');
  const buckleMetalMat = createTrimMaterial('#cbd5e1', true);
  const buttonMat = createTrimMaterial('#2a2624', false);
  const goldButtonMat = createTrimMaterial('#d4af37', true);
  const denimStitchMat = createTrimMaterial('#c88b3a', false);
  const pocketSquareMat = createFabricMaterial('silk', '#f8fafc', { doubleSided: true });
  const zariMat = new THREE.MeshStandardMaterial({
    map: getZariPlacketTexture(),
    color: new THREE.Color('#e6c25a'),
    roughness: 0.34,
    metalness: 0.56,
  });

  createdMats.push(
    upperMat,
    lowerMat,
    crispShirtMat,
    tieMat,
    beltLeatherMat,
    buckleMetalMat,
    buttonMat,
    goldButtonMat,
    denimStitchMat,
    pocketSquareMat,
    zariMat
  );

  const activeBottomKind: 'formal-trousers' | 'jeans' | 'skirt' =
    config.companionBottom?.archetype === 'jeans'
      ? 'jeans'
      : config.companionBottom?.archetype === 'skirt'
      ? 'skirt'
      : 'formal-trousers';

  // Helper to add a crisp tucked Dress Shirt + Tie under Blazers / Suits / Waistcoats
  const addInnerFormalShirtAndTie = (withTie: boolean, withCuffsInSleeve: boolean) => {
    const shirt = buildSkinnedTorsoShell(rig, crispShirtMat, {
      yBottom: lm.waistY - 0.04,
      yTop: lm.neckBaseY + 0.005,
      radialOffset: ease * 0.72,
      flareFactor: 1.0,
      foldAmp: 0.001,
    });
    addPart(shirt.mesh, shirt.geo);

    const collar = buildSkinnedCollar(rig, crispShirtMat, 'spread', ease * 0.75);
    addPart(collar.mesh, collar.geo);

    if (withTie) {
      const tie = buildSkinnedNecktie(rig, tieMat, ease * 0.76);
      addPart(tie.mesh, tie.geo);
    }

    if (!withCuffsInSleeve) {
      const sleeves = buildSkinnedSleeves(rig, crispShirtMat, ease * 0.72, 'full');
      sleeves.meshes.forEach((m, idx) => addPart(m, sleeves.geometries[idx]));
    }
  };

  // Helper to place sculpted round buttons smoothly along center front torso
  const addFrontButtons = (
    yPositions: number[],
    mat: THREE.Material,
    radialOffset: number,
    theta = Math.PI * 0.5,
    radius = 0.0075
  ) => {
    for (const y of yPositions) {
      const btn = buildSkinnedCurvedPatch(
        rig,
        mat,
        y - radius,
        y + radius,
        theta,
        radius / Math.max(0.08, lm.chestRz),
        radialOffset + 0.0015,
        0.004
      );
      addPart(btn.mesh, btn.geo);
    }
  };

  if (arch === 'formal-trousers' || arch === 'jeans' || arch === 'skirt') {
    // Bottom selected directly -> wear crisp fitted white dress shirt cleanly tucked in
    const shirt = buildSkinnedTorsoShell(rig, crispShirtMat, {
      yBottom: lm.waistY - 0.035,
      yTop: lm.neckBaseY + 0.004,
      radialOffset: ease * 0.8,
      foldAmp: 0.0022,
    });
    addPart(shirt.mesh, shirt.geo);
    const collar = buildSkinnedCollar(rig, crispShirtMat, 'spread', ease * 0.8);
    addPart(collar.mesh, collar.geo);
    const sleeves = buildSkinnedSleeves(
      rig,
      crispShirtMat,
      ease * 0.8,
      lm.gender === 'female' ? 'short' : 'full'
    );
    sleeves.meshes.forEach((m, idx) => addPart(m, sleeves.geometries[idx]));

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
        denimStitchMat
      );
      tr.meshes.forEach((m, idx) => addPart(m, tr.geometries[idx]));
    }
  } else if (arch === 'formal-suit' || arch === 'blazer') {
    const outerEase = ease + 0.0048 + shoulderPad;
    const buttonStanceY = lm.waistY + 0.02;

    // 1. Inner crisp dress shirt + silk necktie
    addInnerFormalShirtAndTie(true, true);

    // 2. Tailored trousers (Suit uses matching cloth, Blazer uses lowerColor)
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
        denimStitchMat
      );
      tr.meshes.forEach((m, idx) => addPart(m, tr.geometries[idx]));
    }

    // 3. Structured Open-Front Tailored Blazer Shell with crisp V-Opening & slight bottom tail cutaway
    const blazerHemY = lm.hipY - (lm.gender === 'male' ? 0.11 : 0.085);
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

    const blazerShell = buildSkinnedTorsoShell(rig, upperMat, {
      yBottom: lm.hipY - (lm.gender === 'male' ? 0.11 : 0.085),
      yTop: lm.neckBaseY + 0.006,
      radialOffset: outerEase,
      flareFactor: 1.04 * drapeFlare,
      frontCutawayHalfAngleFn: vGapFn,
      foldAmp: 0.001,
    });
    addPart(blazerShell.mesh, blazerShell.geo);

    // 4. Sculpted 3D Folded Notched Lapels & Back Collar Roll
    const lapels = buildSkinnedBlazerLapels(rig, upperMat, outerEase, buttonStanceY, vGapFn);
    addPart(lapels.mesh, lapels.geo);

    // 5. Tailored Sleeves revealing crisp white Dress Shirt cuffs!
    const sleeves = buildSkinnedSleeves(
      rig,
      upperMat,
      outerEase,
      'suit-jacket',
      crispShirtMat
    );
    sleeves.meshes.forEach((m, idx) => addPart(m, sleeves.geometries[idx]));

    // 6. Blazer Front Buttons (2-button stance)
    addFrontButtons([buttonStanceY, buttonStanceY - 0.085], buttonMat, outerEase, Math.PI * 0.52, 0.0085);

    // 7. Left Breast Welt Pocket + Folded Silk Pocket Square + Curved Hip Flap Pockets
    const chestPocket = buildSkinnedCurvedPatch(
      rig,
      upperMat,
      lm.chestY + 0.01,
      lm.chestY + 0.025,
      Math.PI * 0.5 - 0.44,
      0.16,
      outerEase + 0.001,
      0.0035
    );
    addPart(chestPocket.mesh, chestPocket.geo);

    const pocketSq = buildSkinnedCurvedPatch(
      rig,
      pocketSquareMat,
      lm.chestY + 0.023,
      lm.chestY + 0.044,
      Math.PI * 0.5 - 0.44,
      0.12,
      outerEase + 0.0015,
      0.0028
    );
    addPart(pocketSq.mesh, pocketSq.geo);

    for (const side of [-1, 1]) {
      const hipFlap = buildSkinnedCurvedPatch(
        rig,
        upperMat,
        lm.hipY + 0.015,
        lm.hipY + 0.046,
        Math.PI * 0.5 + side * 0.48,
        0.2,
        outerEase + 0.001,
        0.0038
      );
      addPart(hipFlap.mesh, hipFlap.geo);
    }
  } else if (arch === 'waistcoat') {
    const outerEase = ease + 0.0045;
    addInnerFormalShirtAndTie(true, false);

    const tr = buildSkinnedTrousers(
      rig,
      lowerMat,
      activeBottomKind === 'jeans' ? 'jeans' : 'formal-trousers',
      ease,
      beltLeatherMat,
      buckleMetalMat
    );
    tr.meshes.forEach((m, idx) => addPart(m, tr.geometries[idx]));

    const vGapFn = (y: number) => {
      if (y <= lm.chestY - 0.05) return 0.02;
      const t = THREE.MathUtils.clamp((y - (lm.chestY - 0.05)) / (lm.neckBaseY - lm.chestY + 0.05), 0, 1);
      return THREE.MathUtils.lerp(0.03, 0.36, t);
    };

    const vest = buildSkinnedTorsoShell(rig, upperMat, {
      yBottom: lm.waistY - 0.055,
      yTop: lm.neckBaseY + 0.002,
      radialOffset: outerEase,
      frontCutawayHalfAngleFn: vGapFn,
      foldAmp: 0.0008,
    });
    addPart(vest.mesh, vest.geo);

    const btnYs = Array.from({ length: 5 }, (_, idx) => lm.chestY - 0.06 - idx * 0.046);
    addFrontButtons(btnYs, goldButtonMat, outerEase, Math.PI * 0.5, 0.0068);
  } else if (arch === 'dress-shirt' || arch === 'casual-shirt') {
    const isCasual = arch === 'casual-shirt';
    const shirt = buildSkinnedTorsoShell(rig, upperMat, {
      yBottom: isCasual ? lm.hipY - 0.07 : lm.waistY - 0.04,
      yTop: lm.neckBaseY + 0.004,
      radialOffset: ease * 0.9,
      flareFactor: isCasual ? 1.03 : 1.0,
      foldAmp: 0.002,
    });
    addPart(shirt.mesh, shirt.geo);

    const collar = buildSkinnedCollar(rig, upperMat, 'spread', ease * 0.92);
    addPart(collar.mesh, collar.geo);

    const sleeves = buildSkinnedSleeves(
      rig,
      upperMat,
      ease * 0.9,
      isCasual ? 'rolled' : 'full'
    );
    sleeves.meshes.forEach((m, idx) => addPart(m, sleeves.geometries[idx]));

    // Center placket & 6 shirt buttons (clears trouser waistband cleanly when tucked)
    const placket = buildSkinnedCurvedPatch(
      rig,
      upperMat,
      isCasual ? lm.hipY - 0.04 : lm.waistY + 0.006,
      lm.neckBaseY - 0.01,
      Math.PI * 0.5,
      0.062,
      ease * 0.92,
      0.0025
    );
    addPart(placket.mesh, placket.geo);
    const btnYs = Array.from({ length: 6 }, (_, i) => lm.neckBaseY - 0.045 - i * 0.062).filter(
      (by) => by > (isCasual ? lm.hipY - 0.03 : lm.waistY + 0.015)
    );
    addFrontButtons(btnYs, buckleMetalMat, ease * 0.93, Math.PI * 0.5, 0.0052);

    if (isCasual) {
      // Casual chest pocket
      const pocket = buildSkinnedCurvedPatch(
        rig,
        upperMat,
        lm.chestY - 0.055,
        lm.chestY + 0.025,
        Math.PI * 0.5 - 0.42,
        0.16,
        ease * 0.92,
        0.0025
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
        denimStitchMat
      );
      tr.meshes.forEach((m, idx) => addPart(m, tr.geometries[idx]));
    }
  } else if (arch === 'tshirt' || arch === 'polo-shirt') {
    const isPolo = arch === 'polo-shirt';
    const tee = buildSkinnedTorsoShell(rig, upperMat, {
      yBottom: lm.hipY - 0.065,
      yTop: lm.neckBaseY + 0.003,
      radialOffset: ease * 0.85,
      flareFactor: 1.01,
      foldAmp: 0.0018,
    });
    addPart(tee.mesh, tee.geo);

    const collar = buildSkinnedCollar(
      rig,
      upperMat,
      isPolo ? 'spread' : 'crew',
      ease * 0.86
    );
    addPart(collar.mesh, collar.geo);

    const sleeves = buildSkinnedSleeves(rig, upperMat, ease * 0.85, 'short');
    sleeves.meshes.forEach((m, idx) => addPart(m, sleeves.geometries[idx]));

    if (isPolo) {
      const placket = buildSkinnedCurvedPatch(
        rig,
        upperMat,
        lm.chestY - 0.03,
        lm.neckBaseY - 0.01,
        Math.PI * 0.5,
        0.065,
        ease * 0.88,
        0.0028
      );
      addPart(placket.mesh, placket.geo);
      addFrontButtons([lm.neckBaseY - 0.04, lm.neckBaseY - 0.08], buckleMetalMat, ease * 0.9, Math.PI * 0.5, 0.005);
    }

    const tr = buildSkinnedTrousers(
      rig,
      lowerMat,
      activeBottomKind === 'jeans' ? 'jeans' : 'formal-trousers',
      ease,
      beltLeatherMat,
      buckleMetalMat,
      denimStitchMat
    );
    tr.meshes.forEach((m, idx) => addPart(m, tr.geometries[idx]));
  } else if (arch === 'sweater') {
    const knitEase = ease + 0.005;
    const body = buildSkinnedTorsoShell(rig, upperMat, {
      yBottom: lm.hipY - 0.055,
      yTop: lm.neckBaseY + 0.006,
      radialOffset: knitEase,
      flareFactor: 0.98,
      foldAmp: 0.0016,
    });
    addPart(body.mesh, body.geo);

    const collar = buildSkinnedCollar(rig, upperMat, 'crew', knitEase + 0.0015);
    addPart(collar.mesh, collar.geo);

    // Ribbed sweater hem band at waist/hip
    const ribHem = buildSkinnedTorsoShell(rig, upperMat, {
      yBottom: lm.hipY - 0.06,
      yTop: lm.hipY - 0.01,
      radialOffset: knitEase + 0.0022,
      flareFactor: 0.97,
      foldAmp: 0.0008,
      rows: 8,
    });
    addPart(ribHem.mesh, ribHem.geo);

    const sleeves = buildSkinnedSleeves(rig, upperMat, knitEase, 'full');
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
        denimStitchMat
      );
      tr.meshes.forEach((m, idx) => addPart(m, tr.geometries[idx]));
    }
  } else if (arch === 'hoodie') {
    const hoodEase = ease + 0.0075;
    const body = buildSkinnedTorsoShell(rig, upperMat, {
      yBottom: lm.hipY - 0.085,
      yTop: lm.neckBaseY + 0.008,
      radialOffset: hoodEase,
      flareFactor: 1.03,
      foldAmp: 0.0022,
    });
    addPart(body.mesh, body.geo);

    const hood = buildSkinnedCollar(rig, upperMat, 'hood', hoodEase);
    addPart(hood.mesh, hood.geo);

    const sleeves = buildSkinnedSleeves(rig, upperMat, hoodEase, 'full');
    sleeves.meshes.forEach((m, idx) => addPart(m, sleeves.geometries[idx]));

    // Contoured Kangaroo Front Pocket
    const pouch = buildSkinnedCurvedPatch(
      rig,
      upperMat,
      lm.hipY - 0.025,
      lm.waistY - 0.01,
      Math.PI * 0.5,
      0.46,
      hoodEase + 0.002,
      0.0065
    );
    addPart(pouch.mesh, pouch.geo);

    const tr = buildSkinnedTrousers(
      rig,
      lowerMat,
      activeBottomKind === 'jeans' ? 'jeans' : 'formal-trousers',
      ease,
      beltLeatherMat,
      buckleMetalMat,
      denimStitchMat
    );
    tr.meshes.forEach((m, idx) => addPart(m, tr.geometries[idx]));
  } else if (arch === 'jacket') {
    const outerEase = ease + 0.0065 + shoulderPad;
    // Inner crew tee
    const innerTee = buildSkinnedTorsoShell(rig, crispShirtMat, {
      yBottom: lm.waistY - 0.02,
      yTop: lm.neckBaseY + 0.002,
      radialOffset: ease * 0.72,
    });
    addPart(innerTee.mesh, innerTee.geo);

    const jacket = buildSkinnedTorsoShell(rig, upperMat, {
      yBottom: lm.hipY - 0.06,
      yTop: lm.neckBaseY + 0.005,
      radialOffset: outerEase,
      flareFactor: 1.02 * drapeFlare,
      foldAmp: 0.0014,
    });
    addPart(jacket.mesh, jacket.geo);

    const collar = buildSkinnedCollar(rig, upperMat, 'mandarin', outerEase);
    addPart(collar.mesh, collar.geo);

    const sleeves = buildSkinnedSleeves(rig, upperMat, outerEase, 'full');
    sleeves.meshes.forEach((m, idx) => addPart(m, sleeves.geometries[idx]));

    // Metallic zipper track conforming along center front
    const zipTrack = buildSkinnedCurvedPatch(
      rig,
      buckleMetalMat,
      lm.hipY - 0.05,
      lm.neckBaseY + 0.01,
      Math.PI * 0.5,
      0.025,
      outerEase + 0.001,
      0.0032
    );
    addPart(zipTrack.mesh, zipTrack.geo);

    const tr = buildSkinnedTrousers(
      rig,
      lowerMat,
      activeBottomKind === 'jeans' ? 'jeans' : 'formal-trousers',
      ease,
      beltLeatherMat,
      buckleMetalMat,
      denimStitchMat
    );
    tr.meshes.forEach((m, idx) => addPart(m, tr.geometries[idx]));
  } else if (
    arch === 'tunic' ||
    arch === 'kurta' ||
    arch === 'shalwar-kameez' ||
    arch === 'sherwani'
  ) {
    const isSherwani = arch === 'sherwani';
    const isShalwarKameez = arch === 'shalwar-kameez';
    const isTunic = arch === 'tunic';

    const hemY = isTunic
      ? lm.hipY - lm.thighLen * 0.34
      : isSherwani
      ? lm.hipY - lm.thighLen * 0.85
      : lm.hipY - lm.thighLen * 0.65;

    const flare = isSherwani ? 1.12 : isTunic ? 1.14 : 1.09;
    const coatEase = ease + (isSherwani ? 0.0065 : 0.004);

    // Bottoms
    const bottomKind = isShalwarKameez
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
      denimStitchMat
    );
    tr.meshes.forEach((m, idx) => addPart(m, tr.geometries[idx]));

    // Kameez / Kurta / Sherwani outer shell
    const shell = buildSkinnedTorsoShell(rig, upperMat, {
      yBottom: hemY,
      yTop: lm.neckBaseY + 0.005,
      radialOffset: coatEase,
      flareFactor: flare,
      foldAmp: 0.0022,
    });
    addPart(shell.mesh, shell.geo);

    const collar = buildSkinnedCollar(
      rig,
      isSherwani ? zariMat : upperMat,
      'mandarin',
      coatEase
    );
    addPart(collar.mesh, collar.geo);

    const sleeves = buildSkinnedSleeves(rig, upperMat, coatEase, 'full');
    sleeves.meshes.forEach((m, idx) => addPart(m, sleeves.geometries[idx]));

    // Embroidered curved front zari patti
    const patti = buildSkinnedCurvedPatch(
      rig,
      zariMat,
      lm.chestY - 0.14,
      lm.neckBaseY + 0.005,
      Math.PI * 0.5,
      isSherwani ? 0.095 : 0.07,
      coatEase + 0.001,
      0.0026
    );
    addPart(patti.mesh, patti.geo);

    if (isSherwani) {
      const btnYs = Array.from({ length: 6 }, (_, i) => lm.neckBaseY - 0.045 - i * 0.065);
      addFrontButtons(btnYs, goldButtonMat, coatEase + 0.003, Math.PI * 0.5, 0.0072);
      const sq = buildSkinnedCurvedPatch(
        rig,
        pocketSquareMat,
        lm.chestY + 0.015,
        lm.chestY + 0.045,
        Math.PI * 0.5 - 0.44,
        0.13,
        coatEase + 0.001,
        0.0028
      );
      addPart(sq.mesh, sq.geo);
    }

    if (isShalwarKameez && lm.gender === 'female') {
      const dupatta = buildSkinnedDupattaSash(rig, zariMat, coatEase);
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

    const bodice = buildSkinnedTorsoShell(rig, upperMat, {
      yBottom: isAbaya ? lm.hipY - 0.02 : lm.waistY - 0.015,
      yTop: lm.neckBaseY + 0.002,
      radialOffset: isAbaya ? ease + 0.008 : ease * 0.8,
      foldAmp: 0.0015,
    });
    addPart(bodice.mesh, bodice.geo);

    const collar = buildSkinnedCollar(
      rig,
      isAnarkali || isAbaya ? zariMat : upperMat,
      isAbaya || isAnarkali ? 'mandarin' : 'crew',
      isAbaya ? ease + 0.008 : ease * 0.8
    );
    addPart(collar.mesh, collar.geo);

    const sleeves = buildSkinnedSleeves(
      rig,
      upperMat,
      isAbaya ? ease + 0.008 : ease * 0.85,
      isAbaya ? 'bell' : isGown ? 'cap' : 'full'
    );
    sleeves.meshes.forEach((m, idx) => addPart(m, sleeves.geometries[idx]));

    // Waist Sash Belt on Gown / Long Dress / Anarkali
    if (!isAbaya) {
      const belt = buildSkinnedCurvedPatch(
        rig,
        isAnarkali ? zariMat : goldButtonMat,
        lm.waistY - 0.018,
        lm.waistY + 0.018,
        Math.PI * 1.5,
        Math.PI * 0.99,
        ease * 0.86,
        0.0038
      );
      addPart(belt.mesh, belt.geo);
    }

    const hemY = lm.ankleY - 0.025;
    const skirt = buildSkinnedPleatedSkirt(
      rig,
      upperMat,
      isAbaya ? lm.waistY + 0.02 : lm.waistY - 0.005,
      hemY,
      isAbaya ? ease + 0.012 : ease * 0.85,
      isGown ? 2.45 : isAnarkali ? 2.38 : isAbaya ? 1.85 : 1.95,
      isGown || isAnarkali ? 18 : 12,
      isAbaya ? 0.045 : 0.078
    );
    addPart(skirt.mesh, skirt.geo);

    // Ornate hem border on Anarkali / Abaya + draped dupatta on Anarkali
    if (isAnarkali || isAbaya) {
      const border = buildSkinnedPleatedSkirt(
        rig,
        isAnarkali ? zariMat : goldButtonMat,
        hemY + 0.07,
        hemY - 0.002,
        (isAbaya ? ease + 0.014 : ease * 0.9) + 0.002,
        isAnarkali ? 2.39 : 1.86,
        isAnarkali ? 18 : 12,
        isAbaya ? 0.045 : 0.078
      );
      addPart(border.mesh, border.geo);
    }
    if (isAnarkali) {
      const dupatta = buildSkinnedDupattaSash(rig, zariMat, ease * 0.85);
      addPart(dupatta.mesh, dupatta.geo);
    }
  }

  return {
    meshes: createdMeshes,
    dispose: () => {
      rig.garmentContainer.clear();
      createdGeos.forEach((g) => g.dispose());
      createdMats.forEach((m) => m.dispose());
    },
  };
}
