import {
  AgeGroup,
  BudgetTierId,
  Gender,
  Language,
  Season,
  SkinToneId,
  StylePreference,
  StyleSelection,
  StylingAdvice,
} from '../types';
import type { Studio3DAction } from '../components/studio3d/studioActions';

export interface ParsedAgentRunwayState {
  garment?: string;
  title?: string;
  fabric?: string;
  gender?: 'men' | 'women' | 'unisex';
  primaryColor?: string;
  secondaryColor?: string;
  colors?: string[];
}

export interface ParsedAgentDarziSlipState {
  status: 'populated' | 'empty';
  outfitTitle?: string;
  color?: string;
  embroideryFinish?: string;
  colorHexes?: string[];
  fitPreference?: 'Slim' | 'Regular' | 'Relaxed';
  fabricAndQuantity?: string;
  collarOrNeckline?: string;
  damanAndPatti?: string;
  sleevesAndCuffs?: string;
  bottomCut?: string;
  tailorNotes?: string;
  clothCareTip?: string;
  footwearMatch?: string;
  estimatedBudgetPkr?: string;
  gender?: string;
  occasion?: string;
}

export interface ParsedAgentState {
  area?: string;
  gender?: Gender | 'kids';
  genderLabel?: 'Men' | 'Women' | 'Kids' | 'Unisex';
  ageGroup?: AgeGroup;
  ageLabel?: string;
  language?: Language;
  languageLabel?: string;
  skinTone?: SkinToneId;
  skinType?: string;
  budgetTier?: BudgetTierId;
  budgetText?: string;
  occasion?: 'Casual' | 'Wedding' | 'Formal' | 'Party' | 'Festive';
  season?: Season;
  styleSelection?: StyleSelection;
  topicType?: 'outfit' | 'grooming' | 'clarification';
  intent?: 'fashion_outfit' | 'grooming_care' | 'product_info' | 'general';
  runway?: ParsedAgentRunwayState | null;
  darzi_slip?: ParsedAgentDarziSlipState | null;
  studio_actions?: Studio3DAction[];
  hasExplicitSyncLanguage?: boolean;
  hasSyncOptions?: boolean;
}

/**
 * Strips any `[VOICE_INPUT]` prefix so language/profile detection works accurately on spoken text.
 */
export function stripVoiceInputPrefix(text: string): string {
  return String(text || '')
    .replace(/^\s*\[VOICE_INPUT\]\s*/i, '')
    .trim();
}

/**
 * Strips all `<agent_state>...</agent_state>`, `<consult_json>...</consult_json>`, and
 * `<!--SYNC_OPTIONS:{...}-->` blocks (including partial/unclosed trailing blocks during SSE streaming)
 * from any string so raw metadata never appears in chat bubbles or spoken TTS output.
 */
export function stripAgentStateTags(rawText: string | undefined | null): string {
  if (!rawText || typeof rawText !== 'string') return '';
  return rawText
    .replace(/<!--\s*SYNC_OPTIONS\b[\s\S]*?-->/gi, '')
    .replace(/<!--\s*SYNC_OPTIONS\b[\s\S]*$/gi, '')
    .replace(/<!--\s*$/gi, '')
    .replace(/<agent_state\b[^>]*>[\s\S]*?<\/agent_state>/gi, '')
    .replace(/<agent_state\b[^>]*>[\s\S]*$/gi, '')
    .replace(/<\/agent_state>/gi, '')
    .replace(/<consult_json\b[^>]*>[\s\S]*?<\/consult_json>/gi, '')
    .replace(/<consult_json\b[^>]*>[\s\S]*$/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeHex(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const [, r, g, b] = trimmed.split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return undefined;
}

function normalizeHexArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => normalizeHex(item))
    .filter((hex): hex is string => Boolean(hex))
    .slice(0, 5);
}

function normalizeGenderValue(raw: unknown): { gender?: Gender | 'kids'; label?: ParsedAgentState['genderLabel'] } {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || s === 'null' || s === 'auto' || s === 'auto-detect' || s === 'unknown') return {};
  if (/\bkid|child|boy|girl|bach/i.test(s)) return { gender: 'kids', label: 'Kids' };
  if (/\bwomen|woman|female|ladies|larki|ladki\b|خواتین/.test(s)) return { gender: 'women', label: 'Women' };
  if (/\bmen|man|male|gent|larka|ladka\b|مرد/.test(s)) return { gender: 'men', label: 'Men' };
  if (/\bunisex\b|سب کے لیے/.test(s)) return { gender: 'unisex', label: 'Unisex' };
  return {};
}

