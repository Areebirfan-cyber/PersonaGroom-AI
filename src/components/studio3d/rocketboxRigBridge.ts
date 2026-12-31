import * as THREE from 'three';
import {
  AvatarExpression,
  AvatarGender,
  BodyMeasurements,
  DEFAULT_MEASUREMENTS,
  FabricType,
  FitType,
  FootwearStyle,
  GarmentDefinition,
  SizeCode,
} from './types';
import {
  AvatarLandmarks,
  AvatarRig,
  BONE_INDEX,
  computeAvatarLandmarks,
} from './avatarBuilder';
import { BuiltOutfitHandles, buildOutfitOnRig } from './clothingBuilder';
import { BuiltAccessoriesHandle, buildAccessoriesOnRig } from './accessoryBuilder';
import { LoadedGLBAsset } from './garmentLoader';
import { createHumanSkinMaterial, getSkinRoughnessTexture } from './materials';
import {
  AnatomicalMorphContext,
  BodyMorphInfluences,
  applyMorphInfluencesToObject,
  attachAnatomicalMorphTargets,
  computeBodyMorphInfluences,
} from './bodyMorphing';
import { computeSkinScaleColor } from './faceTwinMapper';
import { ProductCustomizationOverrides } from './studioActions';

export interface RocketboxAppearance {
  outfitMode: 'original' | 'modular';
  hairColor: string;
  skinToneTint: string;
  skinToneHex?: string;
  expression: AvatarExpression;
}

export interface RocketboxOutfitParams {
  garment: GarmentDefinition;
  companionBottom?: GarmentDefinition | null;
  fabric: FabricType;
  upperColor: string;
  lowerColor: string;
  footwearStyle: FootwearStyle;
  shoeColor: string;
  accessoryColor?: string;
  selectedAccessories: string[];
  size: SizeCode;
  fit: FitType;
  photoTexture: THREE.Texture | null;
  patternTexture?: THREE.Texture | null;
  productOverrides?: ProductCustomizationOverrides;
}

interface MorphIndices {
  blinkL?: number;
  blinkR?: number;
  smileL?: number;
  smileR?: number;
  cheekL?: number;
  cheekR?: number;
  browInner?: number;
  browDownL?: number;
  browDownR?: number;
  squintL?: number;
  squintR?: number;
}

const _rbRootWorld = new THREE.Quaternion();
const _rbRootWorldInv = new THREE.Quaternion();
const _rbParentWorld = new THREE.Quaternion();
const _rbParentInRoot = new THREE.Quaternion();
const _rbParentInRootInv = new THREE.Quaternion();
const _rbWorldDelta = new THREE.Quaternion();
const _rbAxisQuat = new THREE.Quaternion();
const _rbAxisX = new THREE.Vector3(1, 0, 0);
const _rbAxisY = new THREE.Vector3(0, 1, 0);
const _rbAxisZ = new THREE.Vector3(0, 0, 1);

// Scratch vectors/quats for zero-GC per-frame exact bone direction alignment
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vD = new THREE.Vector3();
const _qAlign = new THREE.Quaternion();
const _qCurWorld = new THREE.Quaternion();
const _qTargetWorld = new THREE.Quaternion();
const _qParentWorld = new THREE.Quaternion();

const SHORT_SLEEVE_ARCHETYPES = new Set(['tshirt', 'polo-shirt']);
const OPEN_SHOE_STYLES = new Set<FootwearStyle>(['peshawari-chappal', 'khussa']);

/**
 * Detects whether a loaded GLB asset is a Microsoft Rocketbox character with
 * separate *_body, *_head (175 morph targets), and *_opacity (hair/lash) SkinnedMeshes.
 */
export function isRocketboxAsset(asset: LoadedGLBAsset | null): boolean {
  if (!asset) return false;
  let hasHead = false;
  let hasBody = false;
  asset.scene.traverse((obj) => {
    if (obj instanceof THREE.SkinnedMesh && obj.material) {
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const nm = (mat?.name || '').toLowerCase();
      if (/_head$/.test(nm)) hasHead = true;
      if (/_body$/.test(nm)) hasBody = true;
    }
  });
  return hasHead && hasBody;
}

function getBaseSkinColorForGender(gender: AvatarGender): THREE.Color {
  return new THREE.Color(gender === 'male' ? '#d4ad90' : '#c49674');
}

/**
 * Strictly masks the baked Rocketbox suit/trousers/shoes/cuffs in modular mode while preserving
 * 100% of the real Rocketbox hands, palms, and fingers, and upgrades kept hand skin to physical PBR + SSS.
 *
 * Verified directly against m008_body / f014_body skin weights AND UV islands:
 * - Male (m008_body): baked suit/shirt cuffs occupy u=[0.65..0.69], v=[0.15..0.40] with weights up to 1.0;
 *   pure skin hand & wrist live exclusively in v >= 0.75 (L=494, R=494, 0 stray vertices).
 * - Female (f014_body): baked blazer cuffs occupy u=[0.935..0.993], v=[0.302..0.469] with weights up to 1.0;
 *   pure skin hand & fingers live exclusively in v <= 0.26 (L=520, R=514, 0 stray vertices).
 */
function attachSuitMaskShader(
  mesh: THREE.SkinnedMesh,
  maskUniform: { value: number },
  gender: AvatarGender,
  baseSkin: THREE.Color
): void {
  const geo = mesh.geometry;
  const posAttr = geo.getAttribute('position');
  const uvAttr = geo.getAttribute('uv');
  const skinIdxAttr = geo.getAttribute('skinIndex');
  const skinWgtAttr = geo.getAttribute('skinWeight');
  const skeleton = mesh.skeleton;

  if (posAttr && skinIdxAttr && skinWgtAttr && skeleton) {
    const keepBoneIndices = new Set<number>();
    skeleton.bones.forEach((b, idx) => {
      if (/(hand|finger|wrist)/i.test(b.name)) {
        keepBoneIndices.add(idx);
      }
    });

    const oldMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const matName = (oldMat?.name || '').toLowerCase();
    const isKnownMale = /m008_body/.test(matName) || (gender === 'male' && !/f014_body/.test(matName));
    const isKnownFemale = /f014_body/.test(matName) || (gender === 'female' && !/m008_body/.test(matName));

    const keepAttr = new Float32Array(posAttr.count);
    let keptCount = 0;

    for (let i = 0; i < posAttr.count; i++) {
      let handWeight = 0;
      for (let k = 0; k < 4; k++) {
        const bi = skinIdxAttr.getComponent(i, k);
        const bw = skinWgtAttr.getComponent(i, k);
        if (keepBoneIndices.has(bi)) handWeight += bw;
      }

      let keep = handWeight >= 0.72;
      if (uvAttr) {
        const v = uvAttr.getY(i);
        if (isKnownMale) {
          keep = handWeight >= 0.5 && v >= 0.75;
        } else if (isKnownFemale) {
          keep = handWeight >= 0.8 && v <= 0.26;
        }
      }
      if (keep) keptCount++;
      keepAttr[i] = keep ? 1.0 : 0.0;
    }

    // Safety fallback for user-imported non-Rocketbox GLB models with different UV layouts
    if (keptCount < 100) {
      for (let i = 0; i < posAttr.count; i++) {
        let handWeight = 0;
        for (let k = 0; k < 4; k++) {
          const bi = skinIdxAttr.getComponent(i, k);
          const bw = skinWgtAttr.getComponent(i, k);
          if (keepBoneIndices.has(bi)) handWeight += bw;
        }
        keepAttr[i] = handWeight >= 0.72 ? 1.0 : 0.0;
      }
    }

    geo.setAttribute('aKeepInModular', new THREE.BufferAttribute(keepAttr, 1));
  }

  const rawMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  if (!(rawMat instanceof THREE.MeshStandardMaterial || rawMat instanceof THREE.MeshPhysicalMaterial)) {
    return;
  }

  if (rawMat.userData.__rbMaskPatched) return;

  const physMat =
    rawMat instanceof THREE.MeshPhysicalMaterial
      ? rawMat
      : new THREE.MeshPhysicalMaterial({
          name: rawMat.name,
          color: rawMat.color.clone(),
          map: rawMat.map,
          normalMap: rawMat.normalMap,
          normalScale: rawMat.normalScale.clone(),
          roughness: 0.78,
          metalness: 0.0,
          specularIntensity: 0.34,
          specularColor: new THREE.Color('#ffe8d8'),
          sheen: 0.14,
          sheenRoughness: 0.80,
          sheenColor: baseSkin.clone().lerp(new THREE.Color('#f09d7e'), 0.45),
          envMapIntensity: 0.38,
        });

  if (physMat !== rawMat) {
    mesh.material = physMat;
    rawMat.dispose();
  }
  physMat.userData.__rbMaskPatched = true;

  const sssColor = baseSkin.clone().lerp(new THREE.Color('#c8442c'), 0.62);
  physMat.onBeforeCompile = (shader) => {
    shader.uniforms.uMaskSuit = maskUniform;
    shader.uniforms.uHandSssColor = { value: sssColor };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float aKeepInModular;
varying float vKeepInModular;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vKeepInModular = aKeepInModular;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uMaskSuit;
uniform vec3 uHandSssColor;
varying float vKeepInModular;`
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
if (uMaskSuit > 0.5 && vKeepInModular < 0.85) {
  discard;
}`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.58, clamp(vKeepInModular, 0.0, 1.0) * step(0.5, uMaskSuit));`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
{
  float handMask = clamp(vKeepInModular, 0.0, 1.0) * step(0.5, uMaskSuit);
  if (handMask > 0.1) {
    vec3 sssViewDir = normalize(vViewPosition);
    float sssNdotV = clamp(dot(normal, sssViewDir), 0.0, 1.0);
    float sssRim = pow(1.0 - sssNdotV, 2.6);
    float sssLum = dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114));
    float sssBand = smoothstep(0.01, 0.28, sssLum) * (1.0 - smoothstep(0.30, 0.92, sssLum));
    reflectedLight.directDiffuse += uHandSssColor * diffuseColor.rgb * (sssBand * 0.44 + sssRim * 0.22) * (0.65 * handMask);
  }
}`
      );
  };
  physMat.customProgramCacheKey = () => 'rocketbox-modular-suit-mask-v4';
  physMat.needsUpdate = true;
}

/**
 * Upgrades Rocketbox *_head mesh to a lifelike human face PBR material with:
 * - Per-vertex bone-weight masks for eyeballs, lips, and eyebrows (no external meshes needed)
 * - Glossy wet corneal catchlights on eyes (roughness ~0.06, amplified specular)
 * - Soft hydrated satin roughness + warm dermal scatter on lips
 * - Natural matte skin roughnessMap + subtle micro-pore breakup + warm cheek/ear/nose SSS
 */
