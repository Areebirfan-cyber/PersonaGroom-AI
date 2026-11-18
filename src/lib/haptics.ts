import type { ResponseType } from '../types';

export type HapticPatternType =
  | 'light'
  | 'responseComplete'
  | 'outfitReady'
  | 'imageReady'
  | 'error';

export const HAPTIC_PATTERNS: Record<HapticPatternType, number | number[]> = {
  light: 12,
  responseComplete: [14, 35, 22],
  outfitReady: [12, 32, 18, 32, 24],
  imageReady: [10, 28, 26],
  error: [28, 40, 28],
};

function canVibrate(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
      return false;
    }
    return typeof navigator.vibrate === 'function';
  } catch {
    return false;
  }
}

/**
 * Triggers a short, distinct haptic pattern via the browser Vibration API.
 * Respects reduced-motion accessibility preferences and unsupported platforms.
 */
export function triggerHaptic(type: HapticPatternType = 'light'): boolean {
  if (!canVibrate()) {
    return false;
  }
  try {
    return navigator.vibrate(HAPTIC_PATTERNS[type] ?? HAPTIC_PATTERNS.light);
  } catch {
    return false;
  }
}

/**
 * Triggers a distinct completion pattern tailored to the type of AI response
 * added to the chat stream.
 */
export function triggerAiResponseHaptic(responseType?: ResponseType): boolean {
  if (responseType === 'outfit_recommendation') {
    return triggerHaptic('outfitReady');
  }
  return triggerHaptic('responseComplete');
}

export function stopHaptics(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return false;
  }
  try {
    return navigator.vibrate(0);
  } catch {
    return false;
  }
}

export const hapticsService = {
  isSupported: canVibrate,
  trigger: triggerHaptic,
  onAiResponse: triggerAiResponseHaptic,
  stop: stopHaptics,
  patterns: HAPTIC_PATTERNS,
} as const;
