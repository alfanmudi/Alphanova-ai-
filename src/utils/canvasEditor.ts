export type FilterPresetId =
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
  | 'golden';

export type CropRatioId = 'original' | '1:1' | '4:5' | '16:9' | '9:16' | '4:3' | '3:4';
export type ResizePresetId = 'original' | '1080' | '720' | '512';
export type BgGradientId = 'none' | 'navy' | 'sunset' | 'emerald' | 'purple' | 'sky' | 'studio';

export interface CanvasEditorState {
  preset: FilterPresetId;
  brightness: number;
  contrast: number;
  saturation: number;
  blur: number;
  rotateDeg: number;
  flipH: boolean;
  flipV?: boolean;
  cropRatio: CropRatioId;
  resizeMax: ResizePresetId;
  removeBg: boolean;
  bgTolerance: number;
  bgColor: string; // 'transparent' or hex '#FFFFFF', '#071024', etc.
  bgGradient?: BgGradientId;
  caption: string;
  captionPos: 'top' | 'center' | 'bottom';
  captionColor: '#FFFFFF' | '#071024' | '#FACC15';
  captionBg?: boolean;
  watermark?: string;
  warmth?: number; // -50 (cool) to +50 (warm)
  sharpness?: number; // 0 to 100
  vignette?: number; // 0 to 100
  frameWidth?: number; // 0 to 40
  frameColor?: string;
  cornerRadius?: number; // 0 to 120
}

export const DEFAULT_CANVAS_STATE: CanvasEditorState = {
  preset: 'original',
  brightness: 100,
  contrast: 100,
  saturation: 100,
  blur: 0,
  rotateDeg: 0,
  flipH: false,
  flipV: false,
  cropRatio: 'original',
  resizeMax: '1080',
  removeBg: false,
  bgTolerance: 38,
  bgColor: 'transparent',
  bgGradient: 'none',
  caption: '',
  captionPos: 'bottom',
  captionColor: '#FFFFFF',
  captionBg: false,
  watermark: '',
  warmth: 0,
  sharpness: 0,
  vignette: 0,
  frameWidth: 0,
  frameColor: '#FFFFFF',
  cornerRadius: 0,
};

export const PRESET_FILTERS: Record<
  FilterPresetId,
  { brightness: number; contrast: number; saturation: number; extraCss: string }
> = {
  original: { brightness: 100, contrast: 100, saturation: 100, extraCss: '' },
  vivid: { brightness: 106, contrast: 118, saturation: 135, extraCss: '' },
  warm: { brightness: 104, contrast: 106, saturation: 118, extraCss: 'sepia(22%)' },
  cool: { brightness: 102, contrast: 108, saturation: 92, extraCss: 'hue-rotate(18deg)' },
  bw: { brightness: 102, contrast: 120, saturation: 0, extraCss: 'grayscale(100%)' },
  sepia: { brightness: 100, contrast: 105, saturation: 90, extraCss: 'sepia(78%)' },
  fade: { brightness: 108, contrast: 84, saturation: 82, extraCss: '' },
  cinematic: { brightness: 96, contrast: 126, saturation: 112, extraCss: 'sepia(14%) hue-rotate(-6deg)' },
  vintage: { brightness: 104, contrast: 92, saturation: 78, extraCss: 'sepia(42%)' },
  dramatic: { brightness: 92, contrast: 138, saturation: 88, extraCss: '' },
  matte: { brightness: 110, contrast: 82, saturation: 86, extraCss: 'sepia(10%)' },
  golden: { brightness: 106, contrast: 112, saturation: 128, extraCss: 'sepia(30%) hue-rotate(-8deg)' },
};

const BG_GRADIENTS: Record<Exclude<BgGradientId, 'none'>, [string, string]> = {
  navy: ['#101B3D', '#3978F6'],
  sunset: ['#8B5CF6', '#F59E0B'],
  emerald: ['#0B3D3B', '#19BFA5'],
  purple: ['#2E1065', '#8B5CF6'],
  sky: ['#0F172A', '#22D3EE'],
  studio: ['#E2E8F0', '#FFFFFF'],
};

