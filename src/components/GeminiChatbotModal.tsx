import React, { useState, useRef, useEffect } from 'react';
import {
  Bot,
  Send,
  X,
  Sparkles,
  Search,
  ExternalLink,
  Zap,
  Crown,
  RefreshCw,
  MapPin,
  Paperclip,
  RotateCcw,
} from 'lucide-react';
import { Language, Gender, StyleSelection, AgeGroup, UploadedImageAttachment, AIProviderId } from '../types';
import { useAuth } from '../context/AuthContext';
import { saveChatMessageToFirestore } from '../lib/firestoreData';
import { MAX_CHAT_IMAGES, processImageFiles } from '../lib/imageUpload';
import { triggerHaptic } from '../lib/haptics';
import {
  executeChatStreamWithFailover,
  sanitizeFriendlyErrorMessage,
} from '../services/chatFailover';
import { getCachedGeoCoordsSync } from '../services/groomingApis';
import { MAX_CHAT_MESSAGE_LENGTH, sanitizeInput } from '../lib/security';
import {
  extractAndStripAgentState,
  ParsedAgentState,
  stripAgentStateTags,
} from '../utils/agentState';
import { StreamingMarkdown } from './StreamingMarkdown';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  gender: Gender;
  stylePreference?: StyleSelection | null;
  ageGroup: AgeGroup;
  onAgentStateSync?: (agentState: ParsedAgentState, info?: { userText?: string }) => void;
}

interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  images?: string[];
  modelUsed?: string;
  providerUsed?: AIProviderId;
  fallbackUsed?: boolean;
  disclaimer?: string;
  groundingSources?: { title: string; url: string }[];
  mapsSources?: { title: string; url: string; snippet?: string }[];
  searchQueries?: string[];
  timestamp: string;
  isStreaming?: boolean;
}