function normalizeAgeGroupValue(raw: unknown): { ageGroup?: AgeGroup; ageLabel?: string } {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || s === 'null' || s === 'auto' || s === 'auto-detect' || s === 'general' || s === 'unknown') return {};
  const numMatch = s.match(/\b(\d{1,2})\b/);
  if (numMatch) {
    const num = parseInt(numMatch[1], 10);
    if (num >= 10 && num <= 17) return { ageGroup: 'teen', ageLabel: '13–17' };
    if (num >= 18 && num <= 24) return { ageGroup: 'uni', ageLabel: '18–24' };
    if (num >= 25 && num <= 39) return { ageGroup: 'pro', ageLabel: '25–39' };
    if (num >= 40) return { ageGroup: 'mature', ageLabel: '40+' };
  }
  if (/teen|13.?17|10.?17|نوعمر/.test(s)) return { ageGroup: 'teen', ageLabel: '13–17' };
  if (/young(?:\s*adult)?|18.?24|uni|college|student|نوجوان/.test(s)) return { ageGroup: 'uni', ageLabel: '18–24' };
  if (/adult|professional|25.?39|25.?35|office|corporate|بالغ/.test(s)) return { ageGroup: 'pro', ageLabel: '25–39' };
  if (/mature|40\+|senior|elder|بزرگ/.test(s)) return { ageGroup: 'mature', ageLabel: '40+' };
  return {};
}

function normalizeLanguageValue(raw: unknown): { language?: Language; label?: ParsedAgentState['languageLabel'] } {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || s === 'null' || s === 'unknown') return {};
  if (s === 'en_ur' || s.includes('english + urdu') || s.includes('bilingual') || s.includes('دونوں زبانیں')) {
    return { language: 'en_ur', label: 'English + Urdu' };
  }
  if (s === 'punjabi' || s.includes('پنجابی')) return { language: 'punjabi', label: 'Punjabi' };
  if (s === 'sindhi' || s.includes('سنڌي')) return { language: 'sindhi', label: 'Sindhi' };
  if (s === 'pashto' || s.includes('پښتو')) return { language: 'pashto', label: 'Pashto' };
  if (s === 'balochi' || s.includes('بلوچی')) return { language: 'balochi', label: 'Balochi' };
  if (s === 'saraiki' || s.includes('سرائیکی')) return { language: 'saraiki', label: 'Saraiki' };
  if (s === 'hindko' || s.includes('ہندکو')) return { language: 'hindko', label: 'Hindko' };
  if (s === 'kashmiri' || s.includes('کشمیری')) return { language: 'kashmiri', label: 'Kashmiri' };
  if (s === 'brahui' || s.includes('براہوئی')) return { language: 'brahui', label: 'Brahui' };
  if (s === 'shina' || s.includes('شینا')) return { language: 'shina', label: 'Shina' };
  if (s === 'balti' || s.includes('بلتی')) return { language: 'balti', label: 'Balti' };
  if (s === 'roman' || s.includes('roman')) return { language: 'roman', label: 'Roman Urdu' };
  if (s === 'en' || s.includes('english')) return { language: 'en', label: 'English' };
  if (s === 'ur' || s === 'urdu' || s.includes('اردو')) return { language: 'ur', label: 'Urdu' };
  if (s === 'hi' || s.includes('hindi') || s.includes('हिन्दी')) return { language: 'hi', label: 'Hindi' };
  return {};
}

function normalizeSkinToneValue(raw: unknown): SkinToneId | undefined {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || s === 'null' || s === 'auto' || s === 'unknown') return undefined;
  if (s === 'fair_cool' || /\bfair|porcelain|ivory|gora|gori\b|گورا/.test(s)) return 'fair_cool';
  if (s === 'wheatish_medium' || /\bwheatish|gandum|medium\b|گندمی/.test(s)) return 'wheatish_medium';
  if (s === 'warm_olive' || /\bolive|golden|warm\b|ہلکا سانولا/.test(s)) return 'warm_olive';
  if (s === 'deep_dusky' || /\bdeep|dusky|sanwla|dark\b|گہرا سانولا/.test(s)) return 'deep_dusky';
  return undefined;
}

