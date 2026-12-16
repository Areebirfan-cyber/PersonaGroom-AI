import {
  AdaptiveProfileField,
  AgeGroup,
  BudgetTierId,
  CategoryId,
  Gender,
  Language,
  Season,
  SkinToneId,
  StylePreference,
  StyleSelection,
  StylingAdvice,
  UIStateMetadata,
} from '../types';
import { stripAgentStateTags, stripVoiceInputPrefix } from './agentState';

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
  { id: 'luxury_35k', label: 'Luxury (35,000+)', sub: 'Special Wedding & Designer' },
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
  if (!id || id === 'auto') return '';
  return SKIN_TONE_OPTIONS.find((s) => s.id === id)?.label || '';
}

export function getBudgetTierLabel(id: BudgetTierId): string {
  if (!id || id === 'auto') return '';
  return BUDGET_TIER_OPTIONS.find((b) => b.id === id)?.label || '';
}

export function getStyleSelectionLabel(id: StyleSelection): string {
  if (!id || id === 'auto') return '';
  return STYLE_QUICK_OPTIONS.find((s) => s.id === id)?.label || '';
}

/**
 * Detects user's message language cleanly without flipping on isolated Pakistani fashion loanwords
 * (like "walima", "kurta", "mehndi") inside an otherwise clear English prompt.
 */
