import { Language } from '../types';

export type VoiceGender = 'female' | 'male';

let currentSpeechSessionId = 0;
let activeKeepAliveTimer: number | null = null;
let activePauseTimer: number | null = null;
let activeUtteranceRef: SpeechSynthesisUtterance | null = null;
let activeHtmlAudioRef: HTMLAudioElement | null = null;
let activeStopListener: (() => void) | null = null;

// Global Voice Gender state synchronized across Live Voice and every Listen button
let currentVoiceGender: VoiceGender = 'female';
try {
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem('personagroom_voice_gender');
    if (saved === 'male' || saved === 'female') {
      currentVoiceGender = saved;
    }
  }
} catch {}

const voiceGenderListeners = new Set<(gender: VoiceGender) => void>();

export function getSelectedVoiceGender(): VoiceGender {
  return currentVoiceGender;
}

export function setSelectedVoiceGender(gender: VoiceGender) {
  currentVoiceGender = gender;
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem('personagroom_voice_gender', gender);
    }
  } catch {}
  voiceGenderListeners.forEach((fn) => {
    try {
      fn(gender);
    } catch {}
  });
}

export function subscribeVoiceGender(fn: (gender: VoiceGender) => void): () => void {
  voiceGenderListeners.add(fn);
  return () => {
    voiceGenderListeners.delete(fn);
  };
}

/**
 * Clean markdown, symbols, emojis, technical headings, bracketed translations,
 * and raw numeric/currency shorthand into warm, natural spoken Pakistani phrasing.
 */
export function cleanTextForSpeech(rawText: string): string {
  if (!rawText) return '';
  return rawText
    // Remove hidden SYNC_OPTIONS, <agent_state>, and <consult_json> metadata tags if present
    .replace(/<!--\s*SYNC_OPTIONS\b[\s\S]*?(?:-->|$)/gi, ' ')
    .replace(/<agent_state\b[^>]*>[\s\S]*?(?:<\/agent_state>|$)/gi, ' ')
    .replace(/<consult_json\b[^>]*>[\s\S]*?(?:<\/consult_json>|$)/gi, ' ')
    // Replace markdown links [label](url) with just label
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Remove raw URLs so TTS never reads "https colon slash slash..."
    .replace(/https?:\/\/\S+/gi, ' ')
    // Remove code fences and inline backticks
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    // Remove markdown headings, bold/italic markers, bullet prefixes
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/^\s*[-*•]+\s+/gm, '')
    // Strip technical section headers
    .replace(
      /\b(?:Cut & Fit|Weather & Fabric|Colors for Your Skin|Footwear & Socks Rule|Accessories & Hardware|Hair Styling & Texture|Beard \/ Facial Grooming & Skincare|Signature Fragrance \/ Attar|Posture & Etiquette|Darzi Precision & Smart Shopping|Estimated Cost)\s*:\s*/gi,
      ''
    )
    .replace(/[*_~#>|[\]{}]/g, ' ')
    // Strip emojis & decorative pictographs
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{200D}]/gu, ' ')
    // Convert Pakistani currency & ranges into natural spoken phrasing
    .replace(/\b(?:PKR|Rs\.?)\s*(\d[\d,]*)\s*[–—-]\s*(\d[\d,]*)/gi, '$1 se $2 rupay')
    .replace(/\b(?:PKR|Rs\.?)\s*(\d[\d,]*)/gi, '$1 rupay')
    .replace(/\bPKR\b/gi, 'rupay')
    .replace(/\bRs\.?(?=\s|$)/gi, 'rupay')
    .replace(/(\d+)\s*°\s*[CF]/gi, '$1 degree')
    .replace(/°\s*[CF]?/gi, ' degree')
    .replace(/(\d[\d,]*)\s*[–—-]\s*(\d[\d,]*)/g, '$1 se $2')
    .replace(/\s*&\s*/g, ' aur ')
    // Turn line breaks into natural sentence pauses
    .replace(/\r?\n+/g, '. ')
    // Collapse parentheses cleanly
    .replace(/[()]/g, ' ')
    // Collapse multiple spaces / repeated dots
    .replace(/\.\s*\./g, '.')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripMarkdownForSpeech(rawText: string): string {
  return cleanTextForSpeech(rawText);
}

