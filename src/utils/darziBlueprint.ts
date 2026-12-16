import { StylingAdvice } from '../types';

export type FitPreference = 'Slim' | 'Regular' | 'Relaxed';

export interface TailorNaapFields {
  lambai: string;
  kandha: string;
  chhati: string;
  bazu: string;
}

export interface NaapFieldSpec {
  key: keyof TailorNaapFields;
  labelEn: string;
  labelRoman: string;
  labelUr: string;
  placeholderEn: string;
  placeholderUr: string;
}

export interface DarziBlueprint {
  fabricAndQuantity: string;
  collarOrNeckline: string;
  damanAndPatti: string;
  sleevesAndCuffs: string;
  bottomCut: string;
  defaultFitPreference: FitPreference;
  tailorNotes: string;
  clothCareTip: string;
  naapFieldSpecs: NaapFieldSpec[];
}

export interface DarziSlipData {
  id: string;
  outfitTitle: string;
  color?: string;
  embroideryFinish?: string;
  colorHexes: string[];
  fitPreference: FitPreference;
  fabricAndQuantity: string;
  collarOrNeckline: string;
  damanAndPatti: string;
  sleevesAndCuffs: string;
  bottomCut: string;
  tailorNotes: string;
  clothCareTip: string;
  footwearMatch?: string;
  estimatedBudgetPkr?: string;
  gender?: string;
  occasion?: string;
  sourcePrompt?: string;
}

export const EMPTY_TAILOR_NAAP: TailorNaapFields = {
  lambai: '',
  kandha: '',
  chhati: '',
  bazu: '',
};

export const NAAP_FIELD_SPECS: NaapFieldSpec[] = [
  {
    key: 'lambai',
    labelEn: 'Lambai (Length)',
    labelRoman: 'Lambai (Length)',
    labelUr: 'لمبائی (Lambai)',
    placeholderEn: 'Darzi will measure in person',
    placeholderUr: 'درزی ناپ لے کر لکھے گا',
  },
  {
    key: 'kandha',
    labelEn: 'Kandha (Shoulder)',
    labelRoman: 'Kandha (Shoulder)',
    labelUr: 'کندھا (Kandha)',
    placeholderEn: 'Darzi will measure in person',
    placeholderUr: 'درزی ناپ لے کر لکھے گا',
  },
  {
    key: 'chhati',
    labelEn: 'Chhati (Chest)',
    labelRoman: 'Chhati (Chest)',
    labelUr: 'چھاتی (Chhati)',
    placeholderEn: 'Darzi will measure in person',
    placeholderUr: 'درزی ناپ لے کر لکھے گا',
  },
  {
    key: 'bazu',
    labelEn: 'Bazu (Sleeves)',
    labelRoman: 'Bazu (Sleeves)',
    labelUr: 'بازو (Bazu)',
    placeholderEn: 'Darzi will measure in person',
    placeholderUr: 'درزی ناپ لے کر لکھے گا',
  },
];

/**
 * Strips any legacy or LLM-guessed body height/weight/inch measurements
 * while preserving authentic cloth-buying meters (e.g. "4.5 Meters").
 */