export function detectPromptLanguage(
  text: string,
  fallbackLanguage: Language
): { language: Language; confident: boolean } {
  const clean = stripVoiceInputPrefix(stripAgentStateTags(text || '')).trim();
  if (!clean) return { language: fallbackLanguage, confident: false };

  const isRegionalOrBilingualPref =
    fallbackLanguage === 'en_ur' ||
    fallbackLanguage === 'punjabi' ||
    fallbackLanguage === 'sindhi' ||
    fallbackLanguage === 'pashto' ||
    fallbackLanguage === 'balochi' ||
    fallbackLanguage === 'saraiki' ||
    fallbackLanguage === 'hindko' ||
    fallbackLanguage === 'kashmiri' ||
    fallbackLanguage === 'brahui' ||
    fallbackLanguage === 'shina' ||
    fallbackLanguage === 'balti';

  if (isRegionalOrBilingualPref) {
    return { language: fallbackLanguage, confident: true };
  }

  if (/[\u0600-\u06FF]/.test(clean)) {
    return { language: 'ur', confident: true };
  }
  if (/[\u0900-\u097F]/.test(clean)) {
    return { language: 'hi', confident: true };
  }

  const lower = clean.toLowerCase();

  const romanUrduRegex =
    /\b(ak|ek|ik|aik|koi|kuch|jora|joraa|mujhe|mujh|mjhe|chahiye|chahye|chahiyay|kapray|kapre|kapda|kapde|batao|batayein|bataein|bataye|bata|karo|karein|karen|karun|kar|pehan|pehno|pehen|pehnna|pehnun|pehnu|pehnon|shadi|shaadi|walima|valima|mehndi|barat|baraat|rang|rangat|kaunsa|konsa|konsi|kya|kaise|kaisa|kaisi|ke\s+liye|ki\s+liye|ke\s+saath|ke\s+sath|is\s+se|is\s+me|is\s+mein|iss?\s+ke\s+saath|iskay\s+saath|hain|hai|hoon|hu|hun|mai|main|aur|mein|mera|meri|mere|aap|tum|acha|accha|ache|achay|behtar|behtareen|sasta|mehenga|kam|zyada|halka|gehra|gehri|rakho|badal|badlo|garmi|garmiyon|sardi|sardiyon|silai|hazar|lakh|rupay|paisay|paise|gandumi|sanwla|sanwli|saanwla|gora|gori|yaar|nahi|nhi|bhi|sirf|thora|bohat|bahut|mashwara|dikhao|samajh|kis\s+tarah|bacha|bache|bachi|bachay|bachon|larka|larke|ladka|ladke|larkon|larki|ladki|larkiyon|larkiyan|khawateen|mard|mardana|umar|saal|abbu|ami|behen|bhai|isko|iskay|is\s+ko|baal|bal|girte|khushki|rukhapan|chehray|chehra|daane|danay|muhase|tel|sabun|lagayein|lagau|lagana|wala|wali|wale|ab\s+women|ab\s+men)\b|\bma\s+(?:ak|ek|ik|aik)\b|(?:\d+|k|pkr|rs\.?|budget|skin|face|garmi|sardi|hair|subah|raat|shadi|eid)\s+me\b|\bme\s+(?:koi|acha|accha|behtar|kya|kaise|batao|batayein|dikhao|chahiye)\b/gi;

  const englishRegex =
    /\b(suggest|recommend|recommendations|grooming|tips|ideas|advice|help|outfit|outfits|dress|dresses|event|wedding|casual|formal|party|office|summer|winter|kids|boys|girls|wear|wearing|looking|want|need|please|for\s+my|for\s+an|for\s+a|under|budget|skin\s*tone|wheatish|fair|olive|deep|dusky|traditional|modern|executive|men's|women's|men|women|woman|what\s+should|which|how|can\s+you|style|fashion|tailor|colors|fabric|daily|complete|make|show|change|darker|lighter|cheaper|lower|brighter|simpler|version|dry\s*skin|oily\s*skin|face\s*wash|hair\s*fall|round\s*face|beard\s*style|i\s+am)\b/gi;

  const romanMatches = lower.match(romanUrduRegex) || [];
  const englishMatches = lower.match(englishRegex) || [];
  const hasStrongRomanGrammar =
    /\b(ke\s+liye|ki\s+liye|ke\s+saath|ke\s+sath|is\s+se|se\s+sasta|ma\s+(?:ak|ek|ik|aik)|dikhao|batao|batayein|bataein|chahiye|chahye|kapray|walima|mehndi|nikkah|shaadi|shadi|darhi|chehray|chehra|daane|danay|hoon|hun|\bhu\b|aur\s+[\w\s]+hain?|hain\b)\b/i.test(
      lower
    );

  // Even 1 unmistakable Roman Urdu word mixed with English skincare/fashion nouns ("oily skin active pimples facewash batao") means Roman Urdu
  if (hasStrongRomanGrammar || romanMatches.length >= 2) {
    return { language: 'roman', confident: true };
  }
  if (romanMatches.length === 1 && !/^\s*(hi|hello|hey)\b/i.test(lower)) {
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
  gender?: 'men' | 'women' | 'unisex';
  ageGroup?: Exclude<AgeGroup, 'auto'>;
  skinTone?: Exclude<SkinToneId, 'auto'>;
  skinType?: string;
  budgetTier?: Exclude<BudgetTierId, 'auto'>;
  budgetRangeText?: string;
  budgetMaxPkr?: number;
  styleSelection?: StylePreference;
  season?: Season;
  occasion?: 'Casual' | 'Wedding' | 'Formal' | 'Party' | 'Festive';
}

export function extractProfileUpdatesFromPrompt(prompt: string): ExtractedProfileUpdates {
  const clean = stripVoiceInputPrefix(stripAgentStateTags(prompt || '')).trim();
  const updates: ExtractedProfileUpdates = {};
  if (!clean) return updates;

  // 1. Gender (Men, Women, Unisex)
  const unisexCues = /\b(unisex|both\s+men\s+and\s+women|for\s+everyone|sab\s+ke\s+liye)\b/i;
  const womenCues =
    /(\b(?:women|woman|womens|women's|female|girl|girls|bride|bridal|dulhan|ladies|lady|larki|ladki|larkiyan|larkiyon|khawateen|aurat|behen|baji|sister|mother|mom|mama|ami|ammi|wife|daughter|aunt|aunty|khala|phuppo|nani|dadi|lehenga|lehnga|sharara|gharara|anarkali|saree|sari|kurti|dupatta|frock|maxi|abaya|hijab|jhumka|kundan|polki|matha\s*patti|bangles|chooriyan|heels|lipstick|makeup)\b|خواتین|عورت|لڑکی|महिला|लड़की)/i;
  const menCues =
    /(\b(?:men|man|mens|men's|male|boy|boys|guy|guys|groom|dulha|mard|mardana|larka|larke|larkay|ladka|ladke|larkon|gents|gent|bhai|brother|father|dad|papa|abbu|husband|son|uncle|chacha|mamu|nana|dada|sherwani|prince\s*coat|waistcoat|beard|darhi|daari|haircut|fade|tuxedo|blazer|tie|cufflinks)\b|مرد|لڑکا|पुरुष|लड़का)/i;

  const isUnisex = unisexCues.test(clean);
  const isWomen = womenCues.test(clean);
  const isMen = menCues.test(clean);
  if (isUnisex) {
    updates.gender = 'unisex';
  } else if (isWomen && !isMen) {
    updates.gender = 'women';
  } else if (isMen && !isWomen) {
    updates.gender = 'men';
  }

  // 2. Age Group (matches "13 age", "age 13", "13 saal", "19 year old", "umr 13", "13 yrs", etc.)
  const explicitAgeMatch =
    clean.match(/\b(\d{1,2})\s*(?:age|yrs?|years?|yr|saal|sal|umr|umar|yo)\b/i) ||
    clean.match(/\b(\d{1,2})\s*(?:year|yr|saal)[-\s]*old\b/i) ||
    clean.match(/\b(?:age|umar|umr|i'm|im|i\s+am|meri\s+umar|meri\s+umr)\s*[:\-]?\s*(\d{1,2})\b/i);
  if (explicitAgeMatch && explicitAgeMatch[1]) {
    const yrs = parseInt(explicitAgeMatch[1], 10);
    if (yrs >= 10 && yrs <= 17) updates.ageGroup = 'teen';
    else if (yrs >= 18 && yrs <= 24) updates.ageGroup = 'uni';
    else if (yrs >= 25 && yrs <= 39) updates.ageGroup = 'pro';
    else if (yrs >= 40 && yrs <= 99) updates.ageGroup = 'mature';
  } else if (/\b(teen|teens|teenager|school|matric|o[-\s]?levels|a[-\s]?levels)\b/i.test(clean)) {
    updates.ageGroup = 'teen';
  } else if (/\b(young\s*adults?|uni|university|college|campus|student)\b/i.test(clean)) {
    updates.ageGroup = 'uni';
  } else if (/\b(professionals?|corporate|office\s*goer|working\s*(?:man|woman)|executive)\b/i.test(clean)) {
    updates.ageGroup = 'pro';
  } else if (/\b(mature|senior|elder|elderly|buzurg|uncle|aunt|aunty|40\+|50\+)\b/i.test(clean)) {
    updates.ageGroup = 'mature';
  }

  // 3. Skin Tone & Skin Type
  if (/\b(fair\s*\/?\s*cool|fair\s*skin|light\s*skin|cool\s*(?:skin|tone|undertone)|porcelain|ivory\s*skin|gora|gori|chitta|safed\s*rang)\b/i.test(clean)) {
    updates.skinTone = 'fair_cool';
  } else if (/\b(wheatish|gandum|gandumi|medium\s*skin|medium\s*tone|colour\s*medium|color\s*medium|tan\s*skin)\b/i.test(clean)) {
    updates.skinTone = 'wheatish_medium';
  } else if (/\b(warm\s*\/?\s*olive|olive\s*(?:skin|tone|undertone)|golden\s*skin|honey\s*tone|warm\s*(?:skin|tone|undertone)|colour\s*warm|color\s*warm)\b/i.test(clean)) {
    updates.skinTone = 'warm_olive';
  } else if (/\b(deep\s*\/?\s*dusky|deep\s*skin|dusky|dark\s*skin|sanwla|sanwli|saanwla|saanwli|brown\s*skin|rich\s*brown|dark\s*complexion|colour\s*dark|color\s*dark)\b/i.test(clean)) {
    updates.skinTone = 'deep_dusky';
  }

  if (/\b(combination\s*skin|t[-\s]?zone)\b/i.test(clean)) {
    updates.skinType = 'Combination';
  } else if (/\b(oily\s*skin|oil\s*control|greasy\s*skin|acne|pimples?|breakouts?|chikni\s*jild|daane|danay|muhase|blackheads?|whiteheads?)\b/i.test(clean)) {
    updates.skinType = /\b(acne|pimples?|daane|danay|breakouts?|muhase)\b/i.test(clean)
      ? 'Oily / Acne-Prone'
      : 'Oily';
  } else if (/\b(dry\s*skin|flaky\s*skin|khushk\s*jild|khushki|rukhapan|rukhi\s*jild)\b/i.test(clean)) {
    updates.skinType = 'Dry';
  } else if (/\b(sensitive\s*skin|hassas\s*jild)\b/i.test(clean)) {
    updates.skinType = 'Sensitive';
  } else if (/\b(normal\s*skin)\b/i.test(clean)) {
    updates.skinType = 'Normal';
  }

  // 4. Budget (PKR) — capture ranges like "PKR 500-1,000", "500 to 1000", "500 se 1000", "under 1000"
  const rangeMatch = clean.match(
    /(?:(?:rs\.?|pkr|budget|around|between)\s*)?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(k|hazar|lac|lakh)?\s*(?:[-–—]|to|se|tak)\s*(?:(?:rs\.?|pkr)\s*)?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(k|hazar|lac|lakh|pkr|rs\.?|rupay|rupees)?/i
  );
  const parseUnitMult = (u?: string) => {
    const unit = (u || '').toLowerCase();
    if (unit === 'k' || unit === 'hazar') return 1000;
    if (unit === 'lac' || unit === 'lakh') return 100000;
    return 1;
  };

  let matchedAmount: number | null = null;
  if (rangeMatch) {
    const rawMin = parseFloat(rangeMatch[1].replace(/,/g, ''));
    const rawMax = parseFloat(rangeMatch[3].replace(/,/g, ''));
    const multMax = parseUnitMult(rangeMatch[4] || rangeMatch[2]);
    const multMin = rangeMatch[2] ? parseUnitMult(rangeMatch[2]) : multMax >= 1000 && rawMin < 100 ? multMax : 1;
    const minVal = Math.round(rawMin * multMin);
    const maxVal = Math.round(rawMax * multMax);
    const fullCtx = clean.slice(Math.max(0, (rangeMatch.index || 0) - 18), (rangeMatch.index || 0) + rangeMatch[0].length + 18).toLowerCase();
    const isMoneyRange =
      Boolean(rangeMatch[2] || rangeMatch[4]) ||
      /\b(rs|pkr|rupay|rupees|budget|range|price|me|mein)\b/.test(fullCtx) ||
      maxVal >= 200;

    if (isMoneyRange && Number.isFinite(maxVal) && maxVal >= 100 && maxVal >= minVal) {
      matchedAmount = maxVal;
      updates.budgetMaxPkr = maxVal;
      updates.budgetRangeText = `PKR ${minVal.toLocaleString()} – ${maxVal.toLocaleString()}`;
    }
  }

  if (matchedAmount === null) {
    const moneyRegex =
      /(?:(?:rs\.?|pkr|under|below|around|upto|up\s*to|within|budget)\s*)?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(k|hazar|lac|lakh|pkr|rs\.?|rupay|rupees)?/gi;
    let m: RegExpExecArray | null;
    while ((m = moneyRegex.exec(clean)) !== null) {
      const rawNum = parseFloat(m[1].replace(/,/g, ''));
      if (!Number.isFinite(rawNum) || rawNum <= 0) continue;
      const unit = (m[2] || '').toLowerCase();
      const fullContext = clean.slice(Math.max(0, m.index - 18), m.index + m[0].length + 14).toLowerCase();

      const hasCurrencyContext =
        Boolean(unit) ||
        /\b(rs|pkr|rupay|rupees|budget|under|below|within|upto|up\s*to)\b/.test(fullContext) ||
        rawNum >= 1000;

      if (!hasCurrencyContext) continue;

      const amount = Math.round(rawNum * parseUnitMult(unit));
      if (amount >= 100) {
        matchedAmount = amount;
        updates.budgetMaxPkr = amount;
        updates.budgetRangeText = /\b(under|below|within|upto|up\s*to)\b/.test(fullContext)
          ? `Under PKR ${amount.toLocaleString()}`
          : `PKR ${amount.toLocaleString()}`;
        break;
      }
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

  // 5. Occasion & Style Preference
  if (/\b(walima|valima|barat|baraat|mehndi|nikkah|nikah|shadi|shaadi|wedding|dholki|mayun|engagement)\b/i.test(clean)) {
    updates.occasion = 'Wedding';
    updates.season = 'festive';
    if (!/\b(modern|fusion|casual|formal)\b/i.test(clean)) {
      updates.styleSelection = 'traditional';
    }
  } else if (/\b(eid|jummah|festive)\b/i.test(clean)) {
    updates.occasion = 'Festive';
    updates.season = 'festive';
  } else if (/\b(party|dinner|dawat|function|event)\b/i.test(clean)) {
    updates.occasion = 'Party';
  } else if (/\b(office|corporate|interview|meeting|formal|executive|suiting)\b/i.test(clean)) {
    updates.occasion = 'Formal';
    updates.styleSelection = 'luxury';
  } else if (/\b(casual|everyday|daily|rozana|uni|university|college|campus|minimal|simple\s*look)\b/i.test(clean)) {
    updates.occasion = 'Casual';
    updates.styleSelection = 'minimalist';
  }

  if (/\b(traditional\s*eastern|traditional|eastern|desi|riwayati|heritage|classic\s*pakistani|ethnic|shalwar\s*kameez)\b/i.test(clean)) {
    updates.styleSelection = 'traditional';
  } else if (/\b(fusion\s*\/?\s*modern|fusion|modern|indo[\s-]*western|contemporary|smart\s*casual|trendy)\b/i.test(clean)) {
    updates.styleSelection = 'fusion';
  } else if (/\b(formal\s*\/?\s*executive|executive|corporate|black\s*tie|luxury|regal|royal\s*couture|tuxedo|suiting|formal)\b/i.test(clean)) {
    updates.styleSelection = 'luxury';
  } else if (/\b(casual\s*daily|daily\s*casual|casual|everyday|daily\s*wear|simple\s*look|minimalist|minimal)\b/i.test(clean)) {
    updates.styleSelection = 'minimalist';
  }

  // 6. Season
  if (!updates.season) {
    if (/\b(summer|garmi|garmiyon|humid|hot\s*weather|heatwave|lawn\s*season)\b/i.test(clean)) {
      updates.season = 'summer';
    } else if (/\b(winter|sardi|sardiyon|cold\s*weather|december|january|velvet\s*season|shawl\s*season)\b/i.test(clean)) {
      updates.season = 'winter';
    } else if (/\b(monsoon|barish|barsat|rainy)\b/i.test(clean)) {
      updates.season = 'monsoon';
    }
  }

  return updates;
}

export const extractProfileFromPrompt = extractProfileUpdatesFromPrompt;

export function isIdentityOnlyProfileMessage(prompt: string): boolean {
  const clean = (prompt || '').trim();
  if (!clean) return false;
  const lower = clean.toLowerCase();

  // Must NOT ask for any outfit, style/mood/look, event, skincare/hair/beard issue, product, or general question
  const hasActionOrQuestionIntent =
    /(\b(?:outfit|outfits|dress|dresses|clothes|kapr[ae]y?|kapda|kapde|suit|suits|jora|kurta|sherwani|lehenga|saree|shoes?|khussa|chappal|sneaker|look|looks|mood|style|stylish|modern|traditional|fusion|minimal|minimalist|contemporary|trendy|casual|formal|party|office|suggest|recommend|batao|batayein|dikhao|chahiye|chahye|help|tips|advice|routine|face\s*wash|facewash|cleanser|moisturi[sz]er|sunblock|sunscreen|acne|pimple|pimples|dana|danay|dark\s*circle|dark\s*circles|oily\s*skin|dry\s*skin|sensitive\s*skin|hair\s*fall|dandruff|beard|darhi|haircut|hairstyle|perfume|attar|wedding|shadi|walima|barat|mehndi|eid|budget|price|under|wear|pehan|pehno|pehnun|kahan|where|how|what|which|why|compare|darzi|silai)\b|\?)/i.test(
      lower
    );

  if (hasActionOrQuestionIntent) return false;

  const updates = extractProfileUpdatesFromPrompt(clean);
  return Boolean(updates.gender || updates.ageGroup || updates.skinTone) && clean.split(/\s+/).length <= 12;
}

export function buildIdentityOnlyIntroAdvice(params: {
  language: Language;
  gender: Gender;
  ageGroup: AgeGroup;
  updates: ExtractedProfileUpdates;
}): StylingAdvice {
  const { language, gender, ageGroup, updates } = params;
  const effGender = updates.gender || (gender !== 'auto' ? gender : undefined);
  const effAge = updates.ageGroup || (ageGroup !== 'auto' ? ageGroup : undefined);

  const genderLabel =
    effGender === 'women'
      ? 'Women'
      : effGender === 'men'
      ? 'Men'
      : effGender === 'unisex'
      ? 'Unisex'
      : null;

  const ageLabel =
    effAge === 'teen'
      ? 'Teens (13–17)'
      : effAge === 'uni'
      ? 'Young Adults (18–24)'
      : effAge === 'pro'
      ? 'Professionals (25–39)'
      : effAge === 'mature'
      ? 'Mature (40+)'
      : null;

  const profileSummary = [genderLabel, ageLabel].filter(Boolean).join(' • ') || 'Your Profile';

  const introByLang: Partial<Record<Language, string>> = {
    roman: `Theek hai! Maine aapki profile "${profileSummary}" par set kar di hai.\n\nAb batayein aap ko kis cheez mein madad chahiye — Outfit Styling, Skincare, ya Hair & Grooming?`,
    en: `Got it! I have updated your profile to "${profileSummary}".\n\nWhat would you like help with today — Outfit Styling, Skincare, or Hair & Grooming?`,
    ur: `جی بالکل! میں نے آپ کی پروفائل "${profileSummary}" پر سیٹ کر دی ہے۔\n\nاب بتائیں آپ کو کس چیز میں مدد چاہیے — لباس کی اسٹائلنگ، اسکن کیئر، یا بال اور گرومنگ؟`,
    en_ur: `Got it! Profile set to "${profileSummary}". | جی بالکل! پروفائل سیٹ ہو گئی ہے۔\n\nWhat would you like help with — Outfit, Skincare, or Grooming? | آپ کو کس چیز میں مدد چاہیے — لباس، اسکن کیئر، یا گرومنگ؟`,
    hi: `ठीक है! मैंने आपकी प्रोफ़ाइल "${profileSummary}" पर सेट कर दी है।\n\nअब बताएं आपको किस चीज़ में मदद चाहिए — आउटफिट स्टाइलिंग, स्किनकेयर, या हेयर और ग्रूमिंग?`,
  };

  const chipsByLang: Partial<Record<Language, string[]>> = {
    roman:
      effGender === 'women'
        ? [
            'Casual aur daily outfits dikhao',
            'Shadi / Walima ke liye dress dikhao',
            'Skincare & Face Care tips batao',
            'Hair care aur hairstyle batao',
          ]
        : [
            'Casual aur daily outfits dikhao',
            'Shadi / Walima ke liye outfit dikhao',
            'Skincare & Face Wash tips batao',
            'Beard & Haircut ideas batao',
          ],
    en:
      effGender === 'women'
        ? [
            'Suggest casual & daily outfits',
            'Wedding & festive dress ideas',
            'Skincare & face care routine',
            'Hair care & easy hairstyles',
          ]
        : [
            'Suggest casual & daily outfits',
            'Wedding & festive outfit ideas',
            'Skincare & face wash advice',
            'Beard & haircut suggestions',
          ],
    ur: [
      'روزمرہ اور کیژول لباس دکھائیں',
      'شادی یا تہوار کے لیے لباس دکھائیں',
      'اسکن کیئر اور فیس واش مشورہ',
      'بال اور گرومنگ کے مشورے',
    ],
    hi: [
      'कैज़ुअल और डेली आउटफिट दिखाएं',
      'शादी या त्योहार के लिए कपड़े दिखाएं',
      'स्किनकेयर और फेस वॉश सलाह',
      'हेयर और ग्रूमिंग टिप्स बताएं',
    ],
  };

  const uiLanguageMap: Partial<Record<Language, UIStateMetadata['detectedLanguage']>> = {
    roman: 'Roman Urdu',
    en: 'English',
    ur: 'Urdu',
    en_ur: 'English + Urdu',
    punjabi: 'Punjabi',
    sindhi: 'Sindhi',
    pashto: 'Pashto',
    balochi: 'Balochi',
    saraiki: 'Saraiki',
    hindko: 'Hindko',
    kashmiri: 'Kashmiri',
    brahui: 'Brahui',
    shina: 'Shina',
    balti: 'Balti',
    hi: 'Hindi',
  };

  return {
    responseType: 'chat',
    formatMode: 'chat',
    detectedLanguage: language,
    detectedIntent: 'casual_greeting',
    uiState: {
      detectedGender: effGender === 'women' ? 'Women' : effGender === 'men' ? 'Men' : null,
      detectedOccasion: null,
      detectedLanguage: uiLanguageMap[language] || 'Roman Urdu',
      topicType: 'clarification',
      defaultSelectedOptionIndex: 0,
      detectedAgeGroup:
        effAge === 'teen'
          ? 'Teens'
          : effAge === 'uni'
          ? 'Young Adults'
          : effAge === 'pro'
          ? 'Professionals'
          : effAge === 'mature'
          ? 'Mature'
          : null,
    },
    intro: introByLang[language] || introByLang.roman || '',
    category: 'casual',
    adaptiveIntake: {
      originalPrompt: '',
      originalLanguage: language,
      intakeKind: 'outfit',
      missingFields: [],
      quickReplyChips: chipsByLang[language] || chipsByLang.roman,
      selectedGender: effGender === 'men' || effGender === 'women' ? effGender : undefined,
      completed: false,
    },
    followUpSuggestions: [],
  };
}

export function shouldRequestProfileClarification(params: {
  prompt: string;
  imageCount: number;
  gender: Gender;
  ageGroup?: string;
  skinTone: SkinToneId;
  budgetTier: BudgetTierId;
  styleSelection: StyleSelection;
  hasExistingOutfitContext: boolean;
}): AdaptiveProfileField[] | null {
  const { prompt, imageCount, gender, ageGroup, hasExistingOutfitContext } = params;

  // Rule A immediately if photo(s) uploaded
  if (imageCount > 0) return null;

  const clean = (prompt || '').trim();
  if (!clean) return null;
  const lower = clean.toLowerCase();

  // Exclude casual greetings or short acknowledgements
  if (
    /^(hi+|hello+|hey+|salam+|assalam[\s-]*o[\s-]*alaikum|aoa|how are you|good morning|good evening|thanks|thank you|shukriya|ok|okay|nice|great|ji|yes|no)[!.\s]*$/i.test(
      lower
    )
  ) {
    return null;
  }

  // Exclude obvious off-topic queries so Off-Topic Guardrail handles them cleanly
  if (
    /\b(python|javascript|react code|html code|sql|calculus|algebra|prime minister|election|politics|news|bitcoin|crypto|recipe|biryani|cricket score|world cup|photosynthesis|physics|capital of)\b/i.test(
      lower
    ) &&
    !/\b(wear|outfit|dress|fashion|style|groom|kurta|suit|skin|hair|beard)\b/i.test(lower)
  ) {
    return null;
  }

  // Iterative refinements / follow-ups in an active session: NEVER re-ask!
  const isNewPersonRequest =
    /\b(for someone else|for another|for my (friend|sister|brother|wife|husband|mother|father|daughter|son|kid|kids|abbu|ami|bhai|behen)|kisi aur|behen ke liye|bhai ke liye|bachon ke liye|abbu ke liye|ami ke liye)\b/i.test(
      lower
    );

  if (hasExistingOutfitContext && !isNewPersonRequest) {
    const isIterativeRefinement =
      /\b(option\s*[1-4]|darzi\s*slip|tailor\s*.*slip|budget\s*(kam|low|lower|reduce|under|chota|sasta)|kam\s*budget|sasta|cheaper|alternative|make\s*it\s*(darker|lighter|brighter|simpler|casual|formal)|darker|lighter|brighter|simpler|casual\s*version|formal\s*version|version|adapt\s*look|change\s*(this|the\s*color|color|colour|fabric|budget|shoes|style)|color\s*change|rang\s*badlo|badal|badlo|isko|iskay|is\s*ko|is\s*mein|is\s*ke\s*saath|is\s*ke\s*sath|iskay\s*saath|is\s*se\s*sasta|same\s*in|compare|explain|different\s*color|shoes?\s*(for|with|match)|watch\s*for|under\s*(?:pkr|rs\.?)?\s*[\d,k]+|where\s*can\s*i\s*buy|matching\s*earrings|khussa|morning\s*face\s*routine|fits\s*my\s*face|aur\s*batao|mazeed|detail|moisturi[sz]er|sunblock|sunscreen|cleanser|shampoo|serum|conditoner|کچھ\s*سستا|بجٹ\s*کم|گہرا\s*رنگ)\b/i.test(
        lower
      );
    if (isIterativeRefinement) {
      return null;
    }
  }

  // Exclude pure informational / conceptual / shopping-market questions
  const isPureInfoQuery =
    /\b(difference\s+between|what\s+is\s+the\s+difference|explain\s+color\s+theory|meaning\s+of|where\s+to\s+buy|where\s+can\s+i\s+buy|kahan\s+se|kahan\s+milega|shops?\s+in|markets?\s+in|bazaar\s+in)\b/i.test(
      lower
    );
  if (isPureInfoQuery) return null;

  // RULE A (SPECIFIC SKINCARE / HAIR / BEARD / HYGIENE / FRAGRANCE QUESTION OR PRODUCT):
  // Immediately answer without ever asking for Gender, Age, or Shadi/Party!
  const isSpecificGroomingOrSkincareQuery =
    /(dry\s*skin|oily\s*skin|combination\s*skin|sensitive\s*skin|normal\s*skin|acne|pimple|dana|danay|blackhead|whitehead|dark\s*circle|dark\s*spot|pigmentation|jhaiyan|dull\s*skin|face\s*wash|cleanser|moisturi[sz]er|cream|lotion|sunscreen|sun\s*block|spf|serum|toner|scrub|lip\s*balm|hair\s*fall|girte\s*bal|baal\s*gir|baal\s*tot|hair\s*oil|baal.*oil|tel\b|dandruff|khushki|shampoo|conditioner|scalp|thinning\s*hair|curly\s*hair|straight\s*hair|wavy\s*hair|hair\s*cut|haircut|hair\s*style|hairstyle|taper|fade|mullet|round\s*face|oval\s*face|square\s*face|long\s*face|diamond\s*face|heart\s*face|face\s*shape|beard|darhi|daari|mustache|khat|trim|shave|razor|deodorant|perfume|attar|itr|oud|cologne|body\s*mist|fragrance|khushbu|pasina|sweat\s*smell|cheekline|chehray\s*ke\s*hisaab|خشک\s*جلد|چکنی\s*جلد|فیس\s*واش|بال\s*گرنا|خشکی|داڑھی|تیل|پرفیوم|عطر)/i.test(
      lower
    );
  if (isSpecificGroomingOrSkincareQuery) {
    return null;
  }

  // RULE A (SPECIFIC PAIRING / FOOTWEAR / COLOR / FABRIC / GARMENT QUESTION):
  // E.g. "white kurta ke saath shoes", "black sherwani watch", "gandumi rang par color", "best fabric for karachi summer"
  const isSpecificPairingOrItemQuery =
    /\b(shoes?|footwear|khussa|peshawari|chappal|loafer|sneaker|boots?|sandal|heels?|joota|jootay|watch|ghari|belt|tie|cufflink|dupatta|shawl|earring|jhumk[ae]?|bangles|chooriyan|socks?|boski|cotton|lawn|karandi|khaddar|wash\s*and\s*wear|velvet|raw\s*silk|linen|latha|color\s*combination|rang\s*match|ke\s*saath|ke\s*sath|sath\s*kya|with\s+this)\b/i.test(
      lower
    ) ||
    /\b(white|black|blue|navy|green|olive|maroon|red|beige|grey|gray|brown|gold|pink|yellow|purple|cream|off[-\s]?white|safed|kala|neela)\s+[\w\s]{0,20}\b(kurta|shirt|suit|sherwani|coat|kameez|lehenga|saree|jeans|chinos|trouser|pants|shalwar|dupatta)\b/i.test(
      lower
    );
  if (isSpecificPairingOrItemQuery) {
    return null;
  }

  // RULE C (GENUINELY VAGUE GROOMING PROMPT ONLY):
  // e.g., "grooming tips", "skincare batao", "grooming batao", "skin care tips", "hair tips"
  const isVagueGroomingPrompt =
    /(grooming|skincare|skin\s*care|face\s*care|self\s*care|hair\s*care|گرومنگ|اسکن\s*کیئر|جلد\s*کی\s*دیکھ\s*بھال|ग्रूमिंग|स्किनकेयर)/i.test(
      lower
    ) &&
    !/\b(outfit|clothes|kapr[ae]y?|kapde|dress|suit|jora|kurta|sherwani|lehenga|wedding|shadi|walima|barat|mehndi|eid)\b/i.test(
      lower
    );

  if (isVagueGroomingPrompt) {
    // Only ask 1 grooming question if no specific issue/skin type was already stated above
    return ['skinTone'];
  }

  // Check if user is asking for outfits
  const asksOutfit =
    /(kapr[ae]y?|kapda|kapde|outfit|outfits|dress|dresses|suit|suits|jora|libas|wear|pehan|pehn[aeo]?|pehno|pehnun|style\s*(me|karo|karein|kijiye)|suggest|recommend|batao|batayein|curate|look|looks|mood\s*(?:modern|traditional|casual|formal|fusion|minimal)|shadi|shaadi|wedding|walima|barat|baraat|mehndi|nikkah|nikah|eid|jummah|party|event|function|office|uni|university|interview|dinner|kurta|shalwar|sherwani|lehenga|anarkali|saree|کپڑے|لباس|سوٹ|आउटफिट|कपड़े)/i.test(
      lower
    );

  if (!asksOutfit) return null;

  // RULE A (CLEAR / DETAILED OUTFIT PROMPT):
  const hasGender =
    gender !== 'auto' ||
    /\b(men|man|mens|men's|male|boy|boys|groom|dulha|mard|mardana|bhai|abbu|gentleman|gents|larka|larke|ladka|ladke|larkon|sherwani|prince\s*coat|waistcoat|women|woman|womens|women's|female|girl|girls|bride|bridal|dulhan|ladies|lady|larki|ladki|larkiyan|larkiyon|khawateen|aurat|baji|ami|sister|lehenga|lehnga|sharara|gharara|anarkali|saree|sari|kurti|dupatta|frock|maxi|abaya|hijab|kids?|child|children|baby|toddler|bacha|bache|bachi|bachay|bachon|beta|beti|unisex|مرد|عورت|خواتین|بچوں|بچہ|بچی|لڑکا|لڑکی)\b/i.test(
      lower
    );

  const hasAge =
    (Boolean(ageGroup) && ageGroup !== 'auto') ||
    /\b\d{1,2}\s*(?:age|yrs?|years?|yr|saal|sal|umr|umar|yo|months?)\b/i.test(lower) ||
    /\b(?:age|umar|umr|i'm|im|i\s+am)\s*[:\-]?\s*\d{1,2}\b/i.test(lower) ||
    /\b(kids?|child|children|baby|toddler|bacha|bache|bachi|bachay|bachon|teen|teenager|young\s*adult|adult|adults|youth|noujawan|uni|university|college|school|matric|o[-\s]?levels|a[-\s]?levels|office|corporate|job|professional|executive|elder|elderly|senior|uncle|aunt|aunty|buzurg|abbu|ami|dad|mom|سال|عمر|نوجوان|بزرگ|بچوں|بچہ)\b/i.test(
      lower
    );

  const hasOccasionOrStyle =
    /\b(wedding|shadi|shaadi|barat|baraat|walima|valima|mehndi|mayun|dholki|nikkah|nikah|engagement|eid|jummah|friday|party|dinner|dawat|function|event|festive|casual|daily|everyday|rozana|office|formal|interview|meeting|uni|university|college|campus|school|travel|summer|winter|monsoon|garmi|sardi|traditional|modern|fusion|simple|minimal|minimalist|corporate|شادی|ولیمہ|بارات|مہندی|عید|پارٹی|دفتر|روزمرہ|سادہ|گرمی|سردی)\b/i.test(
      lower
    );

  const hasSpecificGarment =
    /\b(sherwani|prince\s*coat|waistcoat|kurta|shalwar\s*kameez|lehenga|lehnga|sharara|gharara|anarkali|saree|sari|kurti|blazer|tuxedo|hoodie|jeans|chinos|shirt|abaya|maxi|frock)\b/i.test(
      lower
    );

  // Rule A: If prompt specifies (Gender + Age/Occasion) OR (Specific Garment + Occasion) OR (Age + Occasion), answer immediately!
  if (
    (hasGender && (hasAge || hasOccasionOrStyle)) ||
    (hasAge && hasOccasionOrStyle) ||
    (hasSpecificGarment && hasOccasionOrStyle)
  ) {
    return null;
  }

  // Also if the user explicitly named an occasion/event with multiple words (not bare "ak outfit" / "kapre batao"), e.g. "walima look", "eid outfit", let's only trigger Rule B when zero details OR completely bare outfit request
  if (hasOccasionOrStyle && (hasGender || hasAge || hasSpecificGarment)) {
    return null;
  }
  if (!hasGender && !hasAge && hasOccasionOrStyle && lower.split(/\s+/).length >= 4) {
    return null;
  }

  // RULE B (GENUINELY VAGUE OUTFIT PROMPT ONLY — e.g., "ak outfit", "kapre batao", "koi dress batao"):
  const missing: AdaptiveProfileField[] = [];
  if (!hasGender) missing.push('gender');
  if (!hasAge) missing.push('skinTone');
  if (!hasOccasionOrStyle) missing.push('styleSelection');
  if (missing.length === 0) missing.push('styleSelection');
  return missing;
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

  const isGroomingIntake =
    detectedCategory === 'grooming' ||
    /(grooming|skincare|skin\s*care|face\s*care|self\s*care|hair\s*care|گرومنگ|اسکن\s*کیئر|جلد|ग्रूमिंग|स्किनकेयर)/i.test(
      originalPrompt
    );

  const uiLanguageMap: Partial<Record<Language, UIStateMetadata['detectedLanguage']>> = {
    roman: 'Roman Urdu',
    en: 'English',
    ur: 'Urdu',
    en_ur: 'English + Urdu',
    punjabi: 'Punjabi',
    sindhi: 'Sindhi',
    pashto: 'Pashto',
    balochi: 'Balochi',
    saraiki: 'Saraiki',
    hindko: 'Hindko',
    kashmiri: 'Kashmiri',
    brahui: 'Brahui',
    shina: 'Shina',
    balti: 'Balti',
    hi: 'Hindi',
  };

  if (isGroomingIntake) {
    const groomingIntroByLang: Partial<Record<Language, string>> = {
      en: 'Happy to help with simple grooming & skincare advice! Tell me one quick thing so I suggest the best products and routine for you:\n\n• Your skin type (Oily, Dry, Normal, or Acne) OR your Hair / Beard concern?\n\nTap a quick option below or type your exact concern:',
      roman: 'Zaroor! Main aap ko bilkul asaan grooming aur skincare mashwara deta hoon. Bas yeh ek chhoti si baat bata dein:\n\n• Aap ki skin kaisi hai (Oily, Dry, Normal, ya Daane/Acne), ya Baal / Beard ke liye madad chahiye?\n\nNeeche se ek option tap karein ya khud likh kar bhej dein:',
      ur: 'جی ضرور! میں آپ کو آسان اور بہترین گرومنگ اور اسکن کیئر مشورہ دیتا ہوں۔ بس یہ ایک بات بتا دیں:\n\n• آپ کی جلد کیسی ہے (چکنی، خشک، نارمل یا دانے) یا آپ کو بال / داڑھی کا مشورہ چاہیے؟\n\nنیچے سے ایک آپشن منتخب کریں یا خود لکھ کر بھیج دیں:',
      en_ur: 'Happy to help with skincare & grooming! | گرومنگ اور اسکن کیئر میں مدد کے لیے حاضر ہوں۔\n\n• Share your skin type (Oily/Dry) or Hair/Beard concern | اپنی جلد کی قسم یا بال/داڑھی کا مسئلہ بتائیں:',
      hi: 'बिल्कुल! मैं आपको आसान ग्रूमिंग और स्किनकेयर सलाह देता हूँ। बस यह एक बात बता दें:\n\n• आपकी स्किन कैसी है (ऑयली, ड्राई, नॉर्मल या पिंपल्स), या बाल / दाढ़ी की सलाह चाहिए?\n\nनीचे से एक विकल्प चुनें या खुद लिखकर भेज दें:',
    };

    const groomingChipsByLang: Partial<Record<Language, string[]>> = {
      en: [
        'Dry Skin Face Wash & Routine',
        'Oily Skin & Acne Care',
        'Hair Fall & Dandruff Solutions',
        'Beard & Haircut for My Face',
      ],
      roman: [
        'Dry Skin ke liye Face Wash & Cream',
        'Oily Skin aur Daane (Acne) ka ilaj',
        'Hair Fall aur Dandruff ke liye tips',
        'Chehray ke hisaab se Beard & Haircut',
      ],
      ur: [
        'خشک جلد کے لیے فیس واش اور کریم',
        'چکنی جلد اور دانوں کی دیکھ بھال',
        'بال گرنا اور خشکی کا حل',
        'چہرے کے مطابق داڑھی اور ہیئر کٹ',
      ],
      hi: [
        'ड्राई स्किन के लिए फेस वॉश और क्रीम',
        'ऑयली स्किन और पिंपल्स केयर',
        'बाल झड़ना और डैंड्रफ का समाधान',
        'चेहरे के हिसाब से दाढ़ी और हेयरकट',
      ],
    };

    return {
      responseType: 'chat',
      formatMode: 'chat',
      detectedLanguage: language,
      uiState: {
        detectedGender: selectedGender === 'men' ? 'Men' : selectedGender === 'women' ? 'Women' : null,
        detectedOccasion: null,
        detectedLanguage: uiLanguageMap[language] || 'Roman Urdu',
        topicType: 'clarification',
        defaultSelectedOptionIndex: 0,
      },
      intro: groomingIntroByLang[language] || groomingIntroByLang.ur || groomingIntroByLang.roman!,
      category: 'grooming',
      adaptiveIntake: {
        originalPrompt,
        originalLanguage: language,
        intakeKind: 'grooming',
        missingFields,
        quickReplyChips: groomingChipsByLang[language] || groomingChipsByLang.en,
        selectedGender,
        selectedSkinTone,
        selectedBudgetTier,
        selectedStyleSelection,
        completed: false,
      },
      followUpSuggestions: [],
    };
  }

  const introByLang: Partial<Record<Language, string>> = {
    en: 'I can pick 4 simple outfit ideas made just for you! Just share 3 quick things first:\n\n• Who is it for (Men / Women / Kids) & Age\n• Occasion (Casual, Wedding, Office/Uni, Eid/Party)\n• Budget in PKR (optional)\n\nTap a quick option below or type your own reply:',
    roman: 'Zaroor! Main aap ke liye 4 asaan aur pyaray kapray tayyar karta hoon. Pehle bas yeh chhoti si baatein bata dein:\n\n• Kis ke liye (Men / Women / Kids) aur Umar\n• Mauqa (Shadi, Rozana Casual, Office/Uni, Eid/Party)\n• Andazan Budget PKR mein (agar batana chahein)\n\nNeeche se ek button dabayein ya khud likh kar bhej dein:',
    ur: 'جی ضرور! میں آپ کے لیے 4 آسان اور بہترین لباس تیار کرتا ہوں۔ پہلے بس یہ مختصر تفصیل بتا دیں:\n\n• کس کے لیے (مرد / خواتین / بچے) اور عمر\n• موقع (شادی، روزمرہ، آفس/یونیورسٹی، عید/پارٹی)\n• اندازاً بجٹ PKR میں (اختیاری)\n\nنیچے سے کوئی ایک آپشن چن لیں یا خود لکھ کر بھیج دیں:',
    en_ur: 'I can pick outfit ideas for you! | آپ کے لیے بہترین لباس تجویز کر سکتا ہوں۔\n\n• Share Gender, Age, Skin Tone & PKR Budget | جنس، عمر، رنگت اور بجٹ بتائیں:',
    hi: 'बिल्कुल! मैं आपके लिए 4 आसान और बढ़िया कपड़े चुनता हूँ। पहले बस ये छोटी सी बात बता दें:\n\n• किसके लिए (Men / Women / Kids) और उम्र\n• मौका (शादी, कैज़ुअल, ऑफिस/यूनिवर्सिटी, ईद/पार्टी)\n• अंदाज़न बजट PKR में (वैकल्पिक)\n\nनीचे से कोई एक बटन दबाएं या खुद लिखकर भेज दें:',
  };

  const quickReplyChipsByLang: Partial<Record<Language, string[]>> = {
    en: [
      'Men • 22 yrs • Wedding • Under 8k',
      'Women • 20 yrs • Casual • Under 5k',
      'Men • 25 yrs • Formal Office',
      'Kids • 8 yrs • Eid • Under 4k',
    ],
    roman: [
      'Men • 22 saal • Shadi • Under 8k',
      'Women • 20 saal • Casual • Under 5k',
      'Men • 25 saal • Office Formal',
      'Kids • 8 saal • Eid • Under 4k',
    ],
    ur: [
      'مرد • 22 سال • شادی • Under 8k',
      'خواتین • 20 سال • روزمرہ • Under 5k',
      'مرد • 25 سال • آفس فارمل',
      'بچے • 8 سال • عید • Under 4k',
    ],
    hi: [
      'Men • 22 साल • शादी • Under 8k',
      'Women • 20 साल • कैज़ुअल • Under 5k',
      'Men • 25 साल • ऑफिस फॉर्मल',
      'Kids • 8 साल • ईद • Under 4k',
    ],
  };

  return {
    responseType: 'chat',
    formatMode: 'chat',
    detectedLanguage: language,
    uiState: {
      detectedGender: selectedGender === 'men' ? 'Men' : selectedGender === 'women' ? 'Women' : null,
      detectedOccasion: null,
      detectedLanguage: uiLanguageMap[language] || 'Roman Urdu',
      topicType: 'clarification',
      defaultSelectedOptionIndex: 0,
    },
    intro: introByLang[language] || introByLang.roman || '',
    category: detectedCategory,
    adaptiveIntake: {
      originalPrompt,
      originalLanguage: language,
      intakeKind: 'outfit',
      missingFields,
      quickReplyChips: quickReplyChipsByLang[language] || quickReplyChipsByLang.en,
      selectedGender,
      selectedSkinTone,
      selectedBudgetTier,
      selectedStyleSelection,
      completed: false,
    },
    followUpSuggestions: [],
  };
}