function normalizeOccasionValue(raw: unknown): ParsedAgentState['occasion'] | undefined {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || s === 'null') return undefined;
  if (/wedding|walima|barat|mehndi|nikkah|shadi|shaadi/.test(s)) return 'Wedding';
  if (/festive|eid|jummah/.test(s)) return 'Festive';
  if (/formal|office|corporate|interview/.test(s)) return 'Formal';
  if (/party|dinner|dawat/.test(s)) return 'Party';
  if (/casual|daily|uni|college|everyday/.test(s)) return 'Casual';
  return undefined;
}

function normalizeSeasonValue(raw: unknown): Season | undefined {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || s === 'null' || s === 'auto' || s === 'auto-detect') return undefined;
  if (s === 'summer' || s === 'winter' || s === 'monsoon' || s === 'festive') return s;
  if (/summer|garmi|lawn|hot/.test(s)) return 'summer';
  if (/winter|sardi|khaddar|wool|velvet|cold/.test(s)) return 'winter';
  if (/monsoon|barish|rain|humid/.test(s)) return 'monsoon';
  if (/festive|eid|shadi|wedding|mehndi|walima|barat/.test(s)) return 'festive';
  return undefined;
}

function normalizeStyleValue(raw: unknown): StyleSelection | undefined {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || s === 'null' || s === 'auto' || s === 'auto-detect') return undefined;
  if (s === 'traditional' || s === 'minimalist' || s === 'fusion' || s === 'luxury') {
    return s as StylePreference;
  }
  if (/traditional|eastern|desi|classic\s*eastern|shalwar|kurta\s*pajama|ethnic/.test(s)) {
    return 'traditional';
  }
  if (/fusion|modern|indo.?west|contemporary|smart\s*casual/.test(s)) {
    return 'fusion';
  }
  if (/formal|executive|luxury|office|corporate|tuxedo|suit|couture/.test(s)) {
    return 'luxury';
  }
  if (/casual|daily|minimal|minimalist|everyday|street/.test(s)) {
    return 'minimalist';
  }
  return undefined;
}

function normalizeBudgetTierValue(raw: unknown): BudgetTierId | undefined {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || s === 'null' || s === 'auto' || s === 'auto-detect' || s === 'unknown') return undefined;
  if (s === 'under_5k' || s === '5k_15k' || s === '15k_35k' || s === 'luxury_35k') {
    return s as BudgetTierId;
  }
  if (/above\s*(?:rs\.?|pkr)?\s*35|luxury|35[,\s]*000\+|designer|premium\s*luxury|پینتیس ہزار سے زیادہ/i.test(s)) {
    return 'luxury_35k';
  }
  if (/15[,\s]*000\s*[-–to]+\s*35|پندرہ سے پینتیس ہزار/i.test(s)) return '15k_35k';
  if (/5[,\s]*000\s*[-–to]+\s*15|پانچ سے پندرہ ہزار/i.test(s)) return '5k_15k';
  if (/under\s*(?:rs\.?|pkr)?\s*5|low|affordable|sasta|student|پانچ ہزار سے کم/i.test(s)) {
    return 'under_5k';
  }

  const cleaned = s.replace(/,/g, '');
  const nums = cleaned.match(/\d{3,6}/g)?.map((n) => parseInt(n, 10)).filter((n) => !Number.isNaN(n)) || [];
  if (nums.length > 0) {
    const upper = Math.max(...nums);
    if (upper <= 5000) return 'under_5k';
    if (upper <= 15000) return '5k_15k';
    if (upper <= 35000) return '15k_35k';
    return 'luxury_35k';
  }
  return undefined;
}