/**
 * Converts Roman Urdu / Punjabi / Saraiki phrases into natural phonetic Urdu script
 * for the voice engine so words sound like an authentic Pakistani person speaking, never a robotic English machine.
 */
const PHONETIC_MAP: [RegExp, string][] = [
  [/\bassalam[-\s]?o[-\s]?alaikum\b|\bassalam\s+alaikum\b/gi, 'السلام علیکم'],
  [/\bwalaikum[-\s]?assalam\b|\bwalaikum\s+salam\b/gi, 'وعلیکم السلام'],
  [/\bji\s+bilkul\b/gi, 'جی بالکل'],
  [/\bji\s+haan?\b/gi, 'جی ہاں'],
  [/\bshukriya\b|\bshukria\b/gi, 'شکریہ'],
  [/\bzaroor\b|\bzarur\b/gi, 'ضرور'],
  [/\bkhush\s*aamdeed\b|\bkhushamdeed\b/gi, 'خوش آمدید'],
  [/\bji\s*aayan\s*nu\b/gi, 'جی آیاں نوں'],
  [/\bkurta\s+shalwar\b|\bshalwar\s+kameez\b/gi, 'کرتا شلوار'],
  [/\bkurta\b/gi, 'کرتا'],
  [/\bshalwar\b|\bsalwar\b/gi, 'شلوار'],
  [/\bkameez\b|\bqameez\b/gi, 'قمیض'],
  [/\bpeshawari\s+chappal\b/gi, 'پشاوری چپل'],
  [/\bpeshawari\b/gi, 'پشاوری'],
  [/\bchappal\b/gi, 'چپل'],
  [/\bkhussa\b/gi, 'کھسہ'],
  [/\bdarzi\b/gi, 'درزی'],
  [/\bsilai\b/gi, 'سلائی'],
  [/\bparchi\b/gi, 'پرچی'],
  [/\blambai\b/gi, 'لمبائی'],
  [/\bkandha\b/gi, 'کاندھا'],
  [/\bchhati\b/gi, 'چھاتی'],
  [/\bbazu\b/gi, 'بازو'],
  [/\bghera\b/gi, 'گھیرا'],
  [/\bpaincha\b/gi, 'پانچہ'],
  [/\bnaap\b/gi, 'ناپ'],
  [/\bkapray\b|\bkapre\b/gi, 'کپڑے'],
  [/\bkapra\b/gi, 'کپڑا'],
  [/\bwastecoat\b|\bwaistcoat\b/gi, 'واسکوٹ'],
  [/\bsherwani\b/gi, 'شیروانی'],
  [/\bdupatta\b/gi, 'دوپٹہ'],
  [/\blehenga\b|\blehnga\b/gi, 'لہنگا'],
  [/\bgharara\b/gi, 'غرارہ'],
  [/\banarkali\b/gi, 'انارکلی'],
  [/\bmehendi\b|\bmehndi\b/gi, 'مہندی'],
  [/\bbaraat\b|\bbarat\b/gi, 'بارات'],
  [/\bwalima\b|\bvalima\b/gi, 'ولیمہ'],
  [/\bnikkah\b|\bnikah\b/gi, 'نکاح'],
  [/\bshaadi\b|\bshadi\b/gi, 'شادی'],
  [/\beid\b/gi, 'عید'],
  [/\blahore\b/gi, 'لاہور'],
  [/\bkarachi\b/gi, 'کراچی'],
  [/\bislamabad\b/gi, 'اسلام آباد'],
  [/\brawalpindi\b/gi, 'راولپنڈی'],
  [/\bfaisalabad\b/gi, 'فیصل آباد'],
  [/\bmultan\b/gi, 'ملتان'],
  [/\bpeshawar\b/gi, 'پشاور'],
  [/\bquetta\b/gi, 'کوئٹہ'],
  [/\bapka\b|\baap\s*ka\b/gi, 'آپ کا'],
  [/\bapki\b|\baap\s*ki\b/gi, 'آپ کی'],
  [/\bapke\b|\baap\s*ke\b/gi, 'آپ کے'],
  [/\baap\b/gi, 'آپ'],
  [/\bhum\b/gi, 'ہم'],
  [/\bmera\b/gi, 'میرا'],
  [/\bmeri\b/gi, 'میری'],
  [/\bmere\b/gi, 'میرے'],
  [/\bbohat\b|\bbuhat\b|\bboht\b/gi, 'بہت'],
  [/\bachha\b|\bacha\b/gi, 'اچھا'],
  [/\bachhi\b|\bachi\b/gi, 'اچھی'],
  [/\bachhe\b|\bache\b/gi, 'اچھے'],
  [/\bbehtareen\b/gi, 'بہترین'],
  [/\bkhoobsurat\b|\bkhubsurat\b/gi, 'خوبصورت'],
  [/\bshandar\b/gi, 'شاندار'],
  [/\bmashwara\b/gi, 'مشورہ'],
  [/\btips\b/gi, 'ٹپس'],
  [/\brupay\b|\brupees\b|\brs\.?\b/gi, 'روپے'],
  [/\bbudget\b/gi, 'بجٹ'],
  [/\bhain\b/gi, 'ہیں'],
  [/\bhai\b/gi, 'ہے'],
  [/\btha\b/gi, 'تھا'],
  [/\bthi\b/gi, 'تھی'],
  [/\bthay\b|\bthe\b/gi, 'تھے'],
  [/\bkarein\b|\bkaren\b/gi, 'کریں'],
  [/\bbatayein\b|\bbataye\b|\bbatao\b/gi, 'بتائیں'],
  [/\bpehnein\b|\bpehno\b/gi, 'پہنیں'],
  [/\bpasand\b/gi, 'پسند'],
  [/\bchehra\b/gi, 'چہرا'],
  [/\bbaal\b/gi, 'بال'],
  [/\bdarhi\b|\bdaari\b/gi, 'داڑھی'],
  [/\bgarmi\b/gi, 'گرمی'],
  [/\bsardi\b/gi, 'سردی'],
  [/\bmausam\b/gi, 'موسم'],
  [/\bgora\b/gi, 'گورا'],
  [/\bgori\b/gi, 'گوری'],
  [/\bsanwla\b|\bsaanwla\b/gi, 'سانولا'],
  [/\bwheatish\b/gi, 'گندمی'],
  [/\brang\b/gi, 'رنگ'],
  [/\bchahiye\b/gi, 'چاہیے'],
  [/\btussi\b|\btusi\b/gi, 'تسی'],
  [/\bdasso\b/gi, 'دسو'],
  [/\bchanga\b/gi, 'چنگا'],
  [/\bsohna\b/gi, 'سوہنا'],
  [/\bwadhiya\b/gi, 'ودھیا'],
];

