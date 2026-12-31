import * as THREE from 'three';
import { AvatarLandmarks, AvatarRig, BONE_INDEX } from './avatarBuilder';
import { ProductCustomizationOverrides } from './studioActions';

export interface BuiltAccessoriesHandle {
  dispose: () => void;
}

/**
 * Exact head contour helper matching `buildFacelessMannequinHead` in `avatarBuilder.ts`
 * so eyewear, earrings, maang tikka, caps, turbans, crowns, and hijab hug the skull cleanly.
 */
function sampleHeadSurface(lm: AvatarLandmarks, yFracRaw: number) {
  const isMale = lm.gender === 'male';
  const h = lm.headHeight;
  const yFrac = THREE.MathUtils.clamp(yFracRaw, 0.05, 0.96);
  const phi = Math.acos(1 - 2 * yFrac);
  const rPole = Math.sin(phi);

  const headW = h * (isMale ? 0.356 : 0.328);
  const headD = h * (isMale ? 0.438 : 0.406);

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

  const rx = headW * rPole * jawTaper * cranialSwell;
  const rz = headD * rPole * depthProfile;
  const centerZ =
    h *
    (-0.048 * Math.exp(-Math.pow((yFrac - 0.56) / 0.28, 2)) +
      0.024 * Math.exp(-Math.pow((yFrac - 0.14) / 0.16, 2)));
  const cheekMask = Math.exp(-Math.pow((yFrac - 0.45) / 0.14, 2));
  const frontZ = centerZ + rz + h * (isMale ? 0.016 : 0.012) * cheekMask * rPole;

  return { y: yFrac * h, rx, rz, centerZ, frontZ, headW, headD, h };
}

function createOvalCurvePoints(rx: number, rz: number, y: number, centerZ = 0, segs = 48): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < segs; i++) {
    const t = (i / segs) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(t) * rx, y, centerZ + Math.sin(t) * rz));
  }
  return pts;
}

function resolveMetalOrAccentColor(hex: string | undefined, fallback: string): THREE.Color {
  if (hex && /^#[0-9a-f]{6}$/i.test(hex)) {
    return new THREE.Color(hex);
  }
  return new THREE.Color(fallback);
}

/**
 * Builds composite, bone-attached 3D accessory meshes on both Male and Female mannequins.
 * Supports wearing multiple accessories simultaneously while staying synced with walk/breathing animation.
 */
