import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  Globe,
  Link2,
  Share2,
  X,
} from 'lucide-react';
import type { Language } from '../types/chat';
import { TRANSLATIONS } from '../i18n/translations';
import { BrandMark } from './BrandMark';

interface ShareLinkModalProps {
  open: boolean;
  language: Language;
  onClose: () => void;
}

export function ShareLinkModal({ open, language, onClose }: ShareLinkModalProps) {
  const t = TRANSLATIONS[language].share;
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const isDevPreview = hostname.includes('ais-dev-');
  const shareUrl = origin ? `${origin}/alphanova` : '/alphanova';
  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    if (!open || !shareUrl) return;
    let active = true;

    QRCode.toDataURL(shareUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: '#071024',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });

    return () => {
      active = false;
    };
  }, [open, shareUrl]);

  useEffect(() => {
    if (!open) {
      setCopied(false);
    }
  }, [open]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      const input = document.getElementById('alphanova-share-url') as HTMLInputElement | null;
      if (input) {
        input.select();
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2200);
      }
    }
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) {
      await handleCopy();
      return;
    }
    try {
      await navigator.share({
        title: 'ALPHANOVA AI',
        text: t.shareText,
        url: shareUrl,
      });
    } catch {
      // User cancelled share sheet
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = 'alphanova-ai-qr.png';
    link.click();
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#040914]/80 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-link-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#0B1630] border border-white/15 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <BrandMark size="sm" />
            <div>
              <h2
                id="share-link-modal-title"
                className="font-display text-base font-bold text-white"
              >
                {t.modalTitle}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                {t.modalSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {isDevPreview && (
            <div className="rounded-xl bg-amber-950/70 border border-amber-400/30 px-3.5 py-2.5 text-xs text-amber-100 leading-relaxed">
              {t.previewWarning}
            </div>
          )}

          {/* Easy Link Input + Copy */}
          <div className="space-y-2">
            <label
              htmlFor="alphanova-share-url"
              className="text-xs font-medium text-slate-300 inline-flex items-center gap-1.5"
            >
              <Link2 className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
              <span>{t.linkLabel}</span>
            </label>
            <div className="flex items-stretch gap-2">
              <input
                id="alphanova-share-url"
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 min-w-0 min-h-[44px] px-3 rounded-xl bg-[#071024] border border-white/15 text-xs sm:text-sm font-mono text-white focus:outline-none focus:border-white/40"
              />
              <button
                type="button"
                onClick={() => {
                  void handleCopy();
                }}
                className="min-h-[44px] px-4 rounded-xl bg-white text-[#071024] hover:bg-slate-100 text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                {copied ? (
                  <Check className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                ) : (
                  <Copy className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{copied ? t.copied : t.copyLink}</span>
              </button>
            </div>

            {canNativeShare && (
              <button
                type="button"
                onClick={() => {
                  void handleNativeShare();
                }}
                className="w-full min-h-[44px] px-4 rounded-xl border border-white/20 text-white hover:bg-white/10 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Share2 className="w-4 h-4" aria-hidden="true" />
                <span>{t.shareNative}</span>
              </button>
            )}
          </div>

          {/* Scannable QR Code */}
          {qrDataUrl && (
            <div className="rounded-2xl bg-[#071024] border border-white/10 p-4 flex flex-col sm:flex-row items-center gap-4">
              <div className="bg-white p-2 rounded-xl shrink-0">
                <img
                  src={qrDataUrl}
                  alt="ALPHANOVA AI QR code"
                  className="w-32 h-32 block"
                />
              </div>
              <div className="space-y-2.5 text-center sm:text-left">
                <p className="font-display text-sm font-semibold text-white">{t.qrLabel}</p>
                <p className="text-xs text-slate-300 leading-relaxed">{t.qrHint}</p>
                <button
                  type="button"
                  onClick={handleDownloadQr}
                  className="min-h-[40px] px-3.5 rounded-lg border border-white/20 text-white hover:bg-white/10 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.downloadQr}</span>
                </button>
              </div>
            </div>
          )}

          {/* Honest Custom Short Domain Instructions */}
          <div className="rounded-xl bg-[#071024]/70 border border-white/10 p-4 space-y-2.5">
            <div className="flex items-start gap-2 text-xs sm:text-sm font-semibold text-white">
              <Globe className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{t.customDomainTitle}</span>
            </div>
            <ol className="space-y-1.5 text-xs text-slate-300 leading-relaxed list-decimal list-inside">
              {t.customDomainSteps.map((step, index) => (
                <li key={index}>{step}</li>
              ))}
            </ol>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] px-4 rounded-xl bg-white/10 text-white hover:bg-white/15 text-sm font-medium transition-colors"
          >
            {t.close}
          </button>
        </div>
      </div>
    </div>
  );
}