function normalizeRawAgentObject(rawObj: any): ParsedAgentState | null {
  if (!rawObj || typeof rawObj !== 'object') return null;

  const ui = rawObj.ui_sync && typeof rawObj.ui_sync === 'object' ? rawObj.ui_sync : rawObj;

  const rawArea = ui.area ?? rawObj.area ?? rawObj.city ?? rawObj.location ?? rawObj.detectedArea;
  const areaStr = typeof rawArea === 'string' ? rawArea.trim() : '';
  const area =
    areaStr && !/^(null|none|auto|unknown|n\/a)$/i.test(areaStr) ? areaStr : undefined;

  const { gender, label: genderLabel } = normalizeGenderValue(
    ui.gender ?? rawObj.gender ?? rawObj.detectedGender ?? rawObj.target_gender
  );
  const { ageGroup, ageLabel } = normalizeAgeGroupValue(
    ui.age_group ?? ui.ageGroup ?? rawObj.age_group ?? rawObj.ageGroup ?? rawObj.detectedAgeGroup ?? rawObj.age
  );
  const { language, label: languageLabel } = normalizeLanguageValue(
    ui.language ?? rawObj.language ?? rawObj.detectedLanguage
  );
  const skinTone = normalizeSkinToneValue(
    ui.skin_tone ?? ui.skinTone ?? rawObj.skin_tone ?? rawObj.skinTone ?? rawObj.detectedSkinTone
  );
  const rawSkinType = ui.skin_type ?? ui.skinType ?? rawObj.skin_type ?? rawObj.skinType ?? rawObj.detectedSkinType;
  const skinType =
    typeof rawSkinType === 'string' &&
    rawSkinType.trim() &&
    !/^(null|unknown|none|auto)$/i.test(rawSkinType.trim())
      ? rawSkinType.trim()
      : undefined;

  const rawBudget = ui.budget ?? rawObj.budget ?? rawObj.budget_pkr ?? rawObj.budgetRange ?? rawObj.estimatedBudgetPkr;
  const budgetText =
    typeof rawBudget === 'string' &&
    rawBudget.trim() &&
    !/^(null|unknown|none|auto)$/i.test(rawBudget.trim())
      ? rawBudget.trim()
      : undefined;
  const budgetTier = normalizeBudgetTierValue(
    ui.budget_tier ?? ui.budgetTier ?? rawObj.budget_tier ?? rawObj.budgetTier ?? rawObj.detectedBudgetTier ?? rawBudget
  );

  const occasion = normalizeOccasionValue(ui.occasion ?? rawObj.occasion ?? rawObj.detectedOccasion);
  const season = normalizeSeasonValue(ui.season ?? rawObj.season ?? rawObj.detectedSeason);
  const styleSelection = normalizeStyleValue(
    ui.style_mood ?? ui.styleMood ?? rawObj.style_mood ?? rawObj.styleMood ?? rawObj.detectedStyleMood ?? rawObj.style ?? rawObj.stylePreference
  );

  const rawTopic = String(ui.topic_type ?? rawObj.topic_type ?? rawObj.topicType ?? '').trim().toLowerCase();
  const topicType: ParsedAgentState['topicType'] =
    rawTopic === 'grooming' || rawTopic === 'clarification' || rawTopic === 'outfit'
      ? (rawTopic as ParsedAgentState['topicType'])
      : undefined;

  const rawIntent = String(rawObj.intent ?? ui.intent ?? '').trim().toLowerCase();
  const intent: ParsedAgentState['intent'] =
    rawIntent === 'fashion_outfit' ||
    rawIntent === 'grooming_care' ||
    rawIntent === 'product_info' ||
    rawIntent === 'general'
      ? (rawIntent as ParsedAgentState['intent'])
      : undefined;

  // Normalize 3D Runway state
  const rawRunway =
    rawObj.runway_3d ?? rawObj.runway ?? rawObj['3d_runway'] ?? rawObj.runway_config ?? rawObj.outfit_3d;
  let runway: ParsedAgentRunwayState | null = null;
  if (rawRunway && typeof rawRunway === 'object') {
    const rwColors = normalizeHexArray(
      rawRunway.colors ?? rawRunway.colorHexes ?? rawRunway.color_hexes ?? (rawRunway.color ? [rawRunway.color] : [])
    );
    const primaryColor =
      normalizeHex(
        rawRunway.primaryColor ??
          rawRunway.primary_color ??
          rawRunway.primary_color_hex ??
          rawRunway.primaryHex ??
          rawRunway.primary_hex ??
          rawRunway.colorHex ??
          rawRunway.color_hex ??
          rawRunway.color
      ) || rwColors[0];
    const secondaryColor =
      normalizeHex(
        rawRunway.secondaryColor ??
          rawRunway.secondary_color ??
          rawRunway.secondary_color_hex ??
          rawRunway.secondaryHex ??
          rawRunway.secondary_hex
      ) || rwColors[1];
    const garment =
      typeof (rawRunway.garment ?? rawRunway.garmentHint ?? rawRunway.garment_type ?? rawRunway.top) === 'string'
        ? String(rawRunway.garment ?? rawRunway.garmentHint ?? rawRunway.garment_type ?? rawRunway.top).trim()
        : undefined;
    const title =
      typeof (rawRunway.title ?? rawRunway.lookTitle ?? rawRunway.look_title ?? rawRunway.name) === 'string'
        ? String(rawRunway.title ?? rawRunway.lookTitle ?? rawRunway.look_title ?? rawRunway.name).trim()
        : undefined;
    const fabric =
      typeof (rawRunway.fabric ?? rawRunway.fabricHint) === 'string'
        ? String(rawRunway.fabric ?? rawRunway.fabricHint).trim()
        : undefined;
    const rwGenderNorm = normalizeGenderValue(rawRunway.gender ?? gender);

    if (garment || title || primaryColor || secondaryColor || rwColors.length > 0 || fabric) {
      runway = {
        garment,
        title,
        fabric,
        gender:
          rwGenderNorm.gender === 'women'
            ? 'women'
            : rwGenderNorm.gender === 'men'
            ? 'men'
            : undefined,
        primaryColor,
        secondaryColor,
        colors: rwColors.length > 0 ? rwColors : [primaryColor, secondaryColor].filter((c): c is string => Boolean(c)),
      };
    }
  }

  // Normalize Darzi Slip state
  const rawSlip = rawObj.darzi_slip ?? rawObj.darziSlip;
  let darzi_slip: ParsedAgentDarziSlipState | null = null;
  if (rawSlip && typeof rawSlip === 'object') {
    const rawStatus = String(rawSlip.status || '').trim().toLowerCase();
    const fitRaw = String(rawSlip.fitPreference ?? rawSlip.fit_preference ?? rawSlip.fit_silhouette ?? '').toLowerCase();
    const fitPreference: 'Slim' | 'Regular' | 'Relaxed' = fitRaw.includes('slim')
      ? 'Slim'
      : fitRaw.includes('relax')
      ? 'Relaxed'
      : 'Regular';

    const status: 'populated' | 'empty' = rawStatus === 'populated' ? 'populated' : 'empty';
    darzi_slip = {
      status,
      outfitTitle:
        rawSlip.outfitTitle ?? rawSlip.outfit_title ?? rawSlip.garment_type ?? rawSlip.title ?? undefined,
      color: rawSlip.color ?? rawSlip.color_name ?? undefined,
      embroideryFinish:
        rawSlip.embroideryFinish ?? rawSlip.embroidery_finish ?? rawSlip.work ?? undefined,
      colorHexes: normalizeHexArray(rawSlip.colorHexes ?? rawSlip.color_hexes ?? rawSlip.colors),
      fitPreference,
      fabricAndQuantity:
        rawSlip.fabricAndQuantity ?? rawSlip.fabric_and_quantity ?? rawSlip.fabric ?? undefined,
      collarOrNeckline: rawSlip.collarOrNeckline ?? rawSlip.collar_or_neckline ?? rawSlip.collar_neck ?? undefined,
      damanAndPatti: rawSlip.damanAndPatti ?? rawSlip.daman_and_patti ?? undefined,
      sleevesAndCuffs: rawSlip.sleevesAndCuffs ?? rawSlip.sleeves_and_cuffs ?? undefined,
      bottomCut: rawSlip.bottomCut ?? rawSlip.bottom_cut ?? rawSlip.length_details ?? undefined,
      tailorNotes: rawSlip.tailorNotes ?? rawSlip.tailor_notes ?? rawSlip.fit_silhouette ?? undefined,
      clothCareTip: rawSlip.clothCareTip ?? rawSlip.cloth_care_tip ?? undefined,
      footwearMatch: rawSlip.footwearMatch ?? rawSlip.footwear_match ?? undefined,
      estimatedBudgetPkr: rawSlip.estimatedBudgetPkr ?? rawSlip.estimated_budget_pkr ?? undefined,
      gender: rawSlip.gender ?? genderLabel ?? undefined,
      occasion: rawSlip.occasion ?? occasion ?? undefined,
    };
  }

  const rawStudioActions = Array.isArray(rawObj.studio_actions ?? rawObj.studioActions)
    ? (rawObj.studio_actions ?? rawObj.studioActions).filter(
        (act: any) => act && typeof act === 'object' && typeof act.type === 'string'
      )
    : undefined;

  return {
    area,
    gender,
    genderLabel,
    ageGroup,
    ageLabel,
    language,
    languageLabel,
    skinTone,
    skinType,
    budgetTier,
    budgetText,
    occasion,
    season,
    styleSelection,
    topicType,
    intent,
    runway,
    darzi_slip,
    ...(rawStudioActions && rawStudioActions.length > 0
      ? { studio_actions: rawStudioActions as Studio3DAction[] }
      : {}),
  };
}

