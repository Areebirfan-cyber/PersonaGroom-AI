import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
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
import { OutfitCustomizer } from './OutfitCustomizer';
import { GarmentLoader, GarmentLoaderStatus, LoadedGLBAsset } from './garmentLoader';
import { analyzeUploadedGarmentImage } from './garmentAnalyzer';
import { resolveFootwearStyleForOutfit } from './clothingBuilder';

interface FashionStudioProps {
  initialGender: Gender | null;
  stylePreference: StylePreference | null;
  activeColorHex?: string;
  secondaryColorHex?: string;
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
  const [selectedAccessoryId, setSelectedAccessoryId] = useState<string>('none');
  const [openWardrobeSection, setOpenWardrobeSection] = useState<
    'clothes' | 'shoes' | 'accessories' | null
  >('clothes');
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

  // Bottom spec panel expand state
  const [isBottomExpanded, setIsBottomExpanded] = useState<boolean>(false);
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
    setSelectedAccessoryId('none');
  }, [initialGender, stylePreference, activeColorHex, secondaryColorHex, lookTitle, garmentHint, fabricHint]);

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
              id: 'male-watch',
              label: 'Classic Wristwatch',
              description: 'کلائی کی گھڑی',
            },
            {
              id: 'male-tie-pocket-square',
              label: 'Silk Tie & Pocket Square',
              description: 'ٹائی اور پاکٹ رومال',
            },
            {
              id: 'male-belt',
              label: 'Leather Belt',
              description: 'چمڑے کی بیلٹ',
            },
            {
              id: 'male-aviator-sunglasses',
              label: 'Aviator Sunglasses',
              description: 'دھوپ کا چشمہ',
            },
            {
              id: 'male-pakol',
              label: 'Chitrali Pakol Cap',
              description: 'چترالی ٹوپی',
            },
            {
              id: 'male-turban-kulla',
              label: 'Wedding Turban / Kulla',
              description: 'شادی کا کلا / پگڑی',
            },
            {
              id: 'none',
              label: 'None | کوئی نہیں',
              description: 'بغیر لوازمات',
            },
          ]
        : [
            {
              id: 'female-chiffon-dupatta',
              label: 'Draped Chiffon Dupatta',
              description: 'شفون دوپٹہ',
            },
            {
              id: 'female-banarasi-dupatta',
              label: 'Bridal / Banarasi Dupatta',
              description: 'بنارسی دوپٹہ',
            },
            {
              id: 'female-jhumka-set',
              label: 'Necklace & Jhumka Set',
              description: 'ہار اور جھمکے',
            },
            {
              id: 'female-bangles',
              label: 'Gold / Glass Bangles',
              description: 'سونے / کانچ کی چوڑیاں',
            },
            {
              id: 'female-clutch',
              label: 'Evening Clutch Bag',
              description: 'پارٹی کلچ بیگ',
            },
            {
              id: 'female-cat-eye-sunglasses',
              label: 'Cat-Eye Sunglasses',
              description: 'فیشن چشمہ',
            },
            {
              id: 'none',
              label: 'None | کوئی نہیں',
              description: 'بغیر لوازمات',
            },
          ],
    [avatarGender]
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
      setLoaderStatus('procedural');
    }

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
    setSelectedAccessoryId('none');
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
          note: lookTitle || 'Saved from 3D Look View & Dress Studio',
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
        shoulderCm: inchesToCm(preset.shoulderIn),
        waistCm: inchesToCm(preset.waistIn),
        hipCm: inchesToCm(preset.hipIn),
      }));
    }
  };

  const heightIn = Math.round(cmToInches(measurements.heightCm, 1));
  const shoulderIn = cmToInches(measurements.shoulderCm, 0.5);
  const waistIn = cmToInches(measurements.waistCm, 0.5);
  const hipIn = cmToInches(measurements.hipCm, 0.5);
  const formatInLabel = (v: number) => (Number.isInteger(v) ? `${v}"` : `${v.toFixed(1)}"`);

  const toggleWardrobeSection = (section: 'clothes' | 'shoes' | 'accessories') => {
    setOpenWardrobeSection((prev) => (prev === section ? null : section));
  };

  const catalogListContent = (
    <div className="space-y-2.5">
      {/* 1. Clothes | کپڑے */}
      <div className="overflow-hidden rounded-xl border border-zinc-800/90 bg-zinc-900/50">
        <button
          type="button"
          onClick={() => toggleWardrobeSection('clothes')}
          aria-expanded={openWardrobeSection === 'clothes'}
          className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition cursor-pointer ${
            openWardrobeSection === 'clothes'
              ? 'bg-purple-600/15 text-[#F9FAFB] border-b border-zinc-800/80'
              : 'text-zinc-200 hover:bg-zinc-900'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Shirt size={16} className="text-purple-400 shrink-0" />
            <span className="text-sm font-bold truncate">Clothes | کپڑے</span>
          </span>
          <span className="flex items-center gap-1.5 shrink-0">
            <span className="rounded-md bg-zinc-800 px-1.5 py-0.5 text-xs font-semibold text-zinc-300">
              {clothesCount}
            </span>
            {openWardrobeSection === 'clothes' ? (
              <ChevronDown size={15} className="text-zinc-300" />
            ) : (
              <ChevronRight size={15} className="text-zinc-400" />
            )}
          </span>
        </button>

        {openWardrobeSection === 'clothes' && (
          <div className="space-y-3.5 p-2.5">
            {wardrobeClothesGroups.map((group) => (
              <div key={group.groupName} className="space-y-1.5">
                <h3 className="px-1 text-xs font-bold uppercase tracking-wider text-zinc-400">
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
                        className={`w-full rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                          isSelected
                            ? 'border-purple-500 bg-purple-600/20 text-[#F9FAFB] shadow-sm'
                            : 'border-zinc-800/80 bg-zinc-950/60 text-zinc-200 hover:border-zinc-700 hover:bg-zinc-900'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold">{label}</span>
                          <span className="text-xs font-medium uppercase text-zinc-400 shrink-0">
                            {def.slot}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-zinc-400 line-clamp-1">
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
      <div className="overflow-hidden rounded-xl border border-zinc-800/90 bg-zinc-900/50">
        <button
          type="button"
          onClick={() => toggleWardrobeSection('shoes')}
          aria-expanded={openWardrobeSection === 'shoes'}
          className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition cursor-pointer ${
            openWardrobeSection === 'shoes'
              ? 'bg-amber-500/15 text-[#F9FAFB] border-b border-zinc-800/80'
              : 'text-zinc-200 hover:bg-zinc-900'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Footprints size={16} className="text-amber-300 shrink-0" />
            <span className="text-sm font-bold truncate">Shoes | جوتے</span>
          </span>
          <span className="flex items-center gap-1.5 shrink-0">
            <span className="rounded-md bg-zinc-800 px-1.5 py-0.5 text-xs font-semibold text-zinc-300">
              {wardrobeShoes.length}
            </span>
            {openWardrobeSection === 'shoes' ? (
              <ChevronDown size={15} className="text-zinc-300" />
            ) : (
              <ChevronRight size={15} className="text-zinc-400" />
            )}
          </span>
        </button>

        {openWardrobeSection === 'shoes' && (
          <div className="space-y-1.5 p-2.5">
            {wardrobeShoes.map((shoe) => {
              const isSelected = activeShoeOption.id === shoe.id;
              return (
                <button
                  key={shoe.id}
                  type="button"
                  onClick={() => handleSelectFootwear(shoe)}
                  className={`w-full rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                    isSelected
                      ? 'border-amber-400/80 bg-amber-500/15 text-[#F9FAFB] shadow-sm'
                      : 'border-zinc-800/80 bg-zinc-950/60 text-zinc-200 hover:border-zinc-700 hover:bg-zinc-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{shoe.label}</span>
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/30"
                      style={{ backgroundColor: isSelected ? shoeColor : shoe.defaultColor }}
                    />
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-400 line-clamp-1">
                    {shoe.description}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Accessories | لوازمات */}
      <div className="overflow-hidden rounded-xl border border-zinc-800/90 bg-zinc-900/50">
        <button
          type="button"
          onClick={() => toggleWardrobeSection('accessories')}
          aria-expanded={openWardrobeSection === 'accessories'}
          className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition cursor-pointer ${
            openWardrobeSection === 'accessories'
              ? 'bg-emerald-500/15 text-[#F9FAFB] border-b border-zinc-800/80'
              : 'text-zinc-200 hover:bg-zinc-900'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Gem size={16} className="text-emerald-300 shrink-0" />
            <span className="text-sm font-bold truncate">Accessories | لوازمات</span>
          </span>
          <span className="flex items-center gap-1.5 shrink-0">
            <span className="rounded-md bg-zinc-800 px-1.5 py-0.5 text-xs font-semibold text-zinc-300">
              {wardrobeAccessories.length}
            </span>
            {openWardrobeSection === 'accessories' ? (
              <ChevronDown size={15} className="text-zinc-300" />
            ) : (
              <ChevronRight size={15} className="text-zinc-400" />
            )}
          </span>
        </button>

        {openWardrobeSection === 'accessories' && (
          <div className="space-y-1.5 p-2.5">
            {wardrobeAccessories.map((acc) => {
              const isSelected = selectedAccessoryId === acc.id;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => setSelectedAccessoryId(acc.id)}
                  className={`w-full rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                    isSelected
                      ? 'border-emerald-400/80 bg-emerald-500/15 text-[#F9FAFB] shadow-sm'
                      : 'border-zinc-800/80 bg-zinc-950/60 text-zinc-200 hover:border-zinc-700 hover:bg-zinc-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{acc.label}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-400 line-clamp-1">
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
      <header className="shrink-0 border-b border-zinc-800/90 bg-zinc-950/95 px-2.5 sm:px-5 py-2.5 z-30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Left: Studio Branding */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl border border-purple-500/40 bg-purple-600/20 text-purple-300">
              <Sparkles size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold tracking-tight text-[#F9FAFB] whitespace-nowrap truncate">
                3D Look View &amp; Dress Studio | تھری ڈی لُک
              </h2>
              <p className="hidden sm:block text-sm text-zinc-300 whitespace-nowrap">
                Try Outfits in 3D | تھری ڈی میں کپڑے چیک کریں
              </p>
            </div>
          </div>

          {/* Center: Male | Female Avatar Toggle */}
          <div className="order-3 sm:order-2 flex items-center justify-center">
            <AvatarSelector gender={avatarGender} onChange={handleGenderChange} />
          </div>

          {/* Right: Actions */}
          <div className="order-2 sm:order-3 flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              disabled={isAnalyzingPhoto}
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm font-semibold text-zinc-100 hover:border-purple-500/60 hover:bg-zinc-800 disabled:opacity-60 transition cursor-pointer whitespace-nowrap"
              title="Convert uploaded clothing photo into fitted 3D garment"
            >
              <Upload size={15} className="text-purple-400 shrink-0" />
              <span>{isAnalyzingPhoto ? 'Converting 3D...' : 'Upload Photo'}</span>
            </button>

            <button
              type="button"
              onClick={() => glbInputRef.current?.click()}
              className="hidden sm:flex min-h-[38px] items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm font-medium text-zinc-200 hover:border-zinc-600 hover:text-white transition cursor-pointer whitespace-nowrap"
              title="Import optional custom .GLB / .GLTF 3D garment model"
            >
              <FolderUp size={15} className="text-zinc-400" />
              <span>Import GLB</span>
            </button>

            <button
              type="button"
              onClick={handleSaveOutfit}
              disabled={isSaving}
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-sm font-bold text-[#F9FAFB] hover:bg-emerald-500 disabled:opacity-50 transition cursor-pointer whitespace-nowrap shadow-sm"
            >
              {saveSuccess ? <Check size={15} /> : <Save size={15} />}
              <span>{saveSuccess ? 'Saved' : isSaving ? 'Saving...' : 'Save Outfit'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-200 hover:border-rose-500/60 hover:bg-rose-500/20 hover:text-white transition cursor-pointer"
              aria-label="Close Studio"
              title="Close 3D Studio"
            >
              <X size={18} />
            </button>
          </div>
        </div>
      </header>

      {/* MAIN STUDIO WORKSPACE (PERMANENT 3-COLUMN LAYOUT: LEFT WARDROBE | CENTER 3D VIEWPORT | RIGHT CUSTOMIZER) */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* 2. LEFT PANEL (Always-Visible Wardrobe Sidebar) */}
        <aside className="flex w-48 sm:w-56 md:w-64 lg:w-72 xl:w-76 shrink-0 flex-col border-r border-zinc-800/90 bg-zinc-950/90">
          <div className="flex items-center justify-between border-b border-zinc-800/80 px-3 sm:px-4 py-3">
            <span className="flex items-center gap-2 text-sm font-bold text-zinc-100 truncate">
              <Shirt size={16} className="text-purple-400 shrink-0" />
              <span className="truncate">{avatarGender === 'male' ? 'Men’s Wardrobe' : 'Women’s Wardrobe'}</span>
            </span>
            <span className="text-xs sm:text-sm font-medium text-zinc-400 shrink-0">
              {clothesCount + wardrobeShoes.length + wardrobeAccessories.length} items
            </span>
          </div>
          <div className="flex-1 overflow-y-auto p-2.5 sm:p-3">{catalogListContent}</div>
        </aside>

        {/* 3. CENTER PANEL (3D WebGL Viewport) */}
        <main className="relative flex-1 min-w-0 flex flex-col bg-[#0e0f13]">
          {/* Active Look Badge (Compact Top-Left — never touches head or mobile buttons) */}
          <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 z-20 flex flex-col items-start gap-1.5">
            <div className="pointer-events-auto inline-flex max-w-full items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/90 px-3.5 py-1.5 text-sm shadow-lg">
              <span className="font-semibold text-purple-300 capitalize shrink-0">{avatarGender}</span>
              <span className="text-zinc-600 shrink-0">&bull;</span>
              <span className="font-semibold text-[#F9FAFB] truncate">
                {customGlbAsset ? 'Custom GLB Asset' : activeGarment.name}
              </span>
              <span className="text-zinc-600 shrink-0">&bull;</span>
              <span className="font-mono text-emerald-400 shrink-0">{size}</span>
            </div>

            {uploadedPhotoUrl && (
              <div className="pointer-events-auto inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/90 px-2.5 py-1 text-sm shadow-lg">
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
              <div className="pointer-events-auto inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-zinc-950/90 px-2.5 py-1 text-sm text-emerald-300">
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
              <div className="pointer-events-auto max-w-xs rounded-xl border border-purple-500/40 bg-zinc-950/95 px-3 py-1.5 text-sm text-zinc-200 shadow-xl">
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
              footwearStyle={footwearStyle}
              shoeColor={shoeColor}
              accessoryColor={accessoryColor}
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

        </main>

        {/* 4. RIGHT PANEL (Always-Visible Atelier Customizer) */}
        <aside className="flex w-52 sm:w-64 md:w-72 lg:w-80 shrink-0 flex-col border-l border-zinc-800/90 bg-zinc-950/90">
          <div className="flex items-center justify-between border-b border-zinc-800/80 px-3 sm:px-4 py-3">
            <span className="flex items-center gap-2 text-sm font-bold text-zinc-100 truncate">
              <Sliders size={16} className="text-purple-400 shrink-0" />
              <span className="truncate">Atelier Customizer</span>
            </span>
            <span className="text-xs sm:text-sm font-medium text-emerald-400 capitalize shrink-0">
              {fit} &bull; {size}
            </span>
          </div>
          <div className="flex-1 overflow-y-auto p-2.5 sm:p-3">
            <OutfitCustomizer
              fabric={fabric}
              onChangeFabric={setFabric}
              upperColor={upperColor}
              lowerColor={lowerColor}
              shoeColor={shoeColor}
              accessoryColor={accessoryColor}
              mannequinToneHex={mannequinToneHex}
              hasSeparateBottom={hasSeparateBottom}
              onChangeUpperColor={setUpperColor}
              onChangeLowerColor={setLowerColor}
              onChangeShoeColor={setShoeColor}
              onChangeAccessoryColor={setAccessoryColor}
              onChangeMannequinTone={setMannequinToneHex}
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

      {/* 5. BOTTOM SPECIFICATION & SUMMARY PANEL */}
      <footer className="shrink-0 border-t border-zinc-800/90 bg-zinc-950 px-3 sm:px-5 py-2.5 z-20">
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-zinc-200">
            <span className="font-semibold text-[#F9FAFB]">
              {activeGarment.name}
              {activeGarment.slot === 'top' && activeBottom ? ` + ${activeBottom.name}` : ''}
            </span>
            <span className="hidden sm:inline text-zinc-500">|</span>
            <span className="text-zinc-300">
              Fabric: <strong className="text-[#F9FAFB]">{fabricSpec.label}</strong> ({fabricSpec.urduNote})
            </span>
            <span className="hidden md:inline text-zinc-500">|</span>
            <span className="text-zinc-300">
              Shoes: <strong className="text-amber-300">{activeFootwear.name}</strong>
            </span>
            <span className="hidden md:inline text-zinc-500">|</span>
            <span className="hidden md:inline text-zinc-300">
              Fit: <strong className="text-emerald-400 capitalize">{fit}</strong> &bull; Size{' '}
              <strong className="text-purple-300">{size}</strong>
            </span>
            <span className="hidden lg:inline text-zinc-500">|</span>
            <span className="hidden lg:inline text-zinc-300 text-xs sm:text-sm">
              Height: <strong className="text-[#F9FAFB]">{heightIn}&quot;</strong> &bull; Shoulder:{' '}
              <strong className="text-[#F9FAFB]">{formatInLabel(shoulderIn)}</strong> &bull; Waist:{' '}
              <strong className="text-[#F9FAFB]">{formatInLabel(waistIn)}</strong> &bull; Hip:{' '}
              <strong className="text-[#F9FAFB]">{formatInLabel(hipIn)}</strong>
            </span>
            <span className="hidden 2xl:inline text-zinc-300">
              Status: <strong className="text-[#F9FAFB] capitalize">{loaderStatus}</strong>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsBottomExpanded((b) => !b)}
            className="flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm font-semibold text-zinc-200 hover:text-white transition cursor-pointer"
          >
            <span>{isBottomExpanded ? 'Hide Specs' : 'Full Specs'}</span>
            {isBottomExpanded ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
          </button>
        </div>

        {isBottomExpanded && (
          <div className="mt-3 max-h-[38dvh] overflow-y-auto overscroll-contain grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 border-t border-zinc-800/80 pt-3">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
              <div className="flex items-center gap-1.5 text-sm font-bold text-purple-300">
                <Layers size={14} />
                <span>Fabric | کپڑا</span>
              </div>
              <p className="mt-1 text-sm text-zinc-200">
                {fabricSpec.label} ({fabricSpec.urduNote}). {fabricSpec.finish} with{' '}
                {fabricSpec.drape.toLowerCase()}.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
              <div className="flex items-center gap-1.5 text-sm font-bold text-emerald-300">
                <Palette size={14} />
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
                    className="h-5 w-5 rounded-full border border-zinc-600 hover:scale-110 transition cursor-pointer"
                  />
                ))}
                <span className="ml-1 font-mono text-sm text-zinc-300">{upperColor}</span>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
              <div className="flex items-center gap-1.5 text-sm font-bold text-amber-300">
                <Scissors size={14} />
                <span>Outfit Details | تفصیل</span>
              </div>
              <p className="mt-1 text-sm text-zinc-200 line-clamp-2">{activeGarment.description}</p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
              <div className="flex items-center gap-1.5 text-sm font-bold text-cyan-300">
                <Shirt size={14} />
                <span>Summary | خلاصہ</span>
              </div>
              <p className="mt-1 text-sm text-zinc-200">
                {avatarGender === 'male' ? 'Male' : 'Female'} Avatar ({heightIn}&quot; &bull; Shoulder{' '}
                {formatInLabel(shoulderIn)} &bull; Waist {formatInLabel(waistIn)} &bull; Hip{' '}
                {formatInLabel(hipIn)}) &bull; {size} {fit} fit.
              </p>
            </div>
          </div>
        )}
      </footer>
    </div>
  );
};
