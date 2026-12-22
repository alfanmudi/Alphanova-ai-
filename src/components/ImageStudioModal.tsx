import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Download,
  Loader2,
  LogIn,
  Palette,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  CreditWallet,
  Language,
  MediaAttachment,
} from '../types/chat';

type ImageStyle = 'illustration' | 'logo' | 'poster' | 'icon' | 'abstract' | 'infographic';
type ImageAspectRatio = '1:1' | '4:5' | '16:9';

interface ImageStudioModalProps {
  open: boolean;
  language: Language;
  authUser: AuthUser | null;
  authToken: string | null;
  wallet: CreditWallet | null;
  onClose: () => void;
  onOpenAuth: () => void;
  onOpenCredits: (reason?: string) => void;
  onWalletUpdated: (wallet: CreditWallet) => void;
  onSaveToChat: (attachment: MediaAttachment, title: string) => void;
}

const STYLE_OPTIONS: Array<{ id: ImageStyle; sw: string; en: string }> = [
  { id: 'illustration', sw: 'Mchoro', en: 'Illustration' },
  { id: 'logo', sw: 'Logo', en: 'Logo' },
  { id: 'poster', sw: 'Poster', en: 'Poster' },
  { id: 'icon', sw: 'Ikoni', en: 'Icon' },
  { id: 'abstract', sw: 'Sanaa', en: 'Abstract' },
  { id: 'infographic', sw: 'Mchoro-Maelezo', en: 'Diagram' },
];

const QUICK_IDEAS = {
  sw: [
    'Logo ya kisasa ya duka la kahawa la Kilimanjaro',
    'Poster ya tamasha la muziki la Bongo Flava usiku Dar es Salaam',
    'Mchoro wa jua linapozama baharini na jahazi',
    'Ikoni ya simu yenye nyota ya buluu ya teknolojia',
  ],
  en: [
    'Modern minimalist logo for a Kilimanjaro coffee shop',
    'Night music festival poster for Dar es Salaam',
    'Sunset over the Indian Ocean with a sailing dhow',
    'Clean tech app icon with a navy and sky-blue star',
  ],
};

function utf8ToBase64(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function svgToPngDataUrl(svg: string, width: number, height: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const svgDataUrl = `data:image/svg+xml;base64,${utf8ToBase64(svg)}`;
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
        resolve(canvas.toDataURL('image/png'));
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Could not rasterize SVG'));
    img.src = svgDataUrl;
  });
}