export function convertRomanUrduToPhoneticUrdu(text: string): string {
  if (!text) return '';
  // If the text is already primarily Arabic/Urdu script, return as-is
  if (/[\u0600-\u06FF]/.test(text) && !/[a-zA-Z]{4,}/.test(text)) {
    return text;
  }
  let converted = text;
  for (const [pattern, replacement] of PHONETIC_MAP) {
    converted = converted.replace(pattern, replacement);
  }
  return converted;
}

export function splitIntoSpeechChunks(rawText: string, maxChunkLen = 160): string[] {
  const clean = cleanTextForSpeech(rawText);
  if (!clean) return [];

  // Split by sentence boundaries (supports English & Urdu full-stop '۔')
  const rawSentences = clean
    .split(/(?<=[.!?۔])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];

  for (const sentence of rawSentences) {
    if (sentence.length <= maxChunkLen) {
      chunks.push(sentence);
      continue;
    }

    // Break very long sentences at commas/semicolons/dashes, then word boundaries
    const clauses = sentence
      .split(/(?<=[,;:\u2014\u2013-])\s+/)
      .map((c) => c.trim())
      .filter(Boolean);

    let buffer = '';
    for (const clause of clauses) {
      if (clause.length > maxChunkLen) {
        if (buffer) {
          chunks.push(buffer);
          buffer = '';
        }
        const words = clause.split(/\s+/);
        let wordBuf = '';
        for (const w of words) {
          const next = wordBuf ? `${wordBuf} ${w}` : w;
          if (next.length > maxChunkLen && wordBuf) {
            chunks.push(wordBuf);
            wordBuf = w;
          } else {
            wordBuf = next;
          }
        }
        if (wordBuf) {
          chunks.push(wordBuf);
        }
      } else {
        const candidate = buffer ? `${buffer} ${clause}` : clause;
        if (candidate.length > maxChunkLen && buffer) {
          chunks.push(buffer);
          buffer = clause;
        } else {
          buffer = candidate;
        }
      }
    }
    if (buffer) {
      chunks.push(buffer);
    }
  }

  return chunks.filter((c) => c.length > 0);
}