function getTargetRatio(ratio: CropRatioId): number | null {
  if (ratio === '1:1') return 1;
  if (ratio === '4:5') return 4 / 5;
  if (ratio === '16:9') return 16 / 9;
  if (ratio === '9:16') return 9 / 16;
  if (ratio === '4:3') return 4 / 3;
  if (ratio === '3:4') return 3 / 4;
  return null;
}

function buildFilterString(state: CanvasEditorState): string {
  const preset = PRESET_FILTERS[state.preset] ?? PRESET_FILTERS.original;
  const parts = [
    `brightness(${state.brightness}%)`,
    `contrast(${state.contrast}%)`,
    `saturate(${state.saturation}%)`,
  ];
  if (state.blur > 0) parts.push(`blur(${state.blur}px)`);
  if (preset.extraCss) parts.push(preset.extraCss);
  return parts.join(' ');
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Edge-connected flood-fill background removal (100% free, runs locally on Canvas).
 * Samples the 4 corners to detect the backdrop color and removes contiguous similar pixels
 * starting from the outer borders so interior subject colors stay protected.
 */
function applyFreeBackgroundRemoval(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  tolerance: number
): void {
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  const samplePoints = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
  ];
  let refR = 0;
  let refG = 0;
  let refB = 0;
  for (const [x, y] of samplePoints) {
    const idx = (y * width + x) * 4;
    refR += data[idx];
    refG += data[idx + 1];
    refB += data[idx + 2];
  }
  refR /= 4;
  refG /= 4;
  refB /= 4;

  const thresholdSq = tolerance * tolerance * 3;
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const tryPush = (x: number, y: number) => {
    const pos = y * width + x;
    if (visited[pos]) return;
    const idx = pos * 4;
    const dr = data[idx] - refR;
    const dg = data[idx + 1] - refG;
    const db = data[idx + 2] - refB;
    const distSq = dr * dr + dg * dg + db * db;
    if (distSq <= thresholdSq) {
      visited[pos] = 1;
      queue[tail++] = pos;
    }
  };

  for (let x = 0; x < width; x++) {
    tryPush(x, 0);
    tryPush(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    tryPush(0, y);
    tryPush(width - 1, y);
  }

  while (head < tail) {
    const pos = queue[head++];
    const idx = pos * 4;
    const dr = data[idx] - refR;
    const dg = data[idx + 1] - refG;
    const db = data[idx + 2] - refB;
    const distSq = dr * dr + dg * dg + db * db;
    if (distSq > thresholdSq * 0.65) {
      const fade = (distSq - thresholdSq * 0.65) / (thresholdSq * 0.35 + 1);
      data[idx + 3] = Math.round(data[idx + 3] * Math.min(1, Math.max(0, fade)));
    } else {
      data[idx + 3] = 0;
    }

    const x = pos % width;
    const y = (pos - x) / width;
    if (x > 0) tryPush(x - 1, y);
    if (x + 1 < width) tryPush(x + 1, y);
    if (y > 0) tryPush(x, y - 1);
    if (y + 1 < height) tryPush(x, y + 1);
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * Lightweight 3x3 unsharp convolution kernel for real pixel crispness/sharpness.
 */
function applySharpness(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  amount: number
): void {
  const strength = Math.max(0, Math.min(1, amount / 100)) * 0.85;
  if (strength <= 0.01) return;
  const src = ctx.getImageData(0, 0, width, height);
  const dst = ctx.createImageData(width, height);
  const s = src.data;
  const d = dst.data;

  d.set(s);
  const w4 = width * 4;
  for (let y = 1; y < height - 1; y++) {
    const row = y * w4;
    for (let x = 1; x < width - 1; x++) {
      const i = row + x * 4;
      for (let c = 0; c < 3; c++) {
        const center = s[i + c];
        const neighbors =
          s[i - w4 + c] + s[i + w4 + c] + s[i - 4 + c] + s[i + 4 + c];
        const sharp = center * 5 - neighbors;
        const blended = center + (sharp - center) * strength;
        d[i + c] = blended < 0 ? 0 : blended > 255 ? 255 : blended;
      }
      d[i + 3] = s[i + 3];
    }
  }
  ctx.putImageData(dst, 0, 0);
}

/**
 * Direct warm/cool color balance shift (-50..+50).
 */
function applyWarmthShift(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  warmth: number
): void {
  const clamped = Math.max(-50, Math.min(50, warmth));
  if (Math.abs(clamped) < 1) return;
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  const rShift = clamped * 0.9;
  const gShift = clamped * 0.2;
  const bShift = -clamped * 0.85;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i] + rShift;
    const g = data[i + 1] + gShift;
    const b = data[i + 2] + bShift;
    data[i] = r < 0 ? 0 : r > 255 ? 255 : r;
    data[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
    data[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
  }
  ctx.putImageData(imgData, 0, 0);
}

export function renderStudioCanvas(
  img: HTMLImageElement,
  canvas: HTMLCanvasElement,
  state: CanvasEditorState,
  previewMaxDim?: number
): { width: number; height: number } {
  const natW = img.naturalWidth || img.width || 800;
  const natH = img.naturalHeight || img.height || 600;

  // Compute source center-crop rect
  const desiredRatio = getTargetRatio(state.cropRatio);
  let sx = 0;
  let sy = 0;
  let sw = natW;
  let sh = natH;
  if (desiredRatio) {
    const currentRatio = natW / natH;
    if (currentRatio > desiredRatio) {
      sw = Math.round(natH * desiredRatio);
      sx = Math.round((natW - sw) / 2);
    } else if (currentRatio < desiredRatio) {
      sh = Math.round(natW / desiredRatio);
      sy = Math.round((natH - sh) / 2);
    }
  }

  // Determine output max dimension from resize preset or preview cap
  const resizeLimit =
    state.resizeMax === 'original' ? Math.max(sw, sh) : Number(state.resizeMax) || 1080;
  const effectiveMax = previewMaxDim ? Math.min(resizeLimit, previewMaxDim) : resizeLimit;
  const scale = Math.min(1, effectiveMax / Math.max(sw, sh));
  const drawW = Math.max(1, Math.round(sw * scale));
  const drawH = Math.max(1, Math.round(sh * scale));

  const quarterTurn = state.rotateDeg % 180 !== 0;
  const outW = quarterTurn ? drawH : drawW;
  const outH = quarterTurn ? drawW : drawH;

  canvas.width = outW;
  canvas.height = outH;

  const ctx = canvas.getContext('2d');
  if (!ctx) return { width: outW, height: outH };

  // Draw filtered/transformed image on an offscreen canvas first so bg removal stays clean
  const work = document.createElement('canvas');
  work.width = outW;
  work.height = outH;
  const wCtx = work.getContext('2d');
  if (!wCtx) return { width: outW, height: outH };

  wCtx.save();
  wCtx.translate(outW / 2, outH / 2);
  wCtx.rotate((state.rotateDeg * Math.PI) / 180);
  wCtx.scale(state.flipH ? -1 : 1, state.flipV ? -1 : 1);
  wCtx.filter = buildFilterString(state);
  wCtx.drawImage(img, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
  wCtx.restore();

  if (state.warmth && Math.abs(state.warmth) >= 1) {
    applyWarmthShift(wCtx, outW, outH, state.warmth);
  }

  if (state.sharpness && state.sharpness > 0) {
    applySharpness(wCtx, outW, outH, state.sharpness);
  }

  if (state.removeBg) {
    applyFreeBackgroundRemoval(wCtx, outW, outH, state.bgTolerance);
  }

  ctx.clearRect(0, 0, outW, outH);

  const cornerRadius = Math.max(0, Math.min(state.cornerRadius ?? 0, Math.min(outW, outH) * 0.45));
  const frameWidth = Math.max(0, Math.min(state.frameWidth ?? 0, Math.min(outW, outH) * 0.12));

  ctx.save();
  if (cornerRadius > 0) {
    traceRoundedRect(ctx, 0, 0, outW, outH, cornerRadius);
    ctx.clip();
  }

  // Backdrop (gradient or solid) when background removal is active
  if (state.removeBg) {
    const gradKey = state.bgGradient && state.bgGradient !== 'none' ? state.bgGradient : null;
    if (gradKey && BG_GRADIENTS[gradKey]) {
      const [c1, c2] = BG_GRADIENTS[gradKey];
      const grad = ctx.createLinearGradient(0, 0, outW, outH);
      grad.addColorStop(0, c1);
      grad.addColorStop(1, c2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, outW, outH);
    } else if (state.bgColor && state.bgColor !== 'transparent') {
      ctx.fillStyle = state.bgColor;
      ctx.fillRect(0, 0, outW, outH);
    }
  }

  ctx.drawImage(work, 0, 0);

  // Cinematic vignette overlay
  if (state.vignette && state.vignette > 0) {
    const alpha = Math.min(0.85, (state.vignette / 100) * 0.72);
    const radius = Math.hypot(outW, outH) * 0.56;
    const vg = ctx.createRadialGradient(
      outW / 2,
      outH / 2,
      Math.min(outW, outH) * 0.24,
      outW / 2,
      outH / 2,
      radius
    );
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, `rgba(7,12,28,${alpha.toFixed(3)})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, outW, outH);
  }

  // Frame / border stroke
  if (frameWidth > 0) {
    const safeColor =
      state.frameColor && /^#[0-9a-fA-F]{6}$/.test(state.frameColor)
        ? state.frameColor
        : '#FFFFFF';
    ctx.save();
    ctx.strokeStyle = safeColor;
    ctx.lineWidth = frameWidth * 2;
    if (cornerRadius > 0) {
      traceRoundedRect(ctx, 0, 0, outW, outH, cornerRadius);
      ctx.stroke();
    } else {
      ctx.strokeRect(0, 0, outW, outH);
    }
    ctx.restore();
  }

  // Caption overlay
  const text = state.caption.trim();
  if (text) {
    const fontSize = Math.max(18, Math.round(Math.min(outW, outH) * 0.064));
    ctx.save();
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const maxWidth = outW * 0.86;
    const measured = Math.min(maxWidth, ctx.measureText(text).width);
    const y =
      state.captionPos === 'top'
        ? Math.max(fontSize + frameWidth, outH * 0.11)
        : state.captionPos === 'center'
        ? outH * 0.5
        : Math.min(outH - fontSize - frameWidth, outH * 0.89);

    if (state.captionBg) {
      const padX = Math.round(fontSize * 0.6);
      const padY = Math.round(fontSize * 0.36);
      const boxW = measured + padX * 2;
      const boxH = fontSize + padY * 2;
      ctx.fillStyle =
        state.captionColor === '#071024'
          ? 'rgba(255,255,255,0.88)'
          : 'rgba(16,27,61,0.82)';
      traceRoundedRect(ctx, outW / 2 - boxW / 2, y - boxH / 2, boxW, boxH, boxH * 0.32);
      ctx.fill();
    } else {
      ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.14));
      ctx.strokeStyle =
        state.captionColor === '#071024' ? 'rgba(255,255,255,0.9)' : 'rgba(7,16,36,0.9)';
      ctx.strokeText(text, outW / 2, y, maxWidth);
    }

    ctx.fillStyle = state.captionColor;
    ctx.fillText(text, outW / 2, y, maxWidth);
    ctx.restore();
  }

  // Optional corner watermark
  const watermark = (state.watermark ?? '').trim();
  if (watermark) {
    const wmSize = Math.max(12, Math.round(Math.min(outW, outH) * 0.028));
    ctx.save();
    ctx.font = `600 ${wmSize}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText(watermark, outW - frameWidth - 15, outH - frameWidth - 13);
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.fillText(watermark, outW - frameWidth - 16, outH - frameWidth - 14);
    ctx.restore();
  }

  ctx.restore();

  return { width: outW, height: outH };
}
