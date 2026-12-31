export type AvatarGender = 'male' | 'female';

export type FitType = 'slim' | 'regular' | 'relaxed' | 'oversized';

export type SizeCode = 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL';

export type FabricType =
  | 'wool'
  | 'cotton'
  | 'denim'
  | 'silk'
  | 'linen'
  | 'polyester'
  | 'velvet'
  | 'leather'
  | 'satin'
  | 'chiffon';

export type CameraPreset = 'front' | 'side' | 'back' | 'three-quarter';

export type FootwearStyle =
  | 'sneakers'
  | 'oxford'
  | 'loafers'
  | 'peshawari-chappal'
  | 'khussa'
  | 'heels';

export interface FootwearOption {
  id: FootwearStyle;
  name: string;
  defaultColor: string;
  description: string;
}

export const FOOTWEAR_OPTIONS: FootwearOption[] = [
  {
    id: 'sneakers',
    name: 'Casual Sneakers',
    defaultColor: '#1e293b',
    description: 'Sporty low-top sneakers with contrast cup-sole & laces.',
  },
  {
    id: 'oxford',
    name: 'Formal Oxford Shoes',
    defaultColor: '#14171f',
    description: 'Tapered dress shoes with stacked leather heel & welt.',
  },
  {
    id: 'loafers',
    name: 'Leather Loafers',
    defaultColor: '#5c3a21',
    description: 'Slip-on penny loafers with saddle strap & moccasin toe.',
  },
  {
    id: 'peshawari-chappal',
    name: 'Peshawari Chappal',
    defaultColor: '#5c3a21',
    description: 'Crossed twin-strap Pakistani leather sandals with brass buckle.',
  },
  {
    id: 'khussa',
    name: 'Traditional Khussa',
    defaultColor: '#7f1d1d',
    description: 'Handcrafted curved-toe khussa with gold zari vamp trim.',
  },
  {
    id: 'heels',
    name: 'Block Heels',
    defaultColor: '#7f1d1d',
    description: 'Sculpted block heels with sleek almond toe & contoured arch.',
  },
];

export type GarmentSlot = 'suit' | 'top' | 'bottom' | 'full';

export type GarmentGeometryArchetype =
  | 'formal-suit'
  | 'blazer'
  | 'dress-shirt'
  | 'casual-shirt'
  | 'tshirt'
  | 'polo-shirt'
  | 'sweater'
  | 'kurta'
  | 'shalwar-kameez'
  | 'formal-trousers'
  | 'jeans'
  | 'waistcoat'
  | 'hoodie'
  | 'jacket'
  | 'sherwani'
  | 'tunic'
  | 'long-dress'
  | 'evening-gown'
  | 'abaya'
  | 'skirt'
  | 'anarkali'
  | 'gharara';

export interface GarmentDefinition {
  id: string;
  gender: AvatarGender;
  name: string;
  categoryGroup: string;
  slot: GarmentSlot;
  archetype: GarmentGeometryArchetype;
  recommendedFabric: FabricType;
  defaultUpperColor: string;
  defaultLowerColor: string;
  defaultBottomId?: string;
  stripedPattern?: boolean;
  description: string;
  available: boolean;
}

export interface BodyMeasurements {
  heightCm: number;
  weightKg: number;
  shoulderCm: number;
  chestCm: number;
  waistCm: number;
  hipCm: number;
  sleeveCm: number;
  trouserCm: number;
}

export const DEFAULT_MEASUREMENTS: Record<AvatarGender, BodyMeasurements> = {
  male: {
    heightCm: 172.72, // 68 in (5'8")
    weightKg: 72,
    shoulderCm: 44.45, // 17.5 in
    chestCm: 96.52, // 38 in
    waistCm: 81.28, // 32 in
    hipCm: 93.98, // 37 in
    sleeveCm: 62.23, // 24.5 in
    trouserCm: 101.6, // 40 in
  },
  female: {
    heightCm: 162.56, // 64 in (5'4")
    weightKg: 58,
    shoulderCm: 36.83, // 14.5 in
    chestCm: 86.36, // 34 in
    waistCm: 71.12, // 28 in
    hipCm: 96.52, // 38 in
    sleeveCm: 57.15, // 22.5 in
    trouserCm: 96.52, // 38 in
  },
};

export type ActiveInchMeasurementKey = 'heightCm' | 'shoulderCm' | 'waistCm' | 'hipCm';

export interface InchMeasurementMeta {
  key: ActiveInchMeasurementKey;
  label: string;
  minIn: number;
  maxIn: number;
  stepIn: number;
  isHeight?: boolean;
}