function clearSpeechKeepAlive() {
  if (activeKeepAliveTimer !== null) {
    window.clearInterval(activeKeepAliveTimer);
    activeKeepAliveTimer = null;
  }
}

function clearSpeechPauseTimer() {
  if (activePauseTimer !== null) {
    window.clearTimeout(activePauseTimer);
    activePauseTimer = null;
  }
}

export function registerActiveAudioElement(audio: HTMLAudioElement | null) {
  if (activeHtmlAudioRef && activeHtmlAudioRef !== audio) {
    try {
      activeHtmlAudioRef.pause();
      activeHtmlAudioRef.currentTime = 0;
    } catch {}
  }
  activeHtmlAudioRef = audio;
}

export function stopAllSpeech() {
  currentSpeechSessionId += 1;
  clearSpeechKeepAlive();
  clearSpeechPauseTimer();
  activeUtteranceRef = null;

  if (activeHtmlAudioRef) {
    try {
      activeHtmlAudioRef.onended = null;
      activeHtmlAudioRef.onerror = null;
      activeHtmlAudioRef.pause();
      activeHtmlAudioRef.currentTime = 0;
    } catch {}
    activeHtmlAudioRef = null;
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {}
  }

  if (activeStopListener) {
    const listener = activeStopListener;
    activeStopListener = null;
    try {
      listener();
    } catch {}
  }
}

export const stopNaturalAudio = stopAllSpeech;

function waitForVoicesLoaded(timeoutMs = 400): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve([]);
      return;
    }
    const existing = window.speechSynthesis.getVoices();
    if (existing && existing.length > 0) {
      resolve(existing);
      return;
    }

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      try {
        window.speechSynthesis.removeEventListener('voiceschanged', handleVoicesChanged);
      } catch {}
      resolve(window.speechSynthesis.getVoices() || []);
    };

    const handleVoicesChanged = () => finish();
    try {
      window.speechSynthesis.addEventListener('voiceschanged', handleVoicesChanged);
    } catch {}

    window.setTimeout(finish, timeoutMs);
  });
}

function isArabicScriptLanguage(language: Language, sampleText: string): boolean {
  if (/[\u0600-\u06FF]/.test(sampleText)) return true;
  return (
    language === 'ur' ||
    language === 'punjabi' ||
    language === 'sindhi' ||
    language === 'pashto' ||
    language === 'balochi' ||
    language === 'saraiki' ||
    language === 'hindko' ||
    language === 'kashmiri' ||
    language === 'brahui' ||
    language === 'shina' ||
    language === 'balti'
  );
}

function hasInstalledUrduOrHindiVoice(voices: SpeechSynthesisVoice[]): boolean {
  return voices.some((v) => /^(ur|hi)/i.test((v.lang || '').trim()));
}

/**
 * Filter out robotic legacy SAPI voices (David, Zira, Mark, Ravi desktop, Heera desktop, Hazel).
 */
