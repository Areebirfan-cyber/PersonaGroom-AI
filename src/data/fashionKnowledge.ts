import {
  CategoryId,
  AgeGroup,
  Gender,
  Language,
  StylingAdvice,
  StylePreference,
  AdviceRating,
  UserLearningProfile,
  SeasonOccasionFilter,
  CuratedOutfitOption,
  FormatMode,
} from '../types';

import { StudioIconKey } from '../components/StudioIcon';

export const SEASON_OCCASION_FILTERS: Array<{
  id: SeasonOccasionFilter;
  label: string;
  iconKey: StudioIconKey;
}> = [
  { id: 'all', label: 'All', iconKey: 'sparkles' },
  { id: 'summer_humid', label: 'Summer / Humid', iconKey: 'sun' },
  { id: 'winter_festive', label: 'Winter / Festive', iconKey: 'snowflake' },
  { id: 'wedding_season', label: 'Wedding Season', iconKey: 'gem' },
  { id: 'uni_daily', label: 'Uni & Daily', iconKey: 'graduation_cap' },
];

export interface CategoryItem {
  id: CategoryId;
  iconKey: StudioIconKey;
  label: string;
  prompt: string;
  desc: string;
  womenOnly?: boolean;
}

export const CATEGORIES: CategoryItem[] = [
  { id: 'color', iconKey: 'palette', label: 'Style Guide | اسٹائل مشورہ', prompt: 'Which colors suit my skin tone best?', desc: 'Easy color matching for your skin tone' },
  { id: 'festive', iconKey: 'sparkles', label: 'Festive & Wedding', prompt: 'Simple Eid and Nikkah outfit ideas with matching shoes', desc: 'Shaadi, Eid, Mehndi & Nikkah looks' },
  { id: 'casual', iconKey: 'shirt', label: 'Daily Casual & Fusion', prompt: 'Comfortable everyday kurta and modern outfit ideas', desc: 'Kurta with jeans & comfortable daily wear' },
  { id: 'budget', iconKey: 'coins', label: 'Budget Wardrobe (PKR)', prompt: 'Help me build a smart wardrobe under PKR 15,000', desc: 'Smart clothes on a budget & bazaar tips' },
  { id: 'body', iconKey: 'ruler', label: 'Body Shape & Fit', prompt: 'What clothes fit my body shape best?', desc: 'Easy fit, shoulder & length tips' },
  { id: 'weather', iconKey: 'cloud_sun', label: 'Weather & Fabric', prompt: 'Best cool fabrics for hot Karachi summer weather', desc: 'Lawn, khaddar, karandi & wash-and-wear' },
  { id: 'shoes', iconKey: 'footprints', label: 'Shoes & Accessories', prompt: 'Which shoes and accessories look best with my outfit?', desc: 'Peshawari, khussas, watches & scents' },
  { id: 'jewelry', iconKey: 'gem', label: 'Jewelry & Ornaments', prompt: 'Simple Pakistani jewelry ideas (jhumkay, bangles, chokers) for weddings', desc: 'Kundan, polki, jhumkay & chooriyan', womenOnly: true },
  { id: 'grooming', iconKey: 'briefcase', label: 'Personality Grooming', prompt: 'Easy daily grooming tips for hair, beard, skin, and confidence', desc: 'Beard, hair, neat look & fragrance' },
];

export const AGE_GROUPS: Array<{ id: AgeGroup; label: string; sub: string }> = [
  { id: 'teen', label: 'Teens', sub: '13–17' },
  { id: 'uni', label: 'Young Adults', sub: '18–24' },
  { id: 'pro', label: 'Professionals', sub: '25–39' },
  { id: 'mature', label: 'Mature', sub: '40+' },
];

export const STYLE_PREFERENCES: Array<{
  id: StylePreference;
  label: string;
  sub: string;
  iconKey: StudioIconKey;
  vibe: string;
}> = [
  {
    id: 'traditional',
    label: 'Traditional Eastern',
    sub: 'Heritage Cuts',
    iconKey: 'landmark',
    vibe: 'Classic Pakistani cuts, clean embroidery, and timeless everyday elegance',
  },
  {
    id: 'fusion',
    label: 'Fusion / Modern',
    sub: 'Modern Mix',
    iconKey: 'zap',
    vibe: 'Kurta with straight jeans or chinos, clean white sneakers, and light overshirts',
  },
  {
    id: 'luxury',
    label: 'Formal / Executive',
    sub: 'Neat & Dressy',
    iconKey: 'crown',
    vibe: 'Rich raw silk, Banarsi cloth, neat suits, fancy waistcoats, and deep wedding colors',
  },
  {
    id: 'minimalist',
    label: 'Casual Daily',
    sub: 'Clean & Everyday',
    iconKey: 'leaf',
    vibe: 'Simple everyday cuts, cool plain colors, one-color outfits, and all-day comfort',
  },
];

/**
 * Image Prompt Sanitizer:
 * Translates and condenses queries and advice into concise, pristine English fashion keywords.
 * NEVER passes raw conversational Roman Urdu or dialogue sentences (e.g. "AAP KE LIYE...").
 */
export function resolveEffectiveGender(
  prompt: string = '',
  explicitGender: Gender = 'auto'
): 'men' | 'women' | 'unisex' {
  if (explicitGender === 'men' || explicitGender === 'women' || explicitGender === 'unisex') {
    return explicitGender;
  }
  const p = (prompt || '').toLowerCase();
  const womenCues =
    /\b(women|woman|female|girl|bride|bridal|dulhan|baji|sis|sister|mother|ami|lehenga|lehnga|sharara|gharara|anarkali|saree|sari|kurti|dupatta|chiffon|organza|lawn\s*suit|jhumka|kundan|polki|matha\s*patti|chooriyan|bangles|heels|khussa|makeup|lipstick|eyeliner|kajal|mehendi|henna|ladies|zanana)\b/i;
  const menCues =
    /\b(men|man|male|boy|guy|groom|dulha|bhai|brother|father|abbu|sherwani|prince\s*coat|waistcoat|boski|latha|peshawari|beard|darhi|daari|mustache|cheekline|taper\s*fade|chinos|loafers|monk\s*strap|chelsea\s*boots|mardana|gentleman)\b/i;

  const isW = womenCues.test(p);
  const isM = menCues.test(p);
  if (isW && !isM) return 'women';
  if (isM && !isW) return 'men';
  return 'men';
}

