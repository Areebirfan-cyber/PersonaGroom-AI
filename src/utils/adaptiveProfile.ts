import {
  AdaptiveProfileField,
  BudgetTierId,
  CategoryId,
  Gender,
  Language,
  Season,
  SkinToneId,
  StylePreference,
  StyleSelection,
  StylingAdvice,
} from '../types';

export const SKIN_TONE_OPTIONS: Array<{
  id: Exclude<SkinToneId, 'auto'>;
  label: string;
  sub: string;
  swatch: string;
}> = [
  { id: 'fair_cool', label: 'Fair / Cool', sub: 'Porcelain & Ivory', swatch: '#F1D4C4' },
  { id: 'wheatish_medium', label: 'Wheatish / Medium', sub: 'Gandum & Neutral', swatch: '#D6A37A' },
  { id: 'warm_olive', label: 'Warm / Olive', sub: 'Golden & Honey', swatch: '#B88456' },
  { id: 'deep_dusky', label: 'Deep / Dusky', sub: 'Sanwla & Rich', swatch: '#7D4E34' },
];

export const BUDGET_TIER_OPTIONS: Array<{
  id: Exclude<BudgetTierId, 'auto'>;
  label: string;
  sub: string;
}> = [
  { id: 'under_5k', label: 'Under Rs. 5,000', sub: 'Everyday Value' },
  { id: '5k_15k', label: 'Rs. 5,000 – 15,000', sub: 'Smart Semi-Formal' },
  { id: '15k_35k', label: 'Rs. 15,000 – 35,000', sub: 'Festive & Designer' },
  { id: 'luxury_35k', label: 'Luxury (35,000+)', sub: 'Bespoke Couture' },
];

export const GENDER_QUICK_OPTIONS: Array<{ id: 'men' | 'women'; label: string }> = [
  { id: 'men', label: 'Men' },
  { id: 'women', label: 'Women' },
];

export const STYLE_QUICK_OPTIONS: Array<{ id: StylePreference; label: string }> = [
  { id: 'traditional', label: 'Traditional Eastern' },
  { id: 'fusion', label: 'Fusion / Modern' },
  { id: 'luxury', label: 'Formal / Executive' },
  { id: 'minimalist', label: 'Casual Daily' },
];

export function getSkinToneLabel(id: SkinToneId): string {
  if (id === 'auto') return 'Smart Context';
  return SKIN_TONE_OPTIONS.find((s) => s.id === id)?.label || 'Smart Context';
}

export function getBudgetTierLabel(id: BudgetTierId): string {
  if (id === 'auto') return 'Smart Context';
  return BUDGET_TIER_OPTIONS.find((b) => b.id === id)?.label || 'Smart Context';
}

export function getStyleSelectionLabel(id: StyleSelection): string {
  if (id === 'auto') return 'Smart Context';
  return STYLE_QUICK_OPTIONS.find((s) => s.id === id)?.label || 'Traditional Eastern';
}

/**
 * Detects user's message language cleanly without flipping on isolated Pakistani fashion loanwords
 * (like "walima", "kurta", "mehndi") inside an otherwise clear English prompt.
 */
export function detectPromptLanguage(
  text: string,
  fallbackLanguage: Language
): { language: Language; confident: boolean } {
  const clean = (text || '').trim();
  if (!clean) return { language: fallbackLanguage, confident: false };

  if (/[\u0600-\u06FF]/.test(clean)) {
    return { language: 'ur', confident: true };
  }
  if (/[\u0900-\u097F]/.test(clean)) {
    return { language: 'hi', confident: true };
  }

  const lower = clean.toLowerCase();

  const romanUrduRegex =
    /\b(mujhe|mujh|mjhe|chahiye|chahye|chahiyay|kapray|kapre|kapda|kapde|batao|batayein|bataein|bataye|karo|karein|karen|pehan|pehno|pehen|pehnna|pehnun|pehnu|pehnon|shadi|shaadi|rang|rangat|kaunsa|konsa|kya|kaise|kaisa|kaisi|ke\s+liye|ki\s+liye|hain|hai|hoon|hu|aur|mein|mera|meri|mere|aap|tum|acha|accha|ache|behtareen|sasta|mehenga|garmi|garmiyon|sardi|sardiyon|silai|hazar|lakh|rupay|paisay|paise|gandumi|sanwla|sanwli|saanwla|gora|gori|yaar|nahi|nhi|koi|kuch|bhi|sirf|zyada|thora|bohat|bahut|mashwara|dikhao|samajh|kis\s+tarah)\b/gi;

  const englishRegex =
    /\b(suggest|recommend|recommendations|outfit|outfits|dress|dresses|event|wedding|wear|wearing|looking|want|need|please|for\s+my|for\s+an|for\s+a|under|budget|skin\s*tone|undertone|wheatish|fair|olive|deep|dusky|traditional|modern|fusion|formal|casual|executive|men's|women's|men|women|what\s+should|which|how|can\s+you|style|fashion|tailor|colors|fabric|daily|complete)\b/gi;

  const romanMatches = lower.match(romanUrduRegex) || [];
  const englishMatches = lower.match(englishRegex) || [];

  if (romanMatches.length >= 2) {
    return { language: 'roman', confident: true };
  }
  if (romanMatches.length === 1 && englishMatches.length <= 1) {
    return { language: 'roman', confident: true };
  }
  if (englishMatches.length >= 2 && romanMatches.length === 0) {
    return { language: 'en', confident: true };
  }
  if (englishMatches.length === 1 && romanMatches.length === 0 && clean.split(/\s+/).length >= 2) {
    return { language: 'en', confident: true };
  }

  return { language: fallbackLanguage, confident: false };
}

