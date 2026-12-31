export type CanonicalGender = 'Men' | 'Women' | 'unknown';
export type GenderSource = 'target' | 'manual' | 'photo' | 'conversation' | 'unknown';

export interface ConversationGenderTurn {
  role?: string;
  sender?: string;
  text?: string;
  content?: string;
}

export interface InferredGenderResult {
  gender: CanonicalGender;
  /** True when gender comes from a 3rd-person phrase ("for my sister") — current turn only, do NOT save */
  isThirdPersonTarget: boolean;
  source: 'target' | 'conversation' | 'unknown';
}

export interface EffectiveGenderResolution {
  gender: CanonicalGender;
  source: GenderSource;
  /** Persist this to user session inferredGender ONLY when non-unknown and not a 3rd-person target */
  shouldPersistInferred: boolean;
}

// 3rd-person target phrases — FEMALE checked BEFORE MALE so "sister/woman" never matches "man"
const THIRD_PERSON_WOMEN_RE =
  /\b(?:for\s+(?:my\s+)?(?:sister|sis|wife|mother|mom|mama|ami|ammi|daughter|beti|girlfriend|gf|aunt|aunty|bhabi|bhabhi|bride|niece|female\s+friend|woman|women|lady)|(?:meri|my)\s+(?:behan|behen|baji|aapi|biwi|wife|ami|ammi|beti|sister|wife|mom|mother|bhabi|bhabhi)\s*(?:ke\s+liye|k\s+liye|ki\s+liye|for)|(?:behan|behen|wife|biwi|ami|ammi|beti|mother|sister|dulhan)\s+(?:ke|k)\s+liye)\b|(?:بہن|بیوی|امی|والدہ|بیٹی|دلہن|خاتون)\s*کے\s*لیے/i;

const THIRD_PERSON_MEN_RE =
  /\b(?:for\s+(?:my\s+)?(?:brother|bro|husband|father|dad|papa|abbu|abba|son|beta|boyfriend|bf|uncle|groom|nephew|male\s+friend|man|men|guy)|(?:mere|my)\s+(?:bhai|shohar|husband|abbu|abba|dad|father|beta|son|brother|dulha)\s*(?:ke\s+liye|k\s+liye|ki\s+liye|for)|(?:bhai|shohar|husband|abbu|abba|beta|father|brother|dulha)\s+(?:ke|k)\s+liye)\b|(?:بھائی|شوہر|ابو|والد|بیٹے|دولہا|مرد)\s*کے\s*لیے/i;

// Female cues (English + Roman Urdu + Urdu) — checked strictly BEFORE male cues
// Note: deliberately avoids bare "mera"/"meri" + noun because Urdu noun gender != speaker gender.
const WOMEN_CUES_RE =
  /\b(?:woman|women|female|girl|girls|lady|ladies|bride|bridal|dulhan|larki|larkiyan|ladki|ladkiyan|lrki|aurat|khawateen|dupatta|dupattas|lehenga|lehnga|sharara|gharara|saree|sari|abaya|hijab|kurti|kurtis|anarkali|maxi|frock|lipstick|makeup|eyeliner|mascara|jhumke|jhumka|jhumkas|churiyan|bangles|heels|chahti|rahti|rahi\s+(?:hoon|hun|hu)|sakti\s+(?:hoon|hun|hu)|gayi\s+(?:hoon|hun|hu)|gai\s+(?:hoon|hun|hu)|lambi\s+(?:hoon|hun|hu)|patli\s+(?:hoon|hun|hu)|moti\s+(?:hoon|hun|hu))\b|کرتی\s*ہوں|رہی\s*ہوں|چاہتی\s*ہوں|سکتی\s*ہوں|گئی\s*ہوں|(?:^|\s)(?:لڑکی|خاتون|خواتین|عورت|دلہن|لہنگا|شرارہ|غرارہ|ساڑھی|عبایا|حجاب|کرتی|دوپٹہ|جھمکے|چوڑیاں)(?=\s|[،۔,.!?]|$)/i;

// Male cues (English + Roman Urdu + Urdu) — strict word boundaries
const MEN_CUES_RE =
  /\b(?:man|men|male|boy|boys|guy|guys|groom|dulha|larka|larke|ladka|ladke|lrka|mard|mardana|beard|darhi|daarhi|daari|dhari|mustache|moustache|moonch|shave|trimmer|sherwani|prince\s*coat|necktie|tie|chahta|rahta|raha\s+(?:hoon|hun|hu)|sakta\s+(?:hoon|hun|hu)|gaya\s+(?:hoon|hun|hu)|lamba\s+(?:hoon|hun|hu)|patla\s+(?:hoon|hun|hu)|mota\s+(?:hoon|hun|hu))\b|کرتا\s*ہوں|رہا\s*ہوں|چاہتا\s*ہوں|سکتا\s*ہوں|گیا\s*ہوں|(?:^|\s)(?:لڑکا|مرد|مردانہ|دولہا|داڑھی|مونچھ|شیروانی|پرنس\s*کوٹ)(?=\s|[،۔,.!?]|$)/i;