function isRoboticBlacklistedVoice(voice: SpeechSynthesisVoice): boolean {
  const name = voice.name.toLowerCase();
  // Strictly blacklist legacy robotic Windows desktop voices
  if (/\b(desktop|sapi)\b/i.test(name)) return true;
  if (/^(microsoft\s+)?(david|zira|mark|hazel|heera|ravi)\b/i.test(name)) {
    // Only allow if explicitly marked as "Online (Natural)" or "Neural"
    return !/\b(natural|neural|online)\b/i.test(name);
  }
  return false;
}

/**
 * Select natural voice matching language and selected voice gender
 */
function selectNaturalVoice(
  voices: SpeechSynthesisVoice[],
  language: Language,
  sampleText: string,
  voiceGender: VoiceGender
): { voice: SpeechSynthesisVoice | undefined; langTag: string } {
  const safeVoices = voices.filter((v) => !isRoboticBlacklistedVoice(v));
  const hasArabicUrduScript = /[\u0600-\u06FF]/.test(sampleText);
  const isUrduScriptLang = isArabicScriptLanguage(language, sampleText);
  const isRomanUrduOrMixed = language === 'roman' || language === 'en_ur';
  const isMale = voiceGender === 'male';

  const naturalRx = /natural|neural|online|google/i;

  if (isUrduScriptLang || isRomanUrduOrMixed || language === 'hi') {
    // Urdu / Roman Urdu / Punjabi / Regional priority matching
    if (isMale) {
      const picked =
        safeVoices.find((v) => /ur-pk/i.test(v.lang) && /asad/i.test(v.name)) ||
        safeVoices.find((v) => /ur/i.test(v.lang) && /male|asad/i.test(v.name)) ||
        safeVoices.find((v) => /hi-in/i.test(v.lang) && /madhur|prabhat/i.test(v.name)) ||
        safeVoices.find((v) => /hi/i.test(v.lang) && /male/i.test(v.name)) ||
        safeVoices.find((v) => /ur/i.test(v.lang) && naturalRx.test(v.name)) ||
        safeVoices.find((v) => /hi/i.test(v.lang) && naturalRx.test(v.name)) ||
        safeVoices.find((v) => /en-in/i.test(v.lang) && /male|ravi/i.test(v.name)) ||
        safeVoices.find((v) => /en-in/i.test(v.lang) && naturalRx.test(v.name)) ||
        safeVoices.find((v) => /ur/i.test(v.lang)) ||
        safeVoices.find((v) => /hi/i.test(v.lang));

      return {
        voice: picked,
        langTag: picked?.lang || (hasArabicUrduScript || isUrduScriptLang ? 'ur-PK' : 'hi-IN'),
      };
    } else {
      // Female
      const picked =
        safeVoices.find((v) => /ur-pk/i.test(v.lang) && /uzma/i.test(v.name)) ||
        safeVoices.find((v) => /ur/i.test(v.lang) && /female|uzma/i.test(v.name)) ||
        safeVoices.find((v) => /hi-in/i.test(v.lang) && /swara/i.test(v.name)) ||
        safeVoices.find((v) => /hi/i.test(v.lang) && /female/i.test(v.name)) ||
        safeVoices.find((v) => /en-in/i.test(v.lang) && /neerja/i.test(v.name)) ||
        safeVoices.find((v) => /ur/i.test(v.lang) && naturalRx.test(v.name)) ||
        safeVoices.find((v) => /hi/i.test(v.lang) && naturalRx.test(v.name)) ||
        safeVoices.find((v) => /en-in/i.test(v.lang) && naturalRx.test(v.name)) ||
        safeVoices.find((v) => /ur/i.test(v.lang)) ||
        safeVoices.find((v) => /hi/i.test(v.lang));

      return {
        voice: picked,
        langTag: picked?.lang || (hasArabicUrduScript || isUrduScriptLang ? 'ur-PK' : 'hi-IN'),
      };
    }
  }

  // English natural voice matching
  if (isMale) {
    const picked =
      safeVoices.find((v) => /^en/i.test(v.lang) && /guy|ryan/i.test(v.name)) ||
      safeVoices.find((v) => /^en/i.test(v.lang) && /male/i.test(v.name) && naturalRx.test(v.name)) ||
      safeVoices.find((v) => /^en-gb/i.test(v.lang) && naturalRx.test(v.name)) ||
      safeVoices.find((v) => /^en/i.test(v.lang) && naturalRx.test(v.name)) ||
      safeVoices.find((v) => /^en/i.test(v.lang));

    return {
      voice: picked,
      langTag: picked?.lang || 'en-US',
    };
  } else {
    // Female English
    const picked =
      safeVoices.find((v) => /^en/i.test(v.lang) && /jenny|aria/i.test(v.name)) ||
      safeVoices.find((v) => /^en/i.test(v.lang) && /female/i.test(v.name) && naturalRx.test(v.name)) ||
      safeVoices.find((v) => /^en-gb/i.test(v.lang) && /female/i.test(v.name)) ||
      safeVoices.find((v) => /^en/i.test(v.lang) && naturalRx.test(v.name)) ||
      safeVoices.find((v) => /^en/i.test(v.lang));

    return {
      voice: picked,
      langTag: picked?.lang || 'en-US',
    };
  }
}

