import {
  DEFAULT_CANVAS_STATE,
  renderStudioCanvas,
  type BgGradientId,
  type CanvasEditorState,
  type CropRatioId,
  type FilterPresetId,
} from './canvasEditor';

export type ImageGenStyle =
  | 'realistic'
  | 'cartoon'
  | 'anime'
  | '3d'
  | 'illustration'
  | 'logo'
  | 'poster'
  | 'icon'
  | 'abstract'
  | 'infographic';

export type ImageGenAspectRatio = '1:1' | '4:5' | '16:9';

export interface ImageEditRecipe {
  brightness: number;
  contrast: number;
  saturation: number;
  blur: number;
  warmth?: number;
  sharpness?: number;
  vignette?: number;
  preset: FilterPresetId;
  rotateDeg: number;
  flipH: boolean;
  flipV?: boolean;
  cropRatio: CropRatioId;
  removeBg: boolean;
  bgColor: string;
  bgGradient?: BgGradientId;
  frameWidth?: number;
  frameColor?: string;
  cornerRadius?: number;
  caption: string;
  captionPos?: 'top' | 'center' | 'bottom';
  captionColor?: '#FFFFFF' | '#071024' | '#FACC15';
  captionBg?: boolean;
  watermark?: string;
  requiresPaidForPhotorealistic: boolean;
  explanation: string;
}

const PURE_ANALYSIS_PATTERNS =
  /^(what|who|where|when|why|how|describe|explain|read|transcribe|translate|summarize|identify|count|is this|are there|can you read|nini|ni nani|wapi|lini|kwa nini|eleza|chambua|soma|nisomee|tafsiri|hesabu|niambie|hii ni nini|kuna nini)\b/i;

const EDIT_ACTION_PATTERNS =
  /(hariri|edit|rekebisha|boresha|enhance|badilisha|change|fanya iwe|make it|make this|apply|weka maandishi|ongeza maandishi|andika|add text|caption|watermark|ondoa background|remove background|remove bg|ondoa nyuma|ondoa mandhari|futa background|black\s*(and|&)\s*white|nyeusi na nyeupe|grayscale|mono|brighter|bright|angavu|mwangaza|darken|darker|giza|blur|ukungu|sharpen|crisp|ukali|contrast|vivid|warm|golden|dhahabu|cool|baridi|sepia|vintage|cinematic|filamu|dramatic|matte|fade|crop|kata|square|mraba|1:1|4:5|16:9|9:16|4:3|3:4|passport|pasipoti|rotate|zungusha|flip|mirror|geuza|frame|border|mpaka|pambizo|rounded|round corners|kona|duara|vignette|gradient|background ya|nyuma ya|irudishe|nirudishie|rudisha kama picha|return as (an )?image|send it back|retouch|polish|safisha)/i;

const REFER_LAST_IMAGE_PATTERNS =
  /(picha hii|hii picha|picha hiyo|hiyo picha|picha iliyopita|picha yangu|this image|this photo|this picture|that image|that photo|the image|the photo|last image|previous image|same image|irudishe|rudisha)/i;

/**
 * Detects when a normal chat message is asking to edit an uploaded (or recent) image
 * and return it back as an actual edited PNG image, while keeping pure Q&A / analysis
 * questions routed to vision chat.
 */
export function detectImageEditIntent(
  text: string,
  hasAttachedImage: boolean,
  hasRecentImage: boolean
): 'attached' | 'recent' | null {
  const cleaned = text.trim();
  if (cleaned.length < 3) return null;

  const hasEditAction = EDIT_ACTION_PATTERNS.test(cleaned);
  if (!hasEditAction) return null;

  const looksLikePureAnalysis =
    PURE_ANALYSIS_PATTERNS.test(cleaned) &&
    !/(hariri|edit|weka maandishi|add text|ondoa background|remove bg|crop|kata|rotate|zungusha|flip|frame|vignette|black\s*(and|&)\s*white|nyeusi na nyeupe|irudishe|rudisha)/i.test(
      cleaned
    );
  if (looksLikePureAnalysis) return null;

  if (hasAttachedImage) return 'attached';
  if (hasRecentImage && REFER_LAST_IMAGE_PATTERNS.test(cleaned)) return 'recent';
  return null;
}