export function normalizeCanonicalGender(raw?: string | null): CanonicalGender {
  const val = String(raw || '').trim().toLowerCase();
  if (!val || val === 'auto' || val === 'null' || val === 'undefined' || val === 'unknown' || val === 'unisex') {
    return 'unknown';
  }
  if (val === 'women' || val === 'woman' || val === 'female' || val === 'girl' || val === 'lady') {
    return 'Women';
  }
  if (val === 'men' || val === 'man' || val === 'male' || val === 'boy' || val === 'guy') {
    return 'Men';
  }
  return 'unknown';
}

function detectSingleTurnTargetGender(text: string): CanonicalGender {
  if (!text) return 'unknown';
  // Check female target BEFORE male target
  if (THIRD_PERSON_WOMEN_RE.test(text)) return 'Women';
  if (THIRD_PERSON_MEN_RE.test(text)) return 'Men';
  return 'unknown';
}

function detectSingleTurnOwnGender(text: string): CanonicalGender {
  if (!text) return 'unknown';
  // Check female cues BEFORE male cues so "woman" never matches "man" and "female" never matches "male"
  if (WOMEN_CUES_RE.test(text)) return 'Women';
  if (MEN_CUES_RE.test(text)) return 'Men';
  return 'unknown';
}

/**
 * Pure, zero-API-call conversation gender inference helper.
 * Scans the latest user message first (detecting 3rd-person target phrases for this turn only),
 * then falls back across earlier user messages in conversation history.
 */
export function inferGenderFromConversation(
  latestUserMessage: string,
  history: ConversationGenderTurn[] = []
): InferredGenderResult {
  const latest = String(latestUserMessage || '').trim();

  // 1. Check 3rd-person target phrases in the CURRENT message first (current turn only — never persist)
  const targetGender = detectSingleTurnTargetGender(latest);
  if (targetGender !== 'unknown') {
    return {
      gender: targetGender,
      isThirdPersonTarget: true,
      source: 'target',
    };
  }

  // 2. Check own gender cues in the latest user message
  const latestOwn = detectSingleTurnOwnGender(latest);
  if (latestOwn !== 'unknown') {
    return {
      gender: latestOwn,
      isThirdPersonTarget: false,
      source: 'conversation',
    };
  }

  // 3. Fall back across earlier user messages in reverse chronological order (ignore 3rd-person target turns)
  if (Array.isArray(history)) {
    for (let i = history.length - 1; i >= 0; i--) {
      const turn = history[i];
      const role = String(turn?.role || turn?.sender || '').toLowerCase();
      if (role !== 'user') continue;
      const turnText = String(turn?.text || turn?.content || '').trim();
      if (!turnText) continue;
      if (detectSingleTurnTargetGender(turnText) !== 'unknown') {
        continue; // don't treat past "for my sister" as the user's own gender
      }
      const histGender = detectSingleTurnOwnGender(turnText);
      if (histGender !== 'unknown') {
        return {
          gender: histGender,
          isThirdPersonTarget: false,
          source: 'conversation',
        };
      }
    }
  }

  return {
    gender: 'unknown',
    isThirdPersonTarget: false,
    source: 'unknown',
  };
}

/**
 * Exact priority order:
 * 1) Explicit target gender in current message (this turn only)
 * 2) manualGender (if user explicitly selected it — NEVER auto-overwrite)
 * 3) photoMemoryGender (if a person photo was analyzed)
 * 4) inferredGender from conversation history or current message
 */
export function resolveEffectiveGenderWithSource(params: {
  latestUserMessage: string;
  history?: ConversationGenderTurn[];
  manualGender?: string | null;
  photoMemoryGender?: string | null;
  storedInferredGender?: string | null;
}): EffectiveGenderResolution {
  const convResult = inferGenderFromConversation(
    params.latestUserMessage,
    params.history || []
  );

  // 1. Explicit 3rd-person target in current message (this turn only)
  if (convResult.isThirdPersonTarget && convResult.gender !== 'unknown') {
    return {
      gender: convResult.gender,
      source: 'target',
      shouldPersistInferred: false,
    };
  }

  // 2. Manual user selection (ALWAYS wins over photo & conversation)
  const manual = normalizeCanonicalGender(params.manualGender);
  if (manual !== 'unknown') {
    return {
      gender: manual,
      source: 'manual',
      shouldPersistInferred: convResult.gender !== 'unknown',
    };
  }

  // 3. Analyzed person photo memory
  const photo = normalizeCanonicalGender(params.photoMemoryGender);
  if (photo !== 'unknown') {
    return {
      gender: photo,
      source: 'photo',
      shouldPersistInferred: false,
    };
  }

  // 4. Inferred from current/earlier conversation or persisted session inferredGender
  if (convResult.gender !== 'unknown') {
    return {
      gender: convResult.gender,
      source: 'conversation',
      shouldPersistInferred: true,
    };
  }
  const stored = normalizeCanonicalGender(params.storedInferredGender);
  if (stored !== 'unknown') {
    return {
      gender: stored,
      source: 'conversation',
      shouldPersistInferred: false,
    };
  }

  return {
    gender: 'unknown',
    source: 'unknown',
    shouldPersistInferred: false,
  };
}
