import { TripResult } from './find-rides';
import { Language } from './i18n';

export interface SpokenSegment {
  /** Which leg index this segment corresponds to (-1 for intro/outro). */
  legIndex: number;
  /** Type of step for subtle live highlighting in the UI. */
  kind: 'intro' | 'walk_before' | 'ride' | 'walk_after' | 'outro';
  /** Natural conversational sentence ready for TTS. */
  text: string;
}

/**
 * Normalize route codes so TTS pronounces "6C" as "6 C" instead of "sixty" or "6c",
 * and "1N" as "1 N".
 */
export function speakableRouteCode(code: string): string {
  return code
    .trim()
    .toUpperCase()
    .replace(/(\d+)([A-Z]+)/g, '$1 $2');
}

/**
 * Clean place names and route titles so TTS sounds natural instead of reading
 * raw dashes, abbreviations, or acronyms awkwardly.
 */
export function formatPlaceForSpeech(
  raw: string,
  lang: Language = 'en'
): string {
  const connector = lang === 'ceb' ? ' padulong ' : ' to ';
  return raw
    .replace(/\bMSU-IIT\b/gi, 'M S U, I I T')
    .replace(/\bPUJ\b/gi, 'jeepney')
    .replace(/\bICNHS\b/gi, 'Iligan City National High School')
    .replace(/\bBrgy(?:\.|\b)/gi, 'Barangay')
    .replace(/\bSt\.?\s+/gi, 'Saint ')
    .replace(/\bAve(?:\.|\b)/gi, 'Avenue')
    .replace(/\bBlvd(?:\.|\b)/gi, 'Boulevard')
    .replace(/\bExt(?:\.|\b)/gi, 'Extension')
    .replace(/\bSr(?:\.|\b)/gi, 'Senior')
    .replace(/\bJr(?:\.|\b)/gi, 'Junior')
    .replace(/\s*[-–—]\s*/g, connector)
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Express walking distance naturally in words (rounds awkward numbers like 87 m -> "about 90 meters").
 */
export function formatWalkForSpeech(meters: number, lang: Language): string {
  const rounded = meters < 20 ? Math.max(5, Math.round(meters / 5) * 5) : Math.round(meters / 10) * 10;
  if (lang === 'ceb') {
    return `mga ${rounded} metros`;
  }
  return `about ${rounded} meters`;
}

/**
 * Express ride distance naturally ("about 400 meters" when < 1 km, "about 2.1 kilometers" otherwise).
 */
export function formatRideKmForSpeech(km: number, lang: Language): string {
  if (km < 1) {
    const meters = Math.max(100, Math.round((km * 1000) / 50) * 50);
    return lang === 'ceb' ? `mga ${meters} metros` : `about ${meters} meters`;
  }
  const rounded = Math.round(km * 10) / 10;
  const formatted = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(1);
  if (lang === 'ceb') {
    return `mga ${formatted} kilometros`;
  }
  return `about ${formatted} ${rounded === 1 ? 'kilometer' : 'kilometers'}`;
}

/**
 * Build conversational, step-by-step spoken directions with natural phrasing
 * and local Iligan pronunciation (in English or Bisaya).
 */
export function buildSpokenDirections(
  trip: TripResult,
  originLabel: string | null,
  destinationLabel: string | null,
  lang: Language = 'en',
  etaLabel?: string
): SpokenSegment[] {
  const segments: SpokenSegment[] = [];
  const destSpoken = destinationLabel
    ? formatPlaceForSpeech(destinationLabel, lang)
    : lang === 'ceb'
    ? 'imong destinasyon'
    : 'your destination';

  const originSpoken = originLabel
    ? formatPlaceForSpeech(originLabel, lang)
    : null;

  // 1. Warm conversational overview
  const farePart =
    trip.totalFare !== null
      ? lang === 'ceb'
        ? `Mga ${Math.round(trip.totalFare)} pesos ang banabana nga plete.`
        : `Estimated fare is ${Math.round(trip.totalFare)} pesos.`
      : '';
  const etaSpoken = etaLabel
    ? etaLabel.replace(/~/g, '').replace(/\bmin\b/gi, 'minutes').replace(/–|-/g, lang === 'ceb' ? ' hangtod ' : ' to ')
    : '';
  const etaPart = etaSpoken
    ? lang === 'ceb'
      ? ` Mga ${etaSpoken} ang biyahe.`
      : ` Travel time is roughly ${etaSpoken}.`
    : '';

  segments.push({
    legIndex: -1,
    kind: 'intro',
    text:
      lang === 'ceb'
        ? `Mao ni ang imong biyahe padulong sa ${destSpoken}. ${farePart}${etaPart}`.trim()
        : `Here is your jeepney trip to ${destSpoken}. ${farePart}${etaPart}`.trim(),
  });

  // 2. Step-by-step legs with gentle transitions
  trip.legs.forEach((leg, idx) => {
    const isFirst = idx === 0;
    const isLast = idx === trip.legs.length - 1;
    const code = speakableRouteCode(leg.routeCode);
    const routeName = formatPlaceForSpeech(leg.routeName, lang);
    const walkText = formatWalkForSpeech(leg.walkBeforeMeters, lang);
    const rideText = formatRideKmForSpeech(leg.rideKm, lang);

    // Walk to board or walk to transfer
    if (isFirst) {
      const nearOrigin = originSpoken
        ? lang === 'ceb'
          ? ` duol sa ${originSpoken}`
          : ` near ${originSpoken}`
        : '';
      segments.push({
        legIndex: idx,
        kind: 'walk_before',
        text:
          lang === 'ceb'
            ? `Una, lakaw ug ${walkText} padulong sa dalan${nearOrigin}.`
            : `First, walk ${walkText} to the main road${nearOrigin}.`,
      });
    } else {
      segments.push({
        legIndex: idx,
        kind: 'walk_before',
        text:
          lang === 'ceb'
            ? `Dayon, lakaw ug ${walkText} para mobalhin sa jeep nga ${code}.`
            : `Next, walk ${walkText} to transfer to jeepney ${code}.`,
      });
    }

    // Ride leg + drop-off instruction
    const alightHint = isLast
      ? lang === 'ceb'
        ? `Ingna ang driver ug lugar lang duol sa ${destSpoken}.`
        : `Get off near ${destSpoken}.`
      : lang === 'ceb'
      ? 'Naog sa transfer spot para sa sunod nga jeep.'
      : 'Get off at the transfer point for your next jeepney.';

    segments.push({
      legIndex: idx,
      kind: 'ride',
      text:
        lang === 'ceb'
          ? `Sakay sa jeep nga ${code}, ${routeName}, ug biyahe ug ${rideText}. ${alightHint}`
          : `Board jeepney ${code}, ${routeName}, and ride for ${rideText}. ${alightHint}`,
    });
  });

  // 3. Final walk + warm sign-off
  const finalWalk = formatWalkForSpeech(trip.walkAfterLastMeters, lang);
  segments.push({
    legIndex: trip.legs.length - 1,
    kind: 'walk_after',
    text:
      lang === 'ceb'
        ? `Sa katapusan, lakaw ug ${finalWalk} padulong sa ${destSpoken}. Amping sa biyahe!`
        : `Finally, walk ${finalWalk} to reach ${destSpoken}. Have a safe trip!`,
  });

  return segments;
}

export interface VoiceOption {
  name: string;
  lang: string;
  localService?: boolean;
}

/**
 * Score a Web Speech API voice for human naturalness and language match.
 * Strongly prioritizes Microsoft Neural/Online, Apple Premium/Enhanced/Siri,
 * and Google voices over legacy robotic system voices.
 */
export function scoreVoice(voice: VoiceOption, lang: Language): number {
  const name = voice.name.toLowerCase();
  const vLang = voice.lang.toLowerCase().replace('_', '-');

  let score = 0;

  // Language match
  if (lang === 'ceb') {
    if (vLang.startsWith('fil') || vLang.startsWith('tl') || vLang.startsWith('ceb')) {
      score += 120;
    } else if (vLang === 'en-ph') {
      score += 95;
    } else if (vLang.startsWith('en')) {
      score += 45;
    } else {
      return -100;
    }
  } else {
    if (vLang === 'en-ph') score += 105;
    else if (vLang === 'en-us') score += 100;
    else if (vLang === 'en-gb' || vLang === 'en-au') score += 90;
    else if (vLang.startsWith('en')) score += 70;
    else return -100;
  }

  // Human / neural voice quality signals
  if (name.includes('natural')) score += 90;
  if (name.includes('neural')) score += 90;
  if (name.includes('online')) score += 60;
  if (name.includes('premium')) score += 80;
  if (name.includes('enhanced')) score += 65;
  if (name.includes('siri')) score += 75;
  if (name.includes('google')) score += 55;

  // Well-known warm, clear voices across Edge, Chrome, Safari, Android
  const preferredNames = [
    'aria',
    'jenny',
    'rosa',
    'angelo',
    'blessica',
    'ava',
    'zoe',
    'samantha',
    'nicky',
    'karen',
    'moira',
    'serena',
    'guy',
  ];
  if (preferredNames.some((p) => name.includes(p))) {
    score += 35;
  }

  // Penalize robotic legacy voices
  const roboticNames = ['espeak', 'compact', 'festival', 'pico', 'david', 'zira', 'mark'];
  if (roboticNames.some((r) => name.includes(r))) {
    score -= 45;
  }

  return score;
}

/**
 * Return voices sorted from most human-sounding to least for the chosen language.
 */
export function rankVoices<T extends VoiceOption>(
  voices: readonly T[],
  lang: Language
): T[] {
  return [...voices]
    .map((v) => ({ voice: v, score: scoreVoice(v, lang) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.voice);
}

/**
 * Pick the single most human-sounding available browser voice.
 */
export function pickBestVoice<T extends VoiceOption>(
  voices: readonly T[],
  lang: Language,
  preferredName?: string | null
): T | null {
  if (preferredName) {
    const exact = voices.find((v) => v.name === preferredName);
    if (exact) return exact;
  }
  const ranked = rankVoices(voices, lang);
  return ranked[0] ?? voices[0] ?? null;
}

/**
 * Shorten verbose OS voice names for display in a clean voice picker.
 */
export function formatVoiceLabel(voice: VoiceOption): string {
  return voice.name
    .replace(/^Microsoft\s+/i, '')
    .replace(/\s+Online\s*\(Natural\)/i, ' (Natural)')
    .replace(/\s*-\s*English\s*\([^)]+\)/i, '')
    .replace(/\s*-\s*Filipino\s*\([^)]+\)/i, '')
    .trim();
}

export interface SpeechController {
  stop: () => void;
}

/**
 * Speak segments one by one with natural breathing pauses (~320 ms) between steps,
 * avoiding Chrome's 15-second long-utterance cutoff bug and reporting the active segment.
 */
export function speakSegments(
  segments: SpokenSegment[],
  options: {
    lang: Language;
    voice: SpeechSynthesisVoice | null;
    rate?: number;
    onSegmentChange?: (index: number) => void;
    onDone?: () => void;
    onError?: () => void;
  }
): SpeechController {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options.onDone?.();
    return { stop: () => {} };
  }

  const synth = window.speechSynthesis;
  let cancelled = false;
  let timerId: ReturnType<typeof setTimeout> | null = null;

  synth.cancel();

  const speakAt = (idx: number) => {
    if (cancelled) return;
    if (idx >= segments.length) {
      options.onDone?.();
      return;
    }

    const seg = segments[idx];
    options.onSegmentChange?.(idx);

    const utterance = new SpeechSynthesisUtterance(seg.text);
    if (options.voice) {
      utterance.voice = options.voice;
      utterance.lang = options.voice.lang;
    } else {
      utterance.lang = options.lang === 'ceb' ? 'fil-PH' : 'en-US';
    }
    utterance.rate = options.rate ?? 0.98;
    utterance.pitch = 1.0;

    utterance.onend = () => {
      if (cancelled) return;
      // Natural human breath pause between steps
      timerId = setTimeout(() => speakAt(idx + 1), 320);
    };

    utterance.onerror = (ev) => {
      if (cancelled) return;
      // Ignore intentional cancellation errors
      if (ev.error === 'canceled' || ev.error === 'interrupted') return;
      options.onError?.();
    };

    synth.speak(utterance);
  };

  speakAt(0);

  return {
    stop: () => {
      cancelled = true;
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
      synth.cancel();
    },
  };
}