export function resolveEffectiveAgeGroup(
  prompt: string = '',
  explicitAge: AgeGroup = 'auto'
): 'teen' | 'uni' | 'pro' | 'mature' {
  if (explicitAge === 'teen' || explicitAge === 'uni' || explicitAge === 'pro' || explicitAge === 'mature') {
    return explicitAge;
  }
  const p = (prompt || '').toLowerCase();
  const explicitAgeMatch =
    p.match(/\b(\d{1,2})\s*(?:age|yrs?|years?|yr|saal|sal|umr|umar|yo)\b/i) ||
    p.match(/\b(\d{1,2})\s*(?:year|yr|saal)[-\s]*old\b/i) ||
    p.match(/\b(?:age|umar|umr|i'm|im|i\s+am|meri\s+umar|meri\s+umr)\s*[:\-]?\s*(\d{1,2})\b/i);
  if (explicitAgeMatch && explicitAgeMatch[1]) {
    const yrs = parseInt(explicitAgeMatch[1], 10);
    if (yrs >= 10 && yrs <= 17) return 'teen';
    if (yrs >= 18 && yrs <= 24) return 'uni';
    if (yrs >= 25 && yrs <= 39) return 'pro';
    if (yrs >= 40 && yrs <= 99) return 'mature';
  }
  if (/\b(teen|teens|teenager|school|college|10|11|12|13|14|15|16|17|matric|o[-\s]?levels|a[-\s]?levels)\b/i.test(p)) return 'teen';
  if (/\b(office|corporate|interview|meeting|job|executive|boss|manager|clinic|25|26|27|28|30|32|35|38)\b/i.test(p)) return 'pro';
  if (/\b(uncle|aunt|aunty|father|mother|abbu|ami|senior|40|45|50|55|60|mature|elder)\b/i.test(p)) return 'mature';
  return 'uni';
}

export function sanitizeFashionImagePrompt(
  rawText: string,
  gender: Gender = 'auto',
  category?: CategoryId
): string {
  const text = (rawText || '').toLowerCase();
  const resolvedGender = resolveEffectiveGender(rawText, gender);

  // 1. Haircut, Beard, Grooming
  if (
    category === 'grooming' ||
    text.includes('hair') ||
    text.includes('fade') ||
    text.includes('taper') ||
    text.includes('beard') ||
    text.includes('darhi') ||
    text.includes('daari') ||
    text.includes('khat') ||
    text.includes('salon') ||
    text.includes('shave') ||
    text.includes('cut')
  ) {
    if (resolvedGender === 'women') {
      return 'Pakistani woman elegant hairstyle portrait photography studio lighting 8k';
    }
    if (text.includes('beard') || text.includes('darhi') || text.includes('khat')) {
      return 'Pakistani man sharp beard grooming portrait photography studio lighting 8k';
    }
    return 'Pakistani man taper fade beard grooming portrait photography studio lighting';
  }

  // 2. Perfume, Attar, Fragrance
  if (
    text.includes('attar') ||
    text.includes('perfume') ||
    text.includes('oud') ||
    text.includes('khushbu') ||
    text.includes('scent') ||
    text.includes('fragrance')
  ) {
    return 'Luxury royal oud perfume glass bottle aesthetic still life luxury product photography studio lighting';
  }

  // 3. Shoes & Footwear
  if (
    category === 'shoes' ||
    text.includes('shoe') ||
    text.includes('peshawari') ||
    text.includes('khussa') ||
    text.includes('chappal') ||
    text.includes('footwear') ||
    text.includes('loafer')
  ) {
    if (gender === 'women' || text.includes('khussa')) {
      return 'Handcrafted luxury Pakistani embroidered velvet khussa footwear product photography';
    }
    return 'Handcrafted double sole leather Peshawari chappal luxury product photography';
  }

  // 4. Traditional Jewelry & Ornaments
  if (
    category === 'jewelry' ||
    text.includes('jewel') ||
    text.includes('kundan') ||
    text.includes('polki') ||
    text.includes('jhumk') ||
    text.includes('mala') ||
    text.includes('necklace') ||
    text.includes('matha patti')
  ) {
    return 'Pakistani traditional bridal Kundan gold jewelry jhumkay portrait fashion photography 8k';
  }

  // 5. Etiquette / Demeanor
  if (text.includes('etiquette') || text.includes('manner') || text.includes('poise') || text.includes('walk')) {
    return resolvedGender === 'women'
      ? 'Sophisticated Pakistani woman formal graceful portrait photography studio lighting'
      : 'Distinguished Pakistani gentleman formal graceful portrait photography studio lighting';
  }

  // 6. Clothing / Couture: Extract clean English garment, color, and fabric keywords
  const subject = resolvedGender === 'women' ? 'Pakistani woman fashion model' : 'Pakistani man fashion model';

  let garment = resolvedGender === 'women' ? 'embroidered shalwar kameez' : 'tailored kurta';
  if (text.includes('sherwani')) garment = 'royal sherwani';
  else if (text.includes('prince coat')) garment = 'structured prince coat';
  else if (text.includes('waistcoat')) garment = 'structured waistcoat';
  else if (text.includes('lehenga') || text.includes('lehnga')) garment = 'bridal embroidered lehenga';
  else if (text.includes('gharara') || text.includes('sharara')) garment = 'flared festive sharara';
  else if (text.includes('anarkali') || text.includes('kalidar')) garment = 'flowing kalidar anarkali';
  else if (text.includes('sari') || text.includes('saree')) garment = 'chiffon silk saree';
  else if (text.includes('kurti')) garment = 'contemporary kurti tunic';
  else if (text.includes('kurta')) garment = 'embroidered kurta';

  let color = 'rich heritage palette';
  if (text.includes('navy') || text.includes('blue') || text.includes('neela')) color = 'royal navy blue';
  else if (text.includes('emerald') || text.includes('green') || text.includes('sabz')) color = 'emerald green';
  else if (text.includes('maroon') || text.includes('burgundy') || text.includes('ruby')) color = 'deep ruby maroon';
  else if (text.includes('black') || text.includes('kala') || text.includes('siah')) color = 'jet black';
  else if (text.includes('white') || text.includes('ivory') || text.includes('safed') || text.includes('latha')) color = 'crisp ivory white';
  else if (text.includes('gold') || text.includes('sunheri') || text.includes('mustard') || text.includes('amber')) color = 'antique gold zari';
  else if (text.includes('pink') || text.includes('gulabi') || text.includes('blush') || text.includes('peach')) color = 'blush pink';
  else if (text.includes('olive') || text.includes('mehendi') || text.includes('khaki')) color = 'olive green';

  let fabric = '';
  if (text.includes('velvet') || text.includes('makhmal')) fabric = 'plush velvet';
  else if (text.includes('silk') || text.includes('boski') || text.includes('resham')) fabric = 'raw silk';
  else if (text.includes('brocade') || text.includes('banarsi') || text.includes('jamawar')) fabric = 'Banarsi brocade';
  else if (text.includes('chiffon') || text.includes('organza')) fabric = 'fine organza';
  else if (text.includes('cotton') || text.includes('latha') || text.includes('lawn')) fabric = 'fine cotton';

  const fabricClause = fabric ? `with ${fabric}` : '';
  return `High quality ${subject} wearing Pakistani ${garment} in ${color} ${fabricClause}, professional studio lighting, 8k resolution fashion photography`.replace(/\s+/g, ' ').trim();
}

export function extractDynamicImagePrompt(
  advice: StylingAdvice,
  gender: Gender = 'auto',
  ageGroup: AgeGroup = 'auto'
): {
  dynamicPrompt: string;
  imageUrl: string;
  fallbackUrl: string;
  categoryKeywords: string;
} {
  const combinedText = `${advice.intro || ''} ${advice.top || ''} ${advice.bottom || ''} ${advice.accessories || ''}`;
  const resolvedGender = resolveEffectiveGender(combinedText, gender);
  const resolvedAge = resolveEffectiveAgeGroup(combinedText, ageGroup);
  const dynamicPrompt = sanitizeFashionImagePrompt(combinedText, resolvedGender, advice.category);
  const isFemale = resolvedGender === 'women';
  let localAsset = isFemale ? '/assets/women_festive.jpg' : '/assets/men_festive.jpg';
  if (advice.category === 'casual') {
    localAsset = isFemale ? '/assets/women_casual.jpg' : '/assets/men_casual.jpg';
  } else if (advice.category === 'jewelry' && isFemale) {
    localAsset = '/assets/women_jewelry.jpg';
  } else if (advice.category === 'shoes') {
    localAsset = '/assets/shoes_craft.jpg';
  } else if (advice.category === 'color') {
    localAsset = '/assets/colors.jpg';
  }

  return {
    dynamicPrompt,
    imageUrl: localAsset,
    fallbackUrl: isFemale ? '/assets/women_festive.jpg' : '/assets/men_festive.jpg',
    categoryKeywords: `${resolvedGender},${resolvedAge},${advice.category || 'fashion'}`,
  };
}

export function resolveLookImage(
  advice: StylingAdvice,
  gender: Gender,
  _userPrompt: string = '',
  ageGroup: AgeGroup = 'uni'
): { src: string; caption: string; fallbackSrc: string; prompt: string; categoryKeywords: string } {
  const { dynamicPrompt, imageUrl, fallbackUrl, categoryKeywords } = extractDynamicImagePrompt(
    advice,
    gender,
    ageGroup
  );

  const cleanTop = (advice.top || 'Pakistani Outfit').split(';')[0].slice(0, 45).trim();
  return {
    src: imageUrl,
    fallbackSrc: fallbackUrl,
    prompt: dynamicPrompt,
    categoryKeywords,
    caption: `Style preview · ${cleanTop}`,
  };
}

const BILINGUAL_PLACEHOLDER = 'Ask your question... | اپنا سوال لکھیں';

type UITranslationPack = {
  welcomeTitle: string;
  welcomeDesc: string;
  topWear: string;
  bottomWear: string;
  footwear: string;
  accessories: string;
  colorLogic: string;
  fabricLabel: string;
  darziCut: string;
  budgetRange: string;
  whereToBuy: string;
  inputPlaceholder: string;
  voiceActive: string;
  voiceListen: string;
  attachPhoto: string;
  saveLook: string;
  saved: string;
  exportDarzi: string;
  askFollowUp: string;
  viewLookbook: string;
  colorStudio: string;
  budgetPlanner: string;
  jewelryOption: string;
  jewelryAccessories: string;
  stylePreferenceLabel: string;
  rateLook: string;
  rateHelpText: string;
  feedbackSaved: string;
  stylistMemoryTitle: string;
  stylistMemorySubtitle: string;
  satisfactionRate: string;
  totalRatedLooks: string;
  tellStylist: string;
  changeRating: string;
  clearMemory: string;
};

const BASE_UR_UI: UITranslationPack = {
  welcomeTitle: 'پرسونا گروم اے آئی',
  welcomeDesc:
    'السلام علیکم! پرسونا گروم اے آئی میں خوش آمدید۔ بس یہ بتائیں کہ آپ کس تقریب میں جا رہے ہیں، آپ کی عمر کیا ہے اور آپ کو کیسے کپڑے پسند ہیں — میں آپ کو بالکل آسان الفاظ میں اچھا لباس اور سنورنے کے طریقے بتاؤں گا۔',
  topWear: 'اوپر کا کپڑا (کرتا / قمیض)',
  bottomWear: 'نیچے کا کپڑا (شلوار / ٹراؤزر)',
  footwear: 'جوتے (چپل / کھسہ)',
  accessories: 'گھڑی، چیزیں اور خوشبو',
  colorLogic: 'آپ کی رنگت کے مطابق بہترین رنگ',
  fabricLabel: 'آرام دہ کپڑا',
  darziCut: 'درزی کے لیے آسان سلائی ہدایات',
  budgetRange: 'اندازاً خرچہ (پاکستانی روپے)',
  whereToBuy: 'کہاں سے خریدیں (بازار اور دکانیں)',
  inputPlaceholder: BILINGUAL_PLACEHOLDER,
  voiceActive: 'سن رہا ہے...',
  voiceListen: 'بول کر پوچھیں',
  attachPhoto: 'لباس یا کپڑے کی تصویر لگائیں',
  saveLook: 'محفوظ کریں',
  saved: 'وارڈروب میں محفوظ',
  exportDarzi: 'درزی پرچی (ٹیلر سلپ)',
  askFollowUp: 'مزید آسان سوالات',
  viewLookbook: 'میری محفوظ کردہ لوکس',
  colorStudio: 'رنگ اور جلد کی رہنمائی',
  budgetPlanner: 'بجٹ آؤٹ فٹ پلانر',
  jewelryOption: 'زیور اور جھمکے',
  jewelryAccessories: 'زیور، چیزیں اور خوشبو',
  stylePreferenceLabel: 'آپ کا پسندیدہ انداز',
  rateLook: 'اس مشورے کو ریٹ کریں',
  rateHelpText: 'یہ رائے آپ کی پسند یاد رکھنے کے لیے محفوظ کی جاتی ہے',
  feedbackSaved: 'محفوظ ہو گیا',
  stylistMemoryTitle: 'محفوظ کردہ اسٹائل نوٹس',
  stylistMemorySubtitle: 'صرف وہ پسند اور نوٹس جو آپ نے خود لکھے ہیں',
  satisfactionRate: 'پسند کی شرح',
  totalRatedLooks: 'کل ریٹ کردہ مشورے',
  tellStylist: 'اگلے مشورے کو بہتر بنانے کے لیے مختصر نوٹ لکھیں...',
  changeRating: 'ریٹنگ بدلیں',
  clearMemory: 'نوٹس صاف کریں',
};

export const UI_TRANSLATIONS: Record<Language, UITranslationPack> = {
  en: {
    welcomeTitle: 'PersonaGroom AI',
    welcomeDesc: 'Welcome! Tell me what event you are going to, your age, or what clothes you enjoy — I will suggest simple, good-looking outfits and easy grooming tips anyone can follow.',
    topWear: 'Top (Shirt / Kurta)',
    bottomWear: 'Bottom (Shalwar / Pants)',
    footwear: 'Shoes',
    accessories: 'Watch, Extras & Scent',
    colorLogic: 'Best Colors for Your Skin',
    fabricLabel: 'Comfortable Cloth (Fabric)',
    darziCut: 'Tailor (Darzi) Instructions',
    budgetRange: 'Estimated Cost (PKR)',
    whereToBuy: 'Where to Buy (Markets & Shops)',
    inputPlaceholder: BILINGUAL_PLACEHOLDER,
    voiceActive: 'Listening...',
    voiceListen: 'Speak your question',
    attachPhoto: 'Upload a photo of your clothes or cloth',
    saveLook: 'Save This Look',
    saved: 'Saved in Wardrobe',
    exportDarzi: 'Tailor (Darzi) Slip',
    askFollowUp: 'Quick Next Steps',
    viewLookbook: 'My Saved Looks',
    colorStudio: 'Skin & Color Guide',
    budgetPlanner: 'Budget Outfit Planner',
    jewelryOption: 'Jewelry & Earrings',
    jewelryAccessories: 'Jewelry, Extras & Scent',
    stylePreferenceLabel: 'Your Style Mood',
    rateLook: 'Rate This Advice',
    rateHelpText: 'Optional note saved on your device to remember what you like',
    feedbackSaved: 'Saved',
    stylistMemoryTitle: 'Saved Style Notes',
    stylistMemorySubtitle: 'Ratings and notes you shared',
    satisfactionRate: 'Helpful Score',
    totalRatedLooks: 'Looks Rated',
    tellStylist: 'Add a quick note about what you want changed (optional)...',
    changeRating: 'Change Rating',
    clearMemory: 'Clear Saved Notes',
  },
  roman: {
    welcomeTitle: 'PersonaGroom AI',
    welcomeDesc: 'Assalam-o-Alaikum! PersonaGroom AI mein khush aamdeed. Bas apna event, umar aur pasand batayein — main aap ko bilkul asaan aur saaf lafzon mein behtareen kapray aur tayyar hone ke tips bataunga.',
    topWear: 'Oopar ka Kapra (Kurta / Kameez)',
    bottomWear: 'Neeche ka Kapra (Shalwar / Trouser)',
    footwear: 'Joote (Chappal / Khussa)',
    accessories: 'Ghadi, Cheezein aur Khushboo',
    colorLogic: 'Aap Ke Rang Ke Mutabiq Colors',
    fabricLabel: 'Aaramdeh Kapra (Fabric)',
    darziCut: 'Darzi Ke Liye Asaan Silai Tips',
    budgetRange: 'Andaza Kharcha (PKR)',
    whereToBuy: 'Kahan se Khareedein (Bazaar aur Shops)',
    inputPlaceholder: BILINGUAL_PLACEHOLDER,
    voiceActive: 'Sun raha hoon...',
    voiceListen: 'Bol kar poochein',
    attachPhoto: 'Kapray ya suit ki photo lagayein',
    saveLook: 'Look Save Karein',
    saved: 'Wardrobe mein save ho gaya',
    exportDarzi: 'Darzi Parchi (Tailor Slip)',
    askFollowUp: 'Agle Asaan Sawal',
    viewLookbook: 'Meri Saved Looks',
    colorStudio: 'Rang aur Skin Guide',
    budgetPlanner: 'Budget Outfit Planner',
    jewelryOption: 'Zewar aur Jhumkay',
    jewelryAccessories: 'Zewar, Cheezein aur Khushboo',
    stylePreferenceLabel: 'Aap Ka Style Mood',
    rateLook: 'Is Mashwaray ko Rate Karein',
    rateHelpText: 'Optional note jo aap ki pasand yaad rakhne ke liye save hota hai',
    feedbackSaved: 'Save ho gaya',
    stylistMemoryTitle: 'Saved Style Notes',
    stylistMemorySubtitle: 'Sirf woh pasand aur notes jo aap ne khud diye hain',
    satisfactionRate: 'Pasand ki Sharah',
    totalRatedLooks: 'Total Rated Looks',
    tellStylist: 'Agli baar behtar mashwaray ke liye chhota sa note likhein...',
    changeRating: 'Rating Badlein',
    clearMemory: 'Saved Notes Saaf Karein',
  },
  ur: BASE_UR_UI,
  en_ur: {
    welcomeTitle: 'PersonaGroom AI | پرسونا گروم',
    welcomeDesc:
      'Welcome! Tell me your event, age, and style — I will guide you in simple English & Urdu. | خوش آمدید! اپنی عمر، تقریب یا سوال لکھیں — آسان انگریزی اور اردو میں مشورہ حاصل کریں۔',
    topWear: 'Top | اوپر کا کپڑا (Kurta / Shirt)',
    bottomWear: 'Bottom | نیچے کا کپڑا (Shalwar / Pants)',
    footwear: 'Shoes | جوتے (Chappal / Khussa)',
    accessories: 'Watch & Scent | گھڑی اور خوشبو',
    colorLogic: 'Best Colors | بہترین رنگ',
    fabricLabel: 'Fabric | آرام دہ کپڑا',
    darziCut: 'Tailor Notes | درزی ہدایات',
    budgetRange: 'Budget | بجٹ (PKR)',
    whereToBuy: 'Where to Buy | خریداری کی جگہ',
    inputPlaceholder: BILINGUAL_PLACEHOLDER,
    voiceActive: 'Listening | سن رہا ہے...',
    voiceListen: 'Speak | بول کر پوچھیں',
    attachPhoto: 'Attach Photo | تصویر لگائیں',
    saveLook: 'Save Look | محفوظ کریں',
    saved: 'Saved | محفوظ ہو گیا',
    exportDarzi: 'Darzi Slip | درزی پرچی',
    askFollowUp: 'Quick Next Steps | اگلے سوالات',
    viewLookbook: 'Saved Looks | محفوظ لباس',
    colorStudio: 'Color Guide | رنگوں کی رہنمائی',
    budgetPlanner: 'Budget Planner | بجٹ پلانر',
    jewelryOption: 'Jewelry | زیورات',
    jewelryAccessories: 'Jewelry & Scent | زیورات اور خوشبو',
    stylePreferenceLabel: 'Style | انداز',
    rateLook: 'Rate Advice | مشورے کی رائے',
    rateHelpText: 'Saved locally | آپ کی پسند یاد رکھنے کے لیے محفوظ',
    feedbackSaved: 'Saved | محفوظ',
    stylistMemoryTitle: 'Saved Notes | محفوظ نوٹس',
    stylistMemorySubtitle: 'Your preferences | آپ کی پسند',
    satisfactionRate: 'Helpful Score | پسند کی شرح',
    totalRatedLooks: 'Rated Looks | کل ریٹنگ',
    tellStylist: 'Add note | مختصر نوٹ لکھیں...',
    changeRating: 'Change | تبدیل کریں',
    clearMemory: 'Clear Notes | صاف کریں',
  },
  punjabi: {
    ...BASE_UR_UI,
    welcomeTitle: 'پرسونا گروم اے آئی • پنجابی',
    welcomeDesc:
      'السلام علیکم! پرسونا گروم اے آئی وچ جی آیاں نوں۔ بس ایہہ دسو کہ تسی کیہڑی تقریب تے جا رہے او، تہاڈی عمر کیہ اے تے تہانوں کیہو جیہے کپڑے پسند نیں — میں تہانوں بالکل سوکھے لفظاں وچ چنگا لباس تے سنورن دے طریقے دساں گا۔',
  },
  sindhi: {
    ...BASE_UR_UI,
    welcomeTitle: 'پرسونا گروم اے آئی • سنڌي',
    welcomeDesc:
      'السلام عليڪم! پرسونا گروم اي آءِ ۾ ڀليڪار. بس اهو ٻڌايو ته توهان ڪهڙي تقريب ۾ وڃي رهيا آهيو، توهان جي عمر ڇا آهي ۽ توهان کي ڪهڙا ڪپڙا پسند آهن — مان توهان کي بلڪل سادن لفظن ۾ سٺو لباس ۽ سنورڻ جا طريقا ٻڌائيندس.',
  },
  pashto: {
    ...BASE_UR_UI,
    welcomeTitle: 'پرسونا گروم اے آئی • پښتو',
    welcomeDesc:
      'السلام علیکم! پرسونا ګروم اې آی ته ښه راغلاست. یوازې دا ووایاست چې تاسو کومې غونډې ته ځئ، عمر مو څومره دی او کوم ډول جامې مو خوښېږي — زه به درته په ډېرو اسانه ټکو کې د ښه لباس او سینګار لارې وښیم.',
  },
  balochi: {
    ...BASE_UR_UI,
    welcomeTitle: 'پرسونا گروم اے آئی • بلوچی',
    welcomeDesc:
      'السلام علیکم! پرسونا گروم اے آئی ءَ وش آتک ئے۔ بس همے بگو کہ تو کجام مراگش ءَ روگ ءَ ئے، تئی عمر چنچو انت ءُ ترا چہ وڑیں گُد دوست بنت — من ترا باز آسانیں گالاں گوں شرّیں گُد ءُ سمبہگ ءِ راہ ءَ شون دیاں۔',
  },
  saraiki: {
    ...BASE_UR_UI,
    welcomeTitle: 'پرسونا گروم اے آئی • سرائیکی',
    welcomeDesc:
      'السلام علیکم! پرسونا گروم اے آئی وچ جی آیاں نوں۔ بس ایہو ڈسو جو تساں کیہڑی تقریب تے ویندے پئے او، تہاڈی عمر کیا ہے تے تہاکوں کیہو جیہے کپڑے پسند ہن — میں تہاکوں بالکل سوکھے لفظاں وچ چنگا لباس تے سنورن دے طریقے ڈسیساں۔',
  },
  hindko: { ...BASE_UR_UI, welcomeTitle: 'پرسونا گروم اے آئی • ہندکو' },
  kashmiri: { ...BASE_UR_UI, welcomeTitle: 'پرسونا گروم اے آئی • کشمیری' },
  brahui: { ...BASE_UR_UI, welcomeTitle: 'پرسونا گروم اے آئی • براہوئی' },
  shina: { ...BASE_UR_UI, welcomeTitle: 'پرسونا گروم اے آئی • شینا' },
  balti: { ...BASE_UR_UI, welcomeTitle: 'پرسونا گروم اے آئی • بلتی' },
  hi: {
    welcomeTitle: 'पर्सोनाग्रूम AI',
    welcomeDesc: 'नमस्ते! पर्सोनाग्रूम AI में आपका स्वागत है। बस बताएं कि आप किस कार्यक्रम में जा रहे हैं, आपकी उम्र क्या है और आपको कैसे कपड़े पसंद हैं — मैं आपको बिल्कुल आसान शब्दों में अच्छे कपड़े और तैयार होने के टिप्स बताऊँगा।',
    topWear: 'ऊपर का कपड़ा (कुर्ता / कमीज़)',
    bottomWear: 'नीचे का कपड़ा (सलवार / पैंट)',
    footwear: 'जूते (चप्पल / जूती)',
    accessories: 'घड़ी, चीज़ें और ख़ुशबू',
    colorLogic: 'आपकी त्वचा के अनुसार सही रंग',
    fabricLabel: 'आरामदायक कपड़ा',
    darziCut: 'दर्ज़ी के लिए आसान सिलाई टिप्स',
    budgetRange: 'अनुमानित खर्च (PKR)',
    whereToBuy: 'कहाँ से खरीदें (बाज़ार और दुकानें)',
    inputPlaceholder: BILINGUAL_PLACEHOLDER,
    voiceActive: 'सुन रहा हूँ...',
    voiceListen: 'बोलकर पूछें',
    attachPhoto: 'कपड़े या ड्रेस की फोटो लगाएं',
    saveLook: 'सेव करें',
    saved: 'वॉर्डरोब में सेव हो गया',
    exportDarzi: 'दर्ज़ी पर्ची (टेलर स्लिप)',
    askFollowUp: 'आगे के आसान सवाल',
    viewLookbook: 'मेरी सेव की गई लुक्स',
    colorStudio: 'रंग और स्किन गाइड',
    budgetPlanner: 'बजट आउटफिट प्लानर',
    jewelryOption: 'गहने और झुमके',
    jewelryAccessories: 'गहने, चीज़ें और ख़ुशबू',
    stylePreferenceLabel: 'आपका पसंदीदा अंदाज़',
    rateLook: 'इस सलाह को रेट करें',
    rateHelpText: 'यह नोट आपकी पसंद याद रखने के लिए सेव होता है',
    feedbackSaved: 'सेव हो गया',
    stylistMemoryTitle: 'सेव किए गए स्टाइल नोट्स',
    stylistMemorySubtitle: 'वे रेटिंग और नोट्स जो आपने खुद दिए हैं',
    satisfactionRate: 'पसंद का स्कोर',
    totalRatedLooks: 'कुल रेटेड सलाह',
    tellStylist: 'अगली सलाह को और बेहतर बनाने के लिए छोटा नोट लिखें...',
    changeRating: 'रेटिंग बदलें',
    clearMemory: 'नोट्स साफ़ करें',
  },
};

export interface FeedbackTagConfig {
  id: string;
  iconKey: StudioIconKey;
  label: Partial<Record<Language, string>>;
  type: 'positive' | 'negative';
}

export const FEEDBACK_TAGS: FeedbackTagConfig[] = [
  // Positive tags (for 4-5 stars)
  {
    id: 'perfect_colors',
    iconKey: 'palette',
    label: {
      en: 'Great Color Choices',
      roman: 'Zabardast Rang Contrast',
      ur: 'بہترین رنگوں کا انتخاب',
      hi: 'बेहतरीन रंगों का तालमेल',
    },
    type: 'positive',
  },
  {
    id: 'great_darzi_cut',
    iconKey: 'scissors',
    label: {
      en: 'Master Darzi Cut',
      roman: 'Darzi Cut Bohot Kaam Ka Hai',
      ur: 'سلائی و کٹنگ کی بہترین ہدایات',
      hi: 'दर्ज़ी कट और फिटिंग शानदार है',
    },
    type: 'positive',
  },
  {
    id: 'loved_fabric',
    iconKey: 'layers',
    label: {
      en: 'Loved Fabric Choice',
      roman: 'Kapray ki Recommendation Achi Lagi',
      ur: 'کپڑے کا انتخاب پسند آیا',
      hi: 'कपड़े का सुझाव पसंद आया',
    },
    type: 'positive',
  },
  {
    id: 'accurate_budget',
    iconKey: 'coins',
    label: {
      en: 'Realistic Budget & Market',
      roman: 'Bazaar aur Budget Munasib Hai',
      ur: 'مناسب بجٹ اور درست مارکیٹ',
      hi: 'सही बजट और बाज़ार सुझाव',
    },
    type: 'positive',
  },
  {
    id: 'authentic_pakistani',
    iconKey: 'award',
    label: {
      en: 'Authentic Heritage Vibe',
      roman: 'Khaalis Pakistani Elegance',
      ur: 'خالص روایتی پاکستانی وقار',
      hi: 'असली पारंपरिक अंदाज़',
    },
    type: 'positive',
  },

  // Negative tags (for 1-3 stars)
  {
    id: 'too_expensive',
    iconKey: 'circle_dollar',
    label: {
      en: 'Too Expensive',
      roman: 'Range se Mehnga Hai',
      ur: 'بجٹ سے کافی زیادہ ہے',
      hi: 'बजट से काफ़ी महँगा है',
    },
    type: 'negative',
  },
  {
    id: 'too_casual',
    iconKey: 'moon',
    label: {
      en: 'Too Simple / Casual',
      roman: 'Bohot Zyada Simple Hai',
      ur: 'بہت زیادہ سادہ یا غیر رسمی ہے',
      hi: 'काफ़ी ज़्यादा सिंपल / कैज़ुअल है',
    },
    type: 'negative',
  },
  {
    id: 'too_heavy',
    iconKey: 'crown',
    label: {
      en: 'Too Heavy / Flashy',
      roman: 'Zyada Bharakdar ya Heavy Hai',
      ur: 'بہت زیادہ بھاری یا شوخ ہے',
      hi: 'बहुत ज़्यादा भारी या भड़कीला है',
    },
    type: 'negative',
  },
  {
    id: 'impractical_fabric',
    iconKey: 'sun',
    label: {
      en: 'Impractical Fabric for Season',
      roman: 'Mausam ke Mutabiq Kapra Theek Nahi',
      ur: 'موسم کے لحاظ سے غیر عملی فیبرک',
      hi: 'मौसम के हिसाब से कपड़ा सही नहीं',
    },
    type: 'negative',
  },
  {
    id: 'colors_mismatched',
    iconKey: 'alert',
    label: {
      en: 'Did Not Like Color Combination',
      roman: 'Rang Pasand Nahi Aaye',
      ur: 'رنگوں کا امتزاج پسند نہیں آیا',
      hi: 'रंगों का कॉम्बिनेशन पसंद नहीं आया',
    },
    type: 'negative',
  },
];

export function calculateLearningProfile(ratings: AdviceRating[]): UserLearningProfile {
  if (!ratings || ratings.length === 0) {
    return {
      totalRatings: 0,
      averageScore: 0,
      satisfactionRate: 0,
      topLikedTags: [],
      topDislikedTags: [],
      likedElements: [],
      dislikedElements: [],
      recentNotes: [],
    };
  }

  const total = ratings.length;
  const sum = ratings.reduce((acc, r) => acc + r.score, 0);
  const avg = Number((sum / total).toFixed(1));
  const satisfiedCount = ratings.filter((r) => r.score >= 4).length;
  const satisfactionRate = Math.round((satisfiedCount / total) * 100);

  const tagCounts: Record<string, { count: number; type: 'positive' | 'negative' }> = {};
  const liked: string[] = [];
  const disliked: string[] = [];
  const notes: string[] = [];

  for (const r of ratings) {
    if (r.comment && r.comment.trim()) {
      notes.push(r.comment.trim());
    }

    if (r.score >= 4) {
      if (r.adviceHighlights.fabric) liked.push(r.adviceHighlights.fabric);
      if (r.adviceHighlights.top) liked.push(r.adviceHighlights.top.slice(0, 80));
      if (r.adviceHighlights.color) liked.push(r.adviceHighlights.color.slice(0, 60));
    } else if (r.score <= 2) {
      if (r.adviceHighlights.fabric) disliked.push(r.adviceHighlights.fabric);
      if (r.adviceHighlights.top) disliked.push(r.adviceHighlights.top.slice(0, 80));
    }

    for (const tag of r.tags) {
      const config = FEEDBACK_TAGS.find((t) => t.id === tag);
      const type = config?.type || (r.score >= 4 ? 'positive' : 'negative');
      if (!tagCounts[tag]) {
        tagCounts[tag] = { count: 0, type };
      }
      tagCounts[tag].count++;
    }
  }

  const topLikedTags = Object.entries(tagCounts)
    .filter(([_, v]) => v.type === 'positive')
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 5)
    .map(([tag, v]) => ({ tag, count: v.count }));

  const topDislikedTags = Object.entries(tagCounts)
    .filter(([_, v]) => v.type === 'negative')
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 5)
    .map(([tag, v]) => ({ tag, count: v.count }));

  return {
    totalRatings: total,
    averageScore: avg,
    satisfactionRate,
    topLikedTags,
    topDislikedTags,
    likedElements: Array.from(new Set(liked)).slice(0, 6),
    dislikedElements: Array.from(new Set(disliked)).slice(0, 6),
    recentNotes: notes.slice(-5),
  };
}

