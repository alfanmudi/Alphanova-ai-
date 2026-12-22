import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Crop,
  Download,
  Eraser,
  FlipHorizontal2,
  Image as ImageIcon,
  Info,
  Loader2,
  Mic,
  Palette,
  RotateCcw,
  RotateCw,
  Send,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import type { AuthUser, CreditWallet, Language, MediaAttachment } from '../types/chat';
import { downloadMediaUrl } from '../utils/media';
import {
  DEFAULT_CANVAS_STATE,
  PRESET_FILTERS,
  renderStudioCanvas,
  type CanvasEditorState,
  type CropRatioId,
  type FilterPresetId,
  type ResizePresetId,
} from '../utils/canvasEditor';
import { startVoiceDictation } from '../utils/voiceCommands';
import { LanguageSelector } from './LanguageSelector';

interface ImageStudioViewProps {
  language: Language;
  authUser: AuthUser | null;
  authToken: string | null;
  wallet: CreditWallet | null;
  onLanguageChange: (lang: Language) => void;
  onSaveToChat: (edited: MediaAttachment, captionNote?: string) => void;
  onOpenGraphicModal: () => void;
  onOpenAuth: () => void;
  onOpenCredits: (reason?: string) => void;
  onWalletUpdated: (wallet: CreditWallet) => void;
}

const BG_SWATCHES: Array<{ value: string; labelEn: string; labelSw: string }> = [
  { value: 'transparent', labelEn: 'Transparent', labelSw: 'Wazi (PNG)' },
  { value: '#FFFFFF', labelEn: 'White', labelSw: 'Nyeupe' },
  { value: '#071024', labelEn: 'Navy', labelSw: 'Bluu' },
  { value: '#0EA5E9', labelEn: 'Sky', labelSw: 'Anga' },
  { value: '#10B981', labelEn: 'Green', labelSw: 'Kijani' },
  { value: '#FACC15', labelEn: 'Gold', labelSw: 'Dhahabu' },
];

