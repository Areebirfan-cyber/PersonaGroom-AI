import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FolderUp,
  Footprints,
  Gem,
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
import { Gender, StylePreference, WardrobeItem } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { saveStudioItemToFirestore } from '../../lib/firestoreData';
import {
  AvatarExpression,
  AvatarGender,
  BodyMeasurements,
  COLOR_PRESETS,
  CameraPreset,
  DEFAULT_MEASUREMENTS,
  FABRIC_SPECS,
  FOOTWEAR_OPTIONS,
  FabricType,
  FitType,
  FootwearStyle,
  GarmentDefinition,
  SIZE_MEASUREMENT_PRESETS_IN,
  SizeCode,
  cmToInches,
  getGarmentById,
  getGarmentsForGender,
  inchesToCm,
} from './types';
import { Avatar3DViewer, Avatar3DViewerHandle } from './Avatar3DViewer';
import { AvatarSelector } from './AvatarSelector';
import { CameraControls } from './CameraControls';
import { OutfitCustomizer, SavedStudioLookSummary } from './OutfitCustomizer';
import { GarmentLoader, GarmentLoaderStatus, LoadedGLBAsset, MODEL_PATHS } from './garmentLoader';
import { analyzeUploadedGarmentImage } from './garmentAnalyzer';
import { resolveFootwearStyleForOutfit } from './clothingBuilder';
import {
  FaceTwinControlCard,
  ProductColorDesigner,
  ProductTwinPanel,
  StudioPromptBar,
} from './DigitalTwinPanels';
import {
  analyzeFacePhoto,
  analyzeProductImage,
  extractDominantGarmentColorHex,
  productAnalysisToStudioActions,
  productAnalysisToWardrobeItem,
  sendStudio3DCommand,
  wardrobeItemToStudioActions,
} from './productTwinMapper';
import {
  DEFAULT_FACE_TWIN_STATE,
  FaceTwinState,
  PatternType3D,
  ProductAnalysisResult,
  ProductCustomizationOverrides,
  Studio3DAction,
} from './studioActions';

const SAVED_OUTFITS_STORAGE_KEY = 'personagroom_saved_studio_outfits_v1';

interface SavedStudioLook extends SavedStudioLookSummary {
  outfitMode: 'original' | 'modular';
  garmentId: string;
  bottomId: string;
  footwearStyle: FootwearStyle;
  shoeColor: string;
  accessoryColor: string;
  selectedAccessoryIds: string[];
  size: SizeCode;
  fit: FitType;
  measurements: BodyMeasurements;
  hairColor: string;
  skinToneTint: string;
  skinToneHex?: string;
  patternType?: PatternType3D;
  productOverrides?: ProductCustomizationOverrides;
  expression: AvatarExpression;
  createdAt: string;
}

function loadSavedOutfitsFromStorage(): SavedStudioLook[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_OUTFITS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 15) : [];
  } catch {
    return [];
  }
}

