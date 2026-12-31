import * as THREE from 'three';
import { AvatarGender, BodyMeasurements, FootwearStyle } from './types';
import {
  createHumanSkinMaterial,
  createTrimMaterial,
} from './materials';
import { buildDetailedHumanHead } from './humanHeadBuilder';

export interface AvatarLandmarks {
  gender: AvatarGender;
  totalHeight: number;
  ankleY: number;
  kneeY: number;
  hipY: number;
  waistY: number;
  chestY: number;
  clavicleY: number;
  shoulderY: number;
  neckBaseY: number;
  headBottomY: number;
  headHeight: number;
  hipOffsetX: number;
  shoulderOffsetX: number;
  armAngleZ: number;
  upperArmLen: number;
  forearmLen: number;
  handLen: number;
  thighLen: number;
  calfLen: number;
  chestRx: number;
  chestRz: number;
  chestFrontScale: number;
  waistRx: number;
  waistRz: number;
  hipRx: number;
  hipRz: number;
  shoulderRx: number;
  neckR: number;
  upperArmR: number;
  elbowR: number;
  forearmR: number;
  wristR: number;
  thighR: number;
  kneeR: number;
  calfR: number;
  ankleR: number;
}

/**
 * Standard 22-bone humanoid skeleton matching glTF / Mixamo conventions.
 */
export const BONE_INDEX = {
  Hips: 0,
  Spine: 1,
  Spine1: 2,
  Spine2: 3,
  Neck: 4,
  Head: 5,
  LeftShoulder: 6,
  LeftArm: 7,
  LeftForeArm: 8,
  LeftHand: 9,
  RightShoulder: 10,
  RightArm: 11,
  RightForeArm: 12,
  RightHand: 13,
  LeftUpLeg: 14,
  LeftLeg: 15,
  LeftFoot: 16,
  LeftToeBase: 17,
  RightUpLeg: 18,
  RightLeg: 19,
  RightFoot: 20,
  RightToeBase: 21,
} as const;

export type { FootwearStyle };

export interface AvatarRig {
  gender: AvatarGender;
  root: THREE.Group;
  skeleton: THREE.Skeleton;
  bones: THREE.Bone[];
  hipsBone: THREE.Bone;
  headBone: THREE.Bone;
  garmentContainer: THREE.Group;
  setDefaultFootwearVisible: (visible: boolean) => void;
  setHairTucked: (tucked: boolean) => void;
  landmarks: AvatarLandmarks;
  bodySkinMaterial: THREE.MeshPhysicalMaterial;
  headSkinMaterial: THREE.MeshPhysicalMaterial;
  dispose: () => void;
}

/**
 * Welds vertex normals across a grid mesh's U-wrap seam (j = 0 and j = cols) and optionally
 * averages pole rings so there are zero vertical shading seams or pole star artifacts.
 */
export function weldWrapNormals(
  geo: THREE.BufferGeometry,
  startVertex: number,
  rows: number,
  cols: number,
  weldBottomPole = false,
  weldTopPole = false
): void {
  const normalAttr = geo.getAttribute('normal');
  if (!(normalAttr instanceof THREE.BufferAttribute)) return;

  const stride = cols + 1;
  const nA = new THREE.Vector3();
  const nB = new THREE.Vector3();

  for (let i = 0; i <= rows; i++) {
    const idx0 = startVertex + i * stride;
    const idxLast = idx0 + cols;
    nA.fromBufferAttribute(normalAttr, idx0);
    nB.fromBufferAttribute(normalAttr, idxLast);
    nA.add(nB);
    if (nA.lengthSq() > 1e-10) {
      nA.normalize();
      normalAttr.setXYZ(idx0, nA.x, nA.y, nA.z);
      normalAttr.setXYZ(idxLast, nA.x, nA.y, nA.z);
    }
  }

  const averagePoleRow = (rowIdx: number) => {
    const rowStart = startVertex + rowIdx * stride;
    nA.set(0, 0, 0);
    for (let j = 0; j < cols; j++) {
      nB.fromBufferAttribute(normalAttr, rowStart + j);
      nA.add(nB);
    }
    if (nA.lengthSq() > 1e-10) {
      nA.normalize();
      for (let j = 0; j <= cols; j++) {
        normalAttr.setXYZ(rowStart + j, nA.x, nA.y, nA.z);
      }
    }
  };

  if (weldBottomPole) averagePoleRow(0);
  if (weldTopPole) averagePoleRow(rows);
  normalAttr.needsUpdate = true;
}

export function computeAvatarLandmarks(
  gender: AvatarGender,
  m: BodyMeasurements
): AvatarLandmarks {
  const H = THREE.MathUtils.clamp(m.heightCm / 100, 1.44, 2.02);
  const baseH = gender === 'male' ? 1.7272 : 1.6256;
  const hScale = H / baseH;

  const headHeight = THREE.MathUtils.clamp(H * 0.128, 0.188, 0.248);
  const ankleY = THREE.MathUtils.clamp(0.082 * hScale, 0.068, 0.102);

  const hipY = H * (gender === 'male' ? 0.525 : 0.522);
  const thighLen = (hipY - ankleY) * 0.505;
  const calfLen = (hipY - ankleY) * 0.495;
  const kneeY = ankleY + calfLen;

  const headBottomY = H - headHeight;
  const neckLen = 0.068 * hScale;
  const neckBaseY = headBottomY - neckLen;
  const clavicleY = neckBaseY - (gender === 'male' ? 0.024 : 0.021) * hScale;

  const shoulderWidthM = THREE.MathUtils.clamp(m.shoulderCm / 100, 0.32, 0.58);
  // Natural tailored anatomical shoulder slope: athletic 14° Male vs softer graceful 17° Female
  const slopeDeg = gender === 'male' ? 14 : 17;
  const shoulderSlopeDrop = Math.tan(THREE.MathUtils.degToRad(slopeDeg)) * (shoulderWidthM * 0.31);
  const shoulderY = clavicleY - shoulderSlopeDrop;

  const torsoSpan = clavicleY - hipY;
  const waistY = hipY + torsoSpan * (gender === 'male' ? 0.29 : 0.31);
  const chestY = hipY + torsoSpan * 0.68;

  const waistCirc = THREE.MathUtils.clamp(m.waistCm / 100, 0.58, 1.22);
  const hipCirc = THREE.MathUtils.clamp(m.hipCm / 100, 0.72, 1.26);

  const waistRx = waistCirc / (gender === 'male' ? 5.38 : 5.56);
  const waistRz = waistRx * (gender === 'male' ? 0.74 : 0.68);

  const hipRx = hipCirc / (gender === 'male' ? 5.68 : 5.32);
  const hipRz = hipRx * (gender === 'male' ? 0.72 : 0.78);

  const chestRx = THREE.MathUtils.clamp(
    shoulderWidthM * (gender === 'male' ? 0.415 : 0.398) * 0.78 + waistRx * 0.22,
    0.118,
    0.248
  );
  const chestRz = chestRx * (gender === 'male' ? 0.69 : 0.72);
  const chestFrontScale = gender === 'male' ? 1.09 : 1.22;

  const upperArmR =
    gender === 'male'
      ? THREE.MathUtils.clamp(shoulderWidthM * 0.114, 0.036, 0.062)
      : THREE.MathUtils.clamp(shoulderWidthM * 0.098, 0.029, 0.048);
  const elbowR = upperArmR * 0.76;
  const forearmR = upperArmR * 0.72;
  const wristR = upperArmR * 0.50;

  const shoulderOffsetX = Math.max(
    chestRx * 0.94,
    shoulderWidthM * 0.5 - upperArmR * 0.72
  );
  const shoulderRx = shoulderOffsetX * 0.96;

  const sleeveM = (gender === 'male' ? 0.615 : 0.565) * hScale;
  const upperArmLen = sleeveM * 0.475;
  const forearmLen = sleeveM * 0.435;
  const handLen = 0.162 * hScale;

  const hipOffsetX = THREE.MathUtils.clamp(hipRx * 0.52, 0.072, 0.142);
  const thighR = THREE.MathUtils.clamp(hipRx * 0.43, 0.052, 0.098);
  const kneeR = thighR * 0.68;
  const calfR = thighR * 0.72;
  const ankleR = thighR * 0.46;
  const neckR = THREE.MathUtils.clamp(chestRx * (gender === 'male' ? 0.295 : 0.275), 0.038, 0.064);

  // Subtle abduction clearance so hanging arms never clip wide waists or hips
  const dyHip = Math.max(0.25, shoulderY - hipY);
  const maxTorsoSide = Math.max(waistRx, hipRx) + 0.05;
  const neededSide = maxTorsoSide + upperArmR * 0.85 - shoulderOffsetX;
  const armAngleZ = THREE.MathUtils.clamp(
    Math.max(0.105, Math.asin(THREE.MathUtils.clamp(neededSide / dyHip, 0, 0.45))),
    0.105,
    0.34
  );

  return {
    gender,
    totalHeight: H,
    ankleY,
    kneeY,
    hipY,
    waistY,
    chestY,
    clavicleY,
    shoulderY,
    neckBaseY,
    headBottomY,
    headHeight,
    hipOffsetX,
    shoulderOffsetX,
    armAngleZ,
    upperArmLen,
    forearmLen,
    handLen,
    thighLen,
    calfLen,
    chestRx,
    chestRz,
    chestFrontScale,
    waistRx,
    waistRz,
    hipRx,
    hipRz,
    shoulderRx,
    neckR,
    upperArmR,
    elbowR,
    forearmR,
    wristR,
    thighR,
    kneeR,
    calfR,
    ankleR,
  };
}

/**
 * Shared torso anatomical cross-section evaluator in world space Y.
 * Clothing builder uses this EXACT function + radial tailoring offset so garments conform cleanly!
 */