export const GeminiChatbotModal: React.FC<Props> = ({
  isOpen,
  onClose,
  language,
  gender,
  stylePreference,
  ageGroup,
  onAgentStateSync,
}) => {
  const { user } = useAuth();
  const [role, setRole] = useState<'trends' | 'places' | 'architect' | 'speed'>('trends');
  const [input, setInput] = useState('');
  const [attachedImages, setAttachedImages] = useState<UploadedImageAttachment[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [replacingIndex, setReplacingIndex] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const lastSendAtRef = useRef<number>(0);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  if (!isOpen) return null;

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadError(null);
    const { attachments, errors } = await processImageFiles(files, attachedImages.length, false);
    if (attachments.length > 0) {
      setAttachedImages((prev) => [...prev, ...attachments].slice(0, MAX_CHAT_IMAGES));
    }
    if (errors.length > 0) {
      setUploadError(errors[0]);
    }
  };

  const handleReplaceSelected = async (files: FileList | null) => {
    if (!files || files.length === 0 || replacingIndex === null) return;
    setUploadError(null);
    const targetIdx = replacingIndex;
    setReplacingIndex(null);
    const { attachments, errors } = await processImageFiles(files, 0, true);
    if (attachments.length > 0) {
      setAttachedImages((prev) => prev.map((item, idx) => (idx === targetIdx ? attachments[0] : item)));
    }
    if (errors.length > 0) {
      setUploadError(errors[0]);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const queryText = sanitizeInput(input, MAX_CHAT_MESSAGE_LENGTH);
    const nowMs = Date.now();
    if ((!queryText && attachedImages.length === 0) || loading) return;
    if (nowMs - lastSendAtRef.current < 2000) return;
    lastSendAtRef.current = nowMs;

    const effectiveText =
      queryText ||
      (attachedImages.length > 1
        ? `Look at these ${attachedImages.length} outfit or grooming photos and give me simple, friendly advice.`
        : 'Look at this photo and give me simple advice on my clothes, colors, and grooming.');

    const imagePayload = attachedImages.map((img) => img.dataUrl);

    const userMsg: ChatMessageItem = {
      id: 'msg_' + Date.now(),
      role: 'user',
      text: effectiveText,
      images: imagePayload.length > 0 ? imagePayload : undefined,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setAttachedImages([]);
    setUploadError(null);
    setLoading(true);

    if (user) {
      saveChatMessageToFirestore(user.uid, userMsg as any);
    }

    let streamMsgId: string | null = null;
    try {
      // 0ms non-blocking location coords lookup from cache
      let userLocation: { latitude: number; longitude: number } | undefined;
      if (role === 'places') {
        const cachedGeo = getCachedGeoCoordsSync();
        if (typeof cachedGeo?.lat === 'number' && typeof cachedGeo?.lon === 'number') {
          userLocation = {
            latitude: cachedGeo.lat,
            longitude: cachedGeo.lon,
          };
        }
      }

      const candidateBotId = 'msg_bot_' + Date.now();
      const timestampNow = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      const data = await executeChatStreamWithFailover(
        {
          messages: nextMessages.map((m) => ({ role: m.role, text: m.text })),
          images: imagePayload,
          role,
          gender: gender && gender !== 'auto' ? gender : undefined,
          ageGroup: ageGroup && ageGroup !== 'auto' ? ageGroup : undefined,
          stylePreference: stylePreference && stylePreference !== 'auto' ? stylePreference : undefined,
          language,
          userLocation,
        },
        {
          timeoutMs: 45000,
          onChunk: (accumulatedText) => {
            const visibleSoFar = stripAgentStateTags(accumulatedText);
            if (!streamMsgId) {
              streamMsgId = candidateBotId;
              setLoading(false);
              setMessages((prev) => [
                ...prev,
                {
                  id: candidateBotId,
                  role: 'assistant',
                  text: visibleSoFar,
                  timestamp: timestampNow,
                  isStreaming: true,
                },
              ]);
            } else {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === candidateBotId ? { ...m, text: visibleSoFar, isStreaming: true } : m
                )
              );
            }
          },
        }
      );

      if (!data || !data.reply) {
        throw new Error('Unable to reach the styling assistant right now. Please retry.');
      }

      const { cleanText, agentState: tagState } = extractAndStripAgentState(String(data.reply));
      const effectiveState: ParsedAgentState | null = data.agentState || tagState || null;
      if (effectiveState && onAgentStateSync) {
        onAgentStateSync(effectiveState, { userText: effectiveText });
      }

      const botMsg: ChatMessageItem = {
        id: streamMsgId || candidateBotId,
        role: 'assistant',
        text: cleanText,
        disclaimer: data.disclaimer,
        groundingSources: data.groundingSources || [],
        mapsSources: data.mapsSources || [],
        searchQueries: data.searchQueries || [],
        timestamp: data.timestamp || timestampNow,
        isStreaming: false,
      };

      if (streamMsgId) {
        setMessages((prev) => prev.map((m) => (m.id === streamMsgId ? botMsg : m)));
      } else {
        setMessages((prev) => [...prev, botMsg]);
      }
      triggerHaptic('responseComplete');

      if (user) {
        saveChatMessageToFirestore(user.uid, botMsg as any, undefined, botMsg.groundingSources);
      }
    } catch (err: any) {
      if (streamMsgId) {
        setMessages((prev) =>
          prev.map((m) => (m.id === streamMsgId ? { ...m, isStreaming: false } : m))
        );
      } else {
        const retryMsg: ChatMessageItem = {
          id: 'msg_err_' + Date.now(),
          role: 'assistant',
          text: sanitizeFriendlyErrorMessage(err?.message),
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setMessages((prev) => [...prev, retryMsg]);
        triggerHaptic('error');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative flex h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-purple-500/30 bg-slate-900 text-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/80 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-600/30 border border-purple-500/40 text-purple-300">
              <Bot size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-sm font-bold text-white">Trends &amp; Vision Stylist</h3>
              </div>
              <p className="text-sm text-slate-400">
                Live Couture Intelligence, Search, Google Maps &amp; Up to 4 Photo Uploads
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Role Switcher Toolbar */}
        <div className="flex items-center gap-1.5 border-b border-slate-800 bg-slate-950/40 px-5 py-2 overflow-x-auto">
          <span className="text-sm font-bold uppercase tracking-wider text-slate-400 shrink-0 mr-1">
            Stylist Role:
          </span>

          <button
            onClick={() => setRole('trends')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-medium transition cursor-pointer shrink-0 ${
              role === 'trends'
                ? 'bg-purple-600 text-white border border-purple-400 shadow-sm'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Search size={12} className="text-amber-400" />
            <span>Latest Styles (Google Search)</span>
          </button>

          <button
            onClick={() => setRole('places')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-medium transition cursor-pointer shrink-0 ${
              role === 'places'
                ? 'bg-purple-600 text-white border border-purple-400 shadow-sm'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <MapPin size={12} className="text-emerald-400" />
            <span>Shops &amp; Tailors (Google Maps)</span>
          </button>

          <button
            onClick={() => setRole('architect')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-medium transition cursor-pointer shrink-0 ${
              role === 'architect'
                ? 'bg-purple-600 text-white border border-purple-400 shadow-sm'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Crown size={12} className="text-yellow-400" />
            <span>Outfit &amp; Tailor Helper</span>
          </button>

          <button
            onClick={() => setRole('speed')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-medium transition cursor-pointer shrink-0 ${
              role === 'speed'
                ? 'bg-purple-600 text-white border border-purple-400 shadow-sm'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Zap size={12} className="text-cyan-400" />
            <span>Quick Answers</span>
          </button>
        </div>

        {/* Scrollable Message Thread (capped to latest 40 messages in DOM) */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && !loading && (
            <div className="flex h-full flex-col items-center justify-center text-center px-6 py-10 text-sm text-slate-400 space-y-1.5">
              <p className="font-semibold text-slate-200">Trends &amp; Vision Stylist Ready</p>
              <p>Ask about current trends, local Pakistani markets, tailoring details, or attach 1–4 photos.</p>
            </div>
          )}

          {messages.slice(-40).map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm shadow-md ${
                  m.role === 'user'
                    ? 'rounded-br-xs bg-gradient-to-r from-purple-600 to-pink-600 text-white'
                    : 'rounded-bl-xs border border-slate-700/80 bg-slate-800/90 text-slate-100'
                }`}
              >
                {m.role === 'assistant' && (
                  <div className="flex flex-wrap items-center gap-2 mb-1.5 border-b border-slate-700/60 pb-1">
                    <Sparkles size={12} className="text-purple-400" />
                    <span className="text-sm font-semibold text-purple-300">
                      PersonaGroom Trends Stylist
                    </span>
                    <span className="text-sm text-slate-400 ml-auto">{m.timestamp}</span>
                  </div>
                )}

                {m.images && m.images.length > 0 && (
                  <div className={`grid gap-1.5 mb-2 ${m.images.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
                    {m.images.map((src, idx) => (
                      <img
                        key={idx}
                        src={src}
                        alt={`Attachment ${idx + 1}`}
                        className="max-h-40 w-full rounded-lg object-cover border border-white/20"
                      />
                    ))}
                  </div>
                )}

                {m.role === 'assistant' ? (
                  <StreamingMarkdown
                    text={stripAgentStateTags(m.text)}
                    isRtl={/[\u0600-\u06FF]/.test(m.text)}
                    isStreaming={Boolean(m.isStreaming)}
                    className="text-slate-100"
                  />
                ) : (
                  <p className="whitespace-pre-wrap leading-relaxed">{stripAgentStateTags(m.text)}</p>
                )}

                {m.disclaimer && (
                  <p className="mt-2 rounded-lg border border-amber-500/30 bg-amber-950/30 px-2.5 py-1.5 text-sm text-amber-200 leading-relaxed">
                    {m.disclaimer}
                  </p>
                )}

                {/* Google Search Grounding Sources */}
                {m.groundingSources && m.groundingSources.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-slate-700/70">
                    <div className="flex items-center gap-1 text-sm font-semibold text-amber-300 mb-1.5">
                      <Search size={11} />
                      <span>Google Search Live Sources:</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {m.groundingSources.map((src, idx) => (
                        <a
                          key={idx}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 rounded-md bg-slate-900/90 border border-slate-700 px-2 py-0.5 text-sm text-slate-300 hover:text-white hover:border-amber-400/50 transition"
                        >
                          <span className="truncate max-w-[160px]">{src.title}</span>
                          <ExternalLink size={9} className="opacity-70" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Google Maps Grounded Place Links */}
                {m.mapsSources && m.mapsSources.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-slate-700/70">
                    <div className="flex items-center gap-1 text-sm font-semibold text-emerald-300 mb-1.5">
                      <MapPin size={11} />
                      <span>Verified Locations on Google Maps:</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {m.mapsSources.map((mp, idx) => (
                        <a
                          key={idx}
                          href={mp.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={mp.snippet || mp.title}
                          className="flex items-center gap-1 rounded-md bg-slate-900/90 border border-emerald-500/40 px-2 py-0.5 text-sm text-emerald-200 hover:text-white hover:border-emerald-400 transition"
                        >
                          <MapPin size={9} className="text-emerald-400 shrink-0" />
                          <span className="truncate max-w-[180px]">{mp.title}</span>
                          <ExternalLink size={9} className="opacity-70" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {m.role === 'user' && (
                <span className="text-sm text-slate-500 mt-1 mr-1">{m.timestamp}</span>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 rounded-xl bg-slate-800/70 border border-slate-700 p-3 max-w-[70%] text-slate-300 text-sm">
              <RefreshCw size={13} className="animate-spin text-purple-400" />
              <span>Crafting your look...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar with Multi-Image Support */}
        <form onSubmit={handleSend} className="border-t border-slate-800 bg-slate-950/90 p-3 space-y-2">
          {uploadError && (
            <div className="flex items-center justify-between rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-1.5 text-sm text-rose-200">
              <span>{uploadError}</span>
              <button type="button" onClick={() => setUploadError(null)} className="ml-2 text-rose-300 hover:text-white">
                <X size={12} />
              </button>
            </div>
          )}

          {attachedImages.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {attachedImages.map((img, idx) => (
                <div key={img.id} className="group relative rounded-lg border border-slate-700 bg-slate-900 p-0.5">
                  <img src={img.dataUrl} alt={img.name || `Upload ${idx + 1}`} className="h-14 w-14 rounded-md object-cover" />
                  <button
                    type="button"
                    onClick={() => {
                      setReplacingIndex(idx);
                      replaceInputRef.current?.click();
                    }}
                    title="Replace photo"
                    className="absolute -bottom-1 -left-1 rounded-full bg-slate-800 border border-slate-600 p-1 text-slate-200 hover:text-white shadow"
                  >
                    <RotateCcw size={10} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAttachedImages((prev) => prev.filter((item) => item.id !== img.id))}
                    title="Remove photo"
                    className="absolute -right-1 -top-1 rounded-full bg-rose-600 p-0.5 text-white hover:bg-rose-500 shadow"
                  >
                    <X size={10} />
                  </button>
                </div>
              ))}
              <span className="text-sm text-slate-400">
                {attachedImages.length}/{MAX_CHAT_IMAGES} photos
              </span>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            hidden
            onChange={(e) => {
              handleFilesSelected(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={replaceInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={(e) => {
              handleReplaceSelected(e.target.files);
              e.target.value = '';
            }}
          />

          <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 focus-within:border-purple-500 transition">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={attachedImages.length >= MAX_CHAT_IMAGES}
              title={`Attach up to ${MAX_CHAT_IMAGES} outfit/fabric photos (JPG, PNG, WEBP)`}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-purple-300 disabled:opacity-40 transition cursor-pointer"
            >
              <Paperclip size={16} />
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value.slice(0, MAX_CHAT_MESSAGE_LENGTH))}
              maxLength={MAX_CHAT_MESSAGE_LENGTH}
              placeholder={
                role === 'trends'
                  ? 'Ask what is popular right now, upload 1–4 photos, or ask market prices...'
                  : role === 'places'
                  ? 'Ask for good clothing shops, tailors, or markets near you...'
                  : role === 'architect'
                  ? 'Ask about simple cuts, cloth choices, or matching colors...'
                  : 'Ask any quick clothing or grooming question...'
              }
              className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-500 outline-none"
            />
            <button
              type="submit"
              disabled={loading || (!input.trim() && attachedImages.length === 0)}
              className="flex items-center justify-center rounded-lg bg-purple-600 p-2 text-white hover:bg-purple-500 disabled:opacity-40 transition cursor-pointer"
            >
              <Send size={15} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
