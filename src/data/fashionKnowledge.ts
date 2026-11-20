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
  { id: 'color', iconKey: 'palette', label: 'Color Coach', prompt: 'Which colors suit my skin tone best?', desc: 'Undertone analysis & palette contrasts' },
  { id: 'festive', iconKey: 'sparkles', label: 'Festive & Wedding', prompt: 'Festive Eid and Nikkah outfit ideas with accessories', desc: 'Shaadi, Eid, Mehndi & Nikkah couture' },
  { id: 'casual', iconKey: 'shirt', label: 'Daily Casual & Fusion', prompt: 'Casual everyday kurta and modern fusion outfit ideas', desc: 'Kurta-denim fusion & everyday comfort' },
  { id: 'budget', iconKey: 'coins', label: 'Budget Wardrobe (PKR)', prompt: 'Build a smart wardrobe under PKR 15,000', desc: 'Capsule wardrobing & bazaar hacks' },
  { id: 'body', iconKey: 'ruler', label: 'Body Shape & Fit', prompt: 'What fits flatter my body shape?', desc: 'Silhouettes, shoulder drops & hemlines' },
  { id: 'weather', iconKey: 'cloud_sun', label: 'Weather & Fabric', prompt: 'Best fabrics for Karachi summer heat', desc: 'Lawn, khaddar, karandi & wash-and-wear' },
  { id: 'shoes', iconKey: 'footprints', label: 'Shoes & Accessories', prompt: 'Shoes and accessories to elevate my look', desc: 'Peshawari, khussas, watches & scents' },
  { id: 'jewelry', iconKey: 'gem', label: 'Jewelry & Ornaments', prompt: 'Pakistani jewelry pairings (Kundan, Polki, Jhumkas, Matha Patti) for festive and wedding wear', desc: 'Kundan, polki, jhumkay & chooriyan', womenOnly: true },
  { id: 'grooming', iconKey: 'briefcase', label: 'Personality Grooming', prompt: 'Grooming tips for a confident professional image', desc: 'Beard, hair, posture & fragrance' },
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
    vibe: 'Authentic cultural cuts, classical embroideries, timeless Pakistani silhouettes',
  },
  {
    id: 'fusion',
    label: 'Fusion / Modern',
    sub: 'Contemporary Mix',
    iconKey: 'zap',
    vibe: 'Kurta with straight denim or chinos, minimalist sneakers, relaxed tailored overshirts',
  },
  {
    id: 'luxury',
    label: 'Formal / Executive',
    sub: 'Regal & Tailored',
    iconKey: 'crown',
    vibe: 'Bespoke raw silk, Banarsi brocade, tailored suiting, statement waistcoats, jewel tones',
  },
  {
    id: 'minimalist',
    label: 'Casual Daily',
    sub: 'Clean & Everyday',
    iconKey: 'leaf',
    vibe: 'Clean everyday cuts, breathable solids, serene monotone palettes, effortless comfort',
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
  if (/\b(teen|school|college|14|15|16|17|matric|o[-\s]?levels|a[-\s]?levels)\b/i.test(p)) return 'teen';
  if (/\b(office|corporate|interview|meeting|job|executive|boss|manager|clinic|28|30|32|35)\b/i.test(p)) return 'pro';
  if (/\b(uncle|aunt|father|mother|abbu|ami|senior|45|50|55|60|mature|elder)\b/i.test(p)) return 'mature';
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

  let garment = resolvedGender === 'women' ? 'embroidered shalwar kameez' : 'bespoke kurta';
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

export const UI_TRANSLATIONS: Record<
  Language,
  {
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
  }
> = {
  en: {
    welcomeTitle: 'PersonaGroom AI',
    welcomeDesc: 'Welcome to PersonaGroom AI. Tell me the occasion, your age group, fabric preference or style mood — I will architect a complete look rooted in authentic Pakistani fashion.',
    topWear: 'Top Wear',
    bottomWear: 'Bottom Wear',
    footwear: 'Footwear',
    accessories: 'Accessories & Fragrance',
    colorLogic: 'Color Contrast Logic',
    fabricLabel: 'Fabric & Weave',
    darziCut: 'Master Darzi Stitching Cut',
    budgetRange: 'Estimated Budget (PKR)',
    whereToBuy: 'Recommended Markets & Outlets',
    inputPlaceholder: 'Ask styling advice, mention event, budget or upload photo...',
    voiceActive: 'Listening...',
    voiceListen: 'Voice input',
    attachPhoto: 'Attach photo or fabric piece',
    saveLook: 'Save to Lookbook',
    saved: 'Saved in Wardrobe',
    exportDarzi: 'Darzi Stitching Slip',
    askFollowUp: 'Quick Follow-up',
    viewLookbook: 'My Saved Lookbook',
    colorStudio: 'Color Season Studio',
    budgetPlanner: 'Budget Capsule Planner',
    jewelryOption: 'Jewelry & Ornaments',
    jewelryAccessories: 'Jewelry, Accessories & Scents',
    stylePreferenceLabel: 'Style Preference',
    rateLook: 'Rate This Recommendation',
    rateHelpText: 'Optional feedback saved locally to your preference notes',
    feedbackSaved: 'Feedback saved',
    stylistMemoryTitle: 'Saved Style Preferences & Notes',
    stylistMemorySubtitle: 'Actual ratings and notes you have explicitly submitted',
    satisfactionRate: 'Satisfaction Rate',
    totalRatedLooks: 'Consultations Rated',
    tellStylist: 'Add an optional note to refine next consultation...',
    changeRating: 'Edit Rating',
    clearMemory: 'Reset Stylist Memory',
  },
  roman: {
    welcomeTitle: 'PersonaGroom AI',
    welcomeDesc: 'Assalam-o-Alaikum! PersonaGroom AI mein khush aamdeed. Mujhe apna event, umar aur mood batayein — main aap ke liye Pakistani fashion ke mutabiq mukammal classy look tayyar karunga.',
    topWear: 'Top Wear (Kurta / Kameez)',
    bottomWear: 'Bottom Wear (Shalwar / Trouser)',
    footwear: 'Footwear (Joote / Khussa)',
    accessories: 'Accessories & Khushboo',
    colorLogic: 'Rang ka Contrast & Undertone',
    fabricLabel: 'Kapra (Fabric Recommendation)',
    darziCut: 'Master Darzi Silai Cut',
    budgetRange: 'Andaza Budget (PKR)',
    whereToBuy: 'Kahan se khareedein (Markets)',
    inputPlaceholder: 'Koi bhi sawal poochein ya suit / kapray ki photo upload karein...',
    voiceActive: 'Sun raha hoon...',
    voiceListen: 'Awaaz se bolein',
    attachPhoto: 'Kapra ya dress photo attach karein',
    saveLook: 'Lookbook mein mehfooz karein',
    saved: 'Wardrobe mein save ho gaya',
    exportDarzi: 'Darzi Parchi (Tailor Slip)',
    askFollowUp: 'Agle sawalat',
    viewLookbook: 'Meri Saved Looks',
    colorStudio: 'Rang & Skin Tone Studio',
    budgetPlanner: 'Budget Capsule Planner',
    jewelryOption: 'Zewarat & Ornaments',
    jewelryAccessories: 'Zewarat, Accessories & Khushboo',
    stylePreferenceLabel: 'Style Preference (Aap Ka Andaaz)',
    rateLook: 'Is Mashwaray ko Rate Karein',
    rateHelpText: 'Optional feedback jo aap ke saved notes mein mehfooz hota hai',
    feedbackSaved: 'Feedback mehfooz ho gaya',
    stylistMemoryTitle: 'Saved Style Preferences & Notes',
    stylistMemorySubtitle: 'Sirf woh pasand aur notes jo aap ne khud share kiye hain',
    satisfactionRate: 'Itmeenan ki Sharah',
    totalRatedLooks: 'Total Rated Consultations',
    tellStylist: 'AI stylist ke liye mazeed hidayaat (optional)...',
    changeRating: 'Rating Tabdeel Karein',
    clearMemory: 'Yaad-daasht Reset Karein',
  },
  ur: {
    welcomeTitle: 'پرسونا گروم اے آئی',
    welcomeDesc: 'السلام علیکم! پرسونا گروم اے آئی میں خوش آمدید۔ مجھے موقع، اپنی عمر اور پسندیدہ انداز بتائیں — میں آپ کے لیے روایتی اور جدید پاکستانی فیشن کے مطابق مکمل اور نفیس لُک تیار کروں گا۔',
    topWear: 'اوپری لباس (کرتا / قمیض)',
    bottomWear: 'نچلا لباس (شلوار / پاجامہ)',
    footwear: 'جوتے (کھسہ / پیشاواری چپل)',
    accessories: 'لوازمات و خوشبو (عطر)',
    colorLogic: 'رنگوں کا امتزاج اور سکن ٹون',
    fabricLabel: 'کپڑے کی قسم (فیبرک)',
    darziCut: 'ماسٹر درزی کٹائی اور سلائی ہدایات',
    budgetRange: 'تخمینہ بجٹ (پاکستانی روپے)',
    whereToBuy: 'خریداری کے مشہور بازار اور برانڈز',
    inputPlaceholder: 'اپنے تقریب، بجٹ یا تصویر کے ساتھ سوال پوچھیں...',
    voiceActive: 'سن رہا ہے...',
    voiceListen: 'آواز سے بولیں',
    attachPhoto: 'کپڑے یا لباس کی تصویر اپ لوڈ کریں',
    saveLook: 'لوک بک میں محفوظ کریں',
    saved: 'وارڈروب میں محفوظ',
    exportDarzi: 'درزی سلائی پرچی',
    askFollowUp: 'مزید متعلقہ سوالات',
    viewLookbook: 'میری محفوظ کردہ لوکس',
    colorStudio: 'رنگوں کا سیزنل سٹوڈیو',
    budgetPlanner: 'بجٹ کیپسول پلانر',
    jewelryOption: 'زیورات اور آرائش',
    jewelryAccessories: 'زیورات، لوازمات و خوشبو',
    stylePreferenceLabel: 'پسندیدہ اسٹائل اور انداز',
    rateLook: 'اس تجویز کو ریٹ کریں',
    rateHelpText: 'اختیاری رائے جو آپ کے محفوظ کردہ نوٹس میں شامل ہوتی ہے',
    feedbackSaved: 'رائے محفوظ ہو گئی',
    stylistMemoryTitle: 'محفوظ کردہ اسٹائل ترجیحات اور نوٹس',
    stylistMemorySubtitle: 'صرف وہ پسند اور نوٹس جو آپ نے خود درج کیے ہیں',
    satisfactionRate: 'اطمینان کی شرح',
    totalRatedLooks: 'ریٹ کردہ تجاویز',
    tellStylist: 'اسٹائلسٹ کے لیے اضافی نوٹ (اختیاری)...',
    changeRating: 'ریٹنگ تبدیل کریں',
    clearMemory: 'میموری ری سیٹ کریں',
  },
  hi: {
    welcomeTitle: 'पर्सोनाग्रूम AI',
    welcomeDesc: 'नमस्ते! पर्सोनाग्रूम AI में आपका स्वागत है। अपना अवसर, उम्र, मौसम या पसंदीदा स्टाइल बताएं — मैं आपके लिए प्रामाणिक दक्षिण एशियाई और आधुनिक फ़ैशन के अनुसार पूरा लुक तैयार करूँगा।',
    topWear: 'टॉप वियर (कुर्ता / कमीज़)',
    bottomWear: 'बॉटम वियर (सलवार / ट्राउज़र)',
    footwear: 'फ़ुटवियर (जूती / खुस्सा / चप्पल)',
    accessories: 'एक्सेसरीज़ और ख़ुशबू (अत्तर)',
    colorLogic: 'रंगों का तालमेल और स्किन टोन',
    fabricLabel: 'कपड़ा (फ़ैब्रिक सुझाव)',
    darziCut: 'मास्टर दर्ज़ी कट और सिलाई',
    budgetRange: 'अनुमानित बजट (PKR)',
    whereToBuy: 'ख़रीदारी के बाज़ार और ब्रांड्स',
    inputPlaceholder: 'स्टाइलिंग सवाल पूछें, अवसर बताएं या 1–4 फोटो अपलोड करें...',
    voiceActive: 'सुन रहा हूँ...',
    voiceListen: 'आवाज़ से बोलें',
    attachPhoto: 'कपड़े या आउटफिट की फोटो जोड़ें',
    saveLook: 'लुकबुक में सेव करें',
    saved: 'वॉर्डरोब में सेव्ड',
    exportDarzi: 'दर्ज़ी सिलाई पर्ची',
    askFollowUp: 'अगले सुझाव और सवाल',
    viewLookbook: 'मेरी सेव की गई लुक्स',
    colorStudio: 'कलर सीज़न स्टूडियो',
    budgetPlanner: 'बजट कैप्सूल प्लानर',
    jewelryOption: 'आभूषण और ज़ेवर',
    jewelryAccessories: 'ज़ेवर, एक्सेसरीज़ और ख़ुशबू',
    stylePreferenceLabel: 'स्टाइल पसंद (आपका अंदाज़)',
    rateLook: 'इस सुझाव को रेट करें',
    rateHelpText: 'वैकल्पिक फ़ीडबैक आपके स्टाइल नोट्स में सेव होता है',
    feedbackSaved: 'फ़ीडबैक सेव हो गया',
    stylistMemoryTitle: 'सेव की गई स्टाइल पसंद और नोट्स',
    stylistMemorySubtitle: 'वे रेटिंग्स और नोट्स जो आपने स्वयं साझा किए हैं',
    satisfactionRate: 'संतुष्टि दर',
    totalRatedLooks: 'कुल रेटेड लुक्स',
    tellStylist: 'अगले सुझाव को बेहतर बनाने के लिए नोट लिखें...',
    changeRating: 'रेटिंग बदलें',
    clearMemory: 'स्टाइलिस्ट मेमोरी रीसेट करें',
  },
};

export interface FeedbackTagConfig {
  id: string;
  iconKey: StudioIconKey;
  label: Record<Language, string>;
  type: 'positive' | 'negative';
}

export const FEEDBACK_TAGS: FeedbackTagConfig[] = [
  // Positive tags (for 4-5 stars)
  {
    id: 'perfect_colors',
    iconKey: 'palette',
    label: {
      en: 'Spot-on Color Palette',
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
    subtitle: 'Ivory & champagne heritage layering',
    categoryTag: 'Wedding Day',
    prompt: 'Give me 3-4 distinct Pakistani styling options for a daytime Nikkah with full fabric, color undertone, hair/beard/grooming, fragrance, footwear, and darzi stitching details.',
    occasionGroups: ['all', 'wedding_season', 'summer_humid'],
  },
  {
    label: 'Mehndi, Barat & Walima',
    iconKey: 'gem',
    title: 'Mehndi, Barat & Walima Plan',
    subtitle: '3-day wedding comparison + full looks',
    categoryTag: 'Wedding Season',
    prompt: 'Create a complete 3-day Pakistani wedding styling comparison (Mehndi, Barat, Walima) with outfits, fabrics, colors for wheatish skin, footwear, hair, fragrance, and PKR budget.',
    occasionGroups: ['all', 'wedding_season', 'winter_festive'],
  },
  {
    label: 'Kundan & Jhumka Styling',
    iconKey: 'gem',
    title: 'Kundan & Jhumka Styling',
    subtitle: 'Bridal & festive jewelry harmony',
    categoryTag: 'Ornaments',
    prompt: 'Which jewelry style (Kundan vs Polki vs Pearls) pairs best with my festive outfit, neckline cut, and makeup?',
    occasionGroups: ['all', 'wedding_season', 'winter_festive'],
    womenOnly: true,
  },
  {
    label: 'Friday Jummah Elegance',
    iconKey: 'landmark',
    title: 'Friday Jummah Elegance',
    subtitle: 'Crisp cotton kurta, collar & attar edit',
    categoryTag: 'Classic',
    prompt: 'Style 3-4 crisp Jummah kurta shalwar looks for humid Pakistani weather with fabric weights, collar cut, Peshawari chappal, beard line-up, and white musk attar.',
    occasionGroups: ['all', 'summer_humid', 'uni_daily'],
    menOnly: true,
  },
  {
    label: 'Winter Prince Coat & Shawl',
    iconKey: 'snowflake',
    title: 'Winter Festive Layering',
    subtitle: 'Velvet, jamawar & Pashmina shawl',
    categoryTag: 'Winter Festive',
    prompt: 'Design 3-4 winter festive Pakistani looks using karandi, velvet, or Pashmina shawl with deep jewel colors, Chelsea boots/khussas, warm Oud layering, and darzi fit specs.',
    occasionGroups: ['winter_festive', 'wedding_season'],
  },
  {
    label: 'Humid Karachi Summer',
    iconKey: 'sun',
    title: 'Humid Karachi Summer',
    subtitle: 'Sweat-proof boski, lawn & cambric',
    categoryTag: 'Summer Edit',
    prompt: 'Curate 3-4 sweat-resistant breathable summer looks for humid Karachi/Lahore weather with fabric physics, cooling pastels, hairstyle oil control, and citrus attars.',
    occasionGroups: ['all', 'summer_humid', 'uni_daily'],
  },
  {
    label: 'Uni Fusion Styling',
    iconKey: 'graduation_cap',
    title: 'Uni & Smart Daily Fusion',
    subtitle: 'Short kurta, tapered chinos & sneakers',
    categoryTag: 'Uni & Daily',
    prompt: 'Style 3-4 modern Pakistani university & daily casual outfits (fusion + classic) with grooming, everyday scent, watch hardware, and budget under PKR 8k per look.',
    occasionGroups: ['all', 'uni_daily', 'summer_humid'],
  },
  {
    label: 'Wardrobe under PKR 15k',
    iconKey: 'coins',
    title: 'Smart Capsule under PKR 15k',
    subtitle: 'High-value mix-and-match essentials',
    categoryTag: 'Smart Budget',
    prompt: 'Build an essential Pakistani capsule wardrobe under PKR 15,000 with 4 mix-and-match looks, bazaar hacks, darzi tips, and versatile shoes.',
    occasionGroups: ['all', 'uni_daily'],
  },
  {
    label: 'Wheatish Skin Colors',
    iconKey: 'palette',
    title: 'Wheatish Skin Color Guide',
    subtitle: 'Emerald, rust & jewel-tone palettes',
    categoryTag: 'Color Theory',
    prompt: 'Which Pakistani colors and fabrics make wheatish (gandum) skin glow in daylight and wedding lighting, with 3-4 sample looks?',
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
      fabricRecommendation: '80-count fine Egyptian cotton for kurta; raw silk or Banarsi brocade for waistcoat.',
      darziTip: 'Request a 1.25-inch ban collar with contrast inner piping, hidden snap buttons, and clean side vents.',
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
      fabricRecommendation: 'Pure chiffon or organza with dyed cotton silk lining to prevent see-through.',
      darziTip: 'Ensure a modest sweetheart neckline, 21-inch flared sharara hem, and handmade fabric loop button fastenings.',
      estimatedBudgetPkr: 'PKR 12,000 – 24,000',
      marketLocations: 'Bareeze / Sana Safinaz outlets, or Liberty Market (Lahore) / Rabi Center (Rawalpindi)',
    },
    unisex: {
      top: 'Unisex structured minimalist kurta in ivory or slate grey with self-embroidered tonal threadwork.',
      bottom: 'Tailored straight cotton trousers with ankle cuffs.',
      footwear: 'Neutral tan artisanal khussa with cushion insoles.',
      accessories: 'Pashmina shawl drape, vintage watch, and clean silver ring.',
      color: 'Tone-on-tone monochromatic neutrals with a single metallic highlight.',
      colorHexes: ['#EFECE6', '#2F3E46', '#D4AF37'],
      fabricRecommendation: 'Heavy linen blend or tropical wash-and-wear for crease resistance.',
      darziTip: 'Boxy straight cut with minimal stitching lines and hidden pockets on both sides.',
      estimatedBudgetPkr: 'PKR 6,500 – 12,000',
      marketLocations: 'Charcoal / Khaadi or Zainab Market (Karachi)',
    },
  },
  casual: {
    men: {
      top: 'Short cotton kurta in olive green, navy, or terracotta; or relaxed linen overshirt layered over a plain white crewneck.',
      bottom: 'Tapered khaki chinos or relaxed straight-leg dark wash denim.',
      footwear: 'Crisp white low-top leather sneakers or minimalist brown suede slip-ons.',
      accessories: 'Braided leather wristband, matte black watch, and canvas tote or compact backpack.',
      color: 'Earthy tone on top (olive/rust) balanced with clean neutral bottoms (beige/white) gives an effortless contemporary look.',
      colorHexes: ['#4A5335', '#F4F1EA', '#1D2A44', '#C2A68C'],
      fabricRecommendation: '100% breathable slub cotton or lightweight linen.',
      darziTip: 'Kurta length should hit 2 inches above the mid-thigh, with a curved shirt hem (daman).',
      estimatedBudgetPkr: 'PKR 3,500 – 7,500',
      marketLocations: 'Outfitters / Cougar / Rastah, or Panorama Centre (Lahore) / Zainab Market (Karachi)',
    },
    women: {
      top: 'A-line printed short kurti with bell sleeves or relaxed linen button-down tunic in warm saffron or indigo.',
      bottom: 'Off-white culottes, straight-leg denim, or wide-leg linen palazzos.',
      footwear: 'Flat minimalist slides or comfortable white court sneakers.',
      accessories: 'Silver oxidised jhumkas, patterned tote bag, and lightweight cotton printed stole.',
      color: 'One vibrant printed item grounded by solid neutral bottoms maintains visual harmony.',
      colorHexes: ['#E76F51', '#264653', '#E9D8A6', '#FFFFFF'],
      fabricRecommendation: 'Premium lawn or breathable cambric.',
      darziTip: 'Keep sleeves 3/4 with ladder lace (seedi lace) inserts at cuffs.',
      estimatedBudgetPkr: 'PKR 4,000 – 8,000',
      marketLocations: 'Sapphire / Khaadi prêt, or Karim Market (Lahore) / Tariq Road (Karachi)',
    },
    unisex: {
      top: 'Oversized boxy cotton tee or half-sleeve loose linen shirt in oat or forest green.',
      bottom: 'Wide-leg pleated trousers or vintage relaxed denim.',
      footwear: 'Retro canvas skate shoes or leather slides.',
      accessories: 'Crossbody bag, oval sunglasses, and simple steel necklace.',
      color: 'Monochrome sand/stone palette with an earthy accent.',
      colorHexes: ['#D6CCC2', '#333333', '#588157'],
      fabricRecommendation: 'Heavyweight organic cotton.',
      darziTip: 'Dropped shoulder seam with generous sleeve circumference.',
      estimatedBudgetPkr: 'PKR 4,000 – 7,000',
      marketLocations: 'Local thrift bazaars / Outfitters / Breakout',
    },
  },
  color: {
    men: {
      top: 'Warm undertone: Mustard, terracotta, deep olive, forest green, warm ivory. Cool undertone: Navy, charcoal, ice blue, emerald.',
      bottom: 'Anchor with deep charcoal, dark navy, or toasted khaki trousers.',
      footwear: 'Rich chocolate brown for warm palettes; polished black for cool palettes.',
      accessories: 'Warm tones shine with gold/brass hardware; cool tones pair with silver/steel watches.',
      color: 'Wheatish Pakistani complexions glow intensely in earthy jewel tones. Avoid washed-out neon or muddy grey-beige.',
      colorHexes: ['#A0522D', '#2D5A27', '#E5A93C', '#2C3E50'],
      fabricRecommendation: 'Lustrous fabrics like Boski or high-twist tropical wool bring out color vibrancy.',
      darziTip: 'Contrast neck placket piping in a half-shade deeper than the base fabric.',
      estimatedBudgetPkr: 'PKR 5,000 – 11,000',
      marketLocations: 'Gul Ahmed / J. / Al-Karam outlets',
    },
    women: {
      top: 'Warm tone: Coral, turmeric yellow, teal, warm peach, deep rust. Cool tone: Royal sapphire, fuchsia, lilac, pure emerald.',
      bottom: 'Matching tonal trousers or soft off-white pants to extend the vertical line.',
      footwear: 'Nude, bronze, or antiqued metallic khussas.',
      accessories: 'Antique gold and polki for warm undertones; pearls and rhodium silver for cool undertones.',
      color: 'Use the 60-30-10 ratio: 60% base kameez color, 30% dupatta/trousers, 10% high-contrast accessories.',
      colorHexes: ['#D97706', '#047857', '#F43F5E', '#FFFBEB'],
      fabricRecommendation: 'Dyed raw silk or Chanderi cotton with a subtle natural sheen.',
      darziTip: 'Match lining fabric tone strictly to the top; mismatching lining alters the outer shade.',
      estimatedBudgetPkr: 'PKR 6,000 – 14,000',
      marketLocations: 'Nishat Linen / Sapphire / Anarkali Bazaars',
    },
    unisex: {
      top: 'Deep emerald, classic navy, and rich ivory are universally flattering on all South Asian skin tones.',
      bottom: 'Charcoal grey or natural beige bottoms.',
      footwear: 'Tan brown or classic white.',
      accessories: 'Select either all-warm or all-cool metals across rings and buckles.',
      color: 'Vein check test: Green veins indicate warm undertone, blue indicates cool, mixed indicates neutral.',
      colorHexes: ['#0F4C3A', '#1A2A44', '#F4F1EA'],
      fabricRecommendation: 'Natural unbleached cotton or linen.',
      darziTip: 'Clean concealed placket so color remains uninterrupted on the chest.',
      estimatedBudgetPkr: 'PKR 4,500 – 9,000',
      marketLocations: 'Any fabric store in local city bazaars',
    },
  },
  budget: {
    men: {
      top: '3-piece capsule: 1 solid white latha kurta, 1 deep navy kurta, 1 earthy olive kurta (approx PKR 5,500 total unstitched + stitching).',
      bottom: '1 off-white shalwar + 1 khaki chino (approx PKR 3,500 total).',
      footwear: '1 versatile dark brown Peshawari chappal + 1 basic white sneakers (approx PKR 4,000).',
      accessories: '1 stainless steel watch + 1 brown leather belt (approx PKR 2,000).',
      color: 'Restricting palette to Navy, White, Olive, and Khaki enables 12+ distinct interchangeable looks.',
      colorHexes: ['#FFFFFF', '#1B2A4A', '#556B2F', '#C2B280'],
      fabricRecommendation: 'Cotton-polyester blend (wash-and-wear) requires zero ironing and lasts multiple seasons.',
      darziTip: 'Bulk stitch 3 kurtas with your neighborhood darzi for a package discount of PKR 500-800 per suit.',
      estimatedBudgetPkr: 'PKR 14,000 – 15,000 total capsule',
      marketLocations: 'Ichhra & Anarkali (Lahore) / Zainab Market & Bolton Market (Karachi) / Raja Bazaar (Rwp)',
    },
    women: {
      top: 'Buy unstitched 2-piece / 3-piece lawn suits during end-of-season sales (PKR 2,500–3,500 each); plus 2 solid dyed kurtis.',
      bottom: '1 crisp white cigarette pant + 1 classic black trouser (reusable across 10+ tops).',
      footwear: '1 neutral gold khussa + 1 versatile daily sandal (approx PKR 3,500).',
      accessories: 'Oxidised silver jhumkay (PKR 600 from local street stall) + 2 plain chiffon contrast dupattas.',
      color: 'Buy statement prints for tops, keep all bottoms solid neutral to maximize mixing.',
      colorHexes: ['#FFFFFF', '#111111', '#B8860B', '#E07A5F'],
      fabricRecommendation: 'High-density lawn in summer; Karandi or Marina in winter.',
      darziTip: 'Ask darzi for simple straight cuts without heavy lace charges; add your own PK lace from bazaar.',
      estimatedBudgetPkr: 'PKR 12,000 – 15,000 total capsule',
      marketLocations: 'End-of-season brand sales online / Liberty Market & Fortress (Lahore) / Gulf Shopping Mall (Karachi)',
    },
    unisex: {
      top: 'Capsule of 4 tops in neutral tones (white, grey, black, olive).',
      bottom: '2 versatile bottoms: 1 relaxed dark denim + 1 straight trouser.',
      footwear: '1 clean everyday sneaker.',
      accessories: 'Minimal leather bracelet and canvas tote.',
      color: 'Capsule neutrals guarantee zero clashing.',
      colorHexes: ['#F8F9FA', '#212529', '#6C757D'],
      fabricRecommendation: 'Durable combed cotton.',
      darziTip: 'Standardized measurements kept on file with one trusted tailor.',
      estimatedBudgetPkr: 'PKR 10,000 – 13,000',
      marketLocations: 'Local wholesale fabric markets',
    },
  },
  body: {
    men: {
      top: 'For tall/lean: Add waistcoats or horizontal chest embroideries. For heavier build: Darker vertical kurtas with clean sharp shoulder seams.',
      bottom: 'Mid-rise straight fit trouser; avoid super-skinny pants that exaggerate proportions.',
      footwear: 'Structured Peshawari chappals or oxford shoes balance broad builds.',
      accessories: 'Scale watch dial to wrist: 38-40mm for leaner wrists, 42-44mm for broad frames.',
      color: 'Monochromatic dark column dressing (e.g. navy head-to-toe) visually elongates height.',
      colorHexes: ['#1C2833', '#2C3E50', '#566573'],
      fabricRecommendation: 'Medium-weight structured fabrics; avoid clingy sheer fabrics for heavier builds.',
      darziTip: 'For muscular or heavy build, ask tailor for an extra 1.5 inches ease on chest and armholes.',
      estimatedBudgetPkr: 'PKR 6,000 – 12,000',
      marketLocations: 'Cambridge / Ismail Farid / Custom master tailor',
    },
    women: {
      top: 'Pear shape: A-line kameez with statement neckline. Apple shape: V-neck empire cut. Petite: Knee-length straight kurti.',
      bottom: 'Straight pants or culottes; avoid tulip shalwars on bottom-heavy silhouettes.',
      footwear: 'Pointed toe or nude heels visually lengthen legs by 2 inches.',
      accessories: 'Vertical dupatta drape over one shoulder elongates the body line.',
      color: 'Lighter tones on top with darker trousers draws eyes upward gracefully.',
      colorHexes: ['#F39C12', '#2C3E50', '#ECF0F1'],
      fabricRecommendation: 'Fluid draping fabrics like Georgette or lightweight viscose.',
      darziTip: 'Ensure kameez side chaak (slits) start right at the waistline, never too low.',
      estimatedBudgetPkr: 'PKR 7,000 – 14,000',
      marketLocations: 'Sana Safinaz / Generation / Local boutique',
    },
    unisex: {
      top: 'The shoulder seam must sit precisely at the natural acromion bone for clean posture.',
      bottom: 'Hem bottoms right above the shoe collar to eliminate messy fabric puddling.',
      footwear: 'Color-matched shoes to bottom wear lengthens the silhouette.',
      accessories: 'Avoid excessively large bags that overwhelm smaller frames.',
      color: 'Single-color column dressing creates the cleanest visual line.',
      colorHexes: ['#2B2D42', '#8D99AE', '#EDF2F4'],
      fabricRecommendation: 'Structured linen or twill cotton.',
      darziTip: 'Always pre-shrink unstitched cotton fabric before submitting to tailor.',
      estimatedBudgetPkr: 'PKR 5,000 – 10,000',
      marketLocations: 'Charcoal / Local master tailors',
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
      fabricRecommendation: 'Pakistani lawn (80/80 count) for scorching summer; Kamalia Khaddar for chill.',
      darziTip: 'Request loose armholes and half-inch wider cuffs for maximum summer ventilation.',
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
      darziTip: 'Specify 15-inch shalwar paicha or 6.5-inch trouser mori so trouser rests cleanly on shoe top.',
      estimatedBudgetPkr: 'PKR 4,500 – 12,000 per pair',
      marketLocations: 'Borjan / Servis / Hush Puppies / Moti Bazaar (Rawalpindi) / Peshawar Qissa Khwani',
    },
    women: {
      top: 'Solid monotone outfit lets embellished footwear and accessories shine.',
      bottom: 'Ankle-length trousers to display delicate anklets and khussa work.',
      footwear: 'Core 3 pairs: 1 Dabka/Tilla Khussa (eastern events), 1 Block Heel in Nude/Gold (weddings), 1 Flat Slide (daily).',
      accessories: 'Traditional payal (anklet), matching clutch with footwear metallic finish.',
      color: 'Metallic footwear (champagne gold, pewter silver) acts as a neutral across 90% of eastern outfits.',
      colorHexes: ['#D4AF37', '#E5E4E2', '#C08081'],
      fabricRecommendation: 'Velvet or pure leather base with interior cotton foam lining.',
      darziTip: 'Trouser length should be exactly 1 inch above ankle bone for footwear visibility.',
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
      top: 'Structured silhouette (band collar kurta or tailored jacket over kameez) conveys poise.',
      bottom: 'Straight, clean-cut cigarette trousers.',
      footwear: 'Closed pumps, neat mules, or polished flat khussas.',
      accessories: 'Subtle pearl studs, structured tote bag, well-groomed brows, and a clean signature floral-musk scent.',
      color: 'Subtle neutrals (taupe, blush, navy, ivory) project elegance and composure.',
      colorHexes: ['#484848', '#E6D7CD', '#2E3A59'],
      fabricRecommendation: 'Wrinkle-resistant viscose or crepe silk.',
      darziTip: 'Clean concealed shoulder snap to keep bra straps and dupatta securely in place.',
      estimatedBudgetPkr: 'PKR 4,000 – 8,000 grooming essentials',
      marketLocations: 'Lulusar / Generation / Saeed Ghani',
    },
    unisex: {
      top: 'Neat seams, spotless collar, and upright posture.',
      bottom: 'Clean press and balanced hem.',
      footwear: 'Spotless, maintained footwear.',
      accessories: 'Daily basic skincare: Gentle cleanser, non-greasy moisturiser, and broad-spectrum SPF50.',
      color: 'Clean, understated palette.',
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
      darziTip: 'Neckline depth must be planned to leave exactly 2.5 to 3 inches between the neck collar and necklace drape so jewels do not overlap fabric embroidery.',
      estimatedBudgetPkr: 'PKR 8,000 – 35,000 (Bridal / Festive Semiprecious)',
      marketLocations: 'Suhail Zargar & Anarkali Sarafa Bazaar (Lahore) / Tariq Road & Clifton (Karachi) / Rabi Center (Rawalpindi)',
    },
    unisex: {
      top: 'Minimalist statement neckline.',
      bottom: 'Straight trousers.',
      footwear: 'Artisanal footwear.',
      accessories: 'Vintage watch, cuff bracelet, and clean silver ring.',
      color: 'Balanced monochrome accents with metallic sheen.',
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
          ? 'تفصیلی اسٹائلنگ اور گرومنگ بریک ڈاؤن:\n\n1) کپڑے کا انتخاب (فیبرک اور موسم): گرمی اور نمی میں سوتی لان، مصر کا لٹھا، بوسکی (8–12 پاؤنڈ) یا رِنکل فری واش اینڈ ویئر بہترین رہتا ہے کیونکہ یہ ہوا دار ہوتا ہے اور پورا دن کریز برقرار رکھتا ہے۔ سردیوں میں کمالیہ کھدر یا کرنڈی پہنیں تاکہ شیپ مضبوط رہے۔\n2) سکن انڈرٹون اور رنگ: گندمی اور اولیو رنگت پر آئوری، سیج گرین، نیوی اور چارکول چہرے پر قدرتی چمک لاتے ہیں۔\n3) درزی کٹ اور سلیویٹ: بین کالر (1.25–1.5 انچ)، سیدھا کاندھا، 6.5 سے 7 انچ ٹیپرڈ ٹراؤزر موری اور متوازن چاک قد کو لمبا اور نفیس دکھاتے ہیں۔\n4) گرومنگ اور جوتے: صاف چیک لائن، ایڈمز ایپل سے دو انگلی اوپر نیٹ نیک لائن، ہلکا موئسچرائزر + SPF50، اور ڈبل سول پشاوری چپل یا کھسہ لُک کو مکمل کرتے ہیں۔'
          : isHi
          ? 'विस्तार से स्टाइलिंग और ग्रूमिंग गाइड:\n\n1) फ़ैब्रिक और मौसम विज्ञान: गर्मी और उमस में ब्रीदेबल कॉटन, बोस्की, लॉन या वॉश-एंड-वियर चुनें क्योंकि ये पसीना सोखकर भी क्रिस्प ड्रेप बनाए रखते हैं। सर्दियों में खद्दर या करंडी बेहतर स्ट्रक्चर देते हैं।\n2) स्किन टोन और रंग: गेहुंआ/वॉर्म अंडरटोन पर नेवी, ऑलिव, आइवरी और एमराल्ड रंग चेहरे को निखारते हैं।\n3) टेलरिंग कट और लेयरिंग: 1.25–1.5 इंच बैन कॉलर, शार्प शोल्डर सीम, 6.5–7 इंच टेपर्ड ट्राउज़र मोरी और सही कुर्ता लंबाई पोस्चर को संतुलित दिखाती है।\n4) स्टेप-बाय-स्टेप ग्रूमिंग व जूते: प्राकृतिक चीकलाइन्स, साफ़ नेकलाइन, रोज़ाना जेंटल क्लेंज़र + SPF50 और लेदर लोफ़र्स या पेशावरी चप्पल पहनें।'
          : isRoman
          ? 'Aayein is ko bilkul detail mein step-by-step samajhte hain:\n\n1) Fabric & Climate Logic: Agar garmi ya humidity zyada ho toh wash-and-wear micro-twill, Pima cotton/latha, ya 8–12 pound boski best rehti hai — yeh sweat absorb karke bhi body par chipakti nahi aur crease crisp rakhti hai. Sardi mein Kamalia khaddar ya textured karandi structured drape deti hai; shaadi/festive par raw silk ya cotton-net royal volume banati hai.\n\n2) Color Contrast & Skin Undertone: Pakistani wheatish/gandum aur olive skin tones par sage olive, deep navy, ivory, espresso brown aur emerald green sab se zyada khilte hain kyunke yeh warm undertone ko balance karte hain bina complexion ko dull kiye.\n\n3) Darzi Cut & Layering Geometry: Ban collar ki height 1.25–1.5 inch rakhein (gardan lambi lagti hai), shoulder seam bilkul bone par giray, aur modern tapered trousers ki mori 6.5–7 inch rakhein taake footwear clean nazar aaye.\n\n4) Step-by-Step Grooming & Shoes: Cheekline natural aur crisp rakhein, neckline Adam’s apple se 2 unglian upar clean karein, subah gentle face wash + lightweight moisturizer + SPF50 lagayein, aur look ko Noruzi Peshawari chappal, handcrafted khussa ya suede penny loafers ke sath pair karein.'
          : 'Here is a comprehensive styling & grooming breakdown:\n\n1) Fabric Physics & Climate: Choose breathable two-ply cotton, 8–12 lb boski, or wrinkle-resistant wash-and-wear for humid weather so the drape stays crisp without clinging. For winter, textured Kamalia khaddar or karandi holds a sharp architectural line; for festive wear, raw silk and cotton-net elevate depth.\n\n2) Skin Undertone & Color Harmony: On South Asian wheatish/olive undertones, deep navy, ivory, sage olive, emerald, and warm charcoal illuminate the face without washing out contrast.\n\n3) Layering & Darzi Cuts: Request a 1.25–1.5 inch structured ban collar, natural shoulder seam placement, and modern tapered trousers (6.5–7" hem opening) so the hem breaks cleanly above your shoes.\n\n4) Step-by-Step Grooming & Footwear: Keep cheeklines crisp and shave the neckline two fingers above your Adam’s apple, follow a simple cleanser + moisturizer + SPF50 routine, and finish with double-sole Noruzi Peshawari chappals, khussas, or matched-leather loafers.'
        : isUr
        ? 'وعلیکم السلام! میں آپ کا پرسنل پاکستانی فیشن اور گرومنگ کنسلٹنٹ ہوں۔ بتائیں آج کس تقریب، لباس یا گرومنگ کے بارے میں مشورہ چاہیے؟'
        : isHi
        ? 'नमस्ते! मैं आपका पर्सनल फ़ैशन और ग्रूमिंग सलाहकार हूँ। बताइए आज किस अवसर, आउटफिट या ग्रूमिंग रूटीन पर सलाह चाहिए?'
        : isRoman
        ? 'Walaikum Assalam! Main bilkul theek hoon, shukriya. Aap batayein aaj kis event ke liye look plan karna hai ya apni styling & grooming ke kis hissay par mashwara chahiye?'
        : 'Walaikum Assalam! I am ready to help with your styling and grooming. Tell me what occasion you are dressing for or share a photo for personalized feedback.',
      followUpQuestion: isUr
        ? 'کیا آپ کسی خاص تقریب کے لیے لباس دیکھ رہے ہیں یا روزمرہ گرومنگ ٹپس چاہتے ہیں؟'
        : isHi
        ? 'क्या आप किसी ख़ास अवसर के लिए आउटफिट देख रहे हैं या रोज़मर्रा की ग्रूमिंग टिप्स चाहते हैं?'
        : isRoman
        ? 'Kya aap is look ko kisi khaas event, weather ya budget (PKR) ke mutabiq customize karwana chahenge?'
        : 'Would you like to tailor this further for a specific event, climate, or PKR budget?',
      category: 'casual',
      wantsReferenceImages: false,
      referenceImages: [],
      followUpSuggestions: [],
    };
  }

  const isOutfitRequest = /outfit|clothes|clothing|dress|suit|kapr|jora|shalwar|kurta|kameez|sherwani|lehenga|maxi|sari|saree|wardrobe|capsule|complete look|formal wear|casual wear|eid|wedding|shadi|nikkah|barat|walima|mehndi/i.test(pLower);

  const isHairOrBeard = /hair|cut|fade|taper|hairstyle|buzz|undercut|beard|daari|darhi|shave|mustache|facial|skincare|skin\s?care|groom/i.test(pLower);
  const isFragrance = /fragrance|attar|perfume|scent|oud|khushbu|khushboo|dehn/i.test(pLower);
  const isShoesOnly = /shoe|khussa|peshawari|sneaker|chappal|boot|footwear|sandals/i.test(pLower) && !isOutfitRequest;
  const isJewelryOnly = /jhumka|kundan|polki|bangle|choori|necklace|earring|jewelry|jewel|choker|matha patti/i.test(pLower) && !isOutfitRequest;
  const isEtiquette = /etiquette|posture|manners|personality|confidence|interview|body language/i.test(pLower);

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
          ? 'چہرے کی بناوٹ اور پروفیشنل شخصیت کے لیے مکمل گرومنگ گائیڈ:\n\n• ہیئر کٹ اور اسٹائلنگ: سائیڈز پر لو-ٹو-مڈ ٹیپر فیڈ رکھیں اور اوپر 2.5–3 انچ قدرتی ٹیکسچر چھوڑیں؛ ہلکا میٹ پومڈ یا سی سالٹ سپرے قدرتی والیم دیتا ہے۔\n• داڑھی کی جیومیٹری: گالوں کی لائن کو قدرتی و سیدھا رکھیں، اور گردن کی لائن ایڈمز ایپل سے دو انگلیاں اوپر صاف کریں تاکہ جَو لائن شارپ لگے۔\n• روزمرہ اسکن کیئر (صبح و شام): ہلکے جینٹل کلینزر سے دھوئیں، آئل فری موئسچرائزر لگائیں، اور دن میں SPF50 سن اسکرین لازمی لگائیں۔ (کسی بھی مستقل جلد یا بال گرنے کے مسئلے پر ڈرماٹولوجسٹ سے مشورہ ضرور کریں۔)'
          : isHi
          ? 'चेहरे के अनुसार स्टेप-बाय-स्टेप हेयर, बियर्ड और स्किनकेयर रूटीन:\n\n• हेयरस्टाइल व केयर: किनारों पर लो-टू-मिड टेपर फ़ेड रखें और ऊपर 2.5–3 इंच टेक्सचर्ड लेंथ; नैचुरल फ़िनिश के लिए हल्का मैट क्ले इस्तेमाल करें।\n• दाढ़ी की शेपिंग: गालों की लाइन साफ़ रखें और नेकलाइन एडम्स एप्पल से दो उँगली ऊपर ट्रिम करें ताकि जॉलाइन शार्प दिखे।\n• डेली स्किनकेयर: जेंटल क्लेंज़र, नॉन-ग्रीसी मॉइस्चराइज़र और रोज़ सुबह ब्रॉड-स्पेक्ट्रम SPF50। (लगातार एक्ने या हेयरफ़ॉल के लिए डर्मेटोलॉजिस्ट से सलाह लें।)'
          : isRoman
          ? 'Face framing aur confident grooming ke liye yeh step-by-step routine follow karein:\n\n1) Haircut & Haircare: Sides par clean low-to-mid taper fade rakhein aur top par 2.5–3 inch natural volume chhor dein (textured crop ya side-swept quiff). Hair wash hafte mein 2–3 dafa sulfate-free shampoo se karein aur styling ke liye greasy gel ki jagah lightweight matte clay use karein.\n\n2) Beard Geometry: Gaalon ki cheekline ko razor ya trimmer se natural-crisp rakhein, aur neckline ko bilkul Adam’s apple se 2 unglian upar curve mein clean karein — is se jawline instantly sharp dikhti hai. Roz 2–3 qatray beard oil dryness aur itching se bachata hai.\n\n3) Practical Skincare (AM/PM): Subah gentle cleanser + lightweight gel moisturizer + SPF50 sunscreen (dhoop aur tanning se bachao ke liye zaroori); raat ko sirf cleanser + hydrating moisturizer.\n\nNote: Agar aapko persistent acne, scalp flaking ya zyada hair-fall ka issue ho toh dermatologist se zaroor consult karein.'
          : 'Follow this step-by-step hair, beard, and skincare execution plan:\n\n1) Haircut & Haircare: Ask your barber for a low-to-mid taper fade on the sides while keeping 2.5–3 inches of textured length on top. Wash 2–3x weekly with a mild shampoo and style with matte clay instead of heavy wet gels.\n\n2) Beard Sculpting: Define a clean, natural cheekline and trim your neckline cleanly two fingers above your Adam’s apple to sharpen your jawline. Apply 2–3 drops of beard oil daily to soften texture.\n\n3) Daily Skincare Routine: AM — gentle cleanser, lightweight non-comedogenic moisturizer, broad-spectrum SPF50; PM — cleanse and hydrate.\n\nNote: For persistent acne, irritation, or scalp hair loss, always consult a qualified dermatologist.',
        followUpQuestion: isUr
          ? 'آپ کا فیس شیپ گول ہے یا اوول، تاکہ میں بالوں کی صحیح لمبائی بتا سکوں؟'
          : isHi
          ? 'क्या आप ऊपर बाल मीडियम लेंथ में रखना पसंद करते हैं या शॉर्ट क्रॉप?'
          : isRoman
          ? 'Aap ka face shape (round, oval, square) ya skin type (oily/dry) kaisa hai taake main ise mazeed customize kar sakoon?'
          : 'What is your face shape (oval, round, square) and skin type (oily, dry, combination) so I can fine-tune this?',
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
          ? 'پاکستانی موسم اور لباس کے لیے خوشبو کی مکمل گائیڈ:\n\n• گرمی و دن کے اوقات: سفید مشک (White Musk)، خس یا سٹرس نوٹس تازگی دیتے ہیں اور پسینے کے ساتھ بھاری نہیں ہوتے۔\n• شام اور شادی بیاہ: خالص کمبوڈی عود (Dehn al Oud)، طائف روز یا عنبر اور لکڑی کے نوٹس شیروانی اور ریشمی کپڑوں پر گھنٹوں مہکتے ہیں۔\n• لگانے کا طریقہ: نہانے کے فوراً بعد نم جلد (کلائی، کان کے پیچھے، گردن) پر ہلکا سا لگائیں اور رگڑیں نہیں۔'
          : isHi
          ? 'मौसम और अवसर के अनुसार अत्तर व ख़ुशबू चुनने का तरीक़ा:\n\n• दिन व गर्मी: व्हाइट मस्क, खस (वेटिवर) या सिट्रस नोट्स हल्के और तरोताज़ा रहते हैं।\n• शाम व शादी: शुद्ध ऊद, ताइफ़ रोज़ और एम्बर नोट्स पारंपरिक कपड़ों पर गहरा शाही असर छोड़ते हैं।\n• लगाने की तकनीक: नहाने के बाद कलाई और गर्दन के पल्स पॉइंट्स पर हल्का डैब करें—रगड़ें नहीं।'
          : isRoman
          ? 'Pakistani mausam aur cultural elegance ke hisaab se fragrance layering bohat farq daalti hai:\n\n1) Daytime & Summer: High heat mein heavy sweet perfumes sir dard kar dete hain — din ke waqt White Musk, Khus (Vetiver), Neroli ya fresh Bergamot notes lagayein jo clean aur airy aura banate hain.\n\n2) Festive & Evening Events: Shaadi, Jummah ya dinner ke liye Dehn al Oud, Taif Rose, Saffron aur Amber woody notes shalwar kameez, waistcoat ya sherwani par 8–10 ghante luxury projection dete hain.\n\n3) Application Rule: Shower ke baad unscented moisturizer lagakar attar/perfume ko pulse points (wrists, behind ears, collarbone) par halka dab karein — kabhi aapas mein ragrain nahi warna top notes toot jate hain.'
          : 'Fragrance selection shifts dramatically with Pakistani humidity and occasion:\n\n1) Daytime & Heat: Opt for crisp White Musk, Vetiver (Khus), or citrus-bergamot blends that stay refreshing instead of cloying in high temperatures.\n\n2) Evening & Festive: Layer warm Dehn al Oud, Taif Rose, amber, and sandalwood notes over raw silk or wool waistcoats for long-lasting projection.\n\n3) Longevity Technique: Moisturize lightly first, then dab onto pulse points (wrists, behind ears, collarbone) without rubbing so top notes stay intact.',
        followUpQuestion: isHi
          ? 'क्या आप रोज़मर्रा के लिए हल्की ख़ुशबू ढूँढ रहे हैं या किसी शादी/फ़ंक्शन के लिए?'
          : isRoman
          ? 'Kya aap daily uni/office wear ke liye light khushboo dhoond rahe hain ya shaadi/festive night ke liye?'
          : 'Are you looking for an everyday fresh scent or a statement festive evening attar?',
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
          ? 'پاکستانی لباس کے ساتھ جوتوں اور کٹنگ کی مکمل گائیڈ:\n\n• روایتی شلوار قمیض / کُرتا: ڈبل سول نوروزی پشاوری چپل (آکس بلڈ، ٹین یا میٹ بلیک) یا ہاتھ سے کڑھا کھسہ پہنیں۔\n• فیوژن (کُرتا + چینو/ٹراؤزر): سوئیڈ پینی لوفرز یا ڈبل مونک اسٹریپ پروفیشنل اور اسمارٹ لُک دیتے ہیں۔\n• درزی ٹپ: ٹراؤزر یا پاجامہ کی لمبائی جوتے کے اوپری کنارے سے آدھا انچ اوپر رکھیں اور چمڑے کا رنگ گھڑی کی بیلٹ سے میچ کریں۔'
          : isHi
          ? 'आउटफिट के साथ सही फ़ुटवियर पेयरिंग गाइड:\n\n• पारंपरिक कुर्ता-पायजामा: हैंडक्राफ़्टेड डबका/तिल्ला खुस्सा या डबल-सोल पेशावरी चप्पल सबसे क्लासी लगते हैं।\n• फ़्यूज़न व स्मार्ट कैज़ुअल: लेदर/सुएड पेनी लोफ़र्स या डबल-मंक स्ट्रैप जूतों से शार्प लुक मिलता है।\n• पैंट लेंथ रूल: ट्राउज़र की हेम जूते के कॉलर से लगभग 0.5 इंच ऊपर रखें और बेल्ट-वॉच के लेदर को एक टोन में रखें।'
          : isRoman
          ? 'Pakistani aur smart-casual styling mein footwear pooray outfit ka anchor hota hai:\n\n1) Traditional Kurta Shalwar & Waistcoat: Double-sole Noruzi ya Kaptaan Peshawari chappal (oxblood brown, dark tan, ya matte black) sab se timeless aur masculine fall deti hai; festive nights par hand-embroidered dabka/tilla khussa pair karein.\n\n2) Modern Fusion (Kurta + Tapered Trousers / Chinos): Suede penny loafers, Chelsea boots (winter), ya double-monk strap leather shoes sab se refined smart-casual contrast banate hain.\n\n3) Darzi Hem & Leather Harmony: Trouser ki mori 6.5–7 inch aur length shoe collar se 0.5 inch upar rakhein taake joota press na ho, aur belt + watch strap ka leather tone footwear se match zaroor karein.'
          : 'Footwear anchors the silhouette of both eastern and fusion outfits:\n\n1) Traditional Eastern Wear: Pair kurta-shalwar or waistcoats with double-sole Noruzi/Kaptaan Peshawari chappals in oxblood, tan, or matte black, or switch to handcrafted tilla/dabka khussas for weddings.\n\n2) Modern Fusion & Smart Casual: Match slim tapered trousers or chinos with suede penny loafers, double-monk straps, or clean leather court sneakers.\n\n3) Hem & Leather Rule: Keep trouser hems cleanly tailored (6.5–7" opening resting lightly above the shoe collar) and match leather tones across your shoes, belt, and watch strap.',
        followUpQuestion: isHi
          ? 'आप किस रंग के आउटफिट के साथ जूते मैच करना चाहते हैं?'
          : isRoman
          ? 'Kis rang ke kurta ya suit ke sath footwear match karna chahte hain?'
          : 'Which outfit color and event are you matching your footwear with?',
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
          optionLabel: 'Option 1: The Timeless Royal Classic',
          title: isCasualOrBudget
            ? 'Ivory Chikankari Straight Kameez & Organza Dupatta'
            : 'Champagne Ivory Kalidar with Emerald Tilla Borders',
          vibeSummary: 'Effortless heritage grace built for family cameras and timeless poise.',
          outfitCutAndSilhouette:
            'Tailored straight-to-A-line kameez with modest sweetheart/boat neckline, 3/4 sleeves with pearl loops, paired with cigarette pants and single-shoulder dupatta drape.',
          seasonAndFabric:
            isCasualOrBudget
              ? '100% breathable Swiss lawn or fine cambric cotton with soft mulmul dupatta so humidity stays cool all day.'
              : 'Pure 80g raw silk shirt with dyed cotton-silk lining and featherlight organza dupatta for structured drape.',
          colorAndSkinTone:
            'Warm Ivory & Deep Emerald (#F5F1E6 + #0F4C3A) brightens wheatish (gandum) and olive undertones without washing out fair or dusky complexions.',
          colorHexes: ['#F5F1E6', '#0F4C3A', '#D4AF37'],
          footwearAndSocks:
            'Champagne gold dabka-worked leather khussa or 2-inch cushioned block heel; pair with sheer cushioned heel-grips.',
          accessoriesAndHardware:
            'Antique Kundan stud-jhumkas, delicate pearl ring, rose-gold bracelet watch, and silk potli clutch.',
          hairStyling:
            'Center-parted soft low chignon or loose Hollywood waves secured with lightweight anti-humidity smoothing serum.',
          groomingOrMakeup:
            'Satin-matte skin finish, warm bronze crease, soft kohl tightline, and terracotta-rose lip tint.',
          fragranceLayering:
            'Daytime: White Musk & Jasmine mist. Evening: Taif Rose layered lightly over warm Sandalwood attar on pulse points.',
          postureAndEtiquette:
            'Pin the dupatta lightly at the left shoulder seam so both hands stay free while greeting elders with poise.',
          darziPrecision:
            'Leave 2.5" breathing clearance under neckline for jewelry, conceal side zippers cleanly, and hem trousers 1" above ankle.',
          estimatedBudgetPkr: isCasualOrBudget ? 'PKR 6,500 – 11,000' : 'PKR 14,000 – 24,000',
          smartShoppingTip:
            'Buy plain dyed raw silk yardage in Liberty/Tariq Road and add custom gota/kiran lace separately to save 35% over designer prêt.',
        },
        {
          optionNumber: 2,
          optionLabel: 'Option 2: The Modern Trendsetter',
          title: isCasualOrBudget
            ? 'Sage Linen Co-Ord Tunic & Wide-Leg Trousers'
            : 'Teal Crushed Tissue Angrakha & Draped Dupatta',
          vibeSummary: 'Contemporary Pakistani boutique silhouette with crisp architectural lines.',
          outfitCutAndSilhouette:
            'Relaxed dropped-shoulder short kurti or asymmetric wrap angrakha, flared sleeves with seedi-lace inserts, paired with wide culottes or flowing sharara.',
          seasonAndFabric:
            'Combed cotton-linen blend for airy daily movement or lightweight shimmer tissue/cotton-net for festive twilight.',
          colorAndSkinTone:
            'Dusty Sage & Burnt Copper (#5E716A + #B45309) neutralizes yellow sallow tones on wheatish and dusky complexions.',
          colorHexes: ['#5E716A', '#B45309', '#F3EAD8'],
          footwearAndSocks:
            'Minimalist tan square-toe mules or clean white leather court sneakers for uni/casual movement.',
          accessoriesAndHardware:
            'Brushed silver chandbalis, structured leather crossbody bag, and slim rectangular gold/steel watch.',
          hairStyling:
            'Textured half-up claw-clip wave or sleek middle-part blowdry finished with matte sea-salt spray.',
          groomingOrMakeup:
            'Dewy cheek blush, feathered natural brows, brown mascara, and hydrated peach-nude gloss.',
          fragranceLayering:
            'Crisp Bergamot, Neroli & White Tea scent for daytime freshness and airy projection.',
          postureAndEtiquette:
            'Walk with relaxed shoulders and keep sleeve cuffs neat above wristwatches for clean silhouette framing.',
          darziPrecision:
            'Specify 13" sleeve opening on bell cuffs and French inner seams (gum silai) so delicate organza/linen edges never chafe.',
          estimatedBudgetPkr: isCasualOrBudget ? 'PKR 5,500 – 9,500' : 'PKR 13,500 – 22,000',
          smartShoppingTip:
            'Pair one solid unstitched designer dupatta with a tailored solid co-ord base to multiply wearability across 5+ events.',
        },
        {
          optionNumber: 3,
          optionLabel: 'Option 3: The Smart Budget-Master Look',
          title: 'Powder Blush Solid Kurti, White Cigarette Pants & Contrast Stole',
          vibeSummary: 'Old-money restraint that looks triple its actual PKR cost.',
          outfitCutAndSilhouette:
            'Clean straight knee-length kurta with crisp ban-slit neckline, full sleeves, crisp white cigarette trousers, and printed chiffon contrast dupatta.',
          seasonAndFabric:
            'High-density 80/80 Swiss cotton lawn or wrinkle-resistant viscose crepe that resists creasing all day.',
          colorAndSkinTone:
            'Soft Powder Rose & Pure White (#E8C5C4 + #FFFFFF) lifts facial brightness naturally on fair, wheatish, and deeper tones.',
          colorHexes: ['#E8C5C4', '#FFFFFF', '#475569'],
          footwearAndSocks:
            'Versatile neutral beige flat sandals or classic black velvet khussas (reusable across 10+ outfits).',
          accessoriesAndHardware:
            'Oxidised silver small jhumkas (under PKR 800), everyday leather strap watch, and woven canvas tote.',
          hairStyling:
            'Neat low braided ponytail or sleek straight hair tucked behind ears to spotlight earrings.',
          groomingOrMakeup:
            'Clean SPF50 matte primer, tinted lip balm, and subtle winged eyeliner for instant polish in 5 minutes.',
          fragranceLayering:
            'Light Cotton Flower or Soft Rose body mist paired with unscented lotion for 6-hour longevity.',
          postureAndEtiquette:
            'Always keep solid fabrics freshly steamed—zero wrinkles is the #1 secret behind luxury presence on a budget.',
          darziPrecision:
            'Ask your neighborhood master darzi for a single neat piping trim along the chaak and keep cigarette pant hem at 6.5" opening.',
          estimatedBudgetPkr: 'PKR 4,500 – 8,500',
          smartShoppingTip:
            'Keep white cigarette pants and black straight trousers as fixed closet anchors; only rotate fresh tops/dupattas from end-of-season sales.',
        },
        {
          optionNumber: 4,
          optionLabel: 'Option 4: The Bold / Statement Look',
          title: 'Deep Ruby Maroon & Antique Gold Heritage Ensemble',
          vibeSummary: 'High-contrast festive command that dominates evening wedding halls.',
          outfitCutAndSilhouette:
            'Long flowing front-open jacket over raw-silk bodice with deep flared gharara/lehenga skirt and scalloped gota border dupatta.',
          seasonAndFabric:
            'Lustrous raw silk, velvet accents (winter), or pure crinkled chiffon (summer) with breathable cotton-silk inner.',
          colorAndSkinTone:
            'Rich Ruby Maroon & Antique Zari Gold (#7F1D1D + #D4AF37) creates luminous evening contrast on wheatish and deep complexions.',
          colorHexes: ['#7F1D1D', '#D4AF37', '#1F2937'],
          footwearAndSocks:
            'Velvet gold-tilla embroidered khussa or strappy metallic bronze block heels.',
          accessoriesAndHardware:
            'Polki or Kundan statement choker with matching matha-patti/passa, glass bangles, and embroidered velvet potli.',
          hairStyling:
            'Voluminous soft curls pinned back on one side to frame jewelry and jawline cleanly.',
          groomingOrMakeup:
            'Luminous golden highlighter, smudged espresso smokey eye, and classic deep berry or crimson lip.',
          fragranceLayering:
            'Warm Saffron, Amber, and Rose-Oud attar applied gently behind ears and collarbones.',
          postureAndEtiquette:
            'Hold an unhurried upright stance when entering—let bold color and metallic embroidery carry the room without over-accessorizing.',
          darziPrecision:
            'Match inner lining dye accurately to outer fabric so maroon never shifts brownish under flash photography.',
          estimatedBudgetPkr: 'PKR 18,000 – 32,000',
          smartShoppingTip:
            'Invest in timeless bridal/semi-bridal jewelry replicas from Anarkali/Tariq Road and keep embroidery concentrated on neckline & dupatta borders.',
        },
      ];
    }

    // Menswear (default for 'men' or 'unisex')
    return [
      {
        optionNumber: 1,
        optionLabel: 'Option 1: The Timeless Royal Classic',
        title: isCasualOrBudget
          ? 'Crisp Ivory Cotton-Latha Kurta & Charcoal Waistcoat'
          : '8-Pound Boski Ivory Kurta with Deep Emerald Waistcoat',
        vibeSummary: 'Aristocratic Pakistani heritage look trusted across Nikkah, Eid, and formal dinners.',
        outfitCutAndSilhouette:
          'Tailored-straight kurta hitting just above knee with 1.25" crisp ban collar, concealed placket, paired with knife-pleated straight shalwar and structured 5-button waistcoat.',
        seasonAndFabric:
          isCasualOrBudget
            ? 'Breathable 80-count Egyptian cotton or wrinkle-resistant wash-and-wear micro-twill engineered for Pakistani humidity.'
            : 'Pure 8–12 pound spun Boski kurta (cool against skin, fluid drape) topped with textured raw silk or Jamawar waistcoat.',
        colorAndSkinTone:
          'Warm Ivory & Bottle Emerald (#F6F3EB + #0F4C3A) flatters fair, wheatish (gandum), and dusky skin tones alike by illuminating the jawline.',
        colorHexes: ['#F6F3EB', '#0F4C3A', '#8B5A2B'],
        footwearAndSocks:
          'Handcrafted double-sole Noruzi Peshawari chappal in oxblood or saddle tan leather (no socks needed for open Peshawari).',
        accessoriesAndHardware:
          'Tan leather-strap dress watch (gold/cream dial), subtle brass waistcoat chain/lapel pin, and tortoiseshell acetate sunglasses for daytime.',
        hairStyling:
          'Classic clean side-part or medium textured crop with low taper fade; tame flyaways using matte clay (zero wet grease).',
        groomingOrMakeup:
          'Crisp razor-defined natural cheekline, neckline shaved strictly two fingers above Adam’s apple, beard balm + AM SPF50 moisturizer.',
        fragranceLayering:
          'Daytime: White Musk + Bergamot. Evening: Pure Cambodian Oud or Taif Rose attar dabbed lightly on wrists and behind ears.',
        postureAndEtiquette:
          'Always leave the bottom waistcoat button unfastened when sitting or walking—this classic rule prevents chest pulling.',
        darziPrecision:
          'Ask darzi for exact shoulder seam alignment on the acromion bone, 1.25" interlined ban collar, and 15" clean shalwar paicha.',
        estimatedBudgetPkr: isCasualOrBudget ? 'PKR 7,500 – 13,000' : 'PKR 12,000 – 22,000',
        smartShoppingTip:
          'Stitch two neutral kurtas (ivory + charcoal) and rotate contrasting waistcoats from local bazaars to double your festive wardrobe.',
      },
      {
        optionNumber: 2,
        optionLabel: 'Option 2: The Modern Trendsetter',
        title: isCasualOrBudget
          ? 'Olive Short Kurta, Tapered Sand Chinos & Clean Loafers'
          : 'Midnight Navy Mandarin Prince Coat & Tapered Trousers',
        vibeSummary: 'Sharp contemporary fusion built for modern university, engagement, and Walima crowds.',
        outfitCutAndSilhouette:
          'Slim-tailored short kurta (or structured Bandhgala Prince Coat) with asymmetric/concealed placket, curved shirt hem, and modern tapered trousers (6.5–7" mori).',
        seasonAndFabric:
          isCasualOrBudget
            ? 'Lightweight slub cotton-linen or breathable stretch twill that keeps sharp structure without trapping sweat.'
            : 'Fine tropical worsted suiting or matte textured raw silk engineered to hold structured lapels cleanly.',
        colorAndSkinTone:
          'Deep Midnight Navy & Warm Sand (#1E3A8A + #D6C7B2) sharpens wheatish and olive undertones with strong executive contrast.',
        colorHexes: ['#1E3A8A', '#D6C7B2', '#3F2E21'],
        footwearAndSocks:
          'Espresso suede penny loafers or sleek double-monk leather shoes worn with invisible no-show socks (or matching charcoal dress socks for winter).',
        accessoriesAndHardware:
          'Brushed stainless steel minimalist watch, braided dark-brown belt matching shoe leather, and crisp silk pocket square.',
        hairStyling:
          'Textured modern quiff or messy crop with high skin/mid drop fade; prep damp hair with sea-salt spray + light matte paste.',
        groomingOrMakeup:
          'Stubble/3–5mm uniform boxed beard with clean upper-lip trim, gentle daily cleanser + gel oil-control moisturizer.',
        fragranceLayering:
          'Fresh Woody Aromatic (Cedarwood, Ambroxan, Grapefruit) for modern uni/evening projection without overpowering indoors.',
        postureAndEtiquette:
          'Keep cuffs unbuttoned by one quarter-inch below Prince Coat sleeves so your shirt cuff & watch peek out naturally.',
        darziPrecision:
          'Trouser length must break cleanly 0.5" above shoe collar with zero fabric puddling; keep Prince Coat chest canvas breathable.',
        estimatedBudgetPkr: isCasualOrBudget ? 'PKR 6,000 – 10,500' : 'PKR 15,000 – 26,000',
        smartShoppingTip:
          'Pair a tailored navy Prince Coat over a crisp white kurta-pajama you already own for instant bespoke formal transformation.',
      },
      {
        optionNumber: 3,
        optionLabel: 'Option 3: The Smart Budget-Master Look',
        title: 'Steel Grey Wash-and-Wear Kurta Shalwar & Matte Black Peshawari',
        vibeSummary: 'Clean, crease-free understated sophistication engineered for maximum PKR value.',
        outfitCutAndSilhouette:
          'Classic straight kurta with subtle 1-inch collar, neat single pocket, paired with straight crisp pajama or traditional shalwar.',
        seasonAndFabric:
          'Premium cotton-rich wash-and-wear micro-twill—breathable enough for heat yet completely iron-free across 10-hour days.',
        colorAndSkinTone:
          'Slate Charcoal & Matte Black (#334155 + #18181B) creates a slimming monochromatic column that suits all Pakistani skin tones.',
        colorHexes: ['#334155', '#18181B', '#E2E8F0'],
        footwearAndSocks:
          'Matte black Kaptaan Peshawari chappal or clean white minimalist canvas/court sneakers for casual days.',
        accessoriesAndHardware:
          'Clean silver-dial leather strap watch, subtle matte-black ring, and classic dark aviator sunglasses.',
        hairStyling:
          'Low maintenance neat taper fade that stays sharp for 3 weeks between barber visits; light water-based pomade.',
        groomingOrMakeup:
          'Uniform trimmer guard beard (4mm), clean ear/neck edges, daily face wash + non-greasy sunscreen.',
        fragranceLayering:
          'Clean White Musk or Vetiver (Khus) roll-on attar—affordable, alcohol-free, and lasts 8+ hours in heat.',
        postureAndEtiquette:
          'Uncreased collar + clean shoes communicate discipline faster than any designer label.',
        darziPrecision:
          'Batch-stitch 2–3 solid wash-and-wear suits with your local darzi for PKR 500–800 bulk discount; use concealed stitching on placket.',
        estimatedBudgetPkr: 'PKR 4,500 – 8,000',
        smartShoppingTip:
          'Source unstitched wash-and-wear yardage directly from Bolton Market (Karachi), Ichhra (Lahore), or Raja Bazaar (Rawalpindi).',
      },
      {
        optionNumber: 4,
        optionLabel: 'Option 4: The Bold / Statement Look',
        title: 'Deep Wine Maroon Silk-Blend Kurta & Antique Gold Shawl / Waistcoat',
        vibeSummary: 'Standout regal presence crafted for Barat, winter weddings, and spotlight nights.',
        outfitCutAndSilhouette:
          'Rich statement kurta with tonal resham chest placket, paired with tapered churidar/straight ivory pajama and draped Jamawar shawl or embroidered Bandhgala.',
        seasonAndFabric:
          'Cotton-silk / self-jacquard woven kurta with plush wool-silk shawl or embroidered Velvet/Karandi outer layer.',
        colorAndSkinTone:
          'Deep Burgundy Wine & Antique Gold (#7F1D1D + #D4AF37) creates rich evening warmth that glows under wedding spotlights on wheatish & deeper skin.',
        colorHexes: ['#7F1D1D', '#D4AF37', '#F5F1E6'],
        footwearAndSocks:
          'Handcrafted antique-gold tilla velvet khussa or dark oxblood leather Chelsea boots for winter evenings.',
        accessoriesAndHardware:
          'Rose-gold chronograph watch, heirloom cufflinks/metallic kurta buttons, and subtle pocket square matching shawl trim.',
        hairStyling:
          'Voluminous blow-dried pompadour or swept-back waves locked with medium-hold matte paste.',
        groomingOrMakeup:
          'Sharp contoured beard fade into sideburns, hydrated lips, and light matte powder on T-zone to prevent camera shine.',
        fragranceLayering:
          'Warm Saffron, Amber & Aged Oud attar misted lightly on shawl edge and inner wrists.',
        postureAndEtiquette:
          'Drape shawl neatly over the left shoulder with an upright chin—never fidget with shawl folds during greetings.',
        darziPrecision:
          'Request antique metal shank buttons and crisp 2-inch reinforced sleeve cuffs so hardware sits flat and luxurious.',
        estimatedBudgetPkr: 'PKR 14,000 – 26,000',
        smartShoppingTip:
          'Let the rich maroon shirt or patterned shawl be the sole focal point—keep bottoms pure crisp ivory/cream so the look stays royal, never cluttered.',
      },
    ];
  };

  const cat = preferredCategory || detectCategory(prompt);
  const data = FALLBACK_DATABASE[cat]?.[resolvedGender] || FALLBACK_DATABASE.festive[resolvedGender];
  const styleInfo = STYLE_PREFERENCES.find((s) => s.id === stylePreference) || STYLE_PREFERENCES[0];

  const stylePrefixes: Record<StylePreference, Record<Language, string>> = {
    traditional: {
      en: 'Rich heritage & artisanal craftsmanship',
      roman: 'Khaalis riwayati aur dastkari andaaz',
      ur: 'خالص روایتی اور دستکاری حسن',
      hi: 'शुद्ध पारंपरिक और हस्तशिल्प अंदाज़',
    },
    minimalist: {
      en: 'Minimalist solid tones & crisp clean cuts',
      roman: 'Sada, nafess aur unembellished minimalist andaaz',
      ur: 'سادہ، نفیس اور پُرسکون منیمالسٹ انداز',
      hi: 'साफ़-सुथरा और शांत मिनिमलिस्ट अंदाज़',
    },
    fusion: {
      en: 'Modern Indo-Western fusion silhouette',
      roman: 'Jadeed modern fusion aur contemporary silhouette',
      ur: 'جدید فیوژن اور ہم عصر پاکستانی انداز',
      hi: 'आधुनिक इंडो-वेस्टर्न फ़्यूज़न लुक',
    },
    luxury: {
      en: 'Opulent high-end luxury formal execution',
      roman: 'Shahi luxury formal aur Banarsi raw silk grandeur',
      ur: 'شاہی لگژری اور شاندار بنارسی ریشم کا امتزاج',
      hi: 'शाही लक्ज़री और बनारसी रॉ सिल्क अंदाज़',
    },
  };

  let learnedNote = '';
  if (learningProfile && learningProfile.totalRatings > 0) {
    if (learningProfile.likedElements.length > 0) {
      learnedNote =
        language === 'ur'
          ? ` (آپ کی سابقہ پسند کے مطابق تیار شدہ)`
          : language === 'hi'
          ? ` · आपकी स्टाइलिस्ट मेमोरी (${learningProfile.totalRatings} रेटिंग्स) पर आधारित`
          : language === 'roman'
          ? ` · Stylist Memory active (${learningProfile.totalRatings} ratings)`
          : ` · Personalized from your ${learningProfile.totalRatings} rated look(s)`;
    }
  }

  const isMultiDayWedding = /\b(mehndi|mayun|dholki)\b/i.test(pLower) && /\b(barat|baraat|walima|valima)\b/i.test(pLower);
  const curatedOptions = buildFallbackCuratedOptions(cat, resolvedGender);
  const opt1 = curatedOptions[0];

  const intros: Record<Language, string> = {
    en: `Here are 4 distinct 360° styling options curated for ${resolvedGender === 'women' ? 'Womenswear' : 'Menswear'} (${AGE_GROUPS.find((a) => a.id === resolvedAge)?.label}) in a ${styleInfo.label} direction (${stylePrefixes[stylePreference].en})${learnedNote}:`,
    roman: `Yeh rahe aap ke liye 4 mukhtalif aur mukammal 360° styling options (${resolvedGender === 'women' ? 'Womenswear' : 'Menswear'} · ${styleInfo.label})${learnedNote}:`,
    ur: `یہ رہے آپ کے لیے 4 مکمل اور الگ الگ 360° اسٹائلنگ آپشنز (${styleInfo.label} — ${stylePrefixes[stylePreference].ur})${learnedNote}:`,
    hi: `यहाँ आपके लिए 4 अलग-अलग और संपूर्ण 360° स्टाइलिंग विकल्प हैं (${styleInfo.label} — ${stylePrefixes[stylePreference].hi})${learnedNote}:`,
  };

  const followUps: Record<CategoryId, string[]> = {
    festive: [
      'Create Darzi Slip for Option 1',
      'Show Budget Alternatives under PKR 10k',
      'Adapt Look for Summer/Winter',
    ],
    casual: [
      'Create Darzi Slip for Option 1',
      'Show Budget Alternatives under PKR 8k',
      'Adapt Look for Summer/Winter',
    ],
    color: [
      'Adapt Look for Summer/Winter',
      'Create Darzi Slip for Option 1',
      'Show Budget Alternatives under PKR 10k',
    ],
    budget: [
      'Create Darzi Slip for Option 1',
      'Show Wholesale Markets for This Look',
      'Adapt Look for Summer/Winter',
    ],
    body: [
      'Create Darzi Slip for Option 1',
      'Show Budget Alternatives under PKR 10k',
      'Adapt Look for Summer/Winter',
    ],
    weather: [
      'Create Darzi Slip for Option 1',
      'Show Budget Alternatives under PKR 10k',
      'Adapt Look for Winter Festive',
    ],
    shoes: [
      'Create Darzi Slip for Option 1',
      'Show Budget Alternatives under PKR 10k',
      'Adapt Look for Summer/Winter',
    ],
    grooming: [
      'Create Grooming & Skincare Checklist',
      'Show Budget Alternatives under PKR 10k',
      'Adapt Look for Summer/Winter',
    ],
    jewelry: [
      'Create Darzi Slip for Option 1',
      'Show Budget Alternatives under PKR 10k',
      'Adapt Look for Summer/Winter',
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
      gender: resolvedGender === 'women' ? 'Womenswear' : 'Menswear',
      ageGroup: AGE_GROUPS.find((a) => a.id === resolvedAge)?.label || 'Young Adults',
      occasion: isMultiDayWedding ? 'Multi-Day Wedding' : cat,
      climate: /karachi|summer|humid|garmi/i.test(pLower) ? 'Warm / Humid' : /winter|sardi/i.test(pLower) ? 'Winter / Crisp' : 'Balanced Festive',
      modeLabel: gender === 'auto' ? 'Auto-Detected Context' : 'Custom Filter Mode',
    },
    isSpecificAdvice: false,
    specificTopic: opt1.title,
    intro: intros[language] || intros.en,
    followUpQuestion:
      language === 'ur'
        ? 'کیا آپ ان 4 آپشنز میں سے کسی ایک کے لیے درزی سلپ یا بجٹ متبادل چاہیں گے؟'
        : language === 'hi'
        ? 'क्या आप इनमें से किसी विकल्प के लिए दर्ज़ी पर्ची या बजट विकल्प देखना चाहेंगे?'
        : language === 'roman'
        ? 'In 4 options mein se aapko kaun sa sab se zyada pasand aaya — Option 1 ki Darzi Slip banayein?'
        : 'Which of these 4 curated directions fits your vibe best — would you like a Darzi slip for Option 1?',
    curatedOptions,
    comparisonTable: isMultiDayWedding
      ? {
          title: '3-Day Pakistani Wedding Blueprint (Mehndi · Barat · Walima)',
          headers: ['Event', 'Palette & Fabric', 'Silhouette & Footwear', 'Grooming & Scent'],
          rows:
            resolvedGender === 'women'
              ? [
                  ['Mehndi', 'Mustard, Sage & Magenta · Crinkle Chiffon / Organza', 'Gota Angrakha + Flared Sharara · Embroidered Khussa', 'Fresh dewy base, braided floral hair · Jasmine & Citrus'],
                  ['Barat', 'Deep Ruby Maroon & Antique Gold · Raw Silk / Velvet', 'Heirloom Lehenga or Long Shirt · Metallic Block Heel', 'Bold lip, classic smokey eye, Kundan choker · Oud & Saffron'],
                  ['Walima', 'Ice Mint, Ivory or Champagne Silver · Tissue / Net', 'Graceful Kalidar or Saree · Silver/Pearl Heel', 'Soft shimmer eye, sleek waves, Polki earrings · White Musk'],
                ]
              : [
                  ['Mehndi', 'Olive Sage, Ivory & Mustard · Cotton-Silk / Textured Linen', 'Crisp Kurta + Printed/Textured Waistcoat · Tan Peshawari', 'Clean natural beard line, textured crop · Citrus & Vetiver'],
                  ['Barat', 'Deep Maroon, Ivory or Royal Black · Jamawar / Velvet / Raw Silk', 'Structured Sherwani or Bandhgala · Tilla Khussa', 'Voluminous blow-dry, matte T-zone · Aged Oud & Amber'],
                  ['Walima', 'Midnight Navy, Charcoal or Mist Blue · Tropical Worsted Wool', 'Sharp Prince Coat or 3-Piece Suit · Suede Loafers/Oxfords', 'Crisp side-part, manicured beard · Cedar & Bergamot'],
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
      'Create Darzi Slip for Option 1',
      'Show Budget Alternatives under PKR 10k',
      'Adapt Look for Summer/Winter',
    ],
  };
}
