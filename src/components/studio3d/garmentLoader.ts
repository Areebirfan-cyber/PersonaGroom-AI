import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { AvatarGender, FabricType } from './types';
import { createFabricMaterial } from './materials';

export const MODEL_PATHS: Record<AvatarGender, string> = {
  male: '/models/male.glb',
  female: '/models/female.glb',
};

export type HumanoidBoneKey =
  | 'Hips'
  | 'Spine'
  | 'Spine1'
  | 'Spine2'
  | 'Neck'
  | 'Head'
  | 'LeftShoulder'
  | 'LeftArm'
  | 'LeftForeArm'
  | 'LeftHand'
  | 'RightShoulder'
  | 'RightArm'
  | 'RightForeArm'
  | 'RightHand'
  | 'LeftUpLeg'
  | 'LeftLeg'
  | 'LeftFoot'
  | 'RightUpLeg'
  | 'RightLeg'
  | 'RightFoot';

export type HumanoidBoneMap = Partial<Record<HumanoidBoneKey, THREE.Bone>>;

export interface GLBOutfitMeshes {
  upper: THREE.Mesh[];
  lower: THREE.Mesh[];
  footwear: THREE.Mesh[];
}

export interface LoadedGLBAsset {
  scene: THREE.Group;
  genderHint: AvatarGender | 'unknown';
  hasSkeleton: boolean;
  boneMap: HumanoidBoneMap;
  animations: THREE.AnimationClip[];
  idleClip: THREE.AnimationClip | null;
  walkClip: THREE.AnimationClip | null;
  outfitMeshes: GLBOutfitMeshes;
  sourceUrl?: string;
  applyMaxAnisotropy: (maxAnisotropy: number) => void;
  dispose: () => void;
}

export type GarmentLoaderStatus = 'procedural' | 'loading' | 'loaded' | 'unavailable';

const BONE_ALIAS_PATTERNS: Array<[HumanoidBoneKey, RegExp]> = [
  ['Hips', /^(mixamorig[:_]?)?(hips|pelvis|root_hips|cc_base_hip|cc_base_pelvis|bip01[\s_]+pelvis)$/i],
  ['Spine', /^(mixamorig[:_]?)?(spine|spine0?1?|cc_base_waist|bip01[\s_]+spine)$/i],
  ['Spine1', /^(mixamorig[:_]?)?(spine1|spine0?2|cc_base_spine01|bip01[\s_]+spine1)$/i],
  ['Spine2', /^(mixamorig[:_]?)?(spine2|spine0?3|chest|upperchest|cc_base_spine02|bip01[\s_]+spine2)$/i],
  ['Neck', /^(mixamorig[:_]?)?(neck|neck0?1|cc_base_necktwist01|bip01[\s_]+neck)$/i],
  ['Head', /^(mixamorig[:_]?)?(head|cc_base_head|bip01[\s_]+head)$/i],
  ['LeftShoulder', /^(mixamorig[:_]?)?(leftshoulder|shoulder_?l|l_?clavicle|cc_base_l_clavicle|bip01[\s_]+l[\s_]+clavicle)$/i],
  ['LeftArm', /^(mixamorig[:_]?)?(leftarm|upperarm_?l|l_?upperarm|cc_base_l_upperarm|bip01[\s_]+l[\s_]+upperarm)$/i],
  ['LeftForeArm', /^(mixamorig[:_]?)?(leftforearm|forearm_?l|lowerarm_?l|l_?forearm|cc_base_l_forearm|bip01[\s_]+l[\s_]+forearm)$/i],
  ['LeftHand', /^(mixamorig[:_]?)?(lefthand|hand_?l|l_?hand|cc_base_l_hand|bip01[\s_]+l[\s_]+hand)$/i],
  ['RightShoulder', /^(mixamorig[:_]?)?(rightshoulder|shoulder_?r|r_?clavicle|cc_base_r_clavicle|bip01[\s_]+r[\s_]+clavicle)$/i],
  ['RightArm', /^(mixamorig[:_]?)?(rightarm|upperarm_?r|r_?upperarm|cc_base_r_upperarm|bip01[\s_]+r[\s_]+upperarm)$/i],
  ['RightForeArm', /^(mixamorig[:_]?)?(rightforearm|forearm_?r|lowerarm_?r|r_?forearm|cc_base_r_forearm|bip01[\s_]+r[\s_]+forearm)$/i],
  ['RightHand', /^(mixamorig[:_]?)?(righthand|hand_?r|r_?hand|cc_base_r_hand|bip01[\s_]+r[\s_]+hand)$/i],
  ['LeftUpLeg', /^(mixamorig[:_]?)?(leftupleg|upleg_?l|thigh_?l|l_?thigh|cc_base_l_thigh|bip01[\s_]+l[\s_]+thigh)$/i],
  ['LeftLeg', /^(mixamorig[:_]?)?(leftleg|leg_?l|calf_?l|shin_?l|l_?calf|cc_base_l_calf|bip01[\s_]+l[\s_]+calf)$/i],
  ['LeftFoot', /^(mixamorig[:_]?)?(leftfoot|foot_?l|l_?foot|cc_base_l_foot|bip01[\s_]+l[\s_]+foot)$/i],
  ['RightUpLeg', /^(mixamorig[:_]?)?(rightupleg|upleg_?r|thigh_?r|r_?thigh|cc_base_r_thigh|bip01[\s_]+r[\s_]+thigh)$/i],
  ['RightLeg', /^(mixamorig[:_]?)?(rightleg|leg_?r|calf_?r|shin_?r|r_?calf|cc_base_r_calf|bip01[\s_]+r[\s_]+calf)$/i],
  ['RightFoot', /^(mixamorig[:_]?)?(rightfoot|foot_?r|r_?foot|cc_base_r_foot|bip01[\s_]+r[\s_]+foot)$/i],
];

