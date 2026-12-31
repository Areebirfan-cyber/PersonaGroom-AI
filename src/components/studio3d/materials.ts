import * as THREE from 'three';
import { AvatarGender, FABRIC_SPECS, FabricType } from './types';

const bumpCache = new Map<string, THREE.CanvasTexture>();
const roughnessCache = new Map<string, THREE.CanvasTexture>();
const colorTexCache = new Map<string, THREE.CanvasTexture>();

function makeProceduralTexture(
  cache: Map<string, THREE.CanvasTexture>,
  key: string,
  size: number,
  drawFn: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeatX: number,
  repeatY: number,
  srgb: boolean
): THREE.CanvasTexture {
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    drawFn(ctx, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;

  cache.set(key, tex);
  return tex;
}

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise2(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function getSkinMicroBumpTexture(): THREE.CanvasTexture {
  return makeProceduralTexture(
    bumpCache,
    'skin-micro-bump-512',
    512,
    (ctx, s) => {
      const img = ctx.createImageData(s, s);
      const d = img.data;
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const i = (y * s + x) * 4;
          // Layered organic dermal micro-grain + subtle follicular pore dimples (zero sine checkerboard)
          const broad = valueNoise2(x * 0.045, y * 0.045) * 14 - 7;
          const mid = valueNoise2(x * 0.14 + 13.7, y * 0.14 + 5.1) * 16 - 8;
          const fine = valueNoise2(x * 0.36 + 29.3, y * 0.36 + 17.9) * 14 - 7;
          const poreRaw = valueNoise2(x * 0.58 + 7.2, y * 0.58 + 41.5);
          const porePit = poreRaw > 0.78 ? -((poreRaw - 0.78) / 0.22) * 32 : 0;
          const microLine = Math.sin((x * 0.28 + y * 0.16) + mid * 0.25) * 4;
          const v = Math.max(0, Math.min(255, Math.round(134 + broad + mid + fine + porePit + microLine)));
          d[i] = v;
          d[i + 1] = v;
          d[i + 2] = v;
          d[i + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    5,
    5,
    false
  );
}

export function getSkinRoughnessTexture(): THREE.CanvasTexture {
  return makeProceduralTexture(
    roughnessCache,
    'skin-roughness-512',
    512,
    (ctx, s) => {
      const img = ctx.createImageData(s, s);
      const d = img.data;
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const i = (y * s + x) * 4;
          // Natural dermal lipid variation between satin ridges and matte pores
          const broad = valueNoise2(x * 0.03 + 3.4, y * 0.03 + 9.2) * 28;
          const fine = valueNoise2(x * 0.28 + 19.1, y * 0.28 + 2.7) * 18;
          const v = Math.max(125, Math.min(220, Math.round(145 + broad + fine)));
          d[i] = v;
          d[i + 1] = v;
          d[i + 2] = v;
          d[i + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    4,
    4,
    false
  );
}

/**
 * Lightweight, physically-inspired wrap-diffuse Subsurface Scattering (SSS) injection
 * on MeshPhysicalMaterial. Adds warm oxygenated dermal light bleed across the
 * light-to-shadow terminator and grazing view edges while keeping full PBR shadows & IBL.
 */
function attachSkinSubsurfaceShader(mat: THREE.MeshPhysicalMaterial, baseColor: THREE.Color, strength: number): void {
  const sssColor = baseColor.clone().lerp(new THREE.Color('#c8442c'), 0.62);
  mat.customProgramCacheKey = () => `human-skin-sss-v1-${strength.toFixed(2)}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSssColor = { value: sssColor };
    shader.uniforms.uSssStrength = { value: strength };
    shader.fragmentShader =
      `uniform vec3 uSssColor;\nuniform float uSssStrength;\n` +
      shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          // Subtle warm dermal subsurface wrap scatter across terminator & grazing rim
          vec3 sssViewDir = normalize(vViewPosition);
          float sssNdotV = clamp(dot(normal, sssViewDir), 0.0, 1.0);
          float sssRim = pow(1.0 - sssNdotV, 2.6);
          float sssLum = dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114));
          // Peak scatter right in the soft penumbra/terminator band (not blowing out highlights)
          float sssBand = smoothstep(0.01, 0.28, sssLum) * (1.0 - smoothstep(0.30, 0.92, sssLum));
          vec3 sssScatter = uSssColor * diffuseColor.rgb * (sssBand * 0.48 + sssRim * 0.24) * uSssStrength;
          reflectedLight.directDiffuse += sssScatter;
        }`
      );
  };
}

export function createHumanSkinMaterial(
  skinHex: string,
  _gender?: AvatarGender,
  isHead = false
): THREE.MeshPhysicalMaterial {
  const baseColor = new THREE.Color(skinHex);
  const bump = getSkinMicroBumpTexture();
  const roughnessMap = getSkinRoughnessTexture();
  // Subtle warm subsurface-style scatter tint blended gently with the user's selected skin tone
  const warmSheen = baseColor.clone().lerp(new THREE.Color('#f09d7e'), 0.45);

  const mat = new THREE.MeshPhysicalMaterial({
    color: isHead ? new THREE.Color('#ffffff') : baseColor,
    roughness: isHead ? 0.92 : 0.94, // Multiplied by roughnessMap (145..210/255 => ~0.52..0.78 natural satin-matte)
    roughnessMap,
    metalness: 0.0,
    specularIntensity: 0.36,
    specularColor: new THREE.Color('#ffe8d8'),
    sheen: 0.22,
    sheenRoughness: 0.78,
    sheenColor: warmSheen,
    bumpMap: bump,
    bumpScale: isHead ? 0.00022 : 0.00032,
    envMapIntensity: 0.44,
  });
  mat.userData.skinHex = skinHex;

  attachSkinSubsurfaceShader(mat, baseColor, isHead ? 0.85 : 0.65);
  return mat;
}

/**
 * High-resolution 512x512 procedural Canvas bumpMap textures for authentic textile weave relief.
 * Paired with world-metric UVs on garment geometry so weaves never stretch across panels.
 */
export function getFabricBumpTexture(fabric: FabricType): THREE.CanvasTexture {
  switch (fabric) {
    case 'denim':
      return makeProceduralTexture(
        bumpCache,
        'denim-bump-512',
        512,
        (ctx, s) => {
          const img = ctx.createImageData(s, s);
          const d = img.data;
          for (let y = 0; y < s; y++) {
            for (let x = 0; x < s; x++) {
              const i = (y * s + x) * 4;
              const twill = Math.sin((x + y * 1.5) * 0.78) * 34;
              const yarn = Math.sin((x - y) * 1.35) * 10;
              const v = Math.max(0, Math.min(255, Math.round(128 + twill + yarn)));
              d[i] = v;
              d[i + 1] = v;
              d[i + 2] = v;
              d[i + 3] = 255;
            }
          }
          ctx.putImageData(img, 0, 0);
        },
        4,
        4,
        false
      );

    case 'linen':
      return makeProceduralTexture(
        bumpCache,
        'linen-bump-512',
        512,
        (ctx, s) => {
          const img = ctx.createImageData(s, s);
          const d = img.data;
          for (let y = 0; y < s; y++) {
            for (let x = 0; x < s; x++) {
              const i = (y * s + x) * 4;
              const warp = Math.sin(x * 0.68) * 20;
              const weft = Math.sin(y * 0.68) * 20;
              const slub = Math.sin(x * 0.12 + Math.cos(y * 0.18)) * 18;
              const v = Math.max(0, Math.min(255, Math.round(128 + warp + weft + slub)));
              d[i] = v;
              d[i + 1] = v;
              d[i + 2] = v;
              d[i + 3] = 255;
            }
          }
          ctx.putImageData(img, 0, 0);
        },
        4,
        4,
        false
      );

    case 'wool':
      return makeProceduralTexture(
        bumpCache,
        'wool-bump-512',
        512,
        (ctx, s) => {
          const img = ctx.createImageData(s, s);
          const d = img.data;
          for (let y = 0; y < s; y++) {
            for (let x = 0; x < s; x++) {
              const i = (y * s + x) * 4;
              const herringbone = Math.sin((x % 32 < 16 ? x + y : -x + y) * 0.72) * 22;
              const nap = Math.sin(x * 0.27) * Math.cos(y * 0.31) * 8 + (((x * 17 + y * 31) % 15) - 7);
              const v = Math.max(0, Math.min(255, Math.round(128 + herringbone + nap)));
              d[i] = v;
              d[i + 1] = v;
              d[i + 2] = v;
              d[i + 3] = 255;
            }
          }
          ctx.putImageData(img, 0, 0);
        },
        4,
        4,
        false
      );

    case 'leather':
      return makeProceduralTexture(
        bumpCache,
        'leather-bump-512',
        512,
        (ctx, s) => {
          ctx.fillStyle = '#808080';
          ctx.fillRect(0, 0, s, s);
          for (let i = 0; i < 1600; i++) {
            const x = (i * 97) % s;
            const y = (i * 173) % s;
            const r = 4 + (i % 6);
            const grad = ctx.createRadialGradient(x, y, 0.5, x, y, r);
            grad.addColorStop(0, '#aeaeae');
            grad.addColorStop(0.75, '#6e6e6e');
            grad.addColorStop(1, 'rgba(128,128,128,0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
          }
        },
        3,
        3,
        false
      );

    case 'velvet':
      return makeProceduralTexture(
        bumpCache,
        'velvet-bump-512',
        512,
        (ctx, s) => {
          const img = ctx.createImageData(s, s);
          const d = img.data;
          for (let y = 0; y < s; y++) {
            for (let x = 0; x < s; x++) {
              const i = (y * s + x) * 4;
              const pile = Math.sin(x * 1.25) * Math.cos(y * 1.25) * 20;
              const v = Math.max(0, Math.min(255, Math.round(128 + pile)));
              d[i] = v;
              d[i + 1] = v;
              d[i + 2] = v;
              d[i + 3] = 255;
            }
          }
          ctx.putImageData(img, 0, 0);
        },
        5,
        5,
        false
      );

    case 'polyester':
    case 'silk':
    case 'satin':
    case 'chiffon':
      return makeProceduralTexture(
        bumpCache,
        `${fabric}-bump-512`,
        512,
        (ctx, s) => {
          const img = ctx.createImageData(s, s);
          const d = img.data;
          for (let y = 0; y < s; y++) {
            for (let x = 0; x < s; x++) {
              const i = (y * s + x) * 4;
              const weft = Math.sin(y * 1.15) * 8 + Math.sin(x * 0.45) * 4;
              const v = Math.max(0, Math.min(255, Math.round(128 + weft)));
              d[i] = v;
              d[i + 1] = v;
              d[i + 2] = v;
              d[i + 3] = 255;
            }
          }
          ctx.putImageData(img, 0, 0);
        },
        4,
        4,
        false
      );

    case 'cotton':
    default:
      return makeProceduralTexture(
        bumpCache,
        'cotton-bump-512',
        512,
        (ctx, s) => {
          const img = ctx.createImageData(s, s);
          const d = img.data;
          for (let y = 0; y < s; y++) {
            for (let x = 0; x < s; x++) {
              const i = (y * s + x) * 4;
              const warp = Math.sin(x * 0.92) * 15;
              const weft = Math.sin(y * 0.92) * 15;
              const threadCross = Math.sin(x * 0.92 + y * 0.92) * 5;
              const v = Math.max(0, Math.min(255, Math.round(128 + warp + weft + threadCross)));
              d[i] = v;
              d[i + 1] = v;
              d[i + 2] = v;
              d[i + 3] = 255;
            }
          }
          ctx.putImageData(img, 0, 0);
        },
        5,
        5,
        false
      );
  }
}

/**
 * High-resolution 512x512 procedural roughnessMap (linear NoColorSpace)
 * so thread ridges catch studio rim & key light cleanly while preserving exact fabric spec roughness.
 */
export function getFabricRoughnessTexture(fabric: FabricType): THREE.CanvasTexture {
  const key = `${fabric}-roughness-512`;
  return makeProceduralTexture(
    roughnessCache,
    key,
    512,
    (ctx, s) => {
      const img = ctx.createImageData(s, s);
      const d = img.data;
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const i = (y * s + x) * 4;
          let val = 242;
          if (fabric === 'silk' || fabric === 'satin' || fabric === 'chiffon') {
            // Subtle directional sheen variation across warp threads
            val = 225 + Math.sin(x * 0.45 + Math.sin(y * 0.15)) * 22;
          } else if (fabric === 'wool' || fabric === 'linen') {
            // Textured slub / herringbone roughness modulation
            val = 232 + Math.sin((x + y) * 0.72) * 16 + (((x * 13 + y * 29) % 11) - 5);
          } else if (fabric === 'denim') {
            val = 230 + Math.sin((x + y * 1.5) * 0.78) * 18;
          } else if (fabric === 'leather') {
            val = 228 + Math.sin(x * 0.35) * Math.cos(y * 0.35) * 20;
          } else {
            // Cotton / Lawn fine weave micro-roughness
            val = 238 + Math.sin(x * 0.92) * Math.sin(y * 0.92) * 14;
          }
          const v = Math.max(185, Math.min(255, Math.round(val)));
          d[i] = v;
          d[i + 1] = v;
          d[i + 2] = v;
          d[i + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    fabric === 'cotton' ? 5 : 4,
    fabric === 'cotton' ? 5 : 4,
    false
  );
}

/**
 * Crisp 512x512 striped shirt texture designed for world-metric UVs so stripes
 * stay vertical, razor-sharp, and identically proportioned on chest, sleeves & collar.
 */
export function getStripedShirtTexture(baseHex: string): THREE.CanvasTexture {
  const key = `stripe-512-${baseHex}`;
  return makeProceduralTexture(
    colorTexCache,
    key,
    512,
    (ctx, s) => {
      const base = new THREE.Color(baseHex);
      const light = base.clone().lerp(new THREE.Color('#f8fafc'), 0.78);
      const mid = base.clone().lerp(new THREE.Color('#ffffff'), 0.25);

      ctx.fillStyle = `#${base.getHexString()}`;
      ctx.fillRect(0, 0, s, s);

      const pitch = s / 8; // 8 clean vertical stripe cycles per 512px tile
      for (let x = 0; x < s; x += pitch) {
        // Main crisp ivory/white vertical stripe
        ctx.fillStyle = `#${light.getHexString()}`;
        ctx.fillRect(x, 0, pitch * 0.22, s);
        // Subtle fine pinstripe beside main stripe for tailored shirting look
        ctx.fillStyle = `#${mid.getHexString()}`;
        ctx.fillRect(x + pitch * 0.34, 0, pitch * 0.08, s);
      }
    },
    2,
    2,
    true
  );
}

export function getDenimAlbedoTexture(baseHex: string): THREE.CanvasTexture {
  const key = `denim-alb-512-${baseHex}`;
  return makeProceduralTexture(
    colorTexCache,
    key,
    512,
    (ctx, s) => {
      const base = new THREE.Color(baseHex);
      const weftWhite = base.clone().lerp(new THREE.Color('#cbd5e1'), 0.26);
      ctx.fillStyle = `#${base.getHexString()}`;
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = `#${weftWhite.getHexString()}`;
      ctx.lineWidth = 1.4;
      ctx.globalAlpha = 0.26;
      for (let i = -s; i < s * 2; i += 8) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + s, s);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
    3,
    3,
    true
  );
}

export function getSilkTieTexture(accentHex = '#7f1d1d'): THREE.CanvasTexture {
  const key = `tie-${accentHex}`;
  return makeProceduralTexture(
    colorTexCache,
    key,
    256,
    (ctx, s) => {
      ctx.fillStyle = accentHex;
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(226, 200, 140, 0.78)';
      ctx.lineWidth = 8;
      for (let i = -s; i < s * 2; i += 44) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + s, s);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 2;
      for (let i = -s + 14; i < s * 2; i += 44) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + s, s);
        ctx.stroke();
      }
    },
    2,
    3,
    true
  );
}

export function getZariPlacketTexture(): THREE.CanvasTexture {
  return makeProceduralTexture(
    colorTexCache,
    'zari-placket',
    256,
    (ctx) => {
      ctx.fillStyle = '#c89e2e';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = '#7c5d12';
      ctx.lineWidth = 6;
      ctx.strokeRect(10, 8, 236, 240);
      ctx.fillStyle = '#f8e6a0';
      for (let y = 20; y < 240; y += 32) {
        ctx.beginPath();
        ctx.moveTo(128, y - 10);
        ctx.lineTo(156, y);
        ctx.lineTo(128, y + 10);
        ctx.lineTo(100, y);
        ctx.closePath();
        ctx.fill();
      }
    },
    1,
    3,
    true
  );
}

export function createFabricMaterial(
  fabric: FabricType,
  hexColor: string,
  options?: {
    photoTexture?: THREE.Texture | null;
    doubleSided?: boolean;
    polygonOffsetUnits?: number;
    polygonOffsetFactor?: number;
    striped?: boolean;
  }
): THREE.MeshPhysicalMaterial {
  const spec = FABRIC_SPECS[fabric] || FABRIC_SPECS.cotton;
  const srgbParsed = new THREE.Color().setStyle(hexColor, THREE.SRGBColorSpace);
  // Apply 0.88 sRGB brightness balance so studio key light does not wash out dark/rich garments
  const baseColor = srgbParsed.clone().convertLinearToSRGB();
  baseColor.r = THREE.MathUtils.clamp(baseColor.r * 0.88, 0, 1);
  baseColor.g = THREE.MathUtils.clamp(baseColor.g * 0.88, 0, 1);
  baseColor.b = THREE.MathUtils.clamp(baseColor.b * 0.88, 0, 1);
  baseColor.convertSRGBToLinear();

  const isGlossyFabric = fabric === 'satin' || fabric === 'leather' || fabric === 'silk';
  const baseLuma = 0.2126 * baseColor.r + 0.7152 * baseColor.g + 0.0722 * baseColor.b;
  // Keep sheen subtle and close to the garment's own hue (never mixing 44% white into dark olive/navy/black)
  const whiteMix = isGlossyFabric ? 0.24 : baseLuma < 0.22 ? 0.06 : 0.12;
  const sheenColor = baseColor.clone().lerp(new THREE.Color('#ffffff'), whiteMix);

  const bumpMap = getFabricBumpTexture(fabric);
  const roughnessMap = getFabricRoughnessTexture(fabric);

  let albedoMap: THREE.Texture | null = null;
  if (options?.photoTexture) {
    options.photoTexture.colorSpace = THREE.SRGBColorSpace;
    albedoMap = options.photoTexture;
  } else if (options?.striped) {
    albedoMap = getStripedShirtTexture(hexColor);
  } else if (fabric === 'denim') {
    albedoMap = getDenimAlbedoTexture(hexColor);
  }

  const offsetUnits = options?.polygonOffsetUnits ?? 0;

  return new THREE.MeshPhysicalMaterial({
    color: albedoMap ? new THREE.Color('#ffffff') : baseColor,
    map: albedoMap,
    roughness: isGlossyFabric ? spec.roughness : Math.max(spec.roughness, 0.85),
    roughnessMap: isGlossyFabric ? roughnessMap : null,
    metalness: fabric === 'leather' ? spec.metalness : 0.0,
    specularIntensity: isGlossyFabric ? 0.42 : 0.14,
    sheen: isGlossyFabric ? spec.sheen * 0.7 : Math.min(spec.sheen, 0.12),
    sheenRoughness: isGlossyFabric ? spec.sheenRoughness : Math.max(spec.sheenRoughness, 0.88),
    sheenColor,
    clearcoat: isGlossyFabric ? spec.clearcoat : 0,
    clearcoatRoughness: spec.clearcoat > 0 ? 0.24 : 0.85,
    bumpMap,
    bumpScale: spec.bumpScale,
    envMapIntensity:
      fabric === 'satin' || fabric === 'leather'
        ? 0.56
        : fabric === 'silk'
        ? 0.42
        : 0.18,
    side: options?.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    polygonOffset: offsetUnits !== 0,
    polygonOffsetFactor:
      options?.polygonOffsetFactor ?? (offsetUnits !== 0 ? (offsetUnits < 0 ? -2 : 2) : 0),
    polygonOffsetUnits: offsetUnits,
  });
}

export function createTrimMaterial(
  hexColor: string,
  metallic = true,
  polygonOffsetUnits = 0
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(hexColor),
    roughness: metallic ? 0.24 : 0.48,
    metalness: metallic ? 0.84 : 0.08,
    envMapIntensity: metallic ? 1.15 : 0.65,
    polygonOffset: polygonOffsetUnits !== 0,
    polygonOffsetFactor: polygonOffsetUnits !== 0 ? -2 : 0,
    polygonOffsetUnits,
  });
}