export interface QuickPromptScenario {
  label: string;
  iconKey: StudioIconKey;
  title: string;
  subtitle: string;
  categoryTag: string;
  prompt: string;
  occasionGroups: SeasonOccasionFilter[];
  womenOnly?: boolean;
  menOnly?: boolean;
}

export const QUICK_PROMPTS: QuickPromptScenario[] = [
  {
    label: 'Nikkah Day Look',
    iconKey: 'sparkles',
    title: 'Nikkah Day Look',
    subtitle: 'Simple white & cream outfits for daytime',
    categoryTag: 'Wedding Day',
    prompt: 'What simple white or cream shalwar kameez looks best for a daytime Nikkah? Share soft cloth, matching colors, shoes, easy hair and beard/grooming tips, and simple tailor notes.',
    occasionGroups: ['all', 'wedding_season', 'summer_humid'],
  },
  {
    label: 'Mehndi, Barat & Walima',
    iconKey: 'gem',
    title: 'Mehndi, Barat & Walima Plan',
    subtitle: 'Easy 3-day wedding outfit guide',
    categoryTag: 'Wedding Season',
    prompt: 'Help me pick simple outfits for Mehndi, Barat, and Walima with comfortable cloth, colors for wheatish (medium brown) skin, shoes, hair, light scent, and cost in PKR.',
    occasionGroups: ['all', 'wedding_season', 'winter_festive'],
  },
  {
    label: 'Earrings & Necklace Guide',
    iconKey: 'gem',
    title: 'Earrings & Necklace Guide',
    subtitle: 'Simple jewelry matching for parties',
    categoryTag: 'Jewelry',
    prompt: 'Which simple earrings and necklaces look best with my party dress, neckline, and light makeup?',
    occasionGroups: ['all', 'wedding_season', 'winter_festive'],
    womenOnly: true,
  },
  {
    label: 'Friday Jummah Look',
    iconKey: 'landmark',
    title: 'Friday Jummah Look',
    subtitle: 'Clean cotton kurta, shoes & light scent',
    categoryTag: 'Classic',
    prompt: 'Suggest 3–4 clean Friday kurta shalwar ideas for warm weather with soft cloth, collar style, Peshawari chappal (leather sandals), neat beard tips, and clean white musk scent.',
    occasionGroups: ['all', 'summer_humid', 'uni_daily'],
    menOnly: true,
  },
  {
    label: 'Winter Prince Coat & Shawl',
    iconKey: 'snowflake',
    title: 'Winter Wedding Outfit',
    subtitle: 'Warm wool, velvet & shawl ideas',
    categoryTag: 'Winter Festive',
    prompt: 'Suggest 3–4 warm winter wedding outfits using karandi (warm textured cloth), velvet, or a shawl with rich winter colors, matching shoes, warm scent, and simple tailor tips.',
    occasionGroups: ['winter_festive', 'wedding_season'],
  },
  {
    label: 'Hot & Humid Summer',
    iconKey: 'sun',
    title: 'Hot & Humid Summer',
    subtitle: 'Cool, sweat-friendly cotton & lawn',
    categoryTag: 'Summer Edit',
    prompt: 'What light cotton or lawn clothes keep me cool and neat in hot humid Karachi or Lahore weather, plus easy hair oil control and fresh daytime scents?',
    occasionGroups: ['all', 'summer_humid', 'uni_daily'],
  },
  {
    label: 'College & Daily Outfits',
    iconKey: 'graduation_cap',
    title: 'College & Daily Outfits',
    subtitle: 'Short kurta, straight pants & clean shoes',
    categoryTag: 'Daily Wear',
    prompt: 'Show 3–4 neat everyday college or office outfits under PKR 8,000 with easy grooming, fresh daily scent, watch, and comfortable shoes.',
    occasionGroups: ['all', 'uni_daily', 'summer_humid'],
  },
  {
    label: 'Outfits Under PKR 15k',
    iconKey: 'coins',
    title: 'Full Wardrobe Under PKR 15k',
    subtitle: 'Affordable mix-and-match clothes',
    categoryTag: 'Smart Budget',
    prompt: 'How can I build 4 mix-and-match outfits under PKR 15,000 with local market tips, tailor saving tips, and everyday shoes?',
    occasionGroups: ['all', 'uni_daily'],
  },
  {
    label: 'Best Colors for Wheatish Skin',
    iconKey: 'palette',
    title: 'Best Colors for Wheatish Skin',
    subtitle: 'Colors that brighten medium brown skin',
    categoryTag: 'Color Guide',
    prompt: 'What outfit colors and fabrics make wheatish (medium brown) skin look bright and fresh in daylight and wedding lights, with 3–4 sample looks?',
    occasionGroups: ['wedding_season', 'winter_festive'],
  },
];

export function detectCategory(text: string, defaultCat: CategoryId = 'casual'): CategoryId {
  const t = text.toLowerCase();
  const rules: Array<[CategoryId, RegExp]> = [
    ['festive', /eid|nikkah|nikah|wedding|shaadi|shadi|mehndi|barat|walima|dholki|mayun|party/],
    ['color', /colou?r|rang|skin|tone|shade|undertone|complexion|palette/],
    ['budget', /budget|pkr|rs|sasta|cheap|afford|price|kharch|bazaar/],
    ['body', /body|shape|fit|height|slim|heavy|petite|tall|fat|mota|patla|chota/],
    ['weather', /weather|summer|winter|garmi|sardi|fabric|lawn|khaddar|cotton|karandi|humidity|karachi|lahore/],
    ['jewelry', /jewel|jhumka|kundan|polki|bangle|choori|churi|necklace|earring|matha patti|payal|mala/],
    ['shoes', /shoe|joot|khussa|chappal|peshawari|sneaker|accessor|watch|bag/],
    ['grooming', /groom|personality|confiden|interview|office|beard|skin\s?care|hair|posture|attar|oud/],
    ['casual', /uni|casual|daily|college|school|office|routine|jeans/],
  ];

  for (const [cat, regex] of rules) {
    if (regex.test(t)) return cat;
  }
  return defaultCat;
}

export const FALLBACK_DATABASE: Record<
  CategoryId,
  Record<
    'men' | 'women' | 'unisex',
    {
      top: string;
      bottom: string;
      footwear: string;
      accessories: string;
      color: string;
      colorHexes: string[];
      fabricRecommendation: string;
      darziTip: string;
      estimatedBudgetPkr: string;
      marketLocations: string;
    }
  >