export const INCH_MEASUREMENT_META: InchMeasurementMeta[] = [
  { key: 'heightCm', label: 'Height | قد', minIn: 58, maxIn: 76, stepIn: 1, isHeight: true },
  { key: 'shoulderCm', label: 'Shoulder | کندھے', minIn: 13, maxIn: 22, stepIn: 0.5 },
  { key: 'waistCm', label: 'Waist | کمر', minIn: 24, maxIn: 46, stepIn: 0.5 },
  { key: 'hipCm', label: 'Hip | ہپس', minIn: 30, maxIn: 48, stepIn: 0.5 },
];

export const WEIGHT_MEASUREMENT_META = {
  key: 'weightKg' as const,
  label: 'Weight | وزن',
  minKg: 42,
  maxKg: 120,
  stepKg: 1,
};

export function cmToInches(cm: number, stepIn = 0.5): number {
  const raw = cm / 2.54;
  return Number((Math.round(raw / stepIn) * stepIn).toFixed(1));
}

export function inchesToCm(inches: number): number {
  return Number((inches * 2.54).toFixed(2));
}

export function formatFeetInches(totalInches: number): string {
  const rounded = Math.round(totalInches);
  const feet = Math.floor(rounded / 12);
  const rem = rounded % 12;
  return `${feet}'${rem}"`;
}

export interface InchSizePreset {
  heightIn: number;
  weightKg: number;
  shoulderIn: number;
  waistIn: number;
  hipIn: number;
}

export const SIZE_MEASUREMENT_PRESETS_IN: Record<
  AvatarGender,
  Record<Exclude<SizeCode, 'XXL'>, InchSizePreset>
> = {
  male: {
    XS: { heightIn: 65, weightKg: 60, shoulderIn: 16, waistIn: 28, hipIn: 34 },
    S: { heightIn: 66, weightKg: 66, shoulderIn: 16.5, waistIn: 30, hipIn: 35.5 },
    M: { heightIn: 68, weightKg: 72, shoulderIn: 17.5, waistIn: 32, hipIn: 37 },
    L: { heightIn: 70, weightKg: 81, shoulderIn: 18.5, waistIn: 34.5, hipIn: 39.5 },
    XL: { heightIn: 72, weightKg: 92, shoulderIn: 19.5, waistIn: 37.5, hipIn: 42 },
  },
  female: {
    XS: { heightIn: 61, weightKg: 49, shoulderIn: 13.5, waistIn: 25, hipIn: 35 },
    S: { heightIn: 62, weightKg: 54, shoulderIn: 14, waistIn: 26.5, hipIn: 36.5 },
    M: { heightIn: 64, weightKg: 58, shoulderIn: 14.5, waistIn: 28, hipIn: 38 },
    L: { heightIn: 66, weightKg: 66, shoulderIn: 15.5, waistIn: 30.5, hipIn: 40.5 },
    XL: { heightIn: 68, weightKg: 76, shoulderIn: 16.5, waistIn: 33.5, hipIn: 43.5 },
  },
};

export const MEASUREMENT_LIMITS: Record<
  keyof BodyMeasurements,
  { label: string; unit: string; min: number; max: number; step: number }
> = {
  heightCm: { label: 'Height', unit: 'cm', min: 147, max: 193, step: 1 },
  weightKg: { label: 'Weight', unit: 'kg', min: 42, max: 120, step: 1 },
  shoulderCm: { label: 'Shoulder Width', unit: 'cm', min: 33, max: 56, step: 0.5 },
  chestCm: { label: 'Chest', unit: 'cm', min: 76, max: 124, step: 1 },
  waistCm: { label: 'Waist', unit: 'cm', min: 61, max: 117, step: 1 },
  hipCm: { label: 'Hip', unit: 'cm', min: 76, max: 122, step: 1 },
  sleeveCm: { label: 'Sleeve Length', unit: 'cm', min: 50, max: 72, step: 0.5 },
  trouserCm: { label: 'Trouser Length', unit: 'cm', min: 86, max: 116, step: 1 },
};

export const FIT_OPTIONS: { id: FitType; label: string; easeDesc: string }[] = [
  { id: 'slim', label: 'Slim | سلم فٹ', easeDesc: 'سمارٹ اور جسم کے مطابق فٹنگ' },
  { id: 'regular', label: 'Regular | نارمل', easeDesc: 'روزمرہ آرام دہ اور متوازن فٹنگ' },
  { id: 'relaxed', label: 'Relaxed | کھلا آرام دہ', easeDesc: 'کھلا اور ہوا دار آرام دہ اسٹائل' },
  { id: 'oversized', label: 'Oversized | کھلا اسٹائل', easeDesc: 'ماڈرن کھلا اور ڈھیلا ڈھالا انداز' },
];

