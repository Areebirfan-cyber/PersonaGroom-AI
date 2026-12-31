const FASHION_ALTERNATIVE_RE =
  /\b(?:outfit|outfits|kurta|shalwar|kameez|waistcoat|sherwani|shirt|suit|dress|dupattas?|lehenga|lehnga|beard|hair|skin|shoes)\b/i;

/**
 * Picks the best SpeechRecognition alternative (up to maxAlternatives = 3)
 * by preferring alternatives containing fashion/grooming vocabulary.
 */
export function pickBestSpeechAlternative(result: {
  length: number;
  [idx: number]: { transcript?: string } | undefined;
}): string {
  const count = Math.min(result?.length || 0, 5);
  if (count <= 0) return '';
  const first = String(result[0]?.transcript || '').trim();
  if (FASHION_ALTERNATIVE_RE.test(first)) return first;
  for (let i = 1; i < count; i++) {
    const candidate = String(result[i]?.transcript || '').trim();
    if (candidate && FASHION_ALTERNATIVE_RE.test(candidate)) {
      return candidate;
    }
  }
  return first;
}

/**
 * Normalizes common Roman Urdu / English STT glitches without breaking normal
 * Urdu phrasing like "aur phir..." outside outfit-noun contexts.
 */
export function normalizeVoiceTranscript(text: string): string {
  let out = String(text || '');
  if (!out) return '';
  out = out.replace(/\baur\s*f\.?\s*i\.?\s*r\.?\b/gi, 'outfit');
  out = out.replace(/\b(ek|acha|achcha|sa|naya|koi)\s+aur\s+phir\b/gi, '$1 outfit');
  out = out.replace(/\b(?:out\s+fit|art\s+fit|at\s+fit)\b/gi, 'outfit');
  out = out.replace(/\b(?:waste|west)\s*coat\b/gi, 'waistcoat');
  out = out.replace(/\b(?:salwar|shalwar)\s*kam(?:ee|i)z\b/gi, 'shalwar kameez');
  return out.replace(/\s{2,}/g, ' ').trim();
}