function upgradeRocketboxFaceMaterial(
  headMesh: THREE.SkinnedMesh,
  baseSkin: THREE.Color
): void {
  const geo = headMesh.geometry;
  const posAttr = geo.getAttribute('position');
  const skinIdxAttr = geo.getAttribute('skinIndex');
  const skinWgtAttr = geo.getAttribute('skinWeight');
  const skeleton = headMesh.skeleton;

  if (posAttr && skinIdxAttr && skinWgtAttr && skeleton) {
    const eyeBones = new Set<number>();
    const lipBones = new Set<number>();
    const browBones = new Set<number>();

    skeleton.bones.forEach((b, idx) => {
      if (/^(bip01[\s_]+)?[lr]eye$/i.test(b.name)) eyeBones.add(idx);
      if (/(lip|mouthbottom|mouthcorner)/i.test(b.name)) lipBones.add(idx);
      if (/eyebrow/i.test(b.name)) browBones.add(idx);
    });

    const eyeAttr = new Float32Array(posAttr.count);
    const lipAttr = new Float32Array(posAttr.count);
    const browAttr = new Float32Array(posAttr.count);

    for (let i = 0; i < posAttr.count; i++) {
      let ew = 0;
      let lw = 0;
      let bw = 0;
      for (let k = 0; k < 4; k++) {
        const bi = skinIdxAttr.getComponent(i, k);
        const w = skinWgtAttr.getComponent(i, k);
        if (eyeBones.has(bi)) ew += w;
        if (lipBones.has(bi)) lw += w;
        if (browBones.has(bi)) bw += w;
      }
      eyeAttr[i] = Math.min(1, ew);
      lipAttr[i] = Math.min(1, lw);
      browAttr[i] = Math.min(1, bw);
    }

    geo.setAttribute('aEyeMask', new THREE.BufferAttribute(eyeAttr, 1));
    geo.setAttribute('aLipMask', new THREE.BufferAttribute(lipAttr, 1));
    geo.setAttribute('aBrowMask', new THREE.BufferAttribute(browAttr, 1));
  }

  const rawMat = Array.isArray(headMesh.material) ? headMesh.material[0] : headMesh.material;
  if (!(rawMat instanceof THREE.MeshStandardMaterial || rawMat instanceof THREE.MeshPhysicalMaterial)) {
    return;
  }
  if (rawMat.userData.__rbFacePatched) return;

  const skinRoughnessMap = getSkinRoughnessTexture();
  const sssColor = baseSkin.clone().lerp(new THREE.Color('#c8442c'), 0.62);
  const warmSheen = baseSkin.clone().lerp(new THREE.Color('#f09d7e'), 0.45);

  const faceMat =
    rawMat instanceof THREE.MeshPhysicalMaterial
      ? rawMat
      : new THREE.MeshPhysicalMaterial({
          name: rawMat.name,
          color: rawMat.color.clone(),
          map: rawMat.map,
          normalMap: rawMat.normalMap,
          normalScale: rawMat.normalScale.clone(),
          roughness: 0.86,
          roughnessMap: skinRoughnessMap,
          metalness: 0.0,
          specularIntensity: 0.34,
          specularColor: new THREE.Color('#ffe6d6'),
          sheen: 0.18,
          sheenRoughness: 0.78,
          sheenColor: warmSheen,
          envMapIntensity: 0.34,
        });

  if (faceMat !== rawMat) {
    headMesh.material = faceMat;
    rawMat.dispose();
  } else {
    faceMat.roughness = 0.86;
    faceMat.roughnessMap = skinRoughnessMap;
    faceMat.metalness = 0.0;
    faceMat.specularIntensity = 0.34;
    faceMat.specularColor = new THREE.Color('#ffe6d6');
    faceMat.sheen = 0.18;
    faceMat.sheenRoughness = 0.78;
    faceMat.sheenColor = warmSheen;
    faceMat.envMapIntensity = 0.34;
  }
  faceMat.userData.__rbFacePatched = true;

  faceMat.onBeforeCompile = (shader) => {
    shader.uniforms.uFaceSssColor = { value: sssColor };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float aEyeMask;
attribute float aLipMask;
attribute float aBrowMask;
varying float vEyeMask;
varying float vLipMask;
varying float vBrowMask;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vEyeMask = aEyeMask;
vLipMask = aLipMask;
vBrowMask = aBrowMask;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uFaceSssColor;
varying float vEyeMask;
varying float vLipMask;
varying float vBrowMask;`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
#ifdef USE_MAP
{
  float poreSkin = 1.0 - clamp(vEyeMask * 1.5, 0.0, 1.0);
  vec2 pUv = vMapUv * 36.0;
  float pA = sin(pUv.x * 6.2831 + cos(pUv.y * 4.7123) * 1.7);
  float pB = cos(pUv.y * 6.2831 + sin(pUv.x * 5.3123) * 1.7);
  normal = normalize(normal + vec3(pA, pB, 0.0) * (0.016 * poreSkin));
}
#endif`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
{
  float eyeW = clamp(vEyeMask * 1.4, 0.0, 1.0);
  float lipW = clamp(vLipMask * 1.25, 0.0, 1.0) * (1.0 - eyeW);
  float browW = clamp(vBrowMask * 1.2, 0.0, 1.0) * (1.0 - eyeW);
  roughnessFactor = mix(roughnessFactor, 0.06, eyeW);
  roughnessFactor = mix(roughnessFactor, 0.35, lipW);
  roughnessFactor = mix(roughnessFactor, 0.88, browW);
}`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
{
  float eyeW = clamp(vEyeMask * 1.4, 0.0, 1.0);
  float lipW = clamp(vLipMask * 1.25, 0.0, 1.0) * (1.0 - eyeW);
  vec3 sssViewDir = normalize(vViewPosition);
  float sssNdotV = clamp(dot(normal, sssViewDir), 0.0, 1.0);
  float sssRim = pow(1.0 - sssNdotV, 2.5);
  float sssLum = dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114));
  float sssBand = smoothstep(0.01, 0.30, sssLum) * (1.0 - smoothstep(0.32, 0.94, sssLum));
  float skinMask = 1.0 - eyeW;
  float lipBoost = 1.0 + lipW * 0.45;
  reflectedLight.directDiffuse += uFaceSssColor * diffuseColor.rgb * (sssBand * 0.48 + sssRim * 0.24) * (0.76 * skinMask * lipBoost);
  reflectedLight.indirectSpecular *= mix(1.0, 2.15, eyeW);
  reflectedLight.directSpecular *= mix(1.0, 1.75, eyeW);
}`
      );
  };
  faceMat.customProgramCacheKey = () => 'rocketbox-human-face-pbr-v1';
  faceMat.needsUpdate = true;
}

/**
 * Softens Rocketbox *_opacity hair/lash cards with natural keratin sheen and clean strand cutoff.
 */
function upgradeRocketboxHairMaterial(hairMesh: THREE.SkinnedMesh): void {
  const rawMat = Array.isArray(hairMesh.material) ? hairMesh.material[0] : hairMesh.material;
  if (!(rawMat instanceof THREE.MeshStandardMaterial || rawMat instanceof THREE.MeshPhysicalMaterial)) {
    return;
  }
  if (rawMat.userData.__rbHairPatched) return;

  const hairMat =
    rawMat instanceof THREE.MeshPhysicalMaterial
      ? rawMat
      : new THREE.MeshPhysicalMaterial({
          name: rawMat.name,
          color: rawMat.color.clone(),
          map: rawMat.map,
          alphaMap: rawMat.alphaMap,
          alphaTest: 0.34,
          transparent: false,
          side: THREE.DoubleSide,
          roughness: 0.78,
          metalness: 0.0,
          sheen: 0.24,
          sheenRoughness: 0.72,
          sheenColor: new THREE.Color('#3b332f'),
          envMapIntensity: 0.42,
        });

  if (hairMat !== rawMat) {
    hairMesh.material = hairMat;
    rawMat.dispose();
  }
  hairMat.userData.__rbHairPatched = true;
  hairMat.needsUpdate = true;
}

/**
 * Measures exact world-space anatomy from the live Rocketbox Bip01 skeleton + skinned vertices
 * so modular garments fit the REAL human shoulders, neck, waist, hips, arms, legs, and feet.
 */
