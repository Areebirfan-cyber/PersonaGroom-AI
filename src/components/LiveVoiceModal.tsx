import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  X,
  Sparkles,
  Radio,
  RefreshCw,
  PhoneOff,
  Square,
} from 'lucide-react';
import { AgeGroup, BudgetTierId, Gender, Language, Season, SkinToneId, StyleSelection } from '../types';
import { triggerHaptic } from '../lib/haptics';
import {
  stopAllSpeech,
  getSelectedVoiceGender,
  setSelectedVoiceGender,
  subscribeVoiceGender,
  cleanTextForSpeech,
  VoiceGender,
} from '../utils/speechEngine';
import {
  extractAndStripAgentState,
  ParsedAgentState,
  stripAgentStateTags,
} from '../utils/agentState';
import { sanitizeFriendlyErrorMessage } from '../services/chatFailover';
import { ConversationGenderTurn, resolveEffectiveGenderWithSource } from '../utils/genderInference';
import { normalizeVoiceTranscript, pickBestSpeechAlternative } from '../utils/voiceTranscript';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  gender: Gender | null;
  manualGender?: Gender | null;
  inferredGender?: 'Men' | 'Women' | null;
  photoMemoryGender?: string | null;
  mainChatHistory?: ConversationGenderTurn[];
  onInferredGenderDetected?: (g: 'Men' | 'Women') => void;
  ageGroup?: AgeGroup | null;
  skinTone?: SkinToneId | null;
  budgetTier?: BudgetTierId | null;
  styleSelection?: StyleSelection | null;
  season?: Season | null;
  language: Language;
  onAgentStateSync?: (agentState: ParsedAgentState, info?: { userText?: string }) => void;
}

interface DialogueTurn {
  id: string;
  sender: 'user' | 'stylist';
  text: string;
  timestamp: string;
}