export const SIZE_OPTIONS: { id: SizeCode; scale: number }[] = [
  { id: 'XS', scale: 0.965 },
  { id: 'S', scale: 0.985 },
  { id: 'M', scale: 1.0 },
  { id: 'L', scale: 1.028 },
  { id: 'XL', scale: 1.058 },
  { id: 'XXL', scale: 1.09 },
];

export interface FabricSpec {
  id: FabricType;
  label: string;
  urduNote: string;
  weightGsm: string;
  finish: string;
  drape: string;
  roughness: number;
  metalness: number;
  sheen: number;
  sheenRoughness: number;
  clearcoat: number;
  bumpScale: number;
}

export const FABRIC_SPECS: Record<FabricType, FabricSpec> = {
  wool: {
    id: 'wool',
    label: 'Wool / Karandi',
    urduNote: 'سردیوں کا گرم کپڑا',
    weightGsm: 'سردیوں کا گرم کپڑا',
    finish: 'سردیوں کا گرم کپڑا',
    drape: 'Structured cozy fall',
    roughness: 0.92,
    metalness: 0.0,
    sheen: 0.42,
    sheenRoughness: 0.78,
    clearcoat: 0,
    bumpScale: 0.014,
  },
  cotton: {
    id: 'cotton',
    label: 'Cotton / Lawn',
    urduNote: 'گرمیوں کا نرم کپڑا',
    weightGsm: 'گرمیوں کا نرم کپڑا',
    finish: 'گرمیوں کا نرم کپڑا',
    drape: 'Crisp everyday comfort',
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.22,
    sheenRoughness: 0.84,
    clearcoat: 0,
    bumpScale: 0.010,
  },
  denim: {
    id: 'denim',
    label: 'Denim / Jeans',
    urduNote: 'مضبوط کیژول کپڑا',
    weightGsm: 'مضبوط کیژول کپڑا',
    finish: 'مضبوط کیژول کپڑا',
    drape: 'Rugged structured hold',
    roughness: 0.91,
    metalness: 0.0,
    sheen: 0.20,
    sheenRoughness: 0.86,
    clearcoat: 0,
    bumpScale: 0.020,
  },
  silk: {
    id: 'silk',
    label: 'Boski / Silk',
    urduNote: 'شادی بیاہ کا نرم کپڑا',
    weightGsm: 'شادی بیاہ کا نرم کپڑا',
    finish: 'شادی بیاہ کا نرم کپڑا',
    drape: 'Smooth festive fall',
    roughness: 0.44,
    metalness: 0.0,
    sheen: 0.78,
    sheenRoughness: 0.32,
    clearcoat: 0.04,
    bumpScale: 0.004,
  },
  linen: {
    id: 'linen',
    label: 'Khaddar / Linen',
    urduNote: 'ہلکا سردیوں کا کپڑا',
    weightGsm: 'ہلکا سردیوں کا کپڑا',
    finish: 'ہلکا سردیوں کا کپڑا',
    drape: 'Clean relaxed hang',
    roughness: 0.93,
    metalness: 0.0,
    sheen: 0.16,
    sheenRoughness: 0.90,
    clearcoat: 0,
    bumpScale: 0.016,
  },
  polyester: {
    id: 'polyester',
    label: 'Wash & Wear',
    urduNote: 'روزمرہ آسان کپڑا',
    weightGsm: 'روزمرہ آسان کپڑا',
    finish: 'روزمرہ آسان کپڑا',
    drape: 'Neat all-day fall',
    roughness: 0.68,
    metalness: 0.0,
    sheen: 0.34,
    sheenRoughness: 0.58,
    clearcoat: 0,
    bumpScale: 0.0055,
  },
  velvet: {
    id: 'velvet',
    label: 'Velvet',
    urduNote: 'شادی کا شاہی کپڑا',
    weightGsm: 'شادی کا شاہی کپڑا',
    finish: 'شادی کا شاہی کپڑا',
    drape: 'Regal heavyweight fall',
    roughness: 0.88,
    metalness: 0.0,
    sheen: 1.0,
    sheenRoughness: 0.38,
    clearcoat: 0,
    bumpScale: 0.015,
  },
  leather: {
    id: 'leather',
    label: 'Leather / Jacket',
    urduNote: 'چمڑے کا جیکٹ کپڑا',
    weightGsm: 'چمڑے کا جیکٹ کپڑا',
    finish: 'چمڑے کا جیکٹ کپڑا',
    drape: 'Architectural molded edge',
    roughness: 0.42,
    metalness: 0.02,
    sheen: 0.12,
    sheenRoughness: 0.46,
    clearcoat: 0.22,
    bumpScale: 0.013,
  },
  satin: {
    id: 'satin',
    label: 'Raw Silk / Jamawar',
    urduNote: 'پارٹی ویئر کپڑا',
    weightGsm: 'پارٹی ویئر کپڑا',
    finish: 'پارٹی ویئر کپڑا',
    drape: 'Eveningwear luminous flow',
    roughness: 0.32,
    metalness: 0.0,
    sheen: 0.86,
    sheenRoughness: 0.24,
    clearcoat: 0.10,
    bumpScale: 0.003,
  },
  chiffon: {
    id: 'chiffon',
    label: 'Chiffon / Organza',
    urduNote: 'ہلکا فینسی کپڑا',
    weightGsm: 'ہلکا فینسی کپڑا',
    finish: 'ہلکا فینسی کپڑا',
    drape: 'Airy festive drape',
    roughness: 0.62,
    metalness: 0.0,
    sheen: 0.65,
    sheenRoughness: 0.42,
    clearcoat: 0,
    bumpScale: 0.0035,
  },
};