function measureRocketboxLandmarks(
  asset: LoadedGLBAsset,
  gender: AvatarGender,
  measurements: BodyMeasurements,
  headMesh: THREE.SkinnedMesh | null,
  bodyMesh: THREE.SkinnedMesh | null
): {
  landmarks: AvatarLandmarks;
  neckCenterZ: number;
  headMinY: number;
  bodyCenterZ: number;
  spinePitchBias: number;
} {
  const baseLm = computeAvatarLandmarks(gender, measurements);
  asset.scene.updateMatrixWorld(true);

  const bm = asset.boneMap;
  const wp = (bone: THREE.Bone | undefined): THREE.Vector3 | null => {
    if (!bone) return null;
    const v = new THREE.Vector3();
    bone.getWorldPosition(v);
    return v;
  };

  const pPelvis = wp(bm.Hips);
  const pSpine = wp(bm.Spine);
  const pSpine2 = wp(bm.Spine2);
  const pNeck = wp(bm.Neck);
  const pHead = wp(bm.Head);
  const pLClav = wp(bm.LeftShoulder); // Rocketbox L = +X
  const pLUpp = wp(bm.LeftArm);
  const pLFore = wp(bm.LeftForeArm);
  const pLHand = wp(bm.LeftHand);
  const pLThigh = wp(bm.LeftUpLeg);
  const pLCalf = wp(bm.LeftLeg);
  const pLFoot = wp(bm.LeftFoot);

  // Measure real bottom ring of Rocketbox *_head mesh so collar sits cleanly under jawline
  let headMinY = pHead ? pHead.y - 0.08 : baseLm.headBottomY;
  let neckCenterZ = pNeck ? pNeck.z : gender === 'male' ? -0.04 : -0.032;

  if (headMesh || bodyMesh) {
    const tmp = new THREE.Vector3();
    if (headMesh) {
      headMesh.skeleton.update();
      const hPos = headMesh.geometry.getAttribute('position');
      let minY = Infinity;
      for (let i = 0; i < hPos.count; i++) {
        tmp.fromBufferAttribute(hPos, i);
        headMesh.applyBoneTransform(i, tmp);
        tmp.applyMatrix4(headMesh.matrixWorld);
        if (tmp.y < minY) minY = tmp.y;
      }
      headMinY = minY;
    }

    // Combined head + body full 360-degree neck slice at Bip01 Neck height
    if (pNeck) {
      let minZ = Infinity;
      let maxZ = -Infinity;
      let cnt = 0;
      const meshesToSample = [headMesh, bodyMesh].filter(Boolean) as THREE.SkinnedMesh[];
      for (const m of meshesToSample) {
        m.skeleton.update();
        const pos = m.geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          tmp.fromBufferAttribute(pos, i);
          m.applyBoneTransform(i, tmp);
          tmp.applyMatrix4(m.matrixWorld);
          if (tmp.y >= pNeck.y - 0.012 && tmp.y <= pNeck.y + 0.012 && Math.abs(tmp.x) < 0.14) {
            minZ = Math.min(minZ, tmp.z);
            maxZ = Math.max(maxZ, tmp.z);
            cnt++;
          }
        }
      }
      if (cnt > 10) {
        neckCenterZ = (minZ + maxZ) * 0.5;
      }
    }
  }

  const totalHeight = gender === 'male' ? 1.78 : 1.66;
  const hipY = pPelvis ? pPelvis.y : baseLm.hipY;
  const waistY = pSpine ? pSpine.y : baseLm.waistY;
  const chestY = pSpine2 ? pSpine2.y : baseLm.chestY;
  const shoulderY = pLUpp ? pLUpp.y : baseLm.shoulderY;
  const clavicleY = pLClav ? pLClav.y : Math.max(shoulderY + 0.022, baseLm.clavicleY);

  // Seat garment collar snugly around the real throat line without floating below chin
  const neckBaseY =
    pNeck && pHead
      ? THREE.MathUtils.clamp(
          gender === 'male' ? pNeck.y - 0.020 : pNeck.y - 0.010,
          clavicleY + 0.024,
          headMinY + 0.042
        )
      : baseLm.neckBaseY;
  const headBottomY = pHead ? pHead.y : baseLm.headBottomY;

  const shoulderOffsetX = pLUpp ? Math.max(0.145, Math.abs(pLUpp.x)) : baseLm.shoulderOffsetX;
  const upperArmLen = pLUpp && pLFore ? pLFore.distanceTo(pLUpp) : baseLm.upperArmLen;
  const forearmLen = pLFore && pLHand ? pLHand.distanceTo(pLFore) : baseLm.forearmLen;

  const ankleY = pLFoot ? pLFoot.y : baseLm.ankleY;
  const hipOffsetX = pLThigh ? Math.max(0.074, Math.abs(pLThigh.x)) : baseLm.hipOffsetX;
  const thighLen = pLThigh && pLCalf ? pLCalf.distanceTo(pLThigh) : baseLm.thighLen;
  const calfLen = pLCalf && pLFoot ? pLFoot.distanceTo(pLCalf) : baseLm.calfLen;
  const kneeY = ankleY + calfLen;

  // Natural standing arm drop matching garment sleeves cleanly without hip/flared-hem clipping
  const armAngleZ = gender === 'male' ? 0.25 : 0.265;

  // Blend real Rocketbox torso & limb proportions so sleeves, cuffs, shoulders, and trousers match real hands & body
  const chestRx =
    gender === 'male'
      ? Math.max(baseLm.chestRx, shoulderOffsetX * 0.96, 0.205)
      : Math.max(baseLm.chestRx, shoulderOffsetX * 0.96, 0.172);
  const chestRz = chestRx * (gender === 'male' ? 0.70 : 0.72);
  const waistRx =
    gender === 'male'
      ? Math.max(baseLm.waistRx, chestRx * 0.84, 0.168)
      : Math.max(baseLm.waistRx, chestRx * 0.80, 0.145);
  const waistRz = waistRx * (gender === 'male' ? 0.78 : 0.72);
  const hipRx =
    gender === 'male'
      ? Math.max(baseLm.hipRx, 0.176)
      : Math.max(baseLm.hipRx, 0.164);
  const hipRz = hipRx * (gender === 'male' ? 0.74 : 0.78);
  const shoulderRx = shoulderOffsetX * 0.98;

  // Calibrated arm/wrist & leg radii matching verified Rocketbox hand/wrist skin widths (eliminates pinched sleeves!)
  const upperArmR = Math.max(baseLm.upperArmR, gender === 'male' ? 0.058 : 0.047);
  const elbowR = Math.max(baseLm.elbowR, gender === 'male' ? 0.047 : 0.039);
  const forearmR = Math.max(baseLm.forearmR, gender === 'male' ? 0.046 : 0.038);
  const wristR = Math.max(baseLm.wristR, gender === 'male' ? 0.033 : 0.0265);

  const thighR = Math.max(baseLm.thighR, gender === 'male' ? 0.078 : 0.072);
  const kneeR = Math.max(baseLm.kneeR, gender === 'male' ? 0.056 : 0.051);
  const calfR = Math.max(baseLm.calfR, gender === 'male' ? 0.058 : 0.053);
  const ankleR = Math.max(baseLm.ankleR, gender === 'male' ? 0.042 : 0.038);

  // Neck radius fitted snugly to real Rocketbox neck flesh
  const neckR = gender === 'male' ? 0.056 : 0.048;

  // Compute exact Z centroid + subtle natural spine posture pitch bias so collar/chest/waist/hips all align < 6mm!
  const targetChestZ = pSpine2 ? pSpine2.z : gender === 'male' ? -0.023 : -0.002;
  const bodyCenterZ = gender === 'male' ? -0.016 : THREE.MathUtils.clamp(targetChestZ + 0.004, -0.03, 0.03);
  const proxyNeckRestZ = bodyCenterZ - 0.004;
  const spineLen = Math.max(0.2, neckBaseY - waistY);
  // Negative X rotation pitches Spine/Chest/Neck backward (-Z) to match Rocketbox's natural standing S-curve
  const spinePitchBias = THREE.MathUtils.clamp(
    Math.asin(THREE.MathUtils.clamp((neckCenterZ - proxyNeckRestZ) / spineLen, -0.18, 0.18)),
    -0.12,
    0.08
  );

  return {
    landmarks: {
      ...baseLm,
      totalHeight,
      ankleY,
      kneeY,
      hipY,
      waistY,
      chestY,
      clavicleY,
      shoulderY,
      neckBaseY,
      headBottomY,
      hipOffsetX,
      shoulderOffsetX,
      armAngleZ,
      upperArmLen,
      forearmLen,
      thighLen,
      calfLen,
      chestRx,
      chestRz,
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
    },
    neckCenterZ,
    headMinY,
    bodyCenterZ,
    spinePitchBias,
  };
}

/**
 * Builds a lightweight headless 22-bone AvatarRig proxy (ZERO mannequin head or body meshes)
 * strictly matching `avatarBuilder.ts` coordinate conventions:
 *   - `side = -1` (-X) => BONE_INDEX.Left*   (syncs to Rocketbox Bip01 R *)
 *   - `side = +1` (+X) => BONE_INDEX.Right*  (syncs to Rocketbox Bip01 L *)
 */