function buildFallbackTtsUrls(chunk: string, isUrduScript: boolean, language: Language): string[] {
  const tl = isUrduScript ? 'ur' : language === 'hi' ? 'hi' : 'en';
  const encoded = encodeURIComponent(chunk.slice(0, 180));
  const urls = [
    `/api/agent/tts-audio?tl=${encodeURIComponent(tl)}&q=${encoded}`,
    `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${tl}&q=${encoded}`,
  ];
  if (!isUrduScript) {
    urls.push(`https://api.streamelements.com/kappa/v2/speech?voice=Aditi&text=${encoded}`);
  }
  return urls;
}

function playFallbackAudioChunks(
  chunks: string[],
  sessionId: number,
  options: SpeakOptions,
  isUrduScript: boolean
) {
  let chunkIdx = 0;

  const playNextChunk = () => {
    if (sessionId !== currentSpeechSessionId) return;

    if (chunkIdx >= chunks.length) {
      clearSpeechKeepAlive();
      clearSpeechPauseTimer();
      registerActiveAudioElement(null);
      if (activeStopListener === options.onForceStopped) {
        activeStopListener = null;
      }
      options.onEnd?.();
      return;
    }

    const chunk = chunks[chunkIdx];
    const candidateUrls = buildFallbackTtsUrls(chunk, isUrduScript, options.language);
    let urlIdx = 0;

    const tryCurrentUrl = () => {
      if (sessionId !== currentSpeechSessionId) return;
      if (urlIdx >= candidateUrls.length) {
        if (chunkIdx + 1 < chunks.length) {
          chunkIdx += 1;
          clearSpeechPauseTimer();
          activePauseTimer = window.setTimeout(() => {
            activePauseTimer = null;
            playNextChunk();
          }, 180);
        } else {
          registerActiveAudioElement(null);
          if (activeStopListener === options.onForceStopped) {
            activeStopListener = null;
          }
          options.onError?.();
        }
        return;
      }

      const audio = new Audio(candidateUrls[urlIdx]);
      audio.playbackRate = Math.min(1.05, Math.max(0.85, options.rate ?? 0.95));
      registerActiveAudioElement(audio);

      audio.onended = () => {
        if (sessionId !== currentSpeechSessionId) return;
        chunkIdx += 1;
        if (chunkIdx < chunks.length) {
          clearSpeechPauseTimer();
          activePauseTimer = window.setTimeout(() => {
            activePauseTimer = null;
            playNextChunk();
          }, 180);
        } else {
          playNextChunk();
        }
      };

      audio.onerror = () => {
        if (sessionId !== currentSpeechSessionId) return;
        urlIdx += 1;
        tryCurrentUrl();
      };

      audio.play().catch(() => {
        if (sessionId !== currentSpeechSessionId) return;
        urlIdx += 1;
        tryCurrentUrl();
      });
    };

    tryCurrentUrl();
  };

  playNextChunk();
}