export interface ColorPreset {
  name: string;
  hex: string;
}

export const COLOR_PRESETS: ColorPreset[] = [
  { name: 'Black', hex: '#14171f' },
  { name: 'White', hex: '#f8fafc' },
  { name: 'Navy Blue', hex: '#1e3a8a' },
  { name: 'Forest Green', hex: '#14532d' },
  { name: 'Emerald Green', hex: '#047857' },
  { name: 'Maroon', hex: '#7f1d1d' },
  { name: 'Beige', hex: '#d6c3a5' },
  { name: 'Cream', hex: '#f4efe6' },
  { name: 'Brown', hex: '#5c3a21' },
  { name: 'Grey', hex: '#64748b' },
  { name: 'Red', hex: '#b91c1c' },
  { name: 'Sky Blue', hex: '#38bdf8' },
];

export const MANNEQUIN_TONE_PRESETS: ColorPreset[] = [
  { name: 'Fair Natural', hex: '#eac3aa' },
  { name: 'Warm Sand', hex: '#d8a987' },
  { name: 'Wheatish Tan', hex: '#c08b66' },
  { name: 'Olive Bronze', hex: '#9c6a47' },
  { name: 'Deep Espresso', hex: '#6b442d' },
];

export type AvatarExpression = 'neutral' | 'smile' | 'soft-smile' | 'editorial';

export const EXPRESSION_OPTIONS: { id: AvatarExpression; label: string }[] = [
  { id: 'neutral', label: 'Natural' },
  { id: 'soft-smile', label: 'Soft Smile' },
  { id: 'smile', label: 'Smile' },
  { id: 'editorial', label: 'Editorial' },
];

export const HAIR_COLOR_PRESETS: ColorPreset[] = [
  { name: 'Original', hex: '#ffffff' },
  { name: 'Jet Black', hex: '#2a2a30' },
  { name: 'Dark Espresso', hex: '#4f362a' },
  { name: 'Chestnut Brown', hex: '#85583c' },
  { name: 'Auburn', hex: '#994731' },
  { name: 'Honey Blonde', hex: '#d7b781' },
  { name: 'Silver Grey', hex: '#b4bac4' },
];

export const SKIN_TONE_TINT_PRESETS: ColorPreset[] = [
  { name: 'Original', hex: '#ffffff' },
  { name: 'Fair', hex: '#fff4ea' },
  { name: 'Warm Wheat', hex: '#f2d6ba' },
  { name: 'Olive Tan', hex: '#d9b48f' },
  { name: 'Deep Bronze', hex: '#b3835d' },
];

