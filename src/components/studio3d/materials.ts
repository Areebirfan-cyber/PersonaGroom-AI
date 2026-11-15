import * as THREE from 'three';
import { AvatarGender, FABRIC_SPECS, FabricType } from './types';

const bumpCache = new Map<string, THREE.CanvasTexture>();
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

export function getSkinMicroBumpTexture(): THREE.CanvasTexture {
  return makeProceduralTexture(
    bumpCache,
    'skin-micro-bump',
    256,
    (ctx, s) => {
      const img = ctx.createImageData(s, s);
      const d = img.data;
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const i = (y * s + x) * 4;
          const pore =
            Math.sin(x * 0.9 + Math.cos(y * 0.7)) * 10 +
            Math.cos(y * 1.1 + Math.sin(x * 0.8)) * 8 +
            (((x * 37 + y * 53) % 13) - 6);
          const v = Math.max(0, Math.min(255, Math.round(128 + pore)));
          d[i] = v;
          d[i + 1] = v;
          d[i + 2] = v;
          d[i + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    6,
    6,
    false
  );
}

export function createHumanSkinMaterial(
  skinHex: string,
  _gender?: AvatarGender,
  isHead = false
): THREE.MeshPhysicalMaterial {
  const bump = isHead ? null : getSkinMicroBumpTexture();

  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(skinHex),
    roughness: isHead ? 0.50 : 0.52,
    metalness: 0.0,
    sheen: 0.18,
    sheenRoughness: 0.74,
    sheenColor: new THREE.Color('#f4b49a'),
    bumpMap: bump,
    bumpScale: isHead ? 0 : 0.00035,
    envMapIntensity: 0.55,
  });
}

