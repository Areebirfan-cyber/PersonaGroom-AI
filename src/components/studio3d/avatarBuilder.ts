import * as THREE from 'three';
import { AvatarGender, BodyMeasurements } from './types';
import {
  createHumanSkinMaterial,
  createTrimMaterial,
} from './materials';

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

export interface AvatarRig {
  gender: AvatarGender;
  root: THREE.Group;
  skeleton: THREE.Skeleton;
  bones: THREE.Bone[];
  hipsBone: THREE.Bone;
  headBone: THREE.Bone;
  garmentContainer: THREE.Group;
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
  const H = THREE.MathUtils.clamp(m.heightCm / 100, 1.5, 2.02);
  const hScale = H / (gender === 'male' ? 1.8 : 1.68);

  const headHeight = THREE.MathUtils.clamp(H * 0.128, 0.195, 0.245);
  const ankleY = THREE.MathUtils.clamp(0.082 * hScale, 0.07, 0.1);

  const rawLeg = (m.trouserCm / 100) * 0.9;
  const hipY = THREE.MathUtils.clamp(rawLeg, H * 0.48, H * 0.555);
  const thighLen = (hipY - ankleY) * 0.505;
  const calfLen = (hipY - ankleY) * 0.495;
  const kneeY = ankleY + calfLen;

  const headBottomY = H - headHeight;
  const neckLen = 0.068 * hScale;
  const neckBaseY = headBottomY - neckLen;
  const clavicleY = neckBaseY - (gender === 'male' ? 0.032 : 0.028) * hScale;
  const shoulderY = clavicleY - (gender === 'male' ? 0.030 : 0.026) * hScale;

  const torsoSpan = clavicleY - hipY;
  const waistY = hipY + torsoSpan * 0.29;
  const chestY = hipY + torsoSpan * 0.68;

  const chestCirc = THREE.MathUtils.clamp(m.chestCm / 100, 0.72, 1.32);
  const waistCirc = THREE.MathUtils.clamp(m.waistCm / 100, 0.54, 1.2);
  const hipCirc = THREE.MathUtils.clamp(m.hipCm / 100, 0.78, 1.32);

  const chestRx = chestCirc / 5.42;
  const chestRz = chestRx * (gender === 'male' ? 0.68 : 0.7);
  const chestFrontScale = gender === 'male' ? 1.07 : 1.18;

  const waistRx = waistCirc / 5.38;
  const waistRz = waistRx * (gender === 'male' ? 0.74 : 0.68);

  const hipRx = hipCirc / 5.45;
  const hipRz = hipRx * (gender === 'male' ? 0.72 : 0.76);

  const shoulderWidthM = THREE.MathUtils.clamp(m.shoulderCm / 100, 0.32, 0.58);
  const upperArmR =
    gender === 'male'
      ? THREE.MathUtils.clamp(chestRx * 0.285, 0.038, 0.062)
      : THREE.MathUtils.clamp(chestRx * 0.265, 0.034, 0.054);
  const elbowR = upperArmR * 0.78;
  const forearmR = upperArmR * 0.73;
  const wristR = upperArmR * 0.52;

  const shoulderOffsetX = Math.max(
    chestRx * (gender === 'male' ? 0.96 : 0.92),
    shoulderWidthM * 0.5 - upperArmR * 0.64
  );
  const shoulderRx = Math.max(
    chestRx * (gender === 'male' ? 1.03 : 0.98),
    shoulderOffsetX * 0.98
  );

  const sleeveM = THREE.MathUtils.clamp(m.sleeveCm / 100, 0.48, 0.74);
  const upperArmLen = sleeveM * 0.475;
  const forearmLen = sleeveM * 0.435;
  const handLen = 0.165 * hScale;

  const hipOffsetX = THREE.MathUtils.clamp(hipRx * 0.52, 0.078, 0.128);
  const thighR = THREE.MathUtils.clamp(hipRx * 0.44, 0.056, 0.094);
  const kneeR = thighR * 0.68;
  const calfR = thighR * 0.72;
  const ankleR = thighR * 0.46;
  const neckR = THREE.MathUtils.clamp(chestRx * 0.295, 0.042, 0.063);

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