/**
 * Tier 2: Seamless Neural Browser Fallback
 */
function playBrowserNeuralFallback(
  rawText: string,
  sessionId: number,
  options: SpeakOptions,
  voiceGender: VoiceGender
) {
  const isUrduScript = isArabicScriptLanguage(options.language, rawText);
  // Prepare phonetic text for speech engine
  const phoneticText =
    options.language === 'roman' || options.language === 'en_ur' || options.language === 'punjabi' || options.language === 'saraiki'
      ? convertRomanUrduToPhoneticUrdu(rawText)
      : rawText;

  const chunks = splitIntoSpeechChunks(phoneticText, 160);
  if (chunks.length === 0) {
    options.onEnd?.();
    return;
  }

  const hasSpeechApi = typeof window !== 'undefined' && 'speechSynthesis' in window;
  if (!hasSpeechApi) {
    playFallbackAudioChunks(chunks, sessionId, options, isUrduScript);
    return;
  }

  // Keep-alive timer prevents Chrome's ~15-second speechSynthesis hang
  clearSpeechKeepAlive();
  activeKeepAliveTimer = window.setInterval(() => {
    if (sessionId !== currentSpeechSessionId) {
      clearSpeechKeepAlive();
      return;
    }
    try {
      if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    } catch {}
  }, 5000);

  void waitForVoicesLoaded(380).then((voices) => {
    if (sessionId !== currentSpeechSessionId) return;

    if ((isUrduScript || options.language === 'hi') && !hasInstalledUrduOrHindiVoice(voices)) {
      clearSpeechKeepAlive();
      playFallbackAudioChunks(chunks, sessionId, options, isUrduScript);
      return;
    }

    const { voice: preferredVoice, langTag } = selectNaturalVoice(voices, options.language, phoneticText, voiceGender);
    let chunkIdx = 0;

    const speakNext = () => {
      if (sessionId !== currentSpeechSessionId) return;

      if (chunkIdx >= chunks.length) {
        clearSpeechKeepAlive();
        clearSpeechPauseTimer();
        activeUtteranceRef = null;
        if (activeStopListener === options.onForceStopped) {
          activeStopListener = null;
        }
        options.onEnd?.();
        return;
      }

      const textChunk = chunks[chunkIdx];
      const utterance = new SpeechSynthesisUtterance(textChunk);
      if (preferredVoice) {
        utterance.voice = preferredVoice;
      }
      utterance.lang = langTag;
      utterance.rate = options.rate ?? 0.95;
      utterance.pitch = options.pitch ?? 1.0;
      utterance.volume = 1.0;

      activeUtteranceRef = utterance;

      utterance.onend = () => {
        if (sessionId !== currentSpeechSessionId) return;
        chunkIdx += 1;
        if (chunkIdx < chunks.length) {
          // Subtle breathing pause between sentences
          clearSpeechPauseTimer();
          activePauseTimer = window.setTimeout(() => {
            activePauseTimer = null;
            speakNext();
          }, 180);
        } else {
          speakNext();
        }
      };

      utterance.onerror = (ev: SpeechSynthesisErrorEvent) => {
        if (sessionId !== currentSpeechSessionId) return;
        const reason = ev?.error || '';
        if (reason === 'canceled' || reason === 'interrupted') {
          return;
        }
        if (chunkIdx === 0) {
          clearSpeechKeepAlive();
          clearSpeechPauseTimer();
          activeUtteranceRef = null;
          playFallbackAudioChunks(chunks, sessionId, options, isUrduScript);
          return;
        }
        if (chunkIdx + 1 < chunks.length) {
          chunkIdx += 1;
          clearSpeechPauseTimer();
          activePauseTimer = window.setTimeout(() => {
            activePauseTimer = null;
            speakNext();
          }, 180);
        } else {
          clearSpeechKeepAlive();
          clearSpeechPauseTimer();
          activeUtteranceRef = null;
          if (activeStopListener === options.onForceStopped) {
            activeStopListener = null;
          }
          options.onError?.();
        }
      };

      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        clearSpeechKeepAlive();
        clearSpeechPauseTimer();
        activeUtteranceRef = null;
        playFallbackAudioChunks(chunks, sessionId, options, isUrduScript);
      }
    };

    speakNext();
  });
}

