import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  FolderUp,
  Layers,
  Palette,
  Save,
  Scissors,
  Shirt,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Gender, StylePreference } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { saveStudioItemToFirestore } from '../../lib/firestoreData';
import {
  AvatarGender,
  BodyMeasurements,
  COLOR_PRESETS,
  CameraPreset,
  DEFAULT_MEASUREMENTS,
  FABRIC_SPECS,
  FabricType,
  FitType,
  GarmentDefinition,
  SizeCode,
  getGarmentById,
  getGarmentsForGender,
} from './types';
import { Avatar3DViewer, Avatar3DViewerHandle } from './Avatar3DViewer';
import { AvatarSelector } from './AvatarSelector';
import { CameraControls } from './CameraControls';
import { OutfitCustomizer } from './OutfitCustomizer';
import { GarmentLoader, GarmentLoaderStatus, LoadedGLBAsset } from './garmentLoader';
import { analyzeUploadedGarmentImage } from './garmentAnalyzer';

interface FashionStudioProps {
  initialGender: Gender;
  stylePreference: StylePreference;
  activeColorHex?: string;
  lookTitle?: string;
  garmentHint?: string;
  fabricHint?: string;
  onClose: () => void;
}

function matchFabricFromHint(hintText: string | undefined, fallback: FabricType): FabricType {
  const txt = (hintText || '').toLowerCase();
  if (!txt) return fallback;
  if (/\bvelvet|makhmal\b/.test(txt)) return 'velvet';
  if (/\bboski|raw\s*silk|banarsi|jamawar|silk|chiffon|organza|tissue\b/.test(txt)) return 'silk';
  if (/\bsatin|duchess\b/.test(txt)) return 'satin';
  if (/\blinen|flax\b/.test(txt)) return 'linen';
  if (/\bdenim|jeans|chambray\b/.test(txt)) return 'denim';
  if (/\bleather|suede\b/.test(txt)) return 'leather';
  if (/\bwool|tweed|karandi|pashmina|cashmere|marina|shawl\b/.test(txt)) return 'wool';
  if (/\bwash\s*&?\s*wear|poly|rayon\b/.test(txt)) return 'polyester';
  if (/\bcotton|lawn|latha|cambric|khaddar|mulmul\b/.test(txt)) return 'cotton';
  return fallback;
}

function matchGarmentFromLookContext(
  targetGender: AvatarGender,
  stylePreference: StylePreference,
  lookTitle?: string,
  garmentHint?: string,
  fabricHint?: string
): { garmentId: string; bottomId: string; fabric?: FabricType } {
  const combined = `${lookTitle || ''} ${garmentHint || ''} ${fabricHint || ''}`.toLowerCase();

  let garmentId: string;
  if (targetGender === 'female') {
    if (/\banarkali|pishwas|lehenga|lehnga|sharara|gharara|angrakha|bridal|couture|mehndi|barat|nikkah\b/.test(combined)) {
      garmentId = 'female-pakistani-anarkali';
    } else if (/\babaya|kaftan|modest\b/.test(combined)) {
      garmentId = 'female-abaya';
    } else if (/\bgown|walima|reception|red\s*carpet|maxi\b/.test(combined)) {
      garmentId = /\bmaxi|long\s*dress\b/.test(combined) ? 'female-long-dress' : 'female-evening-gown';
    } else if (/\bshalwar\s*kameez|kameez\b/.test(combined)) {
      garmentId = 'female-shalwar-kameez';
    } else if (/\bblazer|prince\s*coat|jacket\b/.test(combined)) {
      garmentId = /\bblazer|prince\b/.test(combined) ? 'female-blazer' : 'female-jacket';
    } else if (/\bsuit|tuxedo|tailored\s*suit\b/.test(combined)) {
      garmentId = 'female-formal-suit';
    } else if (/\btunic\b/.test(combined)) {
      garmentId = 'female-tunic';
    } else if (/\bsweater|knit|cardigan\b/.test(combined)) {
      garmentId = 'female-sweater';
    } else if (/\bkurta|kurti|lawn|cotton\b/.test(combined)) {
      garmentId = 'female-kurta';
    } else {
      garmentId =
        stylePreference === 'traditional'
          ? 'female-pakistani-anarkali'
          : stylePreference === 'luxury' || stylePreference === 'minimalist'
          ? 'female-formal-suit'
          : 'female-kurta';
    }
  } else {
    if (/\bsherwani|achkan|dulha|barat\b/.test(combined)) {
      garmentId = 'male-sherwani';
    } else if (/\bwaistcoat|waskat|sadri|bundi|jummah\b/.test(combined)) {
      garmentId = 'male-waistcoat';
    } else if (/\bprince\s*coat|bandhgala|blazer\b/.test(combined)) {
      garmentId = 'male-blazer';
    } else if (/\bsuit|tuxedo|three[- ]piece\b/.test(combined)) {
      garmentId = 'male-formal-suit';
    } else if (/\bshalwar\s*kameez|pathani|kameez\b/.test(combined)) {
      garmentId = 'male-shalwar-kameez';
    } else if (/\bkurta|boski|latha|chinos|nikkah\b/.test(combined)) {
      garmentId = 'male-kurta';
    } else if (/\bhoodie\b/.test(combined)) {
      garmentId = 'male-hoodie';
    } else if (/\bjacket|leather|moto\b/.test(combined)) {
      garmentId = 'male-jacket';
    } else if (/\bsweater|knit\b/.test(combined)) {
      garmentId = 'male-sweater';
    } else if (/\bpolo\b/.test(combined)) {
      garmentId = 'male-polo-shirt';
    } else if (/\bdress\s*shirt|formal\s*shirt\b/.test(combined)) {
      garmentId = 'male-dress-shirt';
    } else {
      garmentId =
        stylePreference === 'traditional'
          ? 'male-sherwani'
          : stylePreference === 'luxury' || stylePreference === 'minimalist'
          ? 'male-formal-suit'
          : 'male-kurta';
    }
  }

  const def = getGarmentById(garmentId);
  const bottomId =
    def?.defaultBottomId ||
    (/\bdenim|jeans\b/.test(combined)
      ? targetGender === 'female'
        ? 'female-jeans'
        : 'male-jeans'
      : targetGender === 'female'
      ? 'female-trousers'
      : 'male-formal-trousers');

  const resolvedFabric = matchFabricFromHint(
    `${fabricHint || ''} ${garmentHint || ''} ${lookTitle || ''}`,
    def?.recommendedFabric || 'wool'
  );

  return { garmentId, bottomId, fabric: resolvedFabric };
}

