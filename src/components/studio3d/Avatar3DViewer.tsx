import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { AlertTriangle, Sparkles } from 'lucide-react';
import {
  AvatarExpression,
  AvatarGender,
  BodyMeasurements,
  CameraPreset,
  DEFAULT_MEASUREMENTS,
  FabricType,
  FitType,
  FootwearStyle,
  GarmentDefinition,
  SizeCode,
} from './types';
import { HumanoidBoneMap, LoadedGLBAsset } from './garmentLoader';
import {
  RocketboxBridgeHandle,
  createRocketboxBridge,
  isRocketboxAsset,
} from './rocketboxRigBridge';
import { buildRocketboxFaceTwinTexture } from './faceTwinMapper';
import { createPatternCanvasTexture } from './productTwinMapper';
import {
  FaceTwinState,
  PatternType3D,
  ProductCustomizationOverrides,
} from './studioActions';

interface GlbAnimationState {
  root: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  idleAction: THREE.AnimationAction | null;
  walkAction: THREE.AnimationAction | null;
  activeMode: 'idle' | 'walk';
  boneMap: HumanoidBoneMap;
  restQuats: Map<THREE.Bone, THREE.Quaternion>;
  restHipsY: number | null;
  phase: number;
  walkBlend: number;
}

const _glbWorldDelta = new THREE.Quaternion();
const _glbAxisQuat = new THREE.Quaternion();
const _glbParentWorld = new THREE.Quaternion();
const _glbParentWorldInv = new THREE.Quaternion();
const _glbRootWorld = new THREE.Quaternion();
const _glbRootWorldInv = new THREE.Quaternion();
const _glbParentInRoot = new THREE.Quaternion();
const _glbParentInRootInv = new THREE.Quaternion();
const _glbAxisX = new THREE.Vector3(1, 0, 0);
const _glbAxisY = new THREE.Vector3(0, 1, 0);
const _glbAxisZ = new THREE.Vector3(0, 0, 1);

function applyGlbBoneOffset(
  state: GlbAnimationState,
  bone: THREE.Bone | undefined,
  charPitchX: number,
  charYawY: number,
  charRollZ: number
): void {
  if (!bone) return;
  const rest = state.restQuats.get(bone);
  if (!rest) return;

  bone.quaternion.copy(rest);
  if (!bone.parent) return;

  // Express parent orientation relative to character root (asset.scene) so auto-spin never twists limbs
  state.root.updateWorldMatrix(true, false);
  state.root.getWorldQuaternion(_glbRootWorld);
  _glbRootWorldInv.copy(_glbRootWorld).invert();

  bone.parent.updateWorldMatrix(true, false);
  bone.parent.getWorldQuaternion(_glbParentWorld);
  _glbParentInRoot.copy(_glbRootWorldInv).multiply(_glbParentWorld);
  _glbParentInRootInv.copy(_glbParentInRoot).invert();

  _glbWorldDelta.identity();
  if (charYawY !== 0) {
    _glbAxisQuat.setFromAxisAngle(_glbAxisY, charYawY);
    _glbWorldDelta.premultiply(_glbAxisQuat);
  }
  if (charPitchX !== 0) {
    _glbAxisQuat.setFromAxisAngle(_glbAxisX, charPitchX);
    _glbWorldDelta.premultiply(_glbAxisQuat);
  }
  if (charRollZ !== 0) {
    _glbAxisQuat.setFromAxisAngle(_glbAxisZ, charRollZ);
    _glbWorldDelta.premultiply(_glbAxisQuat);
  }

  bone.quaternion
    .copy(rest)
    .premultiply(_glbParentInRoot)
    .premultiply(_glbWorldDelta)
    .premultiply(_glbParentInRootInv);
}

function createGlbAnimationState(asset: LoadedGLBAsset): GlbAnimationState {
  const boneMap = asset.boneMap || {};
  const restQuats = new Map<THREE.Bone, THREE.Quaternion>();
  Object.values(boneMap).forEach((bone) => {
    if (bone) restQuats.set(bone, bone.quaternion.clone());
  });
  const restHipsY = boneMap.Hips ? boneMap.Hips.position.y : null;

  let mixer: THREE.AnimationMixer | null = null;
  let idleAction: THREE.AnimationAction | null = null;
  let walkAction: THREE.AnimationAction | null = null;

  if (asset.animations.length > 0) {
    mixer = new THREE.AnimationMixer(asset.scene);
    const chosenIdle = asset.idleClip || (asset.walkClip ? null : asset.animations[0]);
    const chosenWalk = asset.walkClip || null;
    if (chosenIdle) {
      idleAction = mixer.clipAction(chosenIdle);
      idleAction.play();
    }
    if (chosenWalk && chosenWalk !== chosenIdle) {
      walkAction = mixer.clipAction(chosenWalk);
      if (idleAction) {
        walkAction.setEffectiveWeight(0);
      } else {
        walkAction.paused = true;
      }
      walkAction.play();
    }
  }

  return {
    root: asset.scene,
    mixer,
    idleAction,
    walkAction,
    activeMode: 'idle',
    boneMap,
    restQuats,
    restHipsY,
    phase: 0,
    walkBlend: 0,
  };
}

function resetGlbPose(state: GlbAnimationState): void {
  state.phase = 0;
  state.walkBlend = 0;
  state.restQuats.forEach((quat, bone) => {
    bone.quaternion.copy(quat);
  });
  if (state.boneMap.Hips && state.restHipsY !== null) {
    state.boneMap.Hips.position.y = state.restHipsY;
  }
  if (state.walkAction) {
    if (state.idleAction) {
      state.walkAction.fadeOut(0.18);
      state.idleAction.reset().fadeIn(0.18).play();
    } else {
      state.walkAction.time = 0;
      state.walkAction.paused = true;
    }
    state.activeMode = 'idle';
  }
}