> = {
  festive: {
    men: {
      top: 'Mint or Ivory raw silk embroidered kurta; structured textured waistcoat in deep emerald or rich maroon with antique metal buttons.',
      bottom: 'Off-white crisp cotton-latha straight shalwar with knife pleats or tailored churidar pajama.',
      footwear: 'Handcrafted double-sole Noruzi Peshawari chappal in matte oxblood leather or gold-tilla embroidered velvet khussa.',
      accessories: 'Rose gold or brass waistcoat chain with brooch, classic brown leather watch, silk pocket square, and aged Oud/Amber attar.',
      color: 'Soft pastel base (Ivory/Mint) paired with a deep jewel waistcoat creates an aristocratic, photo-ready contrast.',
      colorHexes: ['#F5F5F0', '#1C3F3A', '#800020', '#C5A059'],
      fabricRecommendation: '4.5 Meters 80-count fine Egyptian cotton for kurta-shalwar + 1.5 Meters raw silk or Banarsi cloth for waistcoat.',
      darziTip: 'Ban collar (stand-up collar) with hidden (gum) patti, stud button cuffs, classic shalwar cut, and Regular fit. Leave Lambai, Kandha, Chhati & Bazu for the Darzi to measure in person.',
      estimatedBudgetPkr: 'PKR 8,500 – 16,000',
      marketLocations: 'J. / Amir Adnan (Mall) or Anarkali & Liberty Market (Lahore) / Tariq Road (Karachi)',
    },
    women: {
      top: 'Chikankari or tilla-embellished long kalidar kameez in blush peach or sage green, paired with an organza contrast dupatta with scalloped borders.',
      bottom: 'Flared sharara with gota patti border or straight silk cigarette trousers with cutwork hem.',
      footwear: 'Dabka-worked champagne gold khussa or delicate block-heel metallic sandals.',
      accessories: 'Traditional Kundan jhumkay, layered delicate mala, pearl ring, and velvet potli clutch.',
      color: 'Pastel base with jewel-toned accent dupatta (e.g. powder blush + wine red border) creates radiant depth.',
      colorHexes: ['#F7D8D5', '#2E6F62', '#D4AF37', '#722F37'],
      fabricRecommendation: '3-Piece Unstitched Suit (Pure chiffon or organza + dyed cotton silk inner lining so it is never see-through).',
      darziTip: 'Modest sweetheart neckline, flared sharara cut, full straight sleeves with neat trim, and handmade fabric loop buttons. Take physical Naap in person.',
      estimatedBudgetPkr: 'PKR 12,000 – 24,000',
      marketLocations: 'Bareeze / Sana Safinaz outlets, or Liberty Market (Lahore) / Rabi Center (Rawalpindi)',
    },
    unisex: {
      top: 'Unisex structured minimalist kurta in ivory or slate grey with self-embroidered tonal threadwork.',
      bottom: 'Tailored straight cotton trousers with ankle cuffs.',
      footwear: 'Neutral tan artisanal khussa with cushion insoles.',
      accessories: 'Pashmina shawl drape, vintage watch, and clean silver ring.',
      color: 'Matching cream and grey colors with one warm gold touch.',
      colorHexes: ['#EFECE6', '#2F3E46', '#D4AF37'],
      fabricRecommendation: 'Soft heavy linen or wash-and-wear cloth that stays wrinkle-free.',
      darziTip: 'Straight comfortable cut with clean stitching and side pockets.',
      estimatedBudgetPkr: 'PKR 6,500 – 12,000',
      marketLocations: 'Charcoal / Khaadi or Zainab Market (Karachi)',
    },
  },
  casual: {
    men: {
      top: 'Short cotton kurta in olive green, navy blue, or rust; or a loose linen shirt over a plain white t-shirt.',
      bottom: 'Neat tapered khaki chinos (cotton pants) or straight dark blue jeans.',
      footwear: 'Clean white leather sneakers or soft brown slip-on loafers.',
      accessories: 'Simple leather wristband, matte black watch, and everyday backpack.',
      color: 'Earthy top color (olive or brown) paired with plain light pants (cream or white) always looks fresh.',
      colorHexes: ['#4A5335', '#F4F1EA', '#1D2A44', '#C2A68C'],
      fabricRecommendation: '2.5 Meters 100% soft breathable cotton or light linen for short kurta.',
      darziTip: 'Rounded (gol) daman ending cleanly above mid-thigh, ban collar, open straight sleeves, and Regular comfortable fit.',
      estimatedBudgetPkr: 'PKR 3,500 – 7,500',
      marketLocations: 'Outfitters / Cougar / Rastah, or Panorama Centre (Lahore) / Zainab Market (Karachi)',
    },
    women: {
      top: 'A-line printed short kurti with loose sleeves or relaxed cotton tunic in warm yellow or indigo blue.',
      bottom: 'Off-white wide pants, straight jeans, or loose linen trousers.',
      footwear: 'Comfortable flat sandals or clean white sneakers.',
      accessories: 'Silver jhumka earrings, cloth tote bag, and light cotton scarf.',
      color: 'One bright printed shirt paired with plain white or beige pants keeps the look balanced.',
      colorHexes: ['#E76F51', '#264653', '#E9D8A6', '#FFFFFF'],
      fabricRecommendation: 'Soft lawn or breathable cotton.',
      darziTip: 'Keep sleeves 3/4 length with simple lace trim at the ends.',
      estimatedBudgetPkr: 'PKR 4,000 – 8,000',
      marketLocations: 'Sapphire / Khaadi prêt, or Karim Market (Lahore) / Tariq Road (Karachi)',
    },
    unisex: {
      top: 'Loose boxy cotton t-shirt or half-sleeve linen shirt in oat or forest green.',
      bottom: 'Comfortable wide-leg pants or relaxed jeans.',
      footwear: 'Clean canvas sneakers or leather sandals.',
      accessories: 'Crossbody bag, sunglasses, and simple silver chain.',
      color: 'Soft sand and cream colors with one green accent.',
      colorHexes: ['#D6CCC2', '#333333', '#588157'],
      fabricRecommendation: 'Soft thick cotton.',
      darziTip: 'Relaxed shoulder seam with comfortable loose sleeves.',
      estimatedBudgetPkr: 'PKR 4,000 – 7,000',
      marketLocations: 'Local markets / Outfitters / Breakout',
    },
  },
  color: {
    men: {
      top: 'For warm skin: Mustard, rust brown, olive green, dark green, warm cream. For cool skin: Navy blue, dark grey, ice blue, emerald.',
      bottom: 'Pair with dark grey, navy blue, or light brown pants.',
      footwear: 'Dark brown shoes with warm colors; black shoes with grey or cool colors.',
      accessories: 'Gold or brass watches suit warm colors; silver watches suit cool colors.',
      color: 'Medium brown (wheatish) skin looks bright in rich earthy greens, navy, and cream. Avoid very harsh neon shades.',
      colorHexes: ['#A0522D', '#2D5A27', '#E5A93C', '#2C3E50'],
      fabricRecommendation: 'Smooth cloth like Boski or fine cotton makes colors look rich and neat.',
      darziTip: 'Add a thin piping trim on the front button strip in a slightly darker shade.',
      estimatedBudgetPkr: 'PKR 5,000 – 11,000',
      marketLocations: 'Gul Ahmed / J. / Al-Karam outlets',
    },
    women: {
      top: 'For warm skin: Coral, yellow, teal, warm peach, rust. For cool skin: Royal blue, bright pink, lilac, dark green.',
      bottom: 'Matching colored pants or clean off-white trousers.',
      footwear: 'Beige, bronze, or soft gold khussas (flat shoes).',
      accessories: 'Warm gold jewelry for warm skin; pearls and silver jewelry for cool skin.',
      color: 'Easy color balance: most of your dress in one main color, dupatta in a matching shade, and simple bright jewelry.',
      colorHexes: ['#D97706', '#047857', '#F43F5E', '#FFFBEB'],
      fabricRecommendation: 'Soft raw silk or smooth cotton with a gentle shine.',
      darziTip: 'Match the inner lining cloth closely to the top cloth so the outer color stays true.',
      estimatedBudgetPkr: 'PKR 6,000 – 14,000',
      marketLocations: 'Nishat Linen / Sapphire / Anarkali Bazaars',
    },
    unisex: {
      top: 'Dark green, navy blue, and warm cream look good on almost every skin shade.',
      bottom: 'Dark grey or natural beige pants.',
      footwear: 'Tan brown or clean white shoes.',
      accessories: 'Keep rings, watch, and buckles in either all gold or all silver.',
      color: 'Quick check: green-looking wrist veins usually suit warm colors; blue-looking veins suit cool colors.',
      colorHexes: ['#0F4C3A', '#1A2A44', '#F4F1EA'],
      fabricRecommendation: 'Soft natural cotton or linen.',
      darziTip: 'Clean gum patti (hidden front button strip) keeps the front color neat.',
      estimatedBudgetPkr: 'PKR 4,500 – 9,000',
      marketLocations: 'Any cloth shop in local city bazaars',
    },
  },
  budget: {
    men: {
      top: '3-shirt mix-and-match set: 1 white cotton kurta, 1 navy kurta, 1 olive green kurta (about PKR 5,500 with stitching).',
      bottom: '1 off-white shalwar + 1 khaki pant (about PKR 3,500 total).',
      footwear: '1 brown Peshawari chappal (leather sandals) + 1 white sneakers (about PKR 4,000).',
      accessories: '1 silver watch + 1 brown leather belt (about PKR 2,000).',
      color: 'Sticking to Navy, White, Olive, and Khaki lets you mix and match 12+ different outfits easily.',
      colorHexes: ['#FFFFFF', '#1B2A4A', '#556B2F', '#C2B280'],
      fabricRecommendation: 'Cotton wash-and-wear cloth needs very little ironing and lasts a long time.',
      darziTip: 'Get 3 kurtas stitched together from your local tailor to save PKR 500–800 per suit.',
      estimatedBudgetPkr: 'PKR 14,000 – 15,000 total set',
      marketLocations: 'Ichhra & Anarkali (Lahore) / Zainab Market & Bolton Market (Karachi) / Raja Bazaar (Rwp)',
    },
    women: {
      top: 'Buy unstitched 2-piece or 3-piece lawn suits during sales (PKR 2,500–3,500 each), plus 2 plain kurtis.',
      bottom: '1 crisp white straight pant + 1 black trouser (you can wear them with 10+ shirts).',
      footwear: '1 soft gold khussa (flat shoe) + 1 everyday sandal (about PKR 3,500).',
      accessories: 'Silver jhumka earrings (PKR 600 locally) + 2 plain light chiffon dupattas.',
      color: 'Pick pretty prints for shirts and keep pants plain white or black so everything matches easily.',
      colorHexes: ['#FFFFFF', '#111111', '#B8860B', '#E07A5F'],
      fabricRecommendation: 'Soft lawn for summer; warm karandi or marina for winter.',
      darziTip: 'Ask your tailor for a clean straight stitch and buy simple lace from the local market to save money.',
      estimatedBudgetPkr: 'PKR 12,000 – 15,000 total set',
      marketLocations: 'End-of-season brand sales online / Liberty Market & Fortress (Lahore) / Gulf Shopping Mall (Karachi)',
    },
    unisex: {
      top: '4 simple shirts or kurtas in plain colors (white, grey, black, olive).',
      bottom: '2 versatile pants: 1 dark jeans + 1 straight cotton trouser.',
      footwear: '1 clean everyday sneaker.',
      accessories: 'Simple leather bracelet and cloth bag.',
      color: 'Plain basic colors match each other without any effort.',
      colorHexes: ['#F8F9FA', '#212529', '#6C757D'],
      fabricRecommendation: 'Soft durable cotton.',
      darziTip: 'Save one set of comfortable measurements with your trusted local tailor.',
      estimatedBudgetPkr: 'PKR 10,000 – 13,000',
      marketLocations: 'Local wholesale cloth markets',
    },
  },
  body: {
    men: {
      top: 'Tall/slim build: Wear a waistcoat or light chest pocket/embroidery. Broader build: Dark plain kurtas with clean shoulder seams.',
      bottom: 'Regular straight-fit pants or shalwar; avoid very tight pants.',
      footwear: 'Sturdy Peshawari chappals (sandals) or leather dress shoes balance a broader build.',
      accessories: 'Pick a watch size that fits your wrist: medium (38–40mm) for slim wrists, larger (42–44mm) for wider wrists.',
      color: 'Wearing one dark color from top to bottom (like dark navy) makes you look taller and slimmer.',
      colorHexes: ['#1C2833', '#2C3E50', '#566573'],
      fabricRecommendation: 'Medium-thick cotton or wash-and-wear cloth that holds a neat shape without clinging.',
      darziTip: 'For broad chests or arms, ask your tailor for 1.5 inches of extra comfort room at the chest and armhole.',
      estimatedBudgetPkr: 'PKR 6,000 – 12,000',
      marketLocations: 'Cambridge / Ismail Farid / Local tailor',
    },
    women: {
      top: 'Wider hips: A-line shirt (wider at the bottom). Fuller waist: Gentle V-neck long shirt. Shorter height: Knee-length straight kurti.',
      bottom: 'Straight pants or wide-leg trousers; avoid very puffy shalwars if you want a taller look.',
      footwear: 'Pointed-toe flats or beige heels help legs look longer.',
      accessories: 'Hang your dupatta straight down over one shoulder to look taller.',
      color: 'Lighter color shirt with darker pants draws attention upward toward your face.',
      colorHexes: ['#F39C12', '#2C3E50', '#ECF0F1'],
      fabricRecommendation: 'Soft flowing cloth like georgette or light viscose.',
      darziTip: 'Start the shirt side slits (chaak) right at your waist, not too low.',
      estimatedBudgetPkr: 'PKR 7,000 – 14,000',
      marketLocations: 'Sana Safinaz / Generation / Local boutique',
    },
    unisex: {
      top: 'Make sure the shoulder seam sits right at the edge of your shoulder, not drooping down.',
      bottom: 'Hem pants just above the top of your shoes so the cloth does not bunch up.',
      footwear: 'Matching shoe color to your pants makes your legs look longer.',
      accessories: 'Avoid overly huge bags if you have a smaller frame.',
      color: 'Wearing matching top and bottom colors creates a clean, taller look.',
      colorHexes: ['#2B2D42', '#8D99AE', '#EDF2F4'],
      fabricRecommendation: 'Soft linen or cotton twill.',
      darziTip: 'Always soak unstitched cotton in cold water before giving it to the tailor.',
      estimatedBudgetPkr: 'PKR 5,000 – 10,000',
      marketLocations: 'Charcoal / Local tailors',
    },
  },
  weather: {
    men: {
      top: 'Summer (Karachi/Lahore): 100% fine cotton lawn or Irish linen in white, ice blue, or mint. Winter: Khaddar, karandi, or tweed waistcoat.',
      bottom: 'Breathable latha cotton shalwar in summer; warm wool-blend trousers in winter.',
      footwear: 'Open-toe Peshawari chappal or leather sandals for summer; chelsea boots or oxfords for winter.',
      accessories: 'UV-blocking sunglasses & cotton gamcha for summer; pure wool pashmina shawl for winter.',
      color: 'Pastels and whites reflect heat in June; deep forest greens and velvets preserve visual warmth in December.',
      colorHexes: ['#E0F2FE', '#F0FDF4', '#1E293B'],
      fabricRecommendation: '4.5 Meters Pakistani cotton lawn (summer) or Kamalia Khaddar (winter).',
      darziTip: 'Relaxed fit with airy armholes, open straight sleeves for maximum summer airflow, and soaked/pre-shrunk cloth before cutting.',
      estimatedBudgetPkr: 'PKR 5,000 – 10,000',
      marketLocations: 'Kamalia Khaddar outlets / Gul Ahmed Lawn / Al-Karam Studio',
    },
    women: {
      top: 'Summer: 100% soft lawn, voile, or Swiss cambric with cotton malmal dupatta. Winter: Velvet kaftan or embroidered karandi suit.',
      bottom: 'Lightweight cambric cotton trousers in summer; warm raw silk or velvet in winter.',
      footwear: 'Breathable leather khussas or open slides in summer; closed suede pumps in winter.',
      accessories: 'Light chiffon or mulmul dupatta in summer; Kashmiri embroidered shawl in winter.',
      color: 'Icy pastels (lilac, sky blue, butter yellow) in summer; royal ruby and emerald in winter.',
      colorHexes: ['#FEF08A', '#BAE6FD', '#701A75'],
      fabricRecommendation: 'Swiss lawn with zero polyester content for hot humid weather.',
      darziTip: 'Avoid heavy synthetic embroidery on chest area during peak summer to avoid irritation.',
      estimatedBudgetPkr: 'PKR 6,500 – 15,000',
      marketLocations: 'Khaadi Lawn / Maria.B / Liberty Market (Lahore)',
    },
    unisex: {
      top: 'Natural plant fibres (cotton, linen) regulate temperature far better than polyester.',
      bottom: 'Relaxed airy cuts promote cross-breeze airflow.',
      footwear: 'Perforated leather or breathable canvas.',
      accessories: 'Bucket hat or light scarf.',
      color: 'Light reflective neutrals.',
      colorHexes: ['#F1F5F9', '#CBD5E1', '#475569'],
      fabricRecommendation: 'Pure combed cotton.',
      darziTip: 'French seams (gum silai) prevent chafing in sweaty weather.',
      estimatedBudgetPkr: 'PKR 4,000 – 8,000',
      marketLocations: 'Local fabric markets',
    },
  },
  shoes: {
    men: {
      top: 'Keep outfit minimal when shoes are the artistic focal point.',
      bottom: 'Slightly cropped trouser (above the ankle bone) to showcase footwear craft.',
      footwear: 'Core 4 pairs: 1 Kaptaan/Noruzi Peshawari (cultural), 1 Brown Loafer (smart), 1 White Sneaker (casual), 1 Black Oxford (formal).',
      accessories: 'Belt leather tone must match footwear leather tone exactly.',
      color: 'Brown leather pairs best with navy and earth tones; black leather pairs with grey and black.',
      colorHexes: ['#5C4033', '#111111', '#FFFFFF', '#8B4513'],
      fabricRecommendation: 'Full-grain cowhide leather or soft nappa leather for zero shoe-bite.',
      darziTip: 'Classic shalwar or straight trouser cut resting cleanly just above your shoe top so footwear shows neatly.',
      estimatedBudgetPkr: 'PKR 4,500 – 12,000 per pair',
      marketLocations: 'Borjan / Servis / Hush Puppies / Moti Bazaar (Rawalpindi) / Peshawar Qissa Khwani',
    },
    women: {
      top: 'A plain one-color outfit lets fancy shoes and jewelry stand out.',
      bottom: 'Ankle-length trousers to display delicate anklets and khussa work.',
      footwear: 'Core 3 pairs: 1 Dabka/Tilla Khussa (eastern events), 1 Block Heel in Nude/Gold (weddings), 1 Flat Slide (daily).',
      accessories: 'Traditional payal (anklet), matching clutch with footwear metallic finish.',
      color: 'Metallic footwear (champagne gold, pewter silver) acts as a neutral across 90% of eastern outfits.',
      colorHexes: ['#D4AF37', '#E5E4E2', '#C08081'],
      fabricRecommendation: 'Velvet or pure leather base with interior cotton foam lining.',
      darziTip: 'Ankle-length straight trouser cut resting cleanly above the ankle so embroidered shoes stay visible.',
      estimatedBudgetPkr: 'PKR 3,500 – 9,000',
      marketLocations: 'Soma Shoes / Dazzle by Sarah / Mochis of Anarkali (Lahore)',
    },
    unisex: {
      top: 'Clean minimalist upper half.',
      bottom: 'Well-measured tailored hemline.',
      footwear: 'High-quality leather loafers or retro court trainers.',
      accessories: 'Leather watch strap matching footwear tone.',
      color: 'Harmonize leather tones across all accessories.',
      colorHexes: ['#4A3728', '#FFFFFF', '#262626'],
      fabricRecommendation: 'Genuine breathable leather.',
      darziTip: 'Ensure pant cuff doesn’t drag on heel.',
      estimatedBudgetPkr: 'PKR 5,000 – 10,000',
      marketLocations: 'Servis / English Boot House (Karachi) / Hub Leather',
    },
  },
  grooming: {
    men: {
      top: 'Crisply pressed shirt or starched kurta — fit and neatness beat expensive designer tags every time.',
      bottom: 'Impeccably ironed trousers with sharp front crease.',
      footwear: 'Polished footwear, clean heels, and fresh socks.',
      accessories: 'Well-tamed beard lines (use beard oil + razor cheek line), manicured nails, and authentic Taif Rose or Oud attar.',
      color: 'Navy and crisp white project unmatched competence and trust in professional and personal settings.',
      colorHexes: ['#0A192F', '#FFFFFF', '#64FFDA'],
      fabricRecommendation: '100% two-ply cotton.',
      darziTip: 'Ensure collar fits comfortably with one finger space between collar and neck.',
      estimatedBudgetPkr: 'PKR 3,000 – 6,000 grooming products',
      marketLocations: 'J. Fragrances / Saeed Ghani / Dari Mooch / Local barbershop',
    },
    women: {
      top: 'A neat band collar (stand-up collar) kurta or fitted jacket over a kameez looks smart and tidy.',
      bottom: 'Straight, clean-cut cigarette trousers.',
      footwear: 'Closed pumps, neat mules, or clean flat khussas.',
      accessories: 'Small pearl studs, neat handbag, tidy eyebrows, and a light floral scent.',
      color: 'Soft everyday colors (light brown, soft pink, navy blue, off-white) look clean and graceful.',
      colorHexes: ['#484848', '#E6D7CD', '#2E3A59'],
      fabricRecommendation: 'Easy-care viscose or soft crepe silk that does not wrinkle easily.',
      darziTip: 'Add a small hidden shoulder snap button inside to keep dupatta and straps neatly in place.',
      estimatedBudgetPkr: 'PKR 4,000 – 8,000 grooming essentials',
      marketLocations: 'Lulusar / Generation / Saeed Ghani',
    },
    unisex: {
      top: 'Neat stitching, clean collar, and standing straight.',
      bottom: 'Freshly ironed with a neat bottom edge.',
      footwear: 'Clean, well-kept shoes.',
      accessories: 'Simple daily skin care: Mild face wash, light cream (moisturiser), and sunscreen (SPF50) for sun protection.',
      color: 'Clean, simple everyday colors.',
      colorHexes: ['#2B2B2B', '#EAEAEA', '#7A8B99'],
      fabricRecommendation: 'Breathable natural cotton.',
      darziTip: 'Always check button security before wearing.',
      estimatedBudgetPkr: 'PKR 3,000 – 5,000',
      marketLocations: 'Local pharmacy & grooming stores',
    },
  },
  jewelry: {
    men: {
      top: 'Pakistani menswear traditionally avoids heavy jewelry; instead, focus on executive metallic cufflinks, a subtle tie-pin, or an antique silver signet ring.',
      bottom: 'Clean tailored trousers or crisp shalwar.',
      footwear: 'Polished leather shoes or Peshawari chappals.',
      accessories: 'Rose gold or brass waistcoat chain, chronograph watch, and aged Dehn al Oud.',
      color: 'Subtle metallic buttons (brass, mother-of-pearl, or antique silver) provide the right hint of shine.',
      colorHexes: ['#C5A059', '#1C3F3A', '#FFFFFF'],
      fabricRecommendation: 'Cotton-latha or raw silk.',
      darziTip: 'Request dedicated French cuff buttonholes for heirloom cufflinks.',
      estimatedBudgetPkr: 'PKR 2,500 – 6,000',
      marketLocations: 'J. / Cambridge / Local silver artisan shops',
    },
    women: {
      top: 'Open boat-neck, wide sweetheart, or deep round neckline to give royal Kundan chokers and layered Polki malas space to sit flat against the collarbone.',
      bottom: 'Heavy flared sharara, lehenga, or gharara with intricate gota and tilla work coordinated with metallic jewelry tones.',
      footwear: 'Dabka-worked champagne gold khussas or metallic block heels.',
      accessories: 'Antique Kundan choker set with dangling pearls, Chandbali jhumkay with sahara chains, pearl matha patti, velvet glass bangles (chooriyan), and an oversized Arsi ring.',
      color: 'Match metal warmth to outfit base: Antique yellow gold and Kundan for deep emeralds, maroons and rusts; Polki, white rhodium and freshwater pearls for pastel pinks, silvers and mints.',
      colorHexes: ['#D4AF37', '#E5E4E2', '#800020', '#1C3F3A'],
      fabricRecommendation: 'Pure raw silk, organza, or Banarsi jamawar that supports heavier jewelry pieces without fabric sagging.',
      darziTip: 'Choose a clean boat or sweetheart neckline leaving open collarbone space so choker necklaces sit flat without touching shirt embroidery.',
      estimatedBudgetPkr: 'PKR 8,000 – 35,000 (Bridal / Festive Semiprecious)',
      marketLocations: 'Suhail Zargar & Anarkali Sarafa Bazaar (Lahore) / Tariq Road & Clifton (Karachi) / Rabi Center (Rawalpindi)',
    },
    unisex: {
      top: 'Minimalist statement neckline.',
      bottom: 'Straight trousers.',
      footwear: 'Artisanal footwear.',
      accessories: 'Vintage watch, cuff bracelet, and clean silver ring.',
      color: 'Clean single-color outfit with gold or silver accents.',
      colorHexes: ['#D4AF37', '#FFFFFF', '#333333'],
      fabricRecommendation: 'Linen or textured cotton.',
      darziTip: 'Clean placket.',
      estimatedBudgetPkr: 'PKR 3,000 – 7,000',
      marketLocations: 'Local artisan bazaars',
    },
  },
};