export function buildAccessoriesOnRig(
  rig: AvatarRig,
  selectedIds: string[],
  accessoryColorHex: string,
  overrides?: ProductCustomizationOverrides
): BuiltAccessoriesHandle {
  const activeSet = new Set(
    (selectedIds || []).filter((id) => Boolean(id) && id !== 'none')
  );
  const wearsHeadwear =
    activeSet.has('male-pakol') ||
    activeSet.has('male-pcap') ||
    activeSet.has('male-turban-kulla');
  rig.setHairTucked?.(wearsHeadwear);
  if (activeSet.size === 0) {
    return { dispose: () => { rig.setHairTucked?.(false); } };
  }

  const lm = rig.landmarks;
  const isMale = rig.gender === 'male';
  const attached: Array<{ parent: THREE.Object3D; child: THREE.Object3D }> = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const attach = (parent: THREE.Object3D, child: THREE.Object3D) => {
    parent.add(child);
    attached.push({ parent, child });
  };

  // Shared PBR Materials (with independent per-product color overrides)
  const accentColor = resolveMetalOrAccentColor(accessoryColorHex, '#d4af37');
  const jewelryMetalColor = resolveMetalOrAccentColor(
    overrides?.jewelryMetalHex,
    '#e5c158'
  );
  const jewelryStoneColor = resolveMetalOrAccentColor(
    overrides?.jewelryStoneHex,
    '#' + accentColor.clone().offsetHSL(0.02, 0.2, 0.08).getHexString()
  );

  const goldMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: overrides?.jewelryMetalHex ? jewelryMetalColor : accentColor,
      metalness: 0.92,
      roughness: 0.2,
      clearcoat: 0.65,
      clearcoatRoughness: 0.14,
    })
  );
  const brightGoldMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: jewelryMetalColor,
      metalness: 0.94,
      roughness: 0.16,
      clearcoat: 0.8,
      clearcoatRoughness: 0.1,
    })
  );
  const silverMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: overrides?.jewelryMetalHex ? jewelryMetalColor : '#dce2ea',
      metalness: 0.95,
      roughness: 0.16,
      clearcoat: 0.7,
    })
  );
  const darkTintLensMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: resolveMetalOrAccentColor(overrides?.glassesLensHex, '#0e1116'),
      metalness: 0.18,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity:
        overrides?.glassesLensOpacity !== undefined
          ? THREE.MathUtils.clamp(overrides.glassesLensOpacity, 0.18, 0.96)
          : 0.84,
      side: THREE.DoubleSide,
    })
  );
  const clearLensMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: resolveMetalOrAccentColor(overrides?.glassesLensHex, '#eef6ff'),
      metalness: 0.05,
      roughness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      transparent: true,
      opacity:
        overrides?.glassesLensOpacity !== undefined
          ? THREE.MathUtils.clamp(overrides.glassesLensOpacity, 0.12, 0.85)
          : 0.26,
      side: THREE.DoubleSide,
    })
  );
  const glassesFrameMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: resolveMetalOrAccentColor(
        overrides?.glassesFrameHex,
        '#d4af37'
      ),
      metalness: 0.88,
      roughness: 0.2,
      clearcoat: 0.65,
    })
  );
  const leatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: resolveMetalOrAccentColor(
        overrides?.bagPrimaryHex,
        '#' + accentColor.clone().lerp(new THREE.Color('#2b1a12'), 0.45).getHexString()
      ),
      roughness: 0.54,
      metalness: 0.06,
    })
  );
  const darkLeatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1b1412',
      roughness: 0.48,
      metalness: 0.08,
    })
  );
  const beltStrapMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: resolveMetalOrAccentColor(overrides?.beltStrapHex, '#1b1412'),
      roughness: 0.46,
      metalness: 0.08,
    })
  );
  const beltBuckleMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: resolveMetalOrAccentColor(overrides?.beltBuckleHex, '#e5c158'),
      metalness: 0.94,
      roughness: 0.18,
      clearcoat: 0.72,
    })
  );
  const bagPrimaryMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: resolveMetalOrAccentColor(
        overrides?.bagPrimaryHex,
        '#' + accentColor.clone().lerp(new THREE.Color('#2b1a12'), 0.35).getHexString()
      ),
      roughness: 0.48,
      metalness: 0.08,
      clearcoat: 0.22,
    })
  );
  const bagAccentMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: resolveMetalOrAccentColor(overrides?.bagAccentHex, '#e5c158'),
      metalness: 0.88,
      roughness: 0.22,
      clearcoat: 0.6,
    })
  );
  const fabricMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: accentColor,
      roughness: 0.78,
      metalness: 0.02,
      sheen: 0.45,
      sheenRoughness: 0.65,
      side: THREE.DoubleSide,
    })
  );
  const sheerFabricMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: accentColor,
      roughness: 0.68,
      metalness: 0.03,
      sheen: 0.65,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    })
  );
  const pearlMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#faf4ea',
      metalness: 0.12,
      roughness: 0.18,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    })
  );
  const gemMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: jewelryStoneColor,
      metalness: 0.15,
      roughness: 0.08,
      clearcoat: 1.0,
    })
  );

  // Bone references
  const hipsBone = rig.bones[BONE_INDEX.Hips];
  const spineBone = rig.bones[BONE_INDEX.Spine];
  const spine2Bone = rig.bones[BONE_INDEX.Spine2];
  const neckBone = rig.bones[BONE_INDEX.Neck];
  const headBone = rig.bones[BONE_INDEX.Head];
  const leftForeArm = rig.bones[BONE_INDEX.LeftForeArm];
  const rightForeArm = rig.bones[BONE_INDEX.RightForeArm];
  const leftHand = rig.bones[BONE_INDEX.LeftHand];
  const rightHand = rig.bones[BONE_INDEX.RightHand];
  const leftFoot = rig.bones[BONE_INDEX.LeftFoot];
  const rightFoot = rig.bones[BONE_INDEX.RightFoot];

  // Shared Head metrics
  const eyeSurf = sampleHeadSurface(lm, 0.52);
  const earSurf = sampleHeadSurface(lm, 0.42);
  const crownSurf = sampleHeadSurface(lm, 0.78);
  const foreheadSurf = sampleHeadSurface(lm, 0.69);

  // ------------------------------------------------------------------
  // Helper: Eyewear Builder (Sunglasses & Optical Eyeglasses)
  // ------------------------------------------------------------------
  const buildEyewear = (style: 'aviator' | 'cateye' | 'optical') => {
    const group = new THREE.Group();
    const lensMat = style === 'optical' ? clearLensMat : darkTintLensMat;
    const frameMat = overrides?.glassesFrameHex
      ? glassesFrameMat
      : style === 'optical'
      ? silverMat
      : goldMat;
    const lensY = eyeSurf.y;
    const lensZ = eyeSurf.frontZ + (isMale ? 0.017 : 0.015);
    const eyeSpacing = eyeSurf.rx * 0.42;
    const lensR = style === 'aviator' ? eyeSurf.rx * 0.30 : style === 'cateye' ? eyeSurf.rx * 0.275 : eyeSurf.rx * 0.26;

    for (const side of [-1, 1] as const) {
      const lx = side * eyeSpacing;
      const lensShape = new THREE.Shape();
      if (style === 'aviator') {
        lensShape.moveTo(-lensR * 0.9, lensR * 0.62);
        lensShape.quadraticCurveTo(0, lensR * 0.85, lensR * 0.92, lensR * 0.58);
        lensShape.quadraticCurveTo(lensR * 1.05, -lensR * 0.15, lensR * 0.42, -lensR * 0.82);
        lensShape.quadraticCurveTo(0, -lensR * 1.0, -lensR * 0.65, -lensR * 0.65);
        lensShape.quadraticCurveTo(-lensR * 1.02, 0.05, -lensR * 0.9, lensR * 0.62);
      } else if (style === 'cateye') {
        lensShape.moveTo(-lensR * 0.95, lensR * 0.22);
        lensShape.quadraticCurveTo(0, lensR * 0.72, lensR * 1.15, lensR * 0.85);
        lensShape.quadraticCurveTo(lensR * 1.05, -lensR * 0.32, lensR * 0.35, -lensR * 0.68);
        lensShape.quadraticCurveTo(-lensR * 0.55, -lensR * 0.72, -lensR * 0.98, -lensR * 0.18);
        lensShape.quadraticCurveTo(-lensR * 1.05, 0.05, -lensR * 0.95, lensR * 0.22);
      } else {
        lensShape.absellipse(0, 0, lensR * 0.98, lensR * 0.76, 0, Math.PI * 2, false, 0);
      }

      const lensGeo = trackGeo(new THREE.ShapeGeometry(lensShape, 24));
      const lensMesh = new THREE.Mesh(lensGeo, lensMat);
      lensMesh.position.set(lx, lensY, lensZ);
      if (style === 'cateye' && side < 0) lensMesh.scale.x = -1;
      lensMesh.rotation.y = side * -0.14;
      group.add(lensMesh);

      // Frame rim tube
      const pts2d = lensShape.getPoints(28);
      const pts3d = pts2d.map((p) => new THREE.Vector3(p.x, p.y, 0));
      const rimCurve = new THREE.CatmullRomCurve3(pts3d, true);
      const rimGeo = trackGeo(new THREE.TubeGeometry(rimCurve, 32, style === 'optical' ? 0.0022 : 0.0028, 8, true));
      const rimMesh = new THREE.Mesh(rimGeo, frameMat);
      rimMesh.position.set(lx, lensY, lensZ + 0.0005);
      if (style === 'cateye' && side < 0) rimMesh.scale.x = -1;
      rimMesh.rotation.y = side * -0.14;
      group.add(rimMesh);

      // Temple arm back along side of head
      const templeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(lx + side * lensR * 0.96, lensY + lensR * 0.24, lensZ - 0.002),
        new THREE.Vector3(side * (eyeSurf.rx + 0.007), lensY + lensR * 0.2, eyeSurf.centerZ + eyeSurf.rz * 0.35),
        new THREE.Vector3(side * (eyeSurf.rx + 0.008), lensY + lensR * 0.14, eyeSurf.centerZ - eyeSurf.rz * 0.32),
        new THREE.Vector3(side * (eyeSurf.rx + 0.004), lensY - lensR * 0.3, eyeSurf.centerZ - eyeSurf.rz * 0.48),
      ]);
      const templeGeo = trackGeo(new THREE.TubeGeometry(templeCurve, 14, 0.0022, 6, false));
      const templeMesh = new THREE.Mesh(templeGeo, frameMat);
      group.add(templeMesh);
    }

    // Center nose bridge
    const bridgeGeo = trackGeo(new THREE.CylinderGeometry(0.0022, 0.0022, eyeSpacing * 0.85, 8));
    bridgeGeo.rotateZ(Math.PI / 2);
    const bridge = new THREE.Mesh(bridgeGeo, frameMat);
    bridge.position.set(0, lensY + lensR * 0.18, lensZ + 0.004);
    group.add(bridge);

    if (style === 'aviator') {
      const browBar = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.0018, 0.0018, eyeSpacing * 1.15, 8)).rotateZ(Math.PI / 2),
        frameMat
      );
      browBar.position.set(0, lensY + lensR * 0.68, lensZ + 0.003);
      group.add(browBar);
    }

    attach(headBone, group);
  };

  // 1. Sunglasses & Eyeglasses
  if (activeSet.has('male-aviator-sunglasses')) buildEyewear('aviator');
  if (activeSet.has('female-cat-eye-sunglasses')) buildEyewear('cateye');
  if (activeSet.has('male-eyeglasses') || activeSet.has('female-eyeglasses')) buildEyewear('optical');

  // 2. Female Earrings / Jhumkas
  if (activeSet.has('female-jhumka-set')) {
    const jhumkaGroup = new THREE.Group();
    const bellPts = [
      new THREE.Vector2(0.002, 0.014),
      new THREE.Vector2(0.005, 0.01),
      new THREE.Vector2(0.009, 0.002),
      new THREE.Vector2(0.013, -0.006),
      new THREE.Vector2(0.011, -0.009),
      new THREE.Vector2(0.0, -0.008),
    ];
    const bellGeo = trackGeo(new THREE.LatheGeometry(bellPts, 18));
    const studGeo = trackGeo(new THREE.SphereGeometry(0.0062, 12, 10));
    const beadGeo = trackGeo(new THREE.SphereGeometry(0.0024, 8, 8));

    for (const side of [-1, 1] as const) {
      const ex = side * (earSurf.rx + 0.014);
      const ey = earSurf.y - 0.020;
      const ez = earSurf.centerZ + 0.004;

      const stud = new THREE.Mesh(studGeo, brightGoldMat);
      stud.position.set(ex, ey + 0.018, ez);
      jhumkaGroup.add(stud);

      const bell = new THREE.Mesh(bellGeo, brightGoldMat);
      bell.position.set(ex, ey, ez);
      jhumkaGroup.add(bell);

      for (let b = 0; b < 6; b++) {
        const ang = (b / 6) * Math.PI * 2;
        const bead = new THREE.Mesh(beadGeo, pearlMat);
        bead.position.set(
          ex + Math.cos(ang) * 0.0105,
          ey - 0.0115,
          ez + Math.sin(ang) * 0.0105
        );
        jhumkaGroup.add(bead);
      }
    }
    attach(headBone, jhumkaGroup);
  }

  // 3. Female Maang Tikka / Matha Patti
  if (activeSet.has('female-maang-tikka')) {
    const tikkaGroup = new THREE.Group();
    const chainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, lm.headHeight * 0.99, crownSurf.centerZ),
      new THREE.Vector3(0, lm.headHeight * 0.91, foreheadSurf.centerZ + foreheadSurf.rz * 0.72),
      new THREE.Vector3(0, foreheadSurf.y + 0.004, foreheadSurf.frontZ + 0.007),
    ]);
    tikkaGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(chainCurve, 18, 0.0022, 8, false)), brightGoldMat));

    const pendant = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.0085, 1)), gemMat);
    pendant.scale.set(0.9, 1.25, 0.5);
    pendant.position.set(0, foreheadSurf.y - 0.007, foreheadSurf.frontZ + 0.008);
    tikkaGroup.add(pendant);

    const halo = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.009, 0.0018, 8, 20)), brightGoldMat);
    halo.position.copy(pendant.position);
    tikkaGroup.add(halo);

    // Side matha-patti arcs
    for (const side of [-1, 1] as const) {
      const sideCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, foreheadSurf.y + 0.012, foreheadSurf.frontZ + 0.006),
        new THREE.Vector3(side * foreheadSurf.rx * 0.56, foreheadSurf.y + 0.008, foreheadSurf.centerZ + foreheadSurf.rz * 0.86),
        new THREE.Vector3(side * (earSurf.rx + 0.002), earSurf.y + 0.025, earSurf.centerZ + 0.006),
      ]);
      tikkaGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(sideCurve, 16, 0.0019, 6, false)), brightGoldMat));
    }
    attach(headBone, tikkaGroup);
  }

  // 4. Female Hairpin / Crown / Gajra
  if (activeSet.has('female-hairpin-gajra')) {
    const crownGroup = new THREE.Group();
    const arcPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const ang = THREE.MathUtils.lerp(-Math.PI * 0.42, Math.PI * 0.42, t);
      const lift = Math.cos(ang) * 0.022;
      arcPts.push(
        new THREE.Vector3(
          Math.sin(ang) * (crownSurf.rx + 0.011),
          crownSurf.y + 0.016 + lift * 0.45,
          crownSurf.centerZ + Math.cos(ang) * (crownSurf.rz + 0.008)
        )
      );
    }
    const arcCurve = new THREE.CatmullRomCurve3(arcPts);
    crownGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(arcCurve, 24, 0.0032, 8, false)), brightGoldMat));

    const gemGeo = trackGeo(new THREE.SphereGeometry(0.0046, 10, 8));
    for (let i = 2; i <= 14; i += 3) {
      const p = arcPts[i];
      const pearl = new THREE.Mesh(gemGeo, i === 8 ? gemMat : pearlMat);
      pearl.position.set(p.x, p.y + 0.008, p.z);
      crownGroup.add(pearl);
    }

    // Jasmine Gajra wreath at back of head
    const gajraZ = crownSurf.centerZ - crownSurf.rz - 0.012;
    const gajraY = lm.headHeight * 0.44;
    const gajraGeo = trackGeo(new THREE.TorusGeometry(0.036, 0.0095, 10, 22));
    const gajra = new THREE.Mesh(gajraGeo, pearlMat);
    gajra.position.set(0, gajraY, gajraZ);
    crownGroup.add(gajra);

    attach(headBone, crownGroup);
  }

  // 5. Male Headwear: Pakol Cap, P-Cap, Turban / Kulla / Pagri
  if (activeSet.has('male-pakol')) {
    const pakolGroup = new THREE.Group();
    const y = crownSurf.y + 0.004;
    const brimCurve = new THREE.CatmullRomCurve3(
      createOvalCurvePoints(crownSurf.rx + 0.019, crownSurf.rz + 0.022, y, crownSurf.centerZ, 36),
      true
    );
    const pakolMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: accentColor.clone().lerp(new THREE.Color('#6b5a4b'), 0.4),
        roughness: 0.9,
        metalness: 0.02,
      })
    );
    pakolGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(brimCurve, 36, 0.019, 12, true)), pakolMat));
    const topGeo = trackGeo(new THREE.CylinderGeometry(crownSurf.rx + 0.014, crownSurf.rx + 0.016, 0.044, 28));
    topGeo.scale(1, 1, (crownSurf.rz + 0.012) / (crownSurf.rx + 0.014));
    const top = new THREE.Mesh(topGeo, pakolMat);
    top.position.set(0, y + 0.026, crownSurf.centerZ);
    pakolGroup.add(top);
    attach(headBone, pakolGroup);
  }

  if (activeSet.has('male-pcap')) {
    const capGroup = new THREE.Group();
    const y = crownSurf.y + 0.002;
    const domeGeo = trackGeo(
      new THREE.SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.54)
    );
    domeGeo.scale(crownSurf.rx + 0.009, 0.072, crownSurf.rz + 0.01);
    const dome = new THREE.Mesh(domeGeo, fabricMat);
    dome.position.set(0, y - 0.008, crownSurf.centerZ);
    capGroup.add(dome);

    const visorGeo = trackGeo(new THREE.BoxGeometry(crownSurf.rx * 1.48, 0.006, 0.078));
    const visor = new THREE.Mesh(visorGeo, fabricMat);
    visor.position.set(0, y - 0.002, crownSurf.centerZ + crownSurf.rz + 0.036);
    visor.rotation.x = 0.14;
    capGroup.add(visor);

    const btn = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.006, 8, 8)), goldMat);
    btn.position.set(0, y + 0.064, crownSurf.centerZ);
    capGroup.add(btn);

    attach(headBone, capGroup);
  }

  if (activeSet.has('male-turban-kulla')) {
    const turbanGroup = new THREE.Group();
    const y = crownSurf.y + 0.008;
    const kullaGeo = trackGeo(new THREE.ConeGeometry(crownSurf.rx * 0.68, 0.092, 22));
    const kulla = new THREE.Mesh(kullaGeo, brightGoldMat);
    kulla.position.set(0, y + 0.048, crownSurf.centerZ - 0.006);
    turbanGroup.add(kulla);

    for (let layer = 0; layer < 3; layer++) {
      const ly = y + layer * 0.019;
      const expand = 0.022 + layer * 0.006;
      const bandCurve = new THREE.CatmullRomCurve3(
        createOvalCurvePoints(crownSurf.rx + expand, crownSurf.rz + expand + 0.005, ly, crownSurf.centerZ, 38),
        true
      );
      const band = new THREE.Mesh(
        trackGeo(new THREE.TubeGeometry(bandCurve, 38, 0.017, 10, true)),
        layer === 1 ? sheerFabricMat : fabricMat
      );
      band.rotation.z = (layer % 2 === 0 ? 1 : -1) * 0.08;
      turbanGroup.add(band);
    }

    // Front Kalgi brooch
    const kalgi = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.012, 1)), brightGoldMat);
    kalgi.scale.set(0.75, 1.5, 0.45);
    kalgi.position.set(0, y + 0.036, crownSurf.centerZ + crownSurf.rz + 0.036);
    turbanGroup.add(kalgi);

    attach(headBone, turbanGroup);
  }

  // 6. Necklaces / Chains / Ties
  if (activeSet.has('male-chain')) {
    const chainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.015, lm.neckR + 0.028),
      new THREE.Vector3(lm.neckR * 0.92, 0.028, lm.neckR * 0.35),
      new THREE.Vector3(0, 0.042, -(lm.neckR + 0.018)),
      new THREE.Vector3(-lm.neckR * 0.92, 0.028, lm.neckR * 0.35),
    ], true);
    const chainMesh = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(chainCurve, 36, 0.0036, 8, true)),
      silverMat
    );
    chainMesh.position.y = -0.02;
    attach(neckBone, chainMesh);
  }

  if (activeSet.has('female-necklace')) {
    const neckGroup = new THREE.Group();
    const chokerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.005, lm.neckR + 0.026),
      new THREE.Vector3(lm.neckR * 0.96, 0.018, lm.neckR * 0.3),
      new THREE.Vector3(0, 0.024, -(lm.neckR + 0.018)),
      new THREE.Vector3(-lm.neckR * 0.96, 0.018, lm.neckR * 0.3),
    ], true);
    neckGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(chokerCurve, 36, 0.0052, 10, true)), brightGoldMat));

    const haarCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-lm.neckR * 0.98, 0.014, lm.neckR * 0.15),
      new THREE.Vector3(-lm.chestRx * 0.32, -0.085, lm.chestRz + 0.032),
      new THREE.Vector3(0, -0.118, lm.chestRz + 0.038),
      new THREE.Vector3(lm.chestRx * 0.32, -0.085, lm.chestRz + 0.032),
      new THREE.Vector3(lm.neckR * 0.98, 0.014, lm.neckR * 0.15),
    ]);
    neckGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(haarCurve, 32, 0.0034, 8, false)), brightGoldMat));

    const pendant = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.012, 1)), gemMat);
    pendant.scale.set(0.85, 1.35, 0.45);
    pendant.position.set(0, -0.125, lm.chestRz + 0.041);
    neckGroup.add(pendant);

    attach(neckBone, neckGroup);
  }

  // 7. Male Silk Tie & Pocket Square / Cufflinks
  if (activeSet.has('male-tie-pocket-square')) {
    const tieGroup = new THREE.Group();
    const knot = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.019, 0.028, 4)), fabricMat);
    knot.rotation.x = Math.PI;
    knot.rotation.y = Math.PI / 4;
    knot.position.set(0, lm.neckBaseY - lm.chestY - 0.015, lm.chestRz + 0.036);
    tieGroup.add(knot);

    const bladeLen = (lm.chestY - lm.waistY) + 0.14;
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.012, 0);
    bladeShape.lineTo(0.012, 0);
    bladeShape.lineTo(0.032, -bladeLen + 0.04);
    bladeShape.lineTo(0, -bladeLen);
    bladeShape.lineTo(-0.032, -bladeLen + 0.04);
    bladeShape.closePath();

    const bladeGeo = trackGeo(new THREE.ExtrudeGeometry(bladeShape, { depth: 0.005, bevelEnabled: false }));
    const blade = new THREE.Mesh(bladeGeo, fabricMat);
    blade.position.set(0, lm.neckBaseY - lm.chestY - 0.025, lm.chestRz + 0.035);
    blade.rotation.x = -0.05;
    tieGroup.add(blade);
    attach(spine2Bone, tieGroup);
  }

  if (activeSet.has('male-pocket-square')) {
    const psShape = new THREE.Shape();
    psShape.moveTo(-0.024, 0);
    psShape.lineTo(-0.008, 0.026);
    psShape.lineTo(0.004, 0.014);
    psShape.lineTo(0.016, 0.028);
    psShape.lineTo(0.026, 0);
    psShape.closePath();
    const psGeo = trackGeo(new THREE.ExtrudeGeometry(psShape, { depth: 0.004, bevelEnabled: false }));
    const ps = new THREE.Mesh(psGeo, fabricMat);
    ps.position.set(lm.chestRx * 0.44, -0.01, lm.chestRz + 0.038);
    ps.rotation.y = 0.25;
    attach(spine2Bone, ps);

    // Cufflinks on both wrists
    for (const wrist of [leftForeArm, rightForeArm]) {
      const link = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0055, 0.0055, 0.008, 12)), brightGoldMat);
      link.rotation.z = Math.PI / 2;
      link.position.set(lm.wristR * 1.18, -lm.forearmLen + 0.012, 0.002);
      attach(wrist, link);
    }
  }

  // 8. Male Draped Shawl / Stole / Muffler
  if (activeSet.has('male-shawl')) {
    const shawlGroup = new THREE.Group();
    const chestZ = lm.chestRz + 0.044;
    const shoulderY = lm.shoulderY - lm.chestY + 0.024;
    const drapeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-lm.shoulderOffsetX * 0.62, -0.34, chestZ + 0.018),
      new THREE.Vector3(-lm.shoulderOffsetX * 0.66, shoulderY - 0.05, chestZ - 0.02),
      new THREE.Vector3(-lm.neckR * 1.45, shoulderY + 0.028, 0.0),
      new THREE.Vector3(0, shoulderY + 0.022, -(lm.chestRz + 0.045)),
      new THREE.Vector3(lm.neckR * 1.45, shoulderY + 0.028, 0.0),
      new THREE.Vector3(lm.shoulderOffsetX * 0.66, shoulderY - 0.05, chestZ - 0.02),
      new THREE.Vector3(lm.shoulderOffsetX * 0.56, -0.28, chestZ + 0.02),
    ]);
    const shawlGeo = trackGeo(new THREE.TubeGeometry(drapeCurve, 44, 0.036, 10, false));
    shawlGeo.scale(1, 1, 0.42);
    shawlGroup.add(new THREE.Mesh(shawlGeo, fabricMat));

    // Subtle zari border ends
    const trimGeo = trackGeo(new THREE.BoxGeometry(0.072, 0.016, 0.018));
    for (const [x, y] of [
      [-lm.shoulderOffsetX * 0.62, -0.34],
      [lm.shoulderOffsetX * 0.56, -0.28],
    ]) {
      const trim = new THREE.Mesh(trimGeo, brightGoldMat);
      trim.position.set(x, y, chestZ * 0.42 + 0.025);
      shawlGroup.add(trim);
    }
    attach(spine2Bone, shawlGroup);
  }

  // 9. Female Dupattas / Shawl / Hijab
  const wantsFemaleDupatta =
    activeSet.has('female-chiffon-dupatta') || activeSet.has('female-banarasi-dupatta');
  if (wantsFemaleDupatta) {
    const isBanarasi = activeSet.has('female-banarasi-dupatta');
    const dupMat = isBanarasi ? fabricMat : sheerFabricMat;
    const dupGroup = new THREE.Group();
    const chestZ = lm.chestRz + 0.046;
    const shY = lm.shoulderY - lm.chestY + 0.022;

    const dupCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-lm.shoulderOffsetX * 0.68, -0.44, chestZ + 0.016),
      new THREE.Vector3(-lm.shoulderOffsetX * 0.68, shY - 0.03, chestZ * 0.8),
      new THREE.Vector3(-lm.shoulderOffsetX * 0.6, shY + 0.024, -0.02),
      new THREE.Vector3(0, shY - 0.04, -(lm.chestRz + 0.056)),
      new THREE.Vector3(lm.shoulderOffsetX * 0.6, shY + 0.018, 0.01),
      new THREE.Vector3(lm.shoulderOffsetX * 0.56, -0.18, chestZ + 0.02),
      new THREE.Vector3(-lm.waistRx * 0.35, -0.34, chestZ + 0.028),
    ]);
    const dupGeo = trackGeo(new THREE.TubeGeometry(dupCurve, 52, isBanarasi ? 0.046 : 0.04, 10, false));
    dupGeo.scale(1, 1, 0.36);
    dupGroup.add(new THREE.Mesh(dupGeo, dupMat));

    // Metallic zari piping accent on Banarasi / festive dupatta
    const trimCurve = dupCurve.clone();
    const trimGeo = trackGeo(new THREE.TubeGeometry(trimCurve, 52, 0.0055, 6, false));
    trimGeo.scale(1, 1, 0.38);
    const trimMesh = new THREE.Mesh(trimGeo, brightGoldMat);
    trimMesh.position.y = -0.018;
    dupGroup.add(trimMesh);

    attach(spine2Bone, dupGroup);
  }

  // 10. Waist Accessories: Male Leather Belt & Female Kamarband
  if (activeSet.has('male-belt')) {
    const beltGroup = new THREE.Group();
    const rx = lm.waistRx + 0.042;
    const rz = lm.waistRz + 0.042;
    const beltCurve = new THREE.CatmullRomCurve3(createOvalCurvePoints(rx, rz, 0, 0, 44), true);
    const beltGeo = trackGeo(new THREE.TubeGeometry(beltCurve, 44, 0.016, 8, true));
    beltGeo.scale(1, 1.35, 1);
    beltGroup.add(new THREE.Mesh(beltGeo, beltStrapMat));

    const buckle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.052, 0.036, 0.014)), beltBuckleMat);
    buckle.position.set(0, 0, rz + 0.011);
    beltGroup.add(buckle);

    const innerPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.034, 0.022, 0.016)), beltStrapMat);
    innerPlate.position.set(0, 0, rz + 0.011);
    beltGroup.add(innerPlate);

    attach(spineBone, beltGroup);
  }

  if (activeSet.has('female-kamarband')) {
    const kbGroup = new THREE.Group();
    const rx = lm.waistRx + 0.043;
    const rz = lm.waistRz + 0.043;
    const kbCurve = new THREE.CatmullRomCurve3(createOvalCurvePoints(rx, rz, 0, 0, 48), true);
    kbGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(kbCurve, 48, 0.0068, 8, true)), brightGoldMat));

    const dropGeo = trackGeo(new THREE.SphereGeometry(0.0045, 8, 8));
    for (let i = -4; i <= 4; i++) {
      const ang = Math.PI / 2 + i * 0.16;
      const drop = new THREE.Mesh(dropGeo, i === 0 ? gemMat : pearlMat);
      drop.position.set(Math.cos(ang) * (rx + 0.004), -0.014, Math.sin(ang) * (rz + 0.004));
      kbGroup.add(drop);
    }
    attach(spineBone, kbGroup);
  }

  // Exact forward wrist centerline matching rocketboxRigBridge & evaluateArmCrossSection
  const cuffBendZ = (1.0 - 0.52) * (lm.upperArmLen + lm.forearmLen) * 0.11;
  const wristTiltX = -Math.atan2(cuffBendZ, Math.max(0.01, lm.forearmLen));
  const wristY = -lm.forearmLen + 0.036;
  const wristZ =
    cuffBendZ * 0.9 -
    0.024 * (cuffBendZ / Math.max(0.01, lm.forearmLen));

  // 11. Wristwatches (Left Wrist — single snug flat-profile band + flush gold case/dial)
  if (activeSet.has('male-watch') || activeSet.has('female-watch')) {
    const isFemaleWatch = activeSet.has('female-watch') && !isMale;
    const watchGroup = new THREE.Group();
    watchGroup.position.set(0, wristY, wristZ);
    watchGroup.rotation.x = wristTiltX;

    // Exact skin ellipse semi-axes at wristY (wristMesh is cylinder 0.93..0.98 * wristR, scaled 1.04 x 0.84)
    const skinRx = lm.wristR * 0.965 * 1.04;
    const skinRz = lm.wristR * 0.965 * 0.84;
    // Wrap strap snugly at ~1.04x-1.05x wrist skin radius with zero floating air gap
    const bandInnerR = skinRx * 1.02;
    const bandThick = isFemaleWatch ? 0.0022 : 0.0028;
    const bandOuterR = bandInnerR + bandThick;
    const bandHalfH = isFemaleWatch ? 0.0055 : 0.0078;
    const ovalScaleZ = (skinRz * 1.04) / Math.max(0.001, bandInnerR);

    const strapHex = overrides?.watchStrapHex || '#18181b';
    const caseHex = overrides?.watchCaseHex || '#d4af37';
    const dialHex = overrides?.watchDialHex || '#18181b';

    const watchStrapMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: resolveMetalOrAccentColor(strapHex, '#18181b'),
        roughness: 0.62,
        metalness: 0.08,
      })
    );
    const watchCaseMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: resolveMetalOrAccentColor(caseHex, '#d4af37'),
        metalness: 0.85,
        roughness: 0.25,
      })
    );
    const watchDialMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: resolveMetalOrAccentColor(dialHex, '#18181b'),
        roughness: 0.42,
        metalness: 0.16,
      })
    );

    // Single flat beveled watch band (replaces puffy oversized torus)
    const bandProfile = [
      new THREE.Vector2(bandInnerR, -bandHalfH),
      new THREE.Vector2(bandOuterR - 0.0005, -bandHalfH),
      new THREE.Vector2(bandOuterR, -bandHalfH + 0.0008),
      new THREE.Vector2(bandOuterR, bandHalfH - 0.0008),
      new THREE.Vector2(bandOuterR - 0.0005, bandHalfH),
      new THREE.Vector2(bandInnerR, bandHalfH),
      new THREE.Vector2(bandInnerR, -bandHalfH),
    ];
    const bandGeo = trackGeo(new THREE.LatheGeometry(bandProfile, 36));
    const strapMesh = new THREE.Mesh(bandGeo, watchStrapMat);
    strapMesh.scale.set(1.0, 1.0, ovalScaleZ);
    watchGroup.add(strapMesh);

    // Seat gold watch case & dial flush against the outer surface of the snug band
    const headPivot = new THREE.Group();
    const headAngle = 0.28; // Outer-front face of left wrist, parallel to forearm
    const ellipseA = bandOuterR;
    const ellipseB = bandOuterR * ovalScaleZ;
    const caseDepth = isFemaleWatch ? 0.0056 : 0.0068;
    const surfaceX = -Math.cos(headAngle) * ellipseA;
    const surfaceZ = Math.sin(headAngle) * ellipseB;
    const nx = -Math.cos(headAngle) / ellipseA;
    const nz = Math.sin(headAngle) / ellipseB;
    const nLen = Math.hypot(nx, nz) || 1;
    const outX = nx / nLen;
    const outZ = nz / nLen;

    // Embed back face ~1.2mm inside the outer band wall so zero gap appears from any angle
    const centerShift = caseDepth * 0.5 - 0.0012;
    headPivot.position.set(
      surfaceX + outX * centerShift,
      0,
      surfaceZ + outZ * centerShift
    );
    headPivot.rotation.y = Math.atan2(outZ, -outX);

    const caseR = isFemaleWatch ? 0.0145 : 0.0185;
    const watchCase = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(caseR, caseR * 0.96, caseDepth, 28)),
      watchCaseMat
    );
    watchCase.rotation.z = Math.PI / 2;
    headPivot.add(watchCase);

    const outerFaceX = -caseDepth * 0.5;
    const bezelRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(caseR * 0.91, 0.0018, 10, 28)),
      watchCaseMat
    );
    bezelRing.rotation.y = Math.PI / 2;
    bezelRing.position.x = outerFaceX - 0.0002;
    headPivot.add(bezelRing);

    const dial = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(caseR * 0.84, caseR * 0.84, 0.0012, 24)),
      watchDialMat
    );
    dial.rotation.z = Math.PI / 2;
    dial.position.x = outerFaceX - 0.0001;
    headPivot.add(dial);

    // Metallic hour & minute hands + crown seated tightly on the case
    const handHour = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.0012, caseR * 0.46, 0.0018)),
      watchCaseMat
    );
    handHour.position.set(outerFaceX - 0.0009, caseR * 0.13, 0.0008);
    handHour.rotation.x = 0.6;
    headPivot.add(handHour);

    const handMin = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.0012, caseR * 0.64, 0.0014)),
      watchCaseMat
    );
    handMin.position.set(outerFaceX - 0.001, caseR * 0.09, -0.0022);
    handMin.rotation.x = -0.95;
    headPivot.add(handMin);

    const crown = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.0024, 0.0024, 0.004, 12)),
      watchCaseMat
    );
    crown.position.set(-0.0005, 0, caseR + 0.0014);
    crown.rotation.x = Math.PI / 2;
    headPivot.add(crown);

    watchGroup.add(headPivot);
    attach(leftForeArm, watchGroup);
  }

  // 12. Bracelet / Cuff (Right Wrist — aligned with wrist centerline & clear of skin)
  if (activeSet.has('male-bracelet') || activeSet.has('female-bracelet')) {
    const wr = lm.wristR * 1.28;
    const cuffGeo = trackGeo(new THREE.TorusGeometry(wr, isMale ? 0.0072 : 0.0052, 10, 28));
    cuffGeo.rotateX(Math.PI / 2);
    const cuff = new THREE.Mesh(cuffGeo, isMale ? silverMat : brightGoldMat);
    cuff.scale.set(1.06, 1.0, 0.88);
    cuff.position.set(0, wristY, wristZ);
    attach(rightForeArm, cuff);
  }

  // 13. Female Bangles / Chooriyan (Both Wrists)
  if (activeSet.has('female-bangles')) {
    const wr = lm.wristR * 1.28;
    for (const wrist of [leftForeArm, rightForeArm]) {
      const stack = new THREE.Group();
      for (let i = 0; i < 5; i++) {
        const bGeo = trackGeo(new THREE.TorusGeometry(wr + (i % 2) * 0.0018, 0.0038, 8, 28));
        bGeo.rotateX(Math.PI / 2);
        const bangle = new THREE.Mesh(bGeo, i % 2 === 0 ? brightGoldMat : goldMat);
        bangle.scale.set(1.06, 1.0, 0.88);
        const by = wristY + i * 0.011;
        const bz = cuffBendZ * ((lm.forearmLen + by) / Math.max(0.01, lm.forearmLen));
        bangle.position.set(0, by, bz);
        stack.add(bangle);
      }
      attach(wrist, stack);
    }
  }

  // 14. Rings (Male Signet / Female Stone Rings)
  if (activeSet.has('male-ring') || activeSet.has('female-rings')) {
    const ringGroup = new THREE.Group();
    const ry = -lm.handLen * 0.56;
    const ringBand = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.0105, 0.0024, 8, 18)).rotateX(Math.PI / 2),
      brightGoldMat
    );
    ringBand.position.set(0.016, ry, 0.012);
    ringGroup.add(ringBand);

    const topStone = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(isMale ? 0.0046 : 0.0052, 0)),
      isMale ? silverMat : gemMat
    );
    topStone.position.set(0.016, ry, 0.024);
    ringGroup.add(topStone);
    attach(rightHand, ringGroup);
  }

  // 15. Bags: Male Crossbody Bag & Female Evening Clutch / Potli
  if (activeSet.has('male-wallet-bag')) {
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(lm.shoulderOffsetX * 0.55, lm.shoulderY - lm.chestY + 0.02, 0.02),
      new THREE.Vector3(0, -0.02, lm.chestRz + 0.045),
      new THREE.Vector3(-(lm.hipRx + 0.048), -(lm.chestY - lm.hipY) + 0.02, 0.04),
      new THREE.Vector3(0, -0.04, -(lm.chestRz + 0.048)),
      new THREE.Vector3(lm.shoulderOffsetX * 0.55, lm.shoulderY - lm.chestY + 0.02, 0.02),
    ]);
    const strapMat = overrides?.bagAccentHex ? bagAccentMat : darkLeatherMat;
    attach(spine2Bone, new THREE.Mesh(trackGeo(new THREE.TubeGeometry(strapCurve, 36, 0.009, 8, false)), strapMat));

    const bagGroup = new THREE.Group();
    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.075, 0.16, 0.18)), bagPrimaryMat);
    body.position.set(-(lm.hipRx + 0.068), -0.04, 0.02);
    bagGroup.add(body);

    const flap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.085, 0.184)), overrides?.bagPrimaryHex ? bagPrimaryMat : darkLeatherMat);
    flap.position.set(-(lm.hipRx + 0.072), 0.005, 0.02);
    bagGroup.add(flap);

    const clasp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.012, 0.024, 0.024)), bagAccentMat);
    clasp.position.set(-(lm.hipRx + 0.114), -0.032, 0.02);
    bagGroup.add(clasp);

    attach(hipsBone, bagGroup);
  }

  if (activeSet.has('female-clutch')) {
    const clutchGroup = new THREE.Group();
    const bagBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.048, 0.125, 0.21)), overrides?.bagPrimaryHex ? bagPrimaryMat : fabricMat);
    bagBody.position.set(0.042, -lm.handLen * 0.72, 0.04);
    clutchGroup.add(bagBody);

    const claspFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.052, 0.012, 0.212)), bagAccentMat);
    claspFrame.position.set(0.042, -lm.handLen * 0.72 + 0.066, 0.04);
    clutchGroup.add(claspFrame);

    const claspBall = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.009, 10, 8)), bagAccentMat);
    claspBall.position.set(0.042, -lm.handLen * 0.72 + 0.076, 0.04);
    clutchGroup.add(claspBall);

    attach(rightHand, clutchGroup);
  }

  // 16. Female Anklet / Payal (Both Ankles)
  if (activeSet.has('female-anklet')) {
    const ar = lm.ankleR * 1.26;
    const beadGeo = trackGeo(new THREE.SphereGeometry(0.0038, 8, 8));
    for (const footBone of [leftFoot, rightFoot]) {
      const payal = new THREE.Group();
      const ringGeo = trackGeo(new THREE.TorusGeometry(ar, 0.0034, 8, 26));
      ringGeo.rotateX(Math.PI / 2);
      const ring = new THREE.Mesh(ringGeo, silverMat);
      ring.position.set(0, 0.012, 0);
      payal.add(ring);

      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const bead = new THREE.Mesh(beadGeo, i % 2 === 0 ? brightGoldMat : silverMat);
        bead.position.set(Math.cos(ang) * (ar + 0.003), 0.004, Math.sin(ang) * (ar + 0.003));
        payal.add(bead);
      }
      attach(footBone, payal);
    }
  }

  return {
    dispose: () => {
      rig.setHairTucked?.(false);
      attached.forEach(({ parent, child }) => {
        parent.remove(child);
      });
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
