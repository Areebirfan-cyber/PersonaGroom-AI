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
  speakNaturalAudio,
  stopAllSpeech,
  getSelectedVoiceGender,
  setSelectedVoiceGender,
  subscribeVoiceGender,
  VoiceGender,
} from '../utils/speechEngine';
import {
  extractAndStripAgentState,
  ParsedAgentState,
  stripAgentStateTags,
} from '../utils/agentState';
import { sanitizeFriendlyErrorMessage } from '../services/chatFailover';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  gender: Gender | null;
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
  ageGroup = null,
  skinTone = null,
  budgetTier = null,
  styleSelection = null,
  season = null,
  language,
  onAgentStateSync,
}) => {
  const [isListening, setIsListening] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [dialogue, setDialogue] = useState<DialogueTurn[]>([]);
  const [voiceGender, setVoiceGender] = useState<VoiceGender>(getSelectedVoiceGender());

  useEffect(() => {
    return subscribeVoiceGender((g) => setVoiceGender(g));
  }, []);

  const recognitionRef = useRef<any>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const liveTranscriptRef = useRef<string>('');
  const manualStopRef = useRef<boolean>(false);
  const turnsEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    turnsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [dialogue, isProcessing, liveTranscript]);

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
    stopAllSpeech();
    setIsPlayingAudio(false);
  };

  const handleToggleMute = () => {
    if (isPlayingAudio) {
      handleStopSpeaking();
    }
    setIsMuted((prev) => !prev);
  };

  const handleEndVoiceCall = () => {
    handleStopSpeaking();
    stopRecognitionAndMic();
    liveTranscriptRef.current = '';
    setLiveTranscript('');
    setIsProcessing(false);
    onClose();
  };

  // Clean up speech synthesis, recognition & microphone tracks on close or unmount
  useEffect(() => {
    if (!isOpen) {
      handleStopSpeaking();
      stopRecognitionAndMic();
      liveTranscriptRef.current = '';
      setLiveTranscript('');
    }
    return () => {
      handleStopSpeaking();
      stopRecognitionAndMic();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const speakFullStylistReply = (replyText: string, audioUrl?: string) => {
    if (isMuted || !replyText.trim()) return;
    speakNaturalAudio(replyText, {
      language,
      voiceGender,
      audioUrl,
      rate: 0.95,
      pitch: 1.0,
      onStart: () => setIsPlayingAudio(true),
      onEnd: () => setIsPlayingAudio(false),
      onError: () => setIsPlayingAudio(false),
      onForceStopped: () => setIsPlayingAudio(false),
    });
  };

  const startVoiceTurn = async () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      return;
    }

    // Stop any currently playing stylist speech before listening
    handleStopSpeaking();
    stopRecognitionAndMic();
    manualStopRef.current = false;
    liveTranscriptRef.current = '';
    setLiveTranscript('');

    // Acquire microphone stream explicitly so End Voice Call / Stop always releases tracks via track.stop()
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micStreamRef.current = stream;
      } catch {
        // Proceed if browser manages SpeechRecognition permission independently
      }
    }

    try {
      const recognition = new SpeechRecognition();
      const arabicScriptLangs = new Set<Language>([
        'ur',
        'punjabi',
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
      recognition.lang = arabicScriptLangs.has(language)
        ? 'ur-PK'
        : language === 'hi'
        ? 'hi-IN'
        : 'en-PK';
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: any) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i++) {
          const piece = event.results[i]?.[0]?.transcript || '';
          if (piece) {
            combined += (combined ? ' ' : '') + piece.trim();
          }
        }
        const cleaned = combined.trim();
        liveTranscriptRef.current = cleaned;
        setLiveTranscript(cleaned);
      };

      recognition.onerror = () => {
        stopRecognitionAndMic();
      };

      recognition.onend = () => {
        const pendingText = liveTranscriptRef.current.trim();
        const wasManual = manualStopRef.current;
        releaseMicStream();
        setIsListening(false);
        recognitionRef.current = null;
        if (!wasManual && pendingText) {
          liveTranscriptRef.current = '';
          setLiveTranscript('');
          submitSpokenTurn(pendingText);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      stopRecognitionAndMic();
    }
  };

  const stopVoiceTurn = () => {
    const spoken = liveTranscriptRef.current.trim();
    stopRecognitionAndMic();
    liveTranscriptRef.current = '';
    setLiveTranscript('');
    if (spoken) {
      submitSpokenTurn(spoken);
    }
  };

  const submitSpokenTurn = (spoken: string) => {
    const userTurn: DialogueTurn = {
      id: 'user_' + Date.now(),
      sender: 'user',
      text: spoken,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setDialogue((prev) => [...prev, userTurn]);
    sendToLiveApi(spoken);
  };

  const sendToLiveApi = async (spokenText: string) => {
    setIsProcessing(true);
    setVoiceError(null);
    const taggedPrompt = /^\s*\[VOICE_INPUT\]/i.test(spokenText)
      ? spokenText.trim()
      : `[VOICE_INPUT] ${spokenText.trim()}`;

    try {
      const res = await fetch('/api/agent/live-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: taggedPrompt,
          history: dialogue.map((d) => ({
            role: d.sender === 'stylist' ? 'assistant' : 'user',
            text: stripAgentStateTags(d.text),
          })),
          gender,
          ageGroup,
          skinTone,
          budgetTier,
          stylePreference: styleSelection,
          season,
          language,
          voiceGender,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.transcript) {
        throw new Error(sanitizeFriendlyErrorMessage(data?.error));
      }

      const { cleanText, agentState: tagState } = extractAndStripAgentState(String(data.transcript));
      const effectiveState: ParsedAgentState | null = data.agentState || tagState || null;
      if (effectiveState && onAgentStateSync) {
        onAgentStateSync(effectiveState, { userText: spokenText });
      }

      const stylistTurn: DialogueTurn = {
        id: 'stylist_' + Date.now(),
        sender: 'stylist',
        text: cleanText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setDialogue((prev) => [...prev, stylistTurn]);
      triggerHaptic('responseComplete');

      // Always speak ONLY the clean stripped reply without <agent_state> JSON using unified engine
      speakFullStylistReply(cleanText, data?.audioUrl || undefined);
    } catch (err: any) {
      console.error('Live voice error:', err);
      setVoiceError(sanitizeFriendlyErrorMessage(err?.message));
      triggerHaptic('error');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative flex h-[85vh] w-full max-w-xl flex-col rounded-2xl border border-purple-500/30 bg-slate-900 text-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/80 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-600/30 border border-purple-500/40 text-purple-300">
              <Radio size={20} className="animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-sm sm:text-sm font-bold text-[#F9FAFB]">
                  PersonaGroom Live
                </h3>
              </div>
              <p className="text-sm text-slate-300">
                Real-Time Spoken Stylist | لائیو وائس اسٹائلسٹ
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Shared Female / Male Voice Selector */}
            <div className="flex items-center gap-1 bg-slate-800/90 p-1 rounded-full border border-slate-700">
              <button
                type="button"
                onClick={() => {
                  handleStopSpeaking();
                  setSelectedVoiceGender('female');
                }}
                className={`px-2.5 py-1 text-xs font-semibold rounded-full transition cursor-pointer ${
                  voiceGender === 'female'
                    ? 'bg-purple-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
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
                    ? 'bg-purple-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="Male Voice (Puck / Asad)"
              >
                👨 Male
              </button>
            </div>

            <button
              type="button"
              onClick={handleEndVoiceCall}
              className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 hover:text-white transition cursor-pointer"
              aria-label="Close Live Voice"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Live Audio Visualizer Canvas Banner */}
        <div className="flex flex-col items-center justify-center py-6 bg-gradient-to-b from-purple-950/40 to-slate-900 border-b border-slate-800">
          <div className="relative flex items-center justify-center mb-3">
            <div
              className={`h-24 w-24 rounded-full flex items-center justify-center border-2 transition-all duration-300 ${
                isListening
                  ? 'border-pink-500 bg-pink-500/20 shadow-xl shadow-pink-500/30 scale-105'
                  : isPlayingAudio
                  ? 'border-purple-500 bg-purple-500/20 shadow-xl shadow-purple-500/30 scale-105'
                  : 'border-slate-700 bg-slate-800/80'
              }`}
            >
              {isPlayingAudio ? (
                <Volume2 size={36} className="text-purple-400 animate-bounce" />
              ) : isListening ? (
                <Mic size={36} className="text-pink-400 animate-pulse" />
              ) : (
                <Radio size={36} className="text-slate-400" />
              )}
            </div>

            {(isListening || isPlayingAudio) && (
              <span className="absolute inset-0 rounded-full border border-purple-500/50 animate-ping" />
            )}
          </div>

          <p className="text-sm font-semibold text-slate-100 px-4 text-center">
            {isListening
              ? 'Listening... Tap to stop | سن رہا ہوں...'
              : isPlayingAudio
              ? 'Stylist speaking... | اسٹائلسٹ بول رہا ہے...'
              : isProcessing
              ? 'Preparing your answer... | جواب تیار ہو رہا ہے...'
              : isMuted
              ? 'Voice muted (tap Unmute to hear replies)'
              : 'Tap Start Talking below | بات شروع کرنے کے لیے بٹن دبائیں'}
          </p>

          {isListening && liveTranscript && (
            <p className="mt-2 max-w-md px-4 text-center text-sm text-pink-200 italic line-clamp-2">
              &ldquo;{liveTranscript}&rdquo;
            </p>
          )}
        </div>

        {/* Real-Time Dialogue Thread */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
          {dialogue.length === 0 && !isProcessing && (
            <div className="flex h-full flex-col items-center justify-center text-center px-6 py-8 text-sm text-slate-300 space-y-2">
              <p className="text-sm font-semibold text-slate-100">Voice Mode Ready</p>
              <p>Speak naturally about outfits, skincare, grooming, or tailoring in your own language.</p>
            </div>
          )}

          {dialogue.map((turn) => (
            <div
              key={turn.id}
              className={`flex flex-col ${turn.sender === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                  turn.sender === 'user'
                    ? 'rounded-br-xs bg-purple-600 text-[#F9FAFB]'
                    : 'rounded-bl-xs bg-slate-800 border border-slate-700 text-[#F9FAFB]'
                }`}
              >
                <div className="flex items-center gap-1.5 mb-1.5 text-sm text-slate-300">
                  <Sparkles size={13} className="text-purple-300" />
                  <span>{turn.sender === 'user' ? 'You' : 'PersonaGroom Live'}</span>
                  <span className="ml-auto">{turn.timestamp}</span>
                </div>
                <p className="leading-[1.85]">{stripAgentStateTags(turn.text)}</p>
              </div>
            </div>
          ))}

          {voiceError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
              {voiceError}
            </div>
          )}

          {isProcessing && (
            <div className="flex items-center gap-2 rounded-xl bg-slate-800/60 px-3.5 py-2.5 text-sm text-slate-200 w-fit">
              <RefreshCw size={15} className="animate-spin text-purple-400" />
              <span>Thinking of a simple answer...</span>
            </div>
          )}

          <div ref={turnsEndRef} />
        </div>

        {/* Mic, Stop Speaking / Mute & End Voice Call Controls */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 border-t border-slate-800 bg-slate-950 p-4">
          <button
            type="button"
            onClick={isListening ? stopVoiceTurn : startVoiceTurn}
            disabled={isProcessing}
            className={`flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold shadow-xl transition-all duration-200 cursor-pointer disabled:opacity-50 ${
              isListening
                ? 'bg-rose-600 hover:bg-rose-500 text-[#F9FAFB] scale-105'
                : 'bg-gradient-to-r from-purple-600 to-pink-600 hover:opacity-95 text-[#F9FAFB]'
            }`}
          >
            {isListening ? (
              <>
                <MicOff size={18} />
                <span>Stop &amp; Send</span>
              </>
            ) : (
              <>
                <Mic size={18} />
                <span>Start Talking</span>
              </>
            )}
          </button>

          {isPlayingAudio ? (
            <button
              type="button"
              onClick={handleStopSpeaking}
              className="flex items-center gap-1.5 rounded-full border border-amber-500/50 bg-amber-500/20 px-4 py-2.5 text-sm font-bold text-amber-200 hover:bg-amber-500/30 transition cursor-pointer"
            >
              <Square size={15} className="fill-current" />
              <span>Stop Speaking</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleToggleMute}
              className={`flex items-center gap-1.5 rounded-full border px-4 py-2.5 text-sm font-bold transition cursor-pointer ${
                isMuted
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                  : 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
              }`}
            >
              {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
              <span>{isMuted ? 'Unmute Voice' : 'Mute'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleEndVoiceCall}
            className="flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-950/60 px-4 py-2.5 text-sm font-bold text-rose-200 hover:bg-rose-900/70 transition cursor-pointer"
          >
            <PhoneOff size={15} />
            <span>End Voice Call</span>
          </button>
        </div>
      </div>
    </div>
  );
};