export function evaluateTorsoRing(
  lm: AvatarLandmarks,
  worldY: number
): {
  rx: number;
  rz: number;
  offsetZ: number;
  frontScale: number;
  backScale: number;
} {
  // Normalized vertical landmarks
  const hipLow = lm.hipY - 0.075;
  const hipTop = lm.hipY + 0.01;
  const waistY = lm.waistY;
  const chestY = lm.chestY;
  const clavicleY = lm.clavicleY;
  const neckBaseY = lm.neckBaseY;
  const neckTop = lm.headBottomY + 0.036;

  const lerp = THREE.MathUtils.lerp;
  const clamp = (v: number) => THREE.MathUtils.clamp(v, 0, 1);

  const isMale = lm.gender === 'male';

  if (worldY <= hipTop) {
    const t = clamp((worldY - hipLow) / Math.max(0.001, hipTop - hipLow));
    return {
      rx: lerp(lm.hipRx * 0.8, lm.hipRx, Math.pow(t, 0.65)),
      rz: lerp(lm.hipRz * 0.78, lm.hipRz, Math.pow(t, 0.65)),
      offsetZ: lerp(-0.006, -0.002, t),
      frontScale: 1.0,
      backScale: lerp(1.02, 1.07, t),
    };
  }
  if (worldY <= waistY) {
    const t = clamp((worldY - hipTop) / Math.max(0.001, waistY - hipTop));
    const s = t * t * (3 - 2 * t);
    return {
      rx: lerp(lm.hipRx, lm.waistRx, s),
      rz: lerp(lm.hipRz, lm.waistRz, s),
      offsetZ: lerp(-0.002, 0.006, s),
      frontScale: lerp(1.0, 1.03, s),
      backScale: lerp(1.15, 0.96, s),
    };
  }
  if (worldY <= chestY) {
    const t = clamp((worldY - waistY) / Math.max(0.001, chestY - waistY));
    const s = t * t * (3 - 2 * t);
    return {
      rx: lerp(lm.waistRx, lm.chestRx, s),
      rz: lerp(lm.waistRz, lm.chestRz, s),
      offsetZ: lerp(0.006, 0.007, s),
      frontScale: lerp(1.03, lm.chestFrontScale, Math.pow(s, 0.85)),
      backScale: lerp(0.96, 1.07, s),
    };
  }
  if (worldY <= clavicleY) {
    // Upper chest widening smoothly into the anatomically proportioned shoulder girdle
    const t = clamp((worldY - chestY) / Math.max(0.001, clavicleY - chestY));
    const s = Math.sin(t * Math.PI * 0.5);
    return {
      rx: lerp(lm.chestRx, lm.shoulderRx, s * 0.94),
      rz: lerp(lm.chestRz, lm.chestRz * 0.8, t * t * (3 - 2 * t)),
      offsetZ: lerp(0.007, -0.003, t * t * (3 - 2 * t)),
      frontScale: lerp(lm.chestFrontScale, 1.01, t * t * (3 - 2 * t)),
      backScale: lerp(1.07, 1.04, t),
    };
  }
  if (worldY <= neckBaseY) {
    // Smooth C1-continuous trapezius shoulder slope connecting shoulders cleanly into neck
    const t = clamp((worldY - clavicleY) / Math.max(0.001, neckBaseY - clavicleY));
    const trapeziusCurve = (t * t) / (t * t + 0.22 * (1 - t) * (1 - t));
    const s = t * t * (3 - 2 * t);
    return {
      rx: lerp(lm.shoulderRx * 0.94 + lm.chestRx * 0.06, lm.neckR * 1.12, trapeziusCurve),
      rz: lerp(lm.chestRz * 0.8, lm.neckR * 1.04, trapeziusCurve),
      offsetZ: lerp(-0.003, -0.004, s),
      frontScale: lerp(1.01, 1.0, s),
      backScale: lerp(1.04, 1.0, s),
    };
  }

  // Smooth upper neck tapering slightly inside the base of the skull behind the jawline
  const t = clamp((worldY - neckBaseY) / Math.max(0.001, neckTop - neckBaseY));
  const s = t * t * (3 - 2 * t);
  return {
    rx: lerp(lm.neckR * 1.12, lm.neckR * 0.78, s),
    rz: lerp(lm.neckR * 1.04, lm.neckR * 0.78, s),
    offsetZ: lerp(-0.004, -0.002, s),
    frontScale: 1.0,
    backScale: 1.0,
  };
}

/**
 * Subtle sternum / spine anatomical contour shared by body & tailored garment shells.
 */
export function evaluateTorsoAngleMod(
  lm: AvatarLandmarks,
  worldY: number,
  cosT: number,
  sinT: number
): { radialMul: number; zAdd: number } {
  let radialMul = 1.0;
  let zAdd = 0;

  // Subtle sternum & spine central anatomical contour
  if (worldY > lm.waistY && worldY < lm.clavicleY) {
    const chestBand = Math.exp(-Math.pow((worldY - lm.chestY) / 0.09, 2));
    if (sinT > 0.6) {
      radialMul -= 0.024 * chestBand * Math.exp(-Math.pow(cosT / 0.22, 2));
    } else if (sinT < -0.5) {
      radialMul -= 0.028 * Math.exp(-Math.pow(cosT / 0.18, 2));
    }
  }

  // Subtle collarbone (clavicle) ridge & suprasternal notch (sub-2.5mm so collars never clip!)
  const clavBand = Math.exp(-Math.pow((worldY - (lm.clavicleY + 0.008)) / 0.016, 2));
  if (sinT > 0.45 && clavBand > 0.01) {
    const front = Math.pow(sinT, 1.4);
    const notch = Math.exp(-Math.pow(cosT / 0.16, 2));
    const clavWings = Math.exp(-Math.pow((Math.abs(cosT) - 0.52) / 0.22, 2));
    zAdd += (-0.0028 * notch + 0.0022 * clavWings) * clavBand * front;
  }

  // Delicate sternocleidomastoid neck tendon contours converging gently toward throat base
  if (worldY > lm.clavicleY + 0.015 && worldY < lm.headBottomY + 0.025) {
    const tNeck = THREE.MathUtils.clamp(
      (worldY - (lm.clavicleY + 0.015)) / Math.max(0.01, lm.headBottomY - lm.clavicleY),
      0,
      1
    );
    if (sinT > 0.25) {
      const targetCos = THREE.MathUtils.lerp(0.24, 0.72, tNeck);
      const tendon = Math.exp(-Math.pow((Math.abs(cosT) - targetCos) / 0.14, 2));
      radialMul += 0.028 * tendon * Math.sin(tNeck * Math.PI) * sinT;
    }
    // Gentle Adam's apple / thyroid prominence on Male neck
    if (lm.gender === 'male' && sinT > 0.75) {
      const larynx = Math.exp(-Math.pow((tNeck - 0.58) / 0.16, 2)) * Math.exp(-Math.pow(cosT / 0.22, 2));
      zAdd += 0.0022 * larynx;
    }
  }

  return { radialMul, zAdd };
}

/**
 * Shared arm & deltoid shoulder cross-section evaluator in bind-pose world space.
 * Used identically by both the mannequin arm mesh and sleeve clothing meshes so
 * rounded deltoid shoulders and garments align seamlessly with zero clipping or gaps.
 */
export function evaluateArmCrossSection(
  lm: AvatarLandmarks,
  side: -1 | 1,
  t: number
): {
  tCap: number;
  cx: number;
  cy: number;
  cz: number;
  rx: number;
  rz: number;
  cosA: number;
  sinA: number;
} {
  const isMale = lm.gender === 'male';
  const totalArmLen = lm.upperArmLen + lm.forearmLen;
  const tCap = -(lm.upperArmR * 0.90) / Math.max(0.25, totalArmLen);

  const sx = side * lm.shoulderOffsetX;
  const sy = lm.shoulderY;
  const sz = -0.004;
  const armAngleZ = side * lm.armAngleZ;

  const deltoidRx = lm.upperArmR * (isMale ? 1.12 : 1.07);
  const deltoidRz = lm.upperArmR * (isMale ? 1.06 : 1.01);

  if (t < 0) {
    // Closed, smoothly rounded deltoid cap bridging organically into the torso shoulder girdle
    const domeU = THREE.MathUtils.clamp((t - tCap) / Math.max(0.0001, -tCap), 0, 1);
    const phi = domeU * Math.PI * 0.5;
    const domeRad = Math.pow(Math.sin(phi), 0.85);
    const medialIn = lm.upperArmR * 0.45 * Math.pow(1 - domeU, 1.25);
    const ringTilt = armAngleZ * domeU;
    const domeHeight = Math.max(lm.upperArmR * 0.56, lm.clavicleY - lm.shoulderY + 0.001);

    return {
      tCap,
      cx: sx - side * medialIn,
      cy: sy + Math.cos(phi) * domeHeight,
      cz: sz,
      rx: deltoidRx * domeRad,
      rz: deltoidRz * domeRad,
      cosA: Math.cos(ringTilt),
      sinA: Math.sin(ringTilt),
    };
  }

  const localDown = t * totalArmLen;
  const elbowBendZ = t > 0.52 ? (t - 0.52) * totalArmLen * 0.11 : 0;

  let rx = lm.upperArmR;
  let rz = lm.upperArmR;

  if (t < 0.28) {
    // Smooth deltoid insertion taper down into upper bicep
    const u = THREE.MathUtils.smoothstep(t, 0, 0.28);
    rx = THREE.MathUtils.lerp(deltoidRx, lm.upperArmR * 1.01, u);
    rz = THREE.MathUtils.lerp(deltoidRz, lm.upperArmR * 0.98, u);
  } else if (t < 0.52) {
    const u = (t - 0.24) / 0.28;
    const s = u * u * (3 - 2 * u);
    rx = THREE.MathUtils.lerp(lm.upperArmR * 1.02, lm.elbowR, s);
    rz = THREE.MathUtils.lerp(lm.upperArmR * 0.98, lm.elbowR * 0.96, s);
  } else {
    const u = THREE.MathUtils.clamp((t - 0.52) / 0.48, 0, 1);
    const forearmBulge = Math.sin(u * Math.PI) * lm.forearmR * 0.14;
    const baseR = THREE.MathUtils.lerp(lm.elbowR, lm.wristR, u) + forearmBulge;
    rx = baseR * (t > 0.85 ? 1.06 : 1.0);
    rz = baseR * (t > 0.85 ? 0.80 : 0.96);
  }

  return {
    tCap,
    cx: sx + Math.sin(armAngleZ) * localDown,
    cy: sy - Math.cos(armAngleZ) * localDown,
    cz: sz + elbowBendZ,
    rx,
    rz,
    cosA: Math.cos(armAngleZ),
    sinA: Math.sin(armAngleZ),
  };
}

/**
 * Smooth multi-bone spine weights for any vertex at worldY.
 */
export function computeTorsoSkinWeights(
  lm: AvatarLandmarks,
  worldY: number
): { indices: [number, number, number, number]; weights: [number, number, number, number] } {
  const bands = [
    { y: lm.hipY, bone: BONE_INDEX.Hips },
    { y: lm.waistY, bone: BONE_INDEX.Spine },
    { y: (lm.waistY + lm.chestY) * 0.5, bone: BONE_INDEX.Spine1 },
    { y: lm.chestY, bone: BONE_INDEX.Spine2 },
    { y: lm.neckBaseY, bone: BONE_INDEX.Neck },
    { y: lm.headBottomY, bone: BONE_INDEX.Head },
  ];

  if (worldY <= bands[0].y) {
    return { indices: [bands[0].bone, 0, 0, 0], weights: [1, 0, 0, 0] };
  }
  const last = bands[bands.length - 1];
  if (worldY >= last.y) {
    return { indices: [last.bone, 0, 0, 0], weights: [1, 0, 0, 0] };
  }

  for (let i = 0; i < bands.length - 1; i++) {
    const a = bands[i];
    const b = bands[i + 1];
    if (worldY >= a.y && worldY <= b.y) {
      const t = (worldY - a.y) / Math.max(0.0001, b.y - a.y);
      const smooth = t * t * (3 - 2 * t);
      return {
        indices: [a.bone, b.bone, 0, 0],
        weights: [1 - smooth, smooth, 0, 0],
      };
    }
  }
  return { indices: [BONE_INDEX.Spine1, 0, 0, 0], weights: [1, 0, 0, 0] };
}

/**
 * Computes smooth 4-bone weights along an arm from shoulder inside socket -> upper arm -> elbow -> forearm -> wrist.
 */