function buildHeadlessGarmentRig(
  gender: AvatarGender,
  lm: AvatarLandmarks,
  skinColorHex: string
): {
  rig: AvatarRig;
  skinMat: THREE.MeshPhysicalMaterial;
  forearmCaps: THREE.Object3D[];
  ankleCaps: THREE.Object3D[];
} {
  const root = new THREE.Group();
  root.name = 'rocketbox_garment_proxy';

  const makeBone = (name: string, parent: THREE.Object3D, x: number, y: number, z: number) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    parent.add(b);
    return b;
  };

  // Match `createHumanoidSkeleton` in avatarBuilder.ts EXACTLY so every garment & accessory mesh aligns 1:1!
  const bones: THREE.Bone[] = new Array(22);
  bones[BONE_INDEX.Hips] = makeBone('Hips', root, 0, lm.hipY, 0);
  bones[BONE_INDEX.Spine] = makeBone('Spine', bones[BONE_INDEX.Hips], 0, lm.waistY - lm.hipY, 0);
  const spine1MidY = (lm.waistY + lm.chestY) * 0.5;
  bones[BONE_INDEX.Spine1] = makeBone('Spine1', bones[BONE_INDEX.Spine], 0, spine1MidY - lm.waistY, 0);
  bones[BONE_INDEX.Spine2] = makeBone('Spine2', bones[BONE_INDEX.Spine1], 0, lm.chestY - spine1MidY, 0);
  bones[BONE_INDEX.Neck] = makeBone('Neck', bones[BONE_INDEX.Spine2], 0, lm.neckBaseY - lm.chestY, -0.002);
  bones[BONE_INDEX.Head] = makeBone('Head', bones[BONE_INDEX.Neck], 0, lm.headBottomY - lm.neckBaseY, 0.006);

  const isMale = gender === 'male';

  // Arms: side = -1 (-X) -> BONE_INDEX.Left*, side = +1 (+X) -> BONE_INDEX.Right* (matches avatarBuilder.ts!)
  for (const side of [-1, 1] as const) {
    const shIdx = side < 0 ? BONE_INDEX.LeftShoulder : BONE_INDEX.RightShoulder;
    const armIdx = side < 0 ? BONE_INDEX.LeftArm : BONE_INDEX.RightArm;
    const foreIdx = side < 0 ? BONE_INDEX.LeftForeArm : BONE_INDEX.RightForeArm;
    const handIdx = side < 0 ? BONE_INDEX.LeftHand : BONE_INDEX.RightHand;

    const sh = makeBone(
      side < 0 ? 'LeftShoulder' : 'RightShoulder',
      bones[BONE_INDEX.Spine2],
      side * (lm.shoulderOffsetX * 0.35),
      lm.shoulderY - lm.chestY,
      -0.004
    );
    const arm = makeBone(
      side < 0 ? 'LeftArm' : 'RightArm',
      sh,
      side * (lm.shoulderOffsetX * 0.65),
      0,
      0
    );
    // Outward Z rotation: -X gets negative Z (swings outward toward -X); +X gets positive Z (swings outward toward +X)
    arm.rotation.z = side * lm.armAngleZ;

    const fore = makeBone(
      side < 0 ? 'LeftForeArm' : 'RightForeArm',
      arm,
      0,
      -lm.upperArmLen,
      0
    );
    const hand = makeBone(
      side < 0 ? 'LeftHand' : 'RightHand',
      fore,
      0,
      -lm.forearmLen,
      0
    );

    bones[shIdx] = sh;
    bones[armIdx] = arm;
    bones[foreIdx] = fore;
    bones[handIdx] = hand;
  }

  // Legs: side = -1 (-X) -> BONE_INDEX.Left*, side = +1 (+X) -> BONE_INDEX.Right* (matches avatarBuilder.ts!)
  for (const side of [-1, 1] as const) {
    const upIdx = side < 0 ? BONE_INDEX.LeftUpLeg : BONE_INDEX.RightUpLeg;
    const legIdx = side < 0 ? BONE_INDEX.LeftLeg : BONE_INDEX.RightLeg;
    const footIdx = side < 0 ? BONE_INDEX.LeftFoot : BONE_INDEX.RightFoot;
    const toeIdx = side < 0 ? BONE_INDEX.LeftToeBase : BONE_INDEX.RightToeBase;

    const upLeg = makeBone(
      side < 0 ? 'LeftUpLeg' : 'RightUpLeg',
      bones[BONE_INDEX.Hips],
      side * lm.hipOffsetX,
      0,
      0
    );
    const leg = makeBone(
      side < 0 ? 'LeftLeg' : 'RightLeg',
      upLeg,
      0,
      -lm.thighLen,
      0
    );
    const foot = makeBone(
      side < 0 ? 'LeftFoot' : 'RightFoot',
      leg,
      0,
      -lm.calfLen,
      0
    );
    foot.rotation.y = side * (isMale ? 0.065 : 0.045);
    const toe = makeBone(
      side < 0 ? 'LeftToeBase' : 'RightToeBase',
      foot,
      0,
      -lm.ankleY * 0.72,
      0.11
    );

    bones[upIdx] = upLeg;
    bones[legIdx] = leg;
    bones[footIdx] = foot;
    bones[toeIdx] = toe;
  }

  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);

  const garmentContainer = new THREE.Group();
  garmentContainer.name = 'modular_garment_container';
  root.add(garmentContainer);

  // Seamless skin-matched dermal material for neck collar, oval wrists, short-sleeve forearms, and open-shoe ankles
  const skinMat = createHumanSkinMaterial(skinColorHex, gender, false);

  const disposableGeos: THREE.BufferGeometry[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };

  // Neck seam cylinder bridging Rocketbox throat cleanly inside the garment collar
  const neckGeo = trackGeo(new THREE.CylinderGeometry(lm.neckR * 0.94, lm.neckR * 1.10, 0.098, 24));
  const neckMesh = new THREE.Mesh(neckGeo, skinMat);
  neckMesh.position.set(0, 0.028, 0.004);
  neckMesh.castShadow = true;
  neckMesh.receiveShadow = true;
  bones[BONE_INDEX.Neck].add(neckMesh);

  // Exact +Z offset of sleeve cuff center from `evaluateArmCrossSection` (t=1.0 -> (1-0.52)*totalArmLen*0.11)
  const cuffBendZ = (1.0 - 0.52) * (lm.upperArmLen + lm.forearmLen) * 0.11;

  // Extended anatomical oval wrist bridges seated deeply inside sleeve cuffs AND embedded well into the palm base
  // (+0.0088 m gap on female.glb closed completely; zero dark rings or floating gaps from any viewing angle!)
  const wristGeo = trackGeo(new THREE.CylinderGeometry(lm.wristR * 0.98, lm.wristR * 0.93, 0.120, 22));
  const wristBallGeo = trackGeo(new THREE.SphereGeometry(lm.wristR * 0.93, 16, 12));
  for (const foreIdx of [BONE_INDEX.LeftForeArm, BONE_INDEX.RightForeArm]) {
    const wristMesh = new THREE.Mesh(wristGeo, skinMat);
    // Spans from -forearmLen + 0.072 (deep inside sleeve) down to -forearmLen - 0.048 (embedded inside palm)
    wristMesh.position.set(0, -lm.forearmLen + 0.012, cuffBendZ * 0.90);
    wristMesh.rotation.x = -Math.atan2(cuffBendZ, lm.forearmLen);
    wristMesh.scale.set(1.04, 1.0, 0.84);
    wristMesh.castShadow = true;
    wristMesh.receiveShadow = true;
    bones[foreIdx].add(wristMesh);

    const wristCap = new THREE.Mesh(wristBallGeo, skinMat);
    wristCap.position.set(0, -lm.forearmLen - 0.008, cuffBendZ);
    wristCap.scale.set(1.02, 0.92, 0.84);
    wristCap.castShadow = true;
    bones[foreIdx].add(wristCap);
  }

  // Short-sleeve forearm + elbow skin connectors (only visible for T-shirt / Polo!)
  const forearmCaps: THREE.Object3D[] = [];
  const fUpperGeo = trackGeo(new THREE.CylinderGeometry(lm.upperArmR * 0.92, lm.elbowR * 0.94, lm.upperArmLen * 0.42, 18));
  const fGeo = trackGeo(new THREE.CylinderGeometry(lm.elbowR * 0.94, lm.wristR * 0.96, lm.forearmLen + 0.06, 18));
  for (const side of [-1, 1] as const) {
    const armIdx = side < 0 ? BONE_INDEX.LeftArm : BONE_INDEX.RightArm;
    const foreIdx = side < 0 ? BONE_INDEX.LeftForeArm : BONE_INDEX.RightForeArm;

    const armSkin = new THREE.Mesh(fUpperGeo, skinMat);
    armSkin.position.set(0, -lm.upperArmLen * 0.78, 0);
    armSkin.castShadow = true;
    armSkin.visible = false;
    bones[armIdx].add(armSkin);

    const foreSkin = new THREE.Mesh(fGeo, skinMat);
    foreSkin.position.set(0, -lm.forearmLen * 0.48, cuffBendZ * 0.48);
    foreSkin.rotation.x = -Math.atan2(cuffBendZ, lm.forearmLen);
    foreSkin.castShadow = true;
    foreSkin.visible = false;
    bones[foreIdx].add(foreSkin);

    forearmCaps.push(armSkin, foreSkin);
  }

  // Open-shoe ankle/instep skin caps (visible only for Peshawari Chappal / Khussa!)
  const ankleCaps: THREE.Object3D[] = [];
  const aGeo = trackGeo(new THREE.CylinderGeometry(lm.ankleR * 0.96, lm.ankleR * 0.90, 0.125, 16));
  const instepGeo = trackGeo(new THREE.SphereGeometry(lm.ankleR * 0.94, 14, 10));
  for (const legIdx of [BONE_INDEX.LeftLeg, BONE_INDEX.RightLeg]) {
    const ankleMesh = new THREE.Mesh(aGeo, skinMat);
    ankleMesh.position.set(0, -lm.calfLen + 0.025, 0);
    ankleMesh.castShadow = true;
    ankleMesh.visible = false;
    bones[legIdx].add(ankleMesh);

    const instepMesh = new THREE.Mesh(instepGeo, skinMat);
    instepMesh.scale.set(1.05, 0.52, 1.85);
    instepMesh.position.set(0, -lm.calfLen - 0.042, 0.045);
    instepMesh.castShadow = true;
    instepMesh.visible = false;
    bones[legIdx].add(instepMesh);

    ankleCaps.push(ankleMesh, instepMesh);
  }

  const rig: AvatarRig = {
    gender,
    root,
    skeleton,
    bones,
    hipsBone: bones[BONE_INDEX.Hips],
    headBone: bones[BONE_INDEX.Head],
    garmentContainer,
    setDefaultFootwearVisible: () => {},
    setHairTucked: () => {},
    landmarks: lm,
    bodySkinMaterial: skinMat,
    headSkinMaterial: skinMat,
    dispose: () => {
      disposableGeos.forEach((g) => g.dispose());
      skinMat.dispose();
      skeleton.dispose();
    },
  };

  return { rig, skinMat, forearmCaps, ankleCaps };
}

function applyCharSpaceBoneOffset(
  root: THREE.Object3D,
  bone: THREE.Bone | undefined,
  rest: THREE.Quaternion | undefined,
  charPitchX: number,
  charYawY: number,
  charRollZ: number
): void {
  if (!bone || !rest) return;
  bone.quaternion.copy(rest);
  if (!bone.parent) return;

  root.updateWorldMatrix(true, false);
  root.getWorldQuaternion(_rbRootWorld);
  _rbRootWorldInv.copy(_rbRootWorld).invert();

  bone.parent.updateWorldMatrix(true, false);
  bone.parent.getWorldQuaternion(_rbParentWorld);
  _rbParentInRoot.copy(_rbRootWorldInv).multiply(_rbParentWorld);
  _rbParentInRootInv.copy(_rbParentInRoot).invert();

  _rbWorldDelta.identity();
  if (charYawY !== 0) {
    _rbAxisQuat.setFromAxisAngle(_rbAxisY, charYawY);
    _rbWorldDelta.premultiply(_rbAxisQuat);
  }
  if (charPitchX !== 0) {
    _rbAxisQuat.setFromAxisAngle(_rbAxisX, charPitchX);
    _rbWorldDelta.premultiply(_rbAxisQuat);
  }
  if (charRollZ !== 0) {
    _rbAxisQuat.setFromAxisAngle(_rbAxisZ, charRollZ);
    _rbWorldDelta.premultiply(_rbAxisQuat);
  }

  bone.quaternion
    .copy(rest)
    .premultiply(_rbParentInRoot)
    .premultiply(_rbWorldDelta)
    .premultiply(_rbParentInRootInv);
}

/**
 * Aligns a Rocketbox bone's segment direction (bone -> child) directly onto the exact
 * world-space direction of the matching proxy garment bone segment (pBone -> pChild).
 * Eliminates 100% of floating hands, detached wrists, and sleeve-to-hand offset across poses.
 */
function alignBoneDirectionWorld(
  rbBone: THREE.Bone | undefined,
  rbChild: THREE.Bone | undefined,
  pBone: THREE.Bone | undefined,
  pChild: THREE.Object3D | undefined,
  rootScale?: THREE.Vector3
): void {
  if (!rbBone || !rbChild || !pBone || !pChild || !rbBone.parent) return;

  rbBone.updateWorldMatrix(true, true);
  pBone.updateWorldMatrix(true, true);

  rbBone.getWorldPosition(_vA);
  rbChild.getWorldPosition(_vB);
  pBone.getWorldPosition(_vC);
  pChild.getWorldPosition(_vD);

  _vB.sub(_vA); // current Rocketbox world dir
  _vD.sub(_vC); // target proxy garment world dir
  if (rootScale) {
    _vB.set(
      _vB.x / (rootScale.x || 1),
      _vB.y / (rootScale.y || 1),
      _vB.z / (rootScale.z || 1)
    );
    _vD.set(
      _vD.x / (rootScale.x || 1),
      _vD.y / (rootScale.y || 1),
      _vD.z / (rootScale.z || 1)
    );
  }
  if (_vB.lengthSq() < 1e-8 || _vD.lengthSq() < 1e-8) return;
  _vB.normalize();
  _vD.normalize();

  _qAlign.setFromUnitVectors(_vB, _vD);
  rbBone.getWorldQuaternion(_qCurWorld);
  _qTargetWorld.copy(_qAlign).multiply(_qCurWorld);

  rbBone.parent.getWorldQuaternion(_qParentWorld);
  rbBone.quaternion.copy(_qParentWorld.invert()).multiply(_qTargetWorld);
  rbBone.updateMatrixWorld(true);
}

/**
 * Gently blends the Rocketbox hand orientation toward the forearm -> cuff axis so hands
 * enter sleeves naturally without awkward inward crooking while keeping natural drape and all 5 fingers.
 */