export function getFabricBumpTexture(fabric: FabricType): THREE.CanvasTexture {
  switch (fabric) {
    case 'denim':
      return makeProceduralTexture(
        bumpCache,
        'denim-bump',
        256,
        (ctx, s) => {
          const img = ctx.createImageData(s, s);
          const d = img.data;
          for (let y = 0; y < s; y++) {
            for (let x = 0; x < s; x++) {
              const i = (y * s + x) * 4;
              const twill = Math.sin((x + y * 1.45) * 0.95) * 34;
              const yarn = Math.sin((x - y) * 1.7) * 9;
              const v = Math.max(0, Math.min(255, Math.round(128 + twill + yarn)));
              d[i] = v;
              d[i + 1] = v;
              d[i + 2] = v;
              d[i + 3] = 255;
            }
          }
          ctx.putImageData(img, 0, 0);
        },
        9,
        11,
        false
      );

    case 'linen':
      return makeProceduralTexture(
        bumpCache,
        'linen-bump',
        256,
        (ctx, s) => {
          const img = ctx.createImageData(s, s);
          const d = img.data;
          for (let y = 0; y < s; y++) {
            for (let x = 0; x < s; x++) {
              const i = (y * s + x) * 4;
              const warp = Math.sin(x * 0.78) * 19;
              const weft = Math.sin(y * 0.78) * 19;
              const slub = Math.sin(x * 0.14 + Math.cos(y * 0.22)) * 16;
              const v = Math.max(0, Math.min(255, Math.round(128 + warp + weft + slub)));
              d[i] = v;
              d[i + 1] = v;
              d[i + 2] = v;
              d[i + 3] = 255;
            }
          }
          ctx.putImageData(img, 0, 0);
        },
        7,
        9,
        false
      );

    case 'wool':
      return makeProceduralTexture(
        bumpCache,
        'wool-bump',
        256,
        (ctx, s) => {
          const img = ctx.createImageData(s, s);
          const d = img.data;
          for (let y = 0; y < s; y++) {
            for (let x = 0; x < s; x++) {
              const i = (y * s + x) * 4;
              const zig = Math.sin((x % 32 < 16 ? x + y : -x + y) * 0.88) * 20;
              const grain = ((x * 17 + y * 31) % 17) - 8;
              const v = Math.max(0, Math.min(255, Math.round(128 + zig + grain)));
              d[i] = v;
              d[i + 1] = v;
              d[i + 2] = v;
              d[i + 3] = 255;
            }
          }
          ctx.putImageData(img, 0, 0);
        },
        8,
        10,
        false
      );

    case 'leather':
      return makeProceduralTexture(
        bumpCache,
        'leather-bump',
        256,
        (ctx, s) => {
          ctx.fillStyle = '#808080';
          ctx.fillRect(0, 0, s, s);
          for (let i = 0; i < 650; i++) {
            const x = (i * 73) % s;
            const y = (i * 137) % s;
            const r = 4 + (i % 5);
            const grad = ctx.createRadialGradient(x, y, 0.5, x, y, r);
            grad.addColorStop(0, '#a8a8a8');
            grad.addColorStop(0.75, '#707070');
            grad.addColorStop(1, 'rgba(128,128,128,0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
          }
        },
        5,
        6,
        false
      );

    case 'velvet':
      return makeProceduralTexture(
        bumpCache,
        'velvet-bump',
        256,
        (ctx, s) => {
          const img = ctx.createImageData(s, s);
          const d = img.data;
          for (let y = 0; y < s; y++) {
            for (let x = 0; x < s; x++) {
              const i = (y * s + x) * 4;
              const pile = Math.sin(x * 1.45) * Math.cos(y * 1.45) * 20;
              const v = Math.max(0, Math.min(255, Math.round(128 + pile)));
              d[i] = v;
              d[i + 1] = v;
              d[i + 2] = v;
              d[i + 3] = 255;
            }
          }
          ctx.putImageData(img, 0, 0);
        },
        10,
        12,
        false
      );

    case 'polyester':
    case 'silk':
    case 'satin':
      return makeProceduralTexture(
        bumpCache,
        `${fabric}-bump`,
        256,
        (ctx, s) => {
          const img = ctx.createImageData(s, s);
          const d = img.data;
          for (let y = 0; y < s; y++) {
            for (let x = 0; x < s; x++) {
              const i = (y * s + x) * 4;
              const weft = Math.sin(y * 1.25) * 7 + Math.sin(x * 0.5) * 4;
              const v = Math.max(0, Math.min(255, Math.round(128 + weft)));
              d[i] = v;
              d[i + 1] = v;
              d[i + 2] = v;
              d[i + 3] = 255;
            }
          }
          ctx.putImageData(img, 0, 0);
        },
        8,
        10,
        false
      );

    case 'cotton':
    default:
      return makeProceduralTexture(
        bumpCache,
        'cotton-bump',
        256,
        (ctx, s) => {
          const img = ctx.createImageData(s, s);
          const d = img.data;
          for (let y = 0; y < s; y++) {
            for (let x = 0; x < s; x++) {
              const i = (y * s + x) * 4;
              const warp = Math.sin(x * 1.1) * 14;
              const weft = Math.sin(y * 1.1) * 14;
              const v = Math.max(0, Math.min(255, Math.round(128 + warp + weft)));
              d[i] = v;
              d[i + 1] = v;
              d[i + 2] = v;
              d[i + 3] = 255;
            }
          }
          ctx.putImageData(img, 0, 0);
        },
        9,
        11,
        false
      );
  }
}

export function getStripedShirtTexture(baseHex: string): THREE.CanvasTexture {
  const key = `stripe-${baseHex}`;
  return makeProceduralTexture(
    colorTexCache,
    key,
    256,
    (ctx, s) => {
      const base = new THREE.Color(baseHex);
      const light = base.clone().lerp(new THREE.Color('#f1f5f9'), 0.72);
      ctx.fillStyle = `#${base.getHexString()}`;
      ctx.fillRect(0, 0, s, s);
      const stripeW = s / 16;
      ctx.fillStyle = `#${light.getHexString()}`;
      for (let x = 0; x < s; x += stripeW * 2) {
        ctx.fillRect(x, 0, stripeW * 0.42, s);
      }
    },
    4,
    2,
    true
  );
}

export function getDenimAlbedoTexture(baseHex: string): THREE.CanvasTexture {
  const key = `denim-alb-${baseHex}`;
  return makeProceduralTexture(
    colorTexCache,
    key,
    256,
    (ctx, s) => {
      const base = new THREE.Color(baseHex);
      const weftWhite = base.clone().lerp(new THREE.Color('#cbd5e1'), 0.25);
      ctx.fillStyle = `#${base.getHexString()}`;
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = `#${weftWhite.getHexString()}`;
      ctx.lineWidth = 1.1;
      ctx.globalAlpha = 0.28;
      for (let i = -s; i < s * 2; i += 6) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + s, s);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
    5,
    6,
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
    striped?: boolean;
  }
): THREE.MeshPhysicalMaterial {
  const spec = FABRIC_SPECS[fabric] || FABRIC_SPECS.cotton;
  const baseColor = new THREE.Color(hexColor);
  const sheenColor = baseColor.clone().lerp(new THREE.Color('#ffffff'), 0.42);
  const bumpMap = getFabricBumpTexture(fabric);

  let albedoMap: THREE.Texture | null = null;
  if (options?.photoTexture) {
    albedoMap = options.photoTexture;
  } else if (options?.striped) {
    albedoMap = getStripedShirtTexture(hexColor);
  } else if (fabric === 'denim') {
    albedoMap = getDenimAlbedoTexture(hexColor);
  }

  return new THREE.MeshPhysicalMaterial({
    color: albedoMap ? new THREE.Color('#ffffff') : baseColor,
    map: albedoMap,
    roughness: spec.roughness,
    metalness: spec.metalness,
    sheen: spec.sheen,
    sheenRoughness: spec.sheenRoughness,
    sheenColor,
    clearcoat: spec.clearcoat,
    clearcoatRoughness: spec.clearcoat > 0 ? 0.24 : 0.85,
    bumpMap,
    bumpScale: spec.bumpScale,
    envMapIntensity:
      fabric === 'satin' || fabric === 'leather'
        ? 1.1
        : fabric === 'silk' || fabric === 'polyester'
        ? 0.82
        : 0.62,
    side: options?.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    polygonOffset: (options?.polygonOffsetUnits ?? 0) !== 0,
    polygonOffsetFactor: options?.polygonOffsetUnits ? -1 : 0,
    polygonOffsetUnits: options?.polygonOffsetUnits ?? 0,
  });
}

export function createTrimMaterial(hexColor: string, metallic = true): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(hexColor),
    roughness: metallic ? 0.26 : 0.54,
    metalness: metallic ? 0.84 : 0.06,
    envMapIntensity: metallic ? 1.2 : 0.6,
  });
}
