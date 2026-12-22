import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import { db } from './db.ts';
import {
  extractBearerToken,
  requireAuth,
  verifyAuthTokenAsync,
  type RequestWithAuth,
} from './auth.ts';
import { TANZANIAN_CONTENT_TONE_NOTE } from './identity.ts';

type SocialPlatformId = 'facebook' | 'instagram' | 'tiktok' | 'youtube' | 'whatsapp';
type Language = 'en' | 'sw';

const VALID_PLATFORMS: readonly SocialPlatformId[] = [
  'facebook',
  'instagram',
  'tiktok',
  'youtube',
  'whatsapp',
];

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BASE64_LEN = Math.ceil((10 * 1024 * 1024 * 4) / 3) + 1024;
const FREE_MODEL = 'gemini-3.5-flash-lite';

// Simple in-memory per-IP rate limiter (avoids unbounded AI calls on public routes)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(req: Request, bucketKey: string, maxPerMinute: number): boolean {
  const ip = req.socket.remoteAddress || req.ip || 'unknown';
  const key = `${bucketKey}:${ip}`;
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= maxPerMinute) {
    return false;
  }
  entry.count += 1;
  return true;
}

function getGenAI(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function extractJsonObject<T>(raw: string): T | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}

function isPlatformConfigured(platform: SocialPlatformId): {
  apiConfigured: boolean;
  missingEnvVars: string[];
  approvalNote: { en: string; sw: string };
} {
  switch (platform) {
    case 'facebook': {
      const missing: string[] = [];
      if (!process.env.FACEBOOK_APP_ID?.trim()) missing.push('FACEBOOK_APP_ID');
      if (!process.env.FACEBOOK_APP_SECRET?.trim()) missing.push('FACEBOOK_APP_SECRET');
      return {
        apiConfigured: missing.length === 0,
        missingEnvVars: missing,
        approvalNote: {
          en: 'Requires Meta App Review (pages_manage_posts, pages_read_engagement) for live publishing.',
          sw: 'Inahitaji ukaguzi wa Meta App Review (pages_manage_posts, pages_read_engagement) kuchapisha moja kwa moja.',
        },
      };
    }
    case 'instagram': {
      const missing: string[] = [];
      if (!process.env.INSTAGRAM_APP_ID?.trim()) missing.push('INSTAGRAM_APP_ID');
      if (!process.env.INSTAGRAM_APP_SECRET?.trim()) missing.push('INSTAGRAM_APP_SECRET');
      return {
        apiConfigured: missing.length === 0,
        missingEnvVars: missing,
        approvalNote: {
          en: 'Requires Instagram Business/Creator account linked to a Facebook Page + Meta App Review.',
          sw: 'Inahitaji akaunti ya Instagram Business iliyounganishwa na Facebook Page + Meta App Review.',
        },
      };
    }
    case 'tiktok': {
      const missing: string[] = [];
      if (!process.env.TIKTOK_CLIENT_KEY?.trim()) missing.push('TIKTOK_CLIENT_KEY');
      if (!process.env.TIKTOK_CLIENT_SECRET?.trim()) missing.push('TIKTOK_CLIENT_SECRET');
      return {
        apiConfigured: missing.length === 0,
        missingEnvVars: missing,
        approvalNote: {
          en: 'Requires TikTok for Developers Content Posting API audit & OAuth approval.',
          sw: 'Inahitaji idhini ya TikTok for Developers Content Posting API na OAuth.',
        },
      };
    }
    case 'youtube': {
      const missing: string[] = [];
      if (!process.env.YOUTUBE_CLIENT_ID?.trim()) missing.push('YOUTUBE_CLIENT_ID');
      if (!process.env.YOUTUBE_CLIENT_SECRET?.trim()) missing.push('YOUTUBE_CLIENT_SECRET');
      return {
        apiConfigured: missing.length === 0,
        missingEnvVars: missing,
        approvalNote: {
          en: 'Requires Google Cloud OAuth verification for YouTube Data API v3 upload/analytics scopes.',
          sw: 'Inahitaji uthibitisho wa Google Cloud OAuth kwa ruhusa za YouTube Data API v3.',
        },
      };
    }
    case 'whatsapp': {
      const missing: string[] = [];
      if (!process.env.WHATSAPP_CLOUD_TOKEN?.trim()) missing.push('WHATSAPP_CLOUD_TOKEN');
      if (!process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()) missing.push('WHATSAPP_PHONE_NUMBER_ID');
      return {
        apiConfigured: missing.length === 0,
        missingEnvVars: missing,
        approvalNote: {
          en: 'Requires verified Meta Business Account & WhatsApp Cloud API phone number. Never automates personal WhatsApp.',
          sw: 'Inahitaji akaunti ya Meta Business iliyothibitishwa na WhatsApp Cloud API. Haitumii njia zisizo rasmi.',
        },
      };
    }
  }
}

