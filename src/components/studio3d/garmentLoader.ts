import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { AvatarGender, FabricType } from './types';
import { createFabricMaterial } from './materials';

export interface LoadedGLBAsset {
  scene: THREE.Group;
  genderHint: AvatarGender | 'unknown';
  hasSkeleton: boolean;
  animations: THREE.AnimationClip[];
  dispose: () => void;
}

export type GarmentLoaderStatus = 'procedural' | 'loading' | 'loaded' | 'unavailable';

/**
 * GarmentLoader wraps GLTFLoader & SkeletonUtils so users can import rigged .glb/.gltf
 * 3D humanoid or garment models safely with skeleton verification and clean error reporting.
 */
export class GarmentLoader {
  private loader: GLTFLoader;

  constructor() {
    this.loader = new GLTFLoader();
  }

  public async loadFromFile(
    file: File,
    activeGender: AvatarGender,
    fabric: FabricType,
    tintHex: string
  ): Promise<LoadedGLBAsset> {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'glb' && ext !== 'gltf') {
      throw new Error('Unsupported 3D format. Please select a .glb or .gltf garment file.');
    }

    const buffer = await file.arrayBuffer();

    return new Promise((resolve, reject) => {
      this.loader.parse(
        buffer,
        '',
        (gltf) => {
          // Use SkeletonUtils.clone for safe skinned mesh hierarchy instantiation
          const model = SkeletonUtils.clone(gltf.scene) as THREE.Group;
          const lowerName = file.name.toLowerCase();
          const genderHint: AvatarGender | 'unknown' =
            lowerName.includes('female') || lowerName.includes('women') || lowerName.includes('gown')
              ? 'female'
              : lowerName.includes('male') || lowerName.includes('men') || lowerName.includes('sherwani')
              ? 'male'
              : 'unknown';

          if (genderHint !== 'unknown' && genderHint !== activeGender) {
            reject(
              new Error(
                `This GLB garment appears built for ${genderHint} avatars. Switch avatar gender or load a compatible ${activeGender} garment.`
              )
            );
            return;
          }

          let hasSkeleton = false;
          const overrideMat = createFabricMaterial(fabric, tintHex, { doubleSided: true });
          const geometries: THREE.BufferGeometry[] = [];

          model.traverse((child) => {
            if (child instanceof THREE.SkinnedMesh) {
              hasSkeleton = true;
            }
            if (child instanceof THREE.Mesh) {
              child.castShadow = true;
              child.receiveShadow = true;
              if (child.geometry) geometries.push(child.geometry);
              if (!child.material) {
                child.material = overrideMat;
              }
            }
          });

          const box = new THREE.Box3().setFromObject(model);
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z, 0.001);
          const targetHeight = activeGender === 'male' ? 1.78 : 1.66;
          const scaleFactor = targetHeight / maxDim;

          model.scale.setScalar(scaleFactor);
          model.position.set(
            -center.x * scaleFactor,
            -box.min.y * scaleFactor,
            -center.z * scaleFactor
          );

          resolve({
            scene: model,
            genderHint,
            hasSkeleton,
            animations: gltf.animations || [],
            dispose: () => {
              geometries.forEach((g) => g.dispose());
              overrideMat.dispose();
            },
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