/**
 * Extracts `<!--SYNC_OPTIONS:{...}-->` metadata appended at the end of AI text/stream replies.
 */
export function extractSyncOptionsFromText(rawText: string | undefined | null): ParsedAgentState | null {
  if (!rawText || typeof rawText !== 'string') return null;
  const matches = Array.from(rawText.matchAll(/<!--\s*SYNC_OPTIONS\s*:?\s*(\{[\s\S]*?\})\s*-->/gi));
  if (matches.length === 0) return null;
  const lastMatch = matches[matches.length - 1];
  try {
    const obj = JSON.parse(lastMatch[1]);
    if (!obj || typeof obj !== 'object') return null;
    const mapped = normalizeRawAgentObject({
      language: obj.language,
      gender: obj.gender,
      ageGroup: obj.age ?? obj.ageGroup ?? obj.age_group,
      skinTone: obj.skinTone ?? obj.skin_tone,
      budget: obj.budget ?? obj.budgetTier ?? obj.budget_tier,
      style: obj.style ?? obj.styleMood ?? obj.style_mood,
      season: obj.season,
    });
    if (!mapped) return null;
    return {
      ...mapped,
      hasExplicitSyncLanguage: Boolean(mapped.language),
      hasSyncOptions: true,
    };
  } catch {
    return null;
  }
}