export const LiveVoiceModal: React.FC<Props> = ({
  isOpen,
  onClose,
  gender = null,
  manualGender = null,
  inferredGender = null,
  photoMemoryGender = null,
  mainChatHistory = [],
  onInferredGenderDetected,
  ageGroup = null,
  skinTone = null,
  budgetTier = null,
  styleSelection = null,
  season = null,
  language,
  onAgentStateSync,
}) => {
  const voiceInferredGenderRef = useRef<'Men' | 'Women' | null>(inferredGender);
  useEffect(() => {
    voiceInferredGenderRef.current = inferredGender;
  }, [inferredGender]);
  const [isListening, setIsListening] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [speakingTurnId, setSpeakingTurnId] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [dialogue, setDialogue] = useState<DialogueTurn[]>([]);
  const [voiceGender, setVoiceGender] = useState<VoiceGender>(getSelectedVoiceGender());

  useEffect(() => {
    return subscribeVoiceGender((g) => setVoiceGender(g));
  }, []);

  const recognitionRef = useRef<any>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const liveTranscriptRef = useRef<string>('');
  const finalTranscriptRef = useRef<string>('');
  const manualStopRef = useRef<boolean>(false);
  const hasSubmittedTurnRef = useRef<boolean>(false);
  const silenceTimerRef = useRef<number | null>(null);
  const chunkDelayTimerRef = useRef<number | null>(null);
  const synthKeepAliveRef = useRef<number | null>(null);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const cachedVoicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const lockedVoiceByTurnRef = useRef<Map<string, { voice: SpeechSynthesisVoice | null; lang: string }>>(new Map());
  const audioCacheByTurnRef = useRef<Map<string, string>>(new Map());
  const speechSessionIdRef = useRef<number>(0);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const isMutedRef = useRef<boolean>(false);
  const voiceGenderRef = useRef<VoiceGender>(voiceGender);
  const langFallbackIndexRef = useRef<number>(0);
  const turnsEndRef = useRef<HTMLDivElement | null>(null);
  const transcriptScrollRef = useRef<HTMLDivElement | null>(null);

  // Cache loaded browser voices reliably (including async voiceschanged on Chrome/Safari/Edge)
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const refreshVoices = () => {
      try {
        const list = window.speechSynthesis.getVoices?.() || [];
        if (list.length > 0) {
          cachedVoicesRef.current = list;
        }
      } catch {}
    };
    refreshVoices();
    const synth = window.speechSynthesis;
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', refreshVoices);
      return () => {
        try {
          synth.removeEventListener('voiceschanged', refreshVoices);
        } catch {}
      };
    }
    const prevHandler = synth.onvoiceschanged;
    synth.onvoiceschanged = refreshVoices;
    return () => {
      if (synth.onvoiceschanged === refreshVoices) {
        synth.onvoiceschanged = prevHandler || null;
      }
    };
  }, []);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    voiceGenderRef.current = voiceGender;
  }, [voiceGender]);

  useEffect(() => {
    const el = transcriptScrollRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    } else {
      turnsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [dialogue, isProcessing, liveTranscript, voiceError]);

  const clearSilenceTimer = () => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  };

  const clearChunkDelayTimer = () => {
    if (chunkDelayTimerRef.current !== null) {
      window.clearTimeout(chunkDelayTimerRef.current);
      chunkDelayTimerRef.current = null;
    }
  };

  const clearSynthKeepAlive = () => {
    if (synthKeepAliveRef.current !== null) {
      window.clearInterval(synthKeepAliveRef.current);
      synthKeepAliveRef.current = null;
    }
  };

  const cleanVoiceMishears = (raw: string): string => {
    let text = normalizeVoiceTranscript(raw);
    if (!text) return '';
    text = text
      .replace(/\b(?:mehandi|mehdi|mendi|mehendee)\b/gi, 'mehndi')
      .replace(/\b((?:colou?r|rang)\s+(?:thoda|thora))\s+face\b/gi, '$1 fair')
      .replace(/\b(thoda|thora)\s+face\b/gi, '$1 fair')
      .replace(/\b(?:pet\s+nahi|pait\s+nahi|pet\s+ne|vitish|weetish)\b/gi, 'wheatish')
      .replace(/\bvalima\b/gi, 'walima')
      .replace(/\bshalvar\b/gi, 'shalwar')
      .replace(/\bkamej\b/gi, 'kameez');
    return text.replace(/\s{2,}/g, ' ').trim();
  };

  const releaseMicStream = () => {
    if (micStreamRef.current) {
      try {
        micStreamRef.current.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {}
        });
      } catch {}
      micStreamRef.current = null;
    }
  };

  const stopRecognitionAndMic = () => {
    manualStopRef.current = true;
    clearSilenceTimer();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.stop();
      } catch {}
      try {
        recognitionRef.current.abort();
      } catch {}
      recognitionRef.current = null;
    }
    releaseMicStream();
    setIsListening(false);
  };

  const handleStopSpeaking = () => {
    speechSessionIdRef.current += 1;
    clearChunkDelayTimer();
    clearSynthKeepAlive();
    activeUtteranceRef.current = null;
    if (activeAudioRef.current) {
      try {
        activeAudioRef.current.pause();
        activeAudioRef.current.currentTime = 0;
      } catch {}
      activeAudioRef.current = null;
    }
    stopAllSpeech();
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {}
    setIsPlayingAudio(false);
    setSpeakingTurnId(null);
  };

  const handleToggleMute = () => {
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;
      if (next) {
        handleStopSpeaking();
      }
      return next;
    });
  };

  const handleEndVoiceCall = () => {
    handleStopSpeaking();
    stopRecognitionAndMic();
    liveTranscriptRef.current = '';
    finalTranscriptRef.current = '';
    hasSubmittedTurnRef.current = false;
    setLiveTranscript('');
    setIsProcessing(false);
    setVoiceError(null);
    onClose();
  };

  // Clean up speech synthesis, recognition & microphone tracks on close or unmount
  useEffect(() => {
    if (!isOpen) {
      handleStopSpeaking();
      stopRecognitionAndMic();
      liveTranscriptRef.current = '';
      finalTranscriptRef.current = '';
      hasSubmittedTurnRef.current = false;
      setLiveTranscript('');
      setVoiceError(null);
    }
    return () => {
      handleStopSpeaking();
      stopRecognitionAndMic();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const getRecognitionLangCandidates = (): string[] => {
    const urduScriptLangs = new Set<Language>([
      'ur',
      'sindhi',
      'pashto',
      'balochi',
      'saraiki',
      'hindko',
      'kashmiri',
      'brahui',
      'shina',
      'balti',
    ]);
    if (urduScriptLangs.has(language)) return ['ur-PK', 'en-IN', 'en-US'];
    if (language === 'hi') return ['hi-IN', 'en-IN', 'en-US'];
    if (language === 'punjabi') return ['pa-IN', 'en-IN', 'ur-PK'];
    if (language === 'roman' || language === 'en_ur') {
      return ['en-IN', 'ur-PK', 'en-US'];
    }
    if (language === 'en') return ['en-US', 'en-IN', 'en-GB'];
    return ['en-IN', 'ur-PK', 'en-US'];
  };

  const getLoadedVoices = (): SpeechSynthesisVoice[] => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    try {
      const fresh = window.speechSynthesis.getVoices?.() || [];
      if (fresh.length > 0) {
        cachedVoicesRef.current = fresh;
        return fresh;
      }
    } catch {}
    return cachedVoicesRef.current;
  };

  const resolveSpeechTargetLang = (text: string): string => {
    if (/[\u0600-\u06FF]/.test(text)) return 'ur-PK';
    if (/[\u0900-\u097F]/.test(text)) return 'hi-IN';
    if (language === 'hi') return 'hi-IN';
    if (language === 'en') return 'en-IN';
    // Urdu, Roman-Urdu, Punjabi, and Pakistani regional languages prefer natural South-Asian voices
    return 'ur-PK';
  };

  const pickBestVoice = (targetLang: string): SpeechSynthesisVoice | null => {
    const voices = getLoadedVoices();
    if (voices.length === 0) return null;

    const normalized = String(targetLang || '').toLowerCase().trim();
    const baseCode = normalized.split('-')[0];
    const wantMale = voiceGenderRef.current === 'male';

    let prefs: string[];
    if (
      normalized === 'ur-pk' ||
      normalized === 'ur-in' ||
      baseCode === 'ur' ||
      normalized === 'roman' ||
      normalized === 'en_ur' ||
      normalized === 'punjabi' ||
      baseCode === 'pa'
    ) {
      prefs = ['ur-pk', 'ur-in', 'hi-in', 'en-in', 'en-gb'];
    } else if (baseCode === 'hi') {
      prefs = ['hi-in', 'en-in'];
    } else if (baseCode === 'en') {
      prefs = ['en-in', 'en-gb', 'en-us'];
    } else {
      prefs = [normalized, baseCode].filter(Boolean);
    }

    const scoreVoice = (v: SpeechSynthesisVoice): number => {
      const name = String(v.name || '');
      let score = 0;
      if (/google/i.test(name)) score += 30;
      if (/microsoft/i.test(name)) score += 25;
      if (/natural|neural|online|premium|enhanced/i.test(name)) score += 20;
      if (/urdu|pakistan|india|hindi/i.test(name)) score += 10;
      const matchesMale =
        /male|asad|david|mark|ravi|rishi|daniel|george|james|puck|guy|alex|prabhat|salman/i.test(name) &&
        !/female/i.test(name);
      const matchesFemale =
        /female|uzma|zira|samantha|heera|neerja|karen|aria|jenny|aoede|victoria|moira|swara|lekha/i.test(name);
      if (wantMale && matchesMale) score += 12;
      if (!wantMale && matchesFemale) score += 12;
      if (v.localService === false) score += 4;
      return score;
    };

    for (const pref of prefs) {
      const matches = voices.filter((v) => {
        const vLang = String(v.lang || '').toLowerCase();
        return vLang === pref || vLang.startsWith(pref + '-') || (pref.length === 2 && vLang.startsWith(pref));
      });
      if (matches.length === 0) continue;
      // Deterministic sort so replay always selects the exact same natural voice
      const sorted = [...matches].sort((a, b) => {
        const diff = scoreVoice(b) - scoreVoice(a);
        if (diff !== 0) return diff;
        return String(a.name || '').localeCompare(String(b.name || ''));
      });
      return sorted[0] || null;
    }

    // Fallback to exact base-language prefix match if available
    if (baseCode) {
      const prefixMatches = voices.filter((v) => String(v.lang || '').toLowerCase().startsWith(baseCode));
      if (prefixMatches.length > 0) {
        return [...prefixMatches].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0] || null;
      }
    }
    return null;
  };

  const unlockSpeechSynthesis = () => {
    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      // Warm up voices list early so mobile/desktop voices are ready when reply arrives
      getLoadedVoices();
    } catch {}
  };

  const splitSpeechReplyIntoChunks = (text: string, maxLen = 110): string[] => {
    const normalized = String(text || '').trim();
    if (!normalized) return [];

    // Split on sentence/clause boundaries (. ? ! ۔ ، \n) while preserving any trailing remainder
    const rawParts: string[] = [];
    const boundaryRe = /[.?!۔،\n]+/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = boundaryRe.exec(normalized)) !== null) {
      const end = match.index + match[0].length;
      const piece = normalized.slice(lastIndex, end).replace(/\n+/g, ' ').trim();
      if (piece) rawParts.push(piece);
      lastIndex = end;
    }
    const trailing = normalized.slice(lastIndex).replace(/\n+/g, ' ').trim();
    if (trailing) rawParts.push(trailing);

    const chunks: string[] = [];
    for (const part of rawParts) {
      if (part.length <= maxLen) {
        chunks.push(part);
        continue;
      }
      // Sub-split long sentences on word boundaries so Chrome/Edge never cuts off mid-chunk
      const words = part.split(/\s+/).filter(Boolean);
      let buf = '';
      for (const w of words) {
        const next = buf ? `${buf} ${w}` : w;
        if (next.length > maxLen && buf) {
          chunks.push(buf);
          buf = w;
        } else {
          buf = next;
        }
      }
      if (buf) chunks.push(buf);
    }
    return chunks;
  };

  const speakWithBrowserSynthesis = (
    replyText: string,
    turnId?: string | null,
    options?: { ignoreMute?: boolean }
  ) => {
    if (!options?.ignoreMute && isMutedRef.current) return;
    const cleaned = cleanTextForSpeech(replyText);
    if (!cleaned) {
      setIsPlayingAudio(false);
      setSpeakingTurnId(null);
      return;
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setIsPlayingAudio(false);
      setSpeakingTurnId(null);
      return;
    }

    const chunks = splitSpeechReplyIntoChunks(cleaned, 110);
    if (chunks.length === 0) {
      setIsPlayingAudio(false);
      setSpeakingTurnId(null);
      return;
    }

    try {
      handleStopSpeaking();
      if (!options?.ignoreMute && isMutedRef.current) return;

      const sessionId = speechSessionIdRef.current;
      const targetLang = resolveSpeechTargetLang(cleaned);
      const voiceCacheKey = turnId ? `${turnId}_${voiceGenderRef.current}` : '';
      const cachedTurnVoice = voiceCacheKey ? lockedVoiceByTurnRef.current.get(voiceCacheKey) : undefined;
      const selectedVoice = cachedTurnVoice?.voice ?? pickBestVoice(targetLang);
      const lockedLang = selectedVoice?.lang || cachedTurnVoice?.lang || targetLang;
      if (voiceCacheKey) {
        lockedVoiceByTurnRef.current.set(voiceCacheKey, { voice: selectedVoice, lang: lockedLang });
      }

      let chunkIdx = 0;
      setIsPlayingAudio(true);
      setSpeakingTurnId(turnId ?? null);

      const finishSpeaking = () => {
        clearChunkDelayTimer();
        clearSynthKeepAlive();
        activeUtteranceRef.current = null;
        setIsPlayingAudio(false);
        setSpeakingTurnId(null);
      };

      const scheduleNextChunk = () => {
        clearChunkDelayTimer();
        if (chunkIdx < chunks.length) {
          // 80ms gap prevents Chrome/Edge from swallowing the final chunk inside onend
          chunkDelayTimerRef.current = window.setTimeout(() => {
            chunkDelayTimerRef.current = null;
            speakNextChunk();
          }, 80);
        } else {
          finishSpeaking();
        }
      };

      const speakNextChunk = () => {
        if (sessionId !== speechSessionIdRef.current || (!options?.ignoreMute && isMutedRef.current)) {
          finishSpeaking();
          return;
        }

        if (chunkIdx >= chunks.length) {
          finishSpeaking();
          return;
        }

        const utterance = new SpeechSynthesisUtterance(chunks[chunkIdx]);
        // Explicitly lock both voice and lang on every single chunk (first play and Listen replay)
        if (selectedVoice) {
          utterance.voice = selectedVoice;
        }
        utterance.lang = lockedLang;
        utterance.rate = 0.94;
        utterance.pitch = 1.0;
        utterance.volume = 1.0;

        // Keep strong ref to active utterance so Chrome/Edge does not garbage-collect it mid-reply
        activeUtteranceRef.current = utterance;

        utterance.onstart = () => {
          if (sessionId === speechSessionIdRef.current) {
            setIsPlayingAudio(true);
            setSpeakingTurnId(turnId ?? null);
          }
        };
        utterance.onend = () => {
          if (sessionId !== speechSessionIdRef.current) return;
          chunkIdx += 1;
          scheduleNextChunk();
        };
        utterance.onerror = (ev: SpeechSynthesisErrorEvent) => {
          if (sessionId !== speechSessionIdRef.current) return;
          const reason = ev?.error || '';
          if (reason === 'canceled' || reason === 'interrupted') {
            finishSpeaking();
            return;
          }
          if (reason) {
            console.warn('Speech synthesis error:', reason);
          }
          chunkIdx += 1;
          scheduleNextChunk();
        };

        try {
          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
          window.speechSynthesis.speak(utterance);
        } catch (chunkErr) {
          console.warn('speechSynthesis chunk failed:', chunkErr);
          finishSpeaking();
        }
      };

      // Keep Chrome speechSynthesis alive across sequential chunks
      clearSynthKeepAlive();
      synthKeepAliveRef.current = window.setInterval(() => {
        if (sessionId !== speechSessionIdRef.current) {
          clearSynthKeepAlive();
          return;
        }
        try {
          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
        } catch {
          clearSynthKeepAlive();
        }
      }, 4000);

      speakNextChunk();
    } catch (err) {
      console.warn('speechSynthesis playback failed:', err);
      clearChunkDelayTimer();
      clearSynthKeepAlive();
      activeUtteranceRef.current = null;
      setIsPlayingAudio(false);
      setSpeakingTurnId(null);
    }
  };

  const playNeuralAudioUrl = (
    url: string,
    sessionId: number,
    turnId: string | null | undefined,
    onFail: () => void
  ) => {
    try {
      const audio = new Audio(url);
      audio.playbackRate = 1.0;
      activeAudioRef.current = audio;

      audio.onplay = () => {
        if (sessionId !== speechSessionIdRef.current) {
          try {
            audio.pause();
          } catch {}
          return;
        }
        setIsPlayingAudio(true);
        setSpeakingTurnId(turnId ?? null);
      };
      audio.onended = () => {
        if (sessionId !== speechSessionIdRef.current) return;
        activeAudioRef.current = null;
        setIsPlayingAudio(false);
        setSpeakingTurnId(null);
      };
      audio.onerror = () => {
        if (sessionId !== speechSessionIdRef.current) return;
        activeAudioRef.current = null;
        onFail();
      };

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          if (sessionId !== speechSessionIdRef.current) return;
          activeAudioRef.current = null;
          onFail();
        });
      }
    } catch {
      activeAudioRef.current = null;
      onFail();
    }
  };

  const speakFullStylistReply = (
    replyText: string,
    audioUrl?: string,
    turnId?: string | null,
    options?: { ignoreMute?: boolean }
  ) => {
    if ((!options?.ignoreMute && isMutedRef.current) || !replyText.trim()) return;

    // Cancel any currently playing neural audio or browser speech before starting
    handleStopSpeaking();
    const sessionId = speechSessionIdRef.current;
    const cacheKey = turnId ? `${turnId}_${voiceGenderRef.current}` : '';

    // Persist newly returned Gemini TTS audio per message ID + voice gender for instant identical replay
    if (audioUrl && audioUrl.startsWith('data:audio/') && cacheKey) {
      audioCacheByTurnRef.current.set(cacheKey, audioUrl);
    }

    const cachedAudioUrl =
      (audioUrl && audioUrl.startsWith('data:audio/') ? audioUrl : undefined) ||
      (cacheKey ? audioCacheByTurnRef.current.get(cacheKey) : undefined);

    const runBrowserFallback = () => {
      if (sessionId !== speechSessionIdRef.current) return;
      if (!options?.ignoreMute && isMutedRef.current) {
        setIsPlayingAudio(false);
        setSpeakingTurnId(null);
        return;
      }
      speakWithBrowserSynthesis(replyText, turnId, options);
    };

    // 1. Instant playback if neural Gemini TTS audio is already returned or cached for this turn
    if (cachedAudioUrl) {
      setIsPlayingAudio(true);
      setSpeakingTurnId(turnId ?? null);
      playNeuralAudioUrl(cachedAudioUrl, sessionId, turnId, runBrowserFallback);
      return;
    }

    // 2. Otherwise fetch natural Gemini neural TTS once and cache it for future Listen replays
    setIsPlayingAudio(true);
    setSpeakingTurnId(turnId ?? null);
    const cleanedForTts = cleanTextForSpeech(replyText);
    if (!cleanedForTts) {
      runBrowserFallback();
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 16000);
    fetch('/api/agent/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: cleanedForTts,
        language,
        voiceGender: voiceGenderRef.current,
      }),
      signal: controller.signal,
    })
      .then(async (resp) => {
        window.clearTimeout(timer);
        if (sessionId !== speechSessionIdRef.current) return;
        if (!resp.ok) {
          runBrowserFallback();
          return;
        }
        const payload = await resp.json().catch(() => ({}));
        const fetchedUrl =
          typeof payload?.audioUrl === 'string' && payload.audioUrl.startsWith('data:audio/')
            ? payload.audioUrl
            : '';
        if (!fetchedUrl) {
          runBrowserFallback();
          return;
        }
        if (cacheKey) {
          audioCacheByTurnRef.current.set(cacheKey, fetchedUrl);
        }
        playNeuralAudioUrl(fetchedUrl, sessionId, turnId, runBrowserFallback);
      })
      .catch(() => {
        window.clearTimeout(timer);
        runBrowserFallback();
      });
  };

  const flushAndSubmitCurrentTranscript = () => {
    if (hasSubmittedTurnRef.current) return;
    const spoken = cleanVoiceMishears(
      liveTranscriptRef.current.trim() || finalTranscriptRef.current.trim()
    );
    clearSilenceTimer();
    stopRecognitionAndMic();
    liveTranscriptRef.current = '';
    finalTranscriptRef.current = '';
    setLiveTranscript('');
    if (!spoken) return;
    hasSubmittedTurnRef.current = true;
    submitSpokenTurn(spoken);
  };

  const startRecognitionAttempt = (attemptIndex: number) => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceError('Speech recognition is not supported in this browser. Please try Chrome or Edge.');
      setIsListening(false);
      return;
    }

    const candidates = getRecognitionLangCandidates();
    const chosenLang = candidates[Math.min(attemptIndex, candidates.length - 1)] || 'en-US';
    langFallbackIndexRef.current = attemptIndex;

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = chosenLang;
      recognition.continuous = true;
      recognition.interimResults = true;
      try {
        recognition.maxAlternatives = 3;
      } catch {
        // ignore browsers that treat maxAlternatives as read-only
      }

      recognition.onstart = () => {
        setVoiceError(null);
        setIsListening(true);
      };

      recognition.onresult = (event: any) => {
        let finalized = '';
        let interim = '';
        for (let i = 0; i < event.results.length; i++) {
          const result = event.results[i];
          const piece = normalizeVoiceTranscript(pickBestSpeechAlternative(result));
          if (!piece) continue;
          if (result.isFinal) {
            finalized += (finalized ? ' ' : '') + piece;
          } else {
            interim += (interim ? ' ' : '') + piece;
          }
        }
        const cleanFinal = cleanVoiceMishears(finalized);
        const combined = cleanVoiceMishears([cleanFinal, interim].filter(Boolean).join(' '));
        finalTranscriptRef.current = cleanFinal;
        // Keep BOTH final and interim so stopping or browser auto-end never drops spoken text
        liveTranscriptRef.current = combined;
        setLiveTranscript(combined);

        // Wait for a natural 3.5s silence pause after the last spoken result (reset on every new word)
        if (combined && !hasSubmittedTurnRef.current) {
          clearSilenceTimer();
          silenceTimerRef.current = window.setTimeout(() => {
            flushAndSubmitCurrentTranscript();
          }, 3500);
        }
      };

      recognition.onerror = (event: any) => {
        const errCode = String(event?.error || '');
        if (errCode === 'aborted' && manualStopRef.current) return;

        // Retry with fallback recognition language if browser rejects current locale
        if (errCode === 'language-not-supported' && attemptIndex + 1 < candidates.length) {
          if (recognitionRef.current) {
            try {
              recognitionRef.current.onresult = null;
              recognitionRef.current.onend = null;
              recognitionRef.current.onerror = null;
              recognitionRef.current.abort();
            } catch {}
            recognitionRef.current = null;
          }
          startRecognitionAttempt(attemptIndex + 1);
          return;
        }

        const pendingText = normalizeVoiceTranscript(
          liveTranscriptRef.current.trim() || finalTranscriptRef.current.trim()
        );
        if (errCode === 'no-speech' && pendingText && !hasSubmittedTurnRef.current) {
          flushAndSubmitCurrentTranscript();
          return;
        }

        stopRecognitionAndMic();
        if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
          setVoiceError('Microphone access was blocked. Please allow mic permission and try again.');
        } else if (errCode === 'audio-capture') {
          setVoiceError('No working microphone was detected. Please check your mic and try again.');
        } else if (errCode === 'no-speech') {
          setVoiceError('No speech detected. Tap Start Talking and speak clearly.');
        } else if (errCode === 'network') {
          setVoiceError('Speech recognition network error. Please check your connection and try again.');
        } else if (errCode && errCode !== 'aborted') {
          setVoiceError(`Voice input error (${errCode}). Please tap Start Talking to retry.`);
        }
      };

      recognition.onend = () => {
        const pendingText = normalizeVoiceTranscript(
          liveTranscriptRef.current.trim() || finalTranscriptRef.current.trim()
        );
        const wasManual = manualStopRef.current;
        clearSilenceTimer();
        releaseMicStream();
        setIsListening(false);
        recognitionRef.current = null;
        if (!wasManual && pendingText && !hasSubmittedTurnRef.current) {
          hasSubmittedTurnRef.current = true;
          liveTranscriptRef.current = '';
          finalTranscriptRef.current = '';
          setLiveTranscript('');
          submitSpokenTurn(pendingText);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err: any) {
      stopRecognitionAndMic();
      setVoiceError(
        err?.message
          ? `Could not start microphone: ${err.message}`
          : 'Could not start speech recognition. Please try again.'
      );
    }
  };

  const startVoiceTurn = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setVoiceError('Speech recognition is not supported in this browser. Please try Chrome or Edge.');
      return;
    }

    // Stop any currently playing stylist speech & unlock speechSynthesis during this user gesture
    handleStopSpeaking();
    unlockSpeechSynthesis();
    stopRecognitionAndMic();

    manualStopRef.current = false;
    hasSubmittedTurnRef.current = false;
    liveTranscriptRef.current = '';
    finalTranscriptRef.current = '';
    setLiveTranscript('');
    setVoiceError(null);

    startRecognitionAttempt(0);
  };

  const stopVoiceTurn = () => {
    const spoken = normalizeVoiceTranscript(
      liveTranscriptRef.current.trim() || finalTranscriptRef.current.trim()
    );
    clearSilenceTimer();
    stopRecognitionAndMic();
    liveTranscriptRef.current = '';
    finalTranscriptRef.current = '';
    setLiveTranscript('');
    if (spoken && !hasSubmittedTurnRef.current) {
      hasSubmittedTurnRef.current = true;
      submitSpokenTurn(spoken);
    }
  };

  const submitSpokenTurn = (spoken: string) => {
    const normalizedSpoken = normalizeVoiceTranscript(spoken);
    if (!normalizedSpoken) return;
    const userTurn: DialogueTurn = {
      id: 'user_' + Date.now(),
      sender: 'user',
      text: normalizedSpoken,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setDialogue((prev) => [...prev, userTurn]);
    sendToLiveApi(normalizedSpoken);
  };

  const handleRetryLastTurn = () => {
    const promptToRetry =
      lastFailedPrompt ||
      [...dialogue].reverse().find((t) => t.sender === 'user')?.text ||
      '';
    if (!promptToRetry || isProcessing) return;
    setVoiceError(null);
    sendToLiveApi(promptToRetry);
  };

  const sendToLiveApi = async (spokenText: string) => {
    setIsProcessing(true);
    setVoiceError(null);
    const cleanSpoken = normalizeVoiceTranscript(spokenText.replace(/^\s*\[VOICE_INPUT\]\s*/i, ''));
    const taggedPrompt = `[VOICE_INPUT] ${cleanSpoken}`;
    setLastFailedPrompt(cleanSpoken);

    // Only show offline message if the browser is genuinely offline
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setVoiceError('انٹرنیٹ چیک کر کے دوبارہ کوشش کریں | Check internet and tap Retry');
      setIsProcessing(false);
      triggerHaptic('error');
      return;
    }

    const mappedHistory = dialogue.map((d) => ({
      role: d.sender === 'stylist' ? 'assistant' : 'user',
      text: stripAgentStateTags(d.text),
    }));
    // Avoid duplicating the exact last user message on Retry
    const lastHist = mappedHistory[mappedHistory.length - 1];
    const voiceHistory =
      lastHist && lastHist.role === 'user' && lastHist.text.trim() === cleanSpoken.trim()
        ? mappedHistory.slice(0, -1)
        : mappedHistory;
    const combinedGenderHistory: ConversationGenderTurn[] = [
      ...(Array.isArray(mainChatHistory) ? mainChatHistory : []),
      ...voiceHistory,
    ];
    const activeModalGender: Gender =
      manualGender && manualGender !== 'auto'
        ? manualGender
        : gender && gender !== 'auto'
        ? gender
        : voiceGenderRef.current === 'male'
        ? 'men'
        : 'women';
    const genderRes = resolveEffectiveGenderWithSource({
      latestUserMessage: cleanSpoken,
      history: combinedGenderHistory,
      manualGender: activeModalGender,
      photoMemoryGender,
      storedInferredGender: voiceInferredGenderRef.current || inferredGender,
    });
    if (genderRes.shouldPersistInferred && (genderRes.gender === 'Men' || genderRes.gender === 'Women')) {
      voiceInferredGenderRef.current = genderRes.gender;
      onInferredGenderDetected?.(genderRes.gender);
    }

    try {
      const requestBody = JSON.stringify({
        prompt: taggedPrompt,
        history: voiceHistory,
        genderHistory: combinedGenderHistory,
        gender: activeModalGender,
        manualGender: activeModalGender,
        inferredGender: voiceInferredGenderRef.current || inferredGender || undefined,
        photoMemoryGender: photoMemoryGender || undefined,
        effectiveGender: genderRes.gender,
        effectiveGenderSource: genderRes.source,
        ageGroup,
        skinTone,
        budgetTier,
        stylePreference: styleSelection,
        season,
        language,
        voiceGender: voiceGenderRef.current,
        // Decouple TTS so the reply text renders immediately and natural neural audio loads via /api/agent/tts without hitting proxy timeouts
        skipTts: true,
      });

      const fetchLiveReplyWithRetry = async (): Promise<Response> => {
        let lastErr: unknown;
        for (let attempt = 0; attempt < 2; attempt++) {
          const controller = new AbortController();
          const timer = window.setTimeout(() => controller.abort(), 28000);
          try {
            const response = await fetch('/api/agent/live-voice', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: requestBody,
              signal: controller.signal,
            });
            window.clearTimeout(timer);
            return response;
          } catch (fetchErr: any) {
            window.clearTimeout(timer);
            lastErr = fetchErr;
            const errMsg = String(fetchErr?.message || '');
            const isTransientNetworkError =
              fetchErr?.name !== 'AbortError' &&
              (fetchErr instanceof TypeError || /failed to fetch|networkerror|load failed/i.test(errMsg));
            if (isTransientNetworkError && attempt === 0) {
              await new Promise((resolve) => window.setTimeout(resolve, 600));
              continue;
            }
            throw fetchErr;
          }
        }
        throw lastErr;
      };

      const res = await fetchLiveReplyWithRetry();

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const isOfflineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
        const isRateLimitOrBusy =
          res.status === 429 ||
          res.status === 503 ||
          data?.errorType === 'rate_limit' ||
          /429|503|quota|rate.?limit|resource_exhausted|busy|model busy/i.test(String(data?.error || ''));
        if (isOfflineNow) {
          throw new Error('انٹرنیٹ چیک کر کے دوبارہ کوشش کریں | Check internet and tap Retry');
        }
        if (isRateLimitOrBusy) {
          throw new Error('Thora wait karein — model busy hai, Retry dabayein');
        }
        const cleanedErr = sanitizeFriendlyErrorMessage(data?.error);
        const looksLikeOfflineFallback = /check internet|انٹرنیٹ چیک/i.test(cleanedErr);
        throw new Error(
          looksLikeOfflineFallback
            ? 'Thora wait karein — model busy hai, Retry dabayein'
            : cleanedErr || 'Thora wait karein — model busy hai, Retry dabayein'
        );
      }

      const rawTranscript = typeof data?.transcript === 'string' ? data.transcript : '';
      const { cleanText, agentState: tagState } = extractAndStripAgentState(rawTranscript);
      const visibleReply = String(cleanText || '').trim();
      if (!visibleReply) {
        throw new Error('Thora wait karein — model busy hai, Retry dabayein');
      }

      const effectiveState: ParsedAgentState | null = data.agentState || tagState || null;
      if (effectiveState && onAgentStateSync) {
        onAgentStateSync(effectiveState, { userText: spokenText });
      }

      const stylistTurn: DialogueTurn = {
        id: 'stylist_' + Date.now(),
        sender: 'stylist',
        text: visibleReply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setLastFailedPrompt(null);
      setDialogue((prev) => [...prev, stylistTurn]);
      triggerHaptic('responseComplete');

      // Speak ONLY the clean stripped reply without <agent_state> JSON (fetches & caches Gemini neural TTS via /api/agent/tts; falls back cleanly to browser speechSynthesis on TTS 429/error)
      speakFullStylistReply(visibleReply, data?.audioUrl || undefined, stylistTurn.id);
    } catch (err: any) {
      console.error('Live voice error:', err);
      const isOfflineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
      const rawErrMsg = String(err?.message || '');
      if (isOfflineNow) {
        setVoiceError('انٹرنیٹ چیک کر کے دوبارہ کوشش کریں | Check internet and tap Retry');
      } else if (
        err?.name === 'AbortError' ||
        err instanceof TypeError ||
        /429|503|quota|rate.?limit|resource_exhausted|busy|failed to fetch|networkerror|load failed|check internet|انٹرنیٹ چیک/i.test(rawErrMsg)
      ) {
        setVoiceError('Thora wait karein — model busy hai, Retry dabayein');
      } else {
        const cleanedErr = sanitizeFriendlyErrorMessage(rawErrMsg);
        setVoiceError(
          /check internet|انٹرنیٹ چیک/i.test(cleanedErr)
            ? 'Thora wait karein — model busy hai, Retry dabayein'
            : cleanedErr || 'Thora wait karein — model busy hai, Retry dabayein'
        );
      }
      triggerHaptic('error');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="atelier-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="liquid-glass-card atelier-modal-enter relative flex h-[84vh] w-full max-w-xl flex-col rounded-[26px] border border-border text-foreground shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="atelier-modal-header flex items-center justify-between px-4 sm:px-5 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 border border-primary/30 text-primary">
              <Radio size={18} className={isListening || isPlayingAudio ? 'animate-pulse' : ''} />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-lg sm:text-xl font-bold leading-tight text-foreground truncate">
                PersonaGroom Live
              </h3>
              <p className="text-xs text-muted-foreground truncate">
                Real-Time Spoken Stylist | لائیو وائس اسٹائلسٹ
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Shared Female / Male Voice Selector */}
            <div className="liquid-glass-subcard flex items-center gap-0.5 p-0.5 rounded-full border border-border">
              <button
                type="button"
                onClick={() => {
                  handleStopSpeaking();
                  setSelectedVoiceGender('female');
                }}
                className={`px-2.5 py-1 text-xs font-semibold rounded-full transition cursor-pointer ${
                  voiceGender === 'female'
                    ? 'bg-gradient-brand text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
                title="Female Voice (Aoede / Uzma)"
              >
                👩 Female
              </button>
              <button
                type="button"
                onClick={() => {
                  handleStopSpeaking();
                  setSelectedVoiceGender('male');
                }}
                className={`px-2.5 py-1 text-xs font-semibold rounded-full transition cursor-pointer ${
                  voiceGender === 'male'
                    ? 'bg-gradient-brand text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
                title="Male Voice (Puck / Asad)"
              >
                👨 Male
              </button>
            </div>

            <button
              type="button"
              onClick={handleEndVoiceCall}
              className="liquid-glass-pill rounded-xl border p-1.5 text-muted-foreground hover:text-foreground transition cursor-pointer"
              aria-label="Close Live Voice"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Live Audio Visualizer Canvas Banner (hidden once conversation begins so replies get full height) */}
        {dialogue.length === 0 && !isProcessing ? (
          <div className="flex flex-col items-center justify-center py-5 border-b border-border/70 bg-secondary/30">
            <div className="relative flex items-center justify-center mb-3">
              <div
                className={`h-22 w-22 rounded-full flex items-center justify-center border transition-all duration-300 ${
                  isListening
                    ? 'border-primary/80 bg-primary/18 shadow-[0_0_28px_-6px_var(--primary-glow)] scale-105'
                    : isPlayingAudio
                    ? 'border-primary/75 bg-primary/14 shadow-[0_0_32px_-6px_var(--primary-glow)] scale-105'
                    : 'atelier-icon-well border-border'
                }`}
              >
                {isPlayingAudio ? (
                  <Volume2 size={28} className="text-primary animate-pulse" />
                ) : isListening ? (
                  <Mic size={28} className="text-primary animate-pulse" />
                ) : (
                  <Radio size={28} className="text-primary" />
                )}
              </div>

              {(isListening || isPlayingAudio) && (
                <span className="absolute -inset-2 rounded-full border border-primary/35 animate-ping motion-reduce:animate-none" />
              )}
            </div>

            <p className="text-sm font-semibold text-foreground px-4 text-center">
              {isListening
                ? 'Listening... Tap to stop | سن رہا ہوں...'
                : isPlayingAudio
                ? 'Stylist speaking... | اسٹائلسٹ بول رہا ہے...'
                : isMuted
                ? 'Voice muted (tap Unmute to hear replies)'
                : 'Tap Start Talking below | بات شروع کرنے کے لیے بٹن دبائیں'}
            </p>
          </div>
        ) : (isListening || isPlayingAudio || isProcessing) ? (
          <div className="flex items-center justify-center gap-2 border-b border-border/60 bg-secondary/25 px-4 py-1.5 text-xs font-medium text-foreground">
            {isListening ? (
              <>
                <Mic size={13} className="text-primary animate-pulse" />
                <span>Listening... | سن رہا ہوں...</span>
              </>
            ) : isPlayingAudio ? (
              <>
                <Volume2 size={13} className="text-primary animate-pulse" />
                <span>Stylist speaking... | اسٹائلسٹ بول رہا ہے...</span>
              </>
            ) : (
              <>
                <RefreshCw size={13} className="text-primary animate-spin" />
                <span>Preparing your answer...</span>
              </>
            )}
          </div>
        ) : null}

        {/* Real-Time Dialogue Thread */}
        <div
          ref={transcriptScrollRef}
          className="flex-1 min-h-0 overflow-y-auto px-4 pt-4 pb-3"
        >
          <div className={`flex flex-col gap-3 min-h-full ${dialogue.length === 0 ? 'justify-end' : 'justify-start'}`}>
            {dialogue.length === 0 && !isProcessing && (
              <div className="flex my-auto flex-col items-center justify-center text-center px-6 py-8 text-sm text-muted-foreground space-y-2">
                <p className="font-display text-lg font-bold text-foreground">
                  {isListening ? 'Listening Live...' : 'Voice Mode Ready'}
                </p>
                {liveTranscript ? (
                  <p className="max-w-md rounded-xl border border-primary/30 bg-primary/10 px-4 py-2 text-sm font-medium text-foreground">
                    &ldquo;{liveTranscript}&rdquo;
                  </p>
                ) : (
                  <p className="text-xs sm:text-sm">
                    Speak naturally about outfits, skincare, grooming, or tailoring in your own language.
                  </p>
                )}
              </div>
            )}

            {dialogue.length > 0 && isListening && liveTranscript && (
              <div className="animate-msg-appear flex flex-col items-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-sm border border-primary/30 bg-primary/10 px-4 py-2 text-sm italic text-foreground">
                  &ldquo;{liveTranscript}&rdquo;
                </div>
              </div>
            )}

            {dialogue.map((turn) => (
              <div
                key={turn.id}
                className={`animate-msg-appear flex flex-col ${turn.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                    turn.sender === 'user'
                      ? 'liquid-glass-bubble-user rounded-br-sm border border-primary/35 text-primary-foreground'
                      : 'liquid-glass-subcard rounded-bl-sm border border-border text-foreground'
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-1 text-xs opacity-85">
                    <Sparkles size={12} className={turn.sender === 'user' ? '' : 'text-primary'} />
                    <span>{turn.sender === 'user' ? 'You' : 'PersonaGroom Live'}</span>
                    <div className="ml-auto flex items-center gap-1.5">
                      <span className="tabular-nums">{turn.timestamp}</span>
                      {turn.sender === 'stylist' && (
                        <button
                          type="button"
                          onClick={() => {
                            if (speakingTurnId === turn.id && isPlayingAudio) {
                              handleStopSpeaking();
                            } else {
                              speakFullStylistReply(stripAgentStateTags(turn.text), undefined, turn.id, {
                                ignoreMute: true,
                              });
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/50 px-2 py-0.5 text-[11px] font-medium text-foreground hover:border-primary/50 hover:text-primary transition cursor-pointer"
                          title={
                            speakingTurnId === turn.id && isPlayingAudio
                              ? 'Stop speaking'
                              : 'Listen to this reply'
                          }
                        >
                          {speakingTurnId === turn.id && isPlayingAudio ? (
                            <>
                              <Square size={10} className="fill-current text-primary" />
                              <span>Stop</span>
                            </>
                          ) : (
                            <>
                              <Volume2 size={11} className="text-primary" />
                              <span>Listen</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="leading-[1.75]">{stripAgentStateTags(turn.text)}</p>
                </div>
              </div>
            ))}

            {voiceError && (
              <div className="liquid-glass-subcard flex items-center justify-between gap-3 rounded-xl border border-foreground/25 bg-foreground/[0.06] px-4 py-2.5 text-sm text-foreground">
                <span className="leading-snug">{voiceError}</span>
                {(lastFailedPrompt || dialogue.some((t) => t.sender === 'user')) && (
                  <button
                    type="button"
                    onClick={handleRetryLastTurn}
                    disabled={isProcessing}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-primary/40 bg-primary/15 px-3 py-1 text-xs font-semibold text-primary hover:bg-primary/25 transition cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw size={12} />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            )}

            {isProcessing && (
              <div className="liquid-glass-subcard flex items-center gap-2 rounded-xl border border-border px-3.5 py-2 text-sm text-muted-foreground w-fit">
                <RefreshCw size={14} className="animate-spin text-primary" />
                <span>Thinking of a simple answer...</span>
              </div>
            )}

            <div ref={turnsEndRef} />
          </div>
        </div>

        {/* Mic, Stop Speaking / Mute & End Voice Call Controls */}
        <div className="atelier-modal-footer flex flex-wrap items-center justify-center gap-2.5 p-3.5">
          <button
            type="button"
            onClick={isListening ? stopVoiceTurn : startVoiceTurn}
            disabled={isProcessing}
            className={`flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold shadow-md transition-all duration-200 cursor-pointer disabled:opacity-50 ${
              isListening
                ? 'border border-primary bg-primary text-primary-foreground scale-105 animate-pulse'
                : 'atelier-cta-sheen bg-gradient-brand hover:opacity-94 text-primary-foreground'
            }`}
          >
            {isListening ? (
              <>
                <MicOff size={17} />
                <span>Stop &amp; Send</span>
              </>
            ) : (
              <>
                <Mic size={17} />
                <span>Start Talking</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleToggleMute}
            className={`atelier-btn-press flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold transition cursor-pointer ${
              isMuted
                ? 'border-primary/50 bg-primary/14 text-foreground hover:bg-primary/22'
                : 'liquid-glass-pill border-border text-foreground hover:border-primary/45'
            }`}
          >
            {isMuted ? <VolumeX size={15} className="text-primary" /> : <Volume2 size={15} />}
            <span>{isMuted ? 'Unmute Voice' : 'Mute'}</span>
          </button>

          {isPlayingAudio && (
            <button
              type="button"
              onClick={handleStopSpeaking}
              className="atelier-btn-press flex items-center gap-1.5 rounded-full border border-primary/50 bg-primary/14 px-4 py-2 text-sm font-semibold text-foreground hover:bg-primary/22 transition cursor-pointer"
            >
              <Square size={14} className="fill-current text-primary" />
              <span>Stop Speaking</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleEndVoiceCall}
            className="liquid-glass-pill flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground hover:border-primary/50 hover:text-primary transition cursor-pointer"
          >
            <PhoneOff size={14} />
            <span>End Voice Call</span>
          </button>
        </div>
      </div>
    </div>
  );
};