interface FashionStudioProps {
  initialGender: Gender | null;
  stylePreference: StylePreference | null;
  activeColorHex?: string;
  secondaryColorHex?: string;
  lookTitle?: string;
  garmentHint?: string;
  fabricHint?: string;
  wardrobeItems?: WardrobeItem[];
  onSaveWardrobeItem?: (item: WardrobeItem) => Promise<void> | void;
  onDeleteWardrobeItem?: (itemId: string) => Promise<void> | void;
  onOpenLiveVoice?: () => void;
  onOpenPhotoTryOn?: (payload: { personImageUrl: string; outfitDescription?: string }) => void;
  pendingStudioActions?: Studio3DAction[];
  onConsumeStudioActions?: () => void;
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
  stylePreference: StylePreference | null,
  lookTitle?: string,
  garmentHint?: string,
  fabricHint?: string
): { garmentId: string; bottomId: string; fabric?: FabricType } {
  const combined = `${lookTitle || ''} ${garmentHint || ''} ${fabricHint || ''}`.toLowerCase();

  let garmentId: string;
  if (targetGender === 'female') {
    if (/\bgharara|sharara\b/.test(combined)) {
      garmentId = 'female-gharara-suit';
    } else if (/\banarkali|pishwas|lehenga|lehnga|angrakha|bridal|couture|mehndi|barat|nikkah\b/.test(combined)) {
      garmentId = 'female-pakistani-anarkali';
    } else if (/\babaya|kaftan|modest\b/.test(combined)) {
      garmentId = 'female-abaya';
    } else if (/\bgown|walima|reception|red\s*carpet|maxi\b/.test(combined)) {
      garmentId = /\bmaxi|long\s*dress\b/.test(combined) ? 'female-long-dress' : 'female-evening-gown';
    } else if (/\bshalwar\s*kameez|kameez\b/.test(combined)) {
      garmentId = 'female-shalwar-kameez';
    } else if (/\bblazer|prince\s*coat|suit|tuxedo|tailored\s*suit\b/.test(combined)) {
      garmentId = 'female-blazer';
    } else if (/\bjacket\b/.test(combined)) {
      garmentId = 'female-jacket';
    } else if (/\btunic\b/.test(combined)) {
      garmentId = 'female-tunic';
    } else if (/\bsweater|knit|cardigan\b/.test(combined)) {
      garmentId = 'female-sweater';
    } else if (/\bkurta|kurti|lawn|cotton\b/.test(combined)) {
      garmentId = 'female-kurta';
    } else {
      garmentId = 'female-kurta';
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
      garmentId = 'male-shalwar-kameez';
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
  secondaryColorHex,
  lookTitle,
  garmentHint,
  fabricHint,
  wardrobeItems = [],
  onSaveWardrobeItem,
  onDeleteWardrobeItem,
  onOpenLiveVoice,
  onOpenPhotoTryOn,
  pendingStudioActions,
  onConsumeStudioActions,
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
  const hasValidSecondaryHex = Boolean(secondaryColorHex) && /^#[0-9a-f]{6}$/i.test(secondaryColorHex!);

  const initialGarmentDef = getGarmentById(initialMatched.garmentId);
  const initialBottomDef = getGarmentById(initialMatched.bottomId);
  const initialFootwear = initialGarmentDef
    ? resolveFootwearStyleForOutfit(initialGarmentDef, initialBottomDef)
    : 'oxford';
  const initialShoeColor =
    FOOTWEAR_OPTIONS.find((f) => f.id === initialFootwear)?.defaultColor || '#14171f';

  const [avatarGender, setAvatarGender] = useState<AvatarGender>(mappedInitialGender);
  const [selectedGarmentId, setSelectedGarmentId] = useState<string>(initialMatched.garmentId);
  const [selectedBottomId, setSelectedBottomId] = useState<string>(initialMatched.bottomId);

  const [fabric, setFabric] = useState<FabricType>(initialMatched.fabric || 'wool');
  const [upperColor, setUpperColor] = useState<string>(
    hasValidIncomingHex
      ? activeColorHex!
      : initialGarmentDef?.defaultUpperColor || '#1e3a8a'
  );
  const [lowerColor, setLowerColor] = useState<string>(
    hasValidSecondaryHex
      ? secondaryColorHex!
      : initialGarmentDef?.defaultLowerColor || '#14171f'
  );
  const [footwearStyle, setFootwearStyle] = useState<FootwearStyle>(initialFootwear);
  const [shoeColor, setShoeColor] = useState<string>(initialShoeColor);
  const [accessoryColor, setAccessoryColor] = useState<string>('#d4af37');
  const [selectedShoeOptionId, setSelectedShoeOptionId] = useState<string | null>(null);
  const [selectedAccessoryIds, setSelectedAccessoryIds] = useState<string[]>([]);
  const [openWardrobeSection, setOpenWardrobeSection] = useState<
    'clothes' | 'shoes' | 'accessories' | null
  >('clothes');
  const [mannequinToneHex, setMannequinToneHex] = useState<string>('#d8a987');
  const [outfitMode, setOutfitMode] = useState<'original' | 'modular'>('original');
  const [hairColor, setHairColor] = useState<string>('#ffffff');
  const [skinToneTint, setSkinToneTint] = useState<string>('#ffffff');
  const [skinToneHex, setSkinToneHex] = useState<string | undefined>(undefined);
  const [expression, setExpression] = useState<AvatarExpression>('neutral');
  const [patternType, setPatternType] = useState<PatternType3D>('solid');
  const [productOverrides, setProductOverrides] = useState<ProductCustomizationOverrides>({});

  // Personal Face Twin & Product Twin states
  const [faceTwinState, setFaceTwinState] = useState<FaceTwinState>(DEFAULT_FACE_TWIN_STATE);
  const [isAnalyzingFace, setIsAnalyzingFace] = useState<boolean>(false);
  const [faceError, setFaceError] = useState<string | null>(null);
  const [isAnalyzingProduct, setIsAnalyzingProduct] = useState<boolean>(false);
  const [lastProductPreview, setLastProductPreview] = useState<{
    imageUrl: string;
    analysis: ProductAnalysisResult;
  } | null>(null);

  // AI Stylist Prompt Bar state
  const [isRunningCommand, setIsRunningCommand] = useState<boolean>(false);
  const [commandReply, setCommandReply] = useState<string | null>(null);

  const [savedOutfits, setSavedOutfits] = useState<SavedStudioLook[]>(loadSavedOutfitsFromStorage);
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
  const [autoGlbAsset, setAutoGlbAsset] = useState<LoadedGLBAsset | null>(null);
  const [customGlbAsset, setCustomGlbAsset] = useState<LoadedGLBAsset | null>(null);
  const [loaderStatus, setLoaderStatus] = useState<GarmentLoaderStatus>('loading');
  const [isGlbLoading, setIsGlbLoading] = useState<boolean>(false);
  const [glbLoadingLabel, setGlbLoadingLabel] = useState<string>('Loading 3D model...');
  const [glbLoadError, setGlbLoadError] = useState<string | null>(null);
  const [studioNotice, setStudioNotice] = useState<string | null>(null);
  const autoLoadSeqRef = useRef<number>(0);
  const customGlbRef = useRef<LoadedGLBAsset | null>(null);
  const autoGlbRef = useRef<LoadedGLBAsset | null>(null);
  customGlbRef.current = customGlbAsset;
  autoGlbRef.current = autoGlbAsset;

  // Bottom spec panel expand state & panel toggle states
  const [isBottomExpanded, setIsBottomExpanded] = useState<boolean>(false);
  const [isWardrobeOpen, setIsWardrobeOpen] = useState<boolean>(() => typeof window !== 'undefined' ? window.innerWidth >= 768 : true);
  const [isAtelierOpen, setIsAtelierOpen] = useState<boolean>(() => typeof window !== 'undefined' ? window.innerWidth >= 768 : true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);

  // Close expanded specs cleanly via Escape key
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isBottomExpanded) {
        setIsBottomExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isBottomExpanded]);

  // Force 3D canvas resize on panel toggle / spec drawer changes
  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      viewerRef.current?.forceResize();
    });
    const timerId = window.setTimeout(() => {
      viewerRef.current?.forceResize();
    }, 120);
    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [isWardrobeOpen, isAtelierOpen, isBottomExpanded]);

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
    setSize('M');
    setMeasurements({ ...DEFAULT_MEASUREMENTS[nextGender] });
    setSelectedGarmentId(matched.garmentId);
    setSelectedBottomId(matched.bottomId);
    if (matched.fabric) {
      setFabric(matched.fabric);
    } else if (def) {
      setFabric(def.recommendedFabric);
    }
    const validSecondaryHex = Boolean(secondaryColorHex) && /^#[0-9a-f]{6}$/i.test(secondaryColorHex!);
    if (validHex) {
      setUpperColor(activeColorHex!);
    } else if (def) {
      setUpperColor(def.defaultUpperColor);
    }
    if (validSecondaryHex) {
      setLowerColor(secondaryColorHex!);
    } else if (def) {
      setLowerColor(def.defaultLowerColor);
    }
    if (def) {
      const nextShoe = resolveFootwearStyleForOutfit(def, getGarmentById(matched.bottomId));
      setFootwearStyle(nextShoe);
      setShoeColor(FOOTWEAR_OPTIONS.find((f) => f.id === nextShoe)?.defaultColor || '#14171f');
      setSelectedShoeOptionId(null);
    }
    setSelectedAccessoryIds([]);
  }, [initialGender, stylePreference, activeColorHex, secondaryColorHex, lookTitle, garmentHint, fabricHint]);

  // Auto-load /models/male.glb or /models/female.glb when gender changes; fall back gracefully to procedural mannequin
  useEffect(() => {
    const seq = ++autoLoadSeqRef.current;
    const controller = new AbortController();
    const url = MODEL_PATHS[avatarGender];

    if (!garmentLoaderRef.current) {
      garmentLoaderRef.current = new GarmentLoader();
    }

    setIsGlbLoading(true);
    setGlbLoadError(null);
    setGlbLoadingLabel(
      avatarGender === 'male' ? 'Loading /models/male.glb...' : 'Loading /models/female.glb...'
    );

    garmentLoaderRef.current
      .loadFromUrlDetailed(url, avatarGender, controller.signal)
      .then(({ asset, error }) => {
        if (controller.signal.aborted || seq !== autoLoadSeqRef.current) {
          asset?.dispose();
          return;
        }
        if (autoGlbRef.current) {
          autoGlbRef.current.dispose();
        }
        if (asset) {
          setAutoGlbAsset(asset);
          setGlbLoadError(null);
          if (!customGlbRef.current) {
            setLoaderStatus('loaded');
          }
        } else {
          setAutoGlbAsset(null);
          setGlbLoadError(error || `Unable to load 3D model at ${url}.`);
          if (!customGlbRef.current) {
            setLoaderStatus('unavailable');
          }
        }
      })
      .finally(() => {
        if (!controller.signal.aborted && seq === autoLoadSeqRef.current) {
          setIsGlbLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [avatarGender]);

  // Clean up blob/GLB resources on unmount
  useEffect(() => {
    return () => {
      if (uploadedPhotoUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(uploadedPhotoUrl);
      }
      customGlbRef.current?.dispose();
      autoGlbRef.current?.dispose();
      garmentLoaderRef.current?.dispose();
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

  const wardrobeClothesGroups = useMemo(() => {
    const groups: {
      groupName: string;
      items: { garmentId: string; label: string; subtitle: string }[];
    }[] =
      avatarGender === 'male'
        ? [
            {
              groupName: 'Eastern / Desi',
              items: [
                {
                  garmentId: 'male-shalwar-kameez',
                  label: 'Cotton Kurta Shalwar',
                  subtitle: 'روزمرہ اور جمعہ کے لیے',
                },
                {
                  garmentId: 'male-waistcoat',
                  label: 'Waistcoat & Kurta',
                  subtitle: 'دعوت اور عید کے لیے',
                },
                {
                  garmentId: 'male-sherwani',
                  label: 'Wedding Sherwani',
                  subtitle: 'شادی اور بارات کے لیے',
                },
                {
                  garmentId: 'male-pathani-suit',
                  label: 'Pathani Suit',
                  subtitle: 'روایتی اسٹائل',
                },
                {
                  garmentId: 'male-prince-coat',
                  label: 'Prince Coat Suit',
                  subtitle: 'ولیمہ اور پارٹی کے لیے',
                },
              ],
            },
            {
              groupName: 'Formal / Office',
              items: [
                {
                  garmentId: 'male-formal-suit',
                  label: 'Formal 2-Piece Suit',
                  subtitle: 'آفس اور میٹنگ کے لیے',
                },
                {
                  garmentId: 'male-blazer',
                  label: 'Tailored Blazer & Pant',
                  subtitle: 'سمارٹ فارمل لُک',
                },
                {
                  garmentId: 'male-dress-shirt',
                  label: 'Dress Shirt & Trouser',
                  subtitle: 'دفتری پہناوا',
                },
              ],
            },
            {
              groupName: 'Casual / Everyday',
              items: [
                {
                  garmentId: 'male-casual-shirt',
                  label: 'Casual Striped Shirt',
                  subtitle: 'یونیورسٹی اور آؤٹنگ',
                },
                {
                  garmentId: 'male-polo-shirt',
                  label: 'Polo T-Shirt',
                  subtitle: 'آرام دہ کیژول',
                },
                {
                  garmentId: 'male-tshirt',
                  label: 'Crew-Neck T-Shirt',
                  subtitle: 'سادہ روزمرہ',
                },
                {
                  garmentId: 'male-jacket',
                  label: 'Winter Jacket / Hoodie',
                  subtitle: 'سردیوں کا کیژول',
                },
              ],
            },
          ]
        : [
            {
              groupName: 'Eastern / Desi',
              items: [
                {
                  garmentId: 'female-kurta',
                  label: 'Lawn Kurta & Trouser',
                  subtitle: 'گرمیوں کا روزمرہ',
                },
                {
                  garmentId: 'female-shalwar-kameez',
                  label: 'Shalwar Kameez',
                  subtitle: 'روایتی آرام دہ',
                },
                {
                  garmentId: 'female-pakistani-anarkali',
                  label: 'Long Anarkali Frock',
                  subtitle: 'گھیر دار فینسی سوٹ',
                },
                {
                  garmentId: 'female-kurti-jeans',
                  label: 'Casual Kurti & Jeans',
                  subtitle: 'یونیورسٹی اور کیژول',
                },
              ],
            },
            {
              groupName: 'Festive / Shadi',
              items: [
                {
                  garmentId: 'female-gharara-suit',
                  label: 'Festive Gharara Suit',
                  subtitle: 'مہندی اور شادی کے لیے',
                },
                {
                  garmentId: 'female-lehenga-choli',
                  label: 'Bridal / Party Lehenga Choli',
                  subtitle: 'شادی اور ولیمہ',
                },
                {
                  garmentId: 'female-velvet-suit',
                  label: 'Embroidered Velvet Suit',
                  subtitle: 'سردیوں کی شادی',
                },
                {
                  garmentId: 'female-saree',
                  label: 'Elegant Saree',
                  subtitle: 'پارٹی اور تقریب',
                },
              ],
            },
            {
              groupName: 'Modern / Winter',
              items: [
                {
                  garmentId: 'female-blazer',
                  label: "Women's Blazer & Pants",
                  subtitle: 'آفس اور فارمل',
                },
                {
                  garmentId: 'female-tunic',
                  label: 'Modest Tunic & Trousers',
                  subtitle: 'سمارٹ کیژول',
                },
                {
                  garmentId: 'female-winter-coat',
                  label: 'Winter Shawl / Long Coat',
                  subtitle: 'سردیوں کا اسٹائل',
                },
              ],
            },
          ];

    return groups.map((group) => ({
      groupName: group.groupName,
      items: group.items
        .map((entry) => {
          const def = getGarmentById(entry.garmentId);
          return def ? { def, label: entry.label, subtitle: entry.subtitle } : null;
        })
        .filter(
          (x): x is { def: GarmentDefinition; label: string; subtitle: string } => x !== null
        ),
    }));
  }, [avatarGender]);

  const wardrobeShoes = useMemo<
    {
      id: string;
      style: FootwearStyle;
      label: string;
      defaultColor: string;
      description: string;
    }[]
  >(
    () =>
      avatarGender === 'male'
        ? [
            {
              id: 'male-peshawari',
              style: 'peshawari-chappal',
              label: 'Peshawari Chappal',
              defaultColor: '#5c3a21',
              description: 'روایتی چپل',
            },
            {
              id: 'male-khussa',
              style: 'khussa',
              label: 'Traditional Khussa',
              defaultColor: '#7f1d1d',
              description: 'کڑھائی والا کھسہ',
            },
            {
              id: 'male-oxford',
              style: 'oxford',
              label: 'Formal Oxford Shoes',
              defaultColor: '#14171f',
              description: 'آفس اور سوٹ بوٹ',
            },
            {
              id: 'male-loafers',
              style: 'loafers',
              label: 'Leather Loafers',
              defaultColor: '#5c3a21',
              description: 'آرام دہ لیدر شوز',
            },
            {
              id: 'male-sneakers',
              style: 'sneakers',
              label: 'Casual Sneakers',
              defaultColor: '#1e293b',
              description: 'کیژول جاگرز',
            },
            {
              id: 'male-chelsea-boots',
              style: 'oxford',
              label: 'Chelsea Boots',
              defaultColor: '#3b2416',
              description: 'سردیوں کے بوٹس',
            },
            {
              id: 'male-kolhapuri',
              style: 'peshawari-chappal',
              label: 'Kolhapuri Chappal',
              defaultColor: '#78350f',
              description: 'گرمیوں کی چپل',
            },
          ]
        : [
            {
              id: 'female-khussa',
              style: 'khussa',
              label: 'Embroidered Khussa',
              defaultColor: '#7f1d1d',
              description: 'کڑھائی والا کھسہ',
            },
            {
              id: 'female-block-heels',
              style: 'heels',
              label: 'Block Heels',
              defaultColor: '#7f1d1d',
              description: 'آرام دہ بلاک ہیلز',
            },
            {
              id: 'female-party-heels',
              style: 'heels',
              label: 'Pencil / Party Heels',
              defaultColor: '#14171f',
              description: 'پارٹی ہیلز',
            },
            {
              id: 'female-sandals',
              style: 'peshawari-chappal',
              label: 'Strappy Sandals',
              defaultColor: '#b45309',
              description: 'فینسی سینڈلز',
            },
            {
              id: 'female-ballet-flats',
              style: 'loafers',
              label: 'Ballet Flats / Pumps',
              defaultColor: '#14171f',
              description: 'سادہ فلیٹ شوز',
            },
            {
              id: 'female-sneakers',
              style: 'sneakers',
              label: 'Casual Sneakers',
              defaultColor: '#f8fafc',
              description: 'کیژول جاگرز',
            },
            {
              id: 'female-kolhapuri',
              style: 'peshawari-chappal',
              label: 'Kolhapuri Chappal',
              defaultColor: '#78350f',
              description: 'روایتی چپل',
            },
          ],
    [avatarGender]
  );

  const wardrobeAccessories = useMemo<
    { id: string; label: string; description: string }[]
  >(
    () =>
      avatarGender === 'male'
        ? [
            {
              id: 'male-aviator-sunglasses',
              label: 'Sunglasses | سن گلاسز',
              description: 'Aviator / Wayfarer',
            },
            {
              id: 'male-eyeglasses',
              label: 'Eyeglasses | عینک',
              description: 'Optical Frame',
            },
            {
              id: 'male-watch',
              label: 'Wristwatch | گھڑی',
              description: 'Classic Analog',
            },
            {
              id: 'male-bracelet',
              label: 'Bracelet / Cuff | بریسلیٹ',
              description: 'Wrist Cuff',
            },
            {
              id: 'male-ring',
              label: 'Ring | انگوٹھی',
              description: 'Signet Ring',
            },
            {
              id: 'male-chain',
              label: 'Chain / Necklace | چین',
              description: 'Curb Link Chain',
            },
            {
              id: 'male-belt',
              label: 'Leather Belt | بیلٹ',
              description: 'Buckle Waist Belt',
            },
            {
              id: 'male-tie-pocket-square',
              label: 'Tie / Bowtie | ٹائی',
              description: 'Silk Tie',
            },
            {
              id: 'male-pocket-square',
              label: 'Pocket Square / Cufflinks | پاکٹ اسکوائر',
              description: 'Formal Suit Detail',
            },
            {
              id: 'male-shawl',
              label: 'Shawl / Stole / Muffler | شال',
              description: 'Draped Shoulder Shawl',
            },
            {
              id: 'male-pakol',
              label: 'Chitrali Pakol Cap | چترالی ٹوپی',
              description: 'Traditional Wool Cap',
            },
            {
              id: 'male-pcap',
              label: 'Cap / P-Cap | کیپ',
              description: 'Structured P-Cap',
            },
            {
              id: 'male-turban-kulla',
              label: 'Turban / Pagri / Kulla | پگڑی / کلا',
              description: 'Wedding Pagri / Kulla',
            },
            {
              id: 'male-wallet-bag',
              label: 'Wallet / Crossbody Bag | والٹ / بیگ',
              description: 'Leather Crossbody',
            },
            {
              id: 'none',
              label: 'None | کوئی نہیں',
              description: 'تمام لوازمات ہٹائیں',
            },
          ]
        : [
            {
              id: 'female-cat-eye-sunglasses',
              label: 'Sunglasses | سن گلاسز',
              description: 'Cat-Eye Frames',
            },
            {
              id: 'female-eyeglasses',
              label: 'Eyeglasses | عینک',
              description: 'Optical Frame',
            },
            {
              id: 'female-jhumka-set',
              label: 'Earrings / Jhumkas | جھمکے',
              description: 'Traditional Drop Jhumkas',
            },
            {
              id: 'female-necklace',
              label: 'Necklace / Choker / Haar | ہار / چوکر',
              description: 'Layered Choker & Haar',
            },
            {
              id: 'female-bangles',
              label: 'Bangles / Chooriyan | چوڑیاں',
              description: 'Gold / Glass Stack',
            },
            {
              id: 'female-bracelet',
              label: 'Bracelet | بریسلیٹ',
              description: 'Delicate Wrist Cuff',
            },
            {
              id: 'female-rings',
              label: 'Rings | انگوٹھیاں',
              description: 'Gemstone Ring',
            },
            {
              id: 'female-watch',
              label: 'Wristwatch | گھڑی',
              description: 'Slim Analog Watch',
            },
            {
              id: 'female-maang-tikka',
              label: 'Maang Tikka / Matha Patti | مانگ ٹیکہ',
              description: 'Bridal Forehead Piece',
            },
            {
              id: 'female-chiffon-dupatta',
              label: 'Dupatta / Shawl / Hijab | دوپٹہ / شال / حجاب',
              description: 'Draped Chiffon',
            },
            {
              id: 'female-banarasi-dupatta',
              label: 'Bridal / Banarasi Dupatta | بنارسی دوپٹہ',
              description: 'Zari Border Drape',
            },
            {
              id: 'female-clutch',
              label: 'Handbag / Clutch / Potli | بیگ / کلچ',
              description: 'Evening Clutch',
            },
            {
              id: 'female-kamarband',
              label: 'Waist Belt / Kamarband | کمربند',
              description: 'Ornate Waist Belt',
            },
            {
              id: 'female-hairpin-gajra',
              label: 'Hairpin / Crown / Gajra | ہیئر پن / گجرا',
              description: 'Tiara & Floral Gajra',
            },
            {
              id: 'female-anklet',
              label: 'Anklet / Payal | پائل',
              description: 'Traditional Payal',
            },
            {
              id: 'none',
              label: 'None | کوئی نہیں',
              description: 'تمام لوازمات ہٹائیں',
            },
          ],
    [avatarGender]
  );

  const accessoriesCount = useMemo(
    () => wardrobeAccessories.filter((a) => a.id !== 'none').length,
    [wardrobeAccessories]
  );

  const clothesCount = useMemo(
    () => wardrobeClothesGroups.reduce((sum, g) => sum + g.items.length, 0),
    [wardrobeClothesGroups]
  );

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
    }
    if (autoGlbAsset) {
      autoGlbAsset.dispose();
      setAutoGlbAsset(null);
    }
    setLoaderStatus('loading');
    setGlbLoadError(null);

    setAvatarGender(nextGender);
    setSize('M');
    setMeasurements({ ...DEFAULT_MEASUREMENTS[nextGender] });

    const nextList = getGarmentsForGender(nextGender);
    const defaultLook = nextList[0];
    setSelectedGarmentId(defaultLook.id);
    setFabric(defaultLook.recommendedFabric);
    setUpperColor(defaultLook.defaultUpperColor);
    setLowerColor(defaultLook.defaultLowerColor);
    const firstBottom = nextList.find((g) => g.slot === 'bottom');
    const resolvedBottomId = defaultLook.defaultBottomId || firstBottom?.id || '';
    setSelectedBottomId(resolvedBottomId);
    const nextShoe = resolveFootwearStyleForOutfit(defaultLook, getGarmentById(resolvedBottomId));
    setFootwearStyle(nextShoe);
    setShoeColor(FOOTWEAR_OPTIONS.find((f) => f.id === nextShoe)?.defaultColor || '#14171f');
    setSelectedShoeOptionId(null);
    setSelectedAccessoryIds([]);
    setOutfitMode('original');
    setHairColor('#ffffff');
    setSkinToneTint('#ffffff');
    setSkinToneHex(undefined);
    setPatternType('solid');
    setProductOverrides({});
    setExpression('neutral');
  };

  const handleSelectGarment = (item: GarmentDefinition) => {
    if (!item.available) {
      showTemporaryNotice(`${item.name} 3D model is currently unavailable.`);
      return;
    }

    if (customGlbAsset) {
      customGlbAsset.dispose();
      setCustomGlbAsset(null);
      setLoaderStatus(autoGlbRef.current ? 'loaded' : 'unavailable');
    }

    if (item.slot === 'bottom') {
      setOutfitMode('modular');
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

    setOutfitMode('modular');
    setSelectedGarmentId(item.id);
    setFabric(item.recommendedFabric);
    setUpperColor(item.defaultUpperColor);
    setLowerColor(item.defaultLowerColor);
    if (item.defaultBottomId) {
      setSelectedBottomId(item.defaultBottomId);
    }
    const nextShoe = resolveFootwearStyleForOutfit(
      item,
      item.defaultBottomId ? getGarmentById(item.defaultBottomId) : activeBottom
    );
    setFootwearStyle(nextShoe);
    setShoeColor(FOOTWEAR_OPTIONS.find((f) => f.id === nextShoe)?.defaultColor || '#14171f');
    setSelectedShoeOptionId(null);
  };

  const handleSelectFootwear = (shoeOpt: {
    id: string;
    style: FootwearStyle;
    defaultColor: string;
  }) => {
    setOutfitMode('modular');
    setFootwearStyle(shoeOpt.style);
    setShoeColor(shoeOpt.defaultColor);
    setSelectedShoeOptionId(shoeOpt.id);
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
        setLoaderStatus(autoGlbRef.current ? 'loaded' : 'unavailable');
      }

      // Select matched rigged 3D garment template + companion bottom + fabric + extracted colors
      setOutfitMode('modular');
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

    // Cancel any in-flight auto-load so the user's imported GLB immediately takes precedence
    autoLoadSeqRef.current += 1;
    setLoaderStatus('loading');
    setIsGlbLoading(true);
    setGlbLoadingLabel(`Loading ${file.name}...`);
    try {
      const asset = await garmentLoaderRef.current.loadFromFile(
        file,
        avatarGender,
        fabric,
        upperColor
      );
      if (customGlbRef.current) {
        customGlbRef.current.dispose();
      }
      setCustomGlbAsset(asset);
      setLoaderStatus('loaded');
      showTemporaryNotice(`Loaded custom 3D GLB model: ${file.name}`);
    } catch (err: any) {
      setLoaderStatus('unavailable');
      showTemporaryNotice(
        err?.message || '3D asset unavailable. Reverted to fitted procedural garment.'
      );
    } finally {
      setIsGlbLoading(false);
    }
  };

  const handleChangeFabricModular = (nextFabric: FabricType) => {
    setOutfitMode('modular');
    setFabric(nextFabric);
  };

  const handleChangeUpperColorModular = (hex: string) => {
    setOutfitMode('modular');
    setUpperColor(hex);
  };

  const handleChangeLowerColorModular = (hex: string) => {
    setOutfitMode('modular');
    setLowerColor(hex);
  };

  const handleChangeShoeColorModular = (hex: string) => {
    setOutfitMode('modular');
    setShoeColor(hex);
  };

  const handleChangeAccessoryColorModular = (hex: string) => {
    setOutfitMode('modular');
    setAccessoryColor(hex);
  };

  const handleResetColors = () => {
    setUpperColor(activeGarment.defaultUpperColor);
    setLowerColor(activeGarment.defaultLowerColor);
    setShoeColor(FOOTWEAR_OPTIONS.find((f) => f.id === footwearStyle)?.defaultColor || '#14171f');
    setAccessoryColor('#d4af37');
    setPatternType('solid');
    setProductOverrides({});
    showTemporaryNotice('Garment colors reset to defaults.');
  };

  /* -------------------- Digital Twin Actions & Handlers ------------------- */
  const executeStudioActions = (actions: Studio3DAction[]) => {
    if (!actions || actions.length === 0) return;

    let effectiveGender = avatarGender;
    for (const action of actions) {
      switch (action.type) {
        case 'set_gender': {
          if (action.gender !== effectiveGender) {
            effectiveGender = action.gender;
            handleGenderChange(action.gender);
          }
          break;
        }
        case 'set_garment': {
          const pool = getGarmentsForGender(effectiveGender);
          const match = pool.find((g) => g.archetype === action.garment && g.available);
          if (match) {
            setOutfitMode('modular');
            setSelectedGarmentId(match.id);
            if (match.defaultBottomId) setSelectedBottomId(match.defaultBottomId);
          }
          break;
        }
        case 'set_bottom': {
          setOutfitMode('modular');
          if (action.bottom === 'none') break;
          const pool = getGarmentsForGender(effectiveGender);
          const match = pool.find((g) => g.slot === 'bottom' && g.archetype === action.bottom);
          if (match) setSelectedBottomId(match.id);
          break;
        }
        case 'set_colors': {
          setOutfitMode('modular');
          const primary = action.primaryHex && /^#[0-9a-f]{6}$/i.test(action.primaryHex) ? action.primaryHex : undefined;
          const secondary = action.secondaryHex && /^#[0-9a-f]{6}$/i.test(action.secondaryHex) ? action.secondaryHex : undefined;
          const shoe = action.shoeHex && /^#[0-9a-f]{6}$/i.test(action.shoeHex) ? action.shoeHex : undefined;
          if (action.target === 'lower') {
            if (secondary || primary) setLowerColor(secondary || primary!);
          } else if (action.target === 'shoes') {
            if (shoe || primary) setShoeColor(shoe || primary!);
          } else if (action.target === 'upper') {
            if (primary) setUpperColor(primary);
          } else {
            if (primary) setUpperColor(primary);
            if (secondary) setLowerColor(secondary);
            if (shoe) setShoeColor(shoe);
          }
          break;
        }
        case 'set_fabric': {
          setOutfitMode('modular');
          setFabric(action.fabric);
          break;
        }
        case 'set_pattern': {
          setOutfitMode('modular');
          setPatternType(action.patternType);
          break;
        }
        case 'set_footwear': {
          setOutfitMode('modular');
          setFootwearStyle(action.footwearStyle as FootwearStyle);
          if (action.colorHex && /^#[0-9a-f]{6}$/i.test(action.colorHex)) {
            setShoeColor(action.colorHex);
          }
          if (action.soleColorHex && /^#[0-9a-f]{6}$/i.test(action.soleColorHex)) {
            setProductOverrides((prev) => ({ ...prev, shoeSoleHex: action.soleColorHex }));
          }
          break;
        }
        case 'set_skin_tone': {
          if (action.matchUploadedFace && faceTwinState.analysis?.skinToneHex) {
            setSkinToneHex(faceTwinState.analysis.skinToneHex);
          } else if (action.skinToneHex && /^#[0-9a-f]{6}$/i.test(action.skinToneHex)) {
            setSkinToneHex(action.skinToneHex);
          }
          break;
        }
        case 'face_action': {
          if (action.action === 'reset') {
            setFaceTwinState((prev) => ({ ...prev, enabled: false }));
            setSkinToneHex(undefined);
            showTemporaryNotice('Reverted to original avatar face.');
          } else if (action.action === 'apply_uploaded') {
            if (faceTwinState.photoDataUrl && faceTwinState.analysis) {
              setFaceTwinState((prev) => ({
                ...prev,
                enabled: true,
                appliedAt: new Date().toISOString(),
              }));
              if (faceTwinState.matchSkinToneToFace && faceTwinState.analysis.skinToneHex) {
                setSkinToneHex(faceTwinState.analysis.skinToneHex);
              }
            } else {
              setCommandReply('Please upload a front-facing photo (with consent checked) in Face & Skin Twin first.');
            }
          } else if (action.action === 'request_upload') {
            setIsAtelierOpen(true);
            setCommandReply('Please check consent and upload your face photo in the Face & Skin Twin card on the right.');
          }
          break;
        }
        case 'toggle_accessory': {
          if (action.accessory === 'none') {
            setSelectedAccessoryIds([]);
            break;
          }
          setOutfitMode('modular');
          setSelectedAccessoryIds((prev) =>
            action.enabled
              ? prev.includes(action.accessory)
                ? prev
                : [...prev, action.accessory]
              : prev.filter((id) => id !== action.accessory)
          );
          if (action.primaryHex && /^#[0-9a-f]{6}$/i.test(action.primaryHex)) {
            setAccessoryColor(action.primaryHex);
          }
          break;
        }
        case 'customize_product': {
          setOutfitMode('modular');
          setProductOverrides((prev) => {
            const next = { ...prev };
            const validHex = (h?: string) => (h && /^#[0-9a-f]{6}$/i.test(h) ? h : undefined);
            const p = validHex(action.primaryHex);
            const s = validHex(action.secondaryHex);
            const a = validHex(action.accentHex);
            if (action.target === 'watch') {
              if (p) next.watchStrapHex = p;
              if (s) next.watchCaseHex = s;
              if (a) next.watchDialHex = a;
            } else if (action.target === 'glasses') {
              if (p) next.glassesFrameHex = p;
              if (s) next.glassesLensHex = s;
            } else if (action.target === 'bag') {
              if (p) next.bagPrimaryHex = p;
              if (a || s) next.bagAccentHex = a || s;
            } else if (action.target === 'belt') {
              if (p) next.beltStrapHex = p;
              if (a || s) next.beltBuckleHex = a || s;
            } else if (action.target === 'shoes') {
              if (p) setShoeColor(p);
              if (s) next.shoeSoleHex = s;
              if (a) next.shoeAccentHex = a;
            } else if (action.target === 'jewelry') {
              if (p) next.jewelryMetalHex = p;
              if (a || s) next.jewelryStoneHex = a || s;
            }
            if (action.finish) next.finishOverride = action.finish;
            return next;
          });
          break;
        }
        case 'apply_wardrobe_item': {
          const q = action.query.toLowerCase();
          const item = wardrobeItems.find(
            (w) =>
              w.title.toLowerCase().includes(q) ||
              w.category.toLowerCase().includes(q) ||
              w.colorName.toLowerCase().includes(q)
          );
          if (item) {
            const mapped = wardrobeItemToStudioActions(item, effectiveGender);
            if (mapped.honestFallbackNote) {
              setCommandReply(mapped.honestFallbackNote);
            } else if (mapped.actions.length > 0) {
              executeStudioActions(mapped.actions);
            }
          }
          break;
        }
        case 'set_measurement': {
          setMeasurements((prev) => ({
            ...prev,
            ...(action.heightCm ? { heightCm: Math.max(140, Math.min(205, action.heightCm)) } : {}),
            ...(action.weightKg ? { weightKg: Math.max(40, Math.min(140, action.weightKg)) } : {}),
            ...(action.chestCm ? { chestCm: Math.max(70, Math.min(145, action.chestCm)) } : {}),
            ...(action.waistCm ? { waistCm: Math.max(55, Math.min(140, action.waistCm)) } : {}),
            ...(action.hipCm ? { hipCm: Math.max(75, Math.min(150, action.hipCm)) } : {}),
          }));
          break;
        }
        case 'set_camera': {
          setCameraPreset(action.preset);
          setPresetSequence((n) => n + 1);
          break;
        }
        case 'set_pose': {
          setIsWalking(action.pose === 'walking');
          break;
        }
        case 'save_variant': {
          void handleSaveOutfit();
          break;
        }
      }
    }
  };

  // Consume external studio actions queued from Live Voice or Digital Wardrobe modal
  useEffect(() => {
    if (!pendingStudioActions || pendingStudioActions.length === 0) return;
    executeStudioActions(pendingStudioActions);
    onConsumeStudioActions?.();
  }, [pendingStudioActions]);

  const handleUploadPrimaryFace = async (dataUrl: string) => {
    if (!faceTwinState.consentAccepted) {
      setFaceError('Please confirm consent before uploading a face photograph.');
      return;
    }
    setFaceError(null);
    setFaceTwinState((prev) => ({
      ...prev,
      photoDataUrl: dataUrl,
      previewDataUrl: null,
      enabled: false,
      analysis: null,
      fitOffsetX: 0,
      fitOffsetY: 0,
      fitScale: 1,
    }));
    setIsAnalyzingFace(true);
    try {
      const analysis = await analyzeFacePhoto(dataUrl, true);
      if (!analysis.faceDetected) {
        setFaceError(
          analysis.followUpQuestion ||
            'No clear face detected. Please upload a well-lit front-facing photo.'
        );
        setFaceTwinState((prev) => ({
          ...prev,
          analysis,
          enabled: false,
        }));
      } else {
        setFaceTwinState((prev) => ({
          ...prev,
          analysis,
          enabled: true,
          matchSkinToneToFace: true,
          blendIntensity: 0.6,
          fitOffsetX: 0,
          fitOffsetY: 0,
          fitScale: 1,
          appliedAt: new Date().toISOString(),
        }));
        if (analysis.skinToneHex) {
          setSkinToneHex(analysis.skinToneHex);
        }
        showTemporaryNotice('Skin tone matched across face, neck & hands.');
      }
    } catch (err: any) {
      setFaceError(err?.message || 'Face analysis failed. Try a clearer JPG/PNG photo.');
    } finally {
      setIsAnalyzingFace(false);
    }
  };

  const handleApplyFaceTwin = () => {
    if (!faceTwinState.photoDataUrl || !faceTwinState.analysis) return;
    setFaceTwinState((prev) => ({
      ...prev,
      enabled: true,
      appliedAt: new Date().toISOString(),
    }));
    if (faceTwinState.matchSkinToneToFace && faceTwinState.analysis.skinToneHex) {
      setSkinToneHex(faceTwinState.analysis.skinToneHex);
    }
    showTemporaryNotice('Personal face & skin tone preview applied.');
  };

  const handleResetFaceTwin = () => {
    setFaceTwinState((prev) => ({ ...prev, enabled: false }));
    setSkinToneHex(undefined);
    showTemporaryNotice('Reverted to original 3D avatar face.');
  };

  const handleDeleteFacePhotos = () => {
    setFaceTwinState({
      ...DEFAULT_FACE_TWIN_STATE,
      consentAccepted: faceTwinState.consentAccepted,
    });
    setSkinToneHex(undefined);
    setFaceError(null);
    showTemporaryNotice('Uploaded face photos deleted from session memory.');
  };

  const handleUploadProductPhoto = async (dataUrl: string, fileName: string) => {
    setIsAnalyzingProduct(true);
    try {
      const analysis = await analyzeProductImage(dataUrl, avatarGender, fileName);
      setLastProductPreview({ imageUrl: dataUrl, analysis });
      if (analysis.canMapCleanlyTo3D) {
        const mapped = productAnalysisToStudioActions(analysis, avatarGender);
        if (mapped.actions.length > 0) {
          executeStudioActions(mapped.actions);
        }
        showTemporaryNotice(`Previewing ${analysis.detectedLabel} on 3D avatar.`);
      } else {
        showTemporaryNotice(
          analysis.honestPreviewNote || 'Showing 2D reference card instead of fake 3D object.',
          6500
        );
      }
    } catch (err: any) {
      showTemporaryNotice(err?.message || 'Could not analyze product photo.');
    } finally {
      setIsAnalyzingProduct(false);
    }
  };

  const handleSaveProductToWardrobe = async (
    analysis: ProductAnalysisResult,
    imageUrl: string
  ) => {
    if (!onSaveWardrobeItem) {
      showTemporaryNotice('Wardrobe sync is unavailable in this session.');
      return;
    }
    const item = productAnalysisToWardrobeItem(
      analysis,
      imageUrl,
      currentUser?.uid || undefined
    );
    await onSaveWardrobeItem(item);
    showTemporaryNotice(`Saved "${item.title}" to Personal Wardrobe.`);
  };

  const handleTryOnWardrobeItem = async (item: WardrobeItem) => {
    let resolvedItem = item;
    const cat = item.productMeta?.productCategory;
    const isMetallicWatchOrJewelry =
      cat === 'watch' ||
      cat === 'jewelry' ||
      item.title.toLowerCase().includes('watch');
    if (
      item.imageDataUrl &&
      !isMetallicWatchOrJewelry &&
      item.productMeta?.canMapCleanlyTo3D !== false &&
      cat !== 'unsupported'
    ) {
      const extractedHex = await extractDominantGarmentColorHex(item.imageDataUrl);
      if (extractedHex) {
        resolvedItem = { ...item, colorHex: extractedHex };
      }
    }
    const mapped = wardrobeItemToStudioActions(resolvedItem, avatarGender);
    if (mapped.honestFallbackNote) {
      setCommandReply(mapped.honestFallbackNote);
      showTemporaryNotice(mapped.honestFallbackNote, 6200);
      return;
    }
    if (mapped.actions.length > 0) {
      executeStudioActions(mapped.actions);
      const t = item.title.toLowerCase();
      const notice =
        cat === 'watch' || t.includes('watch')
          ? `${item.title} applied on left wrist`
          : t.includes('bracelet') || t.includes('bangle')
          ? `${item.title} applied on wrist`
          : cat === 'glasses' || t.includes('glass') || t.includes('shades')
          ? `${item.title} applied on face`
          : cat === 'footwear' || item.category === 'footwear'
          ? `${item.title} fitted on feet`
          : `Wearing "${item.title}" on 3D avatar.`;
      showTemporaryNotice(notice, 4200);
    }
  };

  const handleRunStudioCommand = async (prompt: string) => {
    setIsRunningCommand(true);
    setCommandReply(null);
    try {
      const result = await sendStudio3DCommand({
        prompt,
        currentState: {
          gender: avatarGender,
          outfitMode,
          garmentId: activeGarment.id,
          garmentName: activeGarment.name,
          garmentArchetype: activeGarment.archetype,
          bottomId: activeBottom?.id,
          fabric,
          patternType,
          upperColor,
          lowerColor,
          footwearStyle,
          shoeColor,
          skinToneHex,
          selectedAccessories: selectedAccessoryIds,
          hasUploadedFace: Boolean(faceTwinState.photoDataUrl),
          hasFaceConsent: faceTwinState.consentAccepted,
          wardrobeTitles: wardrobeItems.map((w) => w.title),
          measurements: {
            heightCm: measurements.heightCm,
            weightKg: measurements.weightKg,
            chestCm: measurements.chestCm,
            waistCm: measurements.waistCm,
            hipCm: measurements.hipCm,
          },
        },
      });
      if (result.actions?.length > 0) {
        executeStudioActions(result.actions);
      }
      setCommandReply(
        result.needsClarification
          ? result.clarificationQuestion || result.reply
          : result.reply
      );
    } catch (err: any) {
      setCommandReply(err?.message || 'Unable to process styling request right now.');
    } finally {
      setIsRunningCommand(false);
    }
  };

  const persistSavedOutfits = (next: SavedStudioLook[]) => {
    setSavedOutfits(next);
    try {
      window.localStorage.setItem(SAVED_OUTFITS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleRestoreLook = (id: string) => {
    const saved = savedOutfits.find((item) => item.id === id);
    if (!saved) return;

    if (customGlbAsset) {
      customGlbAsset.dispose();
      setCustomGlbAsset(null);
    }
    if (saved.gender !== avatarGender) {
      if (autoGlbAsset) {
        autoGlbAsset.dispose();
        setAutoGlbAsset(null);
      }
      setLoaderStatus('loading');
      setGlbLoadError(null);
      setAvatarGender(saved.gender);
    }

    setOutfitMode(saved.outfitMode);
    setSelectedGarmentId(saved.garmentId);
    setSelectedBottomId(saved.bottomId);
    setFabric(saved.fabric);
    setUpperColor(saved.upperColor);
    setLowerColor(saved.lowerColor);
    setFootwearStyle(saved.footwearStyle);
    setShoeColor(saved.shoeColor);
    setAccessoryColor(saved.accessoryColor);
    setSelectedAccessoryIds(saved.selectedAccessoryIds);
    setSelectedShoeOptionId(null);
    setSize(saved.size);
    setFit(saved.fit);
    setMeasurements({
      ...DEFAULT_MEASUREMENTS[saved.gender],
      ...saved.measurements,
    });
    setHairColor(saved.hairColor || '#ffffff');
    setSkinToneTint(saved.skinToneTint || '#ffffff');
    setSkinToneHex(saved.skinToneHex);
    setPatternType(saved.patternType || 'solid');
    setProductOverrides(saved.productOverrides || {});
    setExpression(saved.expression || 'neutral');
    showTemporaryNotice(`Loaded saved look: ${saved.title}`);
  };

  const handleDeleteLook = (id: string) => {
    const next = savedOutfits.filter((item) => item.id !== id);
    persistSavedOutfits(next);
  };

  const handleSaveOutfit = async () => {
    setIsSaving(true);
    try {
      const lookId = `studio3d_${Date.now()}`;
      const createdAt = new Date().toISOString();
      const title =
        outfitMode === 'original'
          ? `${avatarGender === 'male' ? 'Male' : 'Female'} Original Suit`
          : `${avatarGender === 'male' ? 'Male' : 'Female'} ${activeGarment.name} (${size} • ${fit})`;

      const localLook: SavedStudioLook = {
        id: lookId,
        title,
        gender: avatarGender,
        outfitMode,
        garmentId: activeGarment.id,
        bottomId: activeBottom?.id || selectedBottomId,
        fabric,
        upperColor,
        lowerColor,
        footwearStyle,
        shoeColor,
        accessoryColor,
        selectedAccessoryIds: [...selectedAccessoryIds],
        size,
        fit,
        measurements: { ...measurements },
        hairColor,
        skinToneTint,
        skinToneHex,
        patternType,
        productOverrides,
        expression,
        createdAt,
      };
      persistSavedOutfits([localLook, ...savedOutfits].slice(0, 15));

      const snapshot = viewerRef.current?.captureSnapshot();
      const uid = currentUser?.uid || 'guest_local';
      await saveStudioItemToFirestore(uid, {
        id: lookId,
        userId: uid,
        type: 'runway_look',
        title,
        data: {
          avatarGender,
          outfitMode,
          garmentId: activeGarment.id,
          garmentName: activeGarment.name,
          bottomId: activeBottom?.id || selectedBottomId,
          bottomName: activeGarment.slot === 'top' ? activeBottom?.name : undefined,
          fabric,
          upperColor,
          lowerColor,
          footwearStyle,
          shoeColor,
          accessoryColor,
          selectedAccessoryIds: [...selectedAccessoryIds],
          size,
          fit,
          measurements,
          hairColor,
          skinToneTint,
          expression,
          snapshotPreview: snapshot ? snapshot.slice(0, 120000) : undefined,
          note: lookTitle || 'Saved from 3D Look View & Dress Studio',
        },
        createdAt,
      });
      setSaveSuccess(true);
      showTemporaryNotice('Outfit configuration saved to Studio Lookbook.');
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch {
      showTemporaryNotice('Saved locally in Studio. Cloud sync unavailable right now.');
    } finally {
      setIsSaving(false);
    }
  };

  const fabricSpec = FABRIC_SPECS[fabric];
  const activeFootwear =
    FOOTWEAR_OPTIONS.find((f) => f.id === footwearStyle) || FOOTWEAR_OPTIONS[0];
  const hasSeparateBottom =
    activeGarment.slot === 'top' ||
    activeGarment.slot === 'bottom' ||
    activeGarment.archetype === 'shalwar-kameez' ||
    activeGarment.archetype === 'sherwani' ||
    activeGarment.archetype === 'anarkali' ||
    activeGarment.archetype === 'gharara';

  const activeShoeOption =
    wardrobeShoes.find((s) => s.id === selectedShoeOptionId) ||
    wardrobeShoes.find((s) => s.style === footwearStyle) ||
    wardrobeShoes[0];

  const handleSizeChange = (nextSize: SizeCode) => {
    setSize(nextSize);
    const presetKey = nextSize === 'XXL' ? 'XL' : nextSize;
    const preset = SIZE_MEASUREMENT_PRESETS_IN[avatarGender][presetKey];
    if (preset) {
      setMeasurements((prev) => ({
        ...prev,
        heightCm: inchesToCm(preset.heightIn),
        weightKg: preset.weightKg,
        shoulderCm: inchesToCm(preset.shoulderIn),
        waistCm: inchesToCm(preset.waistIn),
        hipCm: inchesToCm(preset.hipIn),
      }));
    }
  };

  const heightIn = Math.round(cmToInches(measurements.heightCm, 1));
  const weightKg = Math.round(measurements.weightKg ?? DEFAULT_MEASUREMENTS[avatarGender].weightKg);
  const shoulderIn = cmToInches(measurements.shoulderCm, 0.5);
  const waistIn = cmToInches(measurements.waistCm, 0.5);
  const hipIn = cmToInches(measurements.hipCm, 0.5);
  const formatInLabel = (v: number) => (Number.isInteger(v) ? `${v}"` : `${v.toFixed(1)}"`);

  const toggleWardrobeSection = (section: 'clothes' | 'shoes' | 'accessories') => {
    setOpenWardrobeSection((prev) => (prev === section ? null : section));
  };

  const catalogListContent = (
    <div className="space-y-2.5">
      <ProductTwinPanel
        wardrobeItems={wardrobeItems}
        isAnalyzingProduct={isAnalyzingProduct}
        lastProductPreview={lastProductPreview}
        onUploadProductPhoto={handleUploadProductPhoto}
        onApplyProductPreview={(analysis) => {
          const mapped = productAnalysisToStudioActions(analysis, avatarGender);
          if (mapped.actions.length > 0) {
            executeStudioActions(mapped.actions);
            const t = (analysis.detectedLabel || '').toLowerCase();
            const notice =
              analysis.productCategory === 'watch' || t.includes('watch')
                ? `${analysis.detectedLabel} applied on left wrist`
                : t.includes('bracelet') || t.includes('bangle')
                ? `${analysis.detectedLabel} applied on wrist`
                : analysis.productCategory === 'glasses'
                ? `${analysis.detectedLabel} applied on face`
                : analysis.productCategory === 'footwear'
                ? `${analysis.detectedLabel} fitted on feet`
                : `Wearing "${analysis.detectedLabel}" on 3D avatar.`;
            showTemporaryNotice(notice, 4200);
          }
        }}
        onSaveProductPreviewToWardrobe={handleSaveProductToWardrobe}
        onClearProductPreview={() => setLastProductPreview(null)}
        onTryOnWardrobeItem={handleTryOnWardrobeItem}
        onDeleteWardrobeItem={onDeleteWardrobeItem}
      />

      {/* 1. Clothes | کپڑے */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-zinc-900/45 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
        <button
          type="button"
          onClick={() => toggleWardrobeSection('clothes')}
          aria-expanded={openWardrobeSection === 'clothes'}
          className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors duration-200 cursor-pointer ${
            openWardrobeSection === 'clothes'
              ? 'bg-white/[0.04] text-[#FAF6F0] border-b border-white/[0.08]'
              : 'text-[#FAF6F0]/88 hover:bg-white/[0.05]'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Shirt size={15} className="text-[#DEC07A] shrink-0" />
            <span className="text-[13px] font-semibold truncate">Clothes | کپڑے</span>
          </span>
          <span className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-medium tabular-nums text-[#B8B2A8]">
              {clothesCount}
            </span>
            {openWardrobeSection === 'clothes' ? (
              <ChevronDown size={15} className="text-[#DEC07A]" />
            ) : (
              <ChevronRight size={15} className="text-[#B8B2A8]" />
            )}
          </span>
        </button>

        {openWardrobeSection === 'clothes' && (
          <div className="space-y-4 p-3">
            {wardrobeClothesGroups.map((group) => (
              <div key={group.groupName} className="space-y-1.5">
                <h3 className="px-1 text-[11px] font-semibold tracking-wider text-[#B8B2A8]/90 uppercase">
                  {group.groupName}
                </h3>
                <div className="space-y-1.5">
                  {group.items.map(({ def, label, subtitle }) => {
                    const isSelected = activeGarment.id === def.id;
                    return (
                      <button
                        key={def.id}
                        type="button"
                        onClick={() => handleSelectGarment(def)}
                        className={`w-full rounded-xl border px-3 py-2.5 text-left transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 cursor-pointer ${
                          isSelected
                            ? 'border-[#DEC07A]/60 bg-[#DEC07A]/[0.14] text-[#FAF6F0] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_8px_20px_-12px_rgba(222,192,122,0.55)]'
                            : 'border-white/[0.07] bg-white/[0.025] text-[#FAF6F0]/90 hover:border-white/[0.18] hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-semibold tracking-wide truncate">{label}</span>
                          <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider ${
                            isSelected
                              ? 'bg-[#DEC07A]/25 text-[#EFE0B4]'
                              : 'bg-white/[0.06] text-[#B8B2A8]'
                          }`}>
                            {def.slot}
                          </span>
                        </div>
                        <p dir="rtl" className="mt-1 text-right text-[11.5px] leading-snug text-[#B8B2A8] line-clamp-1">
                          {subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. Shoes | جوتے */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-zinc-900/45 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
        <button
          type="button"
          onClick={() => toggleWardrobeSection('shoes')}
          aria-expanded={openWardrobeSection === 'shoes'}
          className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors duration-200 cursor-pointer ${
            openWardrobeSection === 'shoes'
              ? 'bg-white/[0.04] text-[#FAF6F0] border-b border-white/[0.08]'
              : 'text-[#FAF6F0]/88 hover:bg-white/[0.05]'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Footprints size={15} className="text-[#DEC07A] shrink-0" />
            <span className="text-[13px] font-semibold truncate">Shoes | جوتے</span>
          </span>
          <span className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-medium tabular-nums text-[#B8B2A8]">
              {wardrobeShoes.length}
            </span>
            {openWardrobeSection === 'shoes' ? (
              <ChevronDown size={15} className="text-[#DEC07A]" />
            ) : (
              <ChevronRight size={15} className="text-[#B8B2A8]" />
            )}
          </span>
        </button>

        {openWardrobeSection === 'shoes' && (
          <div className="space-y-1.5 p-3">
            {wardrobeShoes.map((shoe) => {
              const isSelected = activeShoeOption.id === shoe.id;
              return (
                <button
                  key={shoe.id}
                  type="button"
                  onClick={() => handleSelectFootwear(shoe)}
                  className={`w-full rounded-xl border px-3 py-2.5 text-left transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 cursor-pointer ${
                    isSelected
                      ? 'border-[#DEC07A]/60 bg-[#DEC07A]/[0.14] text-[#FAF6F0] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_8px_20px_-12px_rgba(222,192,122,0.55)]'
                      : 'border-white/[0.07] bg-white/[0.025] text-[#FAF6F0]/90 hover:border-white/[0.18] hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold tracking-wide truncate">{shoe.label}</span>
                    <span
                      className={`h-3.5 w-3.5 shrink-0 rounded-full border ${
                        isSelected ? 'border-[#FAF6F0] ring-2 ring-[#DEC07A]/65' : 'border-white/30'
                      }`}
                      style={{ backgroundColor: isSelected ? shoeColor : shoe.defaultColor }}
                    />
                  </div>
                  <p dir="rtl" className="mt-1 text-right text-[11.5px] leading-snug text-[#B8B2A8] line-clamp-1">
                    {shoe.description}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Accessories | لوازمات */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-zinc-900/45 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
        <button
          type="button"
          onClick={() => toggleWardrobeSection('accessories')}
          aria-expanded={openWardrobeSection === 'accessories'}
          className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors duration-200 cursor-pointer ${
            openWardrobeSection === 'accessories'
              ? 'bg-white/[0.04] text-[#FAF6F0] border-b border-white/[0.08]'
              : 'text-[#FAF6F0]/88 hover:bg-white/[0.05]'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Gem size={15} className="text-[#DEC07A] shrink-0" />
            <span className="text-[13px] font-semibold truncate">Accessories | لوازمات</span>
          </span>
          <span className="flex items-center gap-2 shrink-0">
            {selectedAccessoryIds.length > 0 && (
              <span className="rounded-full bg-[#DEC07A]/20 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#EFE0B4]">
                {selectedAccessoryIds.length} on
              </span>
            )}
            <span className="text-xs font-medium tabular-nums text-[#B8B2A8]">
              {accessoriesCount}
            </span>
            {openWardrobeSection === 'accessories' ? (
              <ChevronDown size={15} className="text-[#DEC07A]" />
            ) : (
              <ChevronRight size={15} className="text-[#B8B2A8]" />
            )}
          </span>
        </button>

        {openWardrobeSection === 'accessories' && (
          <div className="space-y-1.5 p-3">
            {wardrobeAccessories.map((acc) => {
              const isNone = acc.id === 'none';
              const isSelected = isNone
                ? selectedAccessoryIds.length === 0
                : selectedAccessoryIds.includes(acc.id);
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => {
                    if (isNone) {
                      setSelectedAccessoryIds([]);
                      return;
                    }
                    setOutfitMode('modular');
                    setSelectedAccessoryIds((prev) =>
                      prev.includes(acc.id)
                        ? prev.filter((id) => id !== acc.id)
                        : [...prev, acc.id]
                    );
                  }}
                  className={`w-full rounded-xl border px-3 py-2.5 text-left transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 cursor-pointer ${
                    isSelected
                      ? 'border-[#DEC07A]/60 bg-[#DEC07A]/[0.14] text-[#FAF6F0] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_8px_20px_-12px_rgba(222,192,122,0.55)]'
                      : 'border-white/[0.07] bg-white/[0.025] text-[#FAF6F0]/90 hover:border-white/[0.18] hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold tracking-wide truncate">{acc.label}</span>
                    {!isNone && isSelected && (
                      <span className="shrink-0 rounded-full bg-gradient-to-b from-[#EFE0B4] to-[#C29945] px-1.5 py-0.5 text-[9.5px] font-bold text-[#0B0C10]">
                        ON
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11.5px] text-[#B8B2A8] line-clamp-1">
                    {acc.description}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 h-[100dvh] w-full z-50 flex flex-col bg-[#0d0f14] text-[#FAF6F0] overflow-hidden">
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
      <header className="shrink-0 border-b border-white/[0.09] bg-zinc-900/45 backdrop-blur-2xl px-3.5 lg:px-5 py-2 lg:py-2.5 z-30 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_12px_34px_-20px_rgba(0,0,0,0.75)]">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
          {/* Row 1 on Mobile / Left on Desktop: Studio Branding + Mobile Close */}
          <div className="flex w-full lg:w-auto items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 lg:h-9 lg:w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.10] bg-white/[0.05] text-[#EFE0B4] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                <Sparkles size={15} className="lg:w-[16px] lg:h-[16px]" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold tracking-tight text-[#FAF6F0] whitespace-nowrap truncate">
                  <span className="lg:hidden">3D Look View</span>
                  <span className="hidden lg:inline">3D Look View &amp; Dress Studio</span>
                </h2>
                <p dir="rtl" className="hidden lg:block text-xs text-[#B8B2A8] whitespace-nowrap leading-snug">
                  تھری ڈی میں کپڑے چیک کریں
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex lg:hidden h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/[0.10] bg-white/[0.05] text-[#FAF6F0] hover:border-white/[0.24] hover:bg-white/[0.10] transition-all duration-200 cursor-pointer"
              aria-label="Close Studio"
              title="Close 3D Studio"
            >
              <X size={16} />
            </button>
          </div>

          {/* Row 2 on Mobile / Unwrapped via lg:contents on Desktop */}
          <div className="flex w-full lg:w-auto items-center justify-between gap-2 lg:contents">
            {/* Center: Male | Female Segmented Glass Switcher */}
            <div className="lg:order-2 flex items-center justify-center shrink-0">
              <AvatarSelector gender={avatarGender} onChange={handleGenderChange} />
            </div>

            {/* Right: Grouped Secondary Ghost Controls + Primary Gold CTA + Circular Close */}
            <div className="lg:order-3 flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  disabled={isAnalyzingPhoto}
                  className="flex h-[32px] lg:h-[36px] items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.04] backdrop-blur-xl px-3 lg:px-3.5 text-xs font-semibold text-[#FAF6F0]/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:border-white/[0.22] hover:bg-white/[0.09] hover:text-[#FAF6F0] disabled:opacity-60 transition-all duration-200 cursor-pointer whitespace-nowrap"
                  title="Convert uploaded clothing photo into fitted 3D garment"
                >
                  <Upload size={14} className="text-[#DEC07A] shrink-0" />
                  <span className="lg:hidden">{isAnalyzingPhoto ? '3D...' : 'Upload'}</span>
                  <span className="hidden lg:inline">{isAnalyzingPhoto ? 'Converting...' : 'Upload Photo'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => glbInputRef.current?.click()}
                  className="hidden lg:flex h-[36px] items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.04] backdrop-blur-xl px-3.5 text-xs font-semibold text-[#FAF6F0]/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:border-white/[0.22] hover:bg-white/[0.09] hover:text-[#FAF6F0] transition-all duration-200 cursor-pointer whitespace-nowrap"
                  title="Import optional custom .GLB / .GLTF 3D garment model"
                >
                  <FolderUp size={14} className="text-[#DEC07A]" />
                  <span>Import GLB</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleSaveOutfit}
                disabled={isSaving}
                className="atelier-cta-sheen flex h-[32px] lg:h-[36px] items-center gap-1.5 rounded-full bg-gradient-to-b from-[#EFE0B4] via-[#DEC07A] to-[#C29945] px-4 text-xs font-bold tracking-wide text-[#0B0C10] hover:brightness-105 disabled:opacity-50 transition-all duration-200 cursor-pointer whitespace-nowrap shadow-[0_6px_22px_-4px_rgba(222,192,122,0.55),inset_0_1px_0_rgba(255,255,255,0.55)] hover:shadow-[0_10px_28px_-4px_rgba(222,192,122,0.68)] active:scale-95"
              >
                {saveSuccess ? <Check size={14} /> : <Save size={14} />}
                <span className="lg:hidden">{saveSuccess ? 'Saved' : isSaving ? 'Saving...' : 'Save'}</span>
                <span className="hidden lg:inline">{saveSuccess ? 'Saved' : isSaving ? 'Saving...' : 'Save Outfit'}</span>
              </button>

              <span aria-hidden="true" className="hidden lg:block h-5 w-px bg-white/[0.10]" />

              <button
                type="button"
                onClick={onClose}
                className="hidden lg:flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-full border border-white/[0.10] bg-white/[0.05] text-[#FAF6F0]/88 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] hover:border-white/[0.24] hover:bg-white/[0.12] hover:text-[#FAF6F0] transition-all duration-200 cursor-pointer"
                aria-label="Close Studio"
                title="Close 3D Studio"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* MAIN STUDIO WORKSPACE (COLLAPSIBLE SIDE PANELS | CENTER 3D VIEWPORT) */}
      <div className="relative flex flex-1 flex-row min-h-0 overflow-hidden">
        {/* 2. LEFT PANEL (Men's / Women's Wardrobe) */}
        <div
          className={`hidden md:flex flex-col shrink-0 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] overflow-hidden bg-zinc-900/45 backdrop-blur-2xl border-r border-white/[0.09] shadow-[inset_-1px_0_0_rgba(255,255,255,0.06)] ${
            isWardrobeOpen ? 'w-[232px] xl:w-[276px]' : 'w-0 border-r-0'
          }`}
        >
          <aside className="relative flex h-full w-[232px] xl:w-[276px] shrink-0 flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3 shrink-0">
              <span className="flex items-center gap-2 text-[13px] font-semibold tracking-wide text-[#FAF6F0] truncate">
                <Shirt size={15} className="text-[#DEC07A] shrink-0" />
                <span className="truncate">{avatarGender === 'male' ? 'Men’s Wardrobe' : 'Women’s Wardrobe'}</span>
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium tabular-nums text-[#B8B2A8] shrink-0 whitespace-nowrap">
                  {clothesCount + wardrobeShoes.length + wardrobeAccessories.length} items
                </span>
                <button
                  type="button"
                  onClick={() => setIsWardrobeOpen(false)}
                  className="flex h-6 w-6 items-center justify-center rounded-full border border-white/[0.10] bg-white/[0.05] text-[#FAF6F0]/85 hover:text-[#FAF6F0] hover:bg-white/[0.12] transition cursor-pointer"
                  title="Hide Wardrobe Panel"
                >
                  <ChevronLeft size={14} />
                </button>
              </div>
            </div>
            <div className="studio-scroll flex-1 min-h-0 w-full overflow-y-auto p-3 xl:p-3.5">{catalogListContent}</div>
          </aside>
        </div>

        {/* Mobile Wardrobe Drawer (< 768px) */}
        {isWardrobeOpen && (
          <div className="md:hidden absolute inset-y-0 left-0 z-40 w-[280px] max-w-[82vw] bg-zinc-900/80 backdrop-blur-2xl border-r border-white/[0.10] shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3 shrink-0">
              <span className="flex items-center gap-2 text-[13px] font-semibold text-[#FAF6F0] truncate">
                <Shirt size={15} className="text-[#DEC07A] shrink-0" />
                <span className="truncate">{avatarGender === 'male' ? 'Men’s Wardrobe' : 'Women’s Wardrobe'}</span>
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium tabular-nums text-[#B8B2A8] shrink-0">
                  {clothesCount + wardrobeShoes.length + wardrobeAccessories.length} items
                </span>
                <button
                  type="button"
                  onClick={() => setIsWardrobeOpen(false)}
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.10] bg-white/[0.05] text-[#FAF6F0] hover:bg-white/[0.12] transition cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>
            </div>
            <div className="studio-scroll flex-1 min-h-0 w-full overflow-y-auto p-3.5">{catalogListContent}</div>
          </div>
        )}

        {/* 3. CENTER PANEL (3D WebGL Viewport) */}
        <main className="relative flex-1 min-w-0 flex flex-col bg-[#0d0f14]">
          {/* Floating Toggle Pills when panels are closed */}
          {!isWardrobeOpen && (
            <div className="absolute top-3 left-3 z-30">
              <button
                type="button"
                onClick={() => setIsWardrobeOpen(true)}
                className="flex items-center gap-1.5 rounded-full border border-white/[0.11] bg-zinc-900/50 px-3.5 py-1.5 text-xs font-semibold text-[#FAF6F0] shadow-[0_12px_28px_-12px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.08)] hover:border-[#DEC07A]/50 hover:bg-zinc-900/70 transition-all duration-200 cursor-pointer backdrop-blur-2xl"
              >
                <span>Wardrobe</span>
                <ChevronRight size={14} className="text-[#DEC07A]" />
              </button>
            </div>
          )}

          {!isAtelierOpen && (
            <div className="absolute top-3 right-3 z-30">
              <button
                type="button"
                onClick={() => setIsAtelierOpen(true)}
                className="flex items-center gap-1.5 rounded-full border border-white/[0.11] bg-zinc-900/50 px-3.5 py-1.5 text-xs font-semibold text-[#FAF6F0] shadow-[0_12px_28px_-12px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.08)] hover:border-[#DEC07A]/50 hover:bg-zinc-900/70 transition-all duration-200 cursor-pointer backdrop-blur-2xl"
              >
                <ChevronLeft size={14} className="text-[#DEC07A]" />
                <span>Customize</span>
              </button>
            </div>
          )}

          {/* Active Look Badge (Compact Top-Left) */}
          <div className="pointer-events-none absolute top-14 left-3 right-3 md:top-3 md:left-3 md:right-3 z-20 flex flex-col items-start gap-1.5">
            <div className="pointer-events-auto inline-flex max-w-full items-center gap-2 rounded-full border border-white/[0.10] bg-zinc-900/45 backdrop-blur-2xl px-3.5 py-1.5 text-xs shadow-[0_12px_30px_-14px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.08)]">
              <span className="font-semibold text-[#EFE0B4] capitalize shrink-0">{avatarGender}</span>
              <span aria-hidden="true" className="text-white/30 shrink-0">&middot;</span>
              <span className="font-semibold text-[#FAF6F0] truncate">
                {customGlbAsset
                  ? 'Custom GLB Model'
                  : autoGlbAsset
                  ? outfitMode === 'modular'
                    ? activeGarment.name
                    : avatarGender === 'male'
                    ? '3D Male Model (.glb)'
                    : '3D Female Model (.glb)'
                  : isGlbLoading
                  ? 'Loading Model...'
                  : 'GLB Model Missing'}
              </span>
              <span aria-hidden="true" className="text-white/30 shrink-0">&middot;</span>
              <span className="font-mono tabular-nums text-[#B8B2A8] shrink-0">{size}</span>
            </div>

            {uploadedPhotoUrl && (
              <div className="pointer-events-auto inline-flex items-center gap-2 rounded-xl border border-[#D6B36A]/25 bg-[#141518]/80 backdrop-blur-xl px-2.5 py-1 text-xs shadow-lg">
                <img
                  src={uploadedPhotoUrl}
                  alt="Extracted textile swatch"
                  className="h-5 w-5 rounded object-cover border border-[#D6B36A]/35"
                />
                <button
                  type="button"
                  onClick={() => setUsePhotoTexture((p) => !p)}
                  className="font-semibold text-[#FAF6F0] hover:text-[#DFC07A] cursor-pointer"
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
                  className="text-[#A8A39B] hover:text-[#FAF6F0] cursor-pointer"
                  title="Clear extracted textile swatch"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            )}

            {customGlbAsset && (
              <div className="pointer-events-auto inline-flex items-center gap-2 rounded-xl border border-[#D6B36A]/35 bg-[#141518]/82 backdrop-blur-xl px-2.5 py-1 text-xs text-[#FAF6F0]">
                <span>Custom GLB Loaded</span>
                <button
                  type="button"
                  onClick={() => {
                    customGlbAsset.dispose();
                    setCustomGlbAsset(null);
                    setLoaderStatus(autoGlbRef.current ? 'loaded' : 'unavailable');
                  }}
                  className="text-[#DFC07A] hover:text-[#FAF6F0] cursor-pointer"
                >
                  Revert
                </button>
              </div>
            )}

            {studioNotice && (
              <div className="pointer-events-auto max-w-xs rounded-xl border border-[#D6B36A]/35 bg-[#141518]/88 backdrop-blur-xl px-3 py-1.5 text-xs text-[#FAF6F0] shadow-xl">
                {studioNotice}
              </div>
            )}
          </div>

          {/* 3D Canvas */}
          <div className="absolute inset-0 h-full w-full">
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
              footwearStyle={footwearStyle}
              shoeColor={shoeColor}
              accessoryColor={accessoryColor}
              selectedAccessories={selectedAccessoryIds}
              size={size}
              fit={fit}
              photoTextureUrl={uploadedPhotoUrl}
              usePhotoTexture={usePhotoTexture}
              customGlbAsset={customGlbAsset || autoGlbAsset}
              outfitMode={outfitMode}
              hairColor={hairColor}
              skinToneTint={skinToneTint}
              skinToneHex={skinToneHex}
              expression={expression}
              faceTwinState={faceTwinState}
              productOverrides={productOverrides}
              patternType={patternType}
              onFacePreviewReady={(previewDataUrl, sampledSkinHex) => {
                setFaceTwinState((prev) => ({ ...prev, previewDataUrl }));
                if (faceTwinState.matchSkinToneToFace && sampledSkinHex && !skinToneHex) {
                  setSkinToneHex(sampledSkinHex);
                }
              }}
              isModelLoading={isGlbLoading}
              loadingLabel={glbLoadingLabel}
              modelError={customGlbAsset ? null : glbLoadError}
              expectedModelPath={MODEL_PATHS[avatarGender]}
              cameraPreset={cameraPreset}
              presetSequence={presetSequence}
              isWalking={isWalking}
              isAutoSpin={isAutoSpin}
            />
          </div>

          {/* Floating AI Command Bar + Camera Controls Bottom Center */}
          <div className="pointer-events-none absolute inset-x-0 bottom-2 lg:bottom-3 z-20 flex flex-col items-center gap-1.5 px-1.5 lg:px-2">
            <StudioPromptBar
              isRunning={isRunningCommand}
              reply={commandReply}
              onDismissReply={() => setCommandReply(null)}
              onSubmitPrompt={handleRunStudioCommand}
              onOpenVoice={onOpenLiveVoice}
            />
            <div className="pointer-events-auto flex w-full justify-center">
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
                  setSelectedAccessoryIds([]);
                  viewerRef.current?.resetCameraAndPose();
                }}
              />
            </div>
          </div>
        </main>

        {/* 4. RIGHT PANEL (Atelier Customize) */}
        <div
          className={`hidden md:flex flex-col shrink-0 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] overflow-hidden bg-zinc-900/45 backdrop-blur-2xl border-l border-white/[0.09] shadow-[inset_1px_0_0_rgba(255,255,255,0.06)] ${
            isAtelierOpen ? 'w-[252px] xl:w-[296px]' : 'w-0 border-l-0'
          }`}
        >
          <aside className="relative flex h-full w-[252px] xl:w-[296px] shrink-0 flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setIsAtelierOpen(false)}
                  className="flex h-6 w-6 items-center justify-center rounded-full border border-white/[0.10] bg-white/[0.05] text-[#FAF6F0]/85 hover:text-[#FAF6F0] hover:bg-white/[0.12] transition cursor-pointer shrink-0"
                  title="Hide Atelier Panel"
                >
                  <ChevronRight size={14} />
                </button>
                <span className="flex items-center gap-1.5 text-[13px] font-semibold tracking-wide text-[#FAF6F0] truncate">
                  <Sliders size={14} className="text-[#DEC07A] shrink-0" />
                  <span className="truncate">Atelier Customize</span>
                </span>
              </div>
              <span className="text-[11px] font-medium tabular-nums text-[#B8B2A8] capitalize shrink-0 whitespace-nowrap">
                {fit} &middot; {size}
              </span>
            </div>
            <div className="studio-scroll flex-1 min-h-0 w-full overflow-y-auto p-3 xl:p-3.5">
              <FaceTwinControlCard
                faceTwinState={faceTwinState}
                skinToneHex={skinToneHex}
                isAnalyzingFace={isAnalyzingFace}
                faceError={faceError}
                onToggleConsent={(accepted) =>
                  setFaceTwinState((prev) => ({ ...prev, consentAccepted: accepted }))
                }
                onUploadPrimaryFace={handleUploadPrimaryFace}
                onRemoveFaceTwin={handleDeleteFacePhotos}
                onOpenRealFaceTryOn={
                  onOpenPhotoTryOn && faceTwinState.photoDataUrl
                    ? () =>
                        onOpenPhotoTryOn({
                          personImageUrl: faceTwinState.photoDataUrl!,
                          outfitDescription: `${activeGarment.name}${fabric ? `, ${fabric}` : ''}`,
                        })
                    : undefined
                }
                onChangeSkinToneHex={setSkinToneHex}
              />
              <ProductColorDesigner
                patternType={patternType}
                selectedAccessoryIds={selectedAccessoryIds}
                overrides={productOverrides}
                shoeColor={shoeColor}
                onChangePattern={(p) => {
                  setOutfitMode('modular');
                  setPatternType(p);
                }}
                onChangeOverride={(patch) => {
                  setOutfitMode('modular');
                  setProductOverrides((prev) => ({ ...prev, ...patch }));
                }}
                onSaveVariant={() => void handleSaveOutfit()}
              />
              <OutfitCustomizer
                fabric={fabric}
                onChangeFabric={handleChangeFabricModular}
                upperColor={upperColor}
                lowerColor={lowerColor}
                shoeColor={shoeColor}
                accessoryColor={accessoryColor}
                mannequinToneHex={mannequinToneHex}
                hasSeparateBottom={hasSeparateBottom}
                onChangeUpperColor={handleChangeUpperColorModular}
                onChangeLowerColor={handleChangeLowerColorModular}
                onChangeShoeColor={handleChangeShoeColorModular}
                onChangeAccessoryColor={handleChangeAccessoryColorModular}
                onChangeMannequinTone={setMannequinToneHex}
                onResetColors={handleResetColors}
                outfitMode={outfitMode}
                onChangeOutfitMode={setOutfitMode}
                hairColor={hairColor}
                onChangeHairColor={setHairColor}
                skinToneTint={skinToneTint}
                onChangeSkinToneTint={setSkinToneTint}
                expression={expression}
                onChangeExpression={setExpression}
                savedLooks={savedOutfits}
                onRestoreLook={handleRestoreLook}
                onDeleteLook={handleDeleteLook}
                size={size}
                onChangeSize={handleSizeChange}
                fit={fit}
                onChangeFit={setFit}
                measurements={measurements}
                onChangeMeasurement={(k, v) =>
                  setMeasurements((prev) => ({ ...prev, [k]: v }))
                }
                onResetMeasurements={() => {
                  setSize('M');
                  setMeasurements({ ...DEFAULT_MEASUREMENTS[avatarGender] });
                }}
              />
            </div>
          </aside>
        </div>

        {/* Mobile Atelier Drawer (< 768px) */}
        {isAtelierOpen && (
          <div className="md:hidden absolute inset-y-0 right-0 z-40 w-[280px] max-w-[82vw] bg-zinc-900/80 backdrop-blur-2xl border-l border-white/[0.10] shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3 shrink-0">
              <span className="flex items-center gap-2 text-[13px] font-semibold text-[#FAF6F0] truncate">
                <Sliders size={14} className="text-[#DEC07A] shrink-0" />
                <span className="truncate">Atelier Customize</span>
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium tabular-nums text-[#B8B2A8] capitalize whitespace-nowrap">
                  {fit} &middot; {size}
                </span>
                <button
                  type="button"
                  onClick={() => setIsAtelierOpen(false)}
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.10] bg-white/[0.05] text-[#FAF6F0] hover:bg-white/[0.12] transition cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>
            </div>
            <div className="studio-scroll flex-1 min-h-0 w-full overflow-y-auto p-3.5">
              <FaceTwinControlCard
                faceTwinState={faceTwinState}
                skinToneHex={skinToneHex}
                isAnalyzingFace={isAnalyzingFace}
                faceError={faceError}
                onToggleConsent={(accepted) =>
                  setFaceTwinState((prev) => ({ ...prev, consentAccepted: accepted }))
                }
                onUploadPrimaryFace={handleUploadPrimaryFace}
                onRemoveFaceTwin={handleDeleteFacePhotos}
                onOpenRealFaceTryOn={
                  onOpenPhotoTryOn && faceTwinState.photoDataUrl
                    ? () =>
                        onOpenPhotoTryOn({
                          personImageUrl: faceTwinState.photoDataUrl!,
                          outfitDescription: `${activeGarment.name}${fabric ? `, ${fabric}` : ''}`,
                        })
                    : undefined
                }
                onChangeSkinToneHex={setSkinToneHex}
              />
              <ProductColorDesigner
                patternType={patternType}
                selectedAccessoryIds={selectedAccessoryIds}
                overrides={productOverrides}
                shoeColor={shoeColor}
                onChangePattern={(p) => {
                  setOutfitMode('modular');
                  setPatternType(p);
                }}
                onChangeOverride={(patch) => {
                  setOutfitMode('modular');
                  setProductOverrides((prev) => ({ ...prev, ...patch }));
                }}
                onSaveVariant={() => void handleSaveOutfit()}
              />
              <OutfitCustomizer
                fabric={fabric}
                onChangeFabric={handleChangeFabricModular}
                upperColor={upperColor}
                lowerColor={lowerColor}
                shoeColor={shoeColor}
                accessoryColor={accessoryColor}
                mannequinToneHex={mannequinToneHex}
                hasSeparateBottom={hasSeparateBottom}
                onChangeUpperColor={handleChangeUpperColorModular}
                onChangeLowerColor={handleChangeLowerColorModular}
                onChangeShoeColor={handleChangeShoeColorModular}
                onChangeAccessoryColor={handleChangeAccessoryColorModular}
                onChangeMannequinTone={setMannequinToneHex}
                onResetColors={handleResetColors}
                outfitMode={outfitMode}
                onChangeOutfitMode={setOutfitMode}
                hairColor={hairColor}
                onChangeHairColor={setHairColor}
                skinToneTint={skinToneTint}
                onChangeSkinToneTint={setSkinToneTint}
                expression={expression}
                onChangeExpression={setExpression}
                savedLooks={savedOutfits}
                onRestoreLook={handleRestoreLook}
                onDeleteLook={handleDeleteLook}
                size={size}
                onChangeSize={handleSizeChange}
                fit={fit}
                onChangeFit={setFit}
                measurements={measurements}
                onChangeMeasurement={(k, v) =>
                  setMeasurements((prev) => ({ ...prev, [k]: v }))
                }
                onResetMeasurements={() => {
                  setSize('M');
                  setMeasurements({ ...DEFAULT_MEASUREMENTS[avatarGender] });
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* 5. BOTTOM SPECIFICATION & SUMMARY BAR */}
      <footer className="shrink-0 border-t border-white/[0.09] bg-zinc-900/45 backdrop-blur-2xl px-3.5 sm:px-5 py-2 z-20 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-nowrap items-center gap-2 overflow-x-auto no-scrollbar text-xs sm:text-[12.5px] text-[#B8B2A8] min-w-0 whitespace-nowrap">
            <span className="font-semibold text-[#FAF6F0] shrink-0">
              {activeGarment.name}
              {activeGarment.slot === 'top' && activeBottom ? ` + ${activeBottom.name}` : ''}
            </span>
            <span aria-hidden="true" className="text-white/25 shrink-0">&middot;</span>
            <span className="shrink-0">
              <strong className="font-medium text-[#FAF6F0]">{fabricSpec.label}</strong>{' '}
              <span dir="rtl" className="text-[#B8B2A8]">
                ({fabricSpec.urduNote})
              </span>
            </span>
            <span aria-hidden="true" className="hidden md:inline text-white/25 shrink-0">&middot;</span>
            <span className="hidden md:inline shrink-0">
              <strong className="font-medium text-[#FAF6F0]">{activeFootwear.name}</strong>
            </span>
            <span aria-hidden="true" className="hidden md:inline text-white/25 shrink-0">&middot;</span>
            <span className="hidden md:inline shrink-0 capitalize">
              <strong className="font-medium text-[#FAF6F0]">{fit}</strong> {size}
            </span>
            <span aria-hidden="true" className="hidden lg:inline text-white/25 shrink-0">&middot;</span>
            <span className="hidden lg:inline-flex items-center gap-2 tabular-nums shrink-0">
              <span>H <strong className="font-semibold text-[#FAF6F0]">{heightIn}&quot;</strong></span>
              <span aria-hidden="true" className="text-white/25">&middot;</span>
              <span>W <strong className="font-semibold text-[#FAF6F0]">{weightKg} kg</strong></span>
              <span aria-hidden="true" className="text-white/25">&middot;</span>
              <span>Shoulder <strong className="font-semibold text-[#FAF6F0]">{formatInLabel(shoulderIn)}</strong></span>
              <span aria-hidden="true" className="text-white/25">&middot;</span>
              <span>Waist <strong className="font-semibold text-[#FAF6F0]">{formatInLabel(waistIn)}</strong></span>
              <span aria-hidden="true" className="text-white/25">&middot;</span>
              <span>Hip <strong className="font-semibold text-[#FAF6F0]">{formatInLabel(hipIn)}</strong></span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsBottomExpanded((b) => !b)}
            className="flex shrink-0 h-[30px] items-center gap-1.5 rounded-full border border-white/[0.11] bg-white/[0.05] px-3.5 text-xs font-semibold text-[#FAF6F0] hover:border-[#DEC07A]/50 hover:bg-white/[0.10] transition-all duration-200 cursor-pointer whitespace-nowrap shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
          >
            <span>{isBottomExpanded ? 'Hide Specs' : 'Full Specs'}</span>
            {isBottomExpanded ? <ChevronDown size={13} className="text-[#DEC07A]" /> : <ChevronUp size={13} className="text-[#DEC07A]" />}
          </button>
        </div>

        {isBottomExpanded && (
          <div className="mt-2.5 max-h-[34dvh] sm:max-h-[38dvh] overflow-y-auto studio-scroll overscroll-contain grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 border-t border-white/[0.08] pt-3">
            <div className="rounded-2xl border border-white/[0.09] bg-white/[0.035] backdrop-blur-xl p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-[#FAF6F0]">
                <Layers size={14} className="text-[#DEC07A]" />
                <span>Fabric | کپڑا</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#B8B2A8]">
                {fabricSpec.label}{' '}
                <span dir="rtl" className="inline-block whitespace-nowrap">
                  ({fabricSpec.urduNote})
                </span>
                . {fabricSpec.finish} with {fabricSpec.drape.toLowerCase()}.
              </p>
            </div>

            <div className="rounded-2xl border border-white/[0.09] bg-white/[0.035] backdrop-blur-xl p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-[#FAF6F0]">
                <Palette size={14} className="text-[#DEC07A]" />
                <span>Colorway | رنگ</span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {COLOR_PRESETS.slice(0, 8).map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => setUpperColor(c.hex)}
                    title={c.name}
                    style={{ backgroundColor: c.hex }}
                    className={`h-5 w-5 rounded-full border transition cursor-pointer ${
                      upperColor.toLowerCase() === c.hex.toLowerCase()
                        ? 'border-[#FAF6F0] ring-2 ring-[#DEC07A] ring-offset-1 ring-offset-[#15171d]'
                        : 'border-white/30 hover:scale-110'
                    }`}
                  />
                ))}
                <span className="ml-1 font-mono tabular-nums text-xs uppercase text-[#B8B2A8]">{upperColor}</span>
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.09] bg-white/[0.035] backdrop-blur-xl p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-[#FAF6F0]">
                <Scissors size={14} className="text-[#DEC07A]" />
                <span>Outfit Details | تفصیل</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#B8B2A8] line-clamp-2">{activeGarment.description}</p>
            </div>

            <div className="rounded-2xl border border-white/[0.09] bg-white/[0.035] backdrop-blur-xl p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-[#FAF6F0]">
                <Shirt size={14} className="text-[#DEC07A]" />
                <span>Summary | خلاصہ</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed tabular-nums text-[#B8B2A8]">
                {avatarGender === 'male' ? 'Male' : 'Female'} Avatar ({heightIn}&quot; &middot; {weightKg} kg &middot; Shoulder{' '}
                {formatInLabel(shoulderIn)} &middot; Waist {formatInLabel(waistIn)} &middot; Hip{' '}
                {formatInLabel(hipIn)}) &middot; {size} {fit} fit.
              </p>
            </div>
          </div>
        )}
      </footer>
    </div>
  );
};