function mergeParsedStates(
  base: ParsedAgentState | null,
  overlay: ParsedAgentState | null
): ParsedAgentState | null {
  if (!base && !overlay) return null;
  if (!base) return overlay;
  if (!overlay) return base;
  return {
    area: overlay.area || base.area,
    gender: overlay.gender || base.gender,
    genderLabel: overlay.genderLabel || base.genderLabel,
    ageGroup: overlay.ageGroup || base.ageGroup,
    ageLabel: overlay.ageLabel || base.ageLabel,
    language: overlay.language || base.language,
    languageLabel: overlay.languageLabel || base.languageLabel,
    skinTone: overlay.skinTone || base.skinTone,
    skinType: overlay.skinType || base.skinType,
    budgetTier: overlay.budgetTier || base.budgetTier,
    budgetText: overlay.budgetText || base.budgetText,
    occasion: overlay.occasion || base.occasion,
    season: overlay.season || base.season,
    styleSelection: overlay.styleSelection || base.styleSelection,
    topicType: overlay.topicType || base.topicType,
    intent: overlay.intent || base.intent,
    runway: overlay.runway ?? base.runway ?? null,
    darzi_slip: overlay.darzi_slip ?? base.darzi_slip ?? null,
    studio_actions:
      overlay.studio_actions?.length
        ? overlay.studio_actions
        : base.studio_actions,
    hasExplicitSyncLanguage: Boolean(overlay.hasExplicitSyncLanguage || base.hasExplicitSyncLanguage),
    hasSyncOptions: Boolean(overlay.hasSyncOptions || base.hasSyncOptions),
  };
}

/**
 * Extracts and strips `<agent_state>{...}</agent_state>` AND `<!--SYNC_OPTIONS:{...}-->` from a raw text reply.
 */
export function extractAndStripAgentState(rawText: string | undefined | null): {
  cleanText: string;
  agentState: ParsedAgentState | null;
} {
  const input = typeof rawText === 'string' ? rawText : '';
  if (!input) return { cleanText: '', agentState: null };

  const match = input.match(/<agent_state\b[^>]*>([\s\S]*?)(?:<\/agent_state>|$)/i);
  let parsedState: ParsedAgentState | null = null;

  if (match && match[1]) {
    let inner = match[1].trim();
    const fence = inner.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence && fence[1]) {
      inner = fence[1].trim();
    }
    const start = inner.indexOf('{');
    const end = inner.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        const jsonObj = JSON.parse(inner.slice(start, end + 1));
        parsedState = normalizeRawAgentObject(jsonObj);
      } catch {
        parsedState = null;
      }
    }
  }

  const syncState = extractSyncOptionsFromText(input);
  const combinedState = mergeParsedStates(parsedState, syncState);

  return {
    cleanText: stripAgentStateTags(input),
    agentState: combinedState,
  };
}

