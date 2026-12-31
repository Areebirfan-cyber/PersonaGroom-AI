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
    <div className="atelier-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-200">
      <div className="liquid-glass-card atelier-modal-enter relative flex h-[90vh] w-full max-w-2xl flex-col rounded-[26px] border border-border text-foreground shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="atelier-modal-header flex items-center justify-between px-4 sm:px-5 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/12 border border-primary/30 text-primary">
              <Bot size={16} />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-lg sm:text-xl font-bold leading-tight text-foreground truncate">
                Trends &amp; Vision Stylist
              </h3>
              <p className="text-xs text-muted-foreground truncate">
                Live Couture Intelligence, Search, Google Maps &amp; Up to 4 Photo Uploads
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="liquid-glass-pill rounded-xl border p-1.5 text-muted-foreground hover:text-foreground transition cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Role Switcher Toolbar */}
        <div className="flex items-center gap-1.5 border-b border-border/70 bg-secondary/40 px-4 py-2 overflow-x-auto no-scrollbar">
          <span className="text-[11px] font-semibold text-muted-foreground shrink-0 mr-1">
            Stylist Role:
          </span>

          <button
            onClick={() => setRole('trends')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer shrink-0 border ${
              role === 'trends'
                ? 'bg-gradient-brand text-primary-foreground border-transparent shadow-sm'
                : 'liquid-glass-subcard border-border text-foreground hover:border-primary/45'
            }`}
          >
            <Search size={12} />
            <span>Latest Styles (Google Search)</span>
          </button>

          <button
            onClick={() => setRole('places')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer shrink-0 border ${
              role === 'places'
                ? 'bg-gradient-brand text-primary-foreground border-transparent shadow-sm'
                : 'liquid-glass-subcard border-border text-foreground hover:border-primary/45'
            }`}
          >
            <MapPin size={12} />
            <span>Shops &amp; Tailors (Google Maps)</span>
          </button>

          <button
            onClick={() => setRole('architect')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer shrink-0 border ${
              role === 'architect'
                ? 'bg-gradient-brand text-primary-foreground border-transparent shadow-sm'
                : 'liquid-glass-subcard border-border text-foreground hover:border-primary/45'
            }`}
          >
            <Crown size={12} />
            <span>Outfit &amp; Tailor Helper</span>
          </button>

          <button
            onClick={() => setRole('speed')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer shrink-0 border ${
              role === 'speed'
                ? 'bg-gradient-brand text-primary-foreground border-transparent shadow-sm'
                : 'liquid-glass-subcard border-border text-foreground hover:border-primary/45'
            }`}
          >
            <Zap size={12} />
            <span>Quick Answers</span>
          </button>
        </div>

        {/* Scrollable Message Thread (capped to latest 40 messages in DOM) */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
          {messages.length === 0 && !loading && (
            <div className="flex h-full flex-col items-center justify-center text-center px-6 py-10 text-sm text-muted-foreground space-y-1.5">
              <p className="font-display text-lg font-bold text-foreground">Trends &amp; Vision Stylist Ready</p>
              <p className="max-w-md text-xs sm:text-sm">Ask about current trends, local Pakistani markets, tailoring details, or attach 1–4 photos.</p>
            </div>
          )}

          {messages.slice(-40).map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm shadow-sm ${
                  m.role === 'user'
                    ? 'liquid-glass-bubble-user rounded-br-sm border border-primary/35 text-primary-foreground'
                    : 'liquid-glass-subcard rounded-bl-sm border border-border text-foreground'
                }`}
              >
                {m.role === 'assistant' && (
                  <div className="flex flex-wrap items-center gap-2 mb-1.5 border-b border-border/60 pb-1">
                    <Sparkles size={12} className="text-primary" />
                    <span className="text-xs font-semibold text-primary">
                      PersonaGroom Trends Stylist
                    </span>
                    <span className="text-xs text-muted-foreground ml-auto tabular-nums">{m.timestamp}</span>
                  </div>
                )}

                {m.images && m.images.length > 0 && (
                  <div className={`grid gap-1.5 mb-2 ${m.images.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
                    {m.images.map((src, idx) => (
                      <img
                        key={idx}
                        src={src}
                        alt={`Attachment ${idx + 1}`}
                        className="max-h-40 w-full rounded-lg object-cover border border-border/70"
                      />
                    ))}
                  </div>
                )}

                {m.role === 'assistant' ? (
                  <StreamingMarkdown
                    text={stripAgentStateTags(m.text)}
                    isRtl={/[\u0600-\u06FF]/.test(m.text)}
                    isStreaming={Boolean(m.isStreaming)}
                    className="text-foreground"
                  />
                ) : (
                  <p className="whitespace-pre-wrap leading-relaxed">{stripAgentStateTags(m.text)}</p>
                )}

                {m.disclaimer && (
                  <p className="mt-2 rounded-lg border border-border bg-secondary/55 px-2.5 py-1.5 text-xs text-foreground/85 leading-relaxed">
                    {m.disclaimer}
                  </p>
                )}

                {/* Google Search Grounding Sources */}
                {m.groundingSources && m.groundingSources.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-border/60">
                    <div className="flex items-center gap-1 text-xs font-semibold text-primary mb-1.5">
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
                          className="flex items-center gap-1 rounded-md liquid-glass-pill border border-border px-2 py-0.5 text-xs text-foreground hover:border-primary/50 transition"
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
                  <div className="mt-3 pt-2.5 border-t border-border/60">
                    <div className="flex items-center gap-1 text-xs font-semibold text-primary mb-1.5">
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
                          className="liquid-glass-pill flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-xs text-foreground hover:border-primary/50 hover:text-primary transition"
                        >
                          <MapPin size={9} className="shrink-0 text-primary" />
                          <span className="truncate max-w-[180px]">{mp.title}</span>
                          <ExternalLink size={9} className="opacity-70" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {m.role === 'user' && (
                <span className="text-xs text-muted-foreground mt-1 mr-1 tabular-nums">{m.timestamp}</span>
              )}
            </div>
          ))}

          {loading && (
            <div className="liquid-glass-subcard flex items-center gap-2 rounded-xl border border-border px-3.5 py-2.5 max-w-[70%] text-muted-foreground text-sm">
              <RefreshCw size={13} className="animate-spin text-primary" />
              <span>Crafting your look...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar with Multi-Image Support */}
        <form onSubmit={handleSend} className="atelier-modal-footer p-3 space-y-2">
          {uploadError && (
            <div className="liquid-glass-subcard flex items-center justify-between rounded-lg border border-foreground/25 bg-foreground/[0.06] px-3 py-1.5 text-sm text-foreground">
              <span>{uploadError}</span>
              <button type="button" onClick={() => setUploadError(null)} className="ml-2 hover:opacity-75">
                <X size={12} />
              </button>
            </div>
          )}

          {attachedImages.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {attachedImages.map((img, idx) => (
                <div key={img.id} className="group relative rounded-lg border border-border bg-secondary/60 p-0.5">
                  <img src={img.dataUrl} alt={img.name || `Upload ${idx + 1}`} className="h-14 w-14 rounded-md object-cover" />
                  <button
                    type="button"
                    onClick={() => {
                      setReplacingIndex(idx);
                      replaceInputRef.current?.click();
                    }}
                    title="Replace photo"
                    className="absolute -bottom-1 -left-1 rounded-full bg-secondary border border-border p-1 text-foreground hover:text-primary shadow"
                  >
                    <RotateCcw size={10} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAttachedImages((prev) => prev.filter((item) => item.id !== img.id))}
                    title="Remove photo"
                    className="absolute -right-1 -top-1 rounded-full bg-foreground p-0.5 text-background hover:opacity-80 shadow cursor-pointer"
                  >
                    <X size={10} />
                  </button>
                </div>
              ))}
              <span className="text-xs text-muted-foreground tabular-nums">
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

          <div className="liquid-glass-input flex items-center gap-2 rounded-2xl border px-3 py-1.5 focus-within:border-primary/60 transition">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={attachedImages.length >= MAX_CHAT_IMAGES}
              title={`Attach up to ${MAX_CHAT_IMAGES} outfit/fabric photos (JPG, PNG, WEBP)`}
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary/70 hover:text-primary disabled:opacity-40 transition cursor-pointer"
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
              className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
            />
            <button
              type="submit"
              disabled={loading || (!input.trim() && attachedImages.length === 0)}
              className="atelier-cta-sheen flex items-center justify-center rounded-xl bg-gradient-brand p-2 text-primary-foreground shadow-sm hover:opacity-92 disabled:opacity-40 transition cursor-pointer"
            >
              <Send size={15} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