export const FashionStudio: React.FC<FashionStudioProps> = ({
  initialGender,
  stylePreference,
  activeColorHex,
  lookTitle,
  garmentHint,
  fabricHint,
  onClose,
}) => {
  const { currentUser } = useAuth();
  const viewerRef = useRef<Avatar3DViewerHandle>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const glbInputRef = useRef<HTMLInputElement>(null);
  const garmentLoaderRef = useRef<GarmentLoader | null>(null);

  const mappedInitialGender: AvatarGender = initialGender === 'women' ? 'female' : 'male';
  const initialMatched = useMemo(
    () =>
      matchGarmentFromLookContext(
        mappedInitialGender,
        stylePreference,
        lookTitle,
        garmentHint,
        fabricHint
      ),
    [mappedInitialGender, stylePreference, lookTitle, garmentHint, fabricHint]
  );

  const hasValidIncomingHex = Boolean(activeColorHex) && /^#[0-9a-f]{6}$/i.test(activeColorHex!);

  const [avatarGender, setAvatarGender] = useState<AvatarGender>(mappedInitialGender);
  const [selectedGarmentId, setSelectedGarmentId] = useState<string>(initialMatched.garmentId);
  const [selectedBottomId, setSelectedBottomId] = useState<string>(initialMatched.bottomId);

  const [fabric, setFabric] = useState<FabricType>(initialMatched.fabric || 'wool');
  const [upperColor, setUpperColor] = useState<string>(
    hasValidIncomingHex
      ? activeColorHex!
      : getGarmentById(initialMatched.garmentId)?.defaultUpperColor || '#1e3a8a'
  );
  const [lowerColor, setLowerColor] = useState<string>(
    getGarmentById(initialMatched.garmentId)?.defaultLowerColor || '#14171f'
  );
  const [mannequinToneHex, setMannequinToneHex] = useState<string>('#d8a987');
  const [size, setSize] = useState<SizeCode>('M');
  const [fit, setFit] = useState<FitType>('regular');
  const [measurements, setMeasurements] = useState<BodyMeasurements>(
    () => ({ ...DEFAULT_MEASUREMENTS[mappedInitialGender] })
  );

  // Camera & Animation states
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('three-quarter');
  const [presetSequence, setPresetSequence] = useState<number>(0);
  const [isWalking, setIsWalking] = useState<boolean>(false);
  const [isAutoSpin, setIsAutoSpin] = useState<boolean>(false);

  // Upload Photo & Custom GLB Garment states
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState<string | null>(null);
  const [usePhotoTexture, setUsePhotoTexture] = useState<boolean>(false);
  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState<boolean>(false);
  const [customGlbAsset, setCustomGlbAsset] = useState<LoadedGLBAsset | null>(null);
  const [loaderStatus, setLoaderStatus] = useState<GarmentLoaderStatus>('procedural');
  const [studioNotice, setStudioNotice] = useState<string | null>(null);

  // Responsive mobile drawer & bottom bar states
  const [mobileSheet, setMobileSheet] = useState<'none' | 'catalog' | 'customizer'>('none');
  const [isBottomExpanded, setIsBottomExpanded] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);

  // Close mobile drawer cleanly via Escape key
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (mobileSheet !== 'none') {
          setMobileSheet('none');
        } else if (isBottomExpanded) {
          setIsBottomExpanded(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileSheet, isBottomExpanded]);

  // Sync garment, fabric, and exact incoming color hex when invoked from Lookbook / AI card
  useEffect(() => {
    const nextGender: AvatarGender = initialGender === 'women' ? 'female' : 'male';
    const matched = matchGarmentFromLookContext(
      nextGender,
      stylePreference,
      lookTitle,
      garmentHint,
      fabricHint
    );
    const def = getGarmentById(matched.garmentId);
    const validHex = Boolean(activeColorHex) && /^#[0-9a-f]{6}$/i.test(activeColorHex!);

    setAvatarGender(nextGender);
    setMeasurements({ ...DEFAULT_MEASUREMENTS[nextGender] });
    setSelectedGarmentId(matched.garmentId);
    setSelectedBottomId(matched.bottomId);
    if (matched.fabric) {
      setFabric(matched.fabric);
    } else if (def) {
      setFabric(def.recommendedFabric);
    }
    if (validHex) {
      setUpperColor(activeColorHex!);
    } else if (def) {
      setUpperColor(def.defaultUpperColor);
    }
    if (def) {
      setLowerColor(def.defaultLowerColor);
    }
  }, [initialGender, stylePreference, activeColorHex, lookTitle, garmentHint, fabricHint]);

  // Clean up blob/GLB resources on unmount
  useEffect(() => {
    return () => {
      if (uploadedPhotoUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(uploadedPhotoUrl);
      }
      customGlbAsset?.dispose();
    };
  }, []);

  const genderGarments = useMemo(() => getGarmentsForGender(avatarGender), [avatarGender]);

  const activeGarment = useMemo<GarmentDefinition>(() => {
    const found = genderGarments.find((g) => g.id === selectedGarmentId);
    return found || genderGarments[0];
  }, [genderGarments, selectedGarmentId]);

  const activeBottom = useMemo<GarmentDefinition | null>(() => {
    const found = genderGarments.find(
      (g) => g.id === selectedBottomId && g.slot === 'bottom'
    );
    return found || genderGarments.find((g) => g.slot === 'bottom') || null;
  }, [genderGarments, selectedBottomId]);

  const groupedCategories = useMemo(() => {
    const groups = new Map<string, GarmentDefinition[]>();
    for (const g of genderGarments) {
      const list = groups.get(g.categoryGroup) || [];
      list.push(g);
      groups.set(g.categoryGroup, list);
    }
    return Array.from(groups.entries());
  }, [genderGarments]);

  const showTemporaryNotice = (msg: string, durationMs = 5200) => {
    setStudioNotice(msg);
    setTimeout(() => {
      setStudioNotice((prev) => (prev === msg ? null : prev));
    }, durationMs);
  };

  // Switch Male | Female avatar cleanly with zero incompatible garment carryover
  const handleGenderChange = (nextGender: AvatarGender) => {
    if (nextGender === avatarGender) return;

    if (customGlbAsset) {
      customGlbAsset.dispose();
      setCustomGlbAsset(null);
      setLoaderStatus('procedural');
    }

    setAvatarGender(nextGender);
    setMeasurements({ ...DEFAULT_MEASUREMENTS[nextGender] });

    const nextList = getGarmentsForGender(nextGender);
    const defaultLook = nextList[0];
    setSelectedGarmentId(defaultLook.id);
    setFabric(defaultLook.recommendedFabric);
    setUpperColor(defaultLook.defaultUpperColor);
    setLowerColor(defaultLook.defaultLowerColor);
    const firstBottom = nextList.find((g) => g.slot === 'bottom');
    setSelectedBottomId(defaultLook.defaultBottomId || firstBottom?.id || '');
    setMobileSheet('none');
  };

  const handleSelectGarment = (item: GarmentDefinition) => {
    if (!item.available) {
      showTemporaryNotice(`${item.name} 3D model is currently unavailable.`);
      return;
    }

    if (customGlbAsset) {
      customGlbAsset.dispose();
      setCustomGlbAsset(null);
      setLoaderStatus('procedural');
    }

    if (item.slot === 'bottom') {
      setSelectedBottomId(item.id);
      setLowerColor(item.defaultLowerColor);
      // If currently wearing a full gown/abaya or suit, pair the selected bottom with a clean shirt top!
      if (activeGarment.slot === 'full' || activeGarment.slot === 'suit') {
        const compatibleTop = genderGarments.find((g) => g.archetype === 'dress-shirt');
        if (compatibleTop) {
          setSelectedGarmentId(compatibleTop.id);
          setUpperColor(compatibleTop.defaultUpperColor);
        }
      } else if (activeGarment.slot === 'bottom') {
        setSelectedGarmentId(item.id);
      }
      if (item.archetype === 'jeans') {
        setFabric('denim');
      }
      return;
    }

    setSelectedGarmentId(item.id);
    setFabric(item.recommendedFabric);
    setUpperColor(item.defaultUpperColor);
    setLowerColor(item.defaultLowerColor);
    if (item.defaultBottomId) {
      setSelectedBottomId(item.defaultBottomId);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (uploadedPhotoUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(uploadedPhotoUrl);
    }

    setIsAnalyzingPhoto(true);
    try {
      const result = await analyzeUploadedGarmentImage(file, avatarGender);

      if (customGlbAsset) {
        customGlbAsset.dispose();
        setCustomGlbAsset(null);
        setLoaderStatus('procedural');
      }

      // Select matched rigged 3D garment template + companion bottom + fabric + extracted colors
      setSelectedGarmentId(result.matchedGarment.id);
      if (result.matchedBottom) {
        setSelectedBottomId(result.matchedBottom.id);
      }
      setFabric(result.recommendedFabric);
      setUpperColor(result.upperColorHex);
      setLowerColor(result.lowerColorHex);

      // Store ONLY the seamless center-cloth textile tile (never raw full-outfit photo!),
      // and apply it automatically only when a patterned print fabric is detected.
      setUploadedPhotoUrl(result.swatchTileUrl);
      setUsePhotoTexture(result.hasDistinctPattern && !result.isStriped);

      showTemporaryNotice(result.conversionNote, result.isComplexUnmatched ? 6800 : 5200);
    } catch {
      showTemporaryNotice('Unable to process photo. Try another clear garment image or select an outfit directly.');
    } finally {
      setIsAnalyzingPhoto(false);
    }
  };

  const handleGlbUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!garmentLoaderRef.current) {
      garmentLoaderRef.current = new GarmentLoader();
    }

    setLoaderStatus('loading');
    try {
      const asset = await garmentLoaderRef.current.loadFromFile(
        file,
        avatarGender,
        fabric,
        upperColor
      );
      if (customGlbAsset) {
        customGlbAsset.dispose();
      }
      setCustomGlbAsset(asset);
      setLoaderStatus('loaded');
      showTemporaryNotice(`Loaded custom 3D GLB garment: ${file.name}`);
    } catch (err: any) {
      setLoaderStatus('unavailable');
      showTemporaryNotice(
        err?.message || '3D asset unavailable. Reverted to fitted procedural garment.'
      );
    }
  };

  const handleSaveOutfit = async () => {
    setIsSaving(true);
    try {
      const snapshot = viewerRef.current?.captureSnapshot();
      const uid = currentUser?.uid || 'guest_local';
      await saveStudioItemToFirestore(uid, {
        id: `studio3d_${Date.now()}`,
        userId: uid,
        type: 'runway_look',
        title: `${avatarGender === 'male' ? 'Male' : 'Female'} ${activeGarment.name} (${size} • ${fit})`,
        data: {
          avatarGender,
          garmentId: activeGarment.id,
          garmentName: activeGarment.name,
          bottomName: activeGarment.slot === 'top' ? activeBottom?.name : undefined,
          fabric,
          upperColor,
          lowerColor,
          size,
          fit,
          measurements,
          snapshotPreview: snapshot ? snapshot.slice(0, 120000) : undefined,
          note: lookTitle || 'Saved from 3D Runway & Dress Studio',
        },
        createdAt: new Date().toISOString(),
      });
      setSaveSuccess(true);
      showTemporaryNotice('Outfit configuration saved to Studio Lookbook.');
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch {
      showTemporaryNotice('Unable to save right now. Check connection.');
    } finally {
      setIsSaving(false);
    }
  };

  const fabricSpec = FABRIC_SPECS[fabric];
  const hasSeparateBottom =
    activeGarment.slot === 'top' ||
    activeGarment.slot === 'bottom' ||
    activeGarment.archetype === 'shalwar-kameez' ||
    activeGarment.archetype === 'sherwani' ||
    activeGarment.archetype === 'anarkali';

  const catalogListContent = (
    <div className="space-y-5">
      {groupedCategories.map(([groupName, items]) => (
        <div key={groupName} className="space-y-1.5">
          <h3 className="px-1 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            {groupName}
          </h3>
          <div className="space-y-1">
            {items.map((item) => {
              const isSelected =
                activeGarment.id === item.id ||
                (item.slot === 'bottom' &&
                  activeGarment.slot === 'top' &&
                  activeBottom?.id === item.id);

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    handleSelectGarment(item);
                    setMobileSheet('none');
                  }}
                  className={`w-full rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                    isSelected
                      ? 'border-purple-500 bg-purple-600/20 text-white shadow-sm'
                      : 'border-zinc-800/80 bg-zinc-900/60 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{item.name}</span>
                    <span className="text-[10px] font-medium uppercase text-zinc-400">
                      {item.slot}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-zinc-400 line-clamp-1">
                    {item.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="fixed inset-0 h-dvh w-screen z-50 flex flex-col bg-[#070a12] text-zinc-100 overflow-hidden">
      {/* Hidden File Inputs */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={handlePhotoUpload}
      />
      <input
        ref={glbInputRef}
        type="file"
        accept=".glb,.gltf"
        hidden
        onChange={handleGlbUpload}
      />

      {/* 1. TOP NAVIGATION BAR */}
      <header className="shrink-0 border-b border-zinc-800/90 bg-zinc-950/95 px-2.5 sm:px-5 py-2 sm:py-2.5 z-30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Left: Studio Branding */}
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl border border-purple-500/40 bg-purple-600/20 text-purple-300">
              <Sparkles size={16} />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-base font-bold tracking-tight text-white whitespace-nowrap truncate">
                <span className="sm:hidden">3D Runway Studio</span>
                <span className="hidden sm:inline">3D Runway &amp; Dress Studio</span>
              </h2>
              <p className="hidden sm:block text-[11px] text-zinc-400 whitespace-nowrap">
                Virtual 3D Atelier &bull; Precision Anatomy &amp; Tailored Drape
              </p>
            </div>
          </div>

          {/* Center: Male | Female Avatar Toggle (full row cleanly on mobile, inline on sm+) */}
          <div className="order-3 w-full sm:w-auto sm:order-2 flex items-center justify-between sm:justify-center gap-2">
            <AvatarSelector gender={avatarGender} onChange={handleGenderChange} />
            <div className="flex lg:hidden items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setMobileSheet((prev) => (prev === 'catalog' ? 'none' : 'catalog'))
                }
                className={`flex min-h-[34px] items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-semibold shadow-sm transition cursor-pointer active:scale-95 ${
                  mobileSheet === 'catalog'
                    ? 'border-purple-400 bg-purple-600 text-white'
                    : 'border-zinc-700 bg-zinc-900 text-zinc-100'
                }`}
              >
                <Shirt size={13} className={mobileSheet === 'catalog' ? 'text-white' : 'text-purple-400'} />
                <span>Outfits</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setMobileSheet((prev) => (prev === 'customizer' ? 'none' : 'customizer'))
                }
                className={`flex min-h-[34px] items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-semibold shadow-sm transition cursor-pointer active:scale-95 ${
                  mobileSheet === 'customizer'
                    ? 'border-emerald-400 bg-emerald-600 text-white'
                    : 'border-zinc-700 bg-zinc-900 text-zinc-100'
                }`}
              >
                <Sliders size={13} className={mobileSheet === 'customizer' ? 'text-white' : 'text-emerald-400'} />
                <span>Fit &amp; Fabric</span>
              </button>
            </div>
          </div>

          {/* Right: Actions */}
          <div className="order-2 sm:order-3 flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              disabled={isAnalyzingPhoto}
              className="flex min-h-[34px] sm:min-h-[36px] items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-2.5 sm:px-3 py-1 text-xs font-semibold text-zinc-200 hover:border-purple-500/60 hover:bg-zinc-800 disabled:opacity-60 transition cursor-pointer whitespace-nowrap"
              title="Convert uploaded clothing photo into fitted 3D garment"
            >
              <Upload size={14} className="text-purple-400 shrink-0" />
              <span className="hidden md:inline">
                {isAnalyzingPhoto ? 'Converting 3D...' : 'Upload Outfit Photo'}
              </span>
              <span className="md:hidden">{isAnalyzingPhoto ? '...' : 'Photo'}</span>
            </button>

            <button
              type="button"
              onClick={() => glbInputRef.current?.click()}
              className="hidden lg:flex min-h-[36px] items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-600 hover:text-white transition cursor-pointer whitespace-nowrap"
              title="Import optional custom .GLB / .GLTF 3D garment model"
            >
              <FolderUp size={14} className="text-zinc-400" />
              <span>Import GLB</span>
            </button>

            <button
              type="button"
              onClick={handleSaveOutfit}
              disabled={isSaving}
              className="flex min-h-[34px] sm:min-h-[36px] items-center gap-1 rounded-xl bg-emerald-600 px-2.5 sm:px-3.5 py-1 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50 transition cursor-pointer whitespace-nowrap shadow-sm"
            >
              {saveSuccess ? <Check size={14} /> : <Save size={14} />}
              <span className="sm:hidden">{saveSuccess ? 'Saved' : isSaving ? '...' : 'Save'}</span>
              <span className="hidden sm:inline">{saveSuccess ? 'Saved' : isSaving ? 'Saving...' : 'Save Outfit'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="flex h-[34px] w-[34px] sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-rose-500/60 hover:bg-rose-500/20 hover:text-white transition cursor-pointer"
              aria-label="Close Studio"
              title="Close 3D Studio"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* MAIN STUDIO WORKSPACE (LEFT CATALOG | CENTER 3D VIEWPORT | RIGHT CUSTOMIZER) */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* 2. LEFT PANEL (Desktop Sidebar) */}
        <aside className="hidden lg:flex w-72 shrink-0 flex-col border-r border-zinc-800/90 bg-zinc-950/90">
          <div className="flex items-center justify-between border-b border-zinc-800/80 px-4 py-3">
            <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-200">
              <Shirt size={14} className="text-purple-400" />
              <span>{avatarGender === 'male' ? 'Men’s Wardrobe' : 'Women’s Wardrobe'}</span>
            </span>
            <span className="text-[11px] font-medium text-zinc-400">
              {genderGarments.length} styles
            </span>
          </div>
          <div className="flex-1 overflow-y-auto p-3">{catalogListContent}</div>
        </aside>

        {/* 3. CENTER PANEL (3D WebGL Viewport) */}
        <main className="relative flex-1 min-w-0 flex flex-col bg-[#070a12]">
          {/* Active Look Badge (Compact Top-Left — never touches head or mobile buttons) */}
          <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 z-20 flex flex-col items-start gap-1.5">
            <div className="pointer-events-auto inline-flex max-w-full items-center gap-1.5 sm:gap-2 rounded-xl border border-zinc-800 bg-zinc-950/90 px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs shadow-lg">
              <span className="font-semibold text-purple-300 capitalize shrink-0">{avatarGender}</span>
              <span className="text-zinc-600 shrink-0">&bull;</span>
              <span className="font-semibold text-white truncate">
                {customGlbAsset ? 'Custom GLB Asset' : activeGarment.name}
              </span>
              <span className="text-zinc-600 shrink-0">&bull;</span>
              <span className="font-mono text-emerald-400 shrink-0">{size}</span>
            </div>

            {uploadedPhotoUrl && (
              <div className="pointer-events-auto inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/90 px-2.5 py-1 text-[11px] shadow-lg">
                <img
                  src={uploadedPhotoUrl}
                  alt="Extracted textile swatch"
                  className="h-5 w-5 rounded object-cover border border-zinc-700"
                />
                <button
                  type="button"
                  onClick={() => setUsePhotoTexture((p) => !p)}
                  className="font-semibold text-purple-300 hover:text-white cursor-pointer"
                >
                  {usePhotoTexture ? 'Extracted Textile Pattern' : 'Solid Matched Fabric'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (uploadedPhotoUrl.startsWith('blob:')) {
                      URL.revokeObjectURL(uploadedPhotoUrl);
                    }
                    setUploadedPhotoUrl(null);
                    setUsePhotoTexture(false);
                  }}
                  className="text-zinc-400 hover:text-rose-400 cursor-pointer"
                  title="Clear extracted textile swatch"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            )}

            {customGlbAsset && (
              <div className="pointer-events-auto inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-zinc-950/90 px-2.5 py-1 text-[11px] text-emerald-300">
                <span>Custom GLB Loaded</span>
                <button
                  type="button"
                  onClick={() => {
                    customGlbAsset.dispose();
                    setCustomGlbAsset(null);
                    setLoaderStatus('procedural');
                  }}
                  className="text-zinc-400 hover:text-white cursor-pointer"
                >
                  Revert
                </button>
              </div>
            )}

            {studioNotice && (
              <div className="pointer-events-auto max-w-xs rounded-xl border border-purple-500/40 bg-zinc-950/95 px-3 py-1.5 text-[11px] text-zinc-200 shadow-xl">
                {studioNotice}
              </div>
            )}
          </div>

          {/* 3D Canvas */}
          <div className="flex-1 min-h-0 w-full">
            <Avatar3DViewer
              ref={viewerRef}
              gender={avatarGender}
              measurements={measurements}
              mannequinToneHex={mannequinToneHex}
              garment={activeGarment}
              companionBottom={activeBottom}
              fabric={fabric}
              upperColor={upperColor}
              lowerColor={lowerColor}
              size={size}
              fit={fit}
              photoTextureUrl={uploadedPhotoUrl}
              usePhotoTexture={usePhotoTexture}
              customGlbAsset={customGlbAsset}
              cameraPreset={cameraPreset}
              presetSequence={presetSequence}
              isWalking={isWalking}
              isAutoSpin={isAutoSpin}
            />
          </div>

          {/* Floating Camera Controls Bottom Center */}
          <div className="pointer-events-none absolute inset-x-0 bottom-2.5 sm:bottom-3 z-20 flex justify-center px-2">
            <div className="pointer-events-auto">
              <CameraControls
                activePreset={cameraPreset}
                onSelectPreset={(preset) => {
                  setCameraPreset(preset);
                  setPresetSequence((n) => n + 1);
                }}
                onZoomIn={() => viewerRef.current?.zoomIn()}
                onZoomOut={() => viewerRef.current?.zoomOut()}
                isWalking={isWalking}
                onToggleWalk={() => setIsWalking((w) => !w)}
                isAutoSpin={isAutoSpin}
                onToggleAutoSpin={() => setIsAutoSpin((s) => !s)}
                onReset={() => {
                  setIsWalking(false);
                  setIsAutoSpin(false);
                  setCameraPreset('front');
                  setPresetSequence((n) => n + 1);
                  viewerRef.current?.resetCameraAndPose();
                }}
              />
            </div>
          </div>

          {/* Mobile Drawer Overlay (Tap backdrop, Done button, X button, or Apply button to exit cleanly!) */}
          {mobileSheet !== 'none' && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={mobileSheet === 'catalog' ? 'Clothing Catalog' : 'Fit and Fabric Customizer'}
              onClick={() => setMobileSheet('none')}
              className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-black/65"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex max-h-[82dvh] w-full flex-col rounded-t-2xl border-t border-zinc-700 bg-zinc-950 shadow-2xl"
              >
                {/* Drawer Header with clear touch-friendly Exit / Done button */}
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-800 px-4 py-3">
                  <div className="flex items-center gap-2 min-w-0">
                    {mobileSheet === 'catalog' ? (
                      <Shirt size={15} className="text-purple-400 shrink-0" />
                    ) : (
                      <Sliders size={15} className="text-emerald-400 shrink-0" />
                    )}
                    <span className="text-xs font-bold uppercase tracking-wider text-white truncate">
                      {mobileSheet === 'catalog'
                        ? `${avatarGender === 'male' ? 'Men’s' : 'Women’s'} Clothing`
                        : 'Fit, Fabric & Measurements'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {mobileSheet === 'catalog' && (
                      <button
                        type="button"
                        onClick={() => glbInputRef.current?.click()}
                        className="flex min-h-[36px] items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                      >
                        <FolderUp size={13} />
                        <span>GLB</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setMobileSheet('none')}
                      className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1 text-xs font-semibold text-white hover:bg-zinc-800 active:scale-95 cursor-pointer"
                      aria-label="Exit drawer"
                    >
                      <X size={15} />
                      <span>Done</span>
                    </button>
                  </div>
                </div>

                {/* Scrollable Drawer Body */}
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4">
                  {mobileSheet === 'catalog' ? (
                    catalogListContent
                  ) : (
                    <OutfitCustomizer
                      fabric={fabric}
                      onChangeFabric={setFabric}
                      upperColor={upperColor}
                      lowerColor={lowerColor}
                      mannequinToneHex={mannequinToneHex}
                      hasSeparateBottom={hasSeparateBottom}
                      onChangeUpperColor={setUpperColor}
                      onChangeLowerColor={setLowerColor}
                      onChangeMannequinTone={setMannequinToneHex}
                      size={size}
                      onChangeSize={setSize}
                      fit={fit}
                      onChangeFit={setFit}
                      measurements={measurements}
                      onChangeMeasurement={(k, v) =>
                        setMeasurements((prev) => ({ ...prev, [k]: v }))
                      }
                      onResetMeasurements={() =>
                        setMeasurements({ ...DEFAULT_MEASUREMENTS[avatarGender] })
                      }
                    />
                  )}
                </div>

                {/* Sticky Bottom Exit Bar */}
                <div className="shrink-0 border-t border-zinc-800 bg-zinc-950 px-4 py-2.5">
                  <button
                    type="button"
                    onClick={() => setMobileSheet('none')}
                    className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white shadow-lg hover:bg-purple-500 active:scale-[0.99] transition cursor-pointer"
                  >
                    <Check size={15} />
                    <span>Apply &amp; View 3D Model</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>

        {/* 4. RIGHT PANEL (Desktop Customizer) */}
        <aside className="hidden lg:flex w-80 shrink-0 flex-col border-l border-zinc-800/90 bg-zinc-950/90">
          <div className="flex items-center justify-between border-b border-zinc-800/80 px-4 py-3">
            <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-200">
              <Sliders size={14} className="text-purple-400" />
              <span>Atelier Customizer</span>
            </span>
            <span className="text-[11px] font-medium text-emerald-400 capitalize">
              {fit} &bull; {size}
            </span>
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            <OutfitCustomizer
              fabric={fabric}
              onChangeFabric={setFabric}
              upperColor={upperColor}
              lowerColor={lowerColor}
              mannequinToneHex={mannequinToneHex}
              hasSeparateBottom={hasSeparateBottom}
              onChangeUpperColor={setUpperColor}
              onChangeLowerColor={setLowerColor}
              onChangeMannequinTone={setMannequinToneHex}
              size={size}
              onChangeSize={setSize}
              fit={fit}
              onChangeFit={setFit}
              measurements={measurements}
              onChangeMeasurement={(k, v) =>
                setMeasurements((prev) => ({ ...prev, [k]: v }))
              }
              onResetMeasurements={() =>
                setMeasurements({ ...DEFAULT_MEASUREMENTS[avatarGender] })
              }
            />
          </div>
        </aside>
      </div>

      {/* 5. BOTTOM SPECIFICATION & SUMMARY PANEL */}
      <footer className="shrink-0 border-t border-zinc-800/90 bg-zinc-950 px-3 sm:px-5 py-2 z-20">
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-300">
            <span className="font-semibold text-white">
              {activeGarment.name}
              {activeGarment.slot === 'top' && activeBottom ? ` + ${activeBottom.name}` : ''}
            </span>
            <span className="hidden sm:inline text-zinc-500">|</span>
            <span className="text-zinc-400">
              Fabric: <strong className="text-zinc-200">{fabricSpec.label}</strong> ({fabricSpec.weightGsm})
            </span>
            <span className="hidden md:inline text-zinc-500">|</span>
            <span className="hidden md:inline text-zinc-400">
              Fit: <strong className="text-emerald-400 capitalize">{fit}</strong> &bull; Size{' '}
              <strong className="text-purple-300">{size}</strong>
            </span>
            <span className="hidden xl:inline text-zinc-400">
              Model Status: <strong className="text-zinc-200 capitalize">{loaderStatus}</strong>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsBottomExpanded((b) => !b)}
            className="flex shrink-0 items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 hover:text-white transition cursor-pointer"
          >
            <span>{isBottomExpanded ? 'Hide Specs' : 'Full Specs'}</span>
            {isBottomExpanded ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
          </button>
        </div>

        {isBottomExpanded && (
          <div className="mt-2.5 max-h-[38dvh] overflow-y-auto overscroll-contain grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 border-t border-zinc-800/80 pt-2.5">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-purple-300">
                <Layers size={11} />
                <span>Fabric Specifications</span>
              </div>
              <p className="mt-1 text-xs text-zinc-300">
                {fabricSpec.label} &bull; {fabricSpec.weightGsm}. {fabricSpec.finish} with{' '}
                {fabricSpec.drape.toLowerCase()}.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                <Palette size={11} />
                <span>Available Colorways</span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {COLOR_PRESETS.slice(0, 8).map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => setUpperColor(c.hex)}
                    title={c.name}
                    style={{ backgroundColor: c.hex }}
                    className="h-4 w-4 rounded-full border border-zinc-600 hover:scale-110 transition cursor-pointer"
                  />
                ))}
                <span className="ml-1 font-mono text-[10px] text-zinc-400">{upperColor}</span>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                <Scissors size={11} />
                <span>Outfit Details</span>
              </div>
              <p className="mt-1 text-xs text-zinc-300 line-clamp-2">{activeGarment.description}</p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                <Shirt size={11} />
                <span>Selected Clothing Summary</span>
              </div>
              <p className="mt-1 text-xs text-zinc-300">
                {avatarGender === 'male' ? 'Male' : 'Female'} Avatar ({measurements.heightCm} cm, Chest{' '}
                {measurements.chestCm} cm, Waist {measurements.waistCm} cm) &bull; {size} {fit} fit.
              </p>
            </div>
          </div>
        )}
      </footer>
    </div>
  );
};
