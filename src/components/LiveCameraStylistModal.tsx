import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Camera,
  SwitchCamera,
  RotateCcw,
  X,
  Upload,
  Check,
  Sparkles,
  Download,
  Timer,
  Grid3X3,
  AlertTriangle,
  RefreshCw,
  Shirt,
} from 'lucide-react';
import { triggerHaptic } from '../lib/haptics';
import { processImageFiles } from '../lib/imageUpload';
import { Language } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  onAttachPhoto: (dataUrl: string) => void;
  onAnalyzePhoto: (dataUrl: string) => void;
  onTryOnPhoto?: (dataUrl: string) => void;
}

type CameraStatus =
  | 'idle'
  | 'requesting'
  | 'live'
  | 'preview'
  | 'error';

type CameraErrorKind =
  | 'permission_denied'
  | 'not_found'
  | 'in_use'
  | 'unsupported'
  | 'unknown';

export const LiveCameraStylistModal: React.FC<Props> = ({
  isOpen,
  onClose,
  language,
  onAttachPhoto,
  onAnalyzePhoto,
  onTryOnPhoto,
}) => {
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('user');
  const [status, setStatus] = useState<CameraStatus>('idle');
  const [errorKind, setErrorKind] = useState<CameraErrorKind | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [capturedDataUrl, setCapturedDataUrl] = useState<string | null>(null);
  const [captureDimensions, setCaptureDimensions] = useState<{ w: number; h: number } | null>(null);
  const [showGuide, setShowGuide] = useState<boolean>(true);
  const [timerSeconds, setTimerSeconds] = useState<0 | 3 | 5>(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [flashActive, setFlashActive] = useState<boolean>(false);
  const [videoDeviceCount, setVideoDeviceCount] = useState<number>(0);
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const mountedRef = useRef<boolean>(false);

  const stopCameraStream = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdown(null);

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore track stop failures
        }
      });
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const refreshVideoDeviceCount = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cameras = devices.filter((d) => d.kind === 'videoinput');
      if (mountedRef.current) {
        setVideoDeviceCount(cameras.length);
      }
    } catch {
      // ignore enumerateDevices errors
    }
  }, []);

  const startCamera = useCallback(
    async (requestedFacing: 'environment' | 'user') => {
      stopCameraStream();
      setCapturedDataUrl(null);
      setCaptureDimensions(null);
      setErrorKind(null);
      setErrorMessage('');
      setCameraNotice(null);

      if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus('error');
        setErrorKind('unsupported');
        setErrorMessage(
          typeof window !== 'undefined' && !window.isSecureContext
            ? 'Live camera requires a secure HTTPS connection. You can still upload a photo below.'
            : 'Camera access is not supported in this browser. Upload an outfit photo instead.'
        );
        return;
      }

      setStatus('requesting');

      let stream: MediaStream | null = null;
      const candidateConstraints: MediaStreamConstraints[] = [
        {
          video: {
            facingMode: requestedFacing === 'user' ? 'user' : { exact: 'environment' },
            width: { ideal: 1024 },
            height: { ideal: 1365 },
          },
          audio: false,
        },
        {
          video: {
            facingMode: { ideal: requestedFacing },
            width: { ideal: 1024 },
            height: { ideal: 1365 },
          },
          audio: false,
        },
        {
          video: true,
          audio: false,
        },
      ];

      let lastErr: any = null;
      for (const constraints of candidateConstraints) {
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          break;
        } catch (err: any) {
          lastErr = err;
          const name = String(err?.name || '');
          // Stop trying fallbacks immediately if user denied permission or camera is in use
          if (
            name === 'NotAllowedError' ||
            name === 'PermissionDeniedError' ||
            name === 'SecurityError' ||
            name === 'NotReadableError' ||
            name === 'TrackStartError'
          ) {
            break;
          }
        }
      }

      if (!mountedRef.current || !isOpen) {
        if (stream) {
          stream.getTracks().forEach((t) => t.stop());
        }
        return;
      }

      if (!stream) {
        const name = String(lastErr?.name || '');
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
          setErrorKind('permission_denied');
          setErrorMessage(
            'Camera permission was denied. Allow camera access in your browser site settings and tap Retry, or upload a photo.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
          setErrorKind('not_found');
          setErrorMessage(
            'No compatible camera was detected on this device. You can upload an outfit photo directly instead.'
          );
        } else if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
          setErrorKind('in_use');
          setErrorMessage(
            'Your camera appears busy in another app or browser tab. Close the other camera app and tap Retry.'
          );
        } else {
          setErrorKind('unknown');
          setErrorMessage(lastErr?.message || 'Unable to start camera preview. Please try again or upload a photo.');
        }
        setStatus('error');
        return;
      }

      streamRef.current = stream;

      let detectedCount = 0;
      if (navigator.mediaDevices?.enumerateDevices) {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          detectedCount = devices.filter((d) => d.kind === 'videoinput').length;
          if (mountedRef.current) setVideoDeviceCount(detectedCount);
        } catch {
          // ignore
        }
      }

      // Detect active facing mode from track settings when supported
      const videoTrack = stream.getVideoTracks()[0];
      const trackSettings = videoTrack?.getSettings?.();
      if (trackSettings?.facingMode === 'user' || trackSettings?.facingMode === 'environment') {
        if (trackSettings.facingMode !== requestedFacing && detectedCount <= 1 && mountedRef.current) {
          setCameraNotice('Single camera detected on this device — using active lens.');
        }
        setFacingMode(trackSettings.facingMode);
      } else {
        setFacingMode(requestedFacing);
      }

      const videoEl = videoRef.current;
      if (videoEl) {
        videoEl.srcObject = stream;
        // Wait briefly for video metadata/dimensions on slower mobile or desktop webcams
        if (videoEl.readyState < 2 || videoEl.videoWidth === 0) {
          await new Promise<void>((resolve) => {
            let settled = false;
            const finish = () => {
              if (settled) return;
              settled = true;
              videoEl.removeEventListener('loadedmetadata', finish);
              videoEl.removeEventListener('loadeddata', finish);
              resolve();
            };
            videoEl.addEventListener('loadedmetadata', finish);
            videoEl.addEventListener('loadeddata', finish);
            window.setTimeout(finish, 1500);
          });
        }
        try {
          await videoEl.play();
        } catch {
          // play() may resolve on loadedmetadata in some mobile webviews
        }
      }

      if (mountedRef.current && isOpen) {
        setStatus('live');
      }
    },
    [isOpen, refreshVideoDeviceCount, stopCameraStream]
  );

  useEffect(() => {
    mountedRef.current = true;
    if (isOpen) {
      startCamera(facingMode);
    } else {
      stopCameraStream();
      setCapturedDataUrl(null);
      setStatus('idle');
    }

    return () => {
      mountedRef.current = false;
      stopCameraStream();
    };
    // Only restart automatically when modal opens/closes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const compressDataUrlToJpeg800 = useCallback((rawUrl: string): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const scale = img.width > 800 ? 800 / img.width : 1;
          const targetW = Math.max(1, Math.round(img.width * scale));
          const targetH = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          resolve(canvas.toDataURL('image/jpeg', 0.7));
        } catch {
          resolve(rawUrl);
        } finally {
          img.onload = null;
          img.onerror = null;
          img.src = '';
        }
      };
      img.onerror = () => {
        img.onload = null;
        img.onerror = null;
        img.src = '';
        resolve(rawUrl);
      };
      img.src = rawUrl;
    });
  }, []);

  const executeCapture = useCallback(() => {
    try {
      const videoEl = videoRef.current;
      if (!videoEl || videoEl.videoWidth === 0 || videoEl.videoHeight === 0) {
        setErrorKind('unknown');
        setErrorMessage('Camera frame is not ready yet. Please wait a moment and try again.');
        return;
      }

      const rawW = videoEl.videoWidth;
      const rawH = videoEl.videoHeight;
      const scale = rawW > 800 ? 800 / rawW : 1;
      const targetW = Math.max(1, Math.round(rawW * scale));
      const targetH = Math.max(1, Math.round(rawH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setErrorKind('unknown');
        setErrorMessage('Unable to capture video frame on this browser. Please upload a photo from gallery instead.');
        return;
      }

      ctx.drawImage(videoEl, 0, 0, targetW, targetH);

      const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.7);
      triggerHaptic('outfitReady');

      stopCameraStream();
      setCapturedDataUrl(null);
      onAnalyzePhoto(jpegDataUrl);
      onClose();
    } catch {
      stopCameraStream();
      setStatus('error');
      setErrorKind('unknown');
      setErrorMessage('Unable to process camera capture. Please upload a photo from your gallery instead.');
    }
  }, [facingMode, onAnalyzePhoto, onClose, stopCameraStream]);

  const handleCaptureClick = () => {
    if (status !== 'live') return;
    if (countdown !== null) {
      if (countdownTimerRef.current !== null) {
        window.clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
      }
      setCountdown(null);
      return;
    }

    if (timerSeconds === 0) {
      executeCapture();
      return;
    }

    triggerHaptic('light');
    let remaining: number = timerSeconds;
    setCountdown(remaining);
    countdownTimerRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        if (countdownTimerRef.current !== null) {
          window.clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        setCountdown(null);
        executeCapture();
      } else {
        setCountdown(remaining);
      }
    }, 1000);
  };

  const handleFlipCamera = () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    triggerHaptic('light');
    setFacingMode(nextFacing);
    startCamera(nextFacing);
  };

  const handleRetake = () => {
    triggerHaptic('light');
    startCamera(facingMode);
  };

  const handleFallbackUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    try {
      if (files && files.length > 0) {
        const { attachments, errors } = await processImageFiles(files, 0, true);
        if (attachments.length > 0) {
          const compressed = await compressDataUrlToJpeg800(attachments[0].dataUrl);
          stopCameraStream();
          setCapturedDataUrl(null);
          setErrorKind(null);
          setErrorMessage('');
          triggerHaptic('outfitReady');
          onAnalyzePhoto(compressed);
          onClose();
        } else if (errors.length > 0) {
          setErrorKind('unknown');
          setErrorMessage(errors[0]);
        }
      }
    } catch {
      setErrorKind('unknown');
      setErrorMessage('Unable to read that photo. Please try a JPG or PNG image.');
    }
    e.target.value = '';
  };

  const handleCloseModal = () => {
    stopCameraStream();
    setCapturedDataUrl(null);
    onClose();
  };

  if (!isOpen) return null;

  const isUrdu = [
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
  ].includes(language);
  const isBilingual = language === 'en_ur';
  const labels = {
    title: isUrdu
      ? 'لائیو اسٹائلسٹ کیمرہ'
      : isBilingual
      ? 'Live Camera | لائیو کیمرہ'
      : 'Live Stylist Camera',
    subtitle: isUrdu
      ? 'اپنے لباس اور انداز کا فوری AI اسٹائل و گرومنگ تجزیہ کروائیں'
      : isBilingual
      ? 'Instant AI outfit & grooming audit | فوری اسٹائل اور گرومنگ تجزیہ'
      : 'Live preview for instant AI outfit, color, grooming & Darzi tailoring analysis',
    capture: isUrdu
      ? 'تصویر کھینچیں اور تجزیہ کروائیں'
      : isBilingual
      ? 'Capture & Analyze | تصویر کھینچیں'
      : 'Capture & Analyze My Look',
    retake: isUrdu ? 'دوبارہ کھینچیں' : isBilingual ? 'Retake | دوبارہ' : 'Retake',
    analyze: isUrdu ? 'AI اسٹائلسٹ سے تجزیہ کروائیں' : isBilingual ? 'Analyze Look | تجزیہ کریں' : 'Analyze Outfit with AI',
    attach: isUrdu ? 'چیٹ میں شامل کریں' : isBilingual ? 'Attach | شامل کریں' : 'Attach to Chat',
  };

  return (
    <div
      className="atelier-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Live Stylist Camera"
      onClick={handleCloseModal}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass-card atelier-modal-enter relative flex max-h-[94dvh] sm:max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[26px] border border-border text-foreground shadow-2xl"
      >
        {/* Header */}
        <div className="atelier-modal-header flex items-center justify-between gap-3 px-4 py-3 sm:px-5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-primary/35 bg-primary/12 text-primary">
              <Camera size={16} strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-foreground truncate">
                  {labels.title}
                </h2>
                <span className="hidden sm:inline-flex rounded-full border border-primary/30 bg-primary/12 px-2.5 py-0.5 text-xs font-semibold text-primary">
                  {status === 'preview' ? 'Preview' : facingMode === 'user' ? 'Front Mirror' : 'Rear Camera'}
                </span>
              </div>
              <p className="text-xs text-muted-foreground truncate">{labels.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseModal}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-secondary/70 text-muted-foreground hover:border-primary/45 hover:text-foreground transition cursor-pointer"
            aria-label="Close Live Stylist Camera"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        {/* Hidden gallery photo upload fallback */}
        <input
          ref={uploadInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={handleFallbackUpload}
        />

        {/* Scrollable Camera & Preview Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-6 space-y-3.5">
          {/* Non-blocking Notice / Error Toast inside Live/Preview View */}
          {(cameraNotice || (errorMessage && status !== 'error')) && (
            <div className="liquid-glass-subcard flex items-center justify-between gap-2 rounded-2xl border border-border px-3.5 py-2.5 text-sm font-medium text-foreground">
              <span>{errorMessage || cameraNotice}</span>
              <button
                type="button"
                onClick={() => {
                  setCameraNotice(null);
                  if (status !== 'error') setErrorMessage('');
                }}
                className="shrink-0 rounded-lg p-1 hover:bg-white/10 cursor-pointer"
                aria-label="Dismiss notice"
              >
                <X size={14} />
              </button>
            </div>
          )}
          {/* Top Viewfinder Quick Utility Row */}
          {status !== 'preview' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleFlipCamera}
                  disabled={status === 'requesting'}
                  className="liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-sm font-semibold text-foreground hover:border-primary/50 hover:text-primary disabled:opacity-45 cursor-pointer"
                  title={
                    videoDeviceCount > 1
                      ? 'Switch between Front and Rear cameras'
                      : 'Toggle Front / Rear camera preference'
                  }
                >
                  <SwitchCamera size={15} strokeWidth={1.75} />
                  <span>{facingMode === 'environment' ? 'Front Camera' : 'Rear Camera'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const order: Array<0 | 3 | 5> = [0, 3, 5];
                    const next = order[(order.indexOf(timerSeconds) + 1) % order.length];
                    setTimerSeconds(next);
                    triggerHaptic('light');
                  }}
                  className={`liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold cursor-pointer ${
                    timerSeconds > 0
                      ? 'border-primary/50 bg-primary/15 text-primary'
                      : 'border-border text-muted-foreground hover:text-foreground'
                  }`}
                  title="Self-timer for full-body stand or mirror shots"
                >
                  <Timer size={15} strokeWidth={1.75} />
                  <span>{timerSeconds === 0 ? 'Timer: Off' : `Timer: ${timerSeconds}s`}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowGuide((g) => !g)}
                  className={`liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold cursor-pointer ${
                    showGuide
                      ? 'border-primary/50 bg-primary/15 text-primary'
                      : 'border-border text-muted-foreground hover:text-foreground'
                  }`}
                  title="Toggle full-outfit framing guide"
                >
                  <Grid3X3 size={15} strokeWidth={1.75} />
                  <span>Framing Guide</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-sm font-semibold text-foreground hover:border-primary/45 hover:text-primary cursor-pointer"
              >
                <Upload size={15} strokeWidth={1.75} />
                <span>Upload Photo</span>
              </button>
            </div>
          )}

          {/* Main Responsive Viewfinder / Preview Frame */}
          <div className="relative mx-auto flex aspect-[3/4] max-h-[54dvh] sm:max-h-[56vh] w-full max-w-[430px] items-center justify-center overflow-hidden rounded-3xl border border-border bg-black/85 shadow-inner">
            {/* Live Video Feed (mounted always when not previewing so ref attaches reliably) */}
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-cover transition-opacity duration-300 ${
                status === 'live' ? 'opacity-100' : 'opacity-0 pointer-events-none absolute inset-0'
              } ${facingMode === 'user' ? '-scale-x-100' : ''}`}
            />

            {/* Full-Outfit Framing Silhouette Guide Overlay */}
            {status === 'live' && showGuide && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-between p-4 sm:p-5">
                <div className="flex w-full items-center justify-between text-sm font-semibold uppercase tracking-widest text-[#FAF6F0]/85">
                  <span className="rounded-full bg-[#090A0D]/72 px-2.5 py-0.5 backdrop-blur-md border border-[#D6B36A]/30">
                    Head &amp; Shoulders
                  </span>
                  <span className="rounded-full bg-[#090A0D]/72 px-2.5 py-0.5 backdrop-blur-md border border-[#D6B36A]/30">
                    Full Outfit Frame
                  </span>
                </div>

                <div className="relative h-[74%] w-[64%] rounded-3xl border border-dashed border-[#FAF6F0]/40">
                  <div className="absolute -left-px -top-px h-5 w-5 rounded-tl-2xl border-l-2 border-t-2 border-[#D6B36A]" />
                  <div className="absolute -right-px -top-px h-5 w-5 rounded-tr-2xl border-r-2 border-t-2 border-[#D6B36A]" />
                  <div className="absolute -bottom-px -left-px h-5 w-5 rounded-bl-2xl border-b-2 border-l-2 border-[#D6B36A]" />
                  <div className="absolute -bottom-px -right-px h-5 w-5 rounded-br-2xl border-b-2 border-r-2 border-[#D6B36A]" />
                </div>

                <span className="rounded-full bg-[#090A0D]/72 px-3 py-0.5 text-sm font-medium text-[#FAF6F0]/85 backdrop-blur-md border border-[#D6B36A]/30">
                  Keep shoes &amp; full outfit inside frame
                </span>
              </div>
            )}

            {/* Self-Timer Countdown Overlay */}
            {countdown !== null && (
              <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#090A0D]/45 backdrop-blur-[2px]">
                <span className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#D6B36A] bg-[#090A0D]/80 font-display text-sm font-bold text-[#FAF6F0] shadow-xl">
                  {countdown}
                </span>
                <span className="mt-2 text-sm font-semibold uppercase tracking-widest text-[#FAF6F0]/90">
                  Hold Pose...
                </span>
              </div>
            )}

            {/* Shutter Flash */}
            {flashActive && <div className="pointer-events-none absolute inset-0 z-30 bg-white/80 transition-opacity" />}

            {/* Requesting Permission State */}
            {status === 'requesting' && (
              <div className="flex flex-col items-center justify-center gap-3 p-6 text-center text-[#FAF6F0]">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#D6B36A]/28 bg-white/10">
                  <RefreshCw size={22} className="animate-spin text-[#D6B36A]" />
                </span>
                <div className="space-y-1">
                  <p className="text-sm font-semibold">Starting Live Camera...</p>
                  <p className="text-sm text-[#A8A39B] max-w-xs">
                    Please allow camera permission when prompted by your browser.
                  </p>
                </div>
              </div>
            )}

            {/* Permission / Camera Error State */}
            {status === 'error' && (
              <div className="flex flex-col items-center justify-center gap-3.5 p-6 text-center text-[#FAF6F0]">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#D6B36A]/30 bg-white/10 text-[#DFC07A]">
                  <AlertTriangle size={22} strokeWidth={1.75} />
                </span>
                <div className="space-y-1.5 max-w-xs">
                  <p className="text-sm font-semibold">
                    {errorKind === 'permission_denied'
                      ? 'Camera Access Needed'
                      : errorKind === 'not_found'
                      ? 'Camera Not Found'
                      : errorKind === 'in_use'
                      ? 'Camera Busy'
                      : 'Camera Unavailable'}
                  </p>
                  <p className="text-sm leading-relaxed text-[#A8A39B]">{errorMessage}</p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => startCamera(facingMode)}
                    className="atelier-cta-sheen inline-flex items-center gap-1.5 rounded-full bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition hover:opacity-92 cursor-pointer"
                  >
                    <RefreshCw size={15} />
                    <span>Retry Camera</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => uploadInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#D6B36A]/35 bg-white/10 px-4 py-2 text-sm font-semibold text-[#FAF6F0] hover:bg-white/20 transition cursor-pointer"
                  >
                    <Upload size={15} />
                    <span>Upload Photo from Gallery</span>
                  </button>
                </div>
              </div>
            )}

            {/* Captured Photo Preview State */}
            {status === 'preview' && capturedDataUrl && (
              <div className="relative flex h-full w-full items-center justify-center bg-[#090A0D]">
                <img
                  src={capturedDataUrl}
                  alt="Captured full-outfit snapshot"
                  className="h-full w-full object-contain"
                />
                {captureDimensions && (
                  <span className="absolute bottom-3 left-3 rounded-full border border-[#D6B36A]/30 bg-[#090A0D]/76 px-2.5 py-0.5 text-sm font-semibold text-[#FAF6F0] backdrop-blur-md tabular-nums">
                    {captureDimensions.w} × {captureDimensions.h}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Action Footer */}
        <div className="atelier-modal-footer px-4 py-3 sm:px-5 shrink-0">
          {status === 'preview' && capturedDataUrl ? (
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleRetake}
                  className="liquid-glass-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground hover:border-primary/50 hover:text-primary cursor-pointer"
                >
                  <RotateCcw size={15} strokeWidth={1.75} />
                  <span>{labels.retake}</span>
                </button>

                <a
                  href={capturedDataUrl}
                  download={`personagroom-live-outfit-${Date.now()}.jpg`}
                  className="liquid-glass-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground hover:border-primary/45"
                >
                  <Download size={15} strokeWidth={1.75} />
                  <span>Save Photo</span>
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    onAttachPhoto(capturedDataUrl);
                    handleCloseModal();
                  }}
                  className="liquid-glass-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground hover:border-primary/50 hover:text-primary cursor-pointer"
                >
                  <Check size={15} strokeWidth={1.75} />
                  <span>{labels.attach}</span>
                </button>

                {onTryOnPhoto && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      onTryOnPhoto(capturedDataUrl);
                      handleCloseModal();
                    }}
                    className="liquid-glass-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-primary/40 bg-primary/12 px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/20 cursor-pointer"
                  >
                    <Shirt size={15} strokeWidth={1.75} />
                    <span>Try On Outfits</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('outfitReady');
                    onAnalyzePhoto(capturedDataUrl);
                    handleCloseModal();
                  }}
                  className="atelier-cta-sheen inline-flex min-h-[44px] flex-1 sm:flex-none justify-center items-center gap-1.5 rounded-full bg-gradient-brand px-5 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition hover:opacity-92 cursor-pointer"
                >
                  <Sparkles size={16} strokeWidth={1.75} />
                  <span>{labels.analyze}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs sm:text-sm text-muted-foreground min-w-0 flex-1">
                {status === 'live'
                  ? 'Stand in good lighting so your outfit and colors are clear.'
                  : 'Use live camera or upload an existing outfit photo.'}
              </p>

              <div className="flex flex-wrap items-center justify-end gap-2 ml-auto">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="liquid-glass-pill inline-flex min-h-[40px] items-center rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground hover:border-primary/40 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleCaptureClick}
                  disabled={status !== 'live'}
                  className="atelier-cta-sheen inline-flex min-h-[40px] justify-center items-center gap-1.5 rounded-full bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground shadow-md transition hover:opacity-92 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles size={15} strokeWidth={1.75} className="shrink-0" />
                  <span>{countdown !== null ? `Cancel Timer (${countdown}s)` : labels.capture}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