export const MALE_GARMENTS: GarmentDefinition[] = [
  {
    id: 'male-formal-suit',
    gender: 'male',
    name: 'Formal Suit',
    categoryGroup: 'Suits & Tailoring',
    slot: 'suit',
    archetype: 'formal-suit',
    recommendedFabric: 'wool',
    defaultUpperColor: '#1e3a8a',
    defaultLowerColor: '#1e3a8a',
    defaultBottomId: 'male-formal-trousers',
    description: 'Tailored notched-lapel blazer, crisp dress shirt, silk necktie, pocket square & pressed trousers.',
    available: true,
  },
  {
    id: 'male-blazer',
    gender: 'male',
    name: 'Blazer',
    categoryGroup: 'Suits & Tailoring',
    slot: 'top',
    archetype: 'blazer',
    recommendedFabric: 'wool',
    defaultUpperColor: '#14171f',
    defaultLowerColor: '#64748b',
    defaultBottomId: 'male-formal-trousers',
    description: 'Single-breasted structured blazer with lapels, shirt, tie & contrasting trousers.',
    available: true,
  },
  {
    id: 'male-waistcoat',
    gender: 'male',
    name: 'Waistcoat',
    categoryGroup: 'Suits & Tailoring',
    slot: 'top',
    archetype: 'waistcoat',
    recommendedFabric: 'wool',
    defaultUpperColor: '#7f1d1d',
    defaultLowerColor: '#f4efe6',
    defaultBottomId: 'male-formal-trousers',
    description: 'Fitted 5-button V-neck waistcoat layered cleanly over crisp full-sleeve shirt.',
    available: true,
  },
  {
    id: 'male-dress-shirt',
    gender: 'male',
    name: 'Dress Shirt',
    categoryGroup: 'Shirts & Tops',
    slot: 'top',
    archetype: 'dress-shirt',
    recommendedFabric: 'cotton',
    defaultUpperColor: '#f8fafc',
    defaultLowerColor: '#14171f',
    defaultBottomId: 'male-formal-trousers',
    description: 'Tailored spread-collar dress shirt with button placket, cuffs & tucked waist.',
    available: true,
  },
  {
    id: 'male-casual-shirt',
    gender: 'male',
    name: 'Casual Striped Shirt',
    categoryGroup: 'Shirts & Tops',
    slot: 'top',
    archetype: 'casual-shirt',
    recommendedFabric: 'cotton',
    defaultUpperColor: '#14532d',
    defaultLowerColor: '#1e3a8a',
    defaultBottomId: 'male-jeans',
    stripedPattern: true,
    description: 'Crisp forest-striped button-down casual shirt paired with indigo selvedge jeans.',
    available: true,
  },
  {
    id: 'male-tshirt',
    gender: 'male',
    name: 'T-Shirt',
    categoryGroup: 'Shirts & Tops',
    slot: 'top',
    archetype: 'tshirt',
    recommendedFabric: 'cotton',
    defaultUpperColor: '#14171f',
    defaultLowerColor: '#1e3a8a',
    defaultBottomId: 'male-jeans',
    description: 'Contoured crew-neck short-sleeve tee showing realistic arms & hands.',
    available: true,
  },
  {
    id: 'male-polo-shirt',
    gender: 'male',
    name: 'Polo Shirt',
    categoryGroup: 'Shirts & Tops',
    slot: 'top',
    archetype: 'polo-shirt',
    recommendedFabric: 'cotton',
    defaultUpperColor: '#047857',
    defaultLowerColor: '#d6c3a5',
    defaultBottomId: 'male-formal-trousers',
    description: 'Knitted collar 2-button polo with fitted short sleeves.',
    available: true,
  },
  {
    id: 'male-sweater',
    gender: 'male',
    name: 'Sweater',
    categoryGroup: 'Shirts & Tops',
    slot: 'top',
    archetype: 'sweater',
    recommendedFabric: 'wool',
    defaultUpperColor: '#1e3a8a',
    defaultLowerColor: '#64748b',
    defaultBottomId: 'male-jeans',
    description: 'Fine-gauge crew-neck knit sweater with ribbed cuffs & contoured waist.',
    available: true,
  },
  {
    id: 'male-hoodie',
    gender: 'male',
    name: 'Hoodie',
    categoryGroup: 'Outerwear',
    slot: 'top',
    archetype: 'hoodie',
    recommendedFabric: 'cotton',
    defaultUpperColor: '#64748b',
    defaultLowerColor: '#14171f',
    defaultBottomId: 'male-jeans',
    description: 'Tailored fleece pullover hoodie with sculpted 3D hood, cords & front pocket.',
    available: true,
  },
  {
    id: 'male-jacket',
    gender: 'male',
    name: 'Jacket',
    categoryGroup: 'Outerwear',
    slot: 'top',
    archetype: 'jacket',
    recommendedFabric: 'leather',
    defaultUpperColor: '#5c3a21',
    defaultLowerColor: '#14171f',
    defaultBottomId: 'male-jeans',
    description: 'Structured leather moto jacket with stand collar, metallic zip & side welt pockets.',
    available: true,
  },
  {
    id: 'male-formal-trousers',
    gender: 'male',
    name: 'Formal Trousers',
    categoryGroup: 'Trousers & Bottoms',
    slot: 'bottom',
    archetype: 'formal-trousers',
    recommendedFabric: 'wool',
    defaultUpperColor: '#f8fafc',
    defaultLowerColor: '#14171f',
    description: 'Pressed front-crease tailored trousers with belt resting atop Oxford shoes.',
    available: true,
  },
  {
    id: 'male-jeans',
    gender: 'male',
    name: 'Jeans',
    categoryGroup: 'Trousers & Bottoms',
    slot: 'bottom',
    archetype: 'jeans',
    recommendedFabric: 'denim',
    defaultUpperColor: '#14532d',
    defaultLowerColor: '#1e3a8a',
    description: '5-pocket indigo denim jeans with contrast stitching, leather belt & cuff break.',
    available: true,
  },
  {
    id: 'male-kurta',
    gender: 'male',
    name: 'Traditional Kurta',
    categoryGroup: 'Traditional Pakistani',
    slot: 'top',
    archetype: 'kurta',
    recommendedFabric: 'cotton',
    defaultUpperColor: '#f4efe6',
    defaultLowerColor: '#f4efe6',
    defaultBottomId: 'male-formal-trousers',
    description: 'Tailored straight kurta with mandarin collar, embroidered patti & side slits.',
    available: true,
  },
  {
    id: 'male-shalwar-kameez',
    gender: 'male',
    name: 'Shalwar Kameez',
    categoryGroup: 'Traditional Pakistani',
    slot: 'suit',
    archetype: 'shalwar-kameez',
    recommendedFabric: 'cotton',
    defaultUpperColor: '#14532d',
    defaultLowerColor: '#f4efe6',
    description: 'Classic Pakistani Kameez paired with pleated tapered Shalwar silhouette.',
    available: true,
  },
  {
    id: 'male-sherwani',
    gender: 'male',
    name: 'Wedding Sherwani',
    categoryGroup: 'Traditional Pakistani',
    slot: 'suit',
    archetype: 'sherwani',
    recommendedFabric: 'velvet',
    defaultUpperColor: '#047857',
    defaultLowerColor: '#f4efe6',
    description: 'شادی اور بارات کے لیے',
    available: true,
  },
  {
    id: 'male-pathani-suit',
    gender: 'male',
    name: 'Pathani Suit',
    categoryGroup: 'Traditional Pakistani',
    slot: 'suit',
    archetype: 'shalwar-kameez',
    recommendedFabric: 'cotton',
    defaultUpperColor: '#14171f',
    defaultLowerColor: '#14171f',
    description: 'روایتی اسٹائل',
    available: true,
  },
  {
    id: 'male-prince-coat',
    gender: 'male',
    name: 'Prince Coat Suit',
    categoryGroup: 'Traditional Pakistani',
    slot: 'suit',
    archetype: 'blazer',
    recommendedFabric: 'velvet',
    defaultUpperColor: '#1e3a8a',
    defaultLowerColor: '#f4efe6',
    defaultBottomId: 'male-formal-trousers',
    description: 'ولیمہ اور پارٹی کے لیے',
    available: true,
  },
];