const EXCLUDED_BODY_NAME = /(body|skin|head|face|eye|cornea|iris|sclera|lash|brow|hair|beard|mustache|teeth|tooth|tongue|mouth|gum|nail|ear|hand|arm|leg|foot_skin|wolf3d_head|wolf3d_body|wolf3d_eye|wolf3d_teeth)/i;
const UPPER_GARMENT_NAME = /(outfit_top|upper|shirt|kurta|kameez|tunic|jacket|coat|blazer|sweater|hoodie|top|torso_cloth|dress|gown|abaya|frock|sherwani|waistcoat|vest)/i;
const LOWER_GARMENT_NAME = /(outfit_bottom|lower|pant|trouser|jean|shalwar|pajama|churidar|skirt|lehenga|gharara|short)/i;
const FOOTWEAR_NAME = /(outfit_footwear|shoe|footwear|boot|sneaker|loafer|khussa|chappal|sandal|heel|sole)/i;

function detectGenderHint(name: string): AvatarGender | 'unknown' {
  const lowerName = name.toLowerCase();
  if (lowerName.includes('female') || lowerName.includes('women') || lowerName.includes('gown')) {
    return 'female';
  }
  if (lowerName.includes('male') || lowerName.includes('men') || lowerName.includes('sherwani')) {
    return 'male';
  }
  return 'unknown';
}

function isValidGLBOrGLTFBuffer(buffer: ArrayBuffer, urlOrName: string): boolean {
  if (buffer.byteLength < 12) return false;
  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  // Standard binary glTF (.glb) magic header: 'glTF' (0x46546C67 little-endian)
  if (magic === 0x46546c67) return true;

  // For .gltf JSON files, ensure it starts with '{' (ignoring leading whitespace) and isn't HTML
  const lower = urlOrName.toLowerCase().split('?')[0];
  if (lower.endsWith('.gltf')) {
    const header = new TextDecoder().decode(new Uint8Array(buffer, 0, Math.min(64, buffer.byteLength))).trimStart();
    return header.startsWith('{');
  }
  return false;
}

function classifyAnimations(animations: THREE.AnimationClip[]): {
  idleClip: THREE.AnimationClip | null;
  walkClip: THREE.AnimationClip | null;
} {
  let idleClip: THREE.AnimationClip | null = null;
  let walkClip: THREE.AnimationClip | null = null;

  for (const clip of animations) {
    const name = clip.name.toLowerCase();
    if (!walkClip && /(walk|run|stride|catwalk|march|locomotion)/.test(name)) {
      walkClip = clip;
    } else if (!idleClip && /(idle|breath|stand|pose|rest)/.test(name)) {
      idleClip = clip;
    }
  }

  return { idleClip, walkClip };
}