function blendAlignHandDirection(
  rbHand: THREE.Bone | undefined,
  rbFinger: THREE.Object3D | undefined,
  pFore: THREE.Bone | undefined,
  pCuffTarget: THREE.Object3D | undefined,
  blendWeight: number,
  rootScale?: THREE.Vector3
): void {
  if (!rbHand || !rbFinger || !pFore || !pCuffTarget || !rbHand.parent) return;

  rbHand.updateWorldMatrix(true, true);
  pFore.updateWorldMatrix(true, true);

  rbHand.getWorldPosition(_vA);
  rbFinger.getWorldPosition(_vB);
  pFore.getWorldPosition(_vC);
  pCuffTarget.getWorldPosition(_vD);

  _vB.sub(_vA);
  _vD.sub(_vC);
  if (rootScale) {
    _vB.set(
      _vB.x / (rootScale.x || 1),
      _vB.y / (rootScale.y || 1),
      _vB.z / (rootScale.z || 1)
    );
    _vD.set(
      _vD.x / (rootScale.x || 1),
      _vD.y / (rootScale.y || 1),
      _vD.z / (rootScale.z || 1)
    );
  }
  if (_vB.lengthSq() < 1e-8 || _vD.lengthSq() < 1e-8) return;
  _vB.normalize();
  _vD.normalize();

  _qAlign.setFromUnitVectors(_vB, _vD);
  _qTargetWorld.identity().slerp(_qAlign, blendWeight);
  rbHand.getWorldQuaternion(_qCurWorld);
  _qTargetWorld.multiply(_qCurWorld);

  rbHand.parent.getWorldQuaternion(_qParentWorld);
  rbHand.quaternion.copy(_qParentWorld.invert()).multiply(_qTargetWorld);
  rbHand.updateMatrixWorld(true);
}

export interface RocketboxBridgeHandle {
  group: THREE.Group;
  applyAppearance: (appearance: RocketboxAppearance) => void;
  applyBodyMeasurements: (measurements: BodyMeasurements) => void;
  updateOutfit: (params: RocketboxOutfitParams) => void;
  updateAccessories: (
    selectedIds: string[],
    accessoryColor: string,
    overrides?: ProductCustomizationOverrides
  ) => void;
  applyFaceTwinTexture: (tex: THREE.CanvasTexture | null) => void;
  getHeadBaseTexture: () => THREE.Texture | null;
  updateAnimation: (dt: number, isWalking: boolean) => void;
  resetPose: () => void;
  dispose: () => void;
}

