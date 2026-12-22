import type { Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';

export const MUSIC_GENRES = [
  'bongo',
  'afrobeat',
  'gospel',
  'hiphop',
  'pop',
  'taarab',
] as const;
export type MusicGenre = (typeof MUSIC_GENRES)[number];

export const MUSIC_VOICES = ['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir'] as const;
export type MusicVoice = (typeof MUSIC_VOICES)[number];

export interface SongBlueprint {
  title: string;
  genre: MusicGenre;
  mood: string;
  bpm: number;
  musicalKey: string;
  chords: string[];
  lyrics: string;
  vocalStyle: string;
}

const DEFAULT_BPM_BY_GENRE: Record<MusicGenre, number> = {
  bongo: 98,
  afrobeat: 108,
  gospel: 92,
  hiphop: 88,
  pop: 118,
  taarab: 84,
};

const DEFAULT_CHORDS_BY_GENRE: Record<MusicGenre, string[]> = {
  bongo: ['Am', 'F', 'C', 'G'],
  afrobeat: ['F', 'G', 'Em', 'Am'],
  gospel: ['C', 'G', 'Am', 'F'],
  hiphop: ['Dm', 'Bb', 'F', 'C'],
  pop: ['C', 'G', 'Am', 'F'],
  taarab: ['Am', 'Dm', 'E', 'Am'],
};

const ALLOWED_CHORDS = new Set([
  'C', 'Cm', 'D', 'Dm', 'E', 'Em', 'F', 'Fm', 'G', 'Gm', 'A', 'Am', 'B', 'Bm', 'Bb', 'Eb', 'Ab',
]);

// Dedicated shared module-scope clients (free models only — no paid API key required).
const textAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Simple IP rate limiter to protect the free music endpoint from abuse.
const RATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 16;
const rateBuckets = new Map<string, number[]>();

function isRateLimited(ipKey: string): boolean {
  const now = Date.now();
  const timestamps = (rateBuckets.get(ipKey) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (timestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    rateBuckets.set(ipKey, timestamps);
    return true;
  }
  timestamps.push(now);
  rateBuckets.set(ipKey, timestamps);
  return false;
}

function sanitizeGenre(raw: unknown): MusicGenre {
  if (typeof raw === 'string' && (MUSIC_GENRES as readonly string[]).includes(raw)) {
    return raw as MusicGenre;
  }
  return 'bongo';
}

function sanitizeVoice(raw: unknown): MusicVoice {
  if (typeof raw === 'string' && (MUSIC_VOICES as readonly string[]).includes(raw)) {
    return raw as MusicVoice;
  }
  return 'Kore';
}

function sanitizeLanguage(raw: unknown): 'sw' | 'en' {
  return raw === 'en' ? 'en' : 'sw';
}

function clampBpm(raw: unknown, genre: MusicGenre): number {
  const n = typeof raw === 'number' ? Math.round(raw) : Number(raw);
  if (!Number.isFinite(n) || n < 68 || n > 148) {
    return DEFAULT_BPM_BY_GENRE[genre];
  }
  return n;
}

function sanitizeChords(raw: unknown, genre: MusicGenre): string[] {
  if (Array.isArray(raw)) {
    const cleaned = raw
      .map((c) => (typeof c === 'string' ? c.trim() : ''))
      .filter((c) => ALLOWED_CHORDS.has(c))
      .slice(0, 4);
    if (cleaned.length === 4) return cleaned;
  }
  return DEFAULT_CHORDS_BY_GENRE[genre];
}

function cleanLyricsForVocal(raw: string): string {
  return raw
    .replace(/\[[^\]]+\]/g, ' ') // Drop structural tags like [Chorus] so the voice doesn't read them literally
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[*_~`#>]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim()
    .slice(0, 1200);
}

function mapMusicError(err: unknown, language: 'sw' | 'en'): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (!process.env.GEMINI_API_KEY) {
    return language === 'sw'
      ? 'Ufunguo wa GEMINI_API_KEY haujawekwa kwenye seva.'
      : 'GEMINI_API_KEY is not configured on the server.';
  }
  if (/429|RESOURCE_EXHAUSTED/i.test(raw)) {
    return language === 'sw'
      ? 'Kikomo cha maombi kimefikiwa kwa muda. Subiri sekunde chache kisha jaribu tena.'
      : 'Rate limit reached briefly. Please wait a few seconds and try again.';
  }
  if (/403|PERMISSION_DENIED|API_KEY_INVALID/i.test(raw)) {
    return language === 'sw'
      ? 'Ufunguo wa Gemini API haujakubaliwa.'
      : 'Gemini API key was rejected.';
  }
  return language === 'sw'
    ? 'Imeshindwa kutengeneza wimbo kwa sasa. Tafadhali jaribu tena.'
    : 'Could not generate the song right now. Please try again.';
}

async function generateVocalWav(
  lyrics: string,
  voice: MusicVoice,
  language: 'sw' | 'en',
  genre: MusicGenre,
  vocalStyle: string
): Promise<{ audioBase64: string; mimeType: string } | { warning: string }> {
  const speakable = cleanLyricsForVocal(lyrics);
  if (!speakable) {
    return {
      warning:
        language === 'sw'
          ? 'Hakuna mashairi ya kuimba.'
          : 'No singable lyrics were provided.',
    };
  }

  const langTag = language === 'sw' ? 'sw-TZ' : 'en-US';
  const styleHint =
    vocalStyle ||
    (genre === 'hiphop'
      ? 'Rhythmic, expressive, confident musical delivery with steady flow'
      : genre === 'gospel'
      ? 'Warm, soulful, uplifting, melodic singing cadence'
      : genre === 'taarab'
      ? 'Poetic, graceful, melodic coastal singing cadence'
      : genre === 'afrobeat'
      ? 'Upbeat, groovy, joyful, melodic vocal performance'
      : genre === 'bongo'
      ? 'Smooth, warm, melodic East African singing delivery with gentle rhythm'
      : 'Bright, catchy, expressive melodic singing delivery');

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: speakable,
          annotations: [
            {
              type: 'speech_metadata',
              style: styleHint,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: langTag,
            voice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      return {
        warning:
          language === 'sw'
            ? 'Mashairi na beat viko tayari, lakini sauti haikurudi. Bonyeza "Imba Tena".'
            : 'Lyrics and beat are ready, but vocal audio did not return. Click "Sing Again".',
      };
    }

    return {
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
    };
  } catch (err) {
    console.error('ALPHANOVA music vocal TTS warning:', err);
    return {
      warning:
        language === 'sw'
          ? 'Beat na mashairi viko tayari! Sauti ya AI imechelewa kidogo — unaweza kusikiliza beat au kubonyeza "Imba Tena".'
          : 'Beat and lyrics are ready! Vocal synthesis was temporarily busy — you can play the beat or tap "Sing Again".',
    };
  }
}

export async function handleComposeMusicRequest(req: Request, res: Response): Promise<void> {
  const clientIp = req.socket.remoteAddress || req.ip || 'unknown';
  const body = (req.body ?? {}) as {
    prompt?: unknown;
    genre?: unknown;
    voice?: unknown;
    language?: unknown;
  };

  const language = sanitizeLanguage(body.language);
  const genre = sanitizeGenre(body.genre);
  const voice = sanitizeVoice(body.voice);
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 400) : '';

  if (!prompt) {
    res.status(400).json({
      error:
        language === 'sw'
          ? 'Tafadhali andika wazo la wimbo unaotaka niimbe.'
          : 'Please describe the song you want me to sing.',
    });
    return;
  }

  if (isRateLimited(clientIp)) {
    res.status(429).json({
      error:
        language === 'sw'
          ? 'Umetengeneza nyimbo nyingi kwa muda mfupi. Subiri dakika chache kisha ujaribu tena.'
          : 'You have created many songs recently. Please wait a few minutes and try again.',
    });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ error: mapMusicError(new Error('Missing GEMINI_API_KEY'), language) });
    return;
  }

  try {
    const langName = language === 'sw' ? 'Kiswahili (Sanifu, natural East African poetic phrasing)' : 'English';
    const genreLabels: Record<MusicGenre, string> = {
      bongo: 'Bongo Flava (warm East African pop/R&B groove)',
      afrobeat: 'Afrobeat (energetic rhythmic groove)',
      gospel: 'Gospel (soulful, uplifting choir-style praise)',
      hiphop: 'Hip-Hop (catchy rhythmic rap verses)',
      pop: 'Pop (bright upbeat melody)',
      taarab: 'Taarab (coastal Swahili poetic love/life song)',
    };

    const lyricInteraction = await textAi.interactions.create({
      model: 'gemini-3.5-flash-lite',
      system_instruction:
        'You are ALPHANOVA AI Songwriter. Write 100% original, family-friendly, catchy, rhythmic song lyrics with musical structure. Keep total lyrics concise (1 short verse of 4 lines + 1 memorable chorus of 4 lines + 1 short outro line, max ~95 words) so a vocal performer can sing it clearly in 25–40 seconds. Do not imitate copyrighted songs or living artists.',
      input: `Write an original ${genreLabels[genre]} song in ${langName} based on this user request: "${prompt}". Choose 4 simple chords strictly from: C, Cm, D, Dm, E, Em, F, Fm, G, Gm, A, Am, B, Bm, Bb, Eb, Ab.`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string', description: 'Short catchy song title.' },
            mood: { type: 'string', description: 'One or two word mood.' },
            bpm: { type: 'integer', description: 'Tempo between 72 and 140.' },
            musicalKey: { type: 'string', description: 'e.g. A minor or C major.' },
            chords: {
              type: 'array',
              items: { type: 'string' },
              description: 'Exactly 4 chord names matching the key.',
            },
            vocalStyle: {
              type: 'string',
              description: 'Short English delivery note for the vocalist (e.g. Warm melodic singing).',
            },
            lyrics: {
              type: 'string',
              description: 'Original singable lyrics separated by newlines with [Verse], [Chorus] tags.',
            },
          },
          required: ['title', 'mood', 'bpm', 'musicalKey', 'chords', 'vocalStyle', 'lyrics'],
        },
      },
      store: false,
    });

    const rawJson = lyricInteraction.output_text?.trim();
    if (!rawJson) {
      throw new Error('Empty lyric blueprint returned.');
    }

    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    const song: SongBlueprint = {
      title:
        typeof parsed.title === 'string' && parsed.title.trim()
          ? parsed.title.trim().slice(0, 80)
          : language === 'sw'
          ? 'Wimbo Mpya wa ALPHANOVA'
          : 'New ALPHANOVA Song',
      genre,
      mood: typeof parsed.mood === 'string' && parsed.mood.trim() ? parsed.mood.trim().slice(0, 40) : 'Joyful',
      bpm: clampBpm(parsed.bpm, genre),
      musicalKey:
        typeof parsed.musicalKey === 'string' && parsed.musicalKey.trim()
          ? parsed.musicalKey.trim().slice(0, 24)
          : 'C major',
      chords: sanitizeChords(parsed.chords, genre),
      vocalStyle:
        typeof parsed.vocalStyle === 'string' && parsed.vocalStyle.trim()
          ? parsed.vocalStyle.trim().slice(0, 120)
          : 'Warm melodic singing',
      lyrics:
        typeof parsed.lyrics === 'string' && parsed.lyrics.trim()
          ? parsed.lyrics.trim().slice(0, 1200)
          : prompt,
    };

    const vocalResult = await generateVocalWav(
      song.lyrics,
      voice,
      language,
      song.genre,
      song.vocalStyle
    );

    res.status(200).json({
      ok: true,
      song,
      voice,
      ...('audioBase64' in vocalResult
        ? { audioBase64: vocalResult.audioBase64, mimeType: vocalResult.mimeType }
        : { vocalWarning: vocalResult.warning }),
    });
  } catch (err) {
    console.error('ALPHANOVA /api/music/compose error:', err);
    res.status(500).json({ error: mapMusicError(err, language) });
  }
}

export async function handleMusicVocalRequest(req: Request, res: Response): Promise<void> {
  const clientIp = req.socket.remoteAddress || req.ip || 'unknown';
  const body = (req.body ?? {}) as {
    lyrics?: unknown;
    voice?: unknown;
    genre?: unknown;
    language?: unknown;
    vocalStyle?: unknown;
  };

  const language = sanitizeLanguage(body.language);
  const genre = sanitizeGenre(body.genre);
  const voice = sanitizeVoice(body.voice);
  const lyrics = typeof body.lyrics === 'string' ? body.lyrics.trim().slice(0, 1200) : '';
  const vocalStyle =
    typeof body.vocalStyle === 'string' ? body.vocalStyle.trim().slice(0, 120) : '';

  if (!lyrics) {
    res.status(400).json({
      error:
        language === 'sw'
          ? 'Andika mashairi kwanza kabla ya kuimba.'
          : 'Please enter lyrics before singing.',
    });
    return;
  }

  if (isRateLimited(clientIp)) {
    res.status(429).json({
      error:
        language === 'sw'
          ? 'Umetengeneza maombi mengi kwa muda mfupi. Subiri kidogo.'
          : 'Too many requests briefly. Please wait a moment.',
    });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ error: mapMusicError(new Error('Missing GEMINI_API_KEY'), language) });
    return;
  }

  const vocalResult = await generateVocalWav(lyrics, voice, language, genre, vocalStyle);
  if ('warning' in vocalResult) {
    res.status(502).json({ error: vocalResult.warning });
    return;
  }

  res.status(200).json({
    ok: true,
    voice,
    audioBase64: vocalResult.audioBase64,
    mimeType: vocalResult.mimeType,
  });
}