export function sanitizeTailorMeasurementGuesses(input?: string): string {
  if (!input) return '';
  let text = String(input).trim();
  if (!text) return '';

  // Remove guessed height/weight mentions (e.g. "height 5ft 10", "height: 5'10\"", "weight 72kg")
  text = text.replace(
    /\b(?:height|weight)\s*[:\-]?\s*(?:\d+(?:\.\d+)?\s*(?:'|ft|feet|in|inch|inches|"|cm|kg|kgs|lbs|pounds)?[\s,]*){1,3}/gi,
    ''
  );
  text = text.replace(/\b\d\s*(?:'|ft|feet)\s*(?:\d{1,2}\s*(?:"|in|inch|inches)?)?/gi, '');
  text = text.replace(/\b\d{2,3}(?:\.\d+)?\s*(?:kg|kgs|lbs|pounds)\b/gi, '');

  // Replace common rigid inch specs (e.g. "1.25 inch", "15-inch", "6.5\"–7.0\"", "2.5 to 3 inches")
  text = text.replace(
    /\b\d+(?:\.\d+)?(?:\s*(?:"|inch(?:es)?)?\s*(?:[-–]|\bto\b)\s*\d+(?:\.\d+)?)?[\s-]*(?:inch(?:es)?|انچ|इंच)\b/gi,
    ''
  );
  text = text.replace(/\b\d+(?:\.\d+)?(?:\s*"\s*(?:[-–]|\bto\b)\s*\d+(?:\.\d+)?)?\s*"/g, '');
  text = text.replace(/\b(?:quarter|half|one|two)[-\s]?inch(?:es)?\b/gi, '');
  text = text.replace(/\b(?:aadha|dhai)\s+inch\b/gi, '');

  // Clean up leftover punctuation/spaces created by stripping measurements
  text = text
    .replace(/\(\s*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/([,;:])\s*\1+/g, '$1')
    .replace(/\b(a|an|with|for|of|at|about|exactly|keep|leave)\s+([,.;:]|$)/gi, '$2')
    .replace(/,\s*(and|\.)/gi, ' $1')
    .replace(/^\s*[,.;:-]+\s*/, '')
    .trim();

  return text;
}

function detectFabricLabel(blob: string, isWomen: boolean, isFestive: boolean): string {
  const b = blob.toLowerCase();
  const matches: string[] = [];

  if (/boski/.test(b)) matches.push('Soft Boski');
  if (/wash[\s&-]*and[\s&-]*wear|wash\s*&\s*wear/.test(b)) matches.push('Wash & Wear');
  if (/latha/.test(b)) matches.push('Cotton Latha');
  if (/lawn|swiss\s+cambric|cambric|malmal/.test(b)) matches.push('Soft Cotton Lawn');
  if (/khaddar|karandi/.test(b)) matches.push(/karandi/.test(b) ? 'Karandi' : 'Kamalia Khaddar');
  if (/linen/.test(b)) matches.push('Breathable Linen');
  if (/raw\s*silk|kat[ao]n\s*silk|cotton[\s-]*silk/.test(b)) matches.push('Raw Silk / Cotton-Silk');
  if (/organza|tissue/.test(b)) matches.push('Organza');
  if (/chiffon/.test(b)) matches.push('Pure Chiffon');
  if (/velvet/.test(b)) matches.push('Soft Velvet');
  if (/jamawar|banarsi|brocade/.test(b)) matches.push('Jamawar / Banarsi');
  if (/chinos|twill|suiting|wool/.test(b)) matches.push('Suiting / Cotton Twill');
  if (/cotton|egyptian|combed/.test(b) && !matches.some((m) => /Cotton|Lawn|Latha/.test(m))) {
    matches.push('Pure Cotton');
  }

  if (matches.length > 0) {
    return matches.slice(0, 2).join(' / ');
  }

  if (isWomen) {
    return isFestive ? 'Chiffon / Raw Silk with Soft Inner Lining' : 'Soft Cotton / Lawn';
  }
  return isFestive ? 'Soft Boski / Cotton-Silk' : 'Cotton / Wash & Wear';
}

export function deriveDarziBlueprint(look: {
  title?: string;
  advice: StylingAdvice;
  gender?: string;
}): DarziBlueprint {
  const advice = look.advice || ({} as StylingAdvice);
  const title = look.title || advice.specificTopic || 'Custom Outfit Blueprint';
  const rawBlob = [
    title,
    advice.top,
    advice.bottom,
    advice.fabricRecommendation,
    advice.darziTip,
    advice.visualAuditVerdict?.darziBlueprintIfUnstitched,
  ]
    .filter(Boolean)
    .join(' ');
  const b = rawBlob.toLowerCase();

  const genderHint = String(
    look.gender || advice.detectedContext?.gender || advice.uiState?.detectedGender || ''
  ).toLowerCase();

  const isWomen =
    /women|female|ladies|girl/.test(genderHint) ||
    /\b(kameez|kurti|dupatta|sharara|gharara|lehenga|anarkali|kalidar|angrakha|pishwas|chooriyan|sweetheart|boat\s*neck|lawn\s*suit|ladies)\b/.test(
      b
    );

  const isFestive =
    advice.category === 'festive' ||
    /\b(wedding|walima|barat|mehndi|nikkah|eid|festive|sherwani|prince\s*coat|gharara|sharara|lehenga|jamawar|velvet|embroider)\b/.test(
      b
    );

  const hasWaistcoat = /\b(waistcoat|waskat|vest)\b/.test(b);
  const hasSherwani = /\bsherwani\b/.test(b);
  const hasPrinceCoat = /\b(prince\s*coat|bandhgala)\b/.test(b);
  const hasBlazerOrShirt = /\b(blazer|dress\s*shirt|chinos|chino|tuxedo|two-piece|three-piece\s*suit)\b/.test(b);
  const isFlaredWomenDress = /\b(anarkali|kalidar|pishwas|lehenga|sharara|gharara|max[iy]|frock)\b/.test(b);

  const fabricLabel = detectFabricLabel(b, isWomen, isFestive);

  // 1. Fabric & Quantity Needed (realistic unstitched meters in Pakistan)
  let fabricAndQuantity = '';
  const explicitMeterMatch = rawBlob.match(
    /\b(\d+(?:\.\d+)?(?:\s*[-–]\s*\d+(?:\.\d+)?)?)\s*(?:m|meter|meters|gaz|yards?)\b/i
  );
  if (explicitMeterMatch) {
    fabricAndQuantity = `${explicitMeterMatch[1]} Meters ${fabricLabel}`;
  } else if (isWomen) {
    if (isFlaredWomenDress) {
      fabricAndQuantity = `4.5–5.5 Meters Flared Shirt Cloth + 2.5m Trouser/Sharara + 2.5m Dupatta & Inner Lining (${fabricLabel})`;
    } else if (/\b2[\s-]*piece|2pc\b/.test(b)) {
      fabricAndQuantity = `2-Piece Unstitched Suit: 2.5m Shirt + 2.5m Trouser (${fabricLabel})`;
    } else {
      fabricAndQuantity = `3-Piece Unstitched Suit: 2.5m Shirt + 2.5m Trouser + 2.5m Dupatta (${fabricLabel})`;
    }
  } else if (hasSherwani) {
    fabricAndQuantity = `3.5 Meters Sherwani Cloth (${/jamawar|velvet|raw\s*silk/.test(b) ? 'Jamawar / Raw Silk' : fabricLabel}) + 4.5 Meters Inner Kurta-Pajama`;
  } else if (hasPrinceCoat) {
    fabricAndQuantity = `2.5 Meters Suiting / Raw Silk (Prince Coat) + 4.5 Meters Inner Kurta-Pajama (${fabricLabel})`;
  } else if (hasWaistcoat) {
    fabricAndQuantity = `4.5 Meters Kurta-Shalwar (${fabricLabel}) + 1.5 Meters Waistcoat Cloth (Jamawar / Textured Suiting)`;
  } else if (hasBlazerOrShirt && !/\bkurta|shalwar|kameez\b/.test(b)) {
    fabricAndQuantity = `2.25 Meters Shirt Cloth + 1.5 Meters Trouser Cloth (${fabricLabel})`;
  } else {
    fabricAndQuantity = `4.5 Meters ${fabricLabel} (Full Unstitched Suit — Kurta & Shalwar/Pajama)`;
  }

  // 2. Collar / Neckline Style
  let collarOrNeckline = '';
  if (isWomen) {
    if (/\bsweetheart\b/.test(b)) {
      collarOrNeckline = 'Modest Sweetheart Neckline with Neat Piping';
    } else if (/\bboat\s*neck\b/.test(b)) {
      collarOrNeckline = 'Clean Boat Neckline with Inner Facing';
    } else if (/\bban\s*collar|mandarin|stand[\s-]*up\b/.test(b)) {
      collarOrNeckline = 'Ban Collar (Stand-Up Collar) with Small Front Slit';
    } else if (/\bv[\s-]*neck\b/.test(b)) {
      collarOrNeckline = 'Clean V-Neckline with Tonal Lace or Piping';
    } else if (/\bangrakha\b/.test(b)) {
      collarOrNeckline = 'Overlap Angrakha Neckline with Side Tie Tassels';
    } else {
      collarOrNeckline = isFestive
        ? 'Round or Boat Neckline (Space Below Neck for Jewelry)'
        : 'Clean Round Neckline with Neat Slit / Piping';
    }
  } else if (hasSherwani || hasPrinceCoat) {
    collarOrNeckline = 'Sherwani Collar (Structured Stand-Up Collar with Soft Inner Bukram)';
  } else if (/\bshirt\s*collar|spread\s*collar|classic\s*collar\b/.test(b)) {
    collarOrNeckline = 'Classic Shirt Collar with Neat Soft Interlining';
  } else if (/\bround\s*neck|crew\b/.test(b)) {
    collarOrNeckline = 'Clean Round Neckline';
  } else {
    collarOrNeckline = 'Ban Collar (Stand-Up Collar with Soft Inner Bukram)';
  }

  // 3. Daman & Placket (Patti)
  let damanAndPatti = '';
  if (isWomen) {
    if (isFlaredWomenDress) {
      damanAndPatti = 'Flared Ghera Daman with Neat Border/Lace • Back Zip or Loop-Button Closure';
    } else if (/\bround(?:ed)?\s*daman|gol\s*daman\b/.test(b)) {
      damanAndPatti = 'Rounded (Gol) Daman • Clean Neckline Placket with Matching Fabric Loops';
    } else {
      damanAndPatti = 'Straight Daman with Neat Facing / Lace Edge • Clean Front Patti with Matching Buttons';
    }
  } else if (hasSherwani || hasPrinceCoat) {
    damanAndPatti = 'Structured Straight Front Edge • Metal / Covered Fancy Buttons Placket (Patti)';
  } else if (/\bround(?:ed)?\s*(?:bottom|hem|daman)|gol\s*daman\b/.test(b)) {
    damanAndPatti = 'Rounded (Gol) Daman • Neat Front Patti with Matching Buttons';
  } else if (/\bfancy\s*button|metal\s*button|exposed\s*button\b/.test(b)) {
    damanAndPatti = 'Straight Daman • Front Placket (Patti) with Fancy Buttons';
  } else {
    damanAndPatti = 'Straight Daman (Chaukor) • Hidden (Gum) Patti with Neat Buttons';
  }

  // 4. Sleeves & Cuffs
  let sleevesAndCuffs = '';
  if (isWomen) {
    if (/\b3\/4|three[\s-]*quarter\b/.test(b)) {
      sleevesAndCuffs = '3/4 Sleeves with Neat Lace or Piping Edge';
    } else if (/\bbell\b/.test(b)) {
      sleevesAndCuffs = 'Soft Bell Sleeves with Border Finish';
    } else if (/\bchuridar\b/.test(b)) {
      sleevesAndCuffs = 'Full Churidar Sleeves with Neat Hem Finish';
    } else {
      sleevesAndCuffs = 'Full Straight Sleeves (Neat Cuff / Border Trim, Easy Wrist Movement)';
    }
  } else if (hasSherwani || hasPrinceCoat) {
    sleevesAndCuffs = 'Tailored Coat Sleeve with 3–4 Decorative Cuff Buttons (Kurta Cuff Peeking Neatly)';
  } else if (/\bopen\s*sleeve|no\s*cuff|open\s*cuff\b/.test(b)) {
    sleevesAndCuffs = 'Open Straight Kurta Sleeve (Relaxed Easy Fold)';
  } else if (/\bfrench\s*cuff|cufflink\b/.test(b)) {
    sleevesAndCuffs = 'Double French Cuff with Cufflink Buttonholes';
  } else {
    sleevesAndCuffs = 'Stud Button Cuff (Easy Watch Room & Clean Wrist Fold)';
  }

  // 5. Bottom / Trouser Cut (Zero guessed inch widths)
  let bottomCut = '';
  if (/\bsharara\b/.test(b)) {
    bottomCut = 'Flared Sharara with Clean Pleated Fall';
  } else if (/\bgharara\b/.test(b)) {
    bottomCut = 'Traditional Gathered Gharara with Knee Border';
  } else if (/\blehenga\b/.test(b)) {
    bottomCut = 'Flared Lehenga Skirt with Smooth Side Zip & Lining';
  } else if (/\bwide[\s-]*leg|culotte|palazzo\b/.test(b)) {
    bottomCut = 'Wide-Leg Flowing Trouser (Relaxed Fall)';
  } else if (/\bcigarette|tapered|narrow\s*bottom\b/.test(b)) {
    bottomCut = 'Narrow Bottom / Cigarette Trouser (Clean Tapered Leg)';
  } else if (/\bchuridar\b/.test(b)) {
    bottomCut = 'Tailored Churidar Pajama (Gathered Ankle Fit)';
  } else if (/\bshalwar\b/.test(b) && !/\bstraight\s*trouser|straight\s*pant\b/.test(b)) {
    bottomCut = 'Classic Pleated Shalwar (Comfortable Drawstring / Elastic Waist)';
  } else if (/\bpajama\b/.test(b)) {
    bottomCut = 'Straight Tailored Pajama (Clean Hem Over Shoe)';
  } else {
    bottomCut = 'Straight Trouser (Clean Fall Above Shoe Top)';
  }

  // 6. Default Fit Preference
  let defaultFitPreference: FitPreference = 'Regular';
  if (/\b(slim|fitted|tailored\s*fit|sharp\s*cut|churidar|cigarette)\b/.test(b)) {
    defaultFitPreference = 'Slim';
  } else if (/\b(relaxed|loose|airy|boxy|oversized|comfort|wide[\s-]*leg|flared)\b/.test(b)) {
    defaultFitPreference = 'Relaxed';
  }

  // 7. Tailor Notes (sanitized of any guessed measurements)
  const sanitizedAdviceTip = sanitizeTailorMeasurementGuesses(advice.darziTip);
  const sanitizedBlueprint = sanitizeTailorMeasurementGuesses(
    advice.visualAuditVerdict?.darziBlueprintIfUnstitched
  );
  const tailorNotes =
    sanitizedAdviceTip ||
    sanitizedBlueprint ||
    (isWomen
      ? 'Use neat hidden inner seams (gum silai), add a small hidden shoulder snap for dupatta, and take physical Naap in person before cutting.'
      : 'Use neat hidden inner seams (gum silai), reinforced side slits (chaak), and take physical Naap in person before cutting.');

  // 8. Cloth Care & Prep Tip
  let clothCareTip = '';
  if (/cotton|lawn|latha|khaddar|linen/.test(b)) {
    clothCareTip =
      'Soak unstitched cotton/lawn cloth in cold water (shrink karein) before cutting so the outfit never shrinks after stitching.';
  } else if (/chiffon|organza|net|silk|velvet|jamawar/.test(b)) {
    clothCareTip =
      'Use matching soft cotton-silk inner lining (astar) for sheer/delicate cloth and press inside-out on low steam.';
  } else {
    clothCareTip =
      'Check cloth shrinkage direction with your Darzi and iron inside-out on medium heat so buttons and seams stay flat.';
  }

  return {
    fabricAndQuantity,
    collarOrNeckline,
    damanAndPatti,
    sleevesAndCuffs,
    bottomCut,
    defaultFitPreference,
    tailorNotes,
    clothCareTip,
    naapFieldSpecs: NAAP_FIELD_SPECS,
  };
}

function normalizeFitPref(raw: any, fallback: FitPreference): FitPreference {
  const s = String(raw || '').toLowerCase().trim();
  if (s.includes('slim') || s.includes('fitted')) return 'Slim';
  if (s.includes('relax') || s.includes('loose')) return 'Relaxed';
  if (s.includes('regular') || s.includes('classic')) return 'Regular';
  return fallback;
}

/**
 * Converts a StylingAdvice (optionally containing AI-generated darziSlipData)
 * into a unified, zero-guessed-inches DarziSlipData object.
 */
export function buildDarziSlipFromAdvice(
  advice: StylingAdvice,
  options?: {
    title?: string;
    gender?: string;
    sourcePrompt?: string;
    forceDeriveFromCard?: boolean;
  }
): DarziSlipData {
  const aiSlip = !options?.forceDeriveFromCard ? advice.darziSlipData : undefined;
  const resolvedTitle =
    sanitizeTailorMeasurementGuesses(aiSlip?.outfitTitle) ||
    sanitizeTailorMeasurementGuesses(options?.title) ||
    sanitizeTailorMeasurementGuesses(advice.specificTopic) ||
    sanitizeTailorMeasurementGuesses(advice.top?.split('—')[0]) ||
    'Analyzed Outfit Blueprint';

  const derived = deriveDarziBlueprint({
    title: resolvedTitle,
    advice,
    gender: options?.gender || aiSlip?.gender || advice.detectedContext?.gender,
  });

  const rawHexes = (aiSlip?.colorHexes?.length ? aiSlip.colorHexes : advice.colorHexes) || [];
  const colorHexes = rawHexes
    .filter((h): h is string => typeof h === 'string' && /^#[0-9a-f]{3,8}$/i.test(h.trim()))
    .slice(0, 5);

  const opt1 = advice.curatedOptions?.[0];
  const resolvedColor =
    sanitizeTailorMeasurementGuesses(aiSlip?.color) ||
    sanitizeTailorMeasurementGuesses(advice.color) ||
    sanitizeTailorMeasurementGuesses(opt1?.colorAndSkinTone) ||
    (colorHexes.length > 0 ? colorHexes.join(' / ') : 'Balanced Classic Tone');

  const rawEmbBlob = `${aiSlip?.embroideryFinish || ''} ${advice.top || ''} ${advice.darziTip || ''} ${opt1?.darziPrecision || ''}`;
  const hasEmbroideryHint = /\b(embroider|tilla|dabka|resham|zari|zardozi|kora|gota|chikankari|mirror|sequin|kaam|karhai|kadhai)\b/i.test(
    rawEmbBlob
  );
  const resolvedEmbroidery =
    sanitizeTailorMeasurementGuesses(aiSlip?.embroideryFinish) ||
    (hasEmbroideryHint
      ? 'Subtle Tonal Tilla / Resham Work on Collar & Front Patti'
      : 'Clean Minimal Stitching & Neat Hidden Seams (No Heavy Work)');

  return {
    id: `darzi_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    outfitTitle: resolvedTitle,
    color: resolvedColor,
    embroideryFinish: resolvedEmbroidery,
    colorHexes,
    fitPreference: normalizeFitPref(aiSlip?.fitPreference, derived.defaultFitPreference),
    fabricAndQuantity:
      sanitizeTailorMeasurementGuesses(aiSlip?.fabricAndQuantity) || derived.fabricAndQuantity,
    collarOrNeckline:
      sanitizeTailorMeasurementGuesses(aiSlip?.collarOrNeckline) || derived.collarOrNeckline,
    damanAndPatti:
      sanitizeTailorMeasurementGuesses(aiSlip?.damanAndPatti) || derived.damanAndPatti,
    sleevesAndCuffs:
      sanitizeTailorMeasurementGuesses(aiSlip?.sleevesAndCuffs) || derived.sleevesAndCuffs,
    bottomCut: sanitizeTailorMeasurementGuesses(aiSlip?.bottomCut) || derived.bottomCut,
    tailorNotes: sanitizeTailorMeasurementGuesses(aiSlip?.tailorNotes) || derived.tailorNotes,
    clothCareTip: sanitizeTailorMeasurementGuesses(aiSlip?.clothCareTip) || derived.clothCareTip,
    footwearMatch: sanitizeTailorMeasurementGuesses(aiSlip?.footwearMatch || advice.footwear),
    estimatedBudgetPkr: aiSlip?.estimatedBudgetPkr || advice.estimatedBudgetPkr,
    gender: options?.gender || aiSlip?.gender || advice.detectedContext?.gender,
    occasion: aiSlip?.occasion || advice.detectedContext?.occasion,
    sourcePrompt: options?.sourcePrompt,
  };
}

/**
 * Pure prompt-driven fallback ONLY used if the AI backend is unreachable during
 * an explicit user Darzi modal prompt — derives strictly from the user's exact words
 * (never injects a hardcoded default like "Soft Boski Cream Kurta").
 */
export function deriveDarziSlipFromPromptOnly(
  prompt: string,
  genderHint?: string
): DarziSlipData {
  const cleanPrompt = sanitizeTailorMeasurementGuesses(prompt).trim();
  const lower = cleanPrompt.toLowerCase();

  const colorMap: Array<[RegExp, string]> = [
    [/\bblack|kaala|kala\b/i, '#18181B'],
    [/\bwhite|safed|ivory|cream|off[\s-]*white\b/i, '#F5F5F0'],
    [/\bnavy|dark\s*blue\b/i, '#1E3A8A'],
    [/\bgreen|emerald|sabz|olive|mint|sage\b/i, '#1C3F3A'],
    [/\bmaroon|wine|burgundy\b/i, '#7F1D1D'],
    [/\bpink|blush|pastel|peach\b/i, '#E8B4B8'],
    [/\bblue|sky|ice|pastel\b/i, '#93C5FD'],
    [/\bgrey|gray|charcoal|slate\b/i, '#475569'],
    [/\bgold|beige|sand|khaki|camel\b/i, '#D4AF37'],
  ];
  const colorHexes = colorMap
    .filter(([re]) => re.test(lower))
    .map(([, hex]) => hex)
    .slice(0, 4);

  const syntheticTitle = cleanPrompt
    ? cleanPrompt.replace(/\s+/g, ' ').slice(0, 64)
    : 'Custom Outfit';

  const syntheticAdvice: StylingAdvice = {
    intro: cleanPrompt,
    top: cleanPrompt,
    bottom: cleanPrompt,
    footwear: '',
    accessories: '',
    color: '',
    colorHexes,
    fabricRecommendation: cleanPrompt,
    darziTip: '',
    category: /\beid|wedding|shadi|walima|barat|mehndi|nikkah|festive\b/i.test(lower)
      ? 'festive'
      : 'casual',
  };

  return buildDarziSlipFromAdvice(syntheticAdvice, {
    title: syntheticTitle.charAt(0).toUpperCase() + syntheticTitle.slice(1),
    gender: genderHint,
    sourcePrompt: cleanPrompt,
  });
}