export function computeArmSkinWeights(
  side: -1 | 1,
  tAlongArm: number // 0 = shoulder pivot, 1 = wrist pivot
): { indices: [number, number, number, number]; weights: [number, number, number, number] } {
  const shoulderBone = side < 0 ? BONE_INDEX.LeftShoulder : BONE_INDEX.RightShoulder;
  const armBone = side < 0 ? BONE_INDEX.LeftArm : BONE_INDEX.RightArm;
  const foreBone = side < 0 ? BONE_INDEX.LeftForeArm : BONE_INDEX.RightForeArm;
  const handBone = side < 0 ? BONE_INDEX.LeftHand : BONE_INDEX.RightHand;

  const elbowT = 0.52;

  if (tAlongArm < 0.095) {
    const wArm = THREE.MathUtils.smoothstep(tAlongArm, -0.085, 0.095);
    return {
      indices: [shoulderBone, armBone, 0, 0],
      weights: [1 - wArm, wArm, 0, 0],
    };
  }
  if (tAlongArm < elbowT - 0.08) {
    return { indices: [armBone, 0, 0, 0], weights: [1, 0, 0, 0] };
  }
  if (tAlongArm <= elbowT + 0.08) {
    const wFore = THREE.MathUtils.smoothstep(tAlongArm, elbowT - 0.08, elbowT + 0.08);
    return {
      indices: [armBone, foreBone, 0, 0],
      weights: [1 - wFore, wFore, 0, 0],
    };
  }
  if (tAlongArm < 0.92) {
    return { indices: [foreBone, 0, 0, 0], weights: [1, 0, 0, 0] };
  }
  const wHand = THREE.MathUtils.smoothstep(tAlongArm, 0.92, 1.02);
  return {
    indices: [foreBone, handBone, 0, 0],
    weights: [1 - wHand, wHand, 0, 0],
  };
}

/**
 * Computes smooth bone weights along a leg from hip socket -> thigh -> knee -> calf -> ankle -> toe.
 */
export function computeLegSkinWeights(
  side: -1 | 1,
  tAlongLeg: number // 0 = hip pivot, 1 = ankle pivot
): { indices: [number, number, number, number]; weights: [number, number, number, number] } {
  const upLegBone = side < 0 ? BONE_INDEX.LeftUpLeg : BONE_INDEX.RightUpLeg;
  const legBone = side < 0 ? BONE_INDEX.LeftLeg : BONE_INDEX.RightLeg;
  const footBone = side < 0 ? BONE_INDEX.LeftFoot : BONE_INDEX.RightFoot;

  const kneeT = 0.505;

  if (tAlongLeg < 0.06) {
    const wThigh = THREE.MathUtils.smoothstep(tAlongLeg, -0.04, 0.06);
    return {
      indices: [BONE_INDEX.Hips, upLegBone, 0, 0],
      weights: [1 - wThigh, wThigh, 0, 0],
    };
  }
  if (tAlongLeg < kneeT - 0.065) {
    return { indices: [upLegBone, 0, 0, 0], weights: [1, 0, 0, 0] };
  }
  if (tAlongLeg <= kneeT + 0.065) {
    const wShin = THREE.MathUtils.smoothstep(tAlongLeg, kneeT - 0.065, kneeT + 0.065);
    return {
      indices: [upLegBone, legBone, 0, 0],
      weights: [1 - wShin, wShin, 0, 0],
    };
  }
  if (tAlongLeg < 0.93) {
    return { indices: [legBone, 0, 0, 0], weights: [1, 0, 0, 0] };
  }
  const wFoot = THREE.MathUtils.smoothstep(tAlongLeg, 0.93, 1.02);
  return {
    indices: [legBone, footBone, 0, 0],
    weights: [1 - wFoot, wFoot, 0, 0],
  };
}

function createHumanoidSkeleton(lm: AvatarLandmarks): {
  bones: THREE.Bone[];
  skeleton: THREE.Skeleton;
  hipsBone: THREE.Bone;
  headBone: THREE.Bone;
} {
  const bones: THREE.Bone[] = Array.from({ length: 22 }, (_, i) => {
    const b = new THREE.Bone();
    const names = Object.keys(BONE_INDEX) as (keyof typeof BONE_INDEX)[];
    b.name = names[i];
    return b;
  });

  const hips = bones[BONE_INDEX.Hips];
  hips.position.set(0, lm.hipY, 0);

  const spine = bones[BONE_INDEX.Spine];
  spine.position.set(0, lm.waistY - lm.hipY, 0);
  hips.add(spine);

  const spine1MidY = (lm.waistY + lm.chestY) * 0.5;
  const spine1 = bones[BONE_INDEX.Spine1];
  spine1.position.set(0, spine1MidY - lm.waistY, 0);
  spine.add(spine1);

  const spine2 = bones[BONE_INDEX.Spine2];
  spine2.position.set(0, lm.chestY - spine1MidY, 0);
  spine1.add(spine2);

  const neck = bones[BONE_INDEX.Neck];
  neck.position.set(0, lm.neckBaseY - lm.chestY, -0.002);
  spine2.add(neck);

  const head = bones[BONE_INDEX.Head];
  head.position.set(0, lm.headBottomY - lm.neckBaseY, 0.006);
  neck.add(head);

  // Natural relaxed arms (subtle elbow bend + graceful poise, never stiff straight cylinders)
  const isMaleRig = lm.gender === 'male';
  for (const side of [-1, 1] as const) {
    const sh = bones[side < 0 ? BONE_INDEX.LeftShoulder : BONE_INDEX.RightShoulder];
    const arm = bones[side < 0 ? BONE_INDEX.LeftArm : BONE_INDEX.RightArm];
    const fore = bones[side < 0 ? BONE_INDEX.LeftForeArm : BONE_INDEX.RightForeArm];
    const hand = bones[side < 0 ? BONE_INDEX.LeftHand : BONE_INDEX.RightHand];

    sh.position.set(side * (lm.shoulderOffsetX * 0.35), lm.shoulderY - lm.chestY, -0.004);
    spine2.add(sh);

    arm.position.set(side * (lm.shoulderOffsetX * 0.65), 0, 0);
    arm.rotation.z = side * lm.armAngleZ;
    arm.rotation.x = 0.035;
    sh.add(arm);

    fore.position.set(0, -lm.upperArmLen, 0);
    fore.rotation.x = isMaleRig ? -0.175 : -0.22;
    fore.rotation.z = side * (isMaleRig ? -0.04 : -0.065);
    arm.add(fore);

    hand.position.set(0, -lm.forearmLen, 0);
    hand.rotation.z = side * 0.03;
    fore.add(hand);
  }

  // Legs attached to Hips with natural subtle turnout stance planted flat on the floor
  for (const side of [-1, 1] as const) {
    const upLeg = bones[side < 0 ? BONE_INDEX.LeftUpLeg : BONE_INDEX.RightUpLeg];
    const leg = bones[side < 0 ? BONE_INDEX.LeftLeg : BONE_INDEX.RightLeg];
    const foot = bones[side < 0 ? BONE_INDEX.LeftFoot : BONE_INDEX.RightFoot];
    const toe = bones[side < 0 ? BONE_INDEX.LeftToeBase : BONE_INDEX.RightToeBase];

    upLeg.position.set(side * lm.hipOffsetX, 0, 0);
    upLeg.rotation.z = side * (isMaleRig ? 0.018 : 0.008);
    hips.add(upLeg);

    leg.position.set(0, -lm.thighLen, 0);
    upLeg.add(leg);

    foot.position.set(0, -lm.calfLen, 0);
    foot.rotation.y = side * (isMaleRig ? 0.095 : 0.065);
    leg.add(foot);

    toe.position.set(0, -lm.ankleY * 0.72, 0.11);
    foot.add(toe);
  }

  hips.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  return { bones, skeleton, hipsBone: hips, headBone: head };
}

/**
 * Builds the continuous single-manifold skinned body mesh (torso+neck+pelvis, seamless arms+5-finger hands, seamless legs).
 */