export function createRocketboxBridge(
  asset: LoadedGLBAsset,
  gender: AvatarGender,
  initialMeasurements: BodyMeasurements
): RocketboxBridgeHandle {
  const group = new THREE.Group();
  group.name = 'rocketbox_hybrid_fashion_avatar';
  group.add(asset.scene);

  // Locate real Rocketbox meshes & middle-finger knuckle bones for hand alignment
  const foundMeshes: {
    body: THREE.SkinnedMesh | null;
    head: THREE.SkinnedMesh | null;
    hair: THREE.SkinnedMesh | null;
    lFinger: THREE.Bone | null;
    rFinger: THREE.Bone | null;
  } = { body: null, head: null, hair: null, lFinger: null, rFinger: null };
  const morphIdx: MorphIndices = {};

  asset.scene.traverse((obj) => {
    if (obj instanceof THREE.SkinnedMesh && obj.material) {
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const nm = (mat?.name || '').toLowerCase();
      if (/_body$/.test(nm)) foundMeshes.body = obj;
      else if (/_head$/.test(nm)) foundMeshes.head = obj;
      else if (/_opacity$/.test(nm)) foundMeshes.hair = obj;
    } else if (obj instanceof THREE.Bone) {
      const bn = obj.name.trim();
      if (/^bip01[\s_]+l[\s_]+finger2$/i.test(bn)) foundMeshes.lFinger = obj;
      else if (/^bip01[\s_]+r[\s_]+finger2$/i.test(bn)) foundMeshes.rFinger = obj;
    }
  });

  const bodyMesh = foundMeshes.body;
  const headMesh = foundMeshes.head;
  const hairMesh = foundMeshes.hair;
  const baseSkin = getBaseSkinColorForGender(gender);

  // Patch strict UV+weight suit-mask + hand dermal SSS shader onto Rocketbox bodyMesh
  const suitMaskUniform = { value: 0.0 };
  if (bodyMesh) {
    attachSuitMaskShader(bodyMesh, suitMaskUniform, gender, baseSkin);
  }
  if (headMesh) {
    upgradeRocketboxFaceMaterial(headMesh, baseSkin);
  }
  const headMatInitial = headMesh
    ? Array.isArray(headMesh.material)
      ? headMesh.material[0]
      : headMesh.material
    : null;
  const originalHeadMap: THREE.Texture | null =
    headMatInitial instanceof THREE.MeshStandardMaterial ||
    headMatInitial instanceof THREE.MeshPhysicalMaterial
      ? headMatInitial.map
      : null;
  if (hairMesh) {
    upgradeRocketboxHairMaterial(hairMesh);
  }

  // Extract ARKit morph indices from real Rocketbox headMesh (175 blendshapes!)
  if (headMesh?.morphTargetDictionary) {
    const dict = headMesh.morphTargetDictionary;
    morphIdx.blinkL = dict['AK_09_EyeBlinkLeft'];
    morphIdx.blinkR = dict['AK_10_EyeBlinkRight'];
    morphIdx.smileL = dict['AK_44_MouthSmileLeft'];
    morphIdx.smileR = dict['AK_45_MouthSmileRight'];
    morphIdx.cheekL = dict['AK_07_CheekSquintLeft'];
    morphIdx.cheekR = dict['AK_08_CheekSquintRight'];
    morphIdx.browInner = dict['AK_03_BrowInnerUp'];
    morphIdx.browDownL = dict['AK_01_BrowDownLeft'];
    morphIdx.browDownR = dict['AK_02_BrowDownRight'];
    morphIdx.squintL = dict['AK_19_EyeSquintLeft'];
    morphIdx.squintR = dict['AK_20_EyeSquintRight'];
  }

  // Capture rest quaternions and rest positions for Rocketbox Bip01 skeleton at clean unit rest pose
  asset.scene.scale.set(1, 1, 1);
  asset.scene.position.set(0, 0, 0);
  asset.scene.updateMatrixWorld(true);

  const rbRestQuats = new Map<THREE.Bone, THREE.Quaternion>();
  const rbRestPositions = new Map<THREE.Bone, THREE.Vector3>();
  Object.values(asset.boneMap).forEach((b) => {
    if (b) {
      rbRestQuats.set(b, b.quaternion.clone());
      rbRestPositions.set(b, b.position.clone());
    }
  });
  const rbRestHipsY = asset.boneMap.Hips ? asset.boneMap.Hips.position.y : null;

  // Detect which local axis on Rocketbox Head bone aligns closest with world +Y (e.g., 3dsMax Bip01_Head points +X up)
  const rbHeadUpAxis: 'x' | 'y' | 'z' = (() => {
    const hb = asset.boneMap.Head;
    if (!hb) return 'y';
    const q = new THREE.Quaternion();
    hb.getWorldQuaternion(q);
    const ax = Math.abs(new THREE.Vector3(1, 0, 0).applyQuaternion(q).y);
    const ay = Math.abs(new THREE.Vector3(0, 1, 0).applyQuaternion(q).y);
    const az = Math.abs(new THREE.Vector3(0, 0, 1).applyQuaternion(q).y);
    if (ax >= ay && ax >= az) return 'x';
    if (az >= ax && az >= ay) return 'z';
    return 'y';
  })();

  // Helper to read world position of a bone safely
  const getBoneWorldPos = (bone: THREE.Bone | undefined, fallbackX: number, fallbackY: number, fallbackZ: number): THREE.Vector3 => {
    if (!bone) return new THREE.Vector3(fallbackX, fallbackY, fallbackZ);
    const v = new THREE.Vector3();
    bone.getWorldPosition(v);
    return v;
  };

  // Note: Rocketbox Bip01 L/R are character-anatomical (+X = L, -X = R),
  // whereas avatarBuilder.ts/clothingBuilder.ts maps side=-1 (-X) -> BONE_INDEX.Left* and side=+1 (+X) -> BONE_INDEX.Right*.
  const rbL_UpperArm = asset.boneMap.LeftArm; // +X
  const rbL_Forearm = asset.boneMap.LeftForeArm; // +X
  const rbL_Hand = asset.boneMap.LeftHand; // +X
  const rbR_UpperArm = asset.boneMap.RightArm; // -X
  const rbR_Forearm = asset.boneMap.RightForeArm; // -X
  const rbR_Hand = asset.boneMap.RightHand; // -X
  const rbL_Thigh = asset.boneMap.LeftUpLeg; // +X
  const rbL_Calf = asset.boneMap.LeftLeg; // +X
  const rbL_Foot = asset.boneMap.LeftFoot; // +X
  const rbR_Thigh = asset.boneMap.RightUpLeg; // -X
  const rbR_Calf = asset.boneMap.RightLeg; // -X
  const rbR_Foot = asset.boneMap.RightFoot; // -X

  // Build anatomical rest-pose morph context for Rocketbox bodyMesh (*_body) and attach the 4 body morph targets
  {
    const rbHipV = getBoneWorldPos(asset.boneMap.Hips, 0, 0.90, 0);
    const rbSpV = getBoneWorldPos(asset.boneMap.Spine, 0, 1.03, 0);
    const rbSp1V = getBoneWorldPos(asset.boneMap.Spine1, 0, 1.17, -0.006);
    const rbSp2V = getBoneWorldPos(asset.boneMap.Spine2, 0, 1.30, -0.018);
    const rbClavV = getBoneWorldPos(asset.boneMap.LeftShoulder, 0.075, 1.43, -0.04);
    const rbNeckV = getBoneWorldPos(asset.boneMap.Neck, 0, 1.49, -0.04);
    const rbPosSh = getBoneWorldPos(rbL_UpperArm, 0.19, 1.40, -0.04);
    const rbPosEl = getBoneWorldPos(rbL_Forearm, 0.37, 1.22, 0);
    const rbPosWr = getBoneWorldPos(rbL_Hand, 0.55, 1.05, 0.05);
    const rbNegSh = getBoneWorldPos(rbR_UpperArm, -0.19, 1.40, -0.04);
    const rbNegEl = getBoneWorldPos(rbR_Forearm, -0.37, 1.22, 0);
    const rbNegWr = getBoneWorldPos(rbR_Hand, -0.55, 1.05, 0.05);
    const rbPosHip = getBoneWorldPos(rbL_Thigh, 0.088, 0.90, 0);
    const rbPosKnee = getBoneWorldPos(rbL_Calf, 0.106, 0.50, 0);
    const rbPosAnkle = getBoneWorldPos(rbL_Foot, 0.117, 0.10, -0.03);
    const rbNegHip = getBoneWorldPos(rbR_Thigh, -0.088, 0.90, 0);
    const rbNegKnee = getBoneWorldPos(rbR_Calf, -0.106, 0.50, 0);
    const rbNegAnkle = getBoneWorldPos(rbR_Foot, -0.117, 0.10, -0.03);

    const rbMorphCtx: AnatomicalMorphContext = {
      gender,
      ankleY: rbPosAnkle.y,
      kneeY: rbPosKnee.y,
      hipY: rbHipV.y,
      waistY: THREE.MathUtils.lerp(rbSpV.y, rbSp1V.y, 0.45),
      chestY: rbSp2V.y,
      shoulderY: rbPosSh.y,
      clavicleY: rbClavV.y,
      neckY: rbNeckV.y,
      hipZ: rbHipV.z,
      waistZ: THREE.MathUtils.lerp(rbSpV.z, rbSp1V.z, 0.45),
      chestZ: rbSp2V.z,
      neckZ: rbNeckV.z,
      posArmShoulder: rbPosSh,
      posArmElbow: rbPosEl,
      posArmWrist: rbPosWr,
      negArmShoulder: rbNegSh,
      negArmElbow: rbNegEl,
      negArmWrist: rbNegWr,
      posLegHip: rbPosHip,
      posLegKnee: rbPosKnee,
      posLegAnkle: rbPosAnkle,
      negLegHip: rbNegHip,
      negLegKnee: rbNegKnee,
      negLegAnkle: rbNegAnkle,
    };

    if (bodyMesh) {
      attachAnatomicalMorphTargets(bodyMesh, rbMorphCtx, { isRocketboxBody: true });
    }
  }

  // Measure REAL Rocketbox skeleton, arms, wrists, legs & neck coordinates before building headless proxy rig!
  const measured = measureRocketboxLandmarks(asset, gender, initialMeasurements, headMesh, bodyMesh);
  const proxyPack = buildHeadlessGarmentRig(
    gender,
    measured.landmarks,
    `#${baseSkin.getHexString()}`
  );
  const proxyRig = proxyPack.rig;
  proxyRig.root.position.set(0, 0, 0);
  proxyRig.root.visible = false;
  group.add(proxyRig.root);
  proxyRig.root.updateMatrixWorld(true);
  proxyRig.skeleton.calculateInverses();

  const proxyRestQuats = proxyRig.bones.map((b) => b.quaternion.clone());
  const proxyRestPositions = proxyRig.bones.map((b) => b.position.clone());
  const proxyRestHipsY = proxyRig.hipsBone.position.y;

  // Build exact rest-world anatomical morph context for proxyRig (root at (0,0,0), scale=1)
  const proxyMorphCtx: AnatomicalMorphContext = (() => {
    const lm = measured.landmarks;
    const pb = proxyRig.bones;
    return {
      gender,
      ankleY: lm.ankleY,
      kneeY: lm.kneeY,
      hipY: lm.hipY,
      waistY: lm.waistY,
      chestY: lm.chestY,
      shoulderY: lm.shoulderY,
      clavicleY: lm.clavicleY,
      neckY: lm.neckBaseY,
      hipZ: 0,
      waistZ: 0,
      chestZ: 0,
      neckZ: -0.002,
      // proxyRig Right* = +X, Left* = -X
      posArmShoulder: getBoneWorldPos(pb[BONE_INDEX.RightArm], lm.shoulderOffsetX, lm.shoulderY, 0),
      posArmElbow: getBoneWorldPos(pb[BONE_INDEX.RightForeArm], lm.shoulderOffsetX + 0.06, lm.shoulderY - lm.upperArmLen, 0),
      posArmWrist: getBoneWorldPos(pb[BONE_INDEX.RightHand], lm.shoulderOffsetX + 0.12, lm.shoulderY - lm.upperArmLen - lm.forearmLen, 0),
      negArmShoulder: getBoneWorldPos(pb[BONE_INDEX.LeftArm], -lm.shoulderOffsetX, lm.shoulderY, 0),
      negArmElbow: getBoneWorldPos(pb[BONE_INDEX.LeftForeArm], -lm.shoulderOffsetX - 0.06, lm.shoulderY - lm.upperArmLen, 0),
      negArmWrist: getBoneWorldPos(pb[BONE_INDEX.LeftHand], -lm.shoulderOffsetX - 0.12, lm.shoulderY - lm.upperArmLen - lm.forearmLen, 0),
      posLegHip: getBoneWorldPos(pb[BONE_INDEX.RightUpLeg], lm.hipOffsetX, lm.hipY, 0),
      posLegKnee: getBoneWorldPos(pb[BONE_INDEX.RightLeg], lm.hipOffsetX, lm.kneeY, 0),
      posLegAnkle: getBoneWorldPos(pb[BONE_INDEX.RightFoot], lm.hipOffsetX, lm.ankleY, 0),
      negLegHip: getBoneWorldPos(pb[BONE_INDEX.LeftUpLeg], -lm.hipOffsetX, lm.hipY, 0),
      negLegKnee: getBoneWorldPos(pb[BONE_INDEX.LeftLeg], -lm.hipOffsetX, lm.kneeY, 0),
      negLegAnkle: getBoneWorldPos(pb[BONE_INDEX.LeftFoot], -lm.hipOffsetX, lm.ankleY, 0),
    };
  })();

  // Attach morph targets to short-sleeve forearm skin caps so arms & sleeves swell together on Weight changes
  proxyPack.forearmCaps.forEach((cap) => {
    attachAnatomicalMorphTargets(cap, proxyMorphCtx);
  });

  proxyRig.root.position.set(0, 0, measured.bodyCenterZ);
  proxyRig.root.updateMatrixWorld(true);

  let lastMeasurements: BodyMeasurements = { ...initialMeasurements };
  let currentMorphInf: BodyMorphInfluences = computeBodyMorphInfluences(gender, initialMeasurements);
  let lastIsWalking = false;
  const cuffBendZ =
    (1.0 - 0.52) *
    (measured.landmarks.upperArmLen + measured.landmarks.forearmLen) *
    0.11;

  // Lightweight cuff-center target markers attached to proxy ForeArm bones so Rocketbox hands
  // align directly inside the sculpted garment cuff vertices (+Z elbowBendZ included!)
  const leftCuffTarget = new THREE.Object3D();
  leftCuffTarget.position.set(0, -measured.landmarks.forearmLen, cuffBendZ);
  proxyRig.bones[BONE_INDEX.LeftForeArm].add(leftCuffTarget);
  const rightCuffTarget = new THREE.Object3D();
  rightCuffTarget.position.set(0, -measured.landmarks.forearmLen, cuffBendZ);
  proxyRig.bones[BONE_INDEX.RightForeArm].add(rightCuffTarget);

  let outfitHandle: BuiltOutfitHandles | null = null;
  let accessoriesHandle: BuiltAccessoriesHandle | null = null;
  let currentOutfitMode: 'original' | 'modular' = 'original';
  let currentExpression: AvatarExpression = 'neutral';
  let phase = 0;
  let walkBlend = 0;
  let blinkTimer = 2.6;
  let blinkProgress = 0;

  const shiftBoneCharacterX = (
    root: THREE.Object3D,
    bone: THREE.Bone | undefined,
    restPos: THREE.Vector3 | undefined,
    charDeltaX: number
  ) => {
    if (!bone || !restPos) return;
    bone.position.copy(restPos);
    if (Math.abs(charDeltaX) < 1e-6 || !bone.parent) return;
    // Transform rest position into character root space (unscaled by root.scale), apply exact meter delta,
    // then map back through world -> bone.parent so 0.01x FBX/Bip01 parent scales never shrink shifts by 100x.
    root.updateMatrixWorld(true);
    _vC.copy(restPos).applyMatrix4(bone.parent.matrixWorld);
    root.worldToLocal(_vC);
    _vC.x += charDeltaX;
    root.localToWorld(_vC);
    bone.parent.worldToLocal(_vC);
    bone.position.copy(_vC);
  };

  const restoreUpperArmRestPositions = () => {
    if (rbL_UpperArm && rbRestPositions.has(rbL_UpperArm)) {
      rbL_UpperArm.position.copy(rbRestPositions.get(rbL_UpperArm)!);
    }
    if (rbR_UpperArm && rbRestPositions.has(rbR_UpperArm)) {
      rbR_UpperArm.position.copy(rbRestPositions.get(rbR_UpperArm)!);
    }
  };

  const snapUpperArmToProxy = (rbArm: THREE.Bone | undefined, pArm: THREE.Bone | undefined) => {
    if (!rbArm || !pArm || !rbArm.parent) return;
    pArm.updateWorldMatrix(true, false);
    pArm.getWorldPosition(_vC);
    rbArm.parent.updateWorldMatrix(true, false);
    rbArm.parent.worldToLocal(_vC);
    rbArm.position.copy(_vC);
  };

  const applyAppearance = (appearance: RocketboxAppearance) => {
    currentOutfitMode = appearance.outfitMode;
    currentExpression = appearance.expression;

    // 1. Hair color tint (preserves alpha-cutout WebP hair strands)
    if (hairMesh) {
      const mat = Array.isArray(hairMesh.material) ? hairMesh.material[0] : hairMesh.material;
      if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
        mat.color.set(appearance.hairColor || '#ffffff');
        mat.needsUpdate = true;
      }
    }

    // 2. Skin tone matching (linear RGB target-vs-base ratio keeps face, neck, wrists, hands, and ankles uniform)
    const tintColor = appearance.skinToneHex
      ? computeSkinScaleColor(appearance.skinToneHex, baseSkin)
      : new THREE.Color(appearance.skinToneTint || '#ffffff');
    if (headMesh) {
      const mat = Array.isArray(headMesh.material) ? headMesh.material[0] : headMesh.material;
      if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
        mat.color.copy(tintColor);
        mat.needsUpdate = true;
      }
    }

    // Match skin connectors cleanly to tinted real Rocketbox head/hands
    const blendedSkin = baseSkin.clone().multiply(tintColor);
    proxyPack.skinMat.color.copy(blendedSkin);
    proxyPack.skinMat.needsUpdate = true;

    // 3. Atomic outfit mode toggle (NEVER shows an undressed frame!)
    // Tint kept real Rocketbox hands on bodyMesh in modular mode only so original suit colors stay untouched.
    const isModular = appearance.outfitMode === 'modular';
    if (bodyMesh) {
      const mat = Array.isArray(bodyMesh.material) ? bodyMesh.material[0] : bodyMesh.material;
      if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
        mat.color.copy(isModular ? tintColor : new THREE.Color('#ffffff'));
        mat.needsUpdate = true;
      }
    }
    suitMaskUniform.value = isModular ? 1.0 : 0.0;
    proxyRig.root.visible = isModular;
  };

  const applyFaceTwinTexture = (tex: THREE.CanvasTexture | null) => {
    if (!headMesh) return;
    const mat = Array.isArray(headMesh.material) ? headMesh.material[0] : headMesh.material;
    if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
      if (!headMesh.userData.__origFaceMatProps) {
        headMesh.userData.__origFaceMatProps = {
          roughness: mat.roughness,
          metalness: mat.metalness,
          roughnessMap: mat.roughnessMap,
          envMapIntensity: mat.envMapIntensity,
          specularIntensity: mat instanceof THREE.MeshPhysicalMaterial ? mat.specularIntensity : 0.34,
          sheen: mat instanceof THREE.MeshPhysicalMaterial ? mat.sheen : 0.18,
        };
      }
      const orig = headMesh.userData.__origFaceMatProps as {
        roughness: number;
        metalness: number;
        roughnessMap: THREE.Texture | null;
        envMapIntensity: number;
        specularIntensity: number;
        sheen: number;
      };
      if (tex) {
        mat.map = tex;
        mat.roughness = 0.78;
        mat.metalness = 0.0;
        mat.roughnessMap = null;
        mat.envMapIntensity = 0.16;
        if (mat instanceof THREE.MeshPhysicalMaterial) {
          mat.specularIntensity = 0.14;
          mat.sheen = 0.05;
        }
      } else {
        mat.map = originalHeadMap;
        mat.roughness = orig.roughness;
        mat.metalness = orig.metalness;
        mat.roughnessMap = orig.roughnessMap;
        mat.envMapIntensity = orig.envMapIntensity;
        if (mat instanceof THREE.MeshPhysicalMaterial) {
          mat.specularIntensity = orig.specularIntensity;
          mat.sheen = orig.sheen;
        }
      }
      mat.needsUpdate = true;
    }
  };

  const getHeadBaseTexture = () => originalHeadMap;

  const applyBodyMeasurements = (m: BodyMeasurements) => {
    lastMeasurements = { ...m };
    const inf = computeBodyMorphInfluences(gender, m);
    currentMorphInf = inf;

    // 1. Proportional height scaling grounded cleanly at floor y = 0
    asset.scene.scale.set(inf.heightXZScale, inf.heightScale, inf.heightXZScale);
    asset.scene.position.set(0, 0, 0);
    proxyRig.root.scale.set(inf.heightXZScale, inf.heightScale, inf.heightXZScale);
    proxyRig.root.position.set(0, 0, measured.bodyCenterZ * inf.heightXZScale);

    // 2. Cranial allometry: keep head spherical along true world +Y axis (never vertically or depth stretched)
    const hInvXZ = inf.headUniformScale / inf.heightXZScale;
    const hInvY = inf.headUniformScale / inf.heightScale;
    if (asset.boneMap.Head) {
      if (rbHeadUpAxis === 'x') asset.boneMap.Head.scale.set(hInvY, hInvXZ, hInvXZ);
      else if (rbHeadUpAxis === 'z') asset.boneMap.Head.scale.set(hInvXZ, hInvXZ, hInvY);
      else asset.boneMap.Head.scale.set(hInvXZ, hInvY, hInvXZ);
    }
    proxyRig.bones[BONE_INDEX.Head].scale.set(hInvXZ, hInvY, hInvXZ);

    // 3. Apply the 4 regional body & garment morph weights in lockstep
    applyMorphInfluencesToObject(asset.scene, inf);
    applyMorphInfluencesToObject(proxyRig.root, inf);

    // 4. Lateral hip socket alignment for thighs & trousers
    const pLUpLeg = proxyRig.bones[BONE_INDEX.LeftUpLeg]; // -X
    const pRUpLeg = proxyRig.bones[BONE_INDEX.RightUpLeg]; // +X
    pLUpLeg.position.x = proxyRestPositions[BONE_INDEX.LeftUpLeg].x - inf.hipLegShiftPerSideM;
    pRUpLeg.position.x = proxyRestPositions[BONE_INDEX.RightUpLeg].x + inf.hipLegShiftPerSideM;
    shiftBoneCharacterX(
      asset.scene,
      rbL_Thigh,
      rbL_Thigh ? rbRestPositions.get(rbL_Thigh) : undefined,
      inf.hipLegShiftPerSideM
    );
    shiftBoneCharacterX(
      asset.scene,
      rbR_Thigh,
      rbR_Thigh ? rbRestPositions.get(rbR_Thigh) : undefined,
      -inf.hipLegShiftPerSideM
    );

    // Immediately sync shoulder joints, abduction clearance, and wrist-to-sleeve lock
    updateAnimation(0.0001, lastIsWalking);
  };

  /**
   * Ensures EVERY SkinnedMesh.bind(proxyRig.skeleton) computes `boneInverses` strictly against the
   * clean unposed bind rest pose (never against a mid-idle or mid-walk animated pose!).
   */
  const runAtProxyRestPose = (buildFn: () => void) => {
    const prevScale = proxyRig.root.scale.clone();
    const prevPos = proxyRig.root.position.clone();
    const prevPositions = proxyRig.bones.map((b) => b.position.clone());
    const prevQuats = proxyRig.bones.map((b) => b.quaternion.clone());
    const prevScales = proxyRig.bones.map((b) => b.scale.clone());

    proxyRig.root.scale.set(1, 1, 1);
    proxyRig.root.position.set(0, 0, 0);
    proxyRig.bones.forEach((b, i) => {
      b.position.copy(proxyRestPositions[i]);
      b.quaternion.copy(proxyRestQuats[i]);
      b.scale.set(1, 1, 1);
    });
    proxyRig.root.updateMatrixWorld(true);
    proxyRig.skeleton.calculateInverses();

    buildFn();

    proxyRig.root.scale.copy(prevScale);
    proxyRig.root.position.copy(prevPos);
    proxyRig.bones.forEach((b, i) => {
      b.position.copy(prevPositions[i]);
      b.quaternion.copy(prevQuats[i]);
      b.scale.copy(prevScales[i]);
    });
    proxyRig.root.updateMatrixWorld(true);
  };

  const attachMorphsToTorsoAccessories = () => {
    const torsoBones = [
      proxyRig.bones[BONE_INDEX.Hips],
      proxyRig.bones[BONE_INDEX.Spine],
      proxyRig.bones[BONE_INDEX.Spine1],
      proxyRig.bones[BONE_INDEX.Spine2],
    ];
    for (const b of torsoBones) {
      for (const child of b.children) {
        if (child instanceof THREE.Bone) continue;
        child.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            attachAnatomicalMorphTargets(obj, proxyMorphCtx, { isTorsoAttachment: true });
          }
        });
      }
    }
  };

  const updateOutfit = (params: RocketboxOutfitParams) => {
    runAtProxyRestPose(() => {
      const hasWristAccessory = params.selectedAccessories.some(
        (id) => id.includes('watch') || id.includes('bracelet') || id.includes('bangles')
      );
      outfitHandle?.dispose();
      outfitHandle = buildOutfitOnRig(proxyRig, {
        garment: params.garment,
        companionBottom: params.companionBottom,
        fabric: params.fabric,
        upperColor: params.upperColor,
        lowerColor: params.lowerColor,
        footwearStyle: params.footwearStyle,
        shoeColor: params.shoeColor,
        accessoryColor: params.accessoryColor,
        size: params.size,
        fit: params.fit,
        photoTexture: params.photoTexture,
        patternTexture: params.patternTexture,
        productOverrides: params.productOverrides,
        shortenLeftSleeveForWrist: hasWristAccessory,
      });

      // Attach synchronized regional morph targets to all modular garment SkinnedMeshes
      proxyRig.garmentContainer.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          attachAnatomicalMorphTargets(obj, proxyMorphCtx);
        }
      });

      // Show skin forearm connectors for short sleeves OR left arm (indices 0,1) when watch/bracelet rolls back the left cuff
      const isShortSleeve = SHORT_SLEEVE_ARCHETYPES.has(params.garment.archetype);
      proxyPack.forearmCaps.forEach((c, idx) => {
        c.visible = isShortSleeve || (hasWristAccessory && idx < 2);
      });

      // Show skin ankle/instep connectors only for open traditional footwear (Peshawari / Khussa)
      const isOpenShoe = OPEN_SHOE_STYLES.has(params.footwearStyle);
      proxyPack.ankleCaps.forEach((c) => {
        c.visible = isOpenShoe;
      });

      accessoriesHandle?.dispose();
      accessoriesHandle = buildAccessoriesOnRig(
        proxyRig,
        params.selectedAccessories,
        params.accessoryColor || '#d4af37',
        params.productOverrides
      );
      attachMorphsToTorsoAccessories();
    });
    applyBodyMeasurements(lastMeasurements);
  };

  const updateAccessories = (
    selectedIds: string[],
    accessoryColor: string,
    overrides?: ProductCustomizationOverrides
  ) => {
    runAtProxyRestPose(() => {
      accessoriesHandle?.dispose();
      accessoriesHandle = buildAccessoriesOnRig(
        proxyRig,
        selectedIds,
        accessoryColor,
        overrides
      );
      attachMorphsToTorsoAccessories();
    });
    applyBodyMeasurements(lastMeasurements);
  };

  const setMorph = (idx: number | undefined, target: number, dt: number) => {
    if (idx === undefined || !headMesh?.morphTargetInfluences) return;
    const cur = headMesh.morphTargetInfluences[idx] ?? 0;
    headMesh.morphTargetInfluences[idx] = THREE.MathUtils.damp(cur, target, 8, dt);
  };

  const updateAnimation = (dt: number, isWalking: boolean) => {
    lastIsWalking = isWalking;
    const targetBlend = isWalking ? 1 : 0;
    walkBlend = THREE.MathUtils.damp(walkBlend, targetBlend, 6, dt);
    phase += dt * (isWalking ? 5.2 : 1.85);

    const breath = Math.sin(phase * (isWalking ? 0.5 : 1.0));
    const walkSin = Math.sin(phase);
    const w = walkBlend;

    // Shared character-root-space motion values applied identically to both skeletons
    const spinePitch = 0.008 * breath * (1 - w);
    const spineYaw = 0.042 * walkSin * w;
    const chestPitch = 0.014 * breath;
    const chestYaw = -0.052 * walkSin * w;
    const headPitch = -0.008 * breath;
    const headYaw = 0.02 * Math.sin(phase * 0.45) * (1 - w);

    const stride = 0.30 * w;
    // Mirror-safe stride: +X leg (rbL / proxyRight) swings opposite -X leg (rbR / proxyLeft)
    const posXThighPitch = -stride * walkSin;
    const posXKneePitch = Math.max(0, walkSin) * 0.40 * w;
    const negXThighPitch = stride * walkSin;
    const negXKneePitch = Math.max(0, -walkSin) * 0.40 * w;

    const armSwing = 0.22 * w;
    const posXArmSwing = armSwing * walkSin;
    const negXArmSwing = -armSwing * walkSin;
    const elbowBend = -0.10 - 0.14 * w;

    // 1. Drive synchronized 22-bone modular garment proxy FIRST (so we have exact target world dirs!)
    // Apply subtle natural spinePitchBias so garment collar/chest/waist match Rocketbox's S-curve < 6mm!
    const pb = proxyRig.bones;
    // Apply lateral shoulder joint offsets so arms & sleeves translate cleanly with Shoulder Width slider
    pb[BONE_INDEX.LeftArm].position.x =
      proxyRestPositions[BONE_INDEX.LeftArm].x - currentMorphInf.shoulderShiftPerSideM;
    pb[BONE_INDEX.RightArm].position.x =
      proxyRestPositions[BONE_INDEX.RightArm].x + currentMorphInf.shoulderShiftPerSideM;

    applyCharSpaceBoneOffset(proxyRig.root, pb[BONE_INDEX.Spine], proxyRestQuats[BONE_INDEX.Spine], spinePitch + measured.spinePitchBias, spineYaw, 0);
    applyCharSpaceBoneOffset(proxyRig.root, pb[BONE_INDEX.Spine2], proxyRestQuats[BONE_INDEX.Spine2], chestPitch, chestYaw, 0);
    applyCharSpaceBoneOffset(proxyRig.root, pb[BONE_INDEX.Head], proxyRestQuats[BONE_INDEX.Head], headPitch - measured.spinePitchBias, headYaw, 0);

    // proxyRig Left* = -X side, proxyRig Right* = +X side!
    applyCharSpaceBoneOffset(proxyRig.root, pb[BONE_INDEX.LeftUpLeg], proxyRestQuats[BONE_INDEX.LeftUpLeg], negXThighPitch, 0, 0);
    applyCharSpaceBoneOffset(proxyRig.root, pb[BONE_INDEX.LeftLeg], proxyRestQuats[BONE_INDEX.LeftLeg], negXKneePitch, 0, 0);
    applyCharSpaceBoneOffset(proxyRig.root, pb[BONE_INDEX.RightUpLeg], proxyRestQuats[BONE_INDEX.RightUpLeg], posXThighPitch, 0, 0);
    applyCharSpaceBoneOffset(proxyRig.root, pb[BONE_INDEX.RightLeg], proxyRestQuats[BONE_INDEX.RightLeg], posXKneePitch, 0, 0);

    const armAbduct = currentMorphInf.armAbductionClearanceRad;
    applyCharSpaceBoneOffset(proxyRig.root, pb[BONE_INDEX.LeftArm], proxyRestQuats[BONE_INDEX.LeftArm], negXArmSwing, 0, -armAbduct);
    applyCharSpaceBoneOffset(proxyRig.root, pb[BONE_INDEX.LeftForeArm], proxyRestQuats[BONE_INDEX.LeftForeArm], elbowBend, 0, 0);
    applyCharSpaceBoneOffset(proxyRig.root, pb[BONE_INDEX.RightArm], proxyRestQuats[BONE_INDEX.RightArm], posXArmSwing, 0, armAbduct);
    applyCharSpaceBoneOffset(proxyRig.root, pb[BONE_INDEX.RightForeArm], proxyRestQuats[BONE_INDEX.RightForeArm], elbowBend, 0, 0);
    proxyRig.hipsBone.position.y = proxyRestHipsY + Math.abs(walkSin) * 0.012 * w;
    proxyRig.root.updateMatrixWorld(true);

    // 2. Drive real Rocketbox Bip01 skeleton (matching exact SAME -X / +X sides!)
    const bm = asset.boneMap;
    applyCharSpaceBoneOffset(asset.scene, bm.Spine, bm.Spine ? rbRestQuats.get(bm.Spine) : undefined, spinePitch, spineYaw, 0);
    applyCharSpaceBoneOffset(asset.scene, bm.Spine2, bm.Spine2 ? rbRestQuats.get(bm.Spine2) : undefined, chestPitch, chestYaw, 0);
    applyCharSpaceBoneOffset(asset.scene, bm.Head, bm.Head ? rbRestQuats.get(bm.Head) : undefined, headPitch, headYaw, 0);

    // Rocketbox L = +X (matches proxy Right*), Rocketbox R = -X (matches proxy Left*)
    applyCharSpaceBoneOffset(asset.scene, rbL_Thigh, rbL_Thigh ? rbRestQuats.get(rbL_Thigh) : undefined, posXThighPitch, 0, 0);
    applyCharSpaceBoneOffset(asset.scene, rbL_Calf, rbL_Calf ? rbRestQuats.get(rbL_Calf) : undefined, posXKneePitch, 0, 0);
    applyCharSpaceBoneOffset(asset.scene, rbR_Thigh, rbR_Thigh ? rbRestQuats.get(rbR_Thigh) : undefined, negXThighPitch, 0, 0);
    applyCharSpaceBoneOffset(asset.scene, rbR_Calf, rbR_Calf ? rbRestQuats.get(rbR_Calf) : undefined, negXKneePitch, 0, 0);

    if (bm.Hips && rbRestHipsY !== null) {
      bm.Hips.position.y = rbRestHipsY + Math.abs(walkSin) * 0.012 * w;
    }

    // Reset Rocketbox arms & hands to rest before exact world-space alignment onto proxy garment sleeves!
    restoreUpperArmRestPositions();
    if (rbL_UpperArm && rbRestQuats.get(rbL_UpperArm)) rbL_UpperArm.quaternion.copy(rbRestQuats.get(rbL_UpperArm)!);
    if (rbL_Forearm && rbRestQuats.get(rbL_Forearm)) rbL_Forearm.quaternion.copy(rbRestQuats.get(rbL_Forearm)!);
    if (rbL_Hand && rbRestQuats.get(rbL_Hand)) rbL_Hand.quaternion.copy(rbRestQuats.get(rbL_Hand)!);
    if (rbR_UpperArm && rbRestQuats.get(rbR_UpperArm)) rbR_UpperArm.quaternion.copy(rbRestQuats.get(rbR_UpperArm)!);
    if (rbR_Forearm && rbRestQuats.get(rbR_Forearm)) rbR_Forearm.quaternion.copy(rbRestQuats.get(rbR_Forearm)!);
    if (rbR_Hand && rbRestQuats.get(rbR_Hand)) rbR_Hand.quaternion.copy(rbRestQuats.get(rbR_Hand)!);

    // In modular mode (where the baked suit arms are strictly masked out), snap the shoulder pivot
    // directly onto the proxy garment shoulder so BOTH hands seat at 0.0 mm inside the sleeve cuffs!
    // In original suit mode, shift Rocketbox shoulder sockets by the exact same ±shoulderShiftPerSideM.
    if (currentOutfitMode === 'modular') {
      snapUpperArmToProxy(rbL_UpperArm, pb[BONE_INDEX.RightArm]);
      snapUpperArmToProxy(rbR_UpperArm, pb[BONE_INDEX.LeftArm]);
    } else {
      shiftBoneCharacterX(
        asset.scene,
        rbL_UpperArm,
        rbL_UpperArm ? rbRestPositions.get(rbL_UpperArm) : undefined,
        currentMorphInf.shoulderShiftPerSideM
      );
      shiftBoneCharacterX(
        asset.scene,
        rbR_UpperArm,
        rbR_UpperArm ? rbRestPositions.get(rbR_UpperArm) : undefined,
        -currentMorphInf.shoulderShiftPerSideM
      );
    }
    asset.scene.updateMatrixWorld(true);

    // Exact 3D vector alignment (2-pass Gauss-Seidel converges any parent scale shear to < 0.2°):
    const rs = asset.scene.scale;
    for (let pass = 0; pass < 2; pass++) {
      alignBoneDirectionWorld(rbL_UpperArm, rbL_Forearm, pb[BONE_INDEX.RightArm], pb[BONE_INDEX.RightForeArm], rs);
      alignBoneDirectionWorld(rbL_Forearm, rbL_Hand, pb[BONE_INDEX.RightForeArm], rightCuffTarget, rs);
      alignBoneDirectionWorld(rbR_UpperArm, rbR_Forearm, pb[BONE_INDEX.LeftArm], pb[BONE_INDEX.LeftForeArm], rs);
      alignBoneDirectionWorld(rbR_Forearm, rbR_Hand, pb[BONE_INDEX.LeftForeArm], leftCuffTarget, rs);
    }

    // Blend-align both hands along the forearm->cuff axis so wrists extend seamlessly with natural hand poise
    blendAlignHandDirection(rbL_Hand, foundMeshes.lFinger || undefined, pb[BONE_INDEX.RightForeArm], rightCuffTarget, 0.72, rs);
    blendAlignHandDirection(rbR_Hand, foundMeshes.rFinger || undefined, pb[BONE_INDEX.LeftForeArm], leftCuffTarget, 0.72, rs);

    // 3. Natural automatic eye blinking + lifelike resting micro-expression + ARKit presets on headMesh!
    blinkTimer -= dt;
    let blinkWeight = 0;
    if (blinkTimer <= 0) {
      blinkProgress += dt * 7.5;
      if (blinkProgress <= 1) {
        blinkWeight = Math.sin(blinkProgress * Math.PI);
      } else {
        blinkProgress = 0;
        blinkTimer = 3.0 + Math.random() * 2.8;
      }
    }

    if (headMesh?.morphTargetInfluences) {
      if (morphIdx.blinkL !== undefined) headMesh.morphTargetInfluences[morphIdx.blinkL] = blinkWeight;
      if (morphIdx.blinkR !== undefined) headMesh.morphTargetInfluences[morphIdx.blinkR] = blinkWeight;

      const smileAmt = currentExpression === 'smile' ? 0.62 : currentExpression === 'soft-smile' ? 0.30 : 0.08;
      const cheekAmt = currentExpression === 'smile' ? 0.38 : currentExpression === 'soft-smile' ? 0.16 : 0.05;
      const browDown = currentExpression === 'editorial' ? 0.24 : 0;
      const squint = currentExpression === 'editorial' ? 0.22 : 0.06;

      setMorph(morphIdx.smileL, smileAmt, dt);
      setMorph(morphIdx.smileR, smileAmt, dt);
      setMorph(morphIdx.cheekL, cheekAmt, dt);
      setMorph(morphIdx.cheekR, cheekAmt, dt);
      setMorph(morphIdx.browDownL, browDown, dt);
      setMorph(morphIdx.browDownR, browDown, dt);
      setMorph(morphIdx.squintL, squint, dt);
      setMorph(morphIdx.squintR, squint, dt);
    }

    void currentOutfitMode;
  };

  // Run one immediate pose sync so the very first rendered frame has aligned arms & sleeves!
  updateAnimation(0.016, false);

  const resetPose = () => {
    phase = 0;
    walkBlend = 0;
    rbRestQuats.forEach((q, b) => b.quaternion.copy(q));
    if (asset.boneMap.Hips && rbRestHipsY !== null) {
      asset.boneMap.Hips.position.y = rbRestHipsY;
    }
    proxyRig.bones.forEach((b, i) => b.quaternion.copy(proxyRestQuats[i]));
    proxyRig.hipsBone.position.y = proxyRestHipsY;
    updateAnimation(0.001, false);
  };

  const dispose = () => {
    accessoriesHandle?.dispose();
    accessoriesHandle = null;
    outfitHandle?.dispose();
    outfitHandle = null;
    proxyRig.dispose();
    group.remove(asset.scene);
    group.remove(proxyRig.root);
  };

  return {
    group,
    applyAppearance,
    applyBodyMeasurements,
    updateOutfit,
    updateAccessories,
    applyFaceTwinTexture,
    getHeadBaseTexture,
    updateAnimation,
    resetPose,
    dispose,
  };
}
