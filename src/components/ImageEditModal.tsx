import { useEffect, useRef, useState } from 'react';
import {
  Download,
  FlipHorizontal2,
  Loader2,
  RotateCcw,
  RotateCw,
  Send,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { AuthUser, CreditWallet, Language, MediaAttachment } from '../types/chat';
import { TRANSLATIONS } from '../i18n/translations';
import { downloadMediaUrl } from '../utils/media';

interface ImageEditModalProps {
  open: boolean;
  language: Language;
  attachment: MediaAttachment | null;
  authUser: AuthUser | null;
  authToken: string | null;
  wallet: CreditWallet | null;
  onClose: () => void;
  onApplyEdited: (edited: MediaAttachment, captionNote?: string) => void;
  onWalletUpdated: (wallet: CreditWallet) => void;
  onOpenCredits: (reason?: string) => void;
  onOpenAuth: () => void;
}

type FilterPresetId = 'original' | 'vivid' | 'warm' | 'cool' | 'bw' | 'sepia' | 'fade';

interface EditorState {
  preset: FilterPresetId;
  brightness: number;
  contrast: number;
  saturation: number;
  blur: number;
  rotateDeg: number;
  flipH: boolean;
  caption: string;
  captionPos: 'top' | 'center' | 'bottom';
  captionColor: '#FFFFFF' | '#071024' | '#FACC15';
}

const DEFAULT_EDITOR_STATE: EditorState = {
  preset: 'original',
  brightness: 100,
  contrast: 100,
  saturation: 100,
  blur: 0,
  rotateDeg: 0,
  flipH: false,
  caption: '',
  captionPos: 'bottom',
  captionColor: '#FFFFFF',
};

const PRESET_FILTERS: Record<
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
};

function buildFilterString(state: EditorState): string {
  const preset = PRESET_FILTERS[state.preset];
  const parts = [
    `brightness(${state.brightness}%)`,
    `contrast(${state.contrast}%)`,
    `saturate(${state.saturation}%)`,
  ];
  if (state.blur > 0) parts.push(`blur(${state.blur}px)`);
  if (preset.extraCss) parts.push(preset.extraCss);
  return parts.join(' ');
}

function renderEditedCanvas(
  img: HTMLImageElement,
  canvas: HTMLCanvasElement,
  state: EditorState,
  maxOutputDim?: number
): void {
  const naturalW = img.naturalWidth || img.width || 800;
  const naturalH = img.naturalHeight || img.height || 600;
  const scale = maxOutputDim ? Math.min(1, maxOutputDim / Math.max(naturalW, naturalH)) : 1;
  const drawW = Math.max(1, Math.round(naturalW * scale));
  const drawH = Math.max(1, Math.round(naturalH * scale));

  const quarterTurn = state.rotateDeg % 180 !== 0;
  canvas.width = quarterTurn ? drawH : drawW;
  canvas.height = quarterTurn ? drawW : drawH;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((state.rotateDeg * Math.PI) / 180);
  if (state.flipH) {
    ctx.scale(-1, 1);
  }
  ctx.filter = buildFilterString(state);
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  const text = state.caption.trim();
  if (text) {
    const fontSize = Math.max(18, Math.round(Math.min(canvas.width, canvas.height) * 0.065));
    ctx.save();
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const y =
      state.captionPos === 'top'
        ? Math.max(fontSize, canvas.height * 0.1)
        : state.captionPos === 'center'
        ? canvas.height * 0.5
        : Math.min(canvas.height - fontSize, canvas.height * 0.9);
    const maxWidth = canvas.width * 0.9;

    ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.14));
    ctx.strokeStyle = state.captionColor === '#071024' ? 'rgba(255,255,255,0.85)' : 'rgba(7,16,36,0.85)';
    ctx.strokeText(text, canvas.width / 2, y, maxWidth);
    ctx.fillStyle = state.captionColor;
    ctx.fillText(text, canvas.width / 2, y, maxWidth);
    ctx.restore();
  }
}

