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
  | 'satin';

export type CameraPreset = 'front' | 'side' | 'back' | 'three-quarter';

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
  | 'anarkali';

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
  shoulderCm: number;
  chestCm: number;
  waistCm: number;
  hipCm: number;
  sleeveCm: number;
  trouserCm: number;
}

export const DEFAULT_MEASUREMENTS: Record<AvatarGender, BodyMeasurements> = {
  male: {
    heightCm: 180,
    shoulderCm: 46,
    chestCm: 98,
    waistCm: 80,
    hipCm: 95,
    sleeveCm: 63,
    trouserCm: 104,
  },
  female: {
    heightCm: 168,
    shoulderCm: 38.5,
    chestCm: 88,
    waistCm: 67,
    hipCm: 94,
    sleeveCm: 58,
    trouserCm: 99,
  },
};

export const MEASUREMENT_LIMITS: Record<
  keyof BodyMeasurements,
  { label: string; unit: string; min: number; max: number; step: number }
> = {
  heightCm: { label: 'Height', unit: 'cm', min: 152, max: 198, step: 1 },
  shoulderCm: { label: 'Shoulder Width', unit: 'cm', min: 34, max: 56, step: 0.5 },
  chestCm: { label: 'Chest', unit: 'cm', min: 76, max: 124, step: 1 },
  waistCm: { label: 'Waist', unit: 'cm', min: 58, max: 112, step: 1 },
  hipCm: { label: 'Hip', unit: 'cm', min: 80, max: 124, step: 1 },
  sleeveCm: { label: 'Sleeve Length', unit: 'cm', min: 50, max: 72, step: 0.5 },
  trouserCm: { label: 'Trouser Length', unit: 'cm', min: 86, max: 116, step: 1 },
};

export const FIT_OPTIONS: { id: FitType; label: string; easeDesc: string }[] = [
  { id: 'slim', label: 'Slim Fit', easeDesc: 'Tailored body-contouring cut with clean drape' },
  { id: 'regular', label: 'Regular Fit', easeDesc: 'Classic sartorial balance with natural ease' },
  { id: 'relaxed', label: 'Relaxed Fit', easeDesc: 'Comfortable room through chest & waist' },
  { id: 'oversized', label: 'Oversized Fit', easeDesc: 'Generous modern editorial drape' },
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
    label: 'Wool',
    weightGsm: '300 GSM Super 120s',
    finish: 'Matte worsted weave',
    drape: 'Structured Savile Row hold',
    roughness: 0.85,
    metalness: 0.01,
    sheen: 0.32,
    sheenRoughness: 0.72,
    clearcoat: 0,
    bumpScale: 0.011,
  },
  cotton: {
    id: 'cotton',
    label: 'Cotton',
    weightGsm: '180 GSM Giza Poplin',
    finish: 'Soft breathable matte',
    drape: 'Crisp natural structure',
    roughness: 0.82,
    metalness: 0.01,
    sheen: 0.16,
    sheenRoughness: 0.82,
    clearcoat: 0,
    bumpScale: 0.008,
  },
  denim: {
    id: 'denim',
    label: 'Denim',
    weightGsm: '380 GSM Selvedge Twill',
    finish: 'Diagonal twill & stitching',
    drape: 'Rugged structured hold',
    roughness: 0.88,
    metalness: 0.02,
    sheen: 0.18,
    sheenRoughness: 0.8,
    clearcoat: 0,
    bumpScale: 0.018,
  },
  silk: {
    id: 'silk',
    label: 'Silk',
    weightGsm: '125 GSM Mulberry',
    finish: 'Lustrous smooth highlights',
    drape: 'Fluid couture movement',
    roughness: 0.3,
    metalness: 0.08,
    sheen: 0.82,
    sheenRoughness: 0.28,
    clearcoat: 0.14,
    bumpScale: 0.003,
  },
  linen: {
    id: 'linen',
    label: 'Linen',
    weightGsm: '165 GSM Belgian Flax',
    finish: 'Organic cross-slub weave',
    drape: 'Airy summer structure',
    roughness: 0.9,
    metalness: 0.0,
    sheen: 0.12,
    sheenRoughness: 0.9,
    clearcoat: 0,
    bumpScale: 0.014,
  },
  polyester: {
    id: 'polyester',
    label: 'Polyester',
    weightGsm: '210 GSM Performance Twill',
    finish: 'Smooth technical micro-sheen',
    drape: 'Wrinkle-resistant tailored fall',
    roughness: 0.46,
    metalness: 0.04,
    sheen: 0.42,
    sheenRoughness: 0.45,
    clearcoat: 0.06,
    bumpScale: 0.004,
  },
  velvet: {
    id: 'velvet',
    label: 'Velvet',
    weightGsm: '340 GSM Silk-Pile',
    finish: 'Deep plush rim luster',
    drape: 'Regal heavyweight fall',
    roughness: 0.78,
    metalness: 0.02,
    sheen: 0.98,
    sheenRoughness: 0.36,
    clearcoat: 0,
    bumpScale: 0.014,
  },
  leather: {
    id: 'leather',
    label: 'Leather',
    weightGsm: 'Full-Grain Lambskin',
    finish: 'Supple glossy pebble grain',
    drape: 'Architectural molded edge',
    roughness: 0.3,
    metalness: 0.12,
    sheen: 0.16,
    sheenRoughness: 0.38,
    clearcoat: 0.38,
    bumpScale: 0.012,
  },
  satin: {
    id: 'satin',
    label: 'Satin',
    weightGsm: '145 GSM Duchess',
    finish: 'Liquid high-gloss sheen',
    drape: 'Eveningwear luminous flow',
    roughness: 0.18,
    metalness: 0.14,
    sheen: 0.88,
    sheenRoughness: 0.2,
    clearcoat: 0.3,
    bumpScale: 0.002,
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
    name: 'Traditional Pakistani Sherwani',
    categoryGroup: 'Traditional Pakistani',
    slot: 'suit',
    archetype: 'sherwani',
    recommendedFabric: 'velvet',
    defaultUpperColor: '#047857',
    defaultLowerColor: '#f4efe6',
    description: 'Royal velvet Sherwani with embroidered mandarin collar, gold buttons & churidar.',
    available: true,
  },
];

