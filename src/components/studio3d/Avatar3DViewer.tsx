import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sparkles } from 'lucide-react';
import {
  AvatarGender,
  BodyMeasurements,
  CameraPreset,
  FabricType,
  FitType,
  FootwearStyle,
  GarmentDefinition,
  SizeCode,
} from './types';
import { AvatarRig, buildAvatarRig } from './avatarBuilder';
import { BuiltOutfitHandles, buildOutfitOnRig } from './clothingBuilder';
import {
  HumanoidAnimationController,
  createHumanoidAnimationController,
} from './WalkAnimation';
import { LoadedGLBAsset } from './garmentLoader';

export interface Avatar3DViewerHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  resetCameraAndPose: () => void;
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
  size: SizeCode;
  fit: FitType;
  photoTextureUrl: string | null;
  usePhotoTexture: boolean;
  customGlbAsset: LoadedGLBAsset | null;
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
      size,
      fit,
      photoTextureUrl,
      usePhotoTexture,
      customGlbAsset,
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
      avatarRig: AvatarRig | null;
      animCtrl: HumanoidAnimationController | null;
      glbMixer: THREE.AnimationMixer | null;
      outfitHandle: BuiltOutfitHandles | null;
      photoTexture: THREE.Texture | null;
      desiredCameraPos: THREE.Vector3 | null;
      desiredTarget: THREE.Vector3 | null;
    } | null>(null);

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
        const aspect = ctx.camera.aspect || 1;
        const distScale =
          aspect < 0.72 ? THREE.MathUtils.clamp(0.72 / Math.max(aspect, 0.45), 1.0, 1.35) : 1.0;
        const frontPos = CAMERA_PRESET_POSITIONS.front.clone();
        frontPos.x *= distScale;
        frontPos.z *= distScale;
        ctx.desiredTarget = new THREE.Vector3(0, 0.92, 0);
        ctx.desiredCameraPos = frontPos;
        ctx.stageRoot.rotation.y = 0;
        ctx.animCtrl?.resetPose();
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
      renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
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
      // Sleek editorial dark studio backdrop (#0e0f13)
      scene.background = new THREE.Color('#0e0f13');
      scene.fog = new THREE.Fog('#0e0f13', 7.5, 16);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envMap = pmrem.fromScene(roomEnv, 0.04).texture;
      scene.environment = envMap;

      const initialAspect =
        Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1);
      const camera = new THREE.PerspectiveCamera(40, initialAspect, 0.1, 40);
      const initDistScale =
        initialAspect < 0.72
          ? THREE.MathUtils.clamp(0.72 / Math.max(initialAspect, 0.45), 1.0, 1.35)
          : 1.0;
      const initCamPos = CAMERA_PRESET_POSITIONS['three-quarter'].clone();
      initCamPos.x *= initDistScale;
      initCamPos.z *= initDistScale;
      camera.position.copy(initCamPos);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.065;
      controls.target.set(0, 0.92, 0);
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

      // Original 3-Point Dark Studio Rig (Warm Key, Cool Fill, Rim Separation)
      const hemi = new THREE.HemisphereLight('#f1f5f9', '#1e2430', 0.62);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight('#fff5ea', 2.05);
      keyLight.position.set(2.3, 3.6, 3.2);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.radius = 3;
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

      const fillLight = new THREE.DirectionalLight('#dbeafe', 0.95);
      fillLight.position.set(-2.6, 2.2, 1.9);
      scene.add(fillLight);

      const rimLight = new THREE.DirectionalLight('#f8fafc', 1.35);
      rimLight.position.set(-0.6, 2.8, -3.2);
      scene.add(rimLight);

      // Matte Dark Studio Floor + Slate Turntable Plinth + Soft Contact Shadow
      const floorGeo = new THREE.CircleGeometry(8.5, 64);
      floorGeo.rotateX(-Math.PI / 2);
      const floorMat = new THREE.MeshStandardMaterial({
        color: '#101218',
        roughness: 0.78,
        metalness: 0.08,
      });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.position.y = -0.025;
      floor.receiveShadow = true;
      scene.add(floor);

      const plinthGeo = new THREE.CylinderGeometry(1.02, 1.08, 0.024, 64);
      const plinthMat = new THREE.MeshStandardMaterial({
        color: '#1b1f29',
        roughness: 0.55,
        metalness: 0.18,
      });
      const plinth = new THREE.Mesh(plinthGeo, plinthMat);
      plinth.position.y = -0.012;
      plinth.receiveShadow = true;
      scene.add(plinth);

      // Subtle hairline brushed aluminum bevel ring on turntable
      const trimRingGeo = new THREE.TorusGeometry(1.025, 0.004, 10, 72);
      trimRingGeo.rotateX(Math.PI / 2);
      const trimRingMat = new THREE.MeshStandardMaterial({
        color: '#64748b',
        roughness: 0.35,
        metalness: 0.75,
      });
      const trimRing = new THREE.Mesh(trimRingGeo, trimRingMat);
      trimRing.position.y = -0.001;
      scene.add(trimRing);

      // Contact shadow directly under shoes
      const shadowTex = createSoftContactShadowTexture();
      const contactShadowGeo = new THREE.PlaneGeometry(0.95, 0.95);
      contactShadowGeo.rotateX(-Math.PI / 2);
      const contactShadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.52,
      });
      const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
      contactShadow.position.y = 0.002;
      scene.add(contactShadow);

      const stageRoot = new THREE.Group();
      scene.add(stageRoot);

      threeRef.current = {
        scene,
        camera,
        renderer,
        controls,
        stageRoot,
        avatarRig: null,
        animCtrl: null,
        glbMixer: null,
        outfitHandle: null,
        photoTexture: null,
        desiredCameraPos: null,
        desiredTarget: null,
      };

      const resizeObserver = new ResizeObserver(() => {
        if (!container || !threeRef.current) return;
        const w = Math.max(container.clientWidth, 1);
        const h = Math.max(container.clientHeight, 1);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
      resizeObserver.observe(container);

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

        if (ctx.animCtrl) {
          ctx.animCtrl.setWalking(stateRef.current.isWalking);
          ctx.animCtrl.update(dt);
        }
        if (ctx.glbMixer) {
          ctx.glbMixer.update(Math.min(dt, 0.05));
        }

        ctx.controls.update();
        renderer.render(scene, camera);
      };

      animate();

      return () => {
        cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        controls.removeEventListener('start', stopTween);
        controls.dispose();
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

        if (threeRef.current?.outfitHandle) {
          threeRef.current.outfitHandle.dispose();
        }
        if (threeRef.current?.animCtrl) {
          threeRef.current.animCtrl.dispose();
        }
        if (threeRef.current?.avatarRig) {
          threeRef.current.avatarRig.dispose();
        }
        if (threeRef.current?.photoTexture) {
          threeRef.current.photoTexture.dispose();
        }
        floorGeo.dispose();
        floorMat.dispose();
        plinthGeo.dispose();
        plinthMat.dispose();
        trimRingGeo.dispose();
        trimRingMat.dispose();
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

    // 2. Rebuild Humanoid Skeleton + Mesh ONLY when Gender, Measurements, or Skin Tone change
    useEffect(() => {
      const ctx = threeRef.current;
      if (!ctx) return;

      if (ctx.outfitHandle) {
        ctx.outfitHandle.dispose();
        ctx.outfitHandle = null;
      }
      if (ctx.animCtrl) {
        ctx.animCtrl.dispose();
        ctx.animCtrl = null;
      }
      if (ctx.avatarRig) {
        ctx.avatarRig.dispose();
        ctx.avatarRig = null;
      }
      if (ctx.glbMixer) {
        ctx.glbMixer.stopAllAction();
        ctx.glbMixer = null;
      }
      ctx.stageRoot.clear();

      const rig = buildAvatarRig(gender, measurements, mannequinToneHex);
      ctx.avatarRig = rig;
      ctx.stageRoot.add(rig.root);

      const animCtrl = createHumanoidAnimationController(rig);
      animCtrl.setWalking(stateRef.current.isWalking);
      ctx.animCtrl = animCtrl;

      if (customGlbAsset) {
        ctx.stageRoot.add(customGlbAsset.scene);
        if (customGlbAsset.animations.length > 0) {
          ctx.glbMixer = new THREE.AnimationMixer(customGlbAsset.scene);
          ctx.glbMixer.clipAction(customGlbAsset.animations[0]).play();
        }
      } else {
        ctx.outfitHandle = buildOutfitOnRig(rig, {
          garment,
          companionBottom,
          fabric,
          upperColor,
          lowerColor,
          footwearStyle,
          shoeColor,
          accessoryColor,
          size,
          fit,
          photoTexture: usePhotoTexture ? ctx.photoTexture : null,
        });
      }

      ctx.controls.target.set(0, 0.92, 0);
    }, [gender, measurements, mannequinToneHex, customGlbAsset]);

    // 3. Fast In-Place Outfit & Footwear Swap (Preserves Camera Position & Active Walk Animation!)
    useEffect(() => {
      const ctx = threeRef.current;
      if (!ctx || !ctx.avatarRig || customGlbAsset) return;

      ctx.outfitHandle?.dispose();
      ctx.outfitHandle = buildOutfitOnRig(ctx.avatarRig, {
        garment,
        companionBottom,
        fabric,
        upperColor,
        lowerColor,
        footwearStyle,
        shoeColor,
        accessoryColor,
        size,
        fit,
        photoTexture: usePhotoTexture ? ctx.photoTexture : null,
      });
    }, [garment, companionBottom, fabric, upperColor, lowerColor, footwearStyle, shoeColor, accessoryColor, size, fit, usePhotoTexture]);

    // 4. Load Uploaded Photo Texture cleanly when enabled
    useEffect(() => {
      const ctx = threeRef.current;
      if (!ctx) return;

      if (ctx.photoTexture) {
        ctx.photoTexture.dispose();
        ctx.photoTexture = null;
      }

      if (!usePhotoTexture || !photoTextureUrl) {
        if (ctx.avatarRig && !customGlbAsset) {
          ctx.outfitHandle?.dispose();
          ctx.outfitHandle = buildOutfitOnRig(ctx.avatarRig, {
            garment,
            companionBottom,
            fabric,
            upperColor,
            lowerColor,
            footwearStyle,
            shoeColor,
            accessoryColor,
            size,
            fit,
            photoTexture: null,
          });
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

        if (threeRef.current.avatarRig && !customGlbAsset) {
          threeRef.current.outfitHandle?.dispose();
          threeRef.current.outfitHandle = buildOutfitOnRig(threeRef.current.avatarRig, {
            garment,
            companionBottom,
            fabric,
            upperColor,
            lowerColor,
            footwearStyle,
            shoeColor,
            accessoryColor,
            size,
            fit,
            photoTexture: tex,
          });
        }
      });
    }, [usePhotoTexture, photoTextureUrl]);

    // 5. Camera View Preset Updates
    useEffect(() => {
      const ctx = threeRef.current;
      if (!ctx) return;
      const basePos = CAMERA_PRESET_POSITIONS[cameraPreset].clone();
      const aspect = ctx.camera.aspect || 1;
      const distScale =
        aspect < 0.72 ? THREE.MathUtils.clamp(0.72 / Math.max(aspect, 0.45), 1.0, 1.35) : 1.0;
      basePos.x *= distScale;
      basePos.z *= distScale;
      ctx.desiredTarget = new THREE.Vector3(0, 0.92, 0);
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
        <div className="flex h-full w-full items-center justify-center bg-[#11151d] p-4 sm:p-6 overflow-y-auto">
          <div className="w-full max-w-md rounded-2xl border border-amber-400/25 bg-zinc-900/90 p-5 sm:p-6 shadow-2xl backdrop-blur-xl text-center">
            <div className="mx-auto mb-3 inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-sm font-bold uppercase tracking-widest text-amber-300">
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
      <div
        ref={mountRef}
        className="h-full w-full touch-none cursor-grab active:cursor-grabbing select-none"
        title="Drag to orbit 360° • Scroll to zoom"
      />
    );
  }
);

Avatar3DViewer.displayName = 'Avatar3DViewer';