export const FEMALE_GARMENTS: GarmentDefinition[] = [
  {
    id: 'female-kurta',
    gender: 'female',
    name: 'Lawn Kurta & Trousers',
    categoryGroup: 'Pakistani Women’s Couture',
    slot: 'top',
    archetype: 'kurta',
    recommendedFabric: 'cotton',
    defaultUpperColor: '#047857',
    defaultLowerColor: '#f8fafc',
    defaultBottomId: 'female-trousers',
    description: 'Breathable summer lawn kurta with embroidered neckline, side slits & tailored cigarette trousers.',
    available: true,
  },
  {
    id: 'female-shalwar-kameez',
    gender: 'female',
    name: 'Shalwar Kameez with Dupatta',
    categoryGroup: 'Pakistani Women’s Couture',
    slot: 'suit',
    archetype: 'shalwar-kameez',
    recommendedFabric: 'silk',
    defaultUpperColor: '#14532d',
    defaultLowerColor: '#f4efe6',
    description: 'Embroidered Pakistani Kameez paired with pleated Shalwar & draped zari dupatta.',
    available: true,
  },
  {
    id: 'female-pakistani-anarkali',
    gender: 'female',
    name: 'Long Anarkali Frock',
    categoryGroup: 'Pakistani Women’s Couture',
    slot: 'full',
    archetype: 'anarkali',
    recommendedFabric: 'velvet',
    defaultUpperColor: '#7f1d1d',
    defaultLowerColor: '#f4efe6',
    description: 'Kalidar flared Anarkali frock with gold zari border & draped shoulder dupatta.',
    available: true,
  },
  {
    id: 'female-gharara-suit',
    gender: 'female',
    name: 'Festive Gharara Suit',
    categoryGroup: 'Pakistani Women’s Couture',
    slot: 'suit',
    archetype: 'gharara',
    recommendedFabric: 'silk',
    defaultUpperColor: '#b91c1c',
    defaultLowerColor: '#f4efe6',
    description: 'Short embroidered kurti paired with flared ruffled gharara & festive zari dupatta.',
    available: true,
  },
  {
    id: 'female-lehenga-choli',
    gender: 'female',
    name: 'Bridal / Party Lehenga Choli',
    categoryGroup: 'Pakistani Women’s Couture',
    slot: 'suit',
    archetype: 'gharara',
    recommendedFabric: 'velvet',
    defaultUpperColor: '#7f1d1d',
    defaultLowerColor: '#d4af37',
    description: 'Embellished velvet choli paired with flared bridal lehenga skirt & zari dupatta.',
    available: true,
  },
  {
    id: 'female-kurti-jeans',
    gender: 'female',
    name: 'Casual Kurti & Jeans',
    categoryGroup: 'Modern Tailoring & Western',
    slot: 'top',
    archetype: 'tunic',
    recommendedFabric: 'cotton',
    defaultUpperColor: '#047857',
    defaultLowerColor: '#1e3a8a',
    defaultBottomId: 'female-jeans',
    description: 'یونیورسٹی اور کیژول',
    available: true,
  },
  {
    id: 'female-velvet-suit',
    gender: 'female',
    name: 'Embroidered Velvet Suit',
    categoryGroup: 'Pakistani Women’s Couture',
    slot: 'suit',
    archetype: 'shalwar-kameez',
    recommendedFabric: 'velvet',
    defaultUpperColor: '#7f1d1d',
    defaultLowerColor: '#f4efe6',
    description: 'سردیوں کی شادی',
    available: true,
  },
  {
    id: 'female-saree',
    gender: 'female',
    name: 'Elegant Saree',
    categoryGroup: 'Pakistani Women’s Couture',
    slot: 'full',
    archetype: 'evening-gown',
    recommendedFabric: 'silk',
    defaultUpperColor: '#b91c1c',
    defaultLowerColor: '#d4af37',
    description: 'پارٹی اور تقریب',
    available: true,
  },
  {
    id: 'female-winter-coat',
    gender: 'female',
    name: 'Winter Shawl / Long Coat',
    categoryGroup: 'Dresses & Abayas',
    slot: 'full',
    archetype: 'abaya',
    recommendedFabric: 'wool',
    defaultUpperColor: '#5c3a21',
    defaultLowerColor: '#f4efe6',
    description: 'سردیوں کا اسٹائل',
    available: true,
  },
  {
    id: 'female-blazer',
    gender: 'female',
    name: 'Women’s Tailored Blazer & Pants',
    categoryGroup: 'Modern Tailoring & Western',
    slot: 'top',
    archetype: 'blazer',
    recommendedFabric: 'wool',
    defaultUpperColor: '#1e3a8a',
    defaultLowerColor: '#14171f',
    defaultBottomId: 'female-trousers',
    description: 'Contoured notched-lapel women’s blazer layered over silk blouse & tailored trousers.',
    available: true,
  },
  {
    id: 'female-shirt',
    gender: 'female',
    name: 'Shirt',
    categoryGroup: 'Modern Tailoring & Western',
    slot: 'top',
    archetype: 'dress-shirt',
    recommendedFabric: 'silk',
    defaultUpperColor: '#f8fafc',
    defaultLowerColor: '#14171f',
    defaultBottomId: 'female-trousers',
    description: 'Fluid tailored blouse shirt with spread collar, placket & wrist cuffs.',
    available: true,
  },
  {
    id: 'female-tshirt',
    gender: 'female',
    name: 'T-Shirt',
    categoryGroup: 'Modern Tailoring & Western',
    slot: 'top',
    archetype: 'tshirt',
    recommendedFabric: 'cotton',
    defaultUpperColor: '#f8fafc',
    defaultLowerColor: '#1e3a8a',
    defaultBottomId: 'female-jeans',
    description: 'Fitted crew-neck short-sleeve tee with natural arm & waist drape.',
    available: true,
  },
  {
    id: 'female-tunic',
    gender: 'female',
    name: 'Tunic',
    categoryGroup: 'Modern Tailoring & Western',
    slot: 'top',
    archetype: 'tunic',
    recommendedFabric: 'linen',
    defaultUpperColor: '#d6c3a5',
    defaultLowerColor: '#f8fafc',
    defaultBottomId: 'female-trousers',
    description: 'Relaxed hip-grazing linen tunic with split mandarin neckline & cuffed sleeves.',
    available: true,
  },
  {
    id: 'female-sweater',
    gender: 'female',
    name: 'Sweater',
    categoryGroup: 'Modern Tailoring & Western',
    slot: 'top',
    archetype: 'sweater',
    recommendedFabric: 'wool',
    defaultUpperColor: '#7f1d1d',
    defaultLowerColor: '#14171f',
    defaultBottomId: 'female-jeans',
    description: 'Soft ribbed crew-neck knit pullover with contoured sleeves & waist.',
    available: true,
  },
  {
    id: 'female-jacket',
    gender: 'female',
    name: 'Jacket',
    categoryGroup: 'Outerwear',
    slot: 'top',
    archetype: 'jacket',
    recommendedFabric: 'leather',
    defaultUpperColor: '#14171f',
    defaultLowerColor: '#1e3a8a',
    defaultBottomId: 'female-jeans',
    description: 'Tailored moto jacket with stand collar, zip front & contoured fit.',
    available: true,
  },
  {
    id: 'female-long-dress',
    gender: 'female',
    name: 'Long Dress',
    categoryGroup: 'Dresses & Abayas',
    slot: 'full',
    archetype: 'long-dress',
    recommendedFabric: 'silk',
    defaultUpperColor: '#047857',
    defaultLowerColor: '#047857',
    description: 'Ankle-grazing bias-draped maxi dress with contoured bodice & waist sash.',
    available: true,
  },
  {
    id: 'female-evening-gown',
    gender: 'female',
    name: 'Evening Gown',
    categoryGroup: 'Dresses & Abayas',
    slot: 'full',
    archetype: 'evening-gown',
    recommendedFabric: 'satin',
    defaultUpperColor: '#7f1d1d',
    defaultLowerColor: '#7f1d1d',
    description: 'Red-carpet duchess satin floor gown with sculpted bodice & flowing pleated skirt.',
    available: true,
  },
  {
    id: 'female-abaya',
    gender: 'female',
    name: 'Abaya',
    categoryGroup: 'Dresses & Abayas',
    slot: 'full',
    archetype: 'abaya',
    recommendedFabric: 'silk',
    defaultUpperColor: '#14171f',
    defaultLowerColor: '#14171f',
    description: 'Modest full-length A-line Abaya with draped kimono sleeves & zari border.',
    available: true,
  },
  {
    id: 'female-jeans',
    gender: 'female',
    name: 'Jeans',
    categoryGroup: 'Trousers & Bottoms',
    slot: 'bottom',
    archetype: 'jeans',
    recommendedFabric: 'denim',
    defaultUpperColor: '#f8fafc',
    defaultLowerColor: '#1e3a8a',
    description: 'High-rise denim jeans with contrast stitching, leather belt & ankle taper.',
    available: true,
  },
  {
    id: 'female-trousers',
    gender: 'female',
    name: 'Trousers',
    categoryGroup: 'Trousers & Bottoms',
    slot: 'bottom',
    archetype: 'formal-trousers',
    recommendedFabric: 'wool',
    defaultUpperColor: '#f8fafc',
    defaultLowerColor: '#14171f',
    description: 'High-waisted cigarette trousers tailored cleanly over footwear.',
    available: true,
  },
  {
    id: 'female-skirt',
    gender: 'female',
    name: 'Skirt',
    categoryGroup: 'Trousers & Bottoms',
    slot: 'bottom',
    archetype: 'skirt',
    recommendedFabric: 'satin',
    defaultUpperColor: '#14171f',
    defaultLowerColor: '#b91c1c',
    description: 'Flared A-line pleated midi skirt with structured waistband.',
    available: true,
  },
];

export function getGarmentsForGender(gender: AvatarGender): GarmentDefinition[] {
  return gender === 'male' ? MALE_GARMENTS : FEMALE_GARMENTS;
}

export function getGarmentById(id: string): GarmentDefinition | undefined {
  return MALE_GARMENTS.find((g) => g.id === id) || FEMALE_GARMENTS.find((g) => g.id === id);
}