function triggerDownload(url: string, filename: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function ImageStudioModal({
  open,
  language,
  authUser,
  authToken,
  wallet,
  onClose,
  onOpenAuth,
  onOpenCredits,
  onWalletUpdated,
  onSaveToChat,
}: ImageStudioModalProps) {
  const isSw = language === 'sw';
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState<ImageStyle>('illustration');
  const [aspectRatio, setAspectRatio] = useState<ImageAspectRatio>('1:1');
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    title: string;
    svg: string;
    width: number;
    height: number;
    aspectRatio: ImageAspectRatio;
  } | null>(null);

  // Render strictly inside an isolated <img> tag (never dangerouslySetInnerHTML)
  const previewSrc = useMemo(() => {
    if (!result?.svg) return null;
    return `data:image/svg+xml;base64,${utf8ToBase64(result.svg)}`;
  }, [result]);

  if (!open) return null;

  const freeLeft = wallet ? wallet.freeRemainingToday : 3;
  const freeLimit = wallet ? wallet.freeDailyLimit : 3;

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (!authUser || !authToken) {
      onClose();
      onOpenAuth();
      return;
    }

    const cleaned = prompt.trim();
    if (cleaned.length < 3) return;

    setError(null);
    setGenerating(true);

    try {
      const res = await fetch('/api/images/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          prompt: cleaned,
          style,
          aspectRatio,
          language,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        error?: string;
        title?: string;
        svg?: string;
        width?: number;
        height?: number;
        aspectRatio?: ImageAspectRatio;
        wallet?: CreditWallet;
      };

      if (data.wallet) {
        onWalletUpdated(data.wallet);
      }

      if (res.status === 402 || data.code === 'NO_CREDITS') {
        onClose();
        onOpenCredits(data.error);
        return;
      }

      if (!res.ok || !data.svg) {
        throw new Error(
          data.error ||
            (isSw
              ? 'Imeshindwa kutengeneza picha. Hakuna credit iliyokatwa.'
              : 'Could not generate graphic. No credit was deducted.')
        );
      }

      setResult({
        title: data.title || cleaned.slice(0, 40),
        svg: data.svg,
        width: data.width || 1024,
        height: data.height || 1024,
        aspectRatio: data.aspectRatio || aspectRatio,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : isSw ? 'Hitilafu imetokea.' : 'An error occurred.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadPng = async () => {
    if (!result) return;
    setExporting(true);
    try {
      const pngUrl = await svgToPngDataUrl(result.svg, result.width, result.height);
      const safeName = result.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'alphanova-art';
      triggerDownload(pngUrl, `${safeName}.png`);
    } catch {
      setError(isSw ? 'Imeshindwa kuhifadhi PNG.' : 'Could not export PNG.');
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadSvg = () => {
    if (!result || !previewSrc) return;
    const safeName = result.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'alphanova-art';
    triggerDownload(previewSrc, `${safeName}.svg`);
  };

  const handleSaveToChat = async () => {
    if (!result) return;
    setExporting(true);
    try {
      const pngUrl = await svgToPngDataUrl(result.svg, result.width, result.height);
      const base64Data = pngUrl.split(',')[1] || '';
      const safeName = result.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'alphanova-art';
      onSaveToChat(
        {
          id: `art-${Date.now()}`,
          kind: 'image',
          name: `${safeName}.png`,
          mimeType: 'image/png',
          sizeBytes: Math.round((base64Data.length * 3) / 4),
          url: pngUrl,
          base64Data,
        },
        result.title
      );
      onClose();
    } catch {
      setError(isSw ? 'Imeshindwa kutuma kwenye chat.' : 'Could not save to chat.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="image-studio-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#040914]/85 backdrop-blur-sm"
    >
      <div className="w-full max-w-2xl max-h-[92dvh] rounded-2xl bg-[#0B1730] border border-white/15 text-white shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/12 bg-[#09142B] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Palette className="w-5 h-5 text-sky-300 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 id="image-studio-title" className="font-display text-base font-bold truncate">
                {isSw ? 'Studio ya Picha ya ALPHANOVA (Bure)' : 'ALPHANOVA Graphic Studio (Free)'}
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                {isSw
                  ? `Logo, poster, michoro & icons (SVG → PNG) · Bure ${freeLeft}/${freeLimit} leo`
                  : `Logos, posters, illustrations & icons (SVG → PNG) · ${freeLeft}/${freeLimit} free today`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isSw ? 'Funga' : 'Close'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {!authUser && (
            <div className="p-3.5 rounded-xl bg-[#071024] border border-sky-400/35 flex items-center justify-between gap-3">
              <p className="text-xs text-slate-200 leading-relaxed">
                {isSw
                  ? 'Ingia kwenye akaunti yako ili utumie kikomo chako cha picha 3 bure kwa siku.'
                  : 'Sign in to use your 3 free daily graphics quota.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth();
                }}
                className="min-h-[38px] px-3.5 rounded-xl bg-white text-[#071024] hover:bg-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isSw ? 'Ingia' : 'Sign In'}</span>
              </button>
            </div>
          )}

          {/* Prompt & Controls */}
          <form onSubmit={handleGenerate} className="space-y-3.5">
            <div className="space-y-1.5">
              <label htmlFor="image-studio-prompt" className="block text-xs font-semibold text-slate-200">
                {isSw ? 'Eleza picha unayotaka kuchorwa' : 'Describe the graphic you want'}
              </label>
              <textarea
                id="image-studio-prompt"
                rows={2}
                maxLength={500}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={
                  isSw
                    ? 'Mf. Logo ya kisasa ya duka la kahawa la Kilimanjaro yenye rangi ya kahawia na dhahabu...'
                    : 'e.g. Modern minimalist logo for a Kilimanjaro coffee brand in warm brown and gold...'
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#071024] border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-white/40 resize-none"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_IDEAS[language].map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => setPrompt(idea)}
                  className="text-[11px] px-2.5 py-1 rounded-lg bg-[#071024] border border-white/12 text-slate-300 hover:text-white hover:border-white/30 transition-colors"
                >
                  {idea}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-8 space-y-1.5">
                <p className="text-[11px] font-medium text-slate-400">{isSw ? 'Mtindo' : 'Style'}</p>
                <div className="flex flex-wrap gap-1.5">
                  {STYLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStyle(opt.id)}
                      className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                        style === opt.id
                          ? 'bg-white text-[#071024] border-white'
                          : 'bg-[#071024] text-slate-200 border-white/15 hover:border-white/35'
                      }`}
                    >
                      {isSw ? opt.sw : opt.en}
                    </button>
                  ))}
                </div>
              </div>
              <div className="sm:col-span-4 space-y-1.5">
                <p className="text-[11px] font-medium text-slate-400">{isSw ? 'Ukubwa' : 'Ratio'}</p>
                <div className="flex gap-1.5">
                  {(['1:1', '4:5', '16:9'] as ImageAspectRatio[]).map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => setAspectRatio(ratio)}
                      className={`flex-1 min-h-[34px] rounded-lg text-xs font-mono font-semibold border transition-colors ${
                        aspectRatio === ratio
                          ? 'bg-white text-[#071024] border-white'
                          : 'bg-[#071024] text-slate-200 border-white/15 hover:border-white/35'
                      }`}
                    >
                      {ratio}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-red-950/70 border border-red-400/40 px-3.5 py-2.5 text-xs text-red-100 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={generating || (authUser ? prompt.trim().length < 3 : false)}
              className="w-full min-h-[44px] px-4 rounded-xl bg-white text-[#071024] hover:bg-slate-100 disabled:opacity-60 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isSw ? 'Inachora picha...' : 'Generating graphic...'}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {authUser
                      ? isSw
                        ? 'Tengeneza Picha (Bure)'
                        : 'Generate Graphic (Free)'
                      : isSw
                      ? 'Ingia Kutengeneza Picha'
                      : 'Sign In to Generate'}
                  </span>
                </>
              )}
            </button>

            <p className="text-[11px] text-slate-400 text-center">
              {isSw
                ? 'Hii ni studio ya michoro ya vector (logo, poster, sanaa) inayofanya kazi bure. Picha halisi za kamera zinahitaji huduma ya AI ya kulipia.'
                : 'Creates vector graphics (logos, posters, illustrations) for free. Photorealistic camera images require a paid cloud AI image service.'}
            </p>
          </form>

          {/* Preview & Export */}
          {previewSrc && result && (
            <div className="space-y-3 pt-2 border-t border-white/12">
              <div className="rounded-xl overflow-hidden border border-white/15 bg-[#071024] flex items-center justify-center p-2">
                <img
                  src={previewSrc}
                  alt={result.title}
                  className="max-h-[360px] w-auto object-contain rounded-lg"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => void handleDownloadPng()}
                  className="flex-1 min-h-[40px] px-3 rounded-xl bg-white text-[#071024] hover:bg-slate-100 disabled:opacity-60 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isSw ? 'Pakua PNG' : 'Download PNG'}</span>
                </button>
                <button
                  type="button"
                  disabled={exporting}
                  onClick={handleDownloadSvg}
                  className="min-h-[40px] px-3 rounded-xl border border-white/20 bg-[#122347] hover:bg-[#193061] disabled:opacity-60 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>SVG</span>
                </button>
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => void handleSaveToChat()}
                  className="min-h-[40px] px-3 rounded-xl border border-emerald-400/40 bg-emerald-950/50 hover:bg-emerald-900/60 disabled:opacity-60 text-xs font-semibold text-emerald-200 inline-flex items-center justify-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSw ? 'Weka Kwenye Chat' : 'Save to Chat'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
