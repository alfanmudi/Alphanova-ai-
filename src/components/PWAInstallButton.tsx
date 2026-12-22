import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import type { Language } from '../types/chat';
import { TRANSLATIONS } from '../i18n/translations';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { BrandMark } from './BrandMark';

interface PWAInstallButtonProps {
  language: Language;
  variant: 'header' | 'welcome' | 'sidebar';
  onAfterAction?: () => void;
}

export function PWAInstallButton({
  language,
  variant,
  onAfterAction,
}: PWAInstallButtonProps) {
  const t = TRANSLATIONS[language].pwa;
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      onAfterAction?.();
      return;
    }
    setShowGuide(true);
  };

  const buttonClasses =
    variant === 'header'
      ? 'min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-lg border border-[#19BFA5]/50 bg-[#19BFA5]/15 text-[#FFFFFF] hover:bg-[#19BFA5]/25 active:scale-[0.98] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'
      : variant === 'sidebar'
      ? 'w-full min-h-[44px] px-3 rounded-lg text-sm font-medium text-[#19BFA5] hover:text-white hover:bg-white/10 flex items-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-white'
      : 'min-h-[44px] px-4 py-2.5 rounded-xl border border-white/25 bg-[#16244E] text-white hover:bg-[#1E3168] active:scale-[0.98] text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

  return (
    <>
      <button
        type="button"
        onClick={() => {
          void handleClick();
        }}
        aria-label={t.installButton}
        className={buttonClasses}
      >
        <Download className="w-3.5 h-3.5 shrink-0 text-[#19BFA5]" aria-hidden="true" />
        {variant === 'header' ? (
          <>
            <span className="sm:hidden">{language === 'sw' ? 'Sakinisha' : 'Install'}</span>
            <span className="hidden sm:inline">{language === 'sw' ? 'Sakinisha App' : 'Install App'}</span>
          </>
        ) : (
          <span>{t.installButton}</span>
        )}
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#040914]/80 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#0B1630] border border-white/15 text-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4 border-b border-white/10">
              <div className="flex items-center gap-3">
                <BrandMark size="sm" />
                <div>
                  <h2
                    id="pwa-install-guide-title"
                    className="font-display text-base font-bold text-white"
                  >
                    {t.installAppTitle}
                  </h2>
                  <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                    {t.installAppSubtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label={t.close}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                {isIOS ? (
                  <Share className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                ) : (
                  <Smartphone className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                )}
                <span>{isIOS ? t.iosHeading : t.browserHeading}</span>
              </div>

              <ol className="space-y-2.5 text-sm text-slate-200 leading-relaxed list-decimal list-inside">
                {(isIOS ? t.iosSteps : t.browserSteps).map((step, index) => (
                  <li key={index}>{step}</li>
                ))}
              </ol>

              {!isIOS && (
                <p className="text-xs text-slate-300 bg-[#071024] border border-white/10 rounded-xl px-3.5 py-2.5 leading-relaxed">
                  {t.desktopNote}
                </p>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white text-[#071024] hover:bg-slate-100 text-sm font-semibold transition-colors"
              >
                {t.close}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