  if (worldY <= hipTop) {
    const t = clamp((worldY - hipLow) / Math.max(0.001, hipTop - hipLow));
    return {
      rx: lerp(lm.hipRx * 0.8, lm.hipRx, Math.pow(t, 0.65)),
      rz: lerp(lm.hipRz * 0.78, lm.hipRz, Math.pow(t, 0.65)),
      offsetZ: lerp(-0.006, -0.002, t),
      frontScale: 1.0,
      backScale: lerp(1.08, 1.15, t),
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
    // Upper chest widening naturally into the anatomically proportioned shoulder girdle
    const t = clamp((worldY - chestY) / Math.max(0.001, clavicleY - chestY));
    const s = t * t * (3 - 2 * t);
    return {
      rx: lerp(lm.chestRx, lm.shoulderRx, s),
      rz: lerp(lm.chestRz, lm.chestRz * 0.8, s),
      offsetZ: lerp(0.007, -0.003, s),
      frontScale: lerp(lm.chestFrontScale, 1.01, s),
      backScale: lerp(1.07, 1.04, s),
    };
  }
  if (worldY <= neckBaseY) {
    // Smooth C1-continuous trapezius shoulder slope connecting broad shoulders cleanly into neck
    const t = clamp((worldY - clavicleY) / Math.max(0.001, neckBaseY - clavicleY));
    const trapeziusCurve = (t * t) / (t * t + 0.22 * (1 - t) * (1 - t));
    const s = t * t * (3 - 2 * t);
    return {
      rx: lerp(lm.shoulderRx, lm.neckR * 1.12, trapeziusCurve),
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
  const armAngleZ = side * 0.085;

  const deltoidRx = lm.upperArmR * (isMale ? 1.22 : 1.14);
  const deltoidRz = lm.upperArmR * (isMale ? 1.14 : 1.06);

  if (t < 0) {
    // Closed, anatomically rounded deltoid cap bridging smoothly into the torso shoulder girdle
    const domeU = THREE.MathUtils.clamp((t - tCap) / Math.max(0.0001, -tCap), 0, 1);
    const phi = domeU * Math.PI * 0.5;
    const domeRad = Math.sin(phi);
    const medialIn = lm.upperArmR * 0.42 * Math.pow(1 - domeU, 1.35);
    const ringTilt = armAngleZ * domeU;
    const domeHeight = Math.max(lm.upperArmR * 0.62, lm.clavicleY - lm.shoulderY + 0.002);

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

  if (t < 0.24) {
    // Smooth deltoid insertion taper down into upper bicep
    const u = THREE.MathUtils.smoothstep(t, 0, 0.24);
    rx = THREE.MathUtils.lerp(deltoidRx, lm.upperArmR * 1.02, u);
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

  // Arms attached to Spine2 (Chest)
  for (const side of [-1, 1] as const) {
    const sh = bones[side < 0 ? BONE_INDEX.LeftShoulder : BONE_INDEX.RightShoulder];
    const arm = bones[side < 0 ? BONE_INDEX.LeftArm : BONE_INDEX.RightArm];
    const fore = bones[side < 0 ? BONE_INDEX.LeftForeArm : BONE_INDEX.RightForeArm];
    const hand = bones[side < 0 ? BONE_INDEX.LeftHand : BONE_INDEX.RightHand];

    sh.position.set(side * (lm.shoulderOffsetX * 0.35), lm.shoulderY - lm.chestY, -0.004);
    spine2.add(sh);

    arm.position.set(side * (lm.shoulderOffsetX * 0.65), 0, 0);
    // Natural standing downward arm drape slightly away from hips
    arm.rotation.z = side * 0.085;
    sh.add(arm);

    fore.position.set(0, -lm.upperArmLen, 0);
    fore.rotation.x = -0.11;
    arm.add(fore);

    hand.position.set(0, -lm.forearmLen, 0);
    fore.add(hand);
  }

  // Legs attached to Hips
  for (const side of [-1, 1] as const) {
    const upLeg = bones[side < 0 ? BONE_INDEX.LeftUpLeg : BONE_INDEX.RightUpLeg];
    const leg = bones[side < 0 ? BONE_INDEX.LeftLeg : BONE_INDEX.RightLeg];
    const foot = bones[side < 0 ? BONE_INDEX.LeftFoot : BONE_INDEX.RightFoot];
    const toe = bones[side < 0 ? BONE_INDEX.LeftToeBase : BONE_INDEX.RightToeBase];

    upLeg.position.set(side * lm.hipOffsetX, 0, 0);
    hips.add(upLeg);

    leg.position.set(0, -lm.thighLen, 0);
    upLeg.add(leg);

    foot.position.set(0, -lm.calfLen, 0);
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
  skinMat: THREE.Material
): THREE.SkinnedMesh {
  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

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

  // 1. Torso + Pelvis + Shoulders + Neck Continuous Skinned Shell
  const torsoRows = 68;
  const torsoCols = 52;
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

      // Subtle sternum / pectoral cleft & spine groove anatomical detail
      let radialMul = 1.0;
      if (y > lm.waistY && y < lm.clavicleY) {
        const chestBand = Math.exp(-Math.pow((y - lm.chestY) / 0.09, 2));
        if (sinT > 0.6) {
          radialMul -= 0.028 * chestBand * Math.exp(-Math.pow(cosT / 0.22, 2));
        } else if (sinT < -0.5) {
          radialMul -= 0.032 * Math.exp(-Math.pow(cosT / 0.18, 2));
        }
      }

      const x = ring.rx * radialMul * cosT;
      const zScale = sinT >= 0 ? ring.frontScale : ring.backScale;
      const z = ring.offsetZ + ring.rz * radialMul * zScale * sinT;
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
  // Cap bottom of pelvis smoothly
  const pelvisCapCenter = pushVertex(
    0,
    yStart - 0.015,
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
    // Palm body (slightly arched naturally)
    addHandTube(
      [
        [0, 0.004, 0],
        [-side * hw * 0.05, -hl * 0.24, 0.004],
        [-side * hw * 0.08, -hl * 0.48, 0.008],
      ],
      [
        [hw * 1.02, hw * 0.78],
        [hw * 0.85, hw * 1.48],
        [hw * 0.72, hw * 1.54],
      ],
      16,
      true
    );

    // 4 Fingers (Index, Middle, Ring, Pinky) with natural knuckle relaxation curl
    const fingerSpecs = [
      { zOff: hw * 1.12, len: hl * 0.43, r: hw * 0.29, spreadZ: 0.004 }, // Index
      { zOff: hw * 0.38, len: hl * 0.48, r: hw * 0.3, spreadZ: 0.0 },    // Middle
      { zOff: -hw * 0.36, len: hl * 0.44, r: hw * 0.28, spreadZ: -0.004 }, // Ring
      { zOff: -hw * 1.08, len: hl * 0.35, r: hw * 0.24, spreadZ: -0.008 }, // Pinky
    ];

    for (const f of fingerSpecs) {
      addHandTube(
        [
          [-side * hw * 0.06, -hl * 0.45, f.zOff],
          [-side * hw * 0.12, -hl * 0.45 - f.len * 0.45, f.zOff + f.spreadZ * 0.5],
          [-side * hw * 0.24, -hl * 0.45 - f.len * 0.82, f.zOff + f.spreadZ],
          [-side * hw * 0.34, -hl * 0.45 - f.len, f.zOff + f.spreadZ],
        ],
        [
          [f.r, f.r],
          [f.r * 0.9, f.r * 0.9],
          [f.r * 0.76, f.r * 0.76],
          [f.r * 0.56, f.r * 0.56],
        ],
        10,
        true
      );
    }

    // Articulated Thumb facing slightly forward & inward
    addHandTube(
      [
        [-side * hw * 0.15, -hl * 0.16, hw * 1.15],
        [-side * hw * 0.26, -hl * 0.32, hw * 1.72],
        [-side * hw * 0.34, -hl * 0.48, hw * 1.98],
      ],
      [
        [hw * 0.38, hw * 0.38],
        [hw * 0.32, hw * 0.32],
        [hw * 0.23, hw * 0.23],
      ],
      10,
      true
    );
  }

  // 3. Seamless Left & Right Legs (Hip socket -> Thigh -> Knee -> Calf -> Ankle)
  const totalLegLen = lm.thighLen + lm.calfLen;
  const legRings = 36;
  const legCols = 28;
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
        r = THREE.MathUtils.lerp(lm.thighR * 1.04, lm.kneeR, Math.pow(u, 0.88));
      } else {
        const u = (t - 0.505) / 0.495;
        const calfCurve = Math.sin(Math.pow(u, 0.75) * Math.PI) * lm.calfR * 0.26;
        r = THREE.MathUtils.lerp(lm.kneeR, lm.ankleR, u) + calfCurve;
        oz = -Math.sin(Math.pow(u, 0.75) * Math.PI) * 0.011;
      }

      const sw = computeLegSkinWeights(side, t);
      for (let j = 0; j <= legCols; j++) {
        const u = j / legCols;
        const theta = u * Math.PI * 2;
        const x = hx + Math.cos(theta) * r;
        const z = oz + Math.sin(theta) * r * 1.03;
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

  const mesh = new THREE.SkinnedMesh(geo, skinMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.bind(skeleton);
  return mesh;
}

/**
 * Builds sculpted leather Oxford shoes / couture heels bound directly to LeftFoot/RightFoot bones
 * so shoes stay grounded cleanly with zero foot sliding during Walk.
 */
function buildFootwearSkinnedMeshes(
  lm: AvatarLandmarks,
  skeleton: THREE.Skeleton,
  shoeColorHex = '#1a1512'
): { meshes: THREE.Object3D[]; materials: THREE.Material[]; geometries: THREE.BufferGeometry[] } {
  const leatherMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(shoeColorHex),
    roughness: 0.28,
    metalness: 0.08,
    clearcoat: 0.35,
    clearcoatRoughness: 0.25,
  });
  const soleMat = createTrimMaterial('#2a201a', false);
  const meshes: THREE.Object3D[] = [];
  const geometries: THREE.BufferGeometry[] = [];

  const hScale = lm.totalHeight / 1.75;
  const footLen = (lm.gender === 'male' ? 0.25 : 0.225) * hScale;
  const footW = lm.ankleR * 1.18;

  for (const side of [-1, 1] as const) {
    const footBone = side < 0 ? BONE_INDEX.LeftFoot : BONE_INDEX.RightFoot;
    const cx = side * lm.hipOffsetX;

    // Build sculpted shoe upper loft from heel to rounded almond toe
    const rings = 14;
    const cols = 20;
    const pos: number[] = [];
    const uv: number[] = [];
    const si: number[] = [];
    const sw: number[] = [];
    const idx: number[] = [];

    for (let i = 0; i <= rings; i++) {
      const t = i / rings; // 0 = heel back (-footLen*0.32), 1 = toe tip (+footLen*0.68)
      const z = THREE.MathUtils.lerp(-footLen * 0.32, footLen * 0.68, t);

      // Shoe width & vamp height profile
      let w = footW;
      let hTop = lm.ankleY * 0.88;
      const soleBase = 0.014;

      if (t < 0.28) {
        w = THREE.MathUtils.lerp(footW * 0.72, footW * 0.96, t / 0.28);
        hTop = lm.ankleY * 0.88;
      } else if (t < 0.65) {
        const u = (t - 0.28) / 0.37;
        w = THREE.MathUtils.lerp(footW * 0.96, footW * 1.12, u);
        hTop = THREE.MathUtils.lerp(lm.ankleY * 0.78, lm.ankleY * 0.44, u);
      } else {
        const u = (t - 0.65) / 0.35;
        w = THREE.MathUtils.lerp(footW * 1.12, footW * 0.34, Math.pow(u, 1.3));
        hTop = THREE.MathUtils.lerp(lm.ankleY * 0.44, 0.022, Math.pow(u, 1.1));
      }

      for (let j = 0; j <= cols; j++) {
        const theta = (j / cols) * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        const x = cx + cosT * w;
        const y =
          sinT >= 0
            ? THREE.MathUtils.lerp(soleBase + (hTop - soleBase) * 0.35, hTop, sinT)
            : THREE.MathUtils.lerp(soleBase + (hTop - soleBase) * 0.35, soleBase, -sinT);
        pos.push(x, y, z);
        uv.push(j / cols, t);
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

    // Cap heel back and toe tip cleanly so leather shoes are completely closed
    const heelCenter = pos.length / 3;
    pos.push(cx, lm.ankleY * 0.45, -footLen * 0.33);
    uv.push(0.5, 0);
    si.push(footBone, 0, 0, 0);
    sw.push(1, 0, 0, 0);
    for (let j = 0; j < cols; j++) {
      idx.push(heelCenter, j, j + 1);
    }

    const toeCenter = pos.length / 3;
    pos.push(cx, 0.018, footLen * 0.69);
    uv.push(0.5, 1);
    si.push(footBone, 0, 0, 0);
    sw.push(1, 0, 0, 0);
    const toeRow = rings * stride;
    for (let j = 0; j < cols; j++) {
      idx.push(toeCenter, toeRow + j + 1, toeRow + j);
    }

    const shoeGeo = new THREE.BufferGeometry();
    shoeGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    shoeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    shoeGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    shoeGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    shoeGeo.setIndex(idx);
    shoeGeo.computeVertexNormals();
    geometries.push(shoeGeo);

    const shoeSkinned = new THREE.SkinnedMesh(shoeGeo, leatherMat);
    shoeSkinned.castShadow = true;
    shoeSkinned.receiveShadow = true;
    shoeSkinned.frustumCulled = false;
    shoeSkinned.bind(skeleton);
    meshes.push(shoeSkinned);

    // Sculpted Sole + Heel mounted cleanly to Foot bone directly
    const soleShape = new THREE.Shape();
    soleShape.moveTo(-footW * 0.9, -footLen * 0.31);
    soleShape.quadraticCurveTo(0, -footLen * 0.36, footW * 0.9, -footLen * 0.31);
    soleShape.lineTo(footW * 1.1, footLen * 0.35);
    soleShape.quadraticCurveTo(footW * 0.95, footLen * 0.67, 0, footLen * 0.7);
    soleShape.quadraticCurveTo(-footW * 0.95, footLen * 0.67, -footW * 1.1, footLen * 0.35);
    soleShape.closePath();

    const soleGeo = new THREE.ExtrudeGeometry(soleShape, {
      depth: 0.014,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.002,
      bevelSegments: 2,
    });
    soleGeo.rotateX(Math.PI / 2);
    geometries.push(soleGeo);

    const soleMesh = new THREE.Mesh(soleGeo, soleMat);
    soleMesh.position.set(0, -lm.ankleY + 0.017, 0);
    soleMesh.castShadow = true;
    soleMesh.receiveShadow = true;
    const bone = skeleton.bones[footBone];
    bone.add(soleMesh);
  }

  return { meshes, materials: [leatherMat, soleMat], geometries };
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

      // Subtle architectural gonial jaw fullness on Male vs delicate smooth oval on Female (continuous Gaussian)
      const jawMask = Math.exp(-Math.pow((yFrac - 0.24) / 0.12, 2));
      const cheekMask = Math.exp(-Math.pow((yFrac - 0.45) / 0.14, 2));
      const sideSin = Math.max(0, 1 - Math.abs(sinT));
      const jawSquare = isMale
        ? 1.0 + 0.045 * jawMask * Math.pow(Math.abs(cosT), 1.4) * Math.max(0, sinT + 0.35)
        : 1.0 - 0.025 * jawMask * sideSin;

      const x = ringRx * jawSquare * cosT;
      let z = centerZ + ringRz * sinT;

      // Strictly smooth, featureless front oval face curve (zero nose, eyes, brow ridges, lips, or lines)
      const frontSmooth = Math.pow(Math.max(0, sinT), 1.6);
      // Slight sculpted oval cheekbone/face fullness & smooth chin slope
      z += h * (isMale ? 0.016 : 0.012) * cheekMask * frontSmooth * rPole;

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

  const { bones, skeleton, hipsBone, headBone } = createHumanoidSkeleton(lm);

  const root = new THREE.Group();
  root.name = `humanoid_${gender}`;
  root.add(hipsBone);

  const bodyMesh = buildSkinnedHumanoidBody(lm, skeleton, bodySkinMaterial);
  root.add(bodyMesh);

  const footwear = buildFootwearSkinnedMeshes(lm, skeleton, shoeColorHex);
  footwear.meshes.forEach((m) => root.add(m));

  const headPack = buildFacelessMannequinHead(lm, headSkinMaterial);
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
    landmarks: lm,
    bodySkinMaterial,
    headSkinMaterial,
    dispose: () => {
      bodyMesh.geometry.dispose();
      bodySkinMaterial.dispose();
      headSkinMaterial.dispose();
      footwear.geometries.forEach((g) => g.dispose());
      footwear.materials.forEach((m) => m.dispose());
      headPack.geometries.forEach((g) => g.dispose());
      headPack.materials.forEach((m) => m.dispose());
      skeleton.dispose();
    },
  };
}