function buildSafeWhatsAppUrl(rawPhone: string, text: string): string | null {
  const digits = rawPhone.replace(/[^\d]/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  const safeText = encodeURIComponent(text.slice(0, 1500));
  return `https://wa.me/${digits}?text=${safeText}`;
}

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function safeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

function getDemoAnalytics(platform: SocialPlatformId) {
  const base: Record<
    SocialPlatformId,
    { followers: number; views: number; likes: number; comments: number; engagementRate: number }
  > = {
    facebook: { followers: 1240, views: 4820, likes: 312, comments: 47, engagementRate: 7.4 },
    instagram: { followers: 2680, views: 9450, likes: 890, comments: 94, engagementRate: 10.4 },
    tiktok: { followers: 4120, views: 28600, likes: 3420, comments: 215, engagementRate: 12.7 },
    youtube: { followers: 680, views: 3150, likes: 245, comments: 38, engagementRate: 9.0 },
    whatsapp: { followers: 490, views: 1640, likes: 0, comments: 118, engagementRate: 14.2 },
  };
  return {
    isDemo: true,
    ...base[platform],
  };
}

function buildFallbackEditRecipe(instruction: string, language: Language) {
  const lower = instruction.toLowerCase();
  const recipe = {
    brightness: 100,
    contrast: 100,
    saturation: 100,
    blur: 0,
    preset: 'original' as
      | 'original'
      | 'vivid'
      | 'warm'
      | 'cool'
      | 'bw'
      | 'sepia'
      | 'fade'
      | 'cinematic'
      | 'vintage'
      | 'dramatic'
      | 'matte'
      | 'golden',
    rotateDeg: 0,
    flipH: false,
    flipV: false,
    cropRatio: 'original' as 'original' | '1:1' | '4:5' | '16:9' | '9:16' | '4:3' | '3:4',
    removeBg: false,
    bgColor: 'transparent',
    bgGradient: 'none' as 'none' | 'navy' | 'sunset' | 'emerald' | 'purple' | 'sky' | 'studio',
    caption: '',
    captionPos: 'bottom' as 'top' | 'center' | 'bottom',
    captionColor: '#FFFFFF' as '#FFFFFF' | '#071024' | '#FACC15',
    captionBg: false,
    watermark: '',
    warmth: 0,
    sharpness: 0,
    vignette: 0,
    frameWidth: 0,
    frameColor: '#FFFFFF',
    cornerRadius: 0,
    explanation: '',
    requiresPaidForPhotorealistic: false,
  };

  if (/bright|light|angavu|mwangaza|ng'ara|weka mwanga/.test(lower)) recipe.brightness = 122;
  if (/dark|dim|giza|punguza mwanga/.test(lower)) recipe.brightness = 82;
  if (/contrast|kali|wazi/.test(lower)) recipe.contrast = 124;
  if (/sharp|crisp|clarity|angaza|safisha/.test(lower)) recipe.sharpness = 55;
  if (/vignette|kingo nyeusi|giza pembeni/.test(lower)) recipe.vignette = 55;
  if (/vivid|pop|rangi|colorful|ng'aa/.test(lower)) {
    recipe.preset = 'vivid';
    recipe.saturation = 138;
    recipe.contrast = 116;
  }
  if (/black.?and.?white|grayscale|mono|nyeusi na nyeupe|b&w/.test(lower)) {
    recipe.preset = 'bw';
    recipe.saturation = 0;
    recipe.contrast = 122;
  }
  if (/cinematic|filamu|movie/.test(lower)) {
    recipe.preset = 'cinematic';
    recipe.vignette = 42;
    recipe.contrast = 122;
  }
  if (/dramatic|kali sana/.test(lower)) {
    recipe.preset = 'dramatic';
    recipe.vignette = 48;
  }
  if (/matte/.test(lower)) recipe.preset = 'matte';
  if (/golden|dhahabu/.test(lower)) {
    recipe.preset = 'golden';
    recipe.warmth = 20;
  }
  if (/warm|sunset|joto/.test(lower)) {
    recipe.preset = 'warm';
    recipe.saturation = 116;
    recipe.warmth = 18;
  }
  if (/cool|cold|baridi/.test(lower)) {
    recipe.preset = 'cool';
    recipe.saturation = 92;
    recipe.warmth = -18;
  }
  if (/sepia/.test(lower)) recipe.preset = 'sepia';
  if (/vintage|old|zamani/.test(lower)) recipe.preset = 'vintage';
  if (/fade|soft|laini/.test(lower)) {
    recipe.preset = 'fade';
    recipe.contrast = 84;
  }
  if (/blur|ukungu|lainisha/.test(lower)) recipe.blur = 2;
  if (/rotate.*180|zungusha.*180/.test(lower)) recipe.rotateDeg = 180;
  else if (/rotate.*270|left|kushoto/.test(lower)) recipe.rotateDeg = 270;
  else if (/rotate|zungusha|turn/.test(lower)) recipe.rotateDeg = 90;
  if (/flip vertical|juu chini/.test(lower)) recipe.flipV = true;
  else if (/flip|mirror|geuza/.test(lower)) recipe.flipH = true;

  if (/9:16|story|reel|tiktok|status/.test(lower)) recipe.cropRatio = '9:16';
  else if (/4:3/.test(lower)) recipe.cropRatio = '4:3';
  else if (/3:4|passport|pasipoti/.test(lower)) recipe.cropRatio = '3:4';
  else if (/square|1:1|mraba|instagram/.test(lower)) recipe.cropRatio = '1:1';
  else if (/portrait|4:5|wima/.test(lower)) recipe.cropRatio = '4:5';
  else if (/wide|16:9|youtube|mlalo/.test(lower)) recipe.cropRatio = '16:9';

  if (/remove.?bg|remove background|ondoa nyuma|ondoa background|ondoa mandhari|futa background/.test(lower)) {
    recipe.removeBg = true;
    recipe.bgColor = 'transparent';
  }
  if (/white background|nyuma nyeupe|background nyeupe/.test(lower)) {
    recipe.removeBg = true;
    recipe.bgColor = '#FFFFFF';
  }
  if (/gradient.*navy|navy gradient|alphanova/.test(lower)) {
    recipe.removeBg = true;
    recipe.bgGradient = 'navy';
  } else if (/gradient.*purple|zambarau/.test(lower)) {
    recipe.removeBg = true;
    recipe.bgGradient = 'purple';
  } else if (/gradient.*sunset|machweo/.test(lower)) {
    recipe.removeBg = true;
    recipe.bgGradient = 'sunset';
  } else if (/gradient.*emerald|kijani/.test(lower)) {
    recipe.removeBg = true;
    recipe.bgGradient = 'emerald';
  } else if (/navy background|blue background|background ya bluu|nyuma ya bluu/.test(lower)) {
    recipe.removeBg = true;
    recipe.bgColor = '#101B3D';
  }
  if (/frame|border|mpaka|pambizo/.test(lower)) {
    recipe.frameWidth = 14;
    if (/gold|dhahabu/.test(lower)) recipe.frameColor = '#FBBF24';
    else if (/black|nyeusi/.test(lower)) recipe.frameColor = '#101B3D';
    else if (/blue|bluu/.test(lower)) recipe.frameColor = '#3978F6';
    else recipe.frameColor = '#FFFFFF';
  }
  if (/round|rounded|kona|duara/.test(lower)) recipe.cornerRadius = 40;

  // Extract quoted text for caption ("..." or '...')
  const quoted = instruction.match(/["“'‘]([^"”'’]{1,60})["”'’]/);
  if (quoted?.[1]) {
    recipe.caption = quoted[1].trim();
    recipe.captionBg = true;
  }
  if (/juu|top/.test(lower)) recipe.captionPos = 'top';
  else if (/katikati|center|middle/.test(lower)) recipe.captionPos = 'center';
  if (/njano|yellow|gold|dhahabu/.test(lower) && recipe.caption) recipe.captionColor = '#FACC15';
  else if (/nyeusi|black|dark/.test(lower) && recipe.caption) recipe.captionColor = '#071024';

  if (/beach|pwani|suit|suti|outfit|nguo|face|uso|replace object|swap/.test(lower)) {
    recipe.requiresPaidForPhotorealistic = true;
  }

  recipe.explanation = recipe.requiresPaidForPhotorealistic
    ? language === 'sw'
      ? 'Picha yako imehaririwa na kurudishwa hapa chini kwa marekebisho ya bure (mwangaza, rangi, ukali, crop, frame/background). Kumbuka: kubadilisha nguo, uso, au mandhari halisi (photorealistic AI) kunahitaji paid API key ambayo haijawashwa.'
      : 'Your edited image is returned below using free pixel-level adjustments (lighting, color, sharpness, crop, frame/backdrop). Note: photorealistic face, outfit, or scene replacement requires a paid image model key which is currently disabled.'
    : language === 'sw'
    ? 'Picha yako imehaririwa kikamilifu na kurudishwa hapa chini! Unaweza kuipakua kama PNG, kulinganisha Kabla/Baada, au kuendelea kuihariri zaidi.'
    : 'Your edited image is ready below! You can download it as PNG, toggle Before/After, or continue editing it.';

  return recipe;
}

export function registerUpgradeRoutes(app: Express): void {
  // --- 1. AI Image Studio: Describe & Free Edit Recipe ---

  app.post(
    '/api/images/describe',
    express.json({ limit: '16mb' }),
    async (req: Request, res: Response) => {
      if (!checkRateLimit(req, 'img_describe', 15)) {
        res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
        return;
      }
      const body = (req.body ?? {}) as {
        mimeType?: unknown;
        base64Data?: unknown;
        question?: unknown;
        language?: unknown;
      };
      const language: Language = body.language === 'sw' ? 'sw' : 'en';
      const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
      const base64Data = typeof body.base64Data === 'string' ? body.base64Data.trim() : '';
      const question =
        typeof body.question === 'string' && body.question.trim()
          ? body.question.trim().slice(0, 400)
          : language === 'sw'
          ? 'Eleza picha hii kwa uwazi: vitu vinavyoonekana, rangi, mwangaza, na mapendekezo mafupi ya kuiboresha.'
          : 'Describe this image clearly: subjects, colors, lighting, visible text, and practical suggestions to improve it.';

      if (!ALLOWED_IMAGE_MIMES.has(mimeType) || !base64Data) {
        res.status(400).json({
          error:
            language === 'sw'
              ? 'Tafadhali pakia picha halali ya JPG, PNG, au WEBP.'
              : 'Please upload a valid JPG, PNG, or WEBP image.',
        });
        return;
      }
      if (base64Data.length > MAX_IMAGE_BASE64_LEN) {
        res.status(413).json({
          error: language === 'sw' ? 'Picha ni kubwa mno (kikomo MB 10).' : 'Image exceeds 10 MB limit.',
        });
        return;
      }

      const ai = getGenAI();
      if (!ai) {
        res.status(503).json({
          error:
            language === 'sw'
              ? 'GEMINI_API_KEY haijawekwa kwenye server. Bado unaweza kutumia zana zote za bure za kuhariri picha.'
              : 'GEMINI_API_KEY is not configured on the server. All free offline Canvas editing tools still work.',
        });
        return;
      }

      try {
        const result = await ai.interactions.create({
          model: FREE_MODEL,
          input: [
            { type: 'image', mime_type: mimeType, data: base64Data },
            { type: 'text', text: question },
          ],
          system_instruction:
            language === 'sw'
              ? `You are ALPHANOVA AI Image Analyst. Answer clearly and concisely in natural Tanzanian Kiswahili. ${TANZANIAN_CONTENT_TONE_NOTE}`
              : `You are ALPHANOVA AI Image Analyst. Answer clearly and concisely in English. ${TANZANIAN_CONTENT_TONE_NOTE}`,
          store: false,
        });
        const description = (result.output_text ?? '').trim();
        res.json({
          ok: true,
          description:
            description ||
            (language === 'sw'
              ? 'Sikuweza kutoa maelezo kwa picha hii.'
              : 'Could not generate a description for this image.'),
          model: FREE_MODEL,
        });
      } catch (err) {
        console.error('/api/images/describe error:', err);
        res.status(502).json({
          error:
            language === 'sw'
              ? 'Imeshindwa kuchambua picha kwa sasa. Jaribu tena.'
              : 'Failed to analyze the image right now. Please try again.',
        });
      }
    }
  );

  app.post('/api/images/edit-recipe', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, 'img_recipe', 20)) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
      return;
    }
    const body = (req.body ?? {}) as { instruction?: unknown; language?: unknown };
    const language: Language = body.language === 'sw' ? 'sw' : 'en';
    const instruction =
      typeof body.instruction === 'string' ? body.instruction.trim().slice(0, 500) : '';

    if (!instruction) {
      res.status(400).json({
        error:
          language === 'sw'
            ? 'Andika maelekezo ya kuhariri picha.'
            : 'Please enter an edit instruction.',
      });
      return;
    }

    const ai = getGenAI();
    const fallback = buildFallbackEditRecipe(instruction, language);
    if (!ai) {
      res.json({ ok: true, source: 'local_free', recipe: fallback });
      return;
    }

    try {
      const prompt = [
        'Translate the user photo edit instruction into a JSON recipe for a free HTML Canvas image editor.',
        `Language for explanation: ${language === 'sw' ? 'Kiswahili' : 'English'}.`,
        `Instruction: "${instruction}"`,
        'Return ONLY a valid JSON object with these exact keys:',
        '{',
        '  "brightness": integer 50..150 (default 100),',
        '  "contrast": integer 50..150 (default 100),',
        '  "saturation": integer 0..200 (default 100),',
        '  "blur": integer 0..8 (default 0),',
        '  "warmth": integer -50..50 (default 0),',
        '  "sharpness": integer 0..100 (default 0),',
        '  "vignette": integer 0..100 (default 0),',
        '  "preset": "original"|"vivid"|"warm"|"cool"|"bw"|"sepia"|"fade"|"cinematic"|"vintage"|"dramatic"|"matte"|"golden",',
        '  "rotateDeg": 0|90|180|270,',
        '  "flipH": boolean,',
        '  "flipV": boolean,',
        '  "cropRatio": "original"|"1:1"|"4:5"|"16:9"|"9:16"|"4:3"|"3:4",',
        '  "removeBg": boolean,',
        '  "bgColor": "transparent" or hex like "#FFFFFF"|"#101B3D"|"#3978F6"|"#19BFA5",',
        '  "bgGradient": "none"|"navy"|"sunset"|"emerald"|"purple"|"sky"|"studio",',
        '  "frameWidth": integer 0..32 (default 0),',
        '  "frameColor": hex like "#FFFFFF"|"#101B3D"|"#FBBF24",',
        '  "cornerRadius": integer 0..100 (default 0),',
        '  "caption": string max 60 chars (empty if user did not request text on the image),',
        '  "captionPos": "top"|"center"|"bottom",',
        '  "captionColor": "#FFFFFF"|"#071024"|"#FACC15",',
        '  "captionBg": boolean (true if a pill backdrop improves readability),',
        '  "watermark": string max 30 chars (empty unless user asks for a watermark/signature),',
        '  "requiresPaidForPhotorealistic": boolean (true if user wants outfit/face/object/real-scene replacement),',
        '  "explanation": concise 1-2 sentence honest explanation matching language describing what edits were applied to the returned image',
        '}',
      ].join('\n');

      const result = await ai.interactions.create({
        model: FREE_MODEL,
        input: prompt,
        store: false,
      });

      const parsed = extractJsonObject<Record<string, unknown>>(result.output_text ?? '');
      if (!parsed) {
        res.json({ ok: true, source: 'local_free', recipe: fallback });
        return;
      }

      const validPresets = new Set([
        'original',
        'vivid',
        'warm',
        'cool',
        'bw',
        'sepia',
        'fade',
        'cinematic',
        'vintage',
        'dramatic',
        'matte',
        'golden',
      ]);
      const validCrops = new Set(['original', '1:1', '4:5', '16:9', '9:16', '4:3', '3:4']);
      const validGradients = new Set(['none', 'navy', 'sunset', 'emerald', 'purple', 'sky', 'studio']);
      const validCaptionPos = new Set(['top', 'center', 'bottom']);
      const validCaptionColors = new Set(['#FFFFFF', '#071024', '#FACC15']);
      const rawRotate = Number(parsed.rotateDeg);
      const safeRotate = [0, 90, 180, 270].includes(rawRotate) ? rawRotate : 0;
      const rawBg = typeof parsed.bgColor === 'string' ? parsed.bgColor.trim() : 'transparent';
      const safeBg =
        rawBg === 'transparent' || /^#[0-9a-fA-F]{6}$/.test(rawBg) ? rawBg : 'transparent';
      const rawFrameColor = typeof parsed.frameColor === 'string' ? parsed.frameColor.trim() : '#FFFFFF';
      const safeFrameColor = /^#[0-9a-fA-F]{6}$/.test(rawFrameColor) ? rawFrameColor : '#FFFFFF';
      const caption =
        typeof parsed.caption === 'string' && parsed.caption.trim()
          ? parsed.caption.trim().slice(0, 60)
          : fallback.caption;

      res.json({
        ok: true,
        source: 'gemini_free',
        recipe: {
          brightness: clampNum(parsed.brightness, 50, 150, fallback.brightness),
          contrast: clampNum(parsed.contrast, 50, 150, fallback.contrast),
          saturation: clampNum(parsed.saturation, 0, 200, fallback.saturation),
          blur: clampNum(parsed.blur, 0, 8, fallback.blur),
          warmth: clampNum(parsed.warmth, -50, 50, fallback.warmth),
          sharpness: clampNum(parsed.sharpness, 0, 100, fallback.sharpness),
          vignette: clampNum(parsed.vignette, 0, 100, fallback.vignette),
          preset: validPresets.has(String(parsed.preset))
            ? String(parsed.preset)
            : fallback.preset,
          rotateDeg: safeRotate,
          flipH: Boolean(parsed.flipH ?? fallback.flipH),
          flipV: Boolean(parsed.flipV ?? fallback.flipV),
          cropRatio: validCrops.has(String(parsed.cropRatio))
            ? String(parsed.cropRatio)
            : fallback.cropRatio,
          removeBg: Boolean(parsed.removeBg || fallback.removeBg),
          bgColor: safeBg !== 'transparent' ? safeBg : fallback.bgColor,
          bgGradient: validGradients.has(String(parsed.bgGradient))
            ? String(parsed.bgGradient)
            : fallback.bgGradient,
          frameWidth: clampNum(parsed.frameWidth, 0, 32, fallback.frameWidth),
          frameColor: safeFrameColor,
          cornerRadius: clampNum(parsed.cornerRadius, 0, 100, fallback.cornerRadius),
          caption,
          captionPos: validCaptionPos.has(String(parsed.captionPos))
            ? String(parsed.captionPos)
            : fallback.captionPos,
          captionColor: validCaptionColors.has(String(parsed.captionColor))
            ? String(parsed.captionColor)
            : fallback.captionColor,
          captionBg: Boolean(parsed.captionBg ?? (caption ? true : false)),
          watermark:
            typeof parsed.watermark === 'string' ? parsed.watermark.trim().slice(0, 30) : '',
          requiresPaidForPhotorealistic: Boolean(
            parsed.requiresPaidForPhotorealistic || fallback.requiresPaidForPhotorealistic
          ),
          explanation:
            typeof parsed.explanation === 'string' && parsed.explanation.trim()
              ? parsed.explanation.trim().slice(0, 400)
              : fallback.explanation,
        },
      });
    } catch {
      res.json({ ok: true, source: 'local_free', recipe: fallback });
    }
  });

  // --- 2. Social Media Manager (Honest OAuth Readiness + Demo Mode) ---

  app.get('/api/social/status', async (req: Request, res: Response) => {
    const bearer = extractBearerToken(req);
    const verifiedUser = bearer ? await verifyAuthTokenAsync(bearer) : null;

    const connMap = new Map<string, { connected: number; account_label: string | null; mode: string; updated_at: number }>();
    if (verifiedUser) {
      const rows = db
        .prepare(
          'SELECT platform, connected, account_label, mode, updated_at FROM social_connections WHERE owner_id = ?'
        )
        .all(verifiedUser.id) as Array<{
        platform: string;
        connected: number;
        account_label: string | null;
        mode: string;
        updated_at: number;
      }>;
      for (const row of rows) {
        connMap.set(row.platform, row);
      }
    }

    const platforms = VALID_PLATFORMS.map((platform) => {
      const cfg = isPlatformConfigured(platform);
      const saved = connMap.get(platform);
      const isConnected = cfg.apiConfigured && saved?.connected === 1;
      return {
        platform,
        apiConfigured: cfg.apiConfigured,
        connected: isConnected,
        mode: isConnected ? 'live' : 'demo_manual',
        accountLabel: isConnected ? saved?.account_label ?? null : null,
        missingEnvVars: cfg.missingEnvVars,
        approvalNote: cfg.approvalNote,
        analytics: getDemoAnalytics(platform),
        updatedAt: saved?.updated_at ?? null,
      };
    });

    res.json({
      ok: true,
      anyLiveApiConfigured: platforms.some((p) => p.apiConfigured),
      demoNotice: true,
      platforms,
    });
  });

  app.post('/api/social/disconnect', requireAuth, (req: RequestWithAuth, res: Response) => {
    const body = (req.body ?? {}) as { platform?: unknown };
    const platform = String(body.platform || '').trim().toLowerCase() as SocialPlatformId;
    if (!VALID_PLATFORMS.includes(platform)) {
      res.status(400).json({ error: 'Invalid platform identifier.' });
      return;
    }

    const ts = Date.now();
    db.prepare(
      `INSERT INTO social_connections (owner_id, platform, connected, account_label, mode, updated_at)
       VALUES (?, ?, 0, NULL, 'manual', ?)
       ON CONFLICT(owner_id, platform) DO UPDATE SET
         connected = 0,
         account_label = NULL,
         mode = 'manual',
         updated_at = excluded.updated_at`
    ).run(req.authUser!.id, platform, ts);

    res.json({ ok: true, platform, connected: false, mode: 'demo_manual' });
  });

  app.post('/api/social/generate', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, 'social_gen', 20)) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
      return;
    }
    const body = (req.body ?? {}) as {
      platform?: unknown;
      topic?: unknown;
      tone?: unknown;
      mode?: unknown;
      language?: unknown;
      sampleMetrics?: unknown;
    };
    const language: Language = body.language === 'sw' ? 'sw' : 'en';
    const rawPlatform = String(body.platform || 'instagram').toLowerCase() as SocialPlatformId;
    const platform: SocialPlatformId = VALID_PLATFORMS.includes(rawPlatform)
      ? rawPlatform
      : 'instagram';
    const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 500) : '';
    const tone = typeof body.tone === 'string' ? body.tone.trim().slice(0, 60) : 'professional';
    const mode = body.mode === 'reply' ? 'reply' : body.mode === 'report' ? 'report' : 'post';

    if (mode !== 'report' && !topic) {
      res.status(400).json({
        error:
          language === 'sw'
            ? 'Tafadhali andika mada au ujumbe wa mteja.'
            : 'Please enter a topic or customer comment.',
      });
      return;
    }

    const ai = getGenAI();
    if (!ai) {
      res.status(503).json({
        error:
          language === 'sw'
            ? 'GEMINI_API_KEY haijawekwa kwenye server.'
            : 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const prompt =
      mode === 'report'
        ? [
            `Generate a short, practical ${platform} performance report in ${language === 'sw' ? 'Kiswahili' : 'English'}.`,
            TANZANIAN_CONTENT_TONE_NOTE,
            `Clearly state at the top that these numbers are SAMPLE / DEMO data until the official ${platform} API is connected.`,
            `Metrics: ${JSON.stringify(getDemoAnalytics(platform))}`,
            'Include: 3 key observations and 3 concrete free growth actions for next week.',
          ].join('\n')
        : mode === 'reply'
        ? [
            `Draft 2 polite, helpful ${platform} comment/message replies in ${language === 'sw' ? 'Kiswahili' : 'English'} with a ${tone} tone.`,
            TANZANIAN_CONTENT_TONE_NOTE,
            `Customer comment/message: "${topic}"`,
            'Label them Option 1 (Short) and Option 2 (Warm & Detailed). Remind that the user must review and approve before sending.',
          ].join('\n')
        : [
            `Create an engaging ${platform} post in ${language === 'sw' ? 'Kiswahili' : 'English'} with a ${tone} tone.`,
            TANZANIAN_CONTENT_TONE_NOTE,
            `Topic: "${topic}"`,
            'Return ONLY valid JSON with keys: "title" (max 60 chars), "caption" (engaging post with clear hook and call-to-action), "hashtags" (space-separated 6-10 relevant hashtags).',
          ].join('\n');

    try {
      const result = await ai.interactions.create({
        model: FREE_MODEL,
        input: prompt,
        store: false,
      });
      const text = (result.output_text ?? '').trim();

      if (mode === 'post') {
        const parsed = extractJsonObject<{ title?: string; caption?: string; hashtags?: string }>(text);
        res.json({
          ok: true,
          mode,
          platform,
          title: (parsed?.title || topic.slice(0, 50)).slice(0, 80),
          caption: (parsed?.caption || text).slice(0, 2200),
          hashtags: (parsed?.hashtags || `#${platform} #ALPHANOVAAI`).slice(0, 400),
        });
        return;
      }

      res.json({ ok: true, mode, platform, text });
    } catch (err) {
      console.error('/api/social/generate error:', err);
      res.status(502).json({
        error:
          language === 'sw'
            ? 'Imeshindwa kutengeneza maudhui sasa hivi. Jaribu tena.'
            : 'Could not generate content right now. Please try again.',
      });
    }
  });

  app.post('/api/social/analyze-comments', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, 'social_scan', 15)) {
      res.status(429).json({ error: 'Too many scan requests. Please wait a moment.' });
      return;
    }

    const body = (req.body ?? {}) as {
      language?: unknown;
      platforms?: unknown;
    };
    const language: Language = body.language === 'sw' ? 'sw' : 'en';
    const rawPlatforms = Array.isArray(body.platforms) ? body.platforms : [];

    type ScanPlatform = 'instagram' | 'tiktok' | 'facebook' | 'linkedin' | 'youtube';
    const ALLOWED_SCAN: ScanPlatform[] = ['instagram', 'tiktok', 'facebook', 'linkedin', 'youtube'];

    const normalized = rawPlatforms
      .map((entry) => {
        if (!entry || typeof entry !== 'object') return null;
        const rec = entry as { platform?: unknown; likes?: unknown; comments?: unknown };
        const p = String(rec.platform || '').toLowerCase() as ScanPlatform;
        if (!ALLOWED_SCAN.includes(p)) return null;
        const likes =
          typeof rec.likes === 'number' && Number.isFinite(rec.likes) && rec.likes > 0
            ? Math.min(100_000_000, Math.floor(rec.likes))
            : 0;
        const comments = Array.isArray(rec.comments)
          ? rec.comments
              .map((c) => (typeof c === 'string' ? c.trim().slice(0, 280) : ''))
              .filter((c) => c.length >= 2)
              .slice(0, 60)
          : [];
        return { platform: p, likes, comments };
      })
      .filter((x): x is { platform: ScanPlatform; likes: number; comments: string[] } => Boolean(x));

    const allComments = normalized.flatMap((item) =>
      item.comments.map((text) => ({ platform: item.platform, text }))
    );

    if (allComments.length === 0) {
      res.status(400).json({
        error:
          language === 'sw'
            ? 'Bandika angalau comment moja kutoka Instagram, TikTok, Facebook, LinkedIn au YouTube ili kuchambua.'
            : 'Paste at least one real comment from Instagram, TikTok, Facebook, LinkedIn, or YouTube to analyze.',
      });
      return;
    }

    const ai = getGenAI();
    if (!ai) {
      res.status(503).json({
        error:
          language === 'sw'
            ? 'GEMINI_API_KEY haijawekwa kwenye server.'
            : 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const totalLikes = normalized.reduce((sum, p) => sum + p.likes, 0);
    const totalComments = allComments.length;
    const formattedList = allComments
      .map((c, idx) => `${idx + 1}. [${c.platform.toUpperCase()}] ${c.text}`)
      .join('\n');

    const prompt = [
      `Analyze ONLY the real user-provided social media comments below. Do NOT invent extra comments or fake metrics.`,
      `Language for all output fields: ${language === 'sw' ? 'Natural Tanzanian Kiswahili (warm, clear, slightly lively when appropriate)' : 'Clear, warm English'}.`,
      TANZANIAN_CONTENT_TONE_NOTE,
      `User-provided totals: ${totalLikes} likes, ${totalComments} pasted comments.`,
      `Comments:\n${formattedList}`,
      `Return concise, actionable JSON covering:`,
      `- headline: 1 crisp sentence summarizing overall reaction`,
      `- positivePercent, questionsPercent, criticismPercent, suggestionsPercent (integers summing to ~100)`,
      `- keyTakeaway: 1-2 sentences answering "Umejifunza nini?" / "What did you learn?"`,
      `- improvements: array of 3-4 concrete actionable improvements based directly on these comments`,
      `- highlights: up to 5 notable comments from the input list with platform, comment text, category ("positive" | "question" | "criticism" | "suggestion"), and a warm, respectful, optionally lightly witty suggestedReply.`,
    ].join('\n');

    try {
      const interaction = await ai.interactions.create({
        model: FREE_MODEL,
        input: prompt,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              headline: { type: 'string' },
              positivePercent: { type: 'integer' },
              questionsPercent: { type: 'integer' },
              criticismPercent: { type: 'integer' },
              suggestionsPercent: { type: 'integer' },
              keyTakeaway: { type: 'string' },
              improvements: { type: 'array', items: { type: 'string' } },
              highlights: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    platform: { type: 'string' },
                    comment: { type: 'string' },
                    category: { type: 'string' },
                    suggestedReply: { type: 'string' },
                  },
                  required: ['platform', 'comment', 'category', 'suggestedReply'],
                },
              },
            },
            required: [
              'headline',
              'positivePercent',
              'questionsPercent',
              'criticismPercent',
              'suggestionsPercent',
              'keyTakeaway',
              'improvements',
              'highlights',
            ],
          },
        },
      });

      const rawJson = (interaction.output_text ?? '').trim();
      const parsed = JSON.parse(rawJson) as {
        headline: string;
        positivePercent: number;
        questionsPercent: number;
        criticismPercent: number;
        suggestionsPercent: number;
        keyTakeaway: string;
        improvements: string[];
        highlights: Array<{
          platform: string;
          comment: string;
          category: string;
          suggestedReply: string;
        }>;
      };

      res.json({
        ok: true,
        totals: { totalLikes, totalComments },
        analysis: parsed,
      });
    } catch (err) {
      console.error('/api/social/analyze-comments error:', err);
      res.status(502).json({
        error:
          language === 'sw'
            ? 'Imeshindwa kuchambua comments kwa sasa. Jaribu tena.'
            : 'Could not analyze comments right now. Please try again.',
      });
    }
  });

  app.get('/api/social/posts', requireAuth, (req: RequestWithAuth, res: Response) => {
    const rows = db
      .prepare(
        `SELECT id, platform, title, caption, hashtags, media_note AS mediaNote, scheduled_for AS scheduledFor,
                status, approved, approved_at AS approvedAt, publish_note AS publishNote,
                created_at AS createdAt, updated_at AS updatedAt
         FROM social_posts
         WHERE owner_id = ?
         ORDER BY updated_at DESC
         LIMIT 100`
      )
      .all(req.authUser!.id) as Array<Record<string, unknown>>;

    res.json({
      ok: true,
      posts: rows.map((r) => ({ ...r, approved: r.approved === 1 })),
    });
  });

  app.post('/api/social/posts', requireAuth, (req: RequestWithAuth, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawPlatform = String(body.platform || '').trim().toLowerCase() as SocialPlatformId;
    if (!VALID_PLATFORMS.includes(rawPlatform)) {
      res.status(400).json({ error: 'Invalid platform.' });
      return;
    }
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 100) : '';
    const caption = typeof body.caption === 'string' ? body.caption.trim().slice(0, 2200) : '';
    const hashtags = typeof body.hashtags === 'string' ? body.hashtags.trim().slice(0, 400) : '';
    const mediaNote = typeof body.mediaNote === 'string' ? body.mediaNote.trim().slice(0, 200) : null;
    const scheduledFor =
      typeof body.scheduledFor === 'string' && body.scheduledFor.trim()
        ? body.scheduledFor.trim().slice(0, 40)
        : null;

    if (!caption) {
      res.status(400).json({ error: 'Post caption is required.' });
      return;
    }

    const id = safeId('post');
    const ts = Date.now();
    // Always start unapproved — requires explicit user approval before publishing/scheduling
    db.prepare(
      `INSERT INTO social_posts (id, owner_id, platform, title, caption, hashtags, media_note, scheduled_for, status, approved, approved_at, publish_note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', 0, NULL, NULL, ?, ?)`
    ).run(id, req.authUser!.id, rawPlatform, title || caption.slice(0, 50), caption, hashtags, mediaNote, scheduledFor, ts, ts);

    res.status(201).json({
      ok: true,
      post: {
        id,
        platform: rawPlatform,
        title: title || caption.slice(0, 50),
        caption,
        hashtags,
        mediaNote,
        scheduledFor,
        status: 'draft',
        approved: false,
        approvedAt: null,
        publishNote: null,
        createdAt: ts,
        updatedAt: ts,
      },
    });
  });

  app.post('/api/social/posts/:id/approve', requireAuth, (req: RequestWithAuth, res: Response) => {
    const postId = String(req.params.id || '').trim();
    const body = (req.body ?? {}) as { approved?: unknown; language?: unknown };
    const language: Language = body.language === 'sw' ? 'sw' : 'en';
    if (body.approved !== true) {
      res.status(400).json({
        error:
          language === 'sw'
            ? 'Idhini ya wazi ya mtumiaji inahitajika kabla ya kuandaa kuchapisha.'
            : 'Explicit user approval is required before preparing a post to publish.',
      });
      return;
    }

    const existing = db
      .prepare('SELECT id, platform FROM social_posts WHERE id = ? AND owner_id = ?')
      .get(postId, req.authUser!.id) as { id: string; platform: SocialPlatformId } | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }

    const cfg = isPlatformConfigured(existing.platform);
    const ts = Date.now();
    // Honest status: never claim live publishing occurred without official API credentials & OAuth session
    const nextStatus = cfg.apiConfigured ? 'approved_awaiting_oauth' : 'queued_manual';
    const note = cfg.apiConfigured
      ? language === 'sw'
        ? 'Imeidhinishwa. Unganisha akaunti rasmi ya OAuth ili kuchapisha moja kwa moja.'
        : 'Approved. Complete official OAuth sign-in to publish automatically.'
      : language === 'sw'
      ? `Imeidhinishwa kwa uchapishaji wa mkono. API ya ${existing.platform} haijaunganishwa bado — nakili na uchapishe moja kwa moja kwenye programu.`
      : `Approved for manual publishing. ${existing.platform} API is not configured yet — copy & paste directly into the app.`;

    db.prepare(
      `UPDATE social_posts
       SET approved = 1, approved_at = ?, status = ?, publish_note = ?, updated_at = ?
       WHERE id = ? AND owner_id = ?`
    ).run(ts, nextStatus, note, ts, postId, req.authUser!.id);

    res.json({
      ok: true,
      id: postId,
      status: nextStatus,
      approved: true,
      publishNote: note,
    });
  });

  app.delete('/api/social/posts/:id', requireAuth, (req: RequestWithAuth, res: Response) => {
    const postId = String(req.params.id || '').trim();
    const info = db
      .prepare('DELETE FROM social_posts WHERE id = ? AND owner_id = ?')
      .run(postId, req.authUser!.id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    res.json({ ok: true, id: postId });
  });

  // --- 3. WhatsApp Business Inquiries & Safe Reply Drafting ---

  app.get('/api/whatsapp/inquiries', requireAuth, (req: RequestWithAuth, res: Response) => {
    const rows = db
      .prepare(
        `SELECT id, customer_name AS customerName, phone_number AS phoneNumber, message,
                category, status, draft_reply AS draftReply, created_at AS createdAt, updated_at AS updatedAt
         FROM whatsapp_inquiries
         WHERE owner_id = ?
         ORDER BY updated_at DESC
         LIMIT 100`
      )
      .all(req.authUser!.id) as Array<{
      id: string;
      customerName: string;
      phoneNumber: string;
      message: string;
      category: string;
      status: string;
      draftReply: string | null;
      createdAt: number;
      updatedAt: number;
    }>;

    res.json({
      ok: true,
      whatsappApiConfigured: isPlatformConfigured('whatsapp').apiConfigured,
      inquiries: rows.map((row) => ({
        ...row,
        waLink: row.draftReply ? buildSafeWhatsAppUrl(row.phoneNumber, row.draftReply) : null,
      })),
    });
  });

  app.post('/api/whatsapp/inquiries', requireAuth, (req: RequestWithAuth, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const customerName =
      typeof body.customerName === 'string' ? body.customerName.trim().slice(0, 80) : '';
    const phoneNumber =
      typeof body.phoneNumber === 'string' ? body.phoneNumber.trim().slice(0, 24) : '';
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 1200) : '';
    const allowedCategories = new Set(['general', 'pricing', 'order', 'support', 'promo']);
    const category = allowedCategories.has(String(body.category)) ? String(body.category) : 'general';
    const draftReply =
      typeof body.draftReply === 'string' && body.draftReply.trim()
        ? body.draftReply.trim().slice(0, 1500)
        : null;

    if (!customerName || !message) {
      res.status(400).json({ error: 'Customer name and inquiry message are required.' });
      return;
    }

    const id = safeId('wa');
    const ts = Date.now();
    db.prepare(
      `INSERT INTO whatsapp_inquiries (id, owner_id, customer_name, phone_number, message, category, status, draft_reply, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?, ?)`
    ).run(id, req.authUser!.id, customerName, phoneNumber, message, category, draftReply, ts, ts);

    res.status(201).json({
      ok: true,
      inquiry: {
        id,
        customerName,
        phoneNumber,
        message,
        category,
        status: 'open',
        draftReply,
        waLink: draftReply ? buildSafeWhatsAppUrl(phoneNumber, draftReply) : null,
        createdAt: ts,
        updatedAt: ts,
      },
    });
  });

  app.patch('/api/whatsapp/inquiries/:id', requireAuth, (req: RequestWithAuth, res: Response) => {
    const id = String(req.params.id || '').trim();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const existing = db
      .prepare('SELECT id, phone_number FROM whatsapp_inquiries WHERE id = ? AND owner_id = ?')
      .get(id, req.authUser!.id) as { id: string; phone_number: string } | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }

    const allowedStatuses = new Set(['open', 'drafted', 'resolved']);
    const nextStatus = allowedStatuses.has(String(body.status)) ? String(body.status) : null;
    const nextDraft =
      typeof body.draftReply === 'string' ? body.draftReply.trim().slice(0, 1500) : null;
    const ts = Date.now();

    if (nextDraft !== null && nextStatus) {
      db.prepare(
        'UPDATE whatsapp_inquiries SET draft_reply = ?, status = ?, updated_at = ? WHERE id = ? AND owner_id = ?'
      ).run(nextDraft, nextStatus, ts, id, req.authUser!.id);
    } else if (nextDraft !== null) {
      db.prepare(
        'UPDATE whatsapp_inquiries SET draft_reply = ?, status = ?, updated_at = ? WHERE id = ? AND owner_id = ?'
      ).run(nextDraft, 'drafted', ts, id, req.authUser!.id);
    } else if (nextStatus) {
      db.prepare(
        'UPDATE whatsapp_inquiries SET status = ?, updated_at = ? WHERE id = ? AND owner_id = ?'
      ).run(nextStatus, ts, id, req.authUser!.id);
    }

    res.json({
      ok: true,
      id,
      waLink: nextDraft ? buildSafeWhatsAppUrl(existing.phone_number, nextDraft) : null,
    });
  });

  app.delete('/api/whatsapp/inquiries/:id', requireAuth, (req: RequestWithAuth, res: Response) => {
    const id = String(req.params.id || '').trim();
    const info = db
      .prepare('DELETE FROM whatsapp_inquiries WHERE id = ? AND owner_id = ?')
      .run(id, req.authUser!.id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }
    res.json({ ok: true, id });
  });

  app.post('/api/whatsapp/draft', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, 'wa_draft', 20)) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
      return;
    }
    const body = (req.body ?? {}) as {
      mode?: unknown;
      customerName?: unknown;
      phoneNumber?: unknown;
      message?: unknown;
      businessInfo?: unknown;
      language?: unknown;
    };
    const language: Language = body.language === 'sw' ? 'sw' : 'en';
    const mode = body.mode === 'promo' ? 'promo' : 'reply';
    const customerName =
      typeof body.customerName === 'string' ? body.customerName.trim().slice(0, 80) : '';
    const phoneNumber =
      typeof body.phoneNumber === 'string' ? body.phoneNumber.trim().slice(0, 24) : '';
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 1200) : '';
    const businessInfo =
      typeof body.businessInfo === 'string' ? body.businessInfo.trim().slice(0, 400) : '';

    if (!message) {
      res.status(400).json({
        error:
          language === 'sw'
            ? 'Tafadhali andika ujumbe wa mteja au ofa.'
            : 'Please enter the customer message or promo details.',
      });
      return;
    }

    const ai = getGenAI();
    if (!ai) {
      res.status(503).json({
        error:
          language === 'sw'
            ? 'GEMINI_API_KEY haijawekwa kwenye server.'
            : 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const prompt =
      mode === 'promo'
        ? [
            `Write a clean, trustworthy WhatsApp Business promotional message in ${language === 'sw' ? 'Kiswahili' : 'English'}.`,
            TANZANIAN_CONTENT_TONE_NOTE,
            `Offer details: "${message}"`,
            businessInfo ? `Business info: "${businessInfo}"` : '',
            'Keep it concise, friendly, mobile-readable, no spammy ALL CAPS, and end with a clear call-to-action.',
          ]
            .filter(Boolean)
            .join('\n')
        : [
            `Write a warm, clear WhatsApp Business customer reply in ${language === 'sw' ? 'Kiswahili' : 'English'}.`,
            TANZANIAN_CONTENT_TONE_NOTE,
            customerName ? `Customer name: ${customerName}` : '',
            `Customer message: "${message}"`,
            businessInfo ? `Business context: "${businessInfo}"` : '',
            'Never invent prices or delivery dates not provided. Keep the reply concise and ready for the owner to review and send.',
          ]
            .filter(Boolean)
            .join('\n');

    try {
      const result = await ai.interactions.create({
        model: FREE_MODEL,
        input: prompt,
        store: false,
      });
      const draft = (result.output_text ?? '').trim().slice(0, 1500);
      res.json({
        ok: true,
        draft,
        whatsappApiConfigured: isPlatformConfigured('whatsapp').apiConfigured,
        waLink: buildSafeWhatsAppUrl(phoneNumber, draft),
        requiresManualSend: !isPlatformConfigured('whatsapp').apiConfigured,
      });
    } catch (err) {
      console.error('/api/whatsapp/draft error:', err);
      res.status(502).json({
        error:
          language === 'sw'
            ? 'Imeshindwa kuandaa ujumbe sasa hivi.'
            : 'Failed to draft the WhatsApp message right now.',
      });
    }
  });

  // --- 4. AI Agent Planner & Confirmation-Gated Executor ---

  app.post('/api/agent/plan', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, 'agent_plan', 15)) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
      return;
    }
    const body = (req.body ?? {}) as { goal?: unknown; language?: unknown };
    const language: Language = body.language === 'sw' ? 'sw' : 'en';
    const goal = typeof body.goal === 'string' ? body.goal.trim().slice(0, 600) : '';

    if (!goal) {
      res.status(400).json({
        error:
          language === 'sw'
            ? 'Tafadhali andika kazi unayotaka AI Agent ipange.'
            : 'Please enter a goal for the AI Agent to plan.',
      });
      return;
    }

    const ai = getGenAI();
    const fallbackPlan = {
      goal,
      summary:
        language === 'sw'
          ? 'Mpango wa bure umeandaliwa kulingana na ombi lako. Thibitisha hatua kabla ya kutekeleza.'
          : 'A free execution plan has been prepared. Confirm before executing any actions.',
      steps: [
        {
          id: 'step_1',
          action: 'draft_social_post',
          label:
            language === 'sw'
              ? 'Tengeneza rasimu ya post ya Instagram/Facebook (haitachapishwa bila idhini)'
              : 'Create a social post draft (not published without approval)',
          requiresConfirmation: true,
          params: { platform: 'instagram', topic: goal },
        },
        {
          id: 'step_2',
          action: 'draft_whatsapp_reply',
          label:
            language === 'sw'
              ? 'Andaa ujumbe wa WhatsApp Business wa kufuatilia wateja'
              : 'Prepare a WhatsApp Business customer follow-up draft',
          requiresConfirmation: true,
          params: { mode: 'promo', message: goal },
        },
      ],
    };

    if (!ai) {
      res.json({ ok: true, source: 'local_free', plan: fallbackPlan });
      return;
    }

    try {
      const prompt = [
        'You are the ALPHANOVA AI Task Planner.',
        TANZANIAN_CONTENT_TONE_NOTE,
        `Language: ${language === 'sw' ? 'Kiswahili (Sanifu)' : 'English'}.`,
        `User goal: "${goal}"`,
        'Allowed actions ONLY (never invent unsupported actions):',
        '- "draft_social_post": creates a draft post saved in SQLite (params: { "platform": "facebook"|"instagram"|"tiktok"|"youtube"|"whatsapp", "topic": string })',
        '- "draft_whatsapp_reply": prepares a WhatsApp reply/promo draft (params: { "mode": "reply"|"promo", "message": string, "customerName": string })',
        '- "save_inquiry": saves a customer inquiry entry in SQLite (params: { "customerName": string, "phoneNumber": string, "message": string })',
        '- "generate_report": creates a clearly labeled sample social media performance report (params: { "platform": "facebook"|"instagram"|"tiktok"|"youtube"|"whatsapp" })',
        '- "open_image_studio": guidance step telling user to open the Image Studio page (params: {})',
        'Return ONLY valid JSON: { "summary": string, "steps": [ { "id": string, "action": string, "label": string, "requiresConfirmation": true, "params": object } ] } with 1 to 4 practical steps.',
      ].join('\n');

      const result = await ai.interactions.create({
        model: FREE_MODEL,
        input: prompt,
        store: false,
      });

      const parsed = extractJsonObject<{
        summary?: string;
        steps?: Array<{
          id?: string;
          action?: string;
          label?: string;
          requiresConfirmation?: boolean;
          params?: Record<string, unknown>;
        }>;
      }>(result.output_text ?? '');

      const allowedActions = new Set([
        'draft_social_post',
        'draft_whatsapp_reply',
        'save_inquiry',
        'generate_report',
        'open_image_studio',
      ]);

      const validSteps = Array.isArray(parsed?.steps)
        ? parsed!.steps
            .filter((s) => s && typeof s.action === 'string' && allowedActions.has(s.action))
            .slice(0, 4)
            .map((s, idx) => ({
              id: `step_${idx + 1}`,
              action: String(s.action),
              label:
                typeof s.label === 'string' && s.label.trim()
                  ? s.label.trim().slice(0, 200)
                  : String(s.action),
              requiresConfirmation: true,
              params: s.params && typeof s.params === 'object' ? s.params : {},
            }))
        : [];

      if (validSteps.length === 0) {
        res.json({ ok: true, source: 'local_free', plan: fallbackPlan });
        return;
      }

      res.json({
        ok: true,
        source: 'gemini_free',
        plan: {
          goal,
          summary:
            typeof parsed?.summary === 'string' && parsed.summary.trim()
              ? parsed.summary.trim().slice(0, 400)
              : fallbackPlan.summary,
          steps: validSteps,
        },
      });
    } catch {
      res.json({ ok: true, source: 'local_free', plan: fallbackPlan });
    }
  });

  app.post('/api/agent/execute', requireAuth, async (req: RequestWithAuth, res: Response) => {
    const body = (req.body ?? {}) as {
      confirmed?: unknown;
      goal?: unknown;
      language?: unknown;
      steps?: Array<{ id?: string; action?: string; label?: string; params?: Record<string, unknown> }>;
    };
    const language: Language = body.language === 'sw' ? 'sw' : 'en';

    if (body.confirmed !== true) {
      res.status(400).json({
        error:
          language === 'sw'
            ? 'Thibitisho lako linahitajika kabla AI Agent haijatekeleza hatua hizi.'
            : 'Your explicit confirmation is required before the AI Agent executes these steps.',
      });
      return;
    }

    const goal = typeof body.goal === 'string' ? body.goal.trim().slice(0, 600) : 'Agent task';
    const steps = Array.isArray(body.steps) ? body.steps.slice(0, 4) : [];
    if (steps.length === 0) {
      res.status(400).json({ error: 'No steps provided to execute.' });
      return;
    }

    const ai = getGenAI();
    const results: Array<{
      id: string;
      action: string;
      label: string;
      ok: boolean;
      detail: string;
      navigateTo?: 'social' | 'image-studio';
    }> = [];

    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      const stepId = typeof step?.id === 'string' ? step.id : `step_${i + 1}`;
      const action = typeof step?.action === 'string' ? step.action : '';
      const label = typeof step?.label === 'string' ? step.label.slice(0, 200) : action;
      const params = step?.params && typeof step.params === 'object' ? step.params : {};

      try {
        if (action === 'draft_social_post') {
          const rawPlat = String(params.platform || 'instagram').toLowerCase() as SocialPlatformId;
          const platform: SocialPlatformId = VALID_PLATFORMS.includes(rawPlat) ? rawPlat : 'instagram';
          const topic = String(params.topic || goal).slice(0, 400);
          let title = topic.slice(0, 60);
          let caption = topic;
          let hashtags = `#${platform} #ALPHANOVAAI`;

          if (ai) {
            const out = await ai.interactions.create({
              model: FREE_MODEL,
              input: `Create a short ${platform} post in ${language === 'sw' ? 'Kiswahili' : 'English'} about "${topic}". Return ONLY JSON: {"title": string, "caption": string, "hashtags": string}.`,
              store: false,
            });
            const parsed = extractJsonObject<{ title?: string; caption?: string; hashtags?: string }>(
              out.output_text ?? ''
            );
            if (parsed?.caption) caption = parsed.caption.slice(0, 2000);
            if (parsed?.title) title = parsed.title.slice(0, 90);
            if (parsed?.hashtags) hashtags = parsed.hashtags.slice(0, 350);
          }

          const postId = safeId('post');
          const ts = Date.now();
          db.prepare(
            `INSERT INTO social_posts (id, owner_id, platform, title, caption, hashtags, media_note, scheduled_for, status, approved, approved_at, publish_note, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, 'draft', 0, NULL, NULL, ?, ?)`
          ).run(postId, req.authUser!.id, platform, title, caption, hashtags, ts, ts);

          results.push({
            id: stepId,
            action,
            label,
            ok: true,
            navigateTo: 'social',
            detail:
              language === 'sw'
                ? `Rasimu ya ${platform} imehifadhiwa ("${title}"). Haijachapishwa — nenda Social Media kuidhinisha.`
                : `Saved ${platform} draft ("${title}"). Not published yet — review and approve in Social Media Manager.`,
          });
        } else if (action === 'draft_whatsapp_reply') {
          const msg = String(params.message || goal).slice(0, 600);
          const mode = params.mode === 'promo' ? 'promo' : 'reply';
          let draft = msg;
          if (ai) {
            const out = await ai.interactions.create({
              model: FREE_MODEL,
              input: `Write a short, polite WhatsApp Business ${mode} message in ${language === 'sw' ? 'Kiswahili' : 'English'} for: "${msg}".`,
              store: false,
            });
            if (out.output_text?.trim()) draft = out.output_text.trim().slice(0, 1200);
          }

          const waId = safeId('wa');
          const ts = Date.now();
          const customerName =
            typeof params.customerName === 'string' && params.customerName.trim()
              ? params.customerName.trim().slice(0, 80)
              : mode === 'promo'
              ? language === 'sw'
                ? 'Ofa ya WhatsApp'
                : 'WhatsApp Promo Draft'
              : language === 'sw'
              ? 'Mteja Mpya'
              : 'New Customer';
          db.prepare(
            `INSERT INTO whatsapp_inquiries (id, owner_id, customer_name, phone_number, message, category, status, draft_reply, created_at, updated_at)
             VALUES (?, ?, ?, '', ?, ?, 'drafted', ?, ?, ?)`
          ).run(waId, req.authUser!.id, customerName, msg, mode === 'promo' ? 'promo' : 'general', draft, ts, ts);

          results.push({
            id: stepId,
            action,
            label,
            ok: true,
            navigateTo: 'social',
            detail:
              language === 'sw'
                ? 'Rasimu ya WhatsApp imehifadhiwa kwenye Social → WhatsApp Business (haijatumwa kiotomatiki).'
                : 'WhatsApp draft saved in Social → WhatsApp Business (never auto-sent).',
          });
        } else if (action === 'save_inquiry') {
          const customerName = String(params.customerName || 'Customer').trim().slice(0, 80);
          const phoneNumber = String(params.phoneNumber || '').trim().slice(0, 24);
          const msg = String(params.message || goal).trim().slice(0, 1000);
          const waId = safeId('wa');
          const ts = Date.now();
          db.prepare(
            `INSERT INTO whatsapp_inquiries (id, owner_id, customer_name, phone_number, message, category, status, draft_reply, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 'general', 'open', NULL, ?, ?)`
          ).run(waId, req.authUser!.id, customerName, phoneNumber, msg, ts, ts);

          results.push({
            id: stepId,
            action,
            label,
            ok: true,
            navigateTo: 'social',
            detail:
              language === 'sw'
                ? `Ombi la mteja "${customerName}" limehifadhiwa.`
                : `Customer inquiry for "${customerName}" saved.`,
          });
        } else if (action === 'generate_report') {
          const rawPlat = String(params.platform || 'instagram').toLowerCase() as SocialPlatformId;
          const platform: SocialPlatformId = VALID_PLATFORMS.includes(rawPlat) ? rawPlat : 'instagram';
          const sample = getDemoAnalytics(platform);
          results.push({
            id: stepId,
            action,
            label,
            ok: true,
            navigateTo: 'social',
            detail:
              language === 'sw'
                ? `Ripoti ya MFANO (DEMO) ya ${platform}: Views ${sample.views.toLocaleString()}, Likes ${sample.likes.toLocaleString()}, Comments ${sample.comments.toLocaleString()}, Followers ${sample.followers.toLocaleString()}. API rasmi haijaunganishwa.`
                : `SAMPLE (DEMO) ${platform} report: ${sample.views.toLocaleString()} views, ${sample.likes.toLocaleString()} likes, ${sample.comments.toLocaleString()} comments, ${sample.followers.toLocaleString()} followers. Official API is not connected yet.`,
          });
        } else if (action === 'open_image_studio') {
          results.push({
            id: stepId,
            action,
            label,
            ok: true,
            navigateTo: 'image-studio',
            detail:
              language === 'sw'
                ? 'Studio ya Picha iko tayari kutumika bure (pakia, crop, ondoa background, au tengeneza vector).'
                : 'AI Image Studio is ready to open for free editing, background removal, and vector graphics.',
          });
        } else {
          results.push({
            id: stepId,
            action,
            label,
            ok: false,
            detail:
              language === 'sw'
                ? 'Hatua hii haiungwi mkono kiotomatiki kwenye mpango wa bure.'
                : 'This action is not supported automatically on the free plan.',
          });
        }
      } catch (err) {
        console.error('Agent execute step error:', err);
        results.push({
          id: stepId,
          action,
          label,
          ok: false,
          detail:
            language === 'sw'
              ? 'Imeshindwa kutekeleza hatua hii.'
              : 'Failed to execute this step.',
        });
      }
    }

    const runId = safeId('run');
    const ts = Date.now();
    const overallStatus = results.every((r) => r.ok)
      ? 'completed'
      : results.some((r) => r.ok)
      ? 'partial'
      : 'failed';

    db.prepare(
      `INSERT INTO agent_runs (id, owner_id, goal, plan_json, results_json, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(runId, req.authUser!.id, goal, JSON.stringify(steps), JSON.stringify(results), overallStatus, ts, ts);

    res.json({
      ok: true,
      runId,
      status: overallStatus,
      results,
    });
  });

  app.get('/api/agent/runs', requireAuth, (req: RequestWithAuth, res: Response) => {
    const rows = db
      .prepare(
        `SELECT id, goal, results_json AS resultsJson, status, created_at AS createdAt
         FROM agent_runs
         WHERE owner_id = ?
         ORDER BY created_at DESC
         LIMIT 20`
      )
      .all(req.authUser!.id) as Array<{
      id: string;
      goal: string;
      resultsJson: string | null;
      status: string;
      createdAt: number;
    }>;

    res.json({
      ok: true,
      runs: rows.map((r) => {
        let results: unknown[] = [];
        try {
          results = r.resultsJson ? (JSON.parse(r.resultsJson) as unknown[]) : [];
        } catch {
          results = [];
        }
        return { id: r.id, goal: r.goal, status: r.status, createdAt: r.createdAt, results };
      }),
    });
  });
}