export interface ExtractedProfileUpdates {
  gender?: 'men' | 'women';
  skinTone?: Exclude<SkinToneId, 'auto'>;
  budgetTier?: Exclude<BudgetTierId, 'auto'>;
  styleSelection?: StylePreference;
  season?: Season;
}

export function extractProfileUpdatesFromPrompt(prompt: string): ExtractedProfileUpdates {
  const clean = (prompt || '').trim();
  const updates: ExtractedProfileUpdates = {};
  if (!clean) return updates;

  // 1. Gender
  const womenCues =
    /\b(women|woman|womens|women's|female|girl|girls|bride|bridal|dulhan|ladies|lady|larki|ladki|khawateen|aurat|lehenga|lehnga|sharara|gharara|anarkali|saree|sari|kurti|jhumka|kundan|polki|matha\s*patti)\b/i;
  const menCues =
    /\b(men|man|mens|men's|male|boy|boys|groom|dulha|mard|mardana|larka|ladka|gents|gent|sherwani|prince\s*coat|waistcoat|beard|darhi)\b/i;

  const isWomen = womenCues.test(clean);
  const isMen = menCues.test(clean);
  if (isWomen && !isMen) {
    updates.gender = 'women';
  } else if (isMen && !isWomen) {
    updates.gender = 'men';
  }

  // 2. Skin Tone
  if (/\b(fair\s*\/?\s*cool|fair\s*skin|light\s*skin|cool\s*undertone|cool\s*tone|porcelain|ivory\s*skin|gora|gori|chitta|safed\s*rang)\b/i.test(clean) || /\bfair\b/i.test(clean)) {
    updates.skinTone = 'fair_cool';
  } else if (/\b(wheatish|gandum|gandumi|medium\s*skin|medium\s*tone|tan\s*skin)\b/i.test(clean)) {
    updates.skinTone = 'wheatish_medium';
  } else if (/\b(warm\s*\/?\s*olive|olive\s*skin|olive\s*tone|olive\s*undertone|golden\s*skin|honey\s*tone|warm\s*undertone|olive)\b/i.test(clean)) {
    updates.skinTone = 'warm_olive';
  } else if (/\b(deep\s*\/?\s*dusky|deep\s*skin|dusky|dark\s*skin|sanwla|sanwli|saanwla|saanwli|brown\s*skin|rich\s*brown|dark\s*complexion)\b/i.test(clean)) {
    updates.skinTone = 'deep_dusky';
  }

  // 3. Budget (PKR)
  const moneyRegex =
    /(?:(?:rs\.?|pkr|under|below|around|upto|up\s*to|within|budget)\s*)?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(k|hazar|lac|lakh|pkr|rs\.?|rupay|rupees)?/gi;
  let matchedAmount: number | null = null;
  let m: RegExpExecArray | null;
  while ((m = moneyRegex.exec(clean)) !== null) {
    const rawNum = parseFloat(m[1].replace(/,/g, ''));
    if (!Number.isFinite(rawNum) || rawNum <= 0) continue;
    const unit = (m[2] || '').toLowerCase();
    const fullContext = clean.slice(Math.max(0, m.index - 16), m.index + m[0].length + 12).toLowerCase();

    const hasCurrencyContext =
      Boolean(unit) ||
      /\b(rs|pkr|rupay|rupees|budget|under|below|within)\b/.test(fullContext) ||
      rawNum >= 1000;

    if (!hasCurrencyContext) continue;

    let amount = rawNum;
    if (unit === 'k' || unit === 'hazar') {
      amount = rawNum * 1000;
    } else if (unit === 'lac' || unit === 'lakh') {
      amount = rawNum * 100000;
    }

    if (amount >= 500) {
      matchedAmount = amount;
      break;
    }
  }

  if (matchedAmount !== null) {
    if (matchedAmount <= 5000) updates.budgetTier = 'under_5k';
    else if (matchedAmount <= 15000) updates.budgetTier = '5k_15k';
    else if (matchedAmount <= 35000) updates.budgetTier = '15k_35k';
    else updates.budgetTier = 'luxury_35k';
  } else if (/\b(luxury|designer\s*couture|high\s*end|bridal\s*couture|expensive|no\s*budget\s*limit|35,?000\+)\b/i.test(clean)) {
    updates.budgetTier = 'luxury_35k';
  } else if (/\b(15k\s*[-–to]+\s*35k|15,?000\s*[-–to]+\s*35,?000)\b/i.test(clean)) {
    updates.budgetTier = '15k_35k';
  } else if (/\b(5k\s*[-–to]+\s*15k|5,?000\s*[-–to]+\s*15,?000|mid\s*range|moderate\s*budget|reasonable\s*budget|average\s*budget)\b/i.test(clean)) {
    updates.budgetTier = '5k_15k';
  } else if (/\b(under\s*5k|low\s*budget|tight\s*budget|sasta|cheap|pocket\s*friendly|student\s*budget)\b/i.test(clean)) {
    updates.budgetTier = 'under_5k';
  }

  // 4. Style Preference
  if (/\b(traditional\s*eastern|traditional|eastern|desi|riwayati|heritage|classic\s*pakistani|ethnic|shalwar\s*kameez)\b/i.test(clean)) {
    updates.styleSelection = 'traditional';
  } else if (/\b(fusion\s*\/?\s*modern|fusion|modern|indo[\s-]*western|contemporary|smart\s*casual|trendy)\b/i.test(clean)) {
    updates.styleSelection = 'fusion';
  } else if (/\b(formal\s*\/?\s*executive|executive|corporate|black\s*tie|luxury|regal|royal\s*couture|tuxedo|suiting|formal)\b/i.test(clean)) {
    updates.styleSelection = 'luxury';
  } else if (/\b(casual\s*daily|daily\s*casual|casual|everyday|daily\s*wear|minimalist|minimal)\b/i.test(clean)) {
    updates.styleSelection = 'minimalist';
  }

  // 5. Season / Occasion
  if (/\b(walima|barat|baraat|mehndi|nikkah|nikah|shadi|shaadi|wedding|eid|dholki|mayun|engagement|festive)\b/i.test(clean)) {
    updates.season = 'festive';
  } else if (/\b(summer|garmi|garmiyon|humid|hot\s*weather|heatwave|lawn\s*season)\b/i.test(clean)) {
    updates.season = 'summer';
  } else if (/\b(winter|sardi|sardiyon|cold\s*weather|december|january|velvet\s*season|shawl\s*season)\b/i.test(clean)) {
    updates.season = 'winter';
  } else if (/\b(monsoon|barish|barsat|rainy)\b/i.test(clean)) {
    updates.season = 'monsoon';
  }

  return updates;
}

export function shouldRequestProfileClarification(params: {
  prompt: string;
  imageCount: number;
  gender: Gender;
  skinTone: SkinToneId;
  budgetTier: BudgetTierId;
  styleSelection: StyleSelection;
  hasExistingOutfitContext: boolean;
}): AdaptiveProfileField[] | null {
  const { prompt, imageCount, gender, skinTone, budgetTier, styleSelection, hasExistingOutfitContext } = params;
  if (imageCount > 0) return null;

  const clean = (prompt || '').trim().toLowerCase();
  if (!clean) return null;

  // Exclude casual greetings or short acknowledgements
  if (
    /^(hi+|hello+|hey+|salam+|assalam[\s-]*o[\s-]*alaikum|aoa|how are you|good morning|good evening|thanks|thank you|shukriya|ok|okay|nice|great|ji|yes|no)[!.\s]*$/i.test(
      clean
    )
  ) {
    return null;
  }

  // Exclude follow-up refinements on already-generated recommendations
  if (
    hasExistingOutfitContext &&
    /\b(option\s*[1-4]|darzi\s*slip|tailor\s*slip|budget\s*alternative|adapt\s*look|compare|cheaper|alternative|explain|different\s*color|shoes\s*for\s*this|watch\s*for\s*this|under\s*pkr\s*10k)\b/i.test(
      clean
    )
  ) {
    return null;
  }

  const wantsOutfit =
    /(kapr[ae]y?|kapda|kapde|outfit|outfits|dress|dresses|suit|suits|libas|wear|pehan|pehn[aeo]?|pehno|pehnun|style\s*(me|karo|karein|kijiye)|suggest|recommend|batao|batayein|curate|look|looks|shadi|shaadi|wedding|walima|barat|baraat|mehndi|nikkah|nikah|eid|jummah|party|event|function|office|uni|university|interview|dinner|kurta|shalwar|sherwani|lehenga|anarkali|saree|کپڑے|لباس|आउटफिट|कपड़े)/i.test(
      clean
    );

  if (!wantsOutfit) return null;

  // Exclude pure conceptual / shopping-directory / measurement / skincare questions that don't ask for outfit suggestions
  const isPureNonOutfitQuery =
    /\b(difference\s+between|what\s+is\s+the\s+difference|explain\s+color\s+theory|meaning\s+of|where\s+to\s+buy|shops?\s+in|markets?\s+in|bazaar\s+in|skincare\s+routine|acne|hair\s*fall|dandruff|dark\s*circles)\b/i.test(
      clean
    ) && !/\b(outfit|kapr[ae]y?|kapde|dress|suit|wear|pehan|suggest\s+(an\s+)?outfit|recommend\s+(an\s+)?outfit)\b/i.test(clean);

  if (isPureNonOutfitQuery) return null;

  const missing: AdaptiveProfileField[] = [];
  if (gender === 'auto') missing.push('gender');
  if (skinTone === 'auto') missing.push('skinTone');
  if (budgetTier === 'auto') missing.push('budgetTier');
  if (styleSelection === 'auto') missing.push('styleSelection');

  return missing.length > 0 ? missing : null;
}

export function buildAdaptiveIntakeAdvice(params: {
  language: Language;
  originalPrompt: string;
  missingFields: AdaptiveProfileField[];
  detectedCategory: CategoryId;
  selectedGender?: 'men' | 'women';
  selectedSkinTone?: Exclude<SkinToneId, 'auto'>;
  selectedBudgetTier?: Exclude<BudgetTierId, 'auto'>;
  selectedStyleSelection?: StylePreference;
}): StylingAdvice {
  const {
    language,
    originalPrompt,
    missingFields,
    detectedCategory,
    selectedGender,
    selectedSkinTone,
    selectedBudgetTier,
    selectedStyleSelection,
  } = params;

  const introByLang: Record<Language, string> = {
    en: "I'd love to curate a bespoke 360° look tailored specifically to you! Just tap the missing details below (or type them in a quick message) so every fabric, color shade, budget pick, and Darzi cut lands spot-on:",
    roman:
      'Bilkul! Main aap ke liye ek mukammal 360° Pakistani look tayyar karta hoon. Taake kapray ka rang, fabric, budget aur Darzi ki silai aap par bilkul perfect lage, bas neeche se apni baaqi preferences select karein (ya message mein likh dein):',
    ur:
      'جی بالکل! میں آپ کے لیے ایک مکمل 360° پاکستانی اسٹائل تیار کرتا ہوں۔ تاکہ رنگ، فیبرک، بجٹ اور درزی کی سلائی آپ کی شخصیت کے مطابق بہترین لگے، براہِ کرم نیچے دیے گئے آپشنز میں سے اپنی ترجیحات منتخب کریں (یا میسج میں لکھ دیں):',
    hi:
      'बिल्कुल! मैं आपके लिए एक परफेक्ट 360° स्टाइल तैयार करता हूँ। ताकि रंग, कपड़ा, बजट और सिलाई आप पर बिल्कुल शानदार लगे, कृपया नीचे से अपनी बाकी पसंद चुनें (या संदेश में लिख दें):',
  };

  return {
    responseType: 'chat',
    formatMode: 'chat',
    detectedLanguage: language,
    intro: introByLang[language] || introByLang.roman,
    category: detectedCategory,
    adaptiveIntake: {
      originalPrompt,
      missingFields,
      selectedGender,
      selectedSkinTone,
      selectedBudgetTier,
      selectedStyleSelection,
      completed: false,
    },
    followUpSuggestions: [],
  };
}