const CREATE_IMAGE_PATTERNS =
  /(\b(nitengenezee|tengeneza|chora|buni|niundie|unda)\s+(picha|photo|logo|nembo|poster|bango|ikoni|icon|mchoro|flier|flyer|banner|artwork|diagram|kadi|card|katuni|anime)\b|\b(create|generate|draw|design|make)\s+(me\s+)?(an?\s+)?(realistic\s+|photorealistic\s+|dslr\s+|3d\s+|anime\s+|cartoon\s+)?(image|picture|photo|photograph|portrait|logo|poster|icon|illustration|graphic|banner|flyer|artwork|diagram|infographic|vector|render)\b)/i;

const CREATE_VIDEO_PATTERNS =
  /(\b(nitengenezee|tengeneza|unda|fanya|buni)\s+(video|klipu|clip|animation|reel)\b|\b(create|generate|make|render)\s+(me\s+)?(an?\s+)?(short\s+|ai\s+)?(video|clip|animation|reel|motion\s+clip)\b)/i;

/**
 * Detects when a normal chat message (with no attached image) asks to create/draw/design
 * a visual asset and defaults to Realistic Photography unless another style is explicitly requested.
 */
export function detectImageCreateIntent(
  text: string
): { style: ImageGenStyle; aspectRatio: ImageGenAspectRatio } | null {
  const cleaned = text.trim();
  if (cleaned.length < 6) return null;
  if (!CREATE_IMAGE_PATTERNS.test(cleaned)) return null;

  const lower = cleaned.toLowerCase();
  // IMPORTANT DEFAULT: Realistic Photography unless user explicitly asks for another art style
  let style: ImageGenStyle = 'realistic';
  if (/\b(cartoon|katuni|comic|chibi)\b/.test(lower)) style = 'cartoon';
  else if (/\b(anime|manga)\b/.test(lower)) style = 'anime';
  else if (/\b(3d|render|pixar|blender|cgi)\b/.test(lower)) style = '3d';
  else if (/\b(illustration|digital illustration|digital art|mchoro|painting|vector)\b/.test(lower))
    style = 'illustration';
  else if (/\b(logo|nembo|brand mark|emblem)\b/.test(lower)) style = 'logo';
  else if (/\b(poster|bango|flyer|flier|banner|card|kadi)\b/.test(lower)) style = 'poster';
  else if (/\b(icon|ikoni|badge|app icon)\b/.test(lower)) style = 'icon';
  else if (/\b(diagram|infographic|chati|chart|mchoro-maelezo)\b/.test(lower)) style = 'infographic';
  else if (/\b(abstract|sanaa|wallpaper|pattern)\b/.test(lower)) style = 'abstract';

  let aspectRatio: ImageGenAspectRatio = '1:1';
  if (/\b(16:9|wide|landscape|youtube|banner|mlalo)\b/.test(lower)) aspectRatio = '16:9';
  else if (/\b(4:5|portrait|poster|bango|flyer|flier|wima)\b/.test(lower)) aspectRatio = '4:5';

  return { style, aspectRatio };
}

export function detectVideoCreateIntent(text: string): boolean {
  const cleaned = text.trim();
  if (cleaned.length < 6) return false;
  return CREATE_VIDEO_PATTERNS.test(cleaned);
}

/**
 * Free browser-native motion video clip builder (Ken Burns smooth pan & zoom, ZERO text).
 * Clearly labeled as a motion clip rather than generative AI video.
 */