export function ImageStudioView({
  language,
  authUser,
  authToken,
  wallet,
  onLanguageChange,
  onSaveToChat,
  onOpenGraphicModal,
  onOpenAuth,
  onOpenCredits,
  onWalletUpdated,
}: ImageStudioViewProps) {
  const isSw = language === 'sw';
  const [sourceFile, setSourceFile] = useState<{
    name: string;
    mimeType: string;
    dataUrl: string;
    base64Data: string;
  } | null>(null);
  const [state, setState] = useState<CanvasEditorState>(DEFAULT_CANVAS_STATE);
  const [imageReady, setImageReady] = useState(false);
  const [outputDims, setOutputDims] = useState<{ width: number; height: number } | null>(null);

  const [description, setDescription] = useState<string | null>(null);
  const [describing, setDescribing] = useState(false);

  const [editPrompt, setEditPrompt] = useState('');
  const [recipeNote, setRecipeNote] = useState<{ text: string; paidNotice: boolean } | null>(null);
  const [applyingRecipe, setApplyingRecipe] = useState(false);

  const [dictating, setDictating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stopDictationRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!sourceFile?.dataUrl) {
      imgRef.current = null;
      setImageReady(false);
      setOutputDims(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
      setImageReady(true);
    };
    img.onerror = () => {
      setError(
        isSw ? 'Imeshindwa kufungua picha hii. Tumia JPG, PNG, au WEBP.' : 'Could not decode image. Use JPG, PNG, or WEBP.'
      );
      setImageReady(false);
    };
    img.src = sourceFile.dataUrl;
  }, [sourceFile, isSw]);

  useEffect(() => {
    if (!imageReady || !imgRef.current || !canvasRef.current) return;
    const dims = renderStudioCanvas(imgRef.current, canvasRef.current, state, 960);
    setOutputDims(dims);
  }, [imageReady, state]);

  useEffect(() => {
    return () => stopDictationRef.current?.();
  }, []);

  const handleUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setDescription(null);
    setRecipeNote(null);

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError(
        isSw ? 'Aina hii haikubaliki. Tumia JPG, PNG, au WEBP.' : 'Unsupported file type. Use JPG, PNG, or WEBP.'
      );
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError(isSw ? 'Picha ni kubwa mno (kikomo MB 10).' : 'Image exceeds 10 MB limit.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = dataUrl.indexOf(',');
      const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
      setState(DEFAULT_CANVAS_STATE);
      setSourceFile({ name: file.name, mimeType: file.type, dataUrl, base64Data });
    };
    reader.readAsDataURL(file);
  };

  const handleDescribe = async () => {
    if (!sourceFile) return;
    setDescribing(true);
    setError(null);
    try {
      const res = await fetch('/api/images/describe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mimeType: sourceFile.mimeType,
          base64Data: sourceFile.base64Data,
          language,
        }),
      });
      const data = (await res.json()) as { description?: string; error?: string };
      if (!res.ok) {
        setError(data.error || (isSw ? 'Imeshindwa kuchambua picha.' : 'Failed to describe image.'));
        return;
      }
      setDescription(data.description || null);
    } catch {
      setError(isSw ? 'Tatizo la mtandao.' : 'Network error.');
    } finally {
      setDescribing(false);
    }
  };

  const handleApplyInstruction = async () => {
    const text = editPrompt.trim();
    if (!text) return;
    setApplyingRecipe(true);
    setError(null);
    setRecipeNote(null);
    try {
      const res = await fetch('/api/images/edit-recipe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instruction: text, language }),
      });
      const data = (await res.json()) as {
        recipe?: {
          brightness: number;
          contrast: number;
          saturation: number;
          blur: number;
          preset: FilterPresetId;
          rotateDeg: number;
          flipH: boolean;
          cropRatio: CropRatioId;
          removeBg: boolean;
          bgColor: string;
          caption: string;
          requiresPaidForPhotorealistic: boolean;
          explanation: string;
        };
        error?: string;
      };
      if (!res.ok || !data.recipe) {
        setError(data.error || (isSw ? 'Imeshindwa kutumia maelekezo.' : 'Could not apply instruction.'));
        return;
      }
      const r = data.recipe;
      setState((prev) => ({
        ...prev,
        preset: r.preset,
        brightness: r.brightness,
        contrast: r.contrast,
        saturation: r.saturation,
        blur: r.blur,
        rotateDeg: r.rotateDeg,
        flipH: r.flipH,
        cropRatio: r.cropRatio,
        removeBg: r.removeBg,
        bgColor: r.bgColor || 'transparent',
        caption: r.caption || prev.caption,
      }));
      setRecipeNote({
        text: r.explanation,
        paidNotice: Boolean(r.requiresPaidForPhotorealistic),
      });
    } catch {
      setError(isSw ? 'Tatizo la mtandao.' : 'Network error.');
    } finally {
      setApplyingRecipe(false);
    }
  };

  const toggleVoiceInput = () => {
    if (dictating) {
      stopDictationRef.current?.();
      setDictating(false);
      return;
    }
    setDictating(true);
    const stop = startVoiceDictation({
      language,
      onResult: (text) => setEditPrompt((prev) => (prev ? `${prev} ${text}` : text)),
      onError: (msg) => setError(msg),
      onEnd: () => setDictating(false),
    });
    stopDictationRef.current = stop;
    if (!stop) setDictating(false);
  };

  const buildFinalDataUrl = (): string | null => {
    if (!imgRef.current) return null;
    const out = document.createElement('canvas');
    renderStudioCanvas(imgRef.current, out, state);
    return out.toDataURL('image/png');
  };

  const handleDownload = () => {
    const dataUrl = buildFinalDataUrl();
    if (!dataUrl || !sourceFile) return;
    const base = sourceFile.name.replace(/\.[^.]+$/, '') || 'alphanova-photo';
    downloadMediaUrl(dataUrl, `${base}-studio.png`);
  };

  const handleSendToChat = async () => {
    if (!sourceFile) return;
    setSaving(true);
    setError(null);
    try {
      const dataUrl = buildFinalDataUrl();
      if (!dataUrl) return;

      // Optional wallet refresh if signed in — free Canvas editing itself never blocks offline/local users
      if (authUser && authToken) {
        const res = await fetch('/api/credits/me', {
          headers: { Authorization: `Bearer ${authToken}` },
        }).catch(() => null);
        if (res && res.ok) {
          const data = (await res.json()) as { wallet?: CreditWallet };
          if (data.wallet) onWalletUpdated(data.wallet);
        }
      }

      const commaIdx = dataUrl.indexOf(',');
      const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
      const base = sourceFile.name.replace(/\.[^.]+$/, '') || 'alphanova-photo';
      onSaveToChat(
        {
          id: `att_studio_${Date.now()}`,
          kind: 'image',
          name: `${base}-studio.png`,
          mimeType: 'image/png',
          sizeBytes: Math.round((base64Data.length * 3) / 4),
          url: dataUrl,
          base64Data,
          isEdited: true,
        },
        state.caption.trim() || undefined
      );
    } finally {
      setSaving(false);
    }
  };

  const presetLabels: Record<FilterPresetId, string> = {
    original: isSw ? 'Asili' : 'Original',
    vivid: isSw ? 'Angavu' : 'Vivid',
    warm: isSw ? 'Joto' : 'Warm',
    cool: isSw ? 'Baridi' : 'Cool',
    bw: 'B&W',
    sepia: 'Sepia',
    fade: isSw ? 'Laini' : 'Fade',
    cinematic: isSw ? 'Filamu' : 'Cinematic',
    vintage: isSw ? 'Zamani' : 'Vintage',
    dramatic: isSw ? 'Kali' : 'Dramatic',
    matte: 'Matte',
    golden: isSw ? 'Dhahabu' : 'Golden',
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#071024] text-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-6">
        {/* Top bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/12 pb-4">
          <div className="space-y-1">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
              <Palette className="w-6 h-6 text-sky-300 shrink-0" aria-hidden="true" />
              <span>{isSw ? 'Studio ya Picha ya AI' : 'AI Image Studio'}</span>
            </h1>
            <p className="text-sm text-slate-300">
              {isSw
                ? 'Pakia, chambua, kata (crop), badilisha ukubwa, ondoa background na uhariri picha bure.'
                : 'Upload, analyze, crop, resize, remove/replace backgrounds, and edit photos for free.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <LanguageSelector language={language} onChange={onLanguageChange} compact />
            <button
              type="button"
              onClick={onOpenGraphicModal}
              className="min-h-[40px] px-3.5 rounded-xl bg-white text-[#071024] hover:bg-slate-100 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isSw ? 'Tengeneza Mchoro (Bure)' : 'Generate Graphic (Free)'}</span>
            </button>
          </div>
        </div>

        {/* Free-first transparency banner */}
        <div className="rounded-xl bg-[#0D1A36] border border-sky-400/25 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-200">
          <div className="flex items-start gap-2.5">
            <Info className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">
              {isSw
                ? 'Zana zote za kuhariri picha (crop, resize, ondoa/badilisha background, mwangaza, rangi, filters na maandishi) ni BURE kabisa na zinafanya kazi kwenye kifaa chako. Utengenezaji wa michoro ya vector una kikomo cha bure 3/siku. Kuhariri picha halisi (photorealistic AI) kunahitaji API key ya kulipia ambayo haijawashwa.'
                : 'All photo editing tools (crop, resize, background removal/replacement, lighting, colors, filters, captions) are 100% FREE on your device. Vector graphic generation includes 3 free creations/day. Photorealistic raster AI image generation/editing requires a paid model API key (currently disabled).'}
            </p>
          </div>
          {!authUser ? (
            <button
              type="button"
              onClick={onOpenAuth}
              className="shrink-0 text-sky-300 underline font-semibold text-left"
            >
              {isSw ? 'Ingia (3 bure/siku)' : 'Sign in (3 free/day)'}
            </button>
          ) : (
            wallet && (
              <button
                type="button"
                onClick={() => onOpenCredits()}
                className="shrink-0 text-emerald-300 font-semibold tabular-nums whitespace-nowrap"
              >
                {isSw
                  ? `Bure leo: ${wallet.freeRemainingToday}/${wallet.freeDailyLimit}`
                  : `Free today: ${wallet.freeRemainingToday}/${wallet.freeDailyLimit}`}
              </button>
            )
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-950/70 border border-red-400/40 px-4 py-3 text-sm text-red-100"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Canvas Preview & Upload */}
          <div className="lg:col-span-7 space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleUpload}
              className="hidden"
            />

            <div className="rounded-2xl border border-white/15 bg-[#0B1730] overflow-hidden">
              <div className="px-4 py-3 bg-[#09142B] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-slate-300 min-w-0">
                  <ImageIcon className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                  <span className="truncate font-medium text-white">
                    {sourceFile ? sourceFile.name : isSw ? 'Hakuna picha bado' : 'No image selected'}
                  </span>
                  {outputDims && (
                    <span className="tabular-nums text-slate-400 shrink-0">
                      {outputDims.width}×{outputDims.height}px
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[34px] px-3 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{sourceFile ? (isSw ? 'Badilisha Picha' : 'Replace') : isSw ? 'Pakia Picha' : 'Upload Photo'}</span>
                </button>
              </div>

              <div className="min-h-[300px] sm:min-h-[380px] p-4 flex items-center justify-center bg-[#071024]">
                {!sourceFile ? (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full max-w-md rounded-2xl border-2 border-dashed border-white/20 hover:border-sky-400/60 px-6 py-12 text-center space-y-3 transition-colors"
                  >
                    <Upload className="w-9 h-9 text-sky-300 mx-auto" aria-hidden="true" />
                    <div className="space-y-1">
                      <p className="font-display text-base font-semibold text-white">
                        {isSw ? 'Bonyeza kupakia picha' : 'Tap to upload a photo'}
                      </p>
                      <p className="text-xs text-slate-400">JPG, PNG, WEBP — max 10 MB</p>
                    </div>
                  </button>
                ) : imageReady ? (
                  <canvas
                    ref={canvasRef}
                    className="max-h-[54vh] w-auto max-w-full rounded-xl border border-white/12 shadow-lg"
                    style={{
                      backgroundImage:
                        state.removeBg && state.bgColor === 'transparent'
                          ? 'linear-gradient(45deg, #1b2845 25%, transparent 25%), linear-gradient(-45deg, #1b2845 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1b2845 75%), linear-gradient(-45deg, transparent 75%, #1b2845 75%)'
                          : undefined,
                      backgroundSize: '16px 16px',
                      backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                    }}
                  />
                ) : (
                  <Loader2 className="w-6 h-6 animate-spin text-sky-300" />
                )}
              </div>

              {sourceFile && (
                <div className="px-4 py-3 bg-[#09142B] border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={describing}
                    onClick={() => void handleDescribe()}
                    className="min-h-[40px] px-3.5 rounded-xl border border-white/20 bg-[#122347] hover:bg-[#193061] disabled:opacity-50 text-xs font-semibold inline-flex items-center gap-2"
                  >
                    {describing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-sky-300" />}
                    <span>{isSw ? 'Chambua & Eleza Picha' : 'Understand & Describe'}</span>
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!imageReady}
                      onClick={handleDownload}
                      className="min-h-[40px] px-3.5 rounded-xl border border-white/20 bg-[#122347] hover:bg-[#193061] disabled:opacity-50 text-xs font-semibold inline-flex items-center gap-2"
                    >
                      <Download className="w-4 h-4" />
                      <span>{isSw ? 'Pakua PNG' : 'Download PNG'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!imageReady || saving}
                      onClick={() => void handleSendToChat()}
                      className="min-h-[40px] px-4 rounded-xl bg-white text-[#071024] hover:bg-slate-100 disabled:opacity-50 text-xs font-semibold inline-flex items-center gap-2"
                    >
                      {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      <span>{isSw ? 'Weka Kwenye Chat' : 'Display in Chat'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* AI Description output */}
            {description && (
              <div className="rounded-2xl border border-white/12 bg-[#0D1A36] p-4 space-y-1.5">
                <p className="text-xs font-semibold text-sky-300">
                  {isSw ? 'Maelezo ya Picha (ALPHANOVA AI)' : 'Image Description (ALPHANOVA AI)'}
                </p>
                <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">{description}</p>
              </div>
            )}

            {/* Text-instruction AI edit box */}
            <div className="rounded-2xl border border-white/15 bg-[#0D1A36] p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Wand2 className="w-4 h-4 text-sky-300" aria-hidden="true" />
                <span>
                  {isSw ? 'Hariri kwa Maelezo ya Maandishi (Bure)' : 'Edit Using Text Instructions (Free)'}
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={editPrompt}
                  onChange={(e) => setEditPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleApplyInstruction();
                  }}
                  placeholder={
                    isSw
                      ? 'Mfano: "fanya iwe angavu, crop mraba, ondoa background"'
                      : 'e.g., "make it brighter, square crop, white background"'
                  }
                  className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#071024] border border-white/15 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-sky-300"
                />
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  aria-label={isSw ? 'Ongea maelezo' : 'Dictate instruction'}
                  className={`min-h-[42px] min-w-[42px] rounded-xl border inline-flex items-center justify-center transition-colors ${
                    dictating
                      ? 'bg-red-600 border-red-400 text-white'
                      : 'bg-[#071024] border-white/15 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <Mic className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={applyingRecipe || !editPrompt.trim()}
                  onClick={() => void handleApplyInstruction()}
                  className="min-h-[42px] px-4 rounded-xl bg-white text-[#071024] hover:bg-slate-100 disabled:opacity-50 text-xs sm:text-sm font-semibold whitespace-nowrap inline-flex items-center gap-1.5"
                >
                  {applyingRecipe ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                  <span>{isSw ? 'Tumia' : 'Apply'}</span>
                </button>
              </div>
              {recipeNote && (
                <p
                  className={`text-xs leading-relaxed rounded-lg px-3 py-2 border ${
                    recipeNote.paidNotice
                      ? 'bg-amber-950/60 border-amber-400/35 text-amber-100'
                      : 'bg-emerald-950/50 border-emerald-400/30 text-emerald-100'
                  }`}
                >
                  {recipeNote.text}
                </p>
              )}
            </div>
          </div>

          {/* Right: Controls */}
          <div className="lg:col-span-5 rounded-2xl border border-white/15 bg-[#0B1730] p-4 sm:p-5 space-y-5 h-fit">
            {/* Crop & Resize */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Crop className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                <span>{isSw ? 'Kata (Crop) & Ukubwa (Resize)' : 'Crop & Resize'}</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(['original', '1:1', '4:5', '16:9', '9:16', '4:3', '3:4'] as CropRatioId[]).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setState((prev) => ({ ...prev, cropRatio: ratio }))}
                    className={`min-h-[34px] rounded-lg text-xs font-semibold border transition-colors ${
                      state.cropRatio === ratio
                        ? 'bg-white text-[#071024] border-white'
                        : 'bg-[#071024] text-slate-300 border-white/12 hover:text-white'
                    }`}
                  >
                    {ratio === 'original' ? (isSw ? 'Asili' : 'Orig') : ratio}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(['original', '1080', '720', '512'] as ResizePresetId[]).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setState((prev) => ({ ...prev, resizeMax: sz }))}
                    className={`min-h-[34px] rounded-lg text-xs font-medium border transition-colors ${
                      state.resizeMax === sz
                        ? 'bg-sky-400 text-[#071024] border-sky-300 font-semibold'
                        : 'bg-[#071024] text-slate-300 border-white/12 hover:text-white'
                    }`}
                  >
                    {sz === 'original' ? (isSw ? 'Kamili' : 'Full') : `${sz}px`}
                  </button>
                ))}
              </div>
            </div>

            {/* Background Removal & Replace */}
            <div className="space-y-2.5 pt-3 border-t border-white/10">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <Eraser className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                  <span>{isSw ? 'Ondoa / Badilisha Background' : 'Remove / Replace Background'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, removeBg: !prev.removeBg }))}
                  className={`min-h-[30px] px-3 rounded-lg text-xs font-semibold border transition-colors ${
                    state.removeBg
                      ? 'bg-emerald-500 text-[#071024] border-emerald-300'
                      : 'bg-[#071024] text-slate-300 border-white/15'
                  }`}
                >
                  {state.removeBg ? (isSw ? 'IMEWASHWA' : 'ON') : isSw ? 'ZIMWA' : 'OFF'}
                </button>
              </div>
              {state.removeBg && (
                <div className="space-y-2.5">
                  <label className="block space-y-1">
                    <div className="flex justify-between text-xs text-slate-300">
                      <span>{isSw ? 'Unyeti wa kuondoa' : 'Edge tolerance'}</span>
                      <span className="tabular-nums text-white">{state.bgTolerance}</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={state.bgTolerance}
                      onChange={(e) =>
                        setState((prev) => ({ ...prev, bgTolerance: Number(e.target.value) }))
                      }
                      className="w-full accent-sky-400"
                    />
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {BG_SWATCHES.map((sw) => (
                      <button
                        key={sw.value}
                        type="button"
                        onClick={() => setState((prev) => ({ ...prev, bgColor: sw.value }))}
                        className={`min-h-[34px] px-2 rounded-lg text-xs font-medium border flex items-center gap-1.5 ${
                          state.bgColor === sw.value
                            ? 'border-sky-300 bg-white/15 text-white'
                            : 'border-white/12 bg-[#071024] text-slate-300'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/40 shrink-0"
                          style={{
                            backgroundColor: sw.value === 'transparent' ? 'transparent' : sw.value,
                          }}
                        />
                        <span className="truncate">{isSw ? sw.labelSw : sw.labelEn}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Filter Presets */}
            <div className="space-y-2 pt-3 border-t border-white/10">
              <p className="text-xs font-semibold text-slate-200">
                {isSw ? 'Vichujio (Filters)' : 'Filter Presets'}
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {(Object.keys(PRESET_FILTERS) as FilterPresetId[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      const p = PRESET_FILTERS[id];
                      setState((prev) => ({
                        ...prev,
                        preset: id,
                        brightness: p.brightness,
                        contrast: p.contrast,
                        saturation: p.saturation,
                      }));
                    }}
                    className={`min-h-[34px] rounded-lg text-xs font-medium border transition-colors ${
                      state.preset === id
                        ? 'bg-white text-[#071024] border-white font-semibold'
                        : 'bg-[#071024] text-slate-300 border-white/12 hover:text-white'
                    }`}
                  >
                    {presetLabels[id]}
                  </button>
                ))}
              </div>
            </div>

            {/* Lighting / Color sliders */}
            <div className="space-y-2.5 pt-3 border-t border-white/10">
              <label className="block space-y-1">
                <div className="flex justify-between text-xs text-slate-300">
                  <span>{isSw ? 'Mwangaza' : 'Brightness'}</span>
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
                <div className="flex justify-between text-xs text-slate-300">
                  <span>{isSw ? 'Tofauti (Contrast)' : 'Contrast'}</span>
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
                <div className="flex justify-between text-xs text-slate-300">
                  <span>{isSw ? 'Rangi (Saturation)' : 'Saturation'}</span>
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
                <div className="flex justify-between text-xs text-slate-300">
                  <span>{isSw ? 'Ukungu (Blur)' : 'Blur'}</span>
                  <span className="tabular-nums text-white">{state.blur}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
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
                className="min-h-[38px] rounded-xl bg-[#071024] border border-white/15 hover:bg-white/10 text-xs font-semibold inline-flex items-center justify-center gap-1"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>{isSw ? 'Zungusha' : 'Rotate'}</span>
              </button>
              <button
                type="button"
                onClick={() => setState((prev) => ({ ...prev, flipH: !prev.flipH }))}
                className="min-h-[38px] rounded-xl bg-[#071024] border border-white/15 hover:bg-white/10 text-xs font-semibold inline-flex items-center justify-center gap-1"
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                <span>{isSw ? 'Geuza' : 'Flip'}</span>
              </button>
              <button
                type="button"
                onClick={() => setState(DEFAULT_CANVAS_STATE)}
                className="min-h-[38px] rounded-xl bg-[#071024] border border-white/15 hover:bg-white/10 text-xs font-semibold inline-flex items-center justify-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isSw ? 'Rejesha' : 'Reset'}</span>
              </button>
            </div>

            {/* Caption */}
            <div className="space-y-2 pt-3 border-t border-white/10">
              <label htmlFor="studio-caption" className="block text-xs font-semibold text-slate-200">
                {isSw ? 'Maandishi Juu ya Picha' : 'Text Caption Overlay'}
              </label>
              <input
                id="studio-caption"
                type="text"
                maxLength={80}
                value={state.caption}
                onChange={(e) => setState((prev) => ({ ...prev, caption: e.target.value }))}
                placeholder={isSw ? 'Andika ujumbe mfupi...' : 'Enter short caption...'}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#071024] border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-sky-300"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