function updateGlbAnimation(state: GlbAnimationState, dt: number, isWalking: boolean): void {
  if (state.mixer) {
    const nextMode: 'idle' | 'walk' = isWalking ? 'walk' : 'idle';
    if (nextMode !== state.activeMode) {
      if (state.idleAction && state.walkAction) {
        if (nextMode === 'walk') {
          state.idleAction.fadeOut(0.28);
          state.walkAction.reset().setEffectiveWeight(1).fadeIn(0.28).play();
        } else {
          state.walkAction.fadeOut(0.28);
          state.idleAction.reset().setEffectiveWeight(1).fadeIn(0.28).play();
        }
      } else if (state.walkAction) {
        state.walkAction.paused = nextMode !== 'walk';
      }
      state.activeMode = nextMode;
    }
    state.mixer.update(Math.min(dt, 0.05));
    return;
  }

  // World-space anatomical idle & walk controller for rigged human GLBs without embedded clips
  if (state.restQuats.size === 0) return;

  const targetBlend = isWalking ? 1 : 0;
  state.walkBlend = THREE.MathUtils.damp(state.walkBlend, targetBlend, 6, dt);
  state.phase += dt * (isWalking ? 5.2 : 1.9);

  const breath = Math.sin(state.phase * (isWalking ? 0.5 : 1.0));
  const walkSin = Math.sin(state.phase);
  const w = state.walkBlend;

  // Natural breathing & subtle torso counter-rotation (updated parent-to-child)
  applyGlbBoneOffset(state, state.boneMap.Spine, 0.012 * breath * (1 - w), 0.05 * walkSin * w, 0);
  applyGlbBoneOffset(state, state.boneMap.Spine2, 0.018 * breath, -0.06 * walkSin * w, 0);
  applyGlbBoneOffset(state, state.boneMap.Head, -0.012 * breath, 0.025 * Math.sin(state.phase * 0.45) * (1 - w), 0);

  // Legs: negative X rotates downward limb forward (+Z); positive X bends calf backward (-Z)
  const stride = 0.34 * w;
  applyGlbBoneOffset(state, state.boneMap.LeftUpLeg, -stride * walkSin, 0, 0);
  applyGlbBoneOffset(state, state.boneMap.LeftLeg, Math.max(0, walkSin) * 0.44 * w, 0, 0);
  applyGlbBoneOffset(state, state.boneMap.RightUpLeg, stride * walkSin, 0, 0);
  applyGlbBoneOffset(state, state.boneMap.RightLeg, Math.max(0, -walkSin) * 0.44 * w, 0, 0);

  // Arms: gently lower from 45° A-pose to relaxed standing posture (-Z lowers left arm, +Z lowers right arm)
  const armDrop = 0.48 + 0.014 * breath * (1 - w);
  const armSwing = 0.22 * w;
  applyGlbBoneOffset(state, state.boneMap.LeftArm, armSwing * walkSin, 0, -armDrop);
  applyGlbBoneOffset(state, state.boneMap.LeftForeArm, -0.14 - 0.08 * w, 0, 0);
  applyGlbBoneOffset(state, state.boneMap.RightArm, -armSwing * walkSin, 0, armDrop);
  applyGlbBoneOffset(state, state.boneMap.RightForeArm, -0.14 - 0.08 * w, 0, 0);

  if (state.boneMap.Hips && state.restHipsY !== null) {
    const bob = Math.abs(walkSin) * 0.016 * w;
    state.boneMap.Hips.position.y = state.restHipsY + bob;
  }
}

const FABRIC_ROUGHNESS_MAP: Record<FabricType, number> = {
  wool: 0.92,
  cotton: 0.86,
  denim: 0.88,
  silk: 0.34,
  linen: 0.9,
  polyester: 0.65,
  velvet: 0.94,
  leather: 0.42,
  satin: 0.28,
  chiffon: 0.62,
};

function applySafeGlbOutfitStyle(
  asset: LoadedGLBAsset,
  upperHex: string,
  lowerHex: string,
  shoeHex: string,
  fabric: FabricType,
  photoTexture: THREE.Texture | null
): void {
  const targetRoughness = FABRIC_ROUGHNESS_MAP[fabric] ?? 0.82;
  const tintGroup = (meshes: THREE.Mesh[], hex: string, allowPhotoTex: boolean) => {
    meshes.forEach((mesh) => {
      const matList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      matList.forEach((mat) => {
        if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
          // Only modify untextured modular garment meshes so baked photorealistic PBR textures never turn muddy
          if (mat.userData.__baseHadMap === undefined) {
            mat.userData.__baseHadMap = Boolean(mat.map);
          }
          if (!mat.userData.__baseHadMap) {
            mat.color.set(hex);
            mat.roughness = targetRoughness;
            if (allowPhotoTex && photoTexture) {
              mat.map = photoTexture;
            } else if (!allowPhotoTex || !photoTexture) {
              mat.map = null;
            }
            mat.needsUpdate = true;
          }
        }
      });
    });
  };

  tintGroup(asset.outfitMeshes.upper, upperHex, true);
  tintGroup(asset.outfitMeshes.lower, lowerHex, false);
  tintGroup(asset.outfitMeshes.footwear, shoeHex, false);
}

export interface Avatar3DViewerHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  resetCameraAndPose: () => void;
  forceResize: () => void;
  captureSnapshot: () => string | null;
}

interface Avatar3DViewerProps {
  gender: AvatarGender;
  measurements: BodyMeasurements;
  mannequinToneHex: string;
  garment: GarmentDefinition;
  companionBottom?: GarmentDefinition | null;
  fabric: FabricType;
  upperColor: string;
  lowerColor: string;
  footwearStyle: FootwearStyle;
  shoeColor: string;
  accessoryColor?: string;
  selectedAccessories?: string[];
  size: SizeCode;
  fit: FitType;
  photoTextureUrl: string | null;
  usePhotoTexture: boolean;
  customGlbAsset: LoadedGLBAsset | null;
  outfitMode?: 'original' | 'modular';
  hairColor?: string;
  skinToneTint?: string;
  skinToneHex?: string;
  expression?: AvatarExpression;
  faceTwinState?: FaceTwinState;
  productOverrides?: ProductCustomizationOverrides;
  patternType?: PatternType3D;
  onFacePreviewReady?: (previewDataUrl: string, sampledSkinHex: string) => void;
  isModelLoading?: boolean;
  loadingLabel?: string;
  modelError?: string | null;
  expectedModelPath?: string;
  cameraPreset: CameraPreset;
  presetSequence: number;
  isWalking: boolean;
  isAutoSpin: boolean;
}