export function createMotionVideoFromImage(
  imageUrl: string,
  durationSec = 5,
  targetWidth = 720
): Promise<{ videoUrl: string; mimeType: string; sizeBytes: number; durationSec: number }> {
  return new Promise((resolve, reject) => {
    if (typeof MediaRecorder === 'undefined') {
      reject(new Error('MediaRecorder is not supported on this browser.'));
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const natW = img.naturalWidth || 720;
        const natH = img.naturalHeight || 720;
        const scale = Math.min(1, targetWidth / Math.max(natW, natH));
        const width = Math.max(320, Math.round((natW * scale) / 2) * 2);
        const height = Math.max(320, Math.round((natH * scale) / 2) * 2);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }

        const stream = canvas.captureStream(24);
        const preferredMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
          ? 'video/webm;codecs=vp8'
          : 'video/webm';

        const recorder = new MediaRecorder(stream, {
          mimeType: preferredMime,
          videoBitsPerSecond: 2_200_000,
        });
        const chunks: BlobPart[] = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onerror = () => reject(new Error('Could not encode video clip'));
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: 'video/webm' });
          const reader = new FileReader();
          reader.onloadend = () => {
            const dataUrl = typeof reader.result === 'string' ? reader.result : '';
            if (!dataUrl) {
              reject(new Error('Failed to read generated video'));
              return;
            }
            resolve({
              videoUrl: dataUrl,
              mimeType: 'video/webm',
              sizeBytes: blob.size,
              durationSec,
            });
          };
          reader.onerror = () => reject(new Error('Failed to finalize video data'));
          reader.readAsDataURL(blob);
        };

        const totalFrames = Math.max(24, Math.round(durationSec * 24));
        let frame = 0;
        recorder.start();

        const drawFrame = () => {
          const t = Math.min(1, frame / totalFrames);
          // Smooth eased slow Ken Burns zoom (1.0 -> 1.14) with gentle drift, NO text
          const eased = 0.5 - 0.5 * Math.cos(Math.PI * t);
          const zoom = 1 + eased * 0.14;
          const panX = Math.sin(t * Math.PI) * width * 0.018;
          const panY = -eased * height * 0.015;

          const drawW = width * zoom;
          const drawH = height * zoom;
          const dx = (width - drawW) / 2 + panX;
          const dy = (height - drawH) / 2 + panY;

          ctx.clearRect(0, 0, width, height);
          ctx.drawImage(img, dx, dy, drawW, drawH);

          frame += 1;
          if (frame <= totalFrames) {
            window.setTimeout(drawFrame, 1000 / 24);
          } else {
            recorder.stop();
          }
        };

        drawFrame();
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Could not decode source image for motion video'));
    img.src = imageUrl;
  });
}

export function utf8ToBase64(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;base64,${utf8ToBase64(svg)}`;
}

export function rasterizeSvgToPng(
  svg: string,
  width: number,
  height: number
): Promise<{ pngUrl: string; base64Data: string; sizeBytes: number }> {
  return new Promise((resolve, reject) => {
    const svgUrl = svgToDataUrl(svg);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const pngUrl = canvas.toDataURL('image/png');
        const commaIdx = pngUrl.indexOf(',');
        const base64Data = commaIdx >= 0 ? pngUrl.slice(commaIdx + 1) : '';
        resolve({
          pngUrl,
          base64Data,
          sizeBytes: Math.round((base64Data.length * 3) / 4),
        });
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Could not rasterize generated SVG'));
    img.src = svgUrl;
  });
}

export function applyEditRecipeToImage(
  sourceUrl: string,
  recipe: ImageEditRecipe
): Promise<{
  pngUrl: string;
  base64Data: string;
  sizeBytes: number;
  width: number;
  height: number;
}> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const nextState: CanvasEditorState = {
          ...DEFAULT_CANVAS_STATE,
          preset: recipe.preset,
          brightness: recipe.brightness,
          contrast: recipe.contrast,
          saturation: recipe.saturation,
          blur: recipe.blur,
          warmth: recipe.warmth ?? 0,
          sharpness: recipe.sharpness ?? 0,
          vignette: recipe.vignette ?? 0,
          rotateDeg: recipe.rotateDeg,
          flipH: recipe.flipH,
          flipV: recipe.flipV ?? false,
          cropRatio: recipe.cropRatio,
          removeBg: recipe.removeBg,
          bgColor: recipe.bgColor || 'transparent',
          bgGradient: recipe.bgGradient ?? 'none',
          frameWidth: recipe.frameWidth ?? 0,
          frameColor: recipe.frameColor || '#FFFFFF',
          cornerRadius: recipe.cornerRadius ?? 0,
          caption: recipe.caption || '',
          captionPos: recipe.captionPos ?? 'bottom',
          captionColor: recipe.captionColor ?? '#FFFFFF',
          captionBg: Boolean(recipe.captionBg),
          watermark: recipe.watermark || '',
          resizeMax: '1080',
        };
        const outCanvas = document.createElement('canvas');
        const dims = renderStudioCanvas(img, outCanvas, nextState, 1280);
        const pngUrl = outCanvas.toDataURL('image/png');
        const commaIdx = pngUrl.indexOf(',');
        const base64Data = commaIdx >= 0 ? pngUrl.slice(commaIdx + 1) : '';
        resolve({
          pngUrl,
          base64Data,
          sizeBytes: Math.round((base64Data.length * 3) / 4),
          width: dims.width,
          height: dims.height,
        });
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Could not decode uploaded image'));
    img.src = sourceUrl;
  });
}