export interface SpeakOptions {
  language: Language;
  voiceGender?: VoiceGender;
  audioUrl?: string; // Pre-generated native audio if already provided by turn
  rate?: number; // default 0.95
  pitch?: number; // default 1.0
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
  onForceStopped?: () => void;
}

/**
 * One Single Unified Voice Engine (speakNaturalAudio) Shared Everywhere:
 * - Tier 1: Gemini Native Human Audio First (gemini-2.5-flash-preview-tts with Puck/Aoede)
 * - Tier 2: Seamless Neural Browser Fallback (zero error popups) with authentic local accent
 */
export async function speakNaturalAudio(
  rawText: string,
  options: SpeakOptions
): Promise<boolean> {
  if (typeof window === 'undefined') {
    options.onError?.();
    return false;
  }

  // Cancel prior speech immediately to ensure zero overlapping voices
  stopAllSpeech();

  const cleaned = cleanTextForSpeech(rawText);
  if (!cleaned) {
    options.onEnd?.();
    return false;
  }

  const sessionId = currentSpeechSessionId;
  activeStopListener = options.onForceStopped || null;
  options.onStart?.();

  const selectedGender = options.voiceGender || getSelectedVoiceGender();

  // Helper to play a pre-generated or fetched native audio URL
  const playNativeAudioUrl = (url: string): Promise<boolean> => {
    return new Promise((resolve) => {
      if (sessionId !== currentSpeechSessionId) {
        resolve(false);
        return;
      }
      const audio = new Audio(url);
      audio.playbackRate = options.rate ?? 0.95;
      registerActiveAudioElement(audio);

      audio.onended = () => {
        if (sessionId !== currentSpeechSessionId) return;
        registerActiveAudioElement(null);
        if (activeStopListener === options.onForceStopped) {
          activeStopListener = null;
        }
        options.onEnd?.();
        resolve(true);
      };

      audio.onerror = () => {
        if (sessionId !== currentSpeechSessionId) return;
        registerActiveAudioElement(null);
        resolve(false);
      };

      audio.play().catch(() => {
        if (sessionId !== currentSpeechSessionId) return;
        registerActiveAudioElement(null);
        resolve(false);
      });
    });
  };

  // Tier 1A: If pre-generated native audio was already provided by the server
  if (options.audioUrl && options.audioUrl.startsWith('data:audio/')) {
    const played = await playNativeAudioUrl(options.audioUrl);
    if (played || sessionId !== currentSpeechSessionId) return true;
  }

  // Tier 1B: Fetch native human audio from Gemini TTS (/api/agent/tts)
  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 4500);

    const res = await fetch('/api/agent/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: cleaned.slice(0, 750),
        language: options.language,
        voiceGender: selectedGender,
      }),
      signal: controller.signal,
    }).catch(() => null);

    window.clearTimeout(timeoutId);

    if (sessionId !== currentSpeechSessionId) return false;

    if (res && res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data?.audioUrl && !data?.useFallback) {
        const played = await playNativeAudioUrl(data.audioUrl);
        if (played || sessionId !== currentSpeechSessionId) return true;
      }
    }
  } catch {
    // Silent fall-through to Tier 2
  }

  if (sessionId !== currentSpeechSessionId) return false;

  // Tier 2: Seamless Neural Browser Fallback
  playBrowserNeuralFallback(cleaned, sessionId, options, selectedGender);
  return true;
}

// Backward-compatible alias
export const speakTextInChunks = speakNaturalAudio;