function normalizeAndGroundGLBModel(
  rawScene: THREE.Group,
  activeGender: AvatarGender,
  overrideMat?: THREE.Material
): {
  pivot: THREE.Group;
  hasSkeleton: boolean;
  boneMap: HumanoidBoneMap;
  outfitMeshes: GLBOutfitMeshes;
  applyMaxAnisotropy: (maxAnisotropy: number) => void;
  disposeResources: () => void;
} {
  // Use SkeletonUtils.clone for safe skinned mesh hierarchy instantiation
  const model = SkeletonUtils.clone(rawScene) as THREE.Group;
  let hasSkeleton = false;
  const boneMap: HumanoidBoneMap = {};
  const outfitMeshes: GLBOutfitMeshes = { upper: [], lower: [], footwear: [] };
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  model.traverse((child) => {
    if (child instanceof THREE.Bone) {
      const normalized = child.name.trim();
      for (const [key, pattern] of BONE_ALIAS_PATTERNS) {
        if (!boneMap[key] && pattern.test(normalized)) {
          boneMap[key] = child;
          break;
        }
      }
    }

    if (child instanceof THREE.SkinnedMesh) {
      hasSkeleton = true;
      child.frustumCulled = false;
    }

    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      if (child.geometry) geometries.add(child.geometry);

      if (!child.material && overrideMat) {
        child.material = overrideMat;
      } else if (child.material) {
        const matList = Array.isArray(child.material) ? child.material : [child.material];
        matList.forEach((mat) => {
          materials.add(mat);
          if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
            if (mat.map) {
              mat.map.colorSpace = THREE.SRGBColorSpace;
              textures.add(mat.map);
            }
            if (mat.emissiveMap) {
              mat.emissiveMap.colorSpace = THREE.SRGBColorSpace;
              textures.add(mat.emissiveMap);
            }
            if (mat.normalMap) {
              mat.normalMap.colorSpace = THREE.NoColorSpace;
              textures.add(mat.normalMap);
            }
            if (mat.roughnessMap) {
              mat.roughnessMap.colorSpace = THREE.NoColorSpace;
              textures.add(mat.roughnessMap);
            }
            if (mat.metalnessMap) {
              mat.metalnessMap.colorSpace = THREE.NoColorSpace;
              textures.add(mat.metalnessMap);
            }
            if (mat.aoMap) {
              mat.aoMap.colorSpace = THREE.NoColorSpace;
              textures.add(mat.aoMap);
            }
            if (mat.alphaMap) {
              mat.alphaMap.colorSpace = THREE.NoColorSpace;
              textures.add(mat.alphaMap);
            }
            // Hair cards, eyelashes & opacity masks: soft realistic strand cutout without jagged silhouette
            const label = `${child.name} ${mat.name}`;
            if (/(hair|lash|brow|strand|opacity|alpha)/i.test(label) && (mat.transparent || mat.alphaMap || mat.alphaTest > 0 || mat.map)) {
              mat.side = THREE.DoubleSide;
              if (/(opacity|hair|lash|brow|strand)/i.test(mat.name)) {
                mat.alphaTest = 0.36;
                mat.roughness = Math.max(mat.roughness, 0.78);
                mat.metalness = 0;
              }
            }
            // Calibrate studio PBR roughness on Rocketbox head (natural skin sheen) & body (tailored suiting)
            if (/_head$/i.test(mat.name)) {
              mat.roughness = 0.72;
              mat.metalness = 0;
              if (typeof mat.envMapIntensity === 'number') mat.envMapIntensity = 0.38;
            } else if (/_body$/i.test(mat.name)) {
              mat.roughness = 0.78;
              mat.metalness = 0;
              if (typeof mat.envMapIntensity === 'number') mat.envMapIntensity = 0.40;
            } else if (typeof mat.envMapIntensity === 'number') {
              mat.envMapIntensity = Math.min(Math.max(mat.envMapIntensity, 0.42), 0.72);
            }
            mat.needsUpdate = true;
          }
        });

        // Classify modular garment meshes strictly excluding skin, face, eyes, hair, and hands
        const primaryMatName = Array.isArray(child.material)
          ? child.material.map((m) => m.name).join(' ')
          : child.material.name;
        const meshLabel = `${child.name} ${primaryMatName}`;
        if (!EXCLUDED_BODY_NAME.test(meshLabel)) {
          if (FOOTWEAR_NAME.test(meshLabel)) {
            outfitMeshes.footwear.push(child);
          } else if (LOWER_GARMENT_NAME.test(meshLabel)) {
            outfitMeshes.lower.push(child);
          } else if (UPPER_GARMENT_NAME.test(meshLabel)) {
            outfitMeshes.upper.push(child);
          }
        }
      }
    }
  });

  // Compute raw bounding box and scale uniformly to natural human showroom height
  model.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(model);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const targetHeight = activeGender === 'male' ? 1.78 : 1.66;
  const refDim = rawSize.y > 0.001 ? rawSize.y : Math.max(rawSize.x, rawSize.y, rawSize.z, 0.001);
  const scaleFactor = targetHeight / refDim;

  model.scale.multiplyScalar(scaleFactor);
  model.updateMatrixWorld(true);

  // Recompute bounds after scaling so feet rest strictly flat at y = 0 and X/Z are centered
  const scaledBox = new THREE.Box3().setFromObject(model);
  const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
  model.position.x -= scaledCenter.x;
  model.position.y -= scaledBox.min.y;
  model.position.z -= scaledCenter.z;

  const pivot = new THREE.Group();
  pivot.name = 'glb_avatar_pivot';
  pivot.add(model);
  pivot.updateMatrixWorld(true);

  const applyMaxAnisotropy = (maxAnisotropy: number) => {
    const clamped = Math.max(1, Math.min(maxAnisotropy || 1, 16));
    textures.forEach((tex) => {
      if (tex.anisotropy !== clamped) {
        tex.anisotropy = clamped;
        tex.needsUpdate = true;
      }
    });
  };

  return {
    pivot,
    hasSkeleton,
    boneMap,
    outfitMeshes,
    applyMaxAnisotropy,
    disposeResources: () => {
      geometries.forEach((g) => g.dispose());
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => {
        if (m === overrideMat) return;
        m.dispose();
      });
      overrideMat?.dispose();
    },
  };
}

