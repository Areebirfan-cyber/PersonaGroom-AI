import * as THREE from 'three';
import { AvatarGender, BodyMeasurements, DEFAULT_MEASUREMENTS } from './types';

export const BODY_MORPH_NAMES = [
  'rb_body_weight',
  'rb_body_shoulder',
  'rb_body_waist',
  'rb_body_hip',
] as const;

export interface BodyMorphInfluences {
  /** Vertical height ratio relative to gender default height */
  heightScale: number;
  /** Subtle skeletal breadth adjustment tied to height so tall/short builds stay proportional */
  heightXZScale: number;
  /** Uniform head scale factor relative to world so the skull neither stretches nor bloats */
  headUniformScale: number;
  /** Weight volume morph influence (-0.95 .. +1.45) */
  weightInfluence: number;
  /** Shoulder width morph influence (-1.05 .. +1.15, unit = 0.050 m per side) */
  shoulderInfluence: number;
  /** Waist circumference morph influence (-0.85 .. +1.45, unit = 0.040 m radial) */
  waistInfluence: number;
  /** Hip circumference morph influence (-0.75 .. +1.25, unit = 0.040 m radial) */
  hipInfluence: number;
  /** Horizontal bone translation per side (m) for Clavicle/UpperArm joints */
  shoulderShiftPerSideM: number;
  /** Horizontal bone translation per side (m) for Thigh hip sockets */
  hipLegShiftPerSideM: number;
  /** Subtle extra outward arm abduction (rad) so hanging arms clear wide waists/hips/weight */
  armAbductionClearanceRad: number;
}

export interface AnatomicalMorphContext {
  gender: AvatarGender;
  ankleY: number;
  kneeY: number;
  hipY: number;
  waistY: number;
  chestY: number;
  shoulderY: number;
  clavicleY: number;
  neckY: number;
  hipZ: number;
  waistZ: number;
  chestZ: number;
  neckZ: number;
  /** +X side arm chain in rest world space */
  posArmShoulder: THREE.Vector3;
  posArmElbow: THREE.Vector3;
  posArmWrist: THREE.Vector3;
  /** -X side arm chain in rest world space */
  negArmShoulder: THREE.Vector3;
  negArmElbow: THREE.Vector3;
  negArmWrist: THREE.Vector3;
  /** +X side leg chain in rest world space */
  posLegHip: THREE.Vector3;
  posLegKnee: THREE.Vector3;
  posLegAnkle: THREE.Vector3;
  /** -X side leg chain in rest world space */
  negLegHip: THREE.Vector3;
  negLegKnee: THREE.Vector3;
  negLegAnkle: THREE.Vector3;
}

export interface AttachMorphOptions {
  /** True for Rocketbox bodyMesh (replaces empty ARKit slots cleanly); false appends or sets 4 morphs */
  isRocketboxBody?: boolean;
  /** True for rigid head/hand/foot accessories that should NOT be deformed by body morphs */
  skipDeformation?: boolean;
  /** True for non-skinned accessories attached directly to torso bones (belts, kamarband, dupatta) */
  isTorsoAttachment?: boolean;
}

function softSat(val: number, limit: number): number {
  if (Math.abs(val) <= limit * 0.72) return val;
  const sign = Math.sign(val);
  const excess = Math.abs(val) - limit * 0.72;
  const tail = limit * 0.28;
  return sign * (limit * 0.72 + tail * Math.tanh(excess / Math.max(tail, 1e-4)));
}

/**
 * Converts BodyMeasurements into normalized anatomical morph weights, proportional height scales,
 * joint shifts, and arm clearance angles.
 */
