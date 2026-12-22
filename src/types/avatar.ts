import type { Language } from './chat';

export type AvatarGender = 'female' | 'male';

export type AvatarViseme =
  | 'rest'
  | 'blink'
  | 'smile'
  | 'laugh'
  | 'surprise'
  | 'mid'
  | 'open'
  | 'round';

export type AvatarExpressionCommand = 'laugh' | 'smile' | 'blink' | 'surprise';

export interface AvatarLipWeights {
  rest: number;
  mid: number;
  open: number;
  round: number;
}

export interface LipSyncFrame {
  /** Normalized real-time RMS volume energy (0..1) */
  level: number;
  /** Primary discrete mouth shape derived from live FFT bands, syllable envelope & word hints */
  viseme: AvatarViseme;
  /** Continuous vertical jaw opening (0 = closed, 1 = wide open vowel) */
  jawOpen: number;
  /** Continuous lip rounding (0..1 for o/u/w shapes) */
  roundness: number;
  /** Normalized cross-blend weights summing to 1 for seamless frame morphing */
  weights: AvatarLipWeights;
  /** Subtle speech-driven head pitch/nod in degrees */
  headPitch: number;
  /** Instantaneous jaw movement velocity (-1 closing .. +1 opening) */
  mouthVelocity: number;
  /** Normalized low speech band (120–620 Hz, fundamental / rounded vowels o, u) */
  lowBand: number;
  /** Normalized mid speech band (620–1850 Hz, open vowels a, e) */
  midBand: number;
  /** Normalized high speech band (1850–4800 Hz, consonants / i) */
  highBand: number;
}

export interface AvatarFrameSet {
  rest: string;
  blink: string;
  smile: string;
  laugh: string;
  surprise: string;
  mid: string;
  open: string;
  round: string;
}

export interface AvatarProfile {
  id: AvatarGender;
  /** Default Gemini TTS/Live voice matched to the avatar appearance */
  defaultVoice: 'Kore' | 'Charon';
  label: Record<Language, string>;
  shortLabel: Record<Language, string>;
  description: Record<Language, string>;
  frames: AvatarFrameSet;
}

export const AVATAR_PROFILES: Record<AvatarGender, AvatarProfile> = {
  female: {
    id: 'female',
    defaultVoice: 'Kore',
    label: {
      en: 'Female Avatar',
      sw: 'Avatar ya Kike',
    },
    shortLabel: {
      en: 'Female',
      sw: 'Kike',
    },
    description: {
      en: 'Natural, expressive female human appearance paired with a warm clear voice.',
      sw: 'Mwonekano wa asili wa mwanamke na sauti safi yenye uchangamfu.',
    },
    frames: {
      rest: '/avatars/female_base.webp',
      blink: '/avatars/female_blink.webp',
      smile: '/avatars/female_smile.webp',
      laugh: '/avatars/female_laugh.webp',
      surprise: '/avatars/female_surprise.webp',
      mid: '/avatars/female_speak_mid.webp',
      open: '/avatars/female_speak_open.webp',
      round: '/avatars/female_speak_round.webp',
    },
  },
  male: {
    id: 'male',
    defaultVoice: 'Charon',
    label: {
      en: 'Male Avatar',
      sw: 'Avatar ya Kiume',
    },
    shortLabel: {
      en: 'Male',
      sw: 'Kiume',
    },
    description: {
      en: 'Natural, expressive male human appearance paired with a calm clear voice.',
      sw: 'Mwonekano wa asili wa mwanaume na sauti tulivu na safi.',
    },
    frames: {
      rest: '/avatars/male_base.webp',
      blink: '/avatars/male_blink.webp',
      smile: '/avatars/male_smile.webp',
      laugh: '/avatars/male_laugh.webp',
      surprise: '/avatars/male_surprise.webp',
      mid: '/avatars/male_speak_mid.webp',
      open: '/avatars/male_speak_open.webp',
      round: '/avatars/male_speak_round.webp',
    },
  },
};

/**
 * Detect explicit facial expression commands in English or Kiswahili speech/text.
 */
export function detectAvatarExpressionCommand(text: string): AvatarExpressionCommand | null {
  const cleaned = text.trim().toLowerCase();
  if (!cleaned) return null;

  if (
    /\b(laugh|laughing|chuckle|giggle|haha|hehe|lol|cheka|kicheko|nicheke|furahi sana|vunja mbavu)\b/.test(
      cleaned
    )
  ) {
    return 'laugh';
  }
  if (
    /\b(surprise|surprised|shock|shocked|wow|whoa|amazed|astonished|mshangao|shangaa|nashangaa|ajabu|loooh)\b/.test(
      cleaned
    )
  ) {
    return 'surprise';
  }
  if (
    /\b(blink|blinking|wink|close your eyes|pepesa|konyeza|funga macho)\b/.test(cleaned)
  ) {
    return 'blink';
  }
  if (/\b(smile|smiling|grin|be happy|tabasamu|furaha|cheer up)\b/.test(cleaned)) {
    return 'smile';
  }

  return null;
}

export interface AvatarPreferences {
  gender: AvatarGender;
  visible: boolean;
}

export const DEFAULT_AVATAR_PREFERENCES: AvatarPreferences = {
  gender: 'female',
  visible: true,
};

export const AVATAR_STORAGE_KEY = 'alphanova_ai_avatar_v1';

export function loadStoredAvatarPreferences(): AvatarPreferences {
  try {
    const raw = localStorage.getItem(AVATAR_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AvatarPreferences>;
      const gender: AvatarGender = parsed.gender === 'male' ? 'male' : 'female';
      const visible = typeof parsed.visible === 'boolean' ? parsed.visible : true;
      return { gender, visible };
    }
  } catch {
    // Storage unavailable
  }
  return DEFAULT_AVATAR_PREFERENCES;
}

export function saveAvatarPreferences(prefs: AvatarPreferences): void {
  try {
    localStorage.setItem(AVATAR_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Storage unavailable
  }
}