export function getFallbackAdvice(
  prompt: string,
  gender: Gender,
  ageGroup: AgeGroup,
  language: Language,
  preferredCategory?: CategoryId,
  stylePreference: StylePreference = 'traditional',
  learningProfile?: UserLearningProfile
): StylingAdvice {
  const pLower = (prompt || '').toLowerCase().trim();
  const isPureGreeting =
    /^(assalam|salam|aoa|hi|hello|hey|hy|yo|kya hal|kaise ho|how are you|thanks|shukriya|jazakallah|ok|okay|theek|ji|haan|nahi)\b/i.test(
      pLower
    ) &&
    pLower.split(/\s+/).length <= 7 &&
    !/\b(detail|batao|samjhao|explain|fabric|color|colour|kurta|suit|outfit|grooming|hair|beard|skin|shoe|budget)\b/i.test(
      pLower
    );

  const isDetailFollowUp =
    /\b(detail\s*(mein|me|ma|main)?|aur\s*batao|batao\s*na|mazeed\s*batao|explain|tell\s*me\s*more|samjhao|why|kaise|vistaar|tafseel|aage\s*batao|step\s*by\s*step)\b/i.test(
      pLower
    ) && !/outfit|kurta|sherwani|shalwar|lehenga|suit|dress|attar|shoe|khussa/i.test(pLower);

  if (isPureGreeting || isDetailFollowUp) {
    const isUr = language === 'ur';
    const isHi = language === 'hi';
    const isRoman = language === 'roman';
    return {
      responseType: 'chat',
      isSpecificAdvice: true,
      intro: isDetailFollowUp
        ? isUr
          ? 'آسان اور مکمل اسٹائلنگ گائیڈ:\n\n1) موسم کے مطابق کپڑا: گرمی میں سوتی لان، مصر کا کاٹن، بوسکی (ہلکا نرم ریشم) یا واش اینڈ ویئر (4.5 میٹر کپڑا) پہنیں تاکہ ہوا لگے اور پسینہ نہ آئے۔ سردیوں میں کھدر یا کرنڈی پہنیں۔\n2) جلد کے مطابق رنگ: گندمی رنگت پر ہلکا سفید (آئوری)، گہرا سبز، نیوی بلیو اور سرمئی رنگ چہرے کو روشن دکھاتے ہیں۔\n3) درزی کے لیے ڈیزائن اور سلائی: بین کالر (کھڑا کالر)، سیدھی پٹی، اور صاف اسٹریٹ ٹراؤزر یا کلاسک شلوار رکھیں، اور ناپ درزی سے خود کروائیں۔\n4) روزمرہ صفائی اور جوتے: گالوں کی داڑھی صاف رکھیں، گلے سے دو انگلی اوپر شیو کریں، صبح سادہ فیس واش، ہلکی کریم اور سن بلاک (SPF 50) لگائیں، اور پشاوری چپل یا کھسہ پہنیں۔'
          : isHi
          ? 'आसान और पूरी स्टाइलिंग गाइड:\n\n1) मौसम के हिसाब से कपड़ा: गर्मी में कॉटन, बोस्की (हल्का मुलायम कपड़ा), लॉन या वॉश-एंड-वियर (4.5 मीटर कपड़ा) चुनें ताकि हवा पास हो और आराम रहे। सर्दी में खद्दर या करंडी पहनें।\n2) त्वचा के हिसाब से रंग: गेहुंआ या सांवले रंग पर नेवी ब्लू, ऑलिव ग्रीन, क्रीम सफेद और गहरा हरा रंग चेहरे को चमकाता है।\n3) दर्ज़ी की सिलाई और डिज़ाइन: बैन कॉलर (खड़ा कॉलर), साफ़ पट्टी, और स्ट्रेट ट्राउज़र या क्लासिक सलवार चुनें—सटीक नाप दर्ज़ी से सामने कराएं।\n4) आसान देखभाल व जूते: दाढ़ी और गर्दन साफ़ रखें, रोज़ हल्का फ़ेसवॉश, क्रीम और धूप से बचाने वाली क्रीम (SPF 50) लगाएं और पेशावरी चप्पल या लोफ़र्स पहनें।'
          : isRoman
          ? 'Aayein is ko bilkul asaan alfaaz mein step-by-step samajhte hain:\n\n1) Mausam aur Kapra: Agar garmi ya paseena zyada ho toh 4.5 meters naram cotton/latha, wash-and-wear, ya boski (halka naram resham) khareedein — yeh jism par chipakta nahi. Sardi mein Kamalia khaddar ya karandi acha rehta hai.\n\n2) Rang aur Chehray ki Roshanai: Gandum (wheatish) ya halki saanwli skin par dark green, navy blue, cream white, aur bhoora rang bohat khilta hai.\n\n3) Darzi ki Silai aur Design: Ban collar (khada collar), gum patti (chhupay hue buttons), stud cuff, aur straight trouser ya classic shalwar rakhein. Sahi Lambai, Kandha, Chhati aur Bazu ka naap Darzi khud le kar silai kare.\n\n4) Rozana Grooming aur Joote: Daari ki line saaf rakhein aur gale se 2 ungli upar clean karein. Subah halka face wash, moisturizer aur SPF 50 sunblock lagayein, aur Peshawari chappal ya saaf loafers pehnein.'
          : 'Here is a simple, step-by-step guide anyone can follow:\n\n1) Pick Comfortable Cloth: In hot weather, buy 4.5 meters of soft cotton, wash-and-wear, or boski (light smooth cloth) so air passes easily. In winter, pick khaddar or karandi (warm thick cotton).\n\n2) Choose Colors That Brighten Your Face: Deep green, navy blue, cream white, and warm brown look great on wheatish (medium brown) skin and make your face look fresh.\n\n3) Simple Tailor (Darzi) Design: Ask for a clean ban collar (stand-up collar), hidden placket (gum patti), stud cuffs, and a straight trouser or classic shalwar—and let your Darzi take physical Naap (Lambai, Kandha, Chhati, Bazu) in person.\n\n4) Easy Daily Care & Shoes: Keep your beard edges neat two fingers above your Adam’s apple. Use a gentle face wash, a light moisturizing cream, and SPF 50 sunblock each morning, and wear leather Peshawari chappals (sandals), khussas (flat shoes), or clean loafers.'
        : isUr
        ? 'وعلیکم السلام! میں آپ کا دوست اور اسٹائل گائیڈ ہوں۔ بتائیں آج کس تقریب کے لیے کپڑے دیکھنے ہیں یا بالوں، جلد اور داڑھی کے بارے میں کون سا آسان مشورہ چاہیے؟'
        : isHi
        ? 'नमस्ते! मैं आपका स्टाइल और ग्रूमिंग गाइड हूँ। बताइए आज किस कार्यक्रम के लिए कपड़े देखने हैं या बाल, त्वचा और दाढ़ी के बारे में कौन सी आसान सलाह चाहिए?'
        : isRoman
        ? 'Walaikum Assalam! Main bilkul theek hoon, shukriya. Batayein aaj kis event ke liye kapray dekhne hain ya baal, skin aur style ke bare mein kaun sa asaan mashwara chahiye?'
        : 'Walaikum Assalam! I am here to help you with simple clothes and grooming advice. Tell me where you are going or share a photo for easy tips!',
      followUpQuestion: isUr
        ? 'کیا آپ کسی خاص تقریب کے لیے کپڑے دیکھ رہے ہیں یا روزمرہ کے آسان ٹپس چاہتے ہیں؟'
        : isHi
        ? 'क्या आप किसी ख़ास कार्यक्रम के लिए कपड़े देख रहे हैं या रोज़मर्रा के आसान टिप्स चाहते हैं?'
        : isRoman
        ? 'Kya aap kisi khaas event, mausam ya budget (PKR) ke hisaab se kapray dekhna chahte hain?'
        : 'Would you like outfit ideas for a specific event, season, or budget?',
      category: 'casual',
      wantsReferenceImages: false,
      referenceImages: [],
      followUpSuggestions: [],
    };
  }

  const isOutfitRequest = /outfit|clothes|clothing|dress|suit|kapr|jora|shalwar|kurta|kameez|sherwani|lehenga|maxi|sari|saree|wardrobe|capsule|complete look|formal wear|casual wear|eid|wedding|shadi|nikkah|barat|walima|mehndi/i.test(pLower);

  const isSkincareSpecific =
    /(skin\s?care|face\s?wash|facewash|cleanser|moisturi[sz]er|sunscreen|sun\s?block|acne|pimple|pimples|dana|danay|muhase|dark\s*circle|dark\s*circles|under[-\s]*eye|dry\s*skin|oily\s*skin|combination\s*skin|sensitive\s*skin|open\s*pores|blackhead|خشک\s*جلد|چکنی\s*جلد|فیس\s*واش)/i.test(
      pLower
    );
  const asksHairOrBeardExplicit = /\b(hair\s?cut|hairstyle|hair\s?fall|dandruff|khushki|taper|fade|beard|darhi|daari|mustache|shave|hair\s*oil|baal|bal)\b/i.test(
    pLower
  );
  const isHairOrBeard =
    asksHairOrBeardExplicit ||
    (!isSkincareSpecific && /hair|groom|facial/i.test(pLower));
  const isFragrance = /fragrance|attar|perfume|scent|oud|khushbu|khushboo|dehn/i.test(pLower);
  const isShoesOnly = /shoe|khussa|peshawari|sneaker|chappal|boot|footwear|sandals/i.test(pLower) && !isOutfitRequest;
  const isJewelryOnly = /jhumka|kundan|polki|bangle|choori|necklace|earring|jewelry|jewel|choker|matha patti/i.test(pLower) && !isOutfitRequest;
  const isEtiquette = /etiquette|posture|manners|personality|confidence|interview|body language/i.test(pLower);

  // Pure skincare / acne / dark circles fallback (NO unrequested hair/beard/outfit talk, obeys PKR budget & safety warnings)
  if (!isOutfitRequest && isSkincareSpecific && !asksHairOrBeardExplicit) {
    const isUr = language === 'ur';
    const isHi = language === 'hi';
    const isRoman = language === 'roman';
    const hasOilyOrAcne = /\b(oily|acne|pimple|pimples|daane|danay|muhase|blackhead)\b/i.test(pLower);
    const hasDarkCircles = /\b(dark\s*circle|dark\s*circles|under[-\s]*eye|puffy)\b/i.test(pLower);
    const hasLowBudget = /\b(500|600|700|800|900|1,?000|sasta|budget|cheap|under\s*1k)\b/i.test(pLower);

    const recommendedItems = [
      hasOilyOrAcne
        ? {
            name: hasLowBudget ? 'Saeed Ghani Tea Tree & Neem Face Wash' : 'Conatural Tea Tree & Neem Oil-Control Wash',
            badge: hasLowBudget ? 'Budget Pick' : 'Acne Control',
            whyItWorks: isRoman
              ? 'Oily skin aur active pimples ke liye behtareen — Tea Tree aur Neem (daanon aur extra oil ko control karne wale natural ajza) pores saaf rakhte hain.'
              : 'Gently removes excess oil and calms active pimples using Tea Tree and Neem (natural oil-control ingredients) without over-drying.',
            howToUseOrWear: isRoman
              ? 'Subah aur raat thanday ya neem-garam paani se 30 second halka wash karein; daanon ko ragrein nahi.'
              : 'Wash gently for 30 seconds morning and night; never scrub active pimples harshly.',
            estimatedPricePkr: hasLowBudget ? 'PKR 400 – 650' : 'PKR 750 – 1,000',
            whereToBuy: 'Saeed Ghani, Servaid, D.Watson, Imtiaz, Naheed, Daraz',
            searchQuery: hasLowBudget ? 'Saeed Ghani Tea Tree Neem Face Wash' : 'Conatural Tea Tree Face Wash Pakistan',
            mapsQuery: 'Servaid D Watson pharmacy near me',
            colorHexes: ['#0F766E', '#DCFCE7'],
          }
        : {
            name: hasLowBudget ? 'Garnier / Vince Gentle Hydrating Face Wash' : 'Simple Refreshing Facial Wash (Travel / Standard)',
            badge: 'Gentle Pick',
            whyItWorks: isRoman
              ? 'Dry aur sensitive skin ke liye halka soap-free cleanser jo chehray ki qudrati nami bachata hai.'
              : 'Soap-free mild cleanser that cleans dirt without stripping natural skin moisture.',
            howToUseOrWear: isRoman
              ? 'Din mein 2 dafa halka wash karein aur foran halka moisturizer lagayein.'
              : 'Wash twice daily and follow right away with a light moisturizer.',
            estimatedPricePkr: hasLowBudget ? 'PKR 550 – 900' : 'PKR 800 – 1,200',
            whereToBuy: 'Servaid, D.Watson, Clinix, Imtiaz, Naheed',
            searchQuery: 'Simple Refreshing Facial Wash Pakistan',
            mapsQuery: 'Servaid D Watson pharmacy near me',
            colorHexes: ['#0EA5E9', '#E0F2FE'],
          },
      ...(hasDarkCircles
        ? [
            {
              name: 'Hemani / Saeed Ghani Cucumber & Aloe Under-Eye Gel',
              badge: 'Dark Circles',
              whyItWorks: isRoman
                ? 'Aankhon ke neeche thakan aur dark circles halka karne ke liye thandak dene wala Aloe aur Cucumber gel.'
                : 'Cooling cucumber and aloe gel that soothes tired under-eyes and reduces puffiness gently.',
              howToUseOrWear: isRoman
                ? 'Raat ko sone se pehle ring finger se bilkul halke hath se tap kar ke lagayein aur 7–8 ghante neend poori karein.'
                : 'Dab gently under the eyes at bedtime with your ring finger and aim for 7–8 hours of sleep.',
              estimatedPricePkr: 'PKR 450 – 850',
              whereToBuy: 'Hemani Stores, Saeed Ghani, Imtiaz, Naheed, Daraz',
              searchQuery: 'Hemani aloe cucumber gel Pakistan',
              mapsQuery: 'Saeed Ghani Hemani store near me',
              colorHexes: ['#16A34A', '#DCFCE7'],
            },
          ]
        : []),
      {
        name: hasOilyOrAcne ? 'Saeed Ghani Pure Aloe Vera Oil-Free Gel' : 'Jenpharm Dermive Oil-Free Moisturizer',
        badge: 'Oil-Free Care',
        whyItWorks: isRoman
          ? 'Halka oil-free moisturizer (jo pores band nahi karta) taake face wash ke baad skin balanced rahe.'
          : 'Light non-comedogenic (pore-safe) hydrator so skin does not produce rebound oil.',
        howToUseOrWear: isRoman
          ? 'Face wash ke baad matar ke daane barabar geeli skin par lagayein.'
          : 'Apply a pea-sized drop on damp skin after washing.',
        estimatedPricePkr: hasLowBudget ? 'PKR 350 – 650' : 'PKR 850 – 1,150',
        whereToBuy: 'Saeed Ghani, Servaid, Clinix, D.Watson, Imtiaz',
        searchQuery: hasOilyOrAcne ? 'Saeed Ghani Aloe Vera Gel Pakistan' : 'Jenpharm Dermive Oil Free Moisturizer',
        mapsQuery: 'Clinix Servaid pharmacy near me',
        colorHexes: ['#22C55E', '#F0FDF4'],
      },
    ];

    return {
      responseType: 'chat',
      isSpecificAdvice: true,
      recommendedItems,
      groomingTips: isRoman
        ? [
            hasOilyOrAcne
              ? 'Oily Skin aur Active Pimples: Salicylic Acid ya Tea Tree wala halka face wash din mein sirf 2 dafa use karein; daanon ko dabane ya ragadne se daagh par sakte hain.'
              : 'Gentle Cleansing: Subah aur raat halka face wash aur turant moisturizer lagayein.',
            hasDarkCircles
              ? 'Dark Circles Care: Aankhon ke neeche halka Cucumber/Aloe gel lagayein, raat ko screen time kam karein aur 7–8 ghante neend lein.'
              : 'Sun Protection: Din mein dhoop se bachne ke liye oil-free SPF 50 sunblock (dhoop se bachane wali cream) zaroor lagayein.',
            'Zaroori Hifazat (No Side Effects): Kisi bhi sasti whitening ya steroid "formula cream" se bilkul bachein — yeh skin ko patla aur acne ko mazeed kharab karti hai. Nayi cheez lagane se pehle kaan ke peeche 24-hour patch test zaroor karein.',
          ]
        : [
            hasOilyOrAcne
              ? 'Oily Skin & Active Pimples: Wash only twice daily with a gentle Salicylic Acid or Tea Tree cleanser; never pop or scrub active pimples.'
              : 'Gentle Cleansing: Use a mild face wash twice daily followed by a light moisturizer.',
            hasDarkCircles
              ? 'Dark Circles Care: Tap a gentle cooling Aloe/Cucumber gel under your eyes at night, cut late-night screen glare, and sleep 7–8 hours.'
              : 'Sun Protection: Use a light oil-free SPF 50 sunblock (sun-shielding cream) each morning.',
            'Safety First (No Side Effects): Strictly avoid cheap steroid/whitening "formula creams" that thin young skin and worsen pimples. Always do a quick 24-hour patch test behind your ear before full use.',
          ],
      intro: isUr
        ? 'آپ کی جلد کی ضرورت اور بجٹ کے مطابق الگ الگ آسان حل:'
        : isHi
        ? 'आपकी स्किन की ज़रूरत और बजट के हिसाब से अलग-अलग आसान सलाह:'
        : isRoman
        ? 'Aap ki exact skin aur PKR budget ke hisaab se har maslay ka alag aur safe hal yeh hai (bina kisi steroid ya formula cream ke):'
        : 'Here is a separate, budget-friendly and safe skincare plan tailored strictly to your requested concerns:',
      followUpQuestion: isRoman
        ? 'Chaho toh main aap ke budget ke andar light oil-free sunblock bhi bata doon?'
        : 'Would you like an affordable oil-free sunblock within this same PKR budget?',
      category: 'grooming',
      wantsReferenceImages: false,
      referenceImages: [],
      followUpSuggestions: isRoman
        ? [
            'Oily skin aur acne ke liye moisturizer & sunblock batao',
            'Dark circles ke liye raat ki simple care batao',
            'Is se kam PKR budget mein options dikhao',
          ]
        : [
            'Suggest an oil-free moisturizer and sunblock in this budget',
            'Simple night care routine for dark circles',
            'Show even lower-cost PKR options',
          ],
    };
  }

  // Return natural conversational chat (NO rigid audit cards or unrequested photo boxes) for text-only topic questions
  if (!isOutfitRequest && (isHairOrBeard || isFragrance || isShoesOnly || isJewelryOnly || isEtiquette)) {
    if (isHairOrBeard) {
      const isUr = language === 'ur';
      const isHi = language === 'hi';
      const isRoman = language === 'roman';
      return {
        responseType: 'chat',
        isSpecificAdvice: true,
        intro: isUr
          ? 'بالوں اور داڑھی کی دیکھ بھال کا آسان طریقہ:\n\n• بال کٹوانا: نائی سے کہیں کہ سائیڈوں سے ہلکے چھوٹے رکھے (ٹیپر کٹ) اور اوپر سے تقریباً ڈھائی انچ رکھے تاکہ آسانی سے سیٹ ہو سکیں۔ ہفتے میں 2 سے 3 بار ہلکے شیمپو سے دھوئیں۔\n• داڑھی کی صفائی: گالوں کی لائن سیدھی رکھیں اور گردن کے نیچے دو انگلیاں چھوڑ کر صاف کریں تاکہ چہرہ صاف اور واضح لگے۔ روز 2 سے 3 قطرے بیئرڈ آئل (داڑھی کا تیل) لگائیں۔'
          : isHi
          ? 'बाल और दाढ़ी की देखभाल के आसान टिप्स:\n\n• बाल: नाई से कहें कि किनारों को हल्का छोटा रखें और ऊपर 2.5 इंच लंबाई रखें ताकि कंघी आसानी से हो। हफ्ते में 2–3 बार हल्के शैंपू से धोएं।\n• दाढ़ी: गालों की लाइन साफ़ रखें और गर्दन के दो उँगली ऊपर तक ट्रिम करें। रोज़ 2–3 बूंद दाढ़ी का तेल लगाएं।'
          : isRoman
          ? 'Baal aur daari ko neat rakhne ke bilkul asaan tips:\n\n1) Baal aur Haircut: Barber se kahein ke sides halki chhoti rakhe aur upar 2.5 inch baal chhor de taake aasani se set ho sakein. Hafte mein 2–3 dafa halka shampoo karein aur chipakne wale gel ki jagah thori si hair cream ya matte clay lagayein.\n\n2) Daari ki Safai: Gaalon ki line natural aur saaf rakhein, aur gale se 2 ungli upar tak clean kar lein — is se chehra bohat neat dikhta hai. Roz 2–3 qatray beard oil lagane se baal naram rehte hain.'
          : 'Here is an easy, everyday hair and beard care plan anyone can follow:\n\n1) Haircut & Hair Care: Ask your barber to keep the sides short and neat and leave about 2.5 inches on top so it is easy to comb. Wash 2–3 times a week with a mild shampoo and use a tiny bit of matte hair paste (light styling cream that is not greasy).\n\n2) Neat Beard Trim: Keep the cheek edges clean and shave your neck about two fingers above your Adam’s apple so your jawline looks sharp. Rub 2–3 drops of beard oil daily to keep the hair soft.',
        followUpQuestion: isUr
          ? 'کیا آپ کے چہرے کی شکل گول (round)، بیضوی (oval) یا لمبی ہے تاکہ صحیح داڑھی کا اسٹائل بتا سکوں؟'
          : isHi
          ? 'क्या आपके चेहरे का आकार गोल, लंबा या चौकोर है ताकि सही दाढ़ी स्टाइल बता सकूँ?'
          : isRoman
          ? 'Aap ke chehray ki shape round, oval ya lambi hai, taake main bilkul sahi haircut aur beard style bata sakoon?'
          : 'Is your face round, oval, or square so I can match the best haircut and beard style?',
        category: 'grooming',
        wantsReferenceImages: false,
        referenceImages: [],
        followUpSuggestions: [],
      };
    }

    if (isFragrance) {
      const isUr = language === 'ur';
      const isHi = language === 'hi';
      const isRoman = language === 'roman';
      return {
        responseType: 'chat',
        isSpecificAdvice: true,
        intro: isUr
          ? 'موسم اور تقریب کے حساب سے خوشبو (عطر/پرفیوم) چننے کا آسان طریقہ:\n\n• گرمی اور دن کے وقت: سفید مشک (White Musk) یا ہلکی لیموں/پھولوں کی خوشبو لگائیں جو تازگی دیتی ہے اور تیز نہیں لگتی۔\n• شام اور شادی بیاہ: عود، گلاب یا عنبر کی ہلکی لکڑی جیسی خوشبو لگائیں جو شیروانی اور ریشمی کپڑوں پر دیر تک رہتی ہے۔\n• لگانے کا طریقہ: نہانے کے بعد کلائی اور کان کے پیچھے ہلکا سا لگائیں، اور رگڑیں نہیں ورنہ خوشبو جلدی اڑ جاتی ہے۔'
          : isHi
          ? 'मौसम और अवसर के अनुसार ख़ुशबू चुनने के आसान टिप्स:\n\n• गर्मी व दिन में: व्हाइट मस्क या हल्की नींबू-फूलों की ख़ुशबू लगाएं जो ताज़ा लगती है।\n• शाम व शादी में: ऊद, गुलाब या एम्बर जैसी गहरी मीठी ख़ुशबू लंबे समय तक टिकती है।\n• लगाने का तरीका: नहाने के बाद कलाई और कान के पीछे हल्का लगाएं, लेकिन रगड़ें नहीं।'
          : isRoman
          ? 'Mausam aur jagah ke hisaab se khushboo (attar ya perfume) lagane ke asaan tips:\n\n1) Din aur Garmi ke Liye: Tez meethi khushboo garmi mein sar dard kar sakti hai — din ko White Musk, Khus, ya halka citrus (nimbu jaisi taaza khushboo) lagayein.\n\n2) Shaadi aur Raat ke Liye: Jummah, dawat ya shaadi par Oud, Gulab (Taif Rose) ya Sandalwood jaisi gehri khushboo kapron par 8–10 ghante tak rehti hai.\n\n3) Lagane ka Sahi Tareeqa: Nahane ke baad skin par halka moisturizer lagakar kalai (wrist) aur kaan ke peeche halka sa lagayein — kabhi aapas mein ragrain nahi warna khushboo jaldi khatam ho jati hai.'
          : 'Choosing a good scent (attar or perfume) is easy when you follow the weather:\n\n1) Daytime & Hot Weather: Strong, sweet perfumes can feel heavy in the heat. Use fresh scents like White Musk, Khus (grassy fresh scent), or light lemon scents during the day.\n\n2) Weddings & Evenings: Warm scents like Oud (rich woody scent), Rose, or Sandalwood last 8–10 hours on festive clothes.\n\n3) How to Put It On: Put a little lotion on first, then dab scent gently on your wrists and behind your ears. Never rub your wrists together, as that makes the smell fade faster.',
        followUpQuestion: isHi
          ? 'क्या आपको रोज़ाना पहनने के लिए हल्की ख़ुशबू चाहिए या किसी शादी के लिए?'
          : isRoman
          ? 'Kya aap rozana college/office ke liye halka perfume dhoond rahe hain ya shaadi ke liye?'
          : 'Do you want a fresh everyday perfume or a richer scent for a wedding?',
        category: 'grooming',
        wantsReferenceImages: false,
        referenceImages: [],
        followUpSuggestions: [],
      };
    }

    if (isShoesOnly) {
      const isUr = language === 'ur';
      const isHi = language === 'hi';
      const isRoman = language === 'roman';
      return {
        responseType: 'chat',
        isSpecificAdvice: true,
        intro: isUr
          ? 'کپڑوں کے ساتھ صحیح جوتے پہننے کے آسان اصول:\n\n• شلوار قمیض یا کُرتا: پشاوری چپل (بھورا یا کالا رنگ) یا سادہ کڑھائی والا کھسہ سب سے اچھا اور آرام دہ لگتا ہے۔\n• پینٹ یا ٹراؤزر کے ساتھ: بھورے یا کالے لیدر لوفرز (بغیر تسموں والے سادہ جوتے) یا صاف سفید اسنیکرز پہنیں۔\n• لمبائی کا خیال: پینٹ یا شلوار کی لمبائی جوتے کے اوپر صاف رکھیں تاکہ جوتا ڈھک نہ جائے، اور جوتے و بیلٹ کا رنگ ایک جیسا رکھیں۔'
          : isHi
          ? 'कपड़ों के साथ सही जूते चुनने के आसान टिप्स:\n\n• कुर्ता-सलवार या पायजामा: भूरे या काले रंग की पेशावरी चप्पल या पारंपरिक खुस्सा सबसे बढ़िया लगता है।\n• पैंट या जींस के साथ: चमड़े के लोफ़र्स (बिना फीते वाले आरामदायक जूते) या साफ़ सफेद स्नीकर्स पहनें।\n• लंबाई का नियम: पैंट का निचला हिस्सा जूते के ठीक ऊपर रखें ताकि जूता साफ़ दिखे और जूते व बेल्ट का रंग मिलाएं।'
          : isRoman
          ? 'Kapron ke sath sahi joote chunnay ke bilkul asaan tips:\n\n1) Kurta Shalwar aur Waistcoat: Brown, tan ya matte black Peshawari chappal sab se classy aur aaramdeh rehti hai. Shaadi par halki si embroidery wala khussa (desi flat joota) pehnein.\n\n2) Kurta aur Trousers / Jeans: Brown ya black leather loafers (bina tasmay wale saaf joote) ya saaf white sneakers bohat smart lagte hain.\n\n3) Paicha aur Belt Rule: Straight trouser ya classic shalwar ka paicha jootay ke bilkul upar rakhein taake joota saaf dikhe. Jootay aur belt/watch strap ka rang hamesha ek jaisa rakhein.'
          : 'Picking the right shoes is simple when you match them to your pants:\n\n1) With Kurta Shalwar or Waistcoat: Leather Peshawari chappals (traditional Pakistani sandals) in brown, tan, or black always look neat. For weddings, traditional embroidered khussas (flat slip-on shoes) look great.\n\n2) With Trousers, Chinos, or Jeans: Wear brown or black leather loafers (easy slip-on dress shoes) or clean white sneakers.\n\n3) Simple Fit Rule: Keep a straight trouser or classic shalwar cut resting cleanly right above the top of your shoe so it doesn’t drag, and match your shoe color with your belt and watch strap.',
        followUpQuestion: isHi
          ? 'आप किस रंग के कपड़ों के साथ जूते मैच करना चाहते हैं?'
          : isRoman
          ? 'Kis rang ke kurta ya suit ke sath joota match karna chahte hain?'
          : 'What color outfit are you matching your shoes with?',
        category: 'shoes',
        wantsReferenceImages: false,
        referenceImages: [],
        followUpSuggestions: [],
      };
    }
  }

  const resolvedGender = resolveEffectiveGender(prompt, gender);
  const resolvedAge = resolveEffectiveAgeGroup(prompt, ageGroup);

  const buildFallbackCuratedOptions = (
    cat: CategoryId,
    effGender: 'men' | 'women' | 'unisex'
  ): CuratedOutfitOption[] => {
    const isWomen = effGender === 'women';
    const isCasualOrBudget = cat === 'casual' || cat === 'budget' || cat === 'weather';

    if (isWomen) {
      return [
        {
          optionNumber: 1,
          optionLabel: 'Option 1 • Classic',
          title: isCasualOrBudget
            ? 'Cream Cotton Embroidered Kameez & Light Dupatta'
            : 'Soft Cream Long Shirt with Dark Green Gold-Thread Borders',
          vibeSummary: 'Clean, graceful look that feels comfortable and looks great in family photos.',
          outfitCutAndSilhouette:
            'Comfortable straight-to-A-line long shirt with a neat neckline, 3/4 sleeves, straight fitted pants, and light dupatta pinned on one shoulder.',
          seasonAndFabric:
            isCasualOrBudget
              ? '100% soft breathable lawn or cotton with a light mulmul dupatta so you stay cool all day.'
              : 'Soft raw silk shirt with breathable cotton lining and a light organza dupatta (thin sheer cloth).',
          colorAndSkinTone:
            'Warm Cream & Dark Green (#F5F1E6 + #0F4C3A) brightens wheatish (medium brown) skin and looks fresh on fair or deeper skin too.',
          colorHexes: ['#F5F1E6', '#0F4C3A', '#D4AF37'],
          footwearAndSocks:
            'Soft gold leather khussa (flat embroidered shoe) or comfortable 2-inch block heels.',
          accessoriesAndHardware:
            'Small gold jhumka earrings, simple pearl ring, slim watch, and small cloth clutch.',
          hairStyling:
            'Neat low bun or loose soft waves with a tiny drop of hair serum to tame flyaway hair.',
          groomingOrMakeup:
            'Light fresh skin base, soft brown eye shadow, black kohl liner, and warm pink lip color.',
          fragranceLayering:
            'Daytime: Fresh White Musk or Jasmine mist. Evening: Rose scent with warm sandalwood.',
          postureAndEtiquette:
            'Pin the dupatta lightly on your left shoulder so your hands stay free when greeting guests.',
          darziPrecision:
            '3-Piece unstitched suit with round or boat neckline (open space below collarbone for necklaces), straight daman, and ankle-length straight trouser.',
          estimatedBudgetPkr: isCasualOrBudget ? 'PKR 6,500 – 11,000' : 'PKR 14,000 – 24,000',
          smartShoppingTip:
            'Buy plain dyed cloth from Liberty or Tariq Road and add lace from the market to save around 35%.',
        },
        {
          optionNumber: 2,
          optionLabel: 'Option 2 • Modern',
          title: isCasualOrBudget
            ? 'Sage Green Cotton Tunic & Wide-Leg Pants'
            : 'Teal Soft Shimmer Shirt & Flowing Wide Pants',
          vibeSummary: 'Modern, comfortable boutique look with neat straight lines.',
          outfitCutAndSilhouette:
            'Relaxed short kurti or wrap-front shirt, loose sleeves with simple lace trim, and comfortable wide-leg trousers.',
          seasonAndFabric:
            'Soft cotton-linen blend for easy daytime movement or light tissue cloth for evening parties.',
          colorAndSkinTone:
            'Soft Sage Green & Warm Rust (#5E716A + #B45309) warms up wheatish and deeper skin tones nicely.',
          colorHexes: ['#5E716A', '#B45309', '#F3EAD8'],
          footwearAndSocks:
            'Tan flat slip-on mules or clean white sneakers for college and casual outings.',
          accessoriesAndHardware:
            'Silver earrings, neat crossbody bag, and simple metal watch.',
          hairStyling:
            'Easy half-up hair clip style or neat blow-dried hair.',
          groomingOrMakeup:
            'Light cheek blush, brushed eyebrows, brown mascara, and soft peach lip gloss.',
          fragranceLayering:
            'Fresh lemon and white tea scent for a clean daytime feel.',
          postureAndEtiquette:
            'Relax your shoulders and keep sleeve ends neat above your watch.',
          darziPrecision:
            'Ask your tailor for hidden inner seams (gum silai) so light organza or linen edges never feel itchy.',
          estimatedBudgetPkr: isCasualOrBudget ? 'PKR 5,500 – 9,500' : 'PKR 13,500 – 22,000',
          smartShoppingTip:
            'Keep one pretty patterned dupatta and wear it with plain solid-color shirts for 5+ easy outfits.',
        },
        {
          optionNumber: 3,
          optionLabel: 'Option 3 • Budget',
          title: 'Light Pink Solid Kurti, White Straight Pants & Printed Dupatta',
          vibeSummary: 'Clean, simple everyday style that looks expensive while staying affordable.',
          outfitCutAndSilhouette:
            'Straight knee-length shirt with a small ban collar (stand-up collar), full sleeves, plain white straight pants, and printed chiffon dupatta.',
          seasonAndFabric:
            'Soft cotton lawn or easy-care viscose cloth that stays neat without heavy ironing.',
          colorAndSkinTone:
            'Soft Pink & Clean White (#E8C5C4 + #FFFFFF) makes every face look bright and well-rested.',
          colorHexes: ['#E8C5C4', '#FFFFFF', '#475569'],
          footwearAndSocks:
            'Comfortable beige sandals or plain black velvet khussas (matches almost everything).',
          accessoriesAndHardware:
            'Small silver jhumka earrings (under PKR 800), simple watch, and cloth tote bag.',
          hairStyling:
            'Neat braid or straight hair tucked neatly behind your ears.',
          groomingOrMakeup:
            'SPF 50 sunblock (sun protection cream), tinted lip balm, and light eyeliner in 5 minutes.',
          fragranceLayering:
            'Soft rose body mist applied lightly on wrists and neck.',
          postureAndEtiquette:
            'A neatly ironed plain shirt always looks cleaner than wrinkled expensive clothes.',
          darziPrecision:
            '3-Piece cotton suit with small ban collar, straight daman with neat trim on side slits (chaak), full sleeves, and narrow-bottom straight trouser.',
          estimatedBudgetPkr: 'PKR 4,500 – 8,500',
          smartShoppingTip:
            'Keep one pair of white pants and one pair of black pants — just swap colorful shirts and dupattas from seasonal sales.',
        },
        {
          optionNumber: 4,
          optionLabel: 'Option 4 • Festive',
          title: 'Deep Maroon & Gold Party Dress',
          vibeSummary: 'Rich, warm wedding style that stands out in evening lights.',
          outfitCutAndSilhouette:
            'Long front-open jacket or long shirt over fitted bodice with wide flared gharara pants and bordered dupatta.',
          seasonAndFabric:
            'Smooth raw silk, soft velvet (winter), or light chiffon (summer) with soft cotton inner lining.',
          colorAndSkinTone:
            'Deep Maroon & Antique Gold (#7F1D1D + #D4AF37) gives a rich evening glow on wheatish and deeper skin.',
          colorHexes: ['#7F1D1D', '#D4AF37', '#1F2937'],
          footwearAndSocks:
            'Gold-embroidered velvet khussa or bronze block-heel sandals.',
          accessoriesAndHardware:
            'Gold necklace set, matching bangles, and small embroidered pouch bag.',
          hairStyling:
            'Soft curls pinned back on one side so earrings and face stay clear.',
          groomingOrMakeup:
            'Warm golden glow on cheeks, soft smokey brown eyes, and classic berry or deep red lip.',
          fragranceLayering:
            'Warm amber and rose-oud scent dabbed gently behind your ears.',
          postureAndEtiquette:
            'Walk calmly with an upright back — let the bold maroon color do the talking.',
          darziPrecision:
            'Match the inner lining cloth shade closely to the maroon outer cloth so the color looks rich under camera flash.',
          estimatedBudgetPkr: 'PKR 18,000 – 32,000',
          smartShoppingTip:
            'Put embroidery only on the neckline and dupatta edges to keep costs reasonable.',
        },
      ];
    }

    // Menswear (default for 'men' or 'unisex')
    return [
      {
        optionNumber: 1,
        optionLabel: 'Option 1 • Classic',
        title: isCasualOrBudget
          ? 'Clean Cream Cotton Kurta & Dark Grey Waistcoat'
          : 'Soft Boski Cream Kurta with Dark Green Waistcoat',
        vibeSummary: 'Classic Pakistani favorite trusted for Nikkah, Eid, and family dinners.',
        outfitCutAndSilhouette:
          'Neat straight kurta with a ban collar (stand-up collar), gum patti (hidden front buttons), stud button cuffs, classic shalwar, and 5-button waistcoat (sleeveless vest).',
        seasonAndFabric:
          isCasualOrBudget
            ? '4.5 Meters soft cotton or wash-and-wear cloth + 1.5 Meters textured waistcoat fabric.'
            : '4.5 Meters light Boski kurta-shalwar cloth + 1.5 Meters raw silk or Jamawar waistcoat fabric.',
        colorAndSkinTone:
          'Warm Cream & Dark Green (#F6F3EB + #0F4C3A) brightens the face on fair, wheatish (medium brown), and deeper skin.',
        colorHexes: ['#F6F3EB', '#0F4C3A', '#8B5A2B'],
        footwearAndSocks:
          'Brown or oxblood Peshawari chappal (traditional leather sandals, worn without socks).',
        accessoriesAndHardware:
          'Brown leather-strap watch, simple metal lapel pin on waistcoat, and classic sunglasses for daytime.',
        hairStyling:
          'Neat short side-part or short crop with clean sides; use a tiny pinch of matte hair paste (not greasy gel).',
        groomingOrMakeup:
          'Neat cheek line, neck shaved two fingers above your Adam’s apple, a drop of beard oil, and morning SPF 50 sunblock (sun protection cream).',
        fragranceLayering:
          'Daytime: Fresh White Musk. Evening: Warm Oud (woody traditional scent) or Rose attar on wrists.',
        postureAndEtiquette:
          'Leave the bottom button of your waistcoat open when sitting or walking so the front sits flat and comfortable.',
        darziPrecision:
          '4.5m cloth • Ban collar, straight daman, hidden (gum) patti, stud cuff, classic shalwar, Regular fit (Darzi takes Naap in person).',
        estimatedBudgetPkr: isCasualOrBudget ? 'PKR 7,500 – 13,000' : 'PKR 12,000 – 22,000',
        smartShoppingTip:
          'Stitch two plain kurtas (cream and dark grey) and swap different waistcoats to get multiple outfits.',
      },
      {
        optionNumber: 2,
        optionLabel: 'Option 2 • Modern',
        title: isCasualOrBudget
          ? 'Olive Green Short Kurta, Sand Pants & Brown Loafers'
          : 'Dark Navy Prince Coat & Neat Straight Pants',
        vibeSummary: 'Smart, modern look great for college, office, engagements, and Walima.',
        outfitCutAndSilhouette:
          'Neat fitted short kurta (or Prince Coat — jacket with stand-up Sherwani collar), rounded daman, fancy front buttons, and straight narrow-bottom trousers.',
        seasonAndFabric:
          isCasualOrBudget
            ? '2.5 Meters cotton-linen (short kurta) + 1.5 Meters cotton twill trouser cloth.'
            : '2.5 Meters Prince Coat suiting + 4.5 Meters inner kurta-pajama cloth.',
        colorAndSkinTone:
          'Dark Navy Blue & Warm Sand (#1E3A8A + #D6C7B2) gives clean, sharp contrast on wheatish and olive skin.',
        colorHexes: ['#1E3A8A', '#D6C7B2', '#3F2E21'],
        footwearAndSocks:
          'Dark brown suede loafers (easy slip-on shoes) or leather dress shoes with hidden ankle socks (or dark socks in winter).',
        accessoriesAndHardware:
          'Simple silver watch, dark brown belt matching your shoes, and clean pocket handkerchief.',
        hairStyling:
          'Short neat top with tapered sides; use light matte hair cream for a natural hold.',
        groomingOrMakeup:
          'Even short beard (3–5mm trimmer guard) with neat lip trim, gentle face wash (facial soap), and light oil-free cream.',
        fragranceLayering:
          'Fresh wood and citrus perfume that feels light indoors.',
        postureAndEtiquette:
          'Let just the edge of your kurta cuff peek cleanly under the Prince Coat sleeve so your watch shows neatly.',
        darziPrecision:
          'Sherwani/ban collar, rounded or straight front patti, open or stud cuff, narrow-bottom straight trouser, Slim/Regular fit.',
        estimatedBudgetPkr: isCasualOrBudget ? 'PKR 6,000 – 10,500' : 'PKR 15,000 – 26,000',
        smartShoppingTip:
          'Wear a tailored navy Prince Coat over a plain white kurta-pajama you already own for an easy formal upgrade.',
      },
      {
        optionNumber: 3,
        optionLabel: 'Option 3 • Budget',
        title: 'Steel Grey Wash-and-Wear Kurta Shalwar & Black Peshawari Sandals',
        vibeSummary: 'Clean, wrinkle-free everyday outfit that gives great value for money.',
        outfitCutAndSilhouette:
          'Classic straight kurta with a neat ban collar, hidden patti, single side pocket, open sleeves, and straight pajama or shalwar.',
        seasonAndFabric:
          'Good quality cotton wash-and-wear cloth — cool enough for warm days and stays wrinkle-free all day.',
        colorAndSkinTone:
          'Dark Grey & Black (#334155 + #18181B) is an easy, slimming color set that suits every Pakistani skin shade.',
        colorHexes: ['#334155', '#18181B', '#E2E8F0'],
        footwearAndSocks:
          'Matte black Peshawari chappal (leather sandals) or clean white sneakers on casual days.',
        accessoriesAndHardware:
          'Simple silver-face leather watch, plain ring, and dark sunglasses.',
        hairStyling:
          'Easy low-maintenance short cut with neat sides that stays tidy for 3 weeks.',
        groomingOrMakeup:
          'Even trimmed beard (4mm), clean neck/ear edges, daily face wash, and light sunblock.',
        fragranceLayering:
          'Clean White Musk or Khus (fresh grassy scent) roll-on attar — affordable and lasts 8+ hours.',
        postureAndEtiquette:
          'A clean collar and polished shoes make a great impression at any price.',
        darziPrecision:
          'Stitch 2–3 plain wash-and-wear suits together at your local tailor for a bulk discount; ask for hidden placket stitching.',
        estimatedBudgetPkr: 'PKR 4,500 – 8,000',
        smartShoppingTip:
          'Buy unstitched wash-and-wear cloth directly from Bolton Market (Karachi), Ichhra (Lahore), or Raja Bazaar (Rawalpindi).',
      },
      {
        optionNumber: 4,
        optionLabel: 'Option 4 • Festive',
        title: 'Deep Maroon Silk-Blend Kurta & Gold-Trim Shawl / Waistcoat',
        vibeSummary: 'Rich wedding look made for Barat, winter weddings, and special nights.',
        outfitCutAndSilhouette:
          'Rich maroon kurta with matching thread embroidery on the chest strip, straight cream pajama, and a draped shawl or dark waistcoat.',
        seasonAndFabric:
          'Cotton-silk blend kurta with a soft wool shawl or velvet waistcoat for cool evenings.',
        colorAndSkinTone:
          'Deep Maroon & Gold (#7F1D1D + #D4AF37) looks warm and festive under wedding lights on medium brown and deeper skin.',
        colorHexes: ['#7F1D1D', '#D4AF37', '#F5F1E6'],
        footwearAndSocks:
          'Gold-embroidered velvet khussa (flat traditional shoes) or dark brown leather boots in winter.',
        accessoriesAndHardware:
          'Warm gold watch, nice kurta buttons, and a pocket square matching the shawl border.',
        hairStyling:
          'Neat swept-back hair with light matte hair paste.',
        groomingOrMakeup:
          'Clean beard edges, lip balm for dry lips, and blot oily forehead shine before photos.',
        fragranceLayering:
          'Warm Saffron, Amber, and Oud scent dabbed lightly on wrists and shawl edge.',
        postureAndEtiquette:
          'Carry the shawl neatly over your left shoulder and keep your back straight.',
        darziPrecision:
          '4.5m silk-blend suit • Ban collar, straight daman with fancy buttons front patti, stud cuffs, straight trouser.',
        estimatedBudgetPkr: 'PKR 14,000 – 26,000',
        smartShoppingTip:
          'Keep pants plain cream or ivory so the rich maroon shirt and shawl remain the main focus.',
      },
    ];
  };

  const cat = preferredCategory || detectCategory(prompt);
  const data = FALLBACK_DATABASE[cat]?.[resolvedGender] || FALLBACK_DATABASE.festive[resolvedGender];
  const styleInfo = STYLE_PREFERENCES.find((s) => s.id === stylePreference) || STYLE_PREFERENCES[0];

  const stylePrefixes: Record<StylePreference, Partial<Record<Language, string>>> = {
    traditional: {
      en: 'classic traditional style',
      roman: 'khaalis riwayati andaaz',
      ur: 'خالص روایتی انداز',
      hi: 'शुद्ध पारंपरिक अंदाज़',
    },
    minimalist: {
      en: 'clean, simple solid colors',
      roman: 'sada aur saaf-suthra andaaz',
      ur: 'سادہ اور صاف ستھرا انداز',
      hi: 'सादा और साफ़-सुथरा अंदाज़',
    },
    fusion: {
      en: 'modern mix of eastern and western wear',
      roman: 'jadeed aur aaramdeh mix andaaz',
      ur: 'جدید اور آرام دہ انداز',
      hi: 'आधुनिक और आरामदायक अंदाज़',
    },
    luxury: {
      en: 'rich wedding and party formal wear',
      roman: 'shahi shaadi aur dawat wala andaaz',
      ur: 'شاہی شادی اور تقریب والا انداز',
      hi: 'शादी और पार्टी वाला खास अंदाज़',
    },
  };

  let learnedNote = '';
  if (learningProfile && learningProfile.totalRatings > 0) {
    if (learningProfile.likedElements.length > 0) {
      learnedNote =
        language === 'ur'
          ? ` (آپ کی سابقہ پسند کے مطابق)`
          : language === 'hi'
          ? ` · आपकी पसंद (${learningProfile.totalRatings} रेटिंग) के हिसाब से`
          : language === 'roman'
          ? ` · Aap ki pasand ke mutabiq (${learningProfile.totalRatings} ratings)`
          : ` · Matched to your ${learningProfile.totalRatings} saved rating(s)`;
    }
  }

  const isMultiDayWedding = /\b(mehndi|mayun|dholki)\b/i.test(pLower) && /\b(barat|baraat|walima|valima)\b/i.test(pLower);
  const curatedOptions = buildFallbackCuratedOptions(cat, resolvedGender);
  const opt1 = curatedOptions[0];

  const intros: Partial<Record<Language, string>> = {
    en: `Here are 4 easy, complete outfit ideas for ${resolvedGender === 'women' ? 'Women' : 'Men'} (${AGE_GROUPS.find((a) => a.id === resolvedAge)?.label}) in a ${stylePrefixes[stylePreference].en}${learnedNote}:`,
    roman: `Yeh rahe aap ke liye 4 asaan aur mukammal kapron ke ideas (${resolvedGender === 'women' ? 'Khwateen' : 'Mard'} · ${styleInfo.label})${learnedNote}:`,
    ur: `یہ رہے آپ کے لیے 4 آسان اور مکمل کپڑوں کے مشورے (${styleInfo.label} — ${stylePrefixes[stylePreference].ur})${learnedNote}:`,
    en_ur: `Here are 4 easy outfit ideas (${styleInfo.label}): | یہ رہے 4 آسان لباس کے مشورے:`,
    hi: `यहाँ आपके लिए 4 आसान और पूरे कपड़ों के सुझाव हैं (${styleInfo.label} — ${stylePrefixes[stylePreference].hi})${learnedNote}:`,
  };

  const followUps: Record<CategoryId, string[]> = {
    festive: [
      'Make Tailor (Darzi) Slip for Option 1',
      'Show Cheaper Options Under PKR 10,000',
      'Change This for Summer or Winter',
    ],
    casual: [
      'Make Tailor (Darzi) Slip for Option 1',
      'Show Cheaper Options Under PKR 8,000',
      'Change This for Summer or Winter',
    ],
    color: [
      'Change This for Summer or Winter',
      'Make Tailor (Darzi) Slip for Option 1',
      'Show Cheaper Options Under PKR 10,000',
    ],
    budget: [
      'Make Tailor (Darzi) Slip for Option 1',
      'Where Can I Buy This Locally?',
      'Change This for Summer or Winter',
    ],
    body: [
      'Make Tailor (Darzi) Slip for Option 1',
      'Show Cheaper Options Under PKR 10,000',
      'Change This for Summer or Winter',
    ],
    weather: [
      'Make Tailor (Darzi) Slip for Option 1',
      'Show Cheaper Options Under PKR 10,000',
      'Change This Look for Winter Parties',
    ],
    shoes: [
      'Make Tailor (Darzi) Slip for Option 1',
      'Show Cheaper Options Under PKR 10,000',
      'Change This for Summer or Winter',
    ],
    grooming: [
      'Give Me a Simple Daily Skin & Hair Routine',
      'Show Cheaper Options Under PKR 10,000',
      'Change This for Summer or Winter',
    ],
    jewelry: [
      'Make Tailor (Darzi) Slip for Option 1',
      'Show Cheaper Options Under PKR 10,000',
      'Change This for Summer or Winter',
    ],
  };

  const cleanEnglishQuery = sanitizeFashionImagePrompt(prompt || opt1.title, resolvedGender, cat)
    .replace(/\b(8k resolution|studio lighting|high quality|professional)\b/gi, '')
    .replace(/,/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const formatMode: FormatMode = isMultiDayWedding ? 'comparison_table' : 'lookbook_cards';

  return {
    responseType: 'outfit_recommendation',
    formatMode,
    detectedContext: {
      gender: resolvedGender === 'women' ? 'Women' : 'Men',
      ageGroup: AGE_GROUPS.find((a) => a.id === resolvedAge)?.label || 'Young Adults',
      occasion: isMultiDayWedding ? 'Multi-Day Wedding' : cat,
      climate: /karachi|summer|humid|garmi/i.test(pLower) ? 'Warm / Humid' : /winter|sardi/i.test(pLower) ? 'Winter / Cool' : 'Balanced Weather',
      modeLabel: '',
    },
    isSpecificAdvice: false,
    specificTopic: opt1.title,
    intro: intros[language] || intros.en || '',
    followUpQuestion:
      language === 'ur'
        ? 'ان 4 مشوروں میں سے آپ کو کون سا سب سے اچھا لگا؟ کیا میں پہلے مشورے کی درزی پرچی بنا دوں؟'
        : language === 'hi'
        ? 'इन 4 सुझावों में से आपको कौन सा सबसे अच्छा लगा — क्या पहले विकल्प के लिए दर्ज़ी पर्ची बना दूँ?'
        : language === 'roman'
        ? 'In 4 options mein se aap ko kaun sa sab se zyada pasand aaya — kya Option 1 ki Darzi Slip banayein?'
        : 'Which of these 4 outfit ideas do you like best — should I make a tailor (Darzi) slip for Option 1?',
    curatedOptions,
    comparisonTable: isMultiDayWedding
      ? {
          title: '3-Day Wedding Outfit Guide (Mehndi · Barat · Walima)',
          headers: ['Event', 'Colors & Cloth', 'Outfit & Shoes', 'Grooming & Scent'],
          rows:
            resolvedGender === 'women'
              ? [
                  ['Mehndi', 'Mustard, Light Green & Pink · Soft Chiffon / Organza', 'Flared Long Shirt & Wide Pants · Embroidered Khussa', 'Fresh natural makeup, braided hair with flowers · Jasmine Scent'],
                  ['Barat', 'Deep Maroon & Gold · Raw Silk / Velvet', 'Long Wedding Dress or Skirt · Gold Block Heels', 'Rich lip color, neat eye makeup, gold necklace · Warm Oud Scent'],
                  ['Walima', 'Light Mint, Cream or Silver · Soft Silk / Net', 'Long Flared Dress or Saree · Silver or Pearl Heels', 'Soft makeup, loose waves, pearl earrings · Clean White Musk'],
                ]
              : [
                  ['Mehndi', 'Olive Green, Cream & Mustard · Soft Cotton-Silk', 'Neat Kurta + Waistcoat · Tan Peshawari Sandals', 'Clean beard edges, neat short hair · Fresh Citrus Scent'],
                  ['Barat', 'Deep Maroon, Cream or Black · Raw Silk / Velvet', 'Sherwani (long wedding coat) or Prince Coat · Gold Khussa', 'Neat blow-dried hair, fresh matte skin · Warm Oud Scent'],
                  ['Walima', 'Dark Navy, Grey or Light Blue · Fine Suiting Cloth', 'Prince Coat (stand-collar jacket) or Suit · Leather Loafers', 'Neat side-parted hair, trimmed beard · Fresh Wood Scent'],
                ],
        }
      : undefined,
    top: `${opt1.title} — ${opt1.outfitCutAndSilhouette}`,
    bottom: data.bottom,
    footwear: opt1.footwearAndSocks,
    accessories: `${opt1.accessoriesAndHardware} · Scent: ${opt1.fragranceLayering}`,
    color: opt1.colorAndSkinTone,
    colorHexes: opt1.colorHexes || data.colorHexes,
    fabricRecommendation: opt1.seasonAndFabric,
    darziTip: opt1.darziPrecision,
    estimatedBudgetPkr: opt1.estimatedBudgetPkr,
    marketLocations: data.marketLocations,
    category: cat,
    englishOutfitQuery: cleanEnglishQuery,
    googleImagesSearchUrl: `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(
      `${cleanEnglishQuery} pakistani fashion dress`
    )}`,
    followUpSuggestions: followUps[cat] || [
      'Make Tailor (Darzi) Slip for Option 1',
      'Show Cheaper Options Under PKR 10,000',
      'Change This for Summer or Winter',
    ],
  };
}