function buildSkinnedHumanoidBody(
  lm: AvatarLandmarks,
  skeleton: THREE.Skeleton,
  skinMat: THREE.Material,
  nailMat: THREE.Material
): { bodyMesh: THREE.SkinnedMesh; nailMesh: THREE.SkinnedMesh } {
  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  // Separate single-draw-call batched SkinnedMesh buffers for 10 realistic fingernails
  const nPos: number[] = [];
  const nUv: number[] = [];
  const nSI: number[] = [];
  const nSW: number[] = [];
  const nIdx: number[] = [];

  const pushVertex = (
    x: number,
    y: number,
    z: number,
    u: number,
    v: number,
    bi: [number, number, number, number],
    bw: [number, number, number, number]
  ) => {
    positions.push(x, y, z);
    uvs.push(u, v);
    skinIndices.push(bi[0], bi[1], bi[2], bi[3]);
    skinWeights.push(bw[0], bw[1], bw[2], bw[3]);
    return positions.length / 3 - 1;
  };

  // 1. High-Res Torso + Pelvis + Shoulders + Neck Continuous Skinned Shell
  const torsoRows = 80;
  const torsoCols = 64;
  const torsoBaseIdx = 0;
  const yStart = lm.hipY - 0.075;
  const yEnd = lm.headBottomY + 0.034;

  for (let i = 0; i <= torsoRows; i++) {
    const v = i / torsoRows;
    const y = THREE.MathUtils.lerp(yStart, yEnd, v);
    const ring = evaluateTorsoRing(lm, y);
    const sw = computeTorsoSkinWeights(lm, y);

    for (let j = 0; j <= torsoCols; j++) {
      const u = j / torsoCols;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const mod = evaluateTorsoAngleMod(lm, y, cosT, sinT);
      const x = ring.rx * mod.radialMul * cosT;
      const zScale = sinT >= 0 ? ring.frontScale : ring.backScale;
      const z = ring.offsetZ + ring.rz * mod.radialMul * zScale * sinT + mod.zAdd;
      pushVertex(x, y, z, u, v, sw.indices, sw.weights);
    }
  }

  const torsoStride = torsoCols + 1;
  for (let i = 0; i < torsoRows; i++) {
    for (let j = 0; j < torsoCols; j++) {
      const a = torsoBaseIdx + i * torsoStride + j;
      const b = torsoBaseIdx + (i + 1) * torsoStride + j;
      const c = torsoBaseIdx + (i + 1) * torsoStride + (j + 1);
      const d = torsoBaseIdx + i * torsoStride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }
  // Cap bottom of pelvis smoothly tucked cleanly inside trouser crotch envelope
  const pelvisCapCenter = pushVertex(
    0,
    yStart - 0.008,
    0,
    0.5,
    0,
    [BONE_INDEX.Hips, 0, 0, 0],
    [1, 0, 0, 0]
  );
  for (let j = 0; j < torsoCols; j++) {
    indices.push(pelvisCapCenter, torsoBaseIdx + j, torsoBaseIdx + j + 1);
  }

  // 2. Seamless Left & Right Sculpted Shoulders (Deltoid Dome) + Arms + Palms & 5 Fingers
  const armRings = 40;
  const armCols = 28;
  const armGridStarts: { startIdx: number; rows: number; cols: number; weldTopPole: boolean }[] = [];

  for (const side of [-1, 1] as const) {
    const sampleCap = evaluateArmCrossSection(lm, side, -0.05);
    const tCap = sampleCap.tCap;
    const armStartIdx = positions.length / 3;

    for (let i = 0; i <= armRings; i++) {
      const frac = i / armRings;
      const t = THREE.MathUtils.lerp(tCap, 1.0, frac);
      const sec = evaluateArmCrossSection(lm, side, t);
      const sw = computeArmSkinWeights(side, t);

      for (let j = 0; j <= armCols; j++) {
        const u = j / armCols;
        const theta = u * Math.PI * 2;
        const ox = Math.cos(theta) * sec.rx;
        const oz = Math.sin(theta) * sec.rz;

        const wx = sec.cx + ox * sec.cosA;
        const wy = sec.cy + ox * sec.sinA;
        const wz = sec.cz + oz;
        pushVertex(wx, wy, wz, u, frac, sw.indices, sw.weights);
      }
    }

    const armStride = armCols + 1;
    for (let i = 0; i < armRings; i++) {
      for (let j = 0; j < armCols; j++) {
        const a = armStartIdx + i * armStride + j;
        const b = armStartIdx + (i + 1) * armStride + j;
        const c = armStartIdx + (i + 1) * armStride + (j + 1);
        const d = armStartIdx + i * armStride + (j + 1);
        indices.push(a, d, b);
        indices.push(b, d, c);
      }
    }

    armGridStarts.push({ startIdx: armStartIdx, rows: armRings, cols: armCols, weldTopPole: true });

    // Detailed Palm + 5 Articulated Fingers bound to Hand bone
    const handBone = side < 0 ? BONE_INDEX.LeftHand : BONE_INDEX.RightHand;
    const foreBone = side < 0 ? BONE_INDEX.LeftForeArm : BONE_INDEX.RightForeArm;
    const wristSec = evaluateArmCrossSection(lm, side, 1.0);
    const wristX = wristSec.cx;
    const wristY = wristSec.cy;
    const wristZ = wristSec.cz;

    const addHandTube = (
      pts: [number, number, number][],
      radii: [number, number][],
      cols = 10,
      capEnd = true
    ) => {
      const startIdx = positions.length / 3;
      const ringCount = pts.length;
      for (let rIdx = 0; rIdx < ringCount; rIdx++) {
        const [px, py, pz] = pts[rIdx];
        const [rx, rz] = radii[rIdx];
        const wH = rIdx === 0 ? 0.85 : 1.0;
        const bi: [number, number, number, number] = [handBone, foreBone, 0, 0];
        const bw: [number, number, number, number] = [wH, 1 - wH, 0, 0];

        for (let c = 0; c <= cols; c++) {
          const theta = (c / cols) * Math.PI * 2;
          const x = wristX + px + Math.cos(theta) * rx;
          const y = wristY + py;
          const z = wristZ + pz + Math.sin(theta) * rz;
          pushVertex(x, y, z, c / cols, rIdx / (ringCount - 1), bi, bw);
        }
      }
      const stride = cols + 1;
      for (let rIdx = 0; rIdx < ringCount - 1; rIdx++) {
        for (let c = 0; c < cols; c++) {
          const a = startIdx + rIdx * stride + c;
          const b = startIdx + (rIdx + 1) * stride + c;
          const cc = startIdx + (rIdx + 1) * stride + (c + 1);
          const d = startIdx + rIdx * stride + (c + 1);
          indices.push(a, d, b);
          indices.push(b, d, cc);
        }
      }
      if (capEnd) {
        const tip = pts[pts.length - 1];
        const tipCenter = pushVertex(
          wristX + tip[0],
          wristY + tip[1] - 0.003,
          wristZ + tip[2],
          0.5,
          1,
          [handBone, 0, 0, 0],
          [1, 0, 0, 0]
        );
        const lastRow = startIdx + (ringCount - 1) * stride;
        for (let c = 0; c < cols; c++) {
          indices.push(tipCenter, lastRow + c, lastRow + c + 1);
        }
      }
    };

    const hl = lm.handLen;
    const hw = lm.wristR;
    // Helper to add a tiny curved anatomical fingernail oriented outward on the dorsal fingertip
    const addNailPlate = (
      cx: number,
      cy: number,
      cz: number,
      halfW: number,
      halfL: number,
      outNormalX: number,
      outNormalZ: number
    ) => {
      const baseV = nPos.length / 3;
      const uSeg = 6;
      const vSeg = 6;
      const lenN = Math.hypot(outNormalX, outNormalZ) || 1;
      const nx = outNormalX / lenN;
      const nz = outNormalZ / lenN;
      const tx = -nz;
      const tz = nx;

      for (let i = 0; i <= vSeg; i++) {
        const vt = i / vSeg;
        const lv = (vt - 0.5) * 2; // -1..1 vertically along nail
        for (let j = 0; j <= uSeg; j++) {
          const ut = j / uSeg;
          const lu = (ut - 0.5) * 2; // -1..1 across nail width
          // Oval tapered nail profile
          const oval = Math.sqrt(Math.max(0.05, 1 - lv * lv * 0.72));
          const wOff = lu * halfW * oval;
          const hOff = lv * halfL;
          const dome = Math.cos(lu * Math.PI * 0.48) * 0.0009;
          nPos.push(
            cx + tx * wOff + nx * dome,
            cy + hOff,
            cz + tz * wOff + nz * dome
          );
          nUv.push(ut, vt);
          nSI.push(handBone, 0, 0, 0);
          nSW.push(1, 0, 0, 0);
        }
      }
      const strideN = uSeg + 1;
      for (let i = 0; i < vSeg; i++) {
        for (let j = 0; j < uSeg; j++) {
          const a = baseV + i * strideN + j;
          const b = baseV + (i + 1) * strideN + j;
          const c = baseV + (i + 1) * strideN + (j + 1);
          const d = baseV + i * strideN + (j + 1);
          nIdx.push(a, b, d);
          nIdx.push(b, c, d);
        }
      }
    };

    // Sculpted Metacarpal Palm (with wrist crease taper, thenar/hypothenar arch & MCP knuckle ridge)
    addHandTube(
      [
        [0, 0.004, 0],
        [-side * hw * 0.03, -hl * 0.14, 0.002],
        [-side * hw * 0.06, -hl * 0.28, 0.005],
        [-side * hw * 0.08, -hl * 0.42, 0.007],
        [-side * hw * 0.09, -hl * 0.49, 0.007],
      ],
      [
        [hw * 1.00, hw * 0.78],
        [hw * 0.90, hw * 1.24],
        [hw * 0.84, hw * 1.52],
        [hw * 0.78, hw * 1.58], // MCP knuckle fullness
        [hw * 0.62, hw * 1.46],
      ],
      18,
      true
    );

    // Subtle Thenar (thumb-base) muscle cushion on inner front palm
    addHandTube(
      [
        [-side * hw * 0.14, -hl * 0.12, hw * 0.92],
        [-side * hw * 0.22, -hl * 0.25, hw * 1.22],
        [-side * hw * 0.20, -hl * 0.36, hw * 1.04],
      ],
      [
        [hw * 0.36, hw * 0.42],
        [hw * 0.44, hw * 0.52],
        [hw * 0.30, hw * 0.38],
      ],
      10,
      true
    );

    // 4 Articulated Tapered Fingers with realistic MCP/PIP/DIP joint swellings, natural resting curl & fingernails
    const fingerSpecs = [
      { zOff: hw * 1.12, len: hl * 0.43, r: hw * 0.285, spreadZ: 0.0045, curlMul: 0.86 }, // Index
      { zOff: hw * 0.38, len: hl * 0.49, r: hw * 0.295, spreadZ: 0.0005, curlMul: 1.00 }, // Middle
      { zOff: -hw * 0.36, len: hl * 0.45, r: hw * 0.275, spreadZ: -0.0035, curlMul: 1.16 }, // Ring
      { zOff: -hw * 1.06, len: hl * 0.35, r: hw * 0.235, spreadZ: -0.0075, curlMul: 1.32 }, // Pinky
    ];

    for (const f of fingerSpecs) {
      const curl = f.curlMul;
      const p0: [number, number, number] = [-side * hw * 0.07, -hl * 0.46, f.zOff];
      const p1: [number, number, number] = [-side * hw * (0.12 + 0.03 * curl), -hl * 0.46 - f.len * 0.38, f.zOff + f.spreadZ * 0.4];
      const p2: [number, number, number] = [-side * hw * (0.20 + 0.06 * curl), -hl * 0.46 - f.len * 0.47, f.zOff + f.spreadZ * 0.55];
      const p3: [number, number, number] = [-side * hw * (0.29 + 0.11 * curl), -hl * 0.46 - f.len * 0.78, f.zOff + f.spreadZ * 0.85];
      const p4: [number, number, number] = [-side * hw * (0.37 + 0.15 * curl), -hl * 0.46 - f.len * 0.87, f.zOff + f.spreadZ * 0.95];
      const p5: [number, number, number] = [-side * hw * (0.44 + 0.18 * curl), -hl * 0.46 - f.len, f.zOff + f.spreadZ];

      addHandTube(
        [p0, p1, p2, p3, p4, p5],
        [
          [f.r * 1.06, f.r * 1.06], // MCP base knuckle
          [f.r * 0.90, f.r * 0.90],
          [f.r * 0.95, f.r * 0.94], // PIP joint swell
          [f.r * 0.78, f.r * 0.78],
          [f.r * 0.80, f.r * 0.78], // DIP joint swell
          [f.r * 0.58, f.r * 0.52], // rounded fingertip
        ],
        12,
        true
      );

      // Glossy oval dorsal fingernail sitting cleanly on outer side of fingertip
      addNailPlate(
        wristX + p4[0] + side * f.r * 0.62,
        wristY + (p4[1] + p5[1]) * 0.5,
        wristZ + p4[2],
        f.r * 0.46,
        f.len * 0.105,
        side,
        0.12
      );
    }

    // Articulated Opposable Thumb facing forward/inward with IP joint swell & thumbnail
    const tp0: [number, number, number] = [-side * hw * 0.14, -hl * 0.18, hw * 1.18];
    const tp1: [number, number, number] = [-side * hw * 0.24, -hl * 0.31, hw * 1.62];
    const tp2: [number, number, number] = [-side * hw * 0.28, -hl * 0.37, hw * 1.78];
    const tp3: [number, number, number] = [-side * hw * 0.35, -hl * 0.50, hw * 2.02];

    addHandTube(
      [tp0, tp1, tp2, tp3],
      [
        [hw * 0.41, hw * 0.40],
        [hw * 0.34, hw * 0.34],
        [hw * 0.36, hw * 0.35], // thumb IP joint swell
        [hw * 0.24, hw * 0.22],
      ],
      12,
      true
    );

    addNailPlate(
      wristX + tp3[0] + side * hw * 0.14,
      wristY + (tp2[1] + tp3[1]) * 0.5,
      wristZ + tp3[2] + hw * 0.14,
      hw * 0.17,
      hl * 0.055,
      side * 0.55,
      0.84
    );
  }

  // 3. Seamless Left & Right Sculpted Legs (Hip -> Thigh -> Patella Knee -> Gastrocnemius Calf -> Malleolus Ankle)
  const totalLegLen = lm.thighLen + lm.calfLen;
  const legRings = 44;
  const legCols = 32;
  const legGridStarts: { startIdx: number; rows: number; cols: number }[] = [];

  for (const side of [-1, 1] as const) {
    const hx = side * lm.hipOffsetX;
    const hy = lm.hipY;
    const legStartIdx = positions.length / 3;

    for (let i = 0; i <= legRings; i++) {
      const t = THREE.MathUtils.lerp(-0.04, 1.0, i / legRings);
      const y = hy - t * totalLegLen;

      let r = lm.thighR;
      let oz = 0;
      if (t < 0.505) {
        const u = THREE.MathUtils.clamp(t / 0.505, 0, 1);
        // Subtle natural quadriceps fullness tapering cleanly into knee
        const quadCurve = Math.sin(u * Math.PI) * lm.thighR * 0.05;
        r = THREE.MathUtils.lerp(lm.thighR * 1.04, lm.kneeR, Math.pow(u, 0.88)) + quadCurve;
      } else {
        const u = (t - 0.505) / 0.495;
        const calfCurve = Math.sin(Math.pow(u, 0.72) * Math.PI) * lm.calfR * 0.28;
        r = THREE.MathUtils.lerp(lm.kneeR, lm.ankleR, u) + calfCurve;
        oz = -Math.sin(Math.pow(u, 0.75) * Math.PI) * 0.012;
      }

      const sw = computeLegSkinWeights(side, t);
      const kneeMask = Math.exp(-Math.pow((t - 0.505) / 0.045, 2));
      const ankleBoneMask = Math.exp(-Math.pow((t - 0.96) / 0.032, 2));

      for (let j = 0; j <= legCols; j++) {
        const u = j / legCols;
        const theta = u * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        // Subtle patella (kneecap) forward plane & malleolus (ankle bone) side contour
        const patella = sinT > 0.35 ? kneeMask * Math.pow(sinT, 2.0) * 0.004 : 0;
        const malleolus = Math.abs(cosT) > 0.6 ? ankleBoneMask * Math.pow(Math.abs(cosT), 2.5) * 0.003 : 0;
        const x = hx + cosT * (r + malleolus);
        const z = oz + sinT * r * 1.03 + patella;
        pushVertex(x, y, z, u, i / legRings, sw.indices, sw.weights);
      }
    }

    const legStride = legCols + 1;
    for (let i = 0; i < legRings; i++) {
      for (let j = 0; j < legCols; j++) {
        const a = legStartIdx + i * legStride + j;
        const b = legStartIdx + (i + 1) * legStride + j;
        const c = legStartIdx + (i + 1) * legStride + (j + 1);
        const d = legStartIdx + i * legStride + (j + 1);
        indices.push(a, d, b);
        indices.push(b, d, c);
      }
    }
    legGridStarts.push({ startIdx: legStartIdx, rows: legRings, cols: legCols });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Weld wrap seam normals across torso, arms (including top deltoid poles), and legs
  weldWrapNormals(geo, torsoBaseIdx, torsoRows, torsoCols);
  for (const ag of armGridStarts) {
    weldWrapNormals(geo, ag.startIdx, ag.rows, ag.cols, ag.weldTopPole, false);
  }
  for (const lg of legGridStarts) {
    weldWrapNormals(geo, lg.startIdx, lg.rows, lg.cols);
  }

  const bodyMesh = new THREE.SkinnedMesh(geo, skinMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyMesh.frustumCulled = false;
  bodyMesh.bind(skeleton);

  const nailGeo = new THREE.BufferGeometry();
  nailGeo.setAttribute('position', new THREE.Float32BufferAttribute(nPos, 3));
  nailGeo.setAttribute('uv', new THREE.Float32BufferAttribute(nUv, 2));
  nailGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(nSI, 4));
  nailGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(nSW, 4));
  nailGeo.setIndex(nIdx);
  nailGeo.computeVertexNormals();

  const nailMesh = new THREE.SkinnedMesh(nailGeo, nailMat);
  nailMesh.frustumCulled = false;
  nailMesh.bind(skeleton);

  return { bodyMesh, nailMesh };
}

/**
 * Builds distinct, anatomically grounded footwear (Casual Sneakers, Formal Oxford Shoes,
 * Leather Loafers, Peshawari Chappal, Traditional Khussa, Heels)
 * bound directly to LeftFoot / RightFoot bones with soles flush at y = 0.
 * Zero boxy primitives: every upper, sole, heel, strap, and piping hugs curved anatomical contours.
 */
export function buildFootwearSkinnedMeshes(
  lm: AvatarLandmarks,
  skeleton: THREE.Skeleton,
  shoeColorHex = '#14171f',
  style: FootwearStyle | 'heels' = 'oxford',
  footSkinMat?: THREE.Material,
  opts?: { soleColorHex?: string; accentColorHex?: string }
): {
  meshes: THREE.Object3D[];
  materials: THREE.Material[];
  geometries: THREE.BufferGeometry[];
  cleanup: () => void;
} {
  const isSneaker = style === 'sneakers';
  const isOxford = style === 'oxford';
  const isLoafer = style === 'loafers';
  const isChappal = style === 'peshawari-chappal';
  const isKhussa = style === 'khussa';
  const isHeels = style === 'heels';

  const leatherMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(shoeColorHex),
    roughness: isSneaker ? 0.58 : isChappal || isLoafer ? 0.40 : isKhussa ? 0.34 : 0.24,
    metalness: isSneaker ? 0.02 : isKhussa ? 0.08 : 0.06,
    clearcoat: isSneaker ? 0.05 : isLoafer || isChappal ? 0.18 : isOxford ? 0.38 : 0.22,
    clearcoatRoughness: 0.22,
  });
  const soleHex =
    opts?.soleColorHex && /^#[0-9a-f]{6}$/i.test(opts.soleColorHex)
      ? opts.soleColorHex
      : isSneaker
      ? '#f1f5f9'
      : isChappal
      ? '#3b2416'
      : '#1b1614';
  const soleMat = createTrimMaterial(soleHex, false);
  const accentHex =
    opts?.accentColorHex && /^#[0-9a-f]{6}$/i.test(opts.accentColorHex)
      ? opts.accentColorHex
      : isChappal
      ? '#c8a858'
      : isKhussa
      ? '#d4af37'
      : isSneaker
      ? '#f8fafc'
      : '#' + new THREE.Color(shoeColorHex).multiplyScalar(0.55).getHexString();
  const accentMat = createTrimMaterial(accentHex, isChappal || isKhussa);
  const sockMat = createTrimMaterial('#181b22', false);
  const ownedMaterials: THREE.Material[] = [leatherMat, soleMat, accentMat, sockMat];

  let skinFallbackMat: THREE.Material | null = footSkinMat || null;
  if ((isChappal || isLoafer || isKhussa) && !skinFallbackMat) {
    skinFallbackMat = createHumanSkinMaterial('#d8a987', lm.gender, false);
    ownedMaterials.push(skinFallbackMat);
  }

  const meshes: THREE.Object3D[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const boneChildren: THREE.Object3D[] = [];

  const attachToBone = (boneObj: THREE.Bone, child: THREE.Object3D) => {
    boneObj.add(child);
    boneChildren.push(child);
  };

  const hScale = lm.totalHeight / 1.75;
  const footLen = (lm.gender === 'male' ? 0.246 : 0.222) * hScale;
  const footW = lm.ankleR * 1.15;

  const soleDepth = isSneaker ? 0.0125 : isChappal ? 0.007 : isKhussa ? 0.0052 : 0.0065;
  const soleBevel = isSneaker ? 0.0025 : 0.0018;
  const soleTotalH = soleDepth + soleBevel * 2; // Strictly <= 0.018 across all styles

  const zHeel = -footLen * 0.285;
  const maxForwardLen = isKhussa
    ? footLen * 0.72
    : isOxford || isLoafer
    ? footLen * 0.68
    : footLen * 0.65;

  // Build smooth beveled leather/rubber ribbon along a 3D curve with outward surface normals
  const buildCurveRibbon = (
    curvePoints: THREE.Vector3[],
    curveNormals: THREE.Vector3[],
    width: number,
    thickness: number,
    segs = 28
  ): THREE.BufferGeometry => {
    const pCurve = new THREE.CatmullRomCurve3(curvePoints);
    const nCurve = new THREE.CatmullRomCurve3(curveNormals);

    const ringSegs = 10;
    const rPos: number[] = [];
    const rUv: number[] = [];
    const rIdx: number[] = [];

    const pTmp = new THREE.Vector3();
    const nTmp = new THREE.Vector3();
    const tTmp = new THREE.Vector3();
    const bTmp = new THREE.Vector3();

    for (let i = 0; i <= segs; i++) {
      const s = i / segs;
      pCurve.getPointAt(s, pTmp);
      nCurve.getPointAt(s, nTmp).normalize();
      pCurve.getTangentAt(s, tTmp).normalize();
      bTmp.crossVectors(tTmp, nTmp);
      if (bTmp.lengthSq() < 1e-8) bTmp.set(0, 0, 1);
      bTmp.normalize();

      // Gentle end-taper for smooth tucked terminations
      const endTaper =
        s < 0.06 ? THREE.MathUtils.lerp(0.65, 1, s / 0.06) : s > 0.94 ? THREE.MathUtils.lerp(1, 0.65, (s - 0.94) / 0.06) : 1;
      const halfW = width * 0.5;
      const halfT = thickness * 0.5 * endTaper;

      for (let j = 0; j <= ringSegs; j++) {
        const phi = (j / ringSegs) * Math.PI * 2;
        const c = Math.cos(phi);
        const sn = Math.sin(phi);
        // Pill-like rounded cross-section: flat inner hug (-0.15*halfT), softly domed outer face (+halfT)
        const nOffset = sn >= 0 ? sn * halfT : sn * halfT * 0.35;
        const bOffset = c * halfW;
        rPos.push(
          pTmp.x + bTmp.x * bOffset + nTmp.x * nOffset,
          pTmp.y + bTmp.y * bOffset + nTmp.y * nOffset,
          pTmp.z + bTmp.z * bOffset + nTmp.z * nOffset
        );
        rUv.push(s, j / ringSegs);
      }
    }

    const rStride = ringSegs + 1;
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < ringSegs; j++) {
        const a = i * rStride + j;
        const b = (i + 1) * rStride + j;
        const c = (i + 1) * rStride + (j + 1);
        const d = i * rStride + (j + 1);
        rIdx.push(a, b, d);
        rIdx.push(b, c, d);
      }
    }

    // Smooth end caps
    const startCap = rPos.length / 3;
    pCurve.getPointAt(0, pTmp);
    rPos.push(pTmp.x, pTmp.y, pTmp.z);
    rUv.push(0, 0.5);
    for (let j = 0; j < ringSegs; j++) {
      rIdx.push(startCap, j + 1, j);
    }

    const endCap = rPos.length / 3;
    pCurve.getPointAt(1, pTmp);
    rPos.push(pTmp.x, pTmp.y, pTmp.z);
    rUv.push(1, 0.5);
    const lastRow = segs * rStride;
    for (let j = 0; j < ringSegs; j++) {
      rIdx.push(endCap, lastRow + j, lastRow + j + 1);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(rUv, 2));
    g.setIndex(rIdx);
    g.computeVertexNormals();
    weldWrapNormals(g, 0, segs, ringSegs);
    return g;
  };

  for (const side of [-1, 1] as const) {
    const footBone = side < 0 ? BONE_INDEX.LeftFoot : BONE_INDEX.RightFoot;
    const bone = skeleton.bones[footBone];
    const cx = side * lm.hipOffsetX;

    // Parametric anatomical foot/shoe evaluator in world bind coordinates
    const evalFootCrossSection = (t: number) => {
      const z = THREE.MathUtils.lerp(zHeel, maxForwardLen, t);

      // Smooth rounded heel cup dome (t: 0..0.14) and tapered almond/athletic toe dome (t: 0.72..1)
      let env = 1.0;
      if (t < 0.14) {
        env = Math.pow(Math.sin((t / 0.14) * Math.PI * 0.5), 0.72);
      } else if (t > 0.72) {
        const uToe = (t - 0.72) / 0.28;
        const toeExp = isKhussa ? 0.90 : isOxford || isLoafer ? 0.78 : isSneaker ? 0.58 : 0.68;
        env = Math.pow(Math.cos(uToe * Math.PI * 0.5), toeExp);
      }

      // Base half-width along heel -> arch waist -> forefoot ball
      let wBase = footW * 0.86;
      if (t < 0.34) {
        wBase = THREE.MathUtils.lerp(footW * 0.80, footW * (isSneaker ? 0.96 : 0.86), t / 0.34);
      } else if (t < 0.66) {
        const uMid = (t - 0.34) / 0.32;
        wBase = THREE.MathUtils.lerp(
          footW * (isSneaker ? 0.96 : 0.86),
          footW * (isSneaker ? 1.13 : isChappal ? 1.05 : 1.03),
          Math.sin(uMid * Math.PI * 0.5)
        );
      } else {
        wBase = footW * (isSneaker ? 1.13 : isChappal ? 1.05 : 1.03);
      }
      const w = wBase * env;

      // Subtle anatomical medial/lateral asymmetry (big-toe side slightly fuller inward)
      const asymX = -side * footW * 0.048 * Math.sin(Math.PI * Math.pow(t, 1.15));

      // Grounded sole base + gentle arch + toe spring (or traditional upturned Khussa nok)
      const baseContactY = soleTotalH * 0.78;
      const archLift =
        isSneaker || t < 0.22 || t > 0.54
          ? 0
          : Math.sin(((t - 0.22) / 0.32) * Math.PI) * 0.0025;
      const toeSpring =
        t > 0.74
          ? isKhussa
            ? Math.pow((t - 0.74) / 0.26, 1.85) * 0.032
            : Math.pow((t - 0.74) / 0.26, 1.7) * 0.0045
          : 0;
      const soleBase = baseContactY + archLift + toeSpring;

      // Sculpted dorsal height hTop (smooth rounded heel counter -> instep -> sleek vamp -> toe tip)
      const collarPeak = lm.ankleY * (isSneaker ? 0.78 : isOxford ? 0.66 : 0.52);
      const instepPeak = lm.ankleY * (isSneaker ? 0.68 : isOxford ? 0.60 : isLoafer ? 0.52 : 0.48);
      const ballTop = isSneaker ? 0.034 : isChappal ? 0.028 : 0.029;
      const tipHeight = isSneaker ? 0.012 : 0.007;

      let hTarget = collarPeak;
      if (t < 0.24) {
        hTarget = THREE.MathUtils.lerp(collarPeak * 0.82, collarPeak, t / 0.24);
      } else if (t < 0.42) {
        hTarget = THREE.MathUtils.lerp(collarPeak, instepPeak, (t - 0.24) / 0.18);
      } else if (t < 0.72) {
        hTarget = THREE.MathUtils.lerp(instepPeak, ballTop, THREE.MathUtils.smoothstep(t, 0.42, 0.72));
      } else {
        hTarget = THREE.MathUtils.lerp(ballTop, soleBase + tipHeight, (t - 0.72) / 0.28);
      }

      const hTop = THREE.MathUtils.lerp(soleBase + 0.008, Math.max(soleBase + 0.008, hTarget), env);
      return { z, w, wBase, asymX, soleBase, hTop, env };
    };

    const evalFootWorldPoint = (t: number, theta: number) => {
      const sec = evalFootCrossSection(t);
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const sideSlope =
        sinT >= 0 ? 1 - 0.14 * Math.pow(sinT, 1.8) : 1 - 0.05 * Math.pow(-sinT, 1.4);
      const x = cx + sec.asymX + cosT * sec.w * sideSlope;
      const midY = sec.soleBase + (sec.hTop - sec.soleBase) * 0.34;
      const y =
        sinT >= 0
          ? THREE.MathUtils.lerp(midY, sec.hTop, Math.pow(sinT, 0.92))
          : THREE.MathUtils.lerp(midY, sec.soleBase, Math.pow(-sinT, 0.72));
      return new THREE.Vector3(x, y, sec.z);
    };

    const evalFootBoneSurfaceAndNormal = (t: number, theta: number, outwardOffset = 0) => {
      const p = evalFootWorldPoint(t, theta);
      const epsT = 0.008;
      const epsTh = 0.04;
      const pT = evalFootWorldPoint(THREE.MathUtils.clamp(t + epsT, 0.01, 0.99), theta);
      const pTh = evalFootWorldPoint(t, theta + epsTh);
      const dTheta = pTh.sub(p);
      const dT = pT.sub(p);
      const n = new THREE.Vector3().crossVectors(dTheta, dT);
      if (n.lengthSq() < 1e-10) {
        n.set(Math.cos(theta), Math.sin(theta), 0);
      }
      n.normalize();
      // Ensure outward radial/dorsal orientation
      const radialCheck = new THREE.Vector3(Math.cos(theta), Math.sin(theta), 0);
      if (n.dot(radialCheck) < 0) n.negate();

      const localPt = new THREE.Vector3(
        p.x - cx + n.x * outwardOffset,
        p.y - lm.ankleY + n.y * outwardOffset,
        p.z + n.z * outwardOffset
      );
      return { point: localPt, normal: n };
    };

    // 1. Sculpted Upper Loft (Smooth Pole-Capped Heel & Almond/Athletic Toe, Welded Seam Normals)
    const rings = 28;
    const cols = 28;
    const pos: number[] = [];
    const uv: number[] = [];
    const si: number[] = [];
    const sw: number[] = [];
    const idx: number[] = [];

    for (let i = 0; i <= rings; i++) {
      const t = i / rings;
      for (let j = 0; j <= cols; j++) {
        const u = j / cols;
        const theta = u * Math.PI * 2;
        const p = evalFootWorldPoint(t, theta);
        pos.push(p.x, p.y, p.z);
        uv.push(u, t);
        si.push(footBone, 0, 0, 0);
        sw.push(1, 0, 0, 0);
      }
    }

    const stride = cols + 1;
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < cols; j++) {
        const a = i * stride + j;
        const b = (i + 1) * stride + j;
        const c = (i + 1) * stride + (j + 1);
        const d = i * stride + (j + 1);
        idx.push(a, d, b);
        idx.push(b, d, c);
      }
    }

    const upperGeo = new THREE.BufferGeometry();
    upperGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    upperGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    upperGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    upperGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    upperGeo.setIndex(idx);
    upperGeo.computeVertexNormals();
    weldWrapNormals(upperGeo, 0, rings, cols, true, true);
    geometries.push(upperGeo);

    const upperSkinned = new THREE.SkinnedMesh(
      upperGeo,
      isChappal && skinFallbackMat ? skinFallbackMat : leatherMat
    );
    upperSkinned.castShadow = true;
    upperSkinned.receiveShadow = true;
    upperSkinned.frustumCulled = false;
    upperSkinned.bind(skeleton);
    meshes.push(upperSkinned);

    // Seamless Ankle / Sock Bridge inside the shoe collar so there is zero gap beneath trouser cuffs
    const ankleH = lm.ankleY * 0.78;
    const ankleGeo = new THREE.CylinderGeometry(
      lm.ankleR * 0.94,
      lm.ankleR * 0.84,
      ankleH,
      20,
      2,
      false
    );
    geometries.push(ankleGeo);
    const ankleBridgeMat =
      (isChappal || isLoafer || isKhussa) && skinFallbackMat ? skinFallbackMat : sockMat;
    const ankleBridge = new THREE.Mesh(ankleGeo, ankleBridgeMat);
    ankleBridge.position.set(0, -lm.ankleY * 0.34, 0);
    ankleBridge.castShadow = true;
    ankleBridge.receiveShadow = true;
    attachToBone(bone, ankleBridge);

    // 2. Sculpted Contoured Outsole grounded flush at y = 0 (tracks exact asymmetric foot outline)
    const soleShape = new THREE.Shape();
    const weltPad = isSneaker ? 0.0026 : 0.0012;
    const outlineSamples = 24;
    const rightSidePts: THREE.Vector2[] = [];
    const leftSidePts: THREE.Vector2[] = [];

    for (let k = 0; k <= outlineSamples; k++) {
      const t = 0.015 + (k / outlineSamples) * 0.97;
      const sec = evalFootCrossSection(t);
      const localAx = sec.asymX;
      const halfW = sec.w + weltPad * sec.env;
      rightSidePts.push(new THREE.Vector2(localAx + halfW, sec.z));
      leftSidePts.push(new THREE.Vector2(localAx - halfW, sec.z));
    }

    const backSec = evalFootCrossSection(0.0);
    soleShape.moveTo(backSec.asymX, zHeel - weltPad * 0.4);
    for (const pt of rightSidePts) soleShape.lineTo(pt.x, pt.y);
    const tipSec = evalFootCrossSection(1.0);
    soleShape.lineTo(tipSec.asymX, maxForwardLen + weltPad * 0.5);
    for (let k = leftSidePts.length - 1; k >= 0; k--) {
      soleShape.lineTo(leftSidePts[k].x, leftSidePts[k].y);
    }
    soleShape.closePath();

    const soleGeo = new THREE.ExtrudeGeometry(soleShape, {
      depth: soleDepth,
      bevelEnabled: true,
      bevelThickness: soleBevel,
      bevelSize: 0.0016,
      bevelSegments: 2,
      curveSegments: 16,
    });
    soleGeo.rotateX(Math.PI / 2);
    geometries.push(soleGeo);

    const soleMesh = new THREE.Mesh(soleGeo, soleMat);
    soleMesh.position.set(0, -lm.ankleY + soleDepth + soleBevel, 0);
    soleMesh.castShadow = true;
    soleMesh.receiveShadow = true;
    attachToBone(bone, soleMesh);

    // Helper: smooth sculpted rounded stacked heel for Dress Shoes / Loafers / Chappal
    const addSculptedRoundedHeel = (heelThickness: number) => {
      const heelShape = new THREE.Shape();
      const heelSamples = 12;
      const rHeelPts: THREE.Vector2[] = [];
      const lHeelPts: THREE.Vector2[] = [];
      for (let k = 0; k <= heelSamples; k++) {
        const t = 0.015 + (k / heelSamples) * 0.285;
        const sec = evalFootCrossSection(t);
        const halfW = sec.w + 0.0018 * sec.env;
        rHeelPts.push(new THREE.Vector2(sec.asymX + halfW, sec.z));
        lHeelPts.push(new THREE.Vector2(sec.asymX - halfW, sec.z));
      }
      heelShape.moveTo(backSec.asymX, zHeel - 0.0012);
      for (const pt of rHeelPts) heelShape.lineTo(pt.x, pt.y);
      const breastSec = evalFootCrossSection(0.30);
      heelShape.quadraticCurveTo(
        breastSec.asymX,
        breastSec.z - 0.012,
        lHeelPts[lHeelPts.length - 1].x,
        lHeelPts[lHeelPts.length - 1].y
      );
      for (let k = lHeelPts.length - 1; k >= 0; k--) {
        heelShape.lineTo(lHeelPts[k].x, lHeelPts[k].y);
      }
      heelShape.closePath();

      const hBevel = 0.0014;
      const heelGeo = new THREE.ExtrudeGeometry(heelShape, {
        depth: heelThickness,
        bevelEnabled: true,
        bevelThickness: hBevel,
        bevelSize: 0.001,
        bevelSegments: 2,
      });
      heelGeo.rotateX(Math.PI / 2);
      geometries.push(heelGeo);
      const heelMesh = new THREE.Mesh(heelGeo, soleMat);
      heelMesh.position.set(0, -lm.ankleY + heelThickness + hBevel, 0);
      heelMesh.castShadow = true;
      heelMesh.receiveShadow = true;
      attachToBone(bone, heelMesh);
    };

    // Helper: add a surface-hugging curved ribbon across parametric (t, theta) samples
    const addSurfaceStrap = (
      sampleCount: number,
      tFn: (s: number) => number,
      thetaFn: (s: number) => number,
      width: number,
      thickness: number,
      outwardOffset: number,
      mat: THREE.Material
    ) => {
      const pts: THREE.Vector3[] = [];
      const nrms: THREE.Vector3[] = [];
      for (let k = 0; k <= sampleCount; k++) {
        const s = k / sampleCount;
        const { point, normal } = evalFootBoneSurfaceAndNormal(tFn(s), thetaFn(s), outwardOffset);
        pts.push(point);
        nrms.push(normal);
      }
      const g = buildCurveRibbon(pts, nrms, width, thickness, 26);
      geometries.push(g);
      const m = new THREE.Mesh(g, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      attachToBone(bone, m);
    };

    // Helper: add a smooth surface-hugging piping / lace / welt tube
    const addSurfaceTube = (
      sampleCount: number,
      tFn: (s: number) => number,
      thetaFn: (s: number) => number,
      radius: number,
      outwardOffset: number,
      mat: THREE.Material,
      closed = false
    ) => {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= sampleCount; k++) {
        const s = k / sampleCount;
        pts.push(evalFootBoneSurfaceAndNormal(tFn(s), thetaFn(s), outwardOffset).point);
      }
      const curve = new THREE.CatmullRomCurve3(pts, closed);
      const g = new THREE.TubeGeometry(curve, 24, radius, 8, closed);
      geometries.push(g);
      const m = new THREE.Mesh(g, mat);
      m.castShadow = true;
      attachToBone(bone, m);
    };

    // 3. Style-specific smooth curved 3D details (ZERO BoxGeometry cubes)
    if (isChappal) {
      addSculptedRoundedHeel(0.010);

      // Crossed twin curved Peshawari instep straps hugging the bare foot cleanly
      addSurfaceStrap(
        14,
        (s) => THREE.MathUtils.lerp(0.32, 0.57, s),
        (s) => THREE.MathUtils.lerp(0.04 * Math.PI, 0.96 * Math.PI, s),
        0.020 * hScale,
        0.0046,
        0.0018,
        leatherMat
      );
      addSurfaceStrap(
        14,
        (s) => THREE.MathUtils.lerp(0.57, 0.32, s),
        (s) => THREE.MathUtils.lerp(0.04 * Math.PI, 0.96 * Math.PI, s),
        0.020 * hScale,
        0.0046,
        0.0036,
        leatherMat
      );

      // Smooth curved forefoot toe-cap strap hugging the toes seamlessly
      addSurfaceStrap(
        14,
        (s) => 0.66 + Math.sin(s * Math.PI) * 0.11,
        (s) => THREE.MathUtils.lerp(0.04 * Math.PI, 0.96 * Math.PI, s),
        0.024 * hScale,
        0.0048,
        0.0020,
        leatherMat
      );

      // Slim contoured heel strap hugging the exact heel cup curve
      const heelPts: THREE.Vector3[] = [];
      const heelNrms: THREE.Vector3[] = [];
      let bucklePos = new THREE.Vector3();
      for (let k = 0; k <= 20; k++) {
        const u = -1 + (k / 20) * 2;
        const tHeel = 0.05 + 0.21 * (u * u);
        const sec = evalFootCrossSection(tHeel);
        const sx = Math.sin(u * Math.PI * 0.5);
        const cz = Math.cos(u * Math.PI * 0.5);
        const hx = sec.asymX + sx * sec.w * 0.96;
        const hz = sec.z - cz * 0.002;
        const hy =
          -lm.ankleY +
          THREE.MathUtils.lerp(
            sec.soleBase + (sec.hTop - sec.soleBase) * 0.48,
            sec.hTop * 0.78,
            Math.abs(u)
          );
        const pt = new THREE.Vector3(hx, hy, hz);
        heelPts.push(pt);
        heelNrms.push(new THREE.Vector3(sx, 0.14, -cz).normalize());
        if ((side > 0 && k === 18) || (side < 0 && k === 2)) {
          bucklePos = pt.clone();
        }
      }
      const heelStrapGeo = buildCurveRibbon(heelPts, heelNrms, 0.012 * hScale, 0.0044, 24);
      geometries.push(heelStrapGeo);
      const heelStrap = new THREE.Mesh(heelStrapGeo, leatherMat);
      heelStrap.castShadow = true;
      attachToBone(bone, heelStrap);

      // Tiny flat brushed-brass oval buckle flush against the lateral heel strap
      const buckleGeo = new THREE.TorusGeometry(0.0050, 0.0014, 8, 18);
      geometries.push(buckleGeo);
      const buckle = new THREE.Mesh(buckleGeo, accentMat);
      buckle.position.set(bucklePos.x + side * 0.0022, bucklePos.y, bucklePos.z);
      buckle.rotation.y = Math.PI / 2;
      buckle.scale.set(1.15, 0.85, 0.55);
      attachToBone(bone, buckle);
    } else if (isSneaker) {
      // Smooth curved padded sneaker tongue hugging the instep
      addSurfaceStrap(
        12,
        (s) => THREE.MathUtils.lerp(0.56, 0.24, s),
        () => Math.PI * 0.5,
        footW * 0.72,
        0.0065,
        0.0025,
        leatherMat
      );

      // Padded ankle collar rim hugging the heel & side quarters around the tongue
      const collarPts: THREE.Vector3[] = [];
      for (let k = 0; k <= 22; k++) {
        const u = -1 + (k / 22) * 2;
        const tCol = 0.08 + 0.26 * (u * u);
        const sec = evalFootCrossSection(tCol);
        const sx = Math.sin(u * Math.PI * 0.5);
        const cxCol = sec.asymX + sx * Math.min(sec.w * 0.88, lm.ankleR * 1.06);
        const cyCol = -lm.ankleY + sec.hTop - 0.002;
        collarPts.push(new THREE.Vector3(cxCol, cyCol, sec.z));
      }
      const collarCurve = new THREE.CatmullRomCurve3(collarPts, false);
      const collarGeo = new THREE.TubeGeometry(collarCurve, 26, 0.0046, 8, false);
      geometries.push(collarGeo);
      const collarMesh = new THREE.Mesh(collarGeo, accentMat);
      collarMesh.castShadow = true;
      attachToBone(bone, collarMesh);

      // 4 crisp curved white athletic lace cords hugging the vamp surface
      for (let bIdx = 0; bIdx < 4; bIdx++) {
        const tLace = 0.37 + bIdx * 0.06;
        addSurfaceTube(
          10,
          () => tLace,
          (s) => THREE.MathUtils.lerp(0.27 * Math.PI, 0.73 * Math.PI, s),
          0.0021,
          0.0055,
          accentMat
        );
      }
    } else if (isLoafer) {
      addSculptedRoundedHeel(0.012);

      // Classic curved penny-loafer vamp strap hugging the upper seamlessly
      addSurfaceStrap(
        14,
        () => 0.44,
        (s) => THREE.MathUtils.lerp(0.06 * Math.PI, 0.94 * Math.PI, s),
        0.022 * hScale,
        0.0038,
        0.0014,
        leatherMat
      );

      // Smooth curved moccasin apron U-seam hugging the fore-vamp
      addSurfaceTube(
        18,
        (s) => 0.47 + Math.sin(s * Math.PI) * 0.31,
        (s) => THREE.MathUtils.lerp(0.22 * Math.PI, 0.78 * Math.PI, s),
        0.0022,
        0.0012,
        accentMat
      );
    } else if (isKhussa) {
      // Delicate gold zari piping hugging the low curved khussa heel & side collar rim
      const khussaCollarPts: THREE.Vector3[] = [];
      for (let k = 0; k <= 22; k++) {
        const u = -1 + (k / 22) * 2;
        const tCol = 0.07 + 0.32 * (u * u);
        const sec = evalFootCrossSection(tCol);
        const sx = Math.sin(u * Math.PI * 0.5);
        const kx = sec.asymX + sx * sec.w * 0.86;
        const ky = -lm.ankleY + sec.hTop - 0.001;
        khussaCollarPts.push(new THREE.Vector3(kx, ky, sec.z));
      }
      const zariCollarGeo = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(khussaCollarPts, false),
        24,
        0.0021,
        8,
        false
      );
      geometries.push(zariCollarGeo);
      const zariCollar = new THREE.Mesh(zariCollarGeo, accentMat);
      zariCollar.castShadow = true;
      attachToBone(bone, zariCollar);

      // Subtle curved center zari embroidery arc hugging the vamp up onto the upturned nok
      addSurfaceTube(
        16,
        (s) => THREE.MathUtils.lerp(0.45, 0.93, s),
        () => Math.PI * 0.5,
        0.0019,
        0.0012,
        accentMat
      );
      addSurfaceTube(
        12,
        (s) => 0.54 + Math.sin(s * Math.PI) * 0.08,
        (s) => THREE.MathUtils.lerp(0.28 * Math.PI, 0.72 * Math.PI, s),
        0.0018,
        0.0012,
        accentMat
      );
    } else if (isOxford) {
      addSculptedRoundedHeel(0.013);

      // Sleek curved Oxford vamp/lace bridge hugging the instep
      addSurfaceStrap(
        12,
        (s) => THREE.MathUtils.lerp(0.55, 0.34, s),
        () => Math.PI * 0.5,
        footW * 0.58,
        0.0036,
        0.0014,
        leatherMat
      );

      // 3 subtle curved dress lace cords flush on the bridge
      for (let bIdx = 0; bIdx < 3; bIdx++) {
        const tLace = 0.38 + bIdx * 0.055;
        addSurfaceTube(
          10,
          () => tLace,
          (s) => THREE.MathUtils.lerp(0.32 * Math.PI, 0.68 * Math.PI, s),
          0.0016,
          0.0036,
          accentMat
        );
      }

      // Crisp curved almond toe-cap welt arc hugging the toe cleanly
      addSurfaceTube(
        14,
        (s) => 0.72 + Math.sin(s * Math.PI) * 0.025,
        (s) => THREE.MathUtils.lerp(0.06 * Math.PI, 0.94 * Math.PI, s),
        0.0016,
        0.0010,
        accentMat
      );
    } else if (isHeels) {
      const heelBlockGeo = new THREE.CylinderGeometry(footW * 0.26, footW * 0.16, 0.032, 16);
      geometries.push(heelBlockGeo);
      const heelBlock = new THREE.Mesh(heelBlockGeo, leatherMat);
      heelBlock.position.set(0, -lm.ankleY + 0.016, -footLen * 0.21);
      attachToBone(bone, heelBlock);
    }
  }

  return {
    meshes,
    materials: ownedMaterials,
    geometries,
    cleanup: () => {
      boneChildren.forEach((child) => {
        child.parent?.remove(child);
      });
    },
  };
}