/**
 * GarmentLoader wraps GLTFLoader + local DRACOLoader + MeshoptDecoder + SkeletonUtils
 * so the studio can auto-load /models/male.glb or /models/female.glb (or user-imported .glb/.gltf)
 * with height normalization, floor grounding (y = 0), bone-alias retargeting metadata,
 * embedded animation classification, and deduplicated GPU disposal.
 */
export class GarmentLoader {
  private loader: GLTFLoader;
  private dracoLoader: DRACOLoader;

  constructor() {
    this.loader = new GLTFLoader();
    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath('/draco/');
    this.dracoLoader.preload();
    this.loader.setDRACOLoader(this.dracoLoader);
    if (MeshoptDecoder) {
      this.loader.setMeshoptDecoder(MeshoptDecoder);
    }
  }

  public dispose(): void {
    this.dracoLoader.dispose();
  }

  /**
   * Attempts to fetch and parse a hosted .glb/.gltf model URL (e.g., /models/male.glb)
   * and returns an explicit error reason instead of failing silently.
   */
  public async loadFromUrlDetailed(
    url: string,
    activeGender: AvatarGender,
    signal?: AbortSignal
  ): Promise<{ asset: LoadedGLBAsset | null; error: string | null }> {
    try {
      const response = await fetch(url, { signal });
      if (!response.ok) {
        return {
          asset: null,
          error:
            response.status === 404
              ? `Model file not found at ${url} (HTTP 404). Place a valid clothed .glb file at public${url}.`
              : `Failed to fetch ${url} (HTTP ${response.status} ${response.statusText || ''}).`.trim(),
        };
      }

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html')) {
        return {
          asset: null,
          error: `Model file is missing at public${url} (server returned an HTML fallback instead of a binary .glb model).`,
        };
      }

      const buffer = await response.arrayBuffer();
      if (signal?.aborted) return { asset: null, error: null };
      if (buffer.byteLength === 0) {
        return {
          asset: null,
          error: `Model file at public${url} is empty (0 bytes).`,
        };
      }
      if (!isValidGLBOrGLTFBuffer(buffer, url)) {
        return {
          asset: null,
          error: `Model file at public${url} is not a valid glTF/GLB asset (invalid header).`,
        };
      }

      const resourcePath = url.substring(0, url.lastIndexOf('/') + 1);

      return await new Promise<{ asset: LoadedGLBAsset | null; error: string | null }>((resolve) => {
        this.loader.parse(
          buffer,
          resourcePath,
          (gltf) => {
            if (signal?.aborted) {
              resolve({ asset: null, error: null });
              return;
            }
            const animations = gltf.animations || [];
            const { idleClip, walkClip } = classifyAnimations(animations);
            const { pivot, hasSkeleton, boneMap, outfitMeshes, applyMaxAnisotropy, disposeResources } =
              normalizeAndGroundGLBModel(gltf.scene, activeGender);
            resolve({
              asset: {
                scene: pivot,
                genderHint: detectGenderHint(url),
                hasSkeleton,
                boneMap,
                animations,
                idleClip,
                walkClip,
                outfitMeshes,
                sourceUrl: url,
                applyMaxAnisotropy,
                dispose: disposeResources,
              },
              error: null,
            });
          },
          (err) => {
            resolve({
              asset: null,
              error:
                err instanceof Error && err.message
                  ? `Failed to parse ${url}: ${err.message}`
                  : `Failed to parse ${url} as a valid 3D glTF/GLB model.`,
            });
          }
        );
      });
    } catch (err) {
      if (signal?.aborted) return { asset: null, error: null };
      return {
        asset: null,
        error:
          err instanceof Error && err.message
            ? `Network error loading ${url}: ${err.message}`
            : `Unable to load ${url}.`,
      };
    }
  }

  /**
   * Backward-compatible helper that returns only the loaded asset or null.
   */
  public async loadFromUrl(
    url: string,
    activeGender: AvatarGender,
    signal?: AbortSignal
  ): Promise<LoadedGLBAsset | null> {
    const result = await this.loadFromUrlDetailed(url, activeGender, signal);
    return result.asset;
  }

  public async loadFromFile(
    file: File,
    activeGender: AvatarGender,
    fabric: FabricType,
    tintHex: string
  ): Promise<LoadedGLBAsset> {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'glb' && ext !== 'gltf') {
      throw new Error('Unsupported 3D format. Please select a .glb or .gltf model file.');
    }

    const buffer = await file.arrayBuffer();
    if (buffer.byteLength === 0) {
      throw new Error(`Selected file "${file.name}" is empty (0 bytes).`);
    }
    if (!isValidGLBOrGLTFBuffer(buffer, file.name)) {
      throw new Error(`Selected file "${file.name}" is not a valid binary .glb or .gltf asset.`);
    }

    return new Promise((resolve, reject) => {
      this.loader.parse(
        buffer,
        '',
        (gltf) => {
          const overrideMat = createFabricMaterial(fabric, tintHex, { doubleSided: true });
          const animations = gltf.animations || [];
          const { idleClip, walkClip } = classifyAnimations(animations);
          const { pivot, hasSkeleton, boneMap, outfitMeshes, applyMaxAnisotropy, disposeResources } =
            normalizeAndGroundGLBModel(gltf.scene, activeGender, overrideMat);

          resolve({
            scene: pivot,
            genderHint: detectGenderHint(file.name),
            hasSkeleton,
            boneMap,
            animations,
            idleClip,
            walkClip,
            outfitMeshes,
            sourceUrl: file.name,
            applyMaxAnisotropy,
            dispose: disposeResources,
          });
        },
        (err) => {
          reject(
            new Error(
              err instanceof Error
                ? err.message
                : 'Unable to parse GLB/GLTF 3D model.'
            )
          );
        }
      );
    });
  }
}