export function ImageEditModal({
  open,
  language,
  attachment,
  authUser,
  authToken,
  wallet,
  onClose,
  onApplyEdited,
  onWalletUpdated,
  onOpenCredits,
  onOpenAuth,
}: ImageEditModalProps) {
  const t = TRANSLATIONS[language].media;
  const isSw = language === 'sw';
  const [state, setState] = useState<EditorState>(DEFAULT_EDITOR_STATE);
  const [imageReady, setImageReady] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open || !attachment?.url) {
      setImageReady(false);
      imgRef.current = null;
      return;
    }

    setState(DEFAULT_EDITOR_STATE);
    setImageReady(false);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
      setImageReady(true);
    };
    img.src = attachment.url;
  }, [open, attachment]);

  useEffect(() => {
    if (!open || !imageReady || !imgRef.current || !canvasRef.current) return;
    renderEditedCanvas(imgRef.current, canvasRef.current, state, 1080);
  }, [open, imageReady, state]);

  if (!open || !attachment?.url) return null;

  const presetLabels: Record<FilterPresetId, string> = {
    original: t.presetOriginal,
    vivid: t.presetVivid,
    warm: t.presetWarm,
    cool: t.presetCool,
    bw: t.presetBw,
    sepia: t.presetSepia,
    fade: t.presetFade,
  };

  const handleSelectPreset = (presetId: FilterPresetId) => {
    const preset = PRESET_FILTERS[presetId];
    setState((prev) => ({
      ...prev,
      preset: presetId,
      brightness: preset.brightness,
      contrast: preset.contrast,
      saturation: preset.saturation,
    }));
  };

  const buildEditedDataUrl = async (): Promise<string | null> => {
    if (!imgRef.current) return null;
    const outCanvas = document.createElement('canvas');
    renderEditedCanvas(imgRef.current, outCanvas, state, 1920);
    return outCanvas.toDataURL('image/png');
  };

  const verifyCreditAvailable = async (): Promise<boolean> => {
    setEditError(null);
    if (!authUser || !authToken) {
      onClose();
      onOpenAuth();
      return false;
    }

    const res = await fetch('/api/credits/check', {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      wallet?: CreditWallet;
    };
    if (data.wallet) {
      onWalletUpdated(data.wallet);
    }
    if (res.status === 402 || !res.ok) {
      onClose();
      onOpenCredits(
        data.error ||
          (isSw
            ? 'Huna credit wala picha ya bure kwa leo. Chagua kifurushi cha credits kuendelea.'
            : 'No free daily edit or credits left. Choose a bundle to continue.')
      );
      return false;
    }
    return true;
  };

  const commitCreditAfterSuccess = async (note: string): Promise<void> => {
    if (!authToken) return;
    const res = await fetch('/api/credits/commit-edit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ success: true, note }),
    });
    const data = (await res.json()) as { wallet?: CreditWallet };
    if (data.wallet) {
      onWalletUpdated(data.wallet);
    }
  };

  const handleDownload = async () => {
    setIsApplying(true);
    try {
      const allowed = await verifyCreditAvailable();
      if (!allowed) return;
      const dataUrl = await buildEditedDataUrl();
      if (!dataUrl) {
        setEditError(isSw ? 'Imeshindwa kuedit picha. Credit haikukatwa.' : 'Edit failed. No credit was deducted.');
        return;
      }
      const base = attachment.name.replace(/\.[^.]+$/, '') || 'alphanova-photo';
      downloadMediaUrl(dataUrl, `${base}-edited.png`);
      await commitCreditAfterSuccess(`Download edited ${base}.png`);
    } catch {
      setEditError(isSw ? 'Hitilafu imetokea. Credit haikukatwa.' : 'An error occurred. No credit was deducted.');
    } finally {
      setIsApplying(false);
    }
  };

  const handleSendEdited = async () => {
    setIsApplying(true);
    try {
      const allowed = await verifyCreditAvailable();
      if (!allowed) return;
      const dataUrl = await buildEditedDataUrl();
      if (!dataUrl) {
        setEditError(isSw ? 'Imeshindwa kuedit picha. Credit haikukatwa.' : 'Edit failed. No credit was deducted.');
        return;
      }
      const commaIdx = dataUrl.indexOf(',');
      const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      const base = attachment.name.replace(/\.[^.]+$/, '') || 'alphanova-photo';
      const approxBytes = Math.round((base64Data.length * 3) / 4);
      const edited: MediaAttachment = {
        id: `att_edit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        kind: 'image',
        name: `${base}-edited.png`,
        mimeType: 'image/png',
        sizeBytes: approxBytes,
        url: dataUrl,
        base64Data,
        isEdited: true,
      };
      onApplyEdited(edited, state.caption.trim() || undefined);
      await commitCreditAfterSuccess(`Edited ${base}.png`);
      onClose();
    } catch {
      setEditError(isSw ? 'Hitilafu imetokea. Credit haikukatwa.' : 'An error occurred. No credit was deducted.');
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="image-editor-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#040914]/85 backdrop-blur-sm"
    >
      <div className="w-full max-w-4xl max-h-[92dvh] rounded-2xl bg-[#0B1730] border border-white/15 text-white shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/12 bg-[#09142B] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <SlidersHorizontal className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 id="image-editor-title" className="font-display text-sm sm:text-base font-bold truncate">
                {t.editorTitle}
              </h2>
              <p className="text-xs text-slate-400 truncate">{t.editorSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeEditor}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Canvas preview */}
          <div className="lg:col-span-7 p-4 sm:p-5 flex items-center justify-center bg-[#071024] min-h-[240px]">
            {imageReady ? (
              <canvas
                ref={canvasRef}
                className="max-h-[46dvh] lg:max-h-[60dvh] w-auto max-w-full rounded-xl border border-white/12 shadow-lg"
              />
            ) : (
              <div className="flex items-center gap-2.5 text-sm text-slate-300">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{t.editorLoading}</span>
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="lg:col-span-5 p-4 sm:p-5 space-y-4 border-t lg:border-t-0 lg:border-l border-white/12">
            {/* Presets */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-300">{t.presetsLabel}</p>
              <div className="grid grid-cols-4 sm:grid-cols-7 lg:grid-cols-4 gap-1.5">
                {(Object.keys(PRESET_FILTERS) as FilterPresetId[]).map((presetId) => (
                  <button
                    key={presetId}
                    type="button"
                    onClick={() => handleSelectPreset(presetId)}
                    className={`min-h-[34px] px-2 rounded-lg text-xs font-medium border transition-colors ${
                      state.preset === presetId
                        ? 'bg-white text-[#071024] border-white'
                        : 'bg-[#071024] text-slate-300 border-white/12 hover:text-white'
                    }`}
                  >
                    {presetLabels[presetId]}
                  </button>
                ))}
              </div>
            </div>

            {/* Sliders */}
            <div className="space-y-3">
              <label className="block space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>{t.brightnessLabel}</span>
                  <span className="tabular-nums text-white">{state.brightness}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={150}
                  value={state.brightness}
                  onChange={(e) => setState((prev) => ({ ...prev, brightness: Number(e.target.value) }))}
                  className="w-full accent-white"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>{t.contrastLabel}</span>
                  <span className="tabular-nums text-white">{state.contrast}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={150}
                  value={state.contrast}
                  onChange={(e) => setState((prev) => ({ ...prev, contrast: Number(e.target.value) }))}
                  className="w-full accent-white"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>{t.saturationLabel}</span>
                  <span className="tabular-nums text-white">{state.saturation}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={200}
                  value={state.saturation}
                  onChange={(e) => setState((prev) => ({ ...prev, saturation: Number(e.target.value) }))}
                  className="w-full accent-white"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>{t.blurLabel}</span>
                  <span className="tabular-nums text-white">{state.blur}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  step={1}
                  value={state.blur}
                  onChange={(e) => setState((prev) => ({ ...prev, blur: Number(e.target.value) }))}
                  className="w-full accent-white"
                />
              </label>
            </div>

            {/* Rotate / Flip / Reset */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setState((prev) => ({ ...prev, rotateDeg: (prev.rotateDeg + 90) % 360 }))}
                className="min-h-[40px] px-2.5 rounded-xl bg-[#071024] border border-white/15 hover:bg-[#122347] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.rotateLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => setState((prev) => ({ ...prev, flipH: !prev.flipH }))}
                className="min-h-[40px] px-2.5 rounded-xl bg-[#071024] border border-white/15 hover:bg-[#122347] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.flipLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => setState(DEFAULT_EDITOR_STATE)}
                className="min-h-[40px] px-2.5 rounded-xl bg-[#071024] border border-white/15 hover:bg-[#122347] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.resetLabel}</span>
              </button>
            </div>

            {/* Text Caption Overlay */}
            <div className="space-y-2 pt-1 border-t border-white/10">
              <label htmlFor="editor-caption" className="block text-xs font-semibold text-slate-300">
                {t.captionLabel}
              </label>
              <input
                id="editor-caption"
                type="text"
                maxLength={80}
                value={state.caption}
                onChange={(e) => setState((prev) => ({ ...prev, caption: e.target.value }))}
                placeholder={t.captionPlaceholder}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#071024] border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-white/40"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {(['top', 'center', 'bottom'] as const).map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => setState((prev) => ({ ...prev, captionPos: pos }))}
                      className={`min-h-[30px] px-2 rounded-md text-xs font-medium border ${
                        state.captionPos === pos
                          ? 'bg-white text-[#071024] border-white'
                          : 'bg-[#071024] text-slate-300 border-white/12'
                      }`}
                    >
                      {pos === 'top' ? t.posTop : pos === 'center' ? t.posCenter : t.posBottom}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  {(['#FFFFFF', '#FACC15', '#071024'] as const).map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={hex}
                      onClick={() => setState((prev) => ({ ...prev, captionColor: hex }))}
                      className={`w-6 h-6 rounded-full border-2 ${
                        state.captionColor === hex ? 'border-sky-300 scale-110' : 'border-white/30'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="px-4 sm:px-5 py-3 border-t border-white/12 bg-[#09142B] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="text-xs text-slate-300">
            {editError ? (
              <span className="text-red-300 font-medium">{editError}</span>
            ) : !authUser ? (
              <span>
                {isSw ? 'Ingia ili kutumia picha 3 bure kwa siku.' : 'Sign in to use 3 free daily edits.'}
              </span>
            ) : wallet && wallet.freeRemainingToday > 0 ? (
              <span className="text-emerald-300">
                {isSw
                  ? `Edit hii ni bure (zimebaki ${wallet.freeRemainingToday}/${wallet.freeDailyLimit} leo).`
                  : `This edit is free (${wallet.freeRemainingToday}/${wallet.freeDailyLimit} free left today).`}
              </span>
            ) : wallet && wallet.paidCredits > 0 ? (
              <span>
                {isSw
                  ? `Itatumia credit 1 (zimebaki ${wallet.paidCredits}).`
                  : `Uses 1 credit (${wallet.paidCredits} left).`}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCredits();
                }}
                className="text-amber-300 underline font-semibold"
              >
                {isSw ? 'Huna credit — Nunua kifurushi' : 'No credits — Buy a bundle'}
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!imageReady || isApplying}
              onClick={() => void handleDownload()}
              className="min-h-[42px] px-4 rounded-xl border border-white/20 bg-[#122347] hover:bg-[#193061] disabled:opacity-50 text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-2 transition-colors"
            >
              {isApplying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              <span>{isApplying ? t.applyingLabel : t.downloadEdited}</span>
            </button>
            <button
              type="button"
              disabled={!imageReady || isApplying}
              onClick={() => void handleSendEdited()}
              className="min-h-[42px] px-4 rounded-xl bg-white text-[#071024] hover:bg-slate-100 disabled:opacity-50 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              {isApplying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{isApplying ? t.applyingLabel : t.sendEditedToChat}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