export function computeBodyMorphInfluences(
  gender: AvatarGender,
  m: BodyMeasurements
): BodyMorphInfluences {
  const base = DEFAULT_MEASUREMENTS[gender];

  const heightCm = Number.isFinite(m.heightCm) ? m.heightCm : base.heightCm;
  const weightKg = Number.isFinite(m.weightKg) ? m.weightKg : base.weightKg;
  const shoulderCm = Number.isFinite(m.shoulderCm) ? m.shoulderCm : base.shoulderCm;
  const waistCm = Number.isFinite(m.waistCm) ? m.waistCm : base.waistCm;
  const hipCm = Number.isFinite(m.hipCm) ? m.hipCm : base.hipCm;

  const heightScale = THREE.MathUtils.clamp(heightCm / base.heightCm, 0.84, 1.22);
  // Subtle frame breadth compensation with stature (limbs/frame stay realistic without hijacking inch sliders)
  const heightXZScale = 1 + (heightScale - 1) * 0.16;
  // Cranial allometry: skull grows ~38% of height delta uniformly in X/Y/Z so head never looks stretched
  const headUniformScale = 1 + (heightScale - 1) * 0.38;

  // Weight (body volume)
  const weightDiv = gender === 'male' ? 28 : 24;
  const rawWeight = (weightKg - base.weightKg) / weightDiv;
  const weightInfluence = softSat(rawWeight, 1.45);

  // Shoulder width: unit morph = +0.050 m half-width per side (+10 cm full span)
  const deltaShoulderHalfM = (shoulderCm - base.shoulderCm) * 0.01 * 0.5;
  const shoulderInfluence = softSat(deltaShoulderHalfM / 0.05, 1.15);
  // Weight changes also add natural upper-torso/deltoid frame spacing so arms sit clear of heavy ribcages
  const weightShoulderShiftM =
    weightInfluence >= 0 ? weightInfluence * 0.030 : weightInfluence * 0.008;
  const shoulderShiftPerSideM = shoulderInfluence * 0.05 + weightShoulderShiftM;

  // Waist circumference: unit morph = +0.040 m radial expansion
  const deltaWaistR = ((waistCm - base.waistCm) * 0.01) / (2 * Math.PI);
  const waistInfluence = THREE.MathUtils.clamp(deltaWaistR / 0.04, -0.85, 1.48);

  // Hip circumference: unit morph = +0.040 m radial expansion
  const deltaHipR = ((hipCm - base.hipCm) * 0.01) / (2 * Math.PI);
  const hipInfluence = THREE.MathUtils.clamp(deltaHipR / 0.04, -0.78, 1.28);
  const hipLegShiftPerSideM = hipInfluence * 0.014;

  // Calculate outward torso expansion near hip/waist vs shoulder socket so hanging arms never clip torso/hips
  const maxTorsoLatExpand = Math.max(
    0,
    waistInfluence * 0.042 + Math.max(0, weightInfluence) * 0.048,
    hipInfluence * 0.042 + Math.max(0, weightInfluence) * 0.044
  );
  const shoulderRelief = shoulderShiftPerSideM;
  const netLateralNeed = Math.max(0, maxTorsoLatExpand - shoulderRelief * 0.45);
  const armAbductionClearanceRad = THREE.MathUtils.clamp(netLateralNeed * 3.8, 0, 0.36);

  return {
    heightScale,
    heightXZScale,
    headUniformScale,
    weightInfluence,
    shoulderInfluence,
    waistInfluence,
    hipInfluence,
    shoulderShiftPerSideM,
    hipLegShiftPerSideM,
    armAbductionClearanceRad,
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x >= edge1 ? 1 : 0;
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function gauss(x: number, center: number, sigma: number): number {
  const d = (x - center) / Math.max(sigma, 1e-4);
  return Math.exp(-d * d);
}

function closestPointOnSegment(
  p: THREE.Vector3,
  a: THREE.Vector3,
  b: THREE.Vector3,
  out: THREE.Vector3
): { t: number; dist: number } {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const lenSq = abx * abx + aby * aby + abz * abz;
  if (lenSq < 1e-8) {
    out.copy(a);
    return { t: 0, dist: p.distanceTo(a) };
  }
  const t = THREE.MathUtils.clamp(
    ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / lenSq,
    0,
    1
  );
  out.set(a.x + abx * t, a.y + aby * t, a.z + abz * t);
  return { t, dist: p.distanceTo(out) };
}

function sampleTorsoCenterZ(ctx: AnatomicalMorphContext, wy: number): number {
  if (wy <= ctx.hipY) return ctx.hipZ;
  if (wy <= ctx.waistY) {
    const t = (wy - ctx.hipY) / Math.max(0.01, ctx.waistY - ctx.hipY);
    return THREE.MathUtils.lerp(ctx.hipZ, ctx.waistZ, t);
  }
  if (wy <= ctx.chestY) {
    const t = (wy - ctx.waistY) / Math.max(0.01, ctx.chestY - ctx.waistY);
    return THREE.MathUtils.lerp(ctx.waistZ, ctx.chestZ, t);
  }
  const t = THREE.MathUtils.clamp((wy - ctx.chestY) / Math.max(0.01, ctx.neckY - ctx.chestY), 0, 1);
  return THREE.MathUtils.lerp(ctx.chestZ, ctx.neckZ, t);
}

interface VertexBoneWeights {
  posArmWeight: number;
  negArmWeight: number;
  handWeight: number;
  posLegWeight: number;
  negLegWeight: number;
  footWeight: number;
  headNeckWeight: number;
}

function classifyBoneSets(skeleton: THREE.Skeleton) {
  const posArmBones = new Set<number>();
  const negArmBones = new Set<number>();
  const handBones = new Set<number>();
  const posLegBones = new Set<number>();
  const negLegBones = new Set<number>();
  const footBones = new Set<number>();
  const headNeckBones = new Set<number>();

  skeleton.bones.forEach((b, idx) => {
    const n = b.name.toLowerCase();
    const isRocketbox = n.includes('bip01');

    if (isRocketbox) {
      // Rocketbox: L = +X side, R = -X side
      if (/bip01[\s_]+l[\s_]+(upperarm|forearm|hand|finger)/.test(n)) posArmBones.add(idx);
      if (/bip01[\s_]+r[\s_]+(upperarm|forearm|hand|finger)/.test(n)) negArmBones.add(idx);
      if (/bip01[\s_]+[lr][\s_]+(hand|finger)/.test(n)) handBones.add(idx);
      if (/bip01[\s_]+l[\s_]+(thigh|calf|foot|toe)/.test(n)) posLegBones.add(idx);
      if (/bip01[\s_]+r[\s_]+(thigh|calf|foot|toe)/.test(n)) negLegBones.add(idx);
      if (/bip01[\s_]+[lr][\s_]+(foot|toe)/.test(n)) footBones.add(idx);
      if (/(neck|head|eye|lid|brow|lip|jaw|mouth|cheek|nose|ear|tongue|teeth)/.test(n)) {
        headNeckBones.add(idx);
      }
    } else {
      // ProxyRig (`avatarBuilder.ts` convention): Left* = -X side, Right* = +X side
      if (/right(arm|forearm|hand)/.test(n)) posArmBones.add(idx);
      if (/left(arm|forearm|hand)/.test(n)) negArmBones.add(idx);
      if (/(left|right)hand/.test(n)) handBones.add(idx);
      if (/right(upleg|leg|foot|toebase)/.test(n)) posLegBones.add(idx);
      if (/left(upleg|leg|foot|toebase)/.test(n)) negLegBones.add(idx);
      if (/(left|right)(foot|toebase)/.test(n)) footBones.add(idx);
      if (/^(neck|head)$/.test(n)) headNeckBones.add(idx);
    }
  });

  return {
    posArmBones,
    negArmBones,
    handBones,
    posLegBones,
    negLegBones,
    footBones,
    headNeckBones,
  };
}

function getVertexBoneWeights(
  i: number,
  skinIdxAttr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined,
  skinWgtAttr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined,
  sets: ReturnType<typeof classifyBoneSets>,
  wx: number,
  wy: number,
  ctx: AnatomicalMorphContext,
  isTorsoAttachment = false
): VertexBoneWeights {
  if (!skinIdxAttr || !skinWgtAttr) {
    if (isTorsoAttachment) {
      return {
        posArmWeight: 0,
        negArmWeight: 0,
        handWeight: 0,
        posLegWeight: 0,
        negLegWeight: 0,
        footWeight: 0,
        headNeckWeight: 0,
      };
    }
    // Unskinned attachment mesh fallback based on spatial position
    const isPos = wx >= 0;
    const armDist = Math.abs(wx) > 0.16 && wy < ctx.shoulderY + 0.04 ? 1 : 0;
    const legDist = wy < ctx.hipY - 0.04 ? 1 : 0;
    return {
      posArmWeight: isPos ? armDist : 0,
      negArmWeight: !isPos ? armDist : 0,
      handWeight: 0,
      posLegWeight: isPos ? legDist : 0,
      negLegWeight: !isPos ? legDist : 0,
      footWeight: wy < ctx.ankleY + 0.02 ? 1 : 0,
      headNeckWeight: wy > ctx.neckY - 0.01 ? 1 : 0,
    };
  }

  let posArmWeight = 0;
  let negArmWeight = 0;
  let handWeight = 0;
  let posLegWeight = 0;
  let negLegWeight = 0;
  let footWeight = 0;
  let headNeckWeight = 0;

  for (let k = 0; k < 4; k++) {
    const bi = skinIdxAttr.getComponent(i, k);
    const w = skinWgtAttr.getComponent(i, k);
    if (w <= 0) continue;
    if (sets.posArmBones.has(bi)) posArmWeight += w;
    if (sets.negArmBones.has(bi)) negArmWeight += w;
    if (sets.handBones.has(bi)) handWeight += w;
    if (sets.posLegBones.has(bi)) posLegWeight += w;
    if (sets.negLegBones.has(bi)) negLegWeight += w;
    if (sets.footBones.has(bi)) footWeight += w;
    if (sets.headNeckBones.has(bi)) headNeckWeight += w;
  }

  return {
    posArmWeight: Math.min(1, posArmWeight),
    negArmWeight: Math.min(1, negArmWeight),
    handWeight: Math.min(1, handWeight),
    posLegWeight: Math.min(1, posLegWeight),
    negLegWeight: Math.min(1, negLegWeight),
    footWeight: Math.min(1, footWeight),
    headNeckWeight: Math.min(1, headNeckWeight),
  };
}

const _segClosest = new THREE.Vector3();

function computeWorldMorphDeltasForVertex(
  wPos: THREE.Vector3,
  bw: VertexBoneWeights,
  ctx: AnatomicalMorphContext,
  outWeight: THREE.Vector3,
  outShoulder: THREE.Vector3,
  outWaist: THREE.Vector3,
  outHip: THREE.Vector3
): void {
  outWeight.set(0, 0, 0);
  outShoulder.set(0, 0, 0);
  outWaist.set(0, 0, 0);
  outHip.set(0, 0, 0);

  const wx = wPos.x;
  const wy = wPos.y;
  const wz = wPos.z;

  const armWeight = Math.min(1, bw.posArmWeight + bw.negArmWeight);
  const legWeight = Math.min(1, bw.posLegWeight + bw.negLegWeight);
  const torsoWeight = Math.max(0, 1 - armWeight - legWeight * 0.85 - bw.headNeckWeight);

  // Never warp hands, fingers, head/face skull, or feet/shoes
  const handClear = 1 - smoothstep(0.04, 0.28, bw.handWeight);
  const footClear = 1 - smoothstep(0.04, 0.28, bw.footWeight);
  const headClear =
    (1 - smoothstep(0.25, 0.72, bw.headNeckWeight)) *
    (1 - smoothstep(ctx.neckY - 0.02, ctx.neckY + 0.02, wy));

  const torsoCenterZ = sampleTorsoCenterZ(ctx, wy);
  const dzTorso = wz - torsoCenterZ;
  const rTorso = Math.hypot(wx, dzTorso);
  const nxTorso = rTorso > 0.015 ? wx / rTorso : 0;
  const nzTorso = rTorso > 0.015 ? dzTorso / rTorso : 0;

  // -------------------------------------------------------------------------
  // 1. SHOULDER WIDTH MORPH (unit = +0.050 m half-width per side)
  // UpperArm bone already shifts ±0.050 m rigidly, so morph fades out via (1 - armWeight)
  // while smoothly widening the upper torso chest, trapezius slope, and deltoid armhole seam.
  // -------------------------------------------------------------------------
  if (torsoWeight > 0.01 && handClear > 0.01 && legWeight < 0.15) {
    const shLow = ctx.waistY + (ctx.chestY - ctx.waistY) * 0.35;
    const yUp = smoothstep(shLow, ctx.shoulderY - 0.025, wy);
    const yTopFade = 1 - smoothstep(ctx.shoulderY + 0.02, ctx.neckY - 0.008, wy);
    const yBand = yUp * yTopFade;
    const xRamp = smoothstep(0.032, 0.165, Math.abs(wx));
    const boneBlend = Math.max(0, 1 - armWeight);
    const sideSign = wx >= 0 ? 1 : -1;
    outShoulder.x = sideSign * 0.050 * xRamp * yBand * boneBlend * handClear;
    // Slight subtle ribcage depth follow near upper chest lateral edges
    outShoulder.z = nzTorso * 0.006 * xRamp * yBand * boneBlend * handClear;
  }

  // -------------------------------------------------------------------------
  // 2. WAIST CIRCUMFERENCE MORPH (unit = +0.040 m radial expansion)
  // Strictly isolated to midriff/waistband zone; zero on arms, hands, shoulders, neck, knees
  // -------------------------------------------------------------------------
  const waistArmExcl = 1 - smoothstep(0.05, 0.32, armWeight);
  if (waistArmExcl > 0.01 && handClear > 0.01 && footClear > 0.01 && headClear > 0.01) {
    const spanUp = Math.max(0.14, ctx.chestY - ctx.waistY + 0.04);
    const spanDn = Math.max(0.14, ctx.waistY - ctx.hipY + 0.07);
    const yBelt =
      wy >= ctx.waistY
        ? Math.exp(-Math.pow((wy - ctx.waistY) / (spanUp * 0.56), 2)) *
          (1 - smoothstep(ctx.chestY - 0.01, ctx.chestY + 0.05, wy))
        : Math.exp(-Math.pow((ctx.waistY - wy) / (spanDn * 0.58), 2)) *
          smoothstep(ctx.hipY - 0.075, ctx.hipY - 0.01, wy);

    if (yBelt > 0.005 && rTorso > 0.02) {
      const frontBias = dzTorso > 0 ? 1.08 : 0.78;
      outWaist.x = nxTorso * 0.040 * yBelt * waistArmExcl * handClear;
      outWaist.z = nzTorso * 0.040 * frontBias * yBelt * waistArmExcl * handClear;
    }
  }

  // -------------------------------------------------------------------------
  // 3. HIP CIRCUMFERENCE MORPH (unit = +0.040 m radial expansion)
  // Thigh bone already shifts ±0.014 m laterally; morph expands pelvis, hips, and upper thighs
  // smoothly down toward mid-thigh and fades cleanly to zero before knee/shoes & waist-up.
  // -------------------------------------------------------------------------
  const hipArmExcl = 1 - smoothstep(0.05, 0.32, armWeight);
  if (hipArmExcl > 0.01 && handClear > 0.01 && footClear > 0.01) {
    const hipRise = smoothstep(ctx.kneeY + 0.06, ctx.hipY - 0.03, wy);
    const hipFall = 1 - smoothstep(ctx.hipY + 0.04, ctx.waistY + 0.06, wy);
    const yHip = hipRise * hipFall;

    if (yHip > 0.005) {
      const legCenter = wy <= ctx.hipY + 0.02 ? (wx >= 0 ? ctx.posLegHip.x : ctx.negLegHip.x) : 0;
      const dxPelvis = wx - legCenter * 0.35 * smoothstep(ctx.hipY + 0.02, ctx.hipY - 0.14, wy);
      const rPelvis = Math.hypot(dxPelvis, dzTorso);
      if (rPelvis > 0.02) {
        const nxH = dxPelvis / rPelvis;
        const nzH = dzTorso / rPelvis;
        const backGluteBias = dzTorso < 0 ? 1.16 : 0.88;
        const sideSign = wx >= 0 ? 1 : -1;
        // Subtract rigid thigh-bone shift (0.014 * legWeight) on X so outer silhouette hits +0.040 without double-shift
        const boneShiftCancelX = sideSign * 0.014 * legWeight;
        outHip.x = (nxH * 0.040 - boneShiftCancelX * 0.65) * yHip * hipArmExcl * footClear;
        outHip.z = nzH * 0.036 * backGluteBias * yHip * hipArmExcl * footClear;
      }
    }
  }

  // -------------------------------------------------------------------------
  // 4. WEIGHT VOLUME MORPH (unit = +1.0 mass unit ≈ +26 kg)
  // Adjusts torso width/depth, abdomen fullness, hips, upper arms (not wrists/hands!),
  // and thighs/upper-calves (not ankles/shoes!). Never stretches head/skull.
  // -------------------------------------------------------------------------
  if (handClear > 0.01 && footClear > 0.01 && headClear > 0.01) {
    // A. Torso & Abdomen volume (chest + belly + hips)
    const torsoMask = (1 - smoothstep(0.08, 0.42, armWeight)) * (1 - smoothstep(0.25, 0.78, legWeight));
    if (torsoMask > 0.005 && rTorso > 0.02) {
      const lowerFade = smoothstep(ctx.hipY - 0.10, ctx.hipY + 0.01, wy);
      const upperFade = 1 - smoothstep(ctx.chestY + 0.04, ctx.neckY - 0.015, wy);
      const envTorso = lowerFade * upperFade * headClear;

      const bellyCenterY = THREE.MathUtils.lerp(ctx.hipY, ctx.waistY, 0.35);
      const bellyCurve = gauss(wy, bellyCenterY + 0.04, (ctx.chestY - ctx.hipY) * 0.48);
      const chestCurve = gauss(wy, ctx.chestY - 0.02, (ctx.chestY - ctx.hipY) * 0.45);
      const hipCurve = gauss(wy, ctx.hipY - 0.01, 0.14);
      const shFollow =
        smoothstep(ctx.chestY - 0.04, ctx.shoulderY - 0.02, wy) *
        (1 - smoothstep(ctx.shoulderY + 0.02, ctx.neckY - 0.01, wy)) *
        smoothstep(0.035, 0.165, Math.abs(wx));

      const latMag = (0.025 * chestCurve + 0.029 * bellyCurve + 0.025 * hipCurve) * envTorso;
      const frontBelly = dzTorso > 0 ? 0.036 * bellyCurve + 0.022 * chestCurve + 0.016 * hipCurve : 0.018 * chestCurve + 0.020 * bellyCurve + 0.024 * hipCurve;
      const depthMag = frontBelly * envTorso;

      outWeight.x += nxTorso * latMag * torsoMask + Math.sign(wx || 1) * 0.018 * shFollow * torsoMask;
      outWeight.z += nzTorso * depthMag * torsoMask;
    }

    // B. Upper Arm & Forearm soft tissue volume (tapers cleanly to ZERO before wrist/cuff/hand!)
    if (armWeight > 0.12) {
      const isPosArm = bw.posArmWeight >= bw.negArmWeight;
      const pSh = isPosArm ? ctx.posArmShoulder : ctx.negArmShoulder;
      const pEl = isPosArm ? ctx.posArmElbow : ctx.negArmElbow;
      const pWr = isPosArm ? ctx.posArmWrist : ctx.negArmWrist;

      const upperSeg = closestPointOnSegment(wPos, pSh, pEl, _segClosest);
      const lowerSeg = closestPointOnSegment(wPos, pEl, pWr, _segClosest);
      const useUpper = upperSeg.dist <= lowerSeg.dist;

      let a = pSh;
      let b = pEl;
      let tArm = upperSeg.t * 0.52;
      if (!useUpper) {
        a = pEl;
        b = pWr;
        tArm = 0.52 + lowerSeg.t * 0.48;
      }
      closestPointOnSegment(wPos, a, b, _segClosest);
      const rx = wPos.x - _segClosest.x;
      const ry = wPos.y - _segClosest.y;
      const rz = wPos.z - _segClosest.z;
      const rLen = Math.hypot(rx, ry, rz);

      if (rLen > 0.012 && rLen < 0.12) {
        // Peak at bicep/tricep (t=0.28), soft across elbow, zero by wrist (t >= 0.86)
        const armProfile =
          smoothstep(0.02, 0.20, tArm) * (1 - smoothstep(0.62, 0.88, tArm));
        const armRadial = 0.014 * armProfile * armWeight * handClear;
        outWeight.x += (rx / rLen) * armRadial;
        outWeight.y += (ry / rLen) * armRadial;
        outWeight.z += (rz / rLen) * armRadial;
      }
    }

    // C. Thigh & Upper Calf soft tissue volume (tapers cleanly to ZERO above ankle/shoes!)
    if (legWeight > 0.12 && wy < ctx.hipY + 0.05) {
      const isPosLeg = bw.posLegWeight >= bw.negLegWeight;
      const pHip = isPosLeg ? ctx.posLegHip : ctx.negLegHip;
      const pKnee = isPosLeg ? ctx.posLegKnee : ctx.negLegKnee;
      const pAnkle = isPosLeg ? ctx.posLegAnkle : ctx.negLegAnkle;

      const thighSeg = closestPointOnSegment(wPos, pHip, pKnee, _segClosest);
      const calfSeg = closestPointOnSegment(wPos, pKnee, pAnkle, _segClosest);
      const useThigh = thighSeg.dist <= calfSeg.dist;

      const a = useThigh ? pHip : pKnee;
      const b = useThigh ? pKnee : pAnkle;
      closestPointOnSegment(wPos, a, b, _segClosest);

      const rx = wPos.x - _segClosest.x;
      const rz = wPos.z - _segClosest.z;
      const rLen = Math.hypot(rx, rz);

      if (rLen > 0.015 && rLen < 0.22) {
        const legHeightMask = smoothstep(ctx.ankleY + 0.05, ctx.kneeY + 0.04, wy);
        const thighBoost = smoothstep(ctx.kneeY - 0.06, ctx.hipY - 0.08, wy);
        const legRadial = (0.008 + 0.014 * thighBoost) * legHeightMask * legWeight * footClear;
        outWeight.x += (rx / rLen) * legRadial;
        outWeight.z += (rz / rLen) * legRadial;
      }
    }
  }
}

const _vLocal = new THREE.Vector3();
const _wRest = new THREE.Vector3();
const _dWeight = new THREE.Vector3();
const _dShoulder = new THREE.Vector3();
const _dWaist = new THREE.Vector3();
const _dHip = new THREE.Vector3();
const _mSkin = new THREE.Matrix4();
const _mBone = new THREE.Matrix4();
const _mTotal = new THREE.Matrix4();
const _mTotalInv = new THREE.Matrix4();
const _vTargetLocal = new THREE.Vector3();

function computeSkinnedVertexTotalMatrix(
  mesh: THREE.SkinnedMesh,
  index: number,
  outMat: THREE.Matrix4
): boolean {
  const skeleton = mesh.skeleton;
  const geo = mesh.geometry;
  const idxAttr = geo.getAttribute('skinIndex');
  const wgtAttr = geo.getAttribute('skinWeight');
  if (!skeleton || !idxAttr || !wgtAttr) return false;

  const te = outMat.elements;
  te.fill(0);
  let totalW = 0;

  for (let k = 0; k < 4; k++) {
    const w = wgtAttr.getComponent(index, k);
    if (w === 0) continue;
    const bi = idxAttr.getComponent(index, k);
    const bone = skeleton.bones[bi];
    const inv = skeleton.boneInverses[bi];
    if (!bone || !inv) continue;
    _mBone.multiplyMatrices(bone.matrixWorld, inv);
    const be = _mBone.elements;
    for (let j = 0; j < 16; j++) te[j] += be[j] * w;
    totalW += w;
  }

  if (totalW < 1e-6) {
    outMat.identity();
    return false;
  }

  // Exact Three.js SkinnedMesh order: bindMatrixInverse * M_skin * bindMatrix, then mesh.matrixWorld
  _mSkin.copy(outMat);
  outMat.multiplyMatrices(mesh.bindMatrixInverse, _mSkin);
  outMat.multiply(mesh.bindMatrix);
  _mSkin.multiplyMatrices(mesh.matrixWorld, outMat);
  outMat.copy(_mSkin);
  return true;
}

/**
 * Attaches the 4 synchronized anatomical relative morph targets onto ANY mesh
 * (Rocketbox *_body SkinnedMesh, proxyRig garment SkinnedMeshes, connectors, or accessories)
 * while the mesh is in its clean rest pose.
 */
export function attachAnatomicalMorphTargets(
  mesh: THREE.Object3D,
  ctx: AnatomicalMorphContext,
  options: AttachMorphOptions = {}
): void {
  if (!(mesh instanceof THREE.Mesh)) return;
  if (options.skipDeformation) return;

  if (mesh.geometry.userData?.__rbMorphBuilt) {
    // Clone shared accessory geometry (e.g. kamarband drops) so each instance gets its own local morph deltas
    mesh.geometry = mesh.geometry.clone();
  }
  const geo = mesh.geometry;
  const posAttr = geo.getAttribute('position');
  if (!posAttr || typeof posAttr.count !== 'number' || posAttr.count === 0) return;

  mesh.updateWorldMatrix(true, false);
  const isSkinned = mesh instanceof THREE.SkinnedMesh && Boolean(mesh.skeleton);
  const sets = isSkinned
    ? classifyBoneSets((mesh as THREE.SkinnedMesh).skeleton)
    : null;
  if (isSkinned) {
    (mesh as THREE.SkinnedMesh).skeleton.update();
  }

  const skinIdxAttr = geo.getAttribute('skinIndex') as
    | THREE.BufferAttribute
    | THREE.InterleavedBufferAttribute
    | undefined;
  const skinWgtAttr = geo.getAttribute('skinWeight') as
    | THREE.BufferAttribute
    | THREE.InterleavedBufferAttribute
    | undefined;

  const count = posAttr.count;
  const arrWeight = new Float32Array(count * 3);
  const arrShoulder = new Float32Array(count * 3);
  const arrWaist = new Float32Array(count * 3);
  const arrHip = new Float32Array(count * 3);

  const fallbackMatrixInv = mesh.matrixWorld.clone().invert();

  for (let i = 0; i < count; i++) {
    _vLocal.fromBufferAttribute(posAttr, i);

    let hasSkinMat = false;
    if (isSkinned && sets) {
      const skMesh = mesh as THREE.SkinnedMesh;
      _wRest.copy(_vLocal);
      skMesh.applyBoneTransform(i, _wRest);
      _wRest.applyMatrix4(mesh.matrixWorld);
      hasSkinMat = computeSkinnedVertexTotalMatrix(skMesh, i, _mTotal);
      if (hasSkinMat) {
        _mTotalInv.copy(_mTotal).invert();
      }
    } else {
      _wRest.copy(_vLocal).applyMatrix4(mesh.matrixWorld);
    }

    const bw: VertexBoneWeights = sets
      ? getVertexBoneWeights(i, skinIdxAttr, skinWgtAttr, sets, _wRest.x, _wRest.y, ctx, options.isTorsoAttachment)
      : getVertexBoneWeights(
          i,
          undefined,
          undefined,
          {
            posArmBones: new Set(),
            negArmBones: new Set(),
            handBones: new Set(),
            posLegBones: new Set(),
            negLegBones: new Set(),
            footBones: new Set(),
            headNeckBones: new Set(),
          },
          _wRest.x,
          _wRest.y,
          ctx,
          options.isTorsoAttachment
        );

    computeWorldMorphDeltasForVertex(
      _wRest,
      bw,
      ctx,
      _dWeight,
      _dShoulder,
      _dWaist,
      _dHip
    );

    const invMat = hasSkinMat ? _mTotalInv : fallbackMatrixInv;
    const writeDelta = (arr: Float32Array, dWorld: THREE.Vector3) => {
      if (dWorld.lengthSq() < 1e-12) return;
      _vTargetLocal.copy(_wRest).add(dWorld).applyMatrix4(invMat).sub(_vLocal);
      arr[i * 3] = _vTargetLocal.x;
      arr[i * 3 + 1] = _vTargetLocal.y;
      arr[i * 3 + 2] = _vTargetLocal.z;
    };

    writeDelta(arrWeight, _dWeight);
    writeDelta(arrShoulder, _dShoulder);
    writeDelta(arrWaist, _dWaist);
    writeDelta(arrHip, _dHip);
  }

  const attrs = [
    new THREE.BufferAttribute(arrWeight, 3),
    new THREE.BufferAttribute(arrShoulder, 3),
    new THREE.BufferAttribute(arrWaist, 3),
    new THREE.BufferAttribute(arrHip, 3),
  ];

  // Rocketbox *_body ships with 175 zero-filled ARKit facial slots; replace with our 4 clean body morphs.
  if (options.isRocketboxBody || !geo.morphAttributes.position || geo.morphAttributes.position.length === 0) {
    geo.morphAttributes.position = attrs;
    delete geo.morphAttributes.normal;
    geo.morphTargetsRelative = true;

    const dict: Record<string, number> = {};
    BODY_MORPH_NAMES.forEach((name, idx) => {
      dict[name] = idx;
    });
    mesh.morphTargetDictionary = dict;
    mesh.morphTargetInfluences = [0, 0, 0, 0];
    mesh.userData.__rbBodyMorphIndices = [0, 1, 2, 3];
  } else {
    // Preserve any existing morph targets on non-body meshes if ever present
    const startIdx = geo.morphAttributes.position.length;
    geo.morphAttributes.position = [...geo.morphAttributes.position, ...attrs];
    geo.morphTargetsRelative = true;
    if (!mesh.morphTargetDictionary) mesh.morphTargetDictionary = {};
    if (!mesh.morphTargetInfluences) mesh.morphTargetInfluences = new Array(startIdx).fill(0);
    BODY_MORPH_NAMES.forEach((name, idx) => {
      mesh.morphTargetDictionary![name] = startIdx + idx;
      mesh.morphTargetInfluences![startIdx + idx] = 0;
    });
    mesh.userData.__rbBodyMorphIndices = [
      startIdx,
      startIdx + 1,
      startIdx + 2,
      startIdx + 3,
    ];
  }
  geo.userData.__rbMorphBuilt = true;
}

/**
 * Updates the 4 anatomical morph influences across every morphed mesh inside `root` in < 0.05 ms.
 */
export function applyMorphInfluencesToObject(
  root: THREE.Object3D,
  inf: BodyMorphInfluences
): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const indices = obj.userData.__rbBodyMorphIndices as number[] | undefined;
    if (!indices || !obj.morphTargetInfluences) return;
    obj.morphTargetInfluences[indices[0]] = inf.weightInfluence;
    obj.morphTargetInfluences[indices[1]] = inf.shoulderInfluence;
    obj.morphTargetInfluences[indices[2]] = inf.waistInfluence;
    obj.morphTargetInfluences[indices[3]] = inf.hipInfluence;
  });
}