const CAMERA_PRESET_POSITIONS: Record<CameraPreset, THREE.Vector3> = {
  front: new THREE.Vector3(0, 1.02, 3.55),
  side: new THREE.Vector3(3.55, 1.02, 0.0),
  back: new THREE.Vector3(0, 1.02, -3.55),
  'three-quarter': new THREE.Vector3(2.24, 1.02, 2.75),
};

function createSoftContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.05,
      size / 2,
      size / 2,
      size * 0.48
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createStudioCycloramaTexture(): THREE.CanvasTexture {
  const width = 1024;
  const height = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Base warm-dark studio vignette
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#0f1116');
    bgGrad.addColorStop(0.52, '#161922');
    bgGrad.addColorStop(0.84, '#111216');
    bgGrad.addColorStop(1, '#09090c');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Soft deep charcoal-slate radial glow centered behind the model
    const centerGlow = ctx.createRadialGradient(
      width * 0.5,
      height * 0.44,
      width * 0.04,
      width * 0.5,
      height * 0.44,
      width * 0.54
    );
    centerGlow.addColorStop(0, 'rgba(66, 74, 92, 0.72)');
    centerGlow.addColorStop(0.35, 'rgba(42, 48, 60, 0.48)');
    centerGlow.addColorStop(0.68, 'rgba(22, 24, 30, 0.16)');
    centerGlow.addColorStop(1, 'rgba(9, 9, 12, 0)');
    ctx.fillStyle = centerGlow;
    ctx.fillRect(0, 0, width, height);

    // Subtle warm showroom kiss behind shoulders for separation on dark suits
    const warmKiss = ctx.createRadialGradient(
      width * 0.54,
      height * 0.36,
      width * 0.02,
      width * 0.54,
      height * 0.36,
      width * 0.34
    );
    warmKiss.addColorStop(0, 'rgba(218, 198, 162, 0.12)');
    warmKiss.addColorStop(0.6, 'rgba(180, 160, 130, 0.03)');
    warmKiss.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = warmKiss;
    ctx.fillRect(0, 0, width, height);

    // Soft warm dark edge vignette
    const vignette = ctx.createRadialGradient(
      width * 0.5,
      height * 0.48,
      width * 0.28,
      width * 0.5,
      height * 0.5,
      width * 0.74
    );
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(8, 7, 9, 0.65)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createStageGlowTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.06,
      size / 2,
      size / 2,
      size * 0.5
    );
    grad.addColorStop(0, 'rgba(214, 198, 168, 0.22)');
    grad.addColorStop(0.38, 'rgba(130, 142, 168, 0.11)');
    grad.addColorStop(0.72, 'rgba(40, 46, 60, 0.03)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const Avatar3DViewer = React.forwardRef<Avatar3DViewerHandle, Avatar3DViewerProps>(
  (
    {
      gender,
      measurements,
      mannequinToneHex,
      garment,
      companionBottom,
      fabric,
      upperColor,
      lowerColor,
      footwearStyle,
      shoeColor,
      accessoryColor,
      selectedAccessories,
      size,
      fit,
      photoTextureUrl,
      usePhotoTexture,
      customGlbAsset,
      outfitMode = 'original',
      hairColor = '#ffffff',
      skinToneTint = '#ffffff',
      skinToneHex,
      expression = 'neutral',
      faceTwinState,
      productOverrides,
      patternType = 'solid',
      onFacePreviewReady,
      isModelLoading = false,
      loadingLabel,
      modelError = null,
      expectedModelPath,
      cameraPreset,
      presetSequence,
      isWalking,
      isAutoSpin,
    },
    ref
  ) => {
    const mountRef = useRef<HTMLDivElement>(null);
    const [webGlError, setWebGlError] = useState<string | null>(null);

    const stateRef = useRef({
      isWalking,
      isAutoSpin,
    });
    stateRef.current.isWalking = isWalking;
    stateRef.current.isAutoSpin = isAutoSpin;

    const threeRef = useRef<{
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
      renderer: THREE.WebGLRenderer;
      controls: OrbitControls;
      stageRoot: THREE.Group;
      glbAnim: GlbAnimationState | null;
      rbBridge: RocketboxBridgeHandle | null;
      photoTexture: THREE.Texture | null;
      patternTexture: THREE.CanvasTexture | null;
      faceTwinTexture: THREE.CanvasTexture | null;
      desiredCameraPos: THREE.Vector3 | null;
      desiredTarget: THREE.Vector3 | null;
      lastHeightCm: number;
      baseTargetY: number;
      syncSize: () => void;
    } | null>(null);

    const getPortraitFraming = (aspect: number) => {
      const safeAspect = Math.max(aspect || 1, 0.42);
      const isPortrait = safeAspect < 1.0;
      const distScale = isPortrait
        ? THREE.MathUtils.clamp(0.98 / safeAspect, 1.08, 1.42)
        : 1.0;
      const targetY = isPortrait ? 0.88 : 0.92;
      const fov = isPortrait
        ? THREE.MathUtils.clamp(40 + (1.0 - safeAspect) * 14, 40, 48)
        : 40;
      return { distScale, targetY, fov, isPortrait };
    };

    useImperativeHandle(ref, () => ({
      zoomIn: () => {
        const ctx = threeRef.current;
        if (!ctx) return;
        const offset = ctx.camera.position.clone().sub(ctx.controls.target);
        const nextLen = THREE.MathUtils.clamp(offset.length() * 0.84, 1.3, 6.2);
        offset.setLength(nextLen);
        ctx.desiredCameraPos = ctx.controls.target.clone().add(offset);
      },
      zoomOut: () => {
        const ctx = threeRef.current;
        if (!ctx) return;
        const offset = ctx.camera.position.clone().sub(ctx.controls.target);
        const nextLen = THREE.MathUtils.clamp(offset.length() * 1.18, 1.3, 6.2);
        offset.setLength(nextLen);
        ctx.desiredCameraPos = ctx.controls.target.clone().add(offset);
      },
      resetCameraAndPose: () => {
        const ctx = threeRef.current;
        if (!ctx) return;
        const { distScale, targetY } = getPortraitFraming(ctx.camera.aspect || 1);
        const frontPos = CAMERA_PRESET_POSITIONS.front.clone();
        frontPos.x *= distScale;
        frontPos.z *= distScale;
        ctx.desiredTarget = new THREE.Vector3(0, targetY, 0);
        ctx.desiredCameraPos = frontPos;
        ctx.stageRoot.rotation.y = 0;
        if (ctx.rbBridge) {
          ctx.rbBridge.resetPose();
        } else if (ctx.glbAnim) {
          resetGlbPose(ctx.glbAnim);
        }
      },
      forceResize: () => {
        threeRef.current?.syncSize();
      },
      captureSnapshot: () => {
        const ctx = threeRef.current;
        if (!ctx) return null;
        try {
          ctx.renderer.render(ctx.scene, ctx.camera);
          return ctx.renderer.domElement.toDataURL('image/png');
        } catch {
          return null;
        }
      },
    }));

    // 1. Initialize Clean Photography Fashion Studio WebGL Scene
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = (() => {
        try {
          const probe = document.createElement('canvas').getContext('webgl2');
          if (!probe) return true;
          const ext = probe.getExtension('WEBGL_debug_renderer_info');
          const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
          const gpu = String(probe.getParameter(param) || '');
          probe.getExtension('WEBGL_lose_context')?.loseContext();
          return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
        } catch {
          return false;
        }
      })();

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: true,
        });
      } catch {
        setWebGlError('WebGL hardware acceleration is unavailable in this browser.');
        return;
      }

      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      const initW = container.clientWidth;
      const initH = container.clientHeight;
      if (initW > 0 && initH > 0) {
        renderer.setSize(initW, initH, false);
      }
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = isSoftwareGl ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        setWebGlError('WebGL context lost. Reinitializing studio viewport...');
      };
      const handleContextRestored = () => {
        setWebGlError(null);
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      const scene = new THREE.Scene();
      // Luxury studio cyclorama gradient backdrop (soft charcoal-slate radial glow -> warm dark vignette)
      const cycloramaTex = createStudioCycloramaTexture();
      scene.background = cycloramaTex;
      scene.fog = new THREE.Fog('#0e1015', 8.0, 17.5);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envMap = pmrem.fromScene(roomEnv, 0.04).texture;
      scene.environment = envMap;

      const initialAspect = initW > 0 && initH > 0 ? initW / initH : 1;
      const initFraming = getPortraitFraming(initialAspect);
      const camera = new THREE.PerspectiveCamera(initFraming.fov, initialAspect, 0.1, 40);
      const initCamPos = CAMERA_PRESET_POSITIONS['three-quarter'].clone();
      initCamPos.x *= initFraming.distScale;
      initCamPos.z *= initFraming.distScale;
      camera.position.copy(initCamPos);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.065;
      controls.target.set(0, initFraming.targetY, 0);
      controls.minDistance = 1.3;
      controls.maxDistance = 6.8;
      controls.minPolarAngle = 0.14;
      controls.maxPolarAngle = Math.PI * 0.51;
      controls.enablePan = false;

      const stopTween = () => {
        if (threeRef.current) {
          threeRef.current.desiredCameraPos = null;
          threeRef.current.desiredTarget = null;
        }
      };
      controls.addEventListener('start', stopTween);

      // Exhibition Showroom Lighting Rig: Hemisphere Fill, Soft Warm Key, Cool Fill, Dual Rim Kickers
      const hemi = new THREE.HemisphereLight('#fff7eb', '#2a3346', 0.85);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight('#ffe8cc', 2.25);
      keyLight.position.set(2.55, 3.65, 3.15);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.radius = 5;
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 12;
      const d = 1.65;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d + 0.65;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0003;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight('#cfe0ff', 0.94);
      fillLight.position.set(-2.8, 2.2, 2.2);
      scene.add(fillLight);

      // Crisp cool rim/back light outlining shoulders & hair cleanly against the cyclorama
      const rimLight = new THREE.DirectionalLight('#bed8ff', 2.05);
      rimLight.position.set(-1.15, 2.95, -3.2);
      scene.add(rimLight);

      // Subtle warm-neutral edge kicker balancing opposite shoulder silhouette
      const kickerLight = new THREE.DirectionalLight('#f2e5d5', 0.88);
      kickerLight.position.set(2.15, 2.25, -2.75);
      scene.add(kickerLight);

      // Deep Studio Floor + Radial Stage Light Pool + Satin-Reflective Circular Pedestal
      const floorGeo = new THREE.CircleGeometry(9.0, 64);
      floorGeo.rotateX(-Math.PI / 2);
      const floorMat = new THREE.MeshStandardMaterial({
        color: '#111319',
        roughness: 0.72,
        metalness: 0.14,
      });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.position.y = -0.026;
      floor.receiveShadow = true;
      scene.add(floor);

      const stageGlowTex = createStageGlowTexture();
      const stageGlowGeo = new THREE.PlaneGeometry(4.6, 4.6);
      stageGlowGeo.rotateX(-Math.PI / 2);
      const stageGlowMat = new THREE.MeshBasicMaterial({
        map: stageGlowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.9,
      });
      const stageGlow = new THREE.Mesh(stageGlowGeo, stageGlowMat);
      stageGlow.position.y = -0.024;
      scene.add(stageGlow);

      const plinthGeo = new THREE.CylinderGeometry(1.04, 1.12, 0.026, 72);
      const plinthMat = new THREE.MeshPhysicalMaterial({
        color: '#1c202a',
        roughness: 0.34,
        metalness: 0.24,
        clearcoat: 0.38,
        clearcoatRoughness: 0.26,
        reflectivity: 0.6,
      });
      const plinth = new THREE.Mesh(plinthGeo, plinthMat);
      plinth.position.y = -0.013;
      plinth.receiveShadow = true;
      scene.add(plinth);

      // Refined champagne-platinum bevel ring + subtle concentric hairline ring
      const trimRingGeo = new THREE.TorusGeometry(1.045, 0.0038, 12, 96);
      trimRingGeo.rotateX(Math.PI / 2);
      const trimRingMat = new THREE.MeshStandardMaterial({
        color: '#c7b899',
        roughness: 0.32,
        metalness: 0.82,
      });
      const trimRing = new THREE.Mesh(trimRingGeo, trimRingMat);
      trimRing.position.y = -0.001;
      scene.add(trimRing);

      const innerRingGeo = new THREE.TorusGeometry(0.84, 0.0022, 8, 96);
      innerRingGeo.rotateX(Math.PI / 2);
      const innerRingMat = new THREE.MeshStandardMaterial({
        color: '#6b7280',
        roughness: 0.42,
        metalness: 0.72,
      });
      const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
      innerRing.position.y = 0.0005;
      scene.add(innerRing);

      // Soft contact shadow directly under shoes for crisp floor grounding
      const shadowTex = createSoftContactShadowTexture();
      const contactShadowGeo = new THREE.PlaneGeometry(1.02, 1.02);
      contactShadowGeo.rotateX(-Math.PI / 2);
      const contactShadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.58,
      });
      const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
      contactShadow.position.y = 0.002;
      scene.add(contactShadow);

      const stageRoot = new THREE.Group();
      scene.add(stageRoot);

      let lastAppliedIsPortrait = initFraming.isPortrait;

      const syncSize = () => {
        if (!container || !threeRef.current) return;
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w === 0 || h === 0) return;

        const nextAspect = w / h;
        const framing = getPortraitFraming(nextAspect);
        camera.aspect = nextAspect;
        camera.fov = framing.fov;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);

        if (framing.isPortrait !== lastAppliedIsPortrait) {
          lastAppliedIsPortrait = framing.isPortrait;
          controls.target.set(0, framing.targetY, 0);
          const offset = camera.position.clone().sub(controls.target);
          const baseDist = framing.isPortrait ? 3.55 * framing.distScale : 3.55;
          offset.setLength(baseDist);
          camera.position.copy(controls.target).add(offset);
          controls.update();
        }
      };

      threeRef.current = {
        scene,
        camera,
        renderer,
        controls,
        stageRoot,
        glbAnim: null,
        rbBridge: null,
        photoTexture: null,
        patternTexture: null,
        faceTwinTexture: null,
        desiredCameraPos: null,
        desiredTarget: null,
        lastHeightCm: DEFAULT_MEASUREMENTS[gender].heightCm,
        baseTargetY: initFraming.targetY,
        syncSize,
      };

      const resizeObserver = new ResizeObserver(() => {
        syncSize();
      });
      resizeObserver.observe(container);
      window.addEventListener('resize', syncSize);
      window.addEventListener('orientationchange', syncSize);
      const mountRafId = requestAnimationFrame(() => syncSize());
      const delayedResizeTimer = window.setTimeout(() => syncSize(), 150);

      let lastFrameTime = performance.now();
      let rafId = 0;

      const animate = () => {
        rafId = requestAnimationFrame(animate);
        const now = performance.now();
        const dt = Math.min((now - lastFrameTime) / 1000, 0.1);
        lastFrameTime = now;
        const ctx = threeRef.current;
        if (!ctx) return;

        if (ctx.desiredCameraPos) {
          ctx.camera.position.x = THREE.MathUtils.damp(
            ctx.camera.position.x,
            ctx.desiredCameraPos.x,
            7,
            dt
          );
          ctx.camera.position.y = THREE.MathUtils.damp(
            ctx.camera.position.y,
            ctx.desiredCameraPos.y,
            7,
            dt
          );
          ctx.camera.position.z = THREE.MathUtils.damp(
            ctx.camera.position.z,
            ctx.desiredCameraPos.z,
            7,
            dt
          );
          if (ctx.camera.position.distanceTo(ctx.desiredCameraPos) < 0.008) {
            ctx.desiredCameraPos = null;
          }
        }

        if (ctx.desiredTarget) {
          ctx.controls.target.lerp(ctx.desiredTarget, 1 - Math.exp(-7 * dt));
          if (ctx.controls.target.distanceTo(ctx.desiredTarget) < 0.005) {
            ctx.desiredTarget = null;
          }
        }

        if (stateRef.current.isAutoSpin) {
          ctx.stageRoot.rotation.y += dt * 0.55;
        }

        if (ctx.rbBridge) {
          ctx.rbBridge.updateAnimation(dt, stateRef.current.isWalking);
        } else if (ctx.glbAnim) {
          updateGlbAnimation(ctx.glbAnim, dt, stateRef.current.isWalking);
        }

        ctx.controls.update();
        renderer.render(scene, camera);
      };

      animate();

      return () => {
        cancelAnimationFrame(rafId);
        cancelAnimationFrame(mountRafId);
        window.clearTimeout(delayedResizeTimer);
        window.removeEventListener('resize', syncSize);
        window.removeEventListener('orientationchange', syncSize);
        resizeObserver.disconnect();
        controls.removeEventListener('start', stopTween);
        controls.dispose();
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

        if (threeRef.current?.rbBridge) {
          threeRef.current.rbBridge.dispose();
          threeRef.current.rbBridge = null;
        }
        if (threeRef.current?.glbAnim) {
          threeRef.current.glbAnim.mixer?.stopAllAction();
          threeRef.current.glbAnim = null;
        }
        if (threeRef.current?.photoTexture) {
          threeRef.current.photoTexture.dispose();
        }
        if (threeRef.current?.patternTexture) {
          threeRef.current.patternTexture.dispose();
        }
        if (threeRef.current?.faceTwinTexture) {
          threeRef.current.faceTwinTexture.dispose();
        }
        floorGeo.dispose();
        floorMat.dispose();
        stageGlowGeo.dispose();
        stageGlowMat.dispose();
        stageGlowTex.dispose();
        cycloramaTex.dispose();
        plinthGeo.dispose();
        plinthMat.dispose();
        trimRingGeo.dispose();
        trimRingMat.dispose();
        innerRingGeo.dispose();
        innerRingMat.dispose();
        contactShadowGeo.dispose();
        contactShadowMat.dispose();
        shadowTex.dispose();
        envMap.dispose();
        roomEnv.dispose();
        pmrem.dispose();
        renderer.dispose();
        threeRef.current = null;
      };
    }, []);

    // 2. Mount Real GLB Human Character ONLY (Never render the legacy procedural mannequin)
    useEffect(() => {
      const ctx = threeRef.current;
      if (!ctx) return;

      if (ctx.rbBridge) {
        ctx.rbBridge.dispose();
        ctx.rbBridge = null;
      }
      if (ctx.glbAnim) {
        ctx.glbAnim.mixer?.stopAllAction();
        ctx.glbAnim = null;
      }
      ctx.stageRoot.clear();

      if (customGlbAsset) {
        ctx.stageRoot.rotation.y = 0;
        customGlbAsset.applyMaxAnisotropy(ctx.renderer.capabilities.getMaxAnisotropy());

        if (isRocketboxAsset(customGlbAsset)) {
          const bridge = createRocketboxBridge(customGlbAsset, gender, measurements);
          bridge.applyAppearance({
            outfitMode,
            hairColor,
            skinToneTint,
            skinToneHex,
            expression,
          });
          bridge.applyBodyMeasurements(measurements);
          if (ctx.patternTexture) {
            ctx.patternTexture.dispose();
            ctx.patternTexture = null;
          }
          ctx.patternTexture = createPatternCanvasTexture(patternType, upperColor);
          bridge.updateOutfit({
            garment,
            companionBottom,
            fabric,
            upperColor,
            lowerColor,
            footwearStyle,
            shoeColor,
            accessoryColor,
            selectedAccessories: selectedAccessories || [],
            size,
            fit,
            photoTexture: usePhotoTexture ? ctx.photoTexture : null,
            patternTexture: ctx.patternTexture,
            productOverrides,
          });
          ctx.rbBridge = bridge;
          ctx.stageRoot.add(bridge.group);
        } else {
          applySafeGlbOutfitStyle(
            customGlbAsset,
            upperColor,
            lowerColor,
            shoeColor,
            fabric,
            usePhotoTexture ? ctx.photoTexture : null
          );
          ctx.stageRoot.add(customGlbAsset.scene);
          ctx.glbAnim = createGlbAnimationState(customGlbAsset);
        }

        // Frame camera target around the loaded character's vertical center
        const box = new THREE.Box3().setFromObject(customGlbAsset.scene);
        const sizeVec = box.getSize(new THREE.Vector3());
        const defaultH = DEFAULT_MEASUREMENTS[gender].heightCm;
        const hRatio = THREE.MathUtils.clamp((measurements.heightCm || defaultH) / defaultH, 0.84, 1.22);
        const baseTargetY =
          sizeVec.y > 0.01
            ? THREE.MathUtils.clamp((sizeVec.y / Math.max(hRatio, 0.5)) * 0.51, 0.78, 1.08)
            : getPortraitFraming(ctx.camera.aspect || 1).targetY;
        ctx.baseTargetY = baseTargetY;
        ctx.lastHeightCm = measurements.heightCm || defaultH;
        ctx.controls.target.set(0, THREE.MathUtils.clamp(baseTargetY * hRatio, 0.76, 1.12), 0);
      } else {
        const framing = getPortraitFraming(ctx.camera.aspect || 1);
        ctx.baseTargetY = framing.targetY;
        ctx.lastHeightCm = DEFAULT_MEASUREMENTS[gender].heightCm;
        ctx.controls.target.set(0, framing.targetY, 0);
      }
    }, [gender, customGlbAsset]);

    // 2b. Live Appearance Updates (Hair Color, Skin Tone Match/Tint, ARKit Expression, Outfit Mode)
    useEffect(() => {
      const ctx = threeRef.current;
      if (!ctx?.rbBridge) return;
      ctx.rbBridge.applyAppearance({
        outfitMode,
        hairColor,
        skinToneTint,
        skinToneHex,
        expression,
      });
    }, [outfitMode, hairColor, skinToneTint, skinToneHex, expression, customGlbAsset]);

    // 2b-ii. Preserve crisp original .glb head geometry (Face & Skin Twin applies auto skin-tone match only)
    useEffect(() => {
      const ctx = threeRef.current;
      if (!ctx?.rbBridge) return;
      ctx.rbBridge.applyFaceTwinTexture(null);
      if (ctx.faceTwinTexture) {
        ctx.faceTwinTexture.dispose();
        ctx.faceTwinTexture = null;
      }
    }, [faceTwinState?.enabled, faceTwinState?.photoDataUrl, gender, customGlbAsset]);

    // 2c. Live Body Proportion Morphing & Proportional Height Camera Framing
    useEffect(() => {
      const ctx = threeRef.current;
      if (!ctx) return;

      const defaultH = DEFAULT_MEASUREMENTS[gender].heightCm;
      const nextH = measurements.heightCm || defaultH;
      const prevH = ctx.lastHeightCm || defaultH;

      if (ctx.rbBridge) {
        ctx.rbBridge.applyBodyMeasurements(measurements);
      } else if (customGlbAsset) {
        const hRatio = THREE.MathUtils.clamp(nextH / defaultH, 0.84, 1.22);
        const hXZ = 1 + (hRatio - 1) * 0.16;
        customGlbAsset.scene.scale.set(hXZ, hRatio, hXZ);
        customGlbAsset.scene.position.y = 0;
      }

      if (Math.abs(nextH - prevH) > 0.25) {
        const prevRatio = THREE.MathUtils.clamp(prevH / defaultH, 0.84, 1.22);
        const nextRatio = THREE.MathUtils.clamp(nextH / defaultH, 0.84, 1.22);
        const nextTargetY = THREE.MathUtils.clamp(ctx.baseTargetY * nextRatio, 0.76, 1.12);

        const offset = ctx.camera.position.clone().sub(ctx.controls.target);
        const distFactor = Math.pow(nextRatio / Math.max(prevRatio, 0.5), 0.65);
        offset.setLength(THREE.MathUtils.clamp(offset.length() * distFactor, 1.3, 6.2));

        ctx.desiredTarget = new THREE.Vector3(0, nextTargetY, 0);
        ctx.desiredCameraPos = ctx.desiredTarget.clone().add(offset);
        ctx.lastHeightCm = nextH;
      }
    }, [measurements, gender, customGlbAsset]);

    // 2d. Fast In-Place Accessory Toggle & Independent Product Overrides
    useEffect(() => {
      const ctx = threeRef.current;
      if (!ctx?.rbBridge) return;
      ctx.rbBridge.updateAccessories(
        selectedAccessories || [],
        accessoryColor || '#d4af37',
        productOverrides
      );
    }, [selectedAccessories, accessoryColor, productOverrides, customGlbAsset]);

    // 3. Fast In-Place Outfit, Color, Fabric, Pattern, Footwear & Fit Swap
    useEffect(() => {
      const ctx = threeRef.current;
      if (!ctx || !customGlbAsset) return;

      if (ctx.rbBridge) {
        if (ctx.patternTexture) {
          ctx.patternTexture.dispose();
          ctx.patternTexture = null;
        }
        ctx.patternTexture = createPatternCanvasTexture(patternType, upperColor);
        ctx.rbBridge.updateOutfit({
          garment,
          companionBottom,
          fabric,
          upperColor,
          lowerColor,
          footwearStyle,
          shoeColor,
          accessoryColor,
          selectedAccessories: selectedAccessories || [],
          size,
          fit,
          photoTexture: usePhotoTexture ? ctx.photoTexture : null,
          patternTexture: ctx.patternTexture,
          productOverrides,
        });
        return;
      }

      applySafeGlbOutfitStyle(
        customGlbAsset,
        upperColor,
        lowerColor,
        shoeColor,
        fabric,
        usePhotoTexture ? ctx.photoTexture : null
      );
    }, [
      garment,
      companionBottom,
      fabric,
      patternType,
      upperColor,
      lowerColor,
      footwearStyle,
      shoeColor,
      accessoryColor,
      productOverrides,
      size,
      fit,
      usePhotoTexture,
      Boolean(
        selectedAccessories?.some(
          (id) => id.includes('watch') || id.includes('bracelet') || id.includes('bangles')
        )
      ),
      customGlbAsset,
    ]);

    // 4. Load Uploaded Photo Texture cleanly when enabled
    useEffect(() => {
      const ctx = threeRef.current;
      if (!ctx) return;

      if (ctx.photoTexture) {
        ctx.photoTexture.dispose();
        ctx.photoTexture = null;
      }

      if (!usePhotoTexture || !photoTextureUrl) {
        if (ctx.rbBridge) {
          ctx.rbBridge.updateOutfit({
            garment,
            companionBottom,
            fabric,
            upperColor,
            lowerColor,
            footwearStyle,
            shoeColor,
            accessoryColor,
            selectedAccessories: selectedAccessories || [],
            size,
            fit,
            photoTexture: null,
          });
        } else if (customGlbAsset) {
          applySafeGlbOutfitStyle(customGlbAsset, upperColor, lowerColor, shoeColor, fabric, null);
        }
        return;
      }

      const loader = new THREE.TextureLoader();
      loader.load(photoTextureUrl, (tex) => {
        if (!threeRef.current) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(3, 3);
        tex.anisotropy = 8;
        threeRef.current.photoTexture = tex;

        if (threeRef.current.rbBridge) {
          threeRef.current.rbBridge.updateOutfit({
            garment,
            companionBottom,
            fabric,
            upperColor,
            lowerColor,
            footwearStyle,
            shoeColor,
            accessoryColor,
            selectedAccessories: selectedAccessories || [],
            size,
            fit,
            photoTexture: tex,
          });
        } else if (customGlbAsset) {
          applySafeGlbOutfitStyle(customGlbAsset, upperColor, lowerColor, shoeColor, fabric, tex);
        }
      });
    }, [usePhotoTexture, photoTextureUrl, customGlbAsset]);

    // 5. Camera View Preset Updates
    useEffect(() => {
      const ctx = threeRef.current;
      if (!ctx) return;
      const basePos = CAMERA_PRESET_POSITIONS[cameraPreset].clone();
      const { distScale, targetY } = getPortraitFraming(ctx.camera.aspect || 1);
      basePos.x *= distScale;
      basePos.z *= distScale;
      ctx.desiredTarget = new THREE.Vector3(0, targetY, 0);
      ctx.desiredCameraPos = basePos;
    }, [cameraPreset, presetSequence]);

    if (webGlError) {
      const isFlaredSilhouette =
        garment.archetype === 'anarkali' ||
        garment.archetype === 'evening-gown' ||
        garment.archetype === 'long-dress' ||
        garment.archetype === 'abaya';
      const isShortUpper =
        garment.archetype === 'waistcoat' ||
        garment.archetype === 'blazer' ||
        garment.archetype === 'jacket' ||
        garment.archetype === 'tshirt' ||
        garment.archetype === 'polo-shirt' ||
        garment.archetype === 'dress-shirt' ||
        garment.archetype === 'casual-shirt';

      return (
        <div className="flex h-full w-full items-center justify-center bg-[#08090B] p-4 sm:p-6 overflow-y-auto">
          <div className="w-full max-w-md rounded-2xl border border-white/[0.12] bg-[#141518]/90 p-5 sm:p-6 shadow-2xl backdrop-blur-xl text-center">
            <div className="mx-auto mb-3 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.06] px-3 py-1 text-sm font-bold uppercase tracking-widest text-[#F5F5F5]">
              <Sparkles size={12} />
              <span>Atelier Studio Silhouette Preview</span>
            </div>

            {/* Tailored Vector Mannequin & Garment Silhouette */}
            <div className="mx-auto my-2 flex h-56 w-48 items-center justify-center rounded-2xl border border-white/10 bg-gradient-to-b from-zinc-800/60 to-zinc-950/90 p-3 shadow-inner">
              <svg viewBox="0 0 180 240" className="h-full w-full drop-shadow-xl" aria-label={garment.name}>
                {/* Pedestal shadow */}
                <ellipse cx="90" cy="226" rx="46" ry="7" fill="rgba(0,0,0,0.55)" />
                {/* Sculpted Mannequin Head & Neck */}
                <circle cx="90" cy="28" r="14" fill={mannequinToneHex} opacity="0.92" />
                <rect x="84" y="40" width="12" height="14" rx="5" fill={mannequinToneHex} opacity="0.88" />
                {/* Lower / Trousers */}
                {!isFlaredSilhouette && (
                  <g fill={lowerColor} stroke="rgba(255,255,255,0.22)" strokeWidth="1.2">
                    <path d="M68 122 L88 122 L86 218 L72 218 Z" />
                    <path d="M92 122 L112 122 L108 218 L94 218 Z" />
                  </g>
                )}
                {/* Upper / Full Couture Garment Silhouette */}
                {isFlaredSilhouette ? (
                  <path
                    d="M66 56 Q90 48 114 56 L136 86 L124 94 L112 72 L114 114 L138 214 Q90 224 42 214 L66 114 L68 72 L56 94 L44 86 Z"
                    fill={upperColor}
                    stroke="rgba(255,255,255,0.28)"
                    strokeWidth="1.5"
                  />
                ) : isShortUpper ? (
                  <path
                    d="M62 56 Q90 48 118 56 L142 98 L128 106 L114 78 L113 132 L67 132 L66 78 L52 106 L38 98 Z"
                    fill={upperColor}
                    stroke="rgba(255,255,255,0.28)"
                    strokeWidth="1.5"
                  />
                ) : (
                  <path
                    d="M62 56 Q90 48 118 56 L142 104 L128 110 L114 78 L116 170 Q90 176 64 170 L66 78 L52 110 L38 104 Z"
                    fill={upperColor}
                    stroke="rgba(255,255,255,0.28)"
                    strokeWidth="1.5"
                  />
                )}
                {/* Mandarin Collar & Center Placket Gold Accent */}
                <path d="M81 52 Q90 58 99 52" fill="none" stroke="#e5c17b" strokeWidth="2.5" strokeLinecap="round" />
                <line x1="90" y1="56" x2="90" y2="98" stroke="#e5c17b" strokeWidth="2" strokeDasharray="3 3" />
              </svg>
            </div>

            <h3 className="text-sm font-bold text-white">{garment.name}</h3>
            <p className="mt-1 text-sm text-zinc-400">
              {fabric.toUpperCase()} &bull; {fit.toUpperCase()} FIT &bull; SIZE {size}
            </p>
            <div className="mt-3 flex items-center justify-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-sm font-mono text-zinc-200">
                <span className="h-3 w-3 rounded-full border border-white/30" style={{ backgroundColor: upperColor }} />
                Upper {upperColor}
              </span>
              {!isFlaredSilhouette && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-sm font-mono text-zinc-200">
                  <span className="h-3 w-3 rounded-full border border-white/30" style={{ backgroundColor: lowerColor }} />
                  Lower {lowerColor}
                </span>
              )}
            </div>
            <p className="mt-3 text-sm leading-relaxed text-zinc-500">
              WebGL hardware context is disabled on this device ({webGlError}); showing calibrated 2D studio silhouette instead.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="relative h-full w-full">
        <div
          ref={mountRef}
          className="absolute inset-0 h-full w-full touch-none cursor-grab active:cursor-grabbing select-none"
          title="Drag to orbit 360° • Scroll to zoom"
        />
        {isModelLoading && (
          <div
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[#0d0f14]/65 backdrop-blur-sm"
            role="status"
            aria-live="polite"
          >
            <div className="flex items-center gap-3 rounded-full border border-white/[0.12] bg-zinc-900/60 backdrop-blur-2xl px-5 py-2.5 shadow-[0_20px_50px_-14px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.10)]">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#DEC07A]/30 border-t-[#DEC07A]" />
              <span className="text-xs sm:text-sm font-semibold text-[#FAF6F0]">
                {loadingLabel || 'Loading 3D model...'}
              </span>
            </div>
          </div>
        )}
        {!isModelLoading && !customGlbAsset && modelError && (
          <div
            className="absolute inset-0 z-10 flex items-center justify-center p-4 pointer-events-none"
            role="alert"
            aria-live="assertive"
          >
            <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-[#D6B36A]/35 bg-[#141518] p-5 text-center shadow-2xl">
              <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-amber-400/35 bg-amber-500/10 text-amber-300">
                <AlertTriangle size={20} />
              </div>
              <h3 className="text-sm font-bold text-[#FAF6F0]">
                3D {gender === 'male' ? 'Male' : 'Female'} Model Missing
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#A8A39B]">
                {modelError}
              </p>
              <div className="mt-3 rounded-lg border border-white/10 bg-[#09090B] px-3 py-2 font-mono text-[11px] text-[#DFC07A]">
                Expected: public{expectedModelPath || `/models/${gender}.glb`}
              </div>
              <p className="mt-2.5 text-[11px] leading-relaxed text-[#8B867E]">
                Add valid, fully clothed rigged <code className="text-[#FAF6F0]">male.glb</code> and{' '}
                <code className="text-[#FAF6F0]">female.glb</code> files inside{' '}
                <code className="text-[#FAF6F0]">public/models/</code>, or click{' '}
                <span className="font-semibold text-[#FAF6F0]">Import GLB</span> to preview one directly.
                The legacy procedural mannequin has been disabled.
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }
);

Avatar3DViewer.displayName = 'Avatar3DViewer';