/**
 * Builds a single, continuous, high-resolution faceless studio mannequin head (ZERO horizontal rings,
 * ZERO vertical seams, ZERO facial features) with distinct Male vs Female oval cranium, jawline, and chin proportions.
 */
function buildFacelessMannequinHead(
  lm: AvatarLandmarks,
  headSkinMat: THREE.MeshPhysicalMaterial
): { group: THREE.Group; geometries: THREE.BufferGeometry[]; materials: THREE.Material[] } {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const isMale = lm.gender === 'male';
  const h = lm.headHeight;
  // Anatomically proportioned adult Male vs Female mannequin skull dimensions
  const headW = h * (isMale ? 0.356 : 0.328);
  const headD = h * (isMale ? 0.438 : 0.406);

  const vSegs = 64;
  const uSegs = 72;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (let i = 0; i <= vSegs; i++) {
    const v = i / vSegs;
    // True polar ovoid parameterization: C-infinity smooth poles at chin (v=0) and crown (v=1)
    const phi = v * Math.PI;
    const yFrac = 0.5 * (1 - Math.cos(phi));
    const y = yFrac * h;
    const rPole = Math.sin(phi);

    // Smooth single-formula horizontal oval shaping (zero piecewise cutoffs or ring ledges)
    const jawTaper = THREE.MathUtils.lerp(
      isMale ? 0.82 : 0.70,
      1.0,
      THREE.MathUtils.smoothstep(yFrac, 0.04, 0.56)
    );
    const cranialSwell = 1.0 + 0.085 * Math.exp(-Math.pow((yFrac - 0.62) / 0.27, 2));
    const depthProfile = THREE.MathUtils.lerp(
      0.90,
      1.04,
      THREE.MathUtils.smoothstep(yFrac, 0.08, 0.58)
    );

    const ringRx = headW * rPole * jawTaper * cranialSwell;
    const ringRz = headD * rPole * depthProfile;

    // Gentle cranial occipital backward offset at mid-upper skull & subtle chin forward projection
    const centerZ =
      h *
      (-0.048 * Math.exp(-Math.pow((yFrac - 0.56) / 0.28, 2)) +
        0.024 * Math.exp(-Math.pow((yFrac - 0.14) / 0.16, 2)));

    for (let j = 0; j <= uSegs; j++) {
      const u = j / uSegs;
      const theta = (u - 0.25) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Sculpted jawline fullness (athletic angular Male vs delicate oval Female)
      const jawMask = Math.exp(-Math.pow((yFrac - 0.24) / 0.12, 2));
      const cheekMask = Math.exp(-Math.pow((yFrac - 0.45) / 0.13, 2));
      const sideSin = Math.max(0, 1 - Math.abs(sinT));
      const jawSquare = isMale
        ? 1.0 + 0.062 * jawMask * Math.pow(Math.abs(cosT), 1.35) * Math.max(0, sinT + 0.35)
        : 1.0 - 0.032 * jawMask * sideSin;

      const x = ringRx * jawSquare * cosT;
      let z = centerZ + ringRz * sinT;

      // Subtle high-end fashion showroom mannequin facial planes (brow ridge, gentle eye sockets, sculpted nose bridge, soft lip hint)
      const frontFacing = Math.max(0, sinT);
      if (frontFacing > 0.02) {
        const frontSmooth = Math.pow(frontFacing, 1.5);
        // Sculpted cheekbones & soft chin curve
        z += h * (isMale ? 0.02 : 0.015) * cheekMask * frontSmooth * rPole;

        // Subtle brow arch ridge (gives gorgeous key-light depth right above eyewear)
        const browY = Math.exp(-Math.pow((yFrac - 0.60) / 0.055, 2));
        const browSpan = Math.exp(-Math.pow(cosT / 0.62, 2));
        z += h * (isMale ? 0.026 : 0.018) * browY * browSpan * frontSmooth;

        // Soft recessed orbital plane behind sunglasses/eyeglasses
        const orbitY = Math.exp(-Math.pow((yFrac - 0.51) / 0.055, 2));
        const leftEye = Math.exp(-Math.pow((cosT + 0.36) / 0.22, 2));
        const rightEye = Math.exp(-Math.pow((cosT - 0.36) / 0.22, 2));
        z -= h * 0.018 * orbitY * (leftEye + rightEye) * frontSmooth;

        // Subtle sculpted nose bridge profile (so glasses/sunglasses rest realistically on the nose!)
        const noseY =
          yFrac >= 0.30 && yFrac <= 0.60
            ? Math.sin(((yFrac - 0.30) / 0.30) * Math.PI) *
              (0.65 + 0.55 * Math.exp(-Math.pow((yFrac - 0.39) / 0.065, 2)))
            : 0;
        const noseX = Math.exp(-Math.pow(cosT / 0.145, 2));
        z += h * (isMale ? 0.072 : 0.060) * noseY * noseX * Math.pow(frontFacing, 3.0);

        // Subtle gentle philtrum / lip silhouette plane
        const lipY = Math.exp(-Math.pow((yFrac - 0.22) / 0.042, 2));
        const lipX = Math.exp(-Math.pow(cosT / 0.26, 2));
        z += h * 0.018 * lipY * lipX * Math.pow(frontFacing, 2.5);
      }

      pos.push(x, y, z);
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

  const headGeo = new THREE.BufferGeometry();
  headGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  headGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  headGeo.setIndex(idx);
  headGeo.computeVertexNormals();
  // Weld vertical wrap seam & both closed polar tips for 100% seamless shading
  weldWrapNormals(headGeo, 0, vSegs, uSegs, true, true);
  geometries.push(headGeo);

  const headMesh = new THREE.Mesh(headGeo, headSkinMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  group.add(headMesh);

  // Subtle sculpted left & right anatomical ears (temple arms hook cleanly behind ears; jhumkas hang from earlobes)
  const earY = h * 0.455;
  const earZ = h * -0.025;
  const earPhi = Math.acos(1 - 2 * 0.455);
  const earRingRx =
    headW *
    Math.sin(earPhi) *
    THREE.MathUtils.lerp(isMale ? 0.82 : 0.70, 1.0, THREE.MathUtils.smoothstep(0.455, 0.04, 0.56)) *
    (1.0 + 0.085 * Math.exp(-Math.pow((0.455 - 0.62) / 0.27, 2)));

  const earGeo = new THREE.TorusGeometry(h * 0.072, h * 0.020, 10, 22, Math.PI * 1.45);
  earGeo.scale(0.65, 1.38, 0.85);
  const lobeGeo = new THREE.SphereGeometry(h * 0.036, 12, 10);
  lobeGeo.scale(0.55, 0.92, 0.78);
  geometries.push(earGeo, lobeGeo);

  for (const side of [-1, 1] as const) {
    const earGroup = new THREE.Group();
    earGroup.position.set(side * (earRingRx - h * 0.006), earY, earZ);
    earGroup.rotation.y = side * Math.PI * 0.46;
    earGroup.rotation.z = side * -0.08;

    const helix = new THREE.Mesh(earGeo, headSkinMat);
    helix.rotation.z = side < 0 ? -Math.PI * 0.22 : Math.PI * 0.22;
    helix.castShadow = true;
    earGroup.add(helix);

    const lobe = new THREE.Mesh(lobeGeo, headSkinMat);
    lobe.position.set(0, -h * 0.078, h * 0.012);
    lobe.castShadow = true;
    earGroup.add(lobe);

    group.add(earGroup);
  }

  return { group, geometries, materials };
}

export function buildAvatarRig(
  gender: AvatarGender,
  measurements: BodyMeasurements,
  skinToneHex: string,
  shoeColorHex = '#1a1512'
): AvatarRig {
  const lm = computeAvatarLandmarks(gender, measurements);
  const bodySkinMaterial = createHumanSkinMaterial(skinToneHex, gender, false);
  const headSkinMaterial = createHumanSkinMaterial(skinToneHex, gender, true);
  const nailColor = new THREE.Color(skinToneHex).lerp(new THREE.Color('#eac2b8'), 0.52);
  const nailMaterial = new THREE.MeshPhysicalMaterial({
    color: nailColor,
    roughness: 0.24,
    metalness: 0.0,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
    side: THREE.DoubleSide,
  });

  const { bones, skeleton, hipsBone, headBone } = createHumanoidSkeleton(lm);

  const root = new THREE.Group();
  root.name = `humanoid_${gender}`;
  root.add(hipsBone);

  const { bodyMesh, nailMesh } = buildSkinnedHumanoidBody(
    lm,
    skeleton,
    bodySkinMaterial,
    nailMaterial
  );
  root.add(bodyMesh);
  root.add(nailMesh);

  const footwear = buildFootwearSkinnedMeshes(lm, skeleton, shoeColorHex, 'oxford', bodySkinMaterial);
  const defaultFootwearGroup = new THREE.Group();
  defaultFootwearGroup.name = 'default_footwear_group';
  footwear.meshes.forEach((m) => defaultFootwearGroup.add(m));
  root.add(defaultFootwearGroup);

  const headPack = buildDetailedHumanHead(lm, headSkinMaterial, weldWrapNormals);
  headBone.add(headPack.group);

  const garmentContainer = new THREE.Group();
  garmentContainer.name = 'garment_container';
  root.add(garmentContainer);

  return {
    gender,
    root,
    skeleton,
    bones,
    hipsBone,
    headBone,
    garmentContainer,
    setDefaultFootwearVisible: (visible: boolean) => {
      defaultFootwearGroup.visible = visible;
    },
    setHairTucked: headPack.setHairTucked,
    landmarks: lm,
    bodySkinMaterial,
    headSkinMaterial,
    dispose: () => {
      bodyMesh.geometry.dispose();
      nailMesh.geometry.dispose();
      nailMaterial.dispose();
      bodySkinMaterial.dispose();
      headSkinMaterial.dispose();
      footwear.geometries.forEach((g) => g.dispose());
      footwear.materials.forEach((m) => m.dispose());
      headPack.geometries.forEach((g) => g.dispose());
      headPack.materials.forEach((m) => m.dispose());
      headPack.textures.forEach((t) => t.dispose());
      skeleton.dispose();
    },
  };
}