/**
 * Sanitizes an entire `StylingAdvice` object: extracts `<agent_state>` & `<!--SYNC_OPTIONS:...-->` from text fields
 * (or merges `advice.agentState`), and strips all hidden metadata tags from every visible field.
 */
export function parseAndStripStylingAdviceAgentState(advice: StylingAdvice): {
  sanitizedAdvice: StylingAdvice;
  agentState: ParsedAgentState | null;
} {
  const introRes = extractAndStripAgentState(advice.intro);
  const followUpRes = extractAndStripAgentState(advice.followUpQuestion);

  let mergedState: ParsedAgentState | null = null;
  if (advice.agentState && typeof advice.agentState === 'object') {
    mergedState = normalizeRawAgentObject(advice.agentState);
    if ((advice.agentState as any).hasExplicitSyncLanguage) {
      if (mergedState) mergedState.hasExplicitSyncLanguage = true;
    }
    if ((advice.agentState as any).hasSyncOptions) {
      if (mergedState) mergedState.hasSyncOptions = true;
    }
  }
  const inlineState = mergeParsedStates(introRes.agentState, followUpRes.agentState);
  mergedState = mergeParsedStates(mergedState, inlineState);

  // Also synthesize fallback runway state from uiState / curatedOptions / colorHexes if runway missing on outfit replies
  if (mergedState && !mergedState.runway && (advice.curatedOptions?.length || advice.top)) {
    const opt1 = advice.curatedOptions?.[0];
    const hexes = opt1?.colorHexes?.length ? opt1.colorHexes : advice.colorHexes;
    if (hexes?.length || opt1?.title || advice.top) {
      mergedState.runway = {
        title: opt1?.title || advice.specificTopic || advice.top,
        garment: [opt1?.outfitCutAndSilhouette, advice.top, advice.bottom].filter(Boolean).join(' '),
        fabric: opt1?.seasonAndFabric || advice.fabricRecommendation,
        primaryColor: hexes?.[0],
        secondaryColor: hexes?.[1],
        colors: hexes,
        gender:
          mergedState.gender === 'women'
            ? 'women'
            : mergedState.gender === 'men'
            ? 'men'
            : undefined,
      };
    }
  }

  const sanitizedCuratedOptions = Array.isArray(advice.curatedOptions)
    ? advice.curatedOptions.map((opt) => ({
        ...opt,
        title: stripAgentStateTags(opt.title),
        vibeSummary: opt.vibeSummary ? stripAgentStateTags(opt.vibeSummary) : opt.vibeSummary,
        outfitCutAndSilhouette: stripAgentStateTags(opt.outfitCutAndSilhouette),
        darziPrecision: stripAgentStateTags(opt.darziPrecision),
      }))
    : advice.curatedOptions;

  const sanitizedRecommendedItems = Array.isArray(advice.recommendedItems)
    ? advice.recommendedItems.map((item) => ({
        ...item,
        name: stripAgentStateTags(item.name),
        whyItWorks: stripAgentStateTags(item.whyItWorks),
        howToUseOrWear: item.howToUseOrWear ? stripAgentStateTags(item.howToUseOrWear) : item.howToUseOrWear,
      }))
    : advice.recommendedItems;

  const sanitizedAdvice: StylingAdvice = {
    ...advice,
    intro: introRes.cleanText,
    followUpQuestion: followUpRes.cleanText || undefined,
    specificTopic: advice.specificTopic ? stripAgentStateTags(advice.specificTopic) : advice.specificTopic,
    top: advice.top ? stripAgentStateTags(advice.top) : advice.top,
    bottom: advice.bottom ? stripAgentStateTags(advice.bottom) : advice.bottom,
    darziTip: advice.darziTip ? stripAgentStateTags(advice.darziTip) : advice.darziTip,
    curatedOptions: sanitizedCuratedOptions,
    recommendedItems: sanitizedRecommendedItems,
    groomingTips: Array.isArray(advice.groomingTips)
      ? advice.groomingTips.map((g) => stripAgentStateTags(g)).filter(Boolean)
      : advice.groomingTips,
  };

  return {
    sanitizedAdvice,
    agentState: mergedState,
  };
}