export const FEMALE_GARMENTS: GarmentDefinition[] = [
  {
    id: 'female-formal-suit',
    gender: 'female',
    name: 'Formal Suit',
    categoryGroup: 'Suits & Tailoring',
    slot: 'suit',
    archetype: 'formal-suit',
    recommendedFabric: 'wool',
    defaultUpperColor: '#14171f',
    defaultLowerColor: '#14171f',
    defaultBottomId: 'female-trousers',
    description: 'Contoured notched-lapel women’s blazer, silk blouse, tie/scarf accent & tailored trousers.',
    available: true,
  },
  {
    id: 'female-blazer',
    gender: 'female',
    name: 'Blazer',
    categoryGroup: 'Suits & Tailoring',
    slot: 'top',
    archetype: 'blazer',
    recommendedFabric: 'wool',
    defaultUpperColor: '#7f1d1d',
    defaultLowerColor: '#14171f',
    defaultBottomId: 'female-trousers',
    description: 'Tailored single-breasted blazer contoured over crisp blouse & trousers.',
    available: true,
  },
  {
    id: 'female-shirt',
    gender: 'female',
    name: 'Shirt',
    categoryGroup: 'Shirts & Tops',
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
    categoryGroup: 'Shirts & Tops',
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
    categoryGroup: 'Shirts & Tops',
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
    categoryGroup: 'Shirts & Tops',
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
    description: 'High-waisted cigarette trousers tailored cleanly over heels.',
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
  {
    id: 'female-kurta',
    gender: 'female',
    name: 'Kurta',
    categoryGroup: 'Traditional Pakistani',
    slot: 'top',
    archetype: 'kurta',
    recommendedFabric: 'cotton',
    defaultUpperColor: '#38bdf8',
    defaultLowerColor: '#f8fafc',
    defaultBottomId: 'female-trousers',
    description: 'Tailored Pakistani straight kurta with side slits & embroidered neckline.',
    available: true,
  },
  {
    id: 'female-shalwar-kameez',
    gender: 'female',
    name: 'Shalwar Kameez',
    categoryGroup: 'Traditional Pakistani',
    slot: 'suit',
    archetype: 'shalwar-kameez',
    recommendedFabric: 'silk',
    defaultUpperColor: '#14532d',
    defaultLowerColor: '#f4efe6',
    description: 'Embroidered Pakistani Kameez paired with pleated Shalwar & draped dupatta.',
    available: true,
  },
  {
    id: 'female-pakistani-anarkali',
    gender: 'female',
    name: 'Traditional Pakistani Couture',
    categoryGroup: 'Traditional Pakistani',
    slot: 'full',
    archetype: 'anarkali',
    recommendedFabric: 'velvet',
    defaultUpperColor: '#7f1d1d',
    defaultLowerColor: '#f4efe6',
    description: 'Kalidar flared Anarkali pishwas with gold zari border & draped shoulder dupatta.',
    available: true,
  },
];

export function getGarmentsForGender(gender: AvatarGender): GarmentDefinition[] {
  return gender === 'male' ? MALE_GARMENTS : FEMALE_GARMENTS;
}

export function getGarmentById(id: string): GarmentDefinition | undefined {
  return MALE_GARMENTS.find((g) => g.id === id) || FEMALE_GARMENTS.find((g) => g.id === id);
}
