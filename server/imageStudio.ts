import type { Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import type { RequestWithAuth } from './auth.ts';
import {
  checkCanEditImage,
  commitSuccessfulImageEditCredit,
  CREDIT_PACKAGES,
} from './credits.ts';
import { getEffectiveDailyImageLimit } from './subscriptions.ts';

export const IMAGE_STYLES = [
  'realistic',
  'cartoon',
  'anime',
  '3d',
  'illustration',
  'logo',
  'poster',
  'icon',
  'abstract',
  'infographic',
] as const;
export type ImageStyle = (typeof IMAGE_STYLES)[number];

export const IMAGE_ASPECT_RATIOS = ['1:1', '4:5', '16:9'] as const;
export type ImageAspectRatio = (typeof IMAGE_ASPECT_RATIOS)[number];

const DIMENSIONS: Record<ImageAspectRatio, { width: number; height: number }> = {
  '1:1': { width: 1024, height: 1024 },
  '4:5': { width: 1024, height: 1280 },
  '16:9': { width: 1280, height: 720 },
};

const STYLE_GUIDANCE: Record<ImageStyle, string> = {
  realistic:
    'photorealistic DSLR photography with natural lighting, realistic shadows, fine textures, and true-to-life anatomy',
  cartoon:
    'vibrant polished modern cartoon artwork with bold clean outlines, expressive shapes, cel-shading, and lively harmonious colors',
  anime:
    'detailed modern anime artwork with crisp linework, dramatic soft lighting gradients, expressive composition, and rich atmospheric background',
  '3d':
    'sleek 3D rendered artwork aesthetic using layered volumetric radial/linear gradients, specular rim highlights, ambient occlusion shadows, and glossy smooth forms',
  illustration:
    'rich layered digital editorial illustration with atmospheric gradients, soft depth shadows, refined lighting, and crisp artistic shapes',
  logo:
    'minimal iconic modern brand emblem/logo mark centered with balanced negative space and crisp clean paths',
  poster:
    'bold graphic design poster with layered background geometry and strong focal artwork',
  icon:
    'clean crisp geometric app icon on a subtle rounded-square backdrop with balanced lighting and high contrast',
  abstract:
    'contemporary abstract geometric art composition with layered translucent ribbons, smooth gradients, and visual balance',
  infographic:
    'clean structured visual card diagram with icons, divider lines, and accent shapes',
};

// Free Gemini text model — no paid API key required.
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Simple per-IP rate limiter to protect the free generation endpoint from flooding.
const RATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 12;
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

const FORBIDDEN_ELEMENTS = [
  'script',
  'foreignObject',
  'iframe',
  'object',
  'embed',
  'image',
  'audio',
  'video',
  'link',
  'meta',
  'style',
  'animate',
  'animateTransform',
  'animateMotion',
  'set',
];

/**
 * Strictly sanitizes AI-generated SVG markup so it cannot contain executable code,
 * external network references, event handlers, or embedded HTML.
 */
function sanitizeSvg(
  rawOutput: string,
  aspectRatio: ImageAspectRatio,
  allowText: boolean
): string | null {
  const trimmed = rawOutput.trim();
  const match = trimmed.match(/<svg\b[\s\S]*?<\/svg>/i);
  if (!match) return null;

  let svg = match[0];

  // Remove HTML/XML comments and DOCTYPE/processing instructions
  svg = svg.replace(/<!--[\s\S]*?-->/g, '');
  svg = svg.replace(/<!DOCTYPE[\s\S]*?>/gi, '');
  svg = svg.replace(/<\?[\s\S]*?\?>/gi, '');

  // Strip dangerous container and self-closing tags completely
  for (const tag of FORBIDDEN_ELEMENTS) {
    const paired = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi');
    const selfClosing = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
    svg = svg.replace(paired, '').replace(selfClosing, '');
  }

  // Enforce clean text-free visuals unless the user explicitly requested words inside the image
  if (!allowText) {
    svg = svg.replace(/<text\b[^>]*>[\s\S]*?<\/text>/gi, '');
    svg = svg.replace(/<text\b[^>]*\/>/gi, '');
    svg = svg.replace(/<tspan\b[^>]*>[\s\S]*?<\/tspan>/gi, '');
  }

  // Strip inline event handler attributes (on*="...", on*='...', on*=value)
  svg = svg.replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Strip external or script URLs in href / xlink:href (allow only local fragment #id)
  svg = svg.replace(
    /\s+(?:xlink:)?href\s*=\s*("([^"]*)"|'([^']*)')/gi,
    (_full, _quoted, dbl, sgl) => {
      const val = String(dbl ?? sgl ?? '').trim();
      return val.startsWith('#') ? ` href="${val.replace(/[^a-zA-Z0-9_#-]/g, '')}"` : '';
    }
  );

  // Strip dangerous schemes inside style/fill/stroke/filter attributes (allow only url(#id))
  svg = svg.replace(
    /url\(\s*(["']?)([^)"']+)\1\s*\)/gi,
    (_full, _q, target) => {
      const val = String(target ?? '').trim();
      return val.startsWith('#') ? `url(#${val.slice(1).replace(/[^a-zA-Z0-9_-]/g, '')})` : 'none';
    }
  );
  svg = svg.replace(/javascript\s*:/gi, '');
  svg = svg.replace(/expression\s*\(/gi, '');

  // Ensure root <svg> has safe xmlns, explicit width/height, and viewBox
  const { width, height } = DIMENSIONS[aspectRatio];
  const rootMatch = svg.match(/^<svg\b([^>]*)>/i);
  if (!rootMatch) return null;

  let attrs = rootMatch[1] ?? '';
  if (!/\bxmlns\s*=/i.test(attrs)) {
    attrs += ' xmlns="http://www.w3.org/2000/svg"';
  }
  if (!/\bviewBox\s*=/i.test(attrs)) {
    attrs += ` viewBox="0 0 ${width} ${height}"`;
  }
  attrs = attrs
    .replace(/\s+width\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s+height\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  attrs += ` width="${width}" height="${height}"`;

  svg = `<svg${attrs}>${svg.slice(rootMatch[0].length)}`;

  // Basic sanity check: must contain at least one drawing element
  if (!/<(path|circle|ellipse|rect|polygon|polyline|line|text)\b/i.test(svg)) {
    return null;
  }

  // Cap payload size to keep memory/client responsive
  if (svg.length > 180_000) {
    return null;
  }

  return svg;
}

export async function handleGenerateFreeImageRequest(
  req: RequestWithAuth,
  res: Response
): Promise<void> {
  const clientKey = req.socket.remoteAddress || req.ip || 'unknown';
  if (isRateLimited(clientKey)) {
    res.status(429).json({
      ok: false,
      error: 'Maombi mengi mno kwa muda mfupi. Tafadhali subiri dakika chache kisha jaribu tena.',
    });
    return;
  }

  if (!process.env.GEMINI_API_KEY?.trim()) {
    res.status(503).json({
      ok: false,
      error: 'Huduma ya AI haijasanidiwa kwenye seva kwa sasa.',
    });
    return;
  }

  const body = (req.body ?? {}) as {
    prompt?: unknown;
    style?: unknown;
    aspectRatio?: unknown;
    language?: unknown;
  };

  const language = body.language === 'en' ? 'en' : 'sw';
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 500) : '';
  if (prompt.length < 3) {
    res.status(400).json({
      ok: false,
      error:
        language === 'sw'
          ? 'Tafadhali andika maelezo ya picha unayotaka kuchorwa (angalau herufi 3).'
          : 'Please describe the graphic you want to create (at least 3 characters).',
    });
    return;
  }

  const style: ImageStyle =
    typeof body.style === 'string' && (IMAGE_STYLES as readonly string[]).includes(body.style)
      ? (body.style as ImageStyle)
      : 'realistic';

  const aspectRatio: ImageAspectRatio =
    typeof body.aspectRatio === 'string' &&
    (IMAGE_ASPECT_RATIOS as readonly string[]).includes(body.aspectRatio)
      ? (body.aspectRatio as ImageAspectRatio)
      : '1:1';

  // Strictly honest: do NOT pass off a vector SVG as a realistic DSLR photograph
  if (style === 'realistic') {
    res.status(403).json({
      ok: false,
      code: 'PHOTOREALISTIC_PAID_REQUIRED',
      error:
        language === 'sw'
          ? 'Picha halisi za kamera (Realistic Photography / DSLR) zinahitaji huduma ya AI ya kulipia ambayo haijawashwa. Hakuna picha iliyotengenezwa na hakuna credit iliyokatwa — chagua Cartoon, Anime, 3D Render, au Digital Illustration kutengeneza bure bila maandishi.'
          : 'Photorealistic DSLR photography requires a paid cloud AI image service, which is currently disabled. No image was generated and no credit was deducted — choose Cartoon, Anime, 3D Render, or Digital Illustration to generate clean artwork for free.',
    });
    return;
  }

  const { width, height } = DIMENSIONS[aspectRatio];

  const isFounderCaller = Boolean(
    req.authUser?.isFounder &&
      req.authUser.role === 'founder' &&
      req.authUser.authProvider === 'local'
  );
  const dailyImageLimit = getEffectiveDailyImageLimit(
    req.authUser!.email,
    req.authUser!.id,
    isFounderCaller
  );

  // Check daily limit (3 Free / 30 Premium) or paid credits BEFORE calling Gemini
  const check = checkCanEditImage(
    req.authUser!.email,
    req.authUser!.id,
    clientKey,
    dailyImageLimit
  );
  if (!check.allowed) {
    res.status(402).json({
      ok: false,
      code: 'NO_CREDITS',
      error: check.wallet.ipDailyLimitReached
        ? language === 'sw'
          ? 'Kikomo cha picha za bure kwa leo kwenye mtandao huu kimefikiwa. Panda Premium (TSh 5,000/mwezi) au chagua credits kuendelea.'
          : 'Daily free image limit reached on this network. Upgrade to Premium (TZS 5,000/month) or choose credits to continue.'
        : language === 'sw'
        ? `Huna credit wala picha ya bure iliyobaki kwa leo (kikomo ni ${dailyImageLimit} kwa siku). Panda Premium (TSh 5,000/mwezi) kwa picha 30/siku.`
        : `No daily images or credits left today (limit: ${dailyImageLimit}/day). Upgrade to Premium (TZS 5,000/month) for 30 images/day.`,
      wallet: check.wallet,
      packages: CREDIT_PACKAGES,
    });
    return;
  }

  const explicitlyRequestedText =
    style === 'infographic' ||
    style === 'logo' ||
    style === 'poster' ||
    /["“'‘][^"”'’]{1,40}["”'’]|(with text|andika|yenye maandishi|weka maandishi|labeled|with caption)/i.test(
      prompt
    );
  const explicitlyNoText = /(bila maandishi|no text|without text|no words|clean image|no labels)/i.test(
    prompt
  );
  const allowText = explicitlyRequestedText && !explicitlyNoText;

  const systemInstruction = `You are an expert senior graphic designer and SVG vector artist.
Create a visually striking, polished, high-detail SVG artwork matching the user's request.

STRICT OUTPUT RULES:
1. Return ONLY valid raw <svg>...</svg> markup — NO markdown code fences, NO explanation before or after.
2. Root element MUST be: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
3. Include a rich full-bleed background (using <rect> with <linearGradient> or <radialGradient>) so the canvas feels complete.
4. Style direction: ${STYLE_GUIDANCE[style]}.
5. Use tasteful layered shapes, crisp curved <path> elements, smooth gradients, highlights, and subtle depth shadows (<feDropShadow> or layered translucent shapes).
6. ${
    allowText
      ? 'If text is requested, use clean sans-serif font-family="DM Sans, Arial, sans-serif" and keep wording crisp and properly centered inside the safe area.'
      : 'ABSOLUTELY NO TEXT: Do NOT include ANY <text>, <tspan>, letters, numbers, words, labels, watermarks, or captions anywhere inside the SVG. Produce pure visual artwork only.'
  }
7. NEVER include <script>, <foreignObject>, <image>, external URLs, <style>, or event attributes. Keep output concise, clean, and well-proportioned inside viewBox="0 0 ${width} ${height}".`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      system_instruction: systemInstruction,
      input: `Create a ${style} SVG graphic (${aspectRatio}, ${width}x${height})${
        allowText ? '' : ' with NO text or letters anywhere'
      } for: ${prompt}`,
      store: false,
    });

    const rawText = interaction.output_text ?? '';
    const cleanSvg = sanitizeSvg(rawText, aspectRatio, allowText);

    if (!cleanSvg) {
      res.status(502).json({
        ok: false,
        error:
          language === 'sw'
            ? 'Imeshindwa kutengeneza picha safi wakati huu. Hakuna credit iliyokatwa — tafadhali jaribu tena.'
            : 'Could not generate a clean graphic this time. No credit was deducted — please try again.',
      });
      return;
    }

    // Rule #2: Deduct 1 free daily / paid credit ONLY after valid sanitized graphic is ready
    const committed = commitSuccessfulImageEditCredit(
      req.authUser!.email,
      req.authUser!.id,
      clientKey,
      `Free Graphic Studio: ${prompt.slice(0, 60)}`,
      dailyImageLimit
    );

    if (!committed.ok) {
      res.status(committed.status).json({
        ok: false,
        code: 'NO_CREDITS',
        error: committed.error,
        wallet: committed.wallet,
        packages: CREDIT_PACKAGES,
      });
      return;
    }

    const title = prompt.length <= 42 ? prompt : `${prompt.slice(0, 42).trim()}...`;

    res.json({
      ok: true,
      title,
      svg: cleanSvg,
      width,
      height,
      aspectRatio,
      style,
      usedSource: committed.usedSource,
      wallet: committed.wallet,
    });
  } catch (err) {
    console.error('Free Image Studio error:', err);
    const errMsg = err instanceof Error ? err.message : '';
    const isQuota = /429|RESOURCE_EXHAUSTED|quota/i.test(errMsg);
    res.status(isQuota ? 429 : 502).json({
      ok: false,
      error: isQuota
        ? language === 'sw'
          ? 'Kikomo cha muda mfupi cha huduma ya picha kimefikiwa. Hakuna credit iliyokatwa — subiri kidogo kisha jaribu tena.'
          : 'Temporary image service rate limit reached. No credit was deducted — please wait a moment and try again.'
        : language === 'sw'
        ? 'Hitilafu imetokea wakati wa kutengeneza picha. Hakuna credit iliyokatwa — tafadhali jaribu tena.'
        : 'An error occurred while generating the graphic. No credit was deducted — please try again.',
    });
  }
}
