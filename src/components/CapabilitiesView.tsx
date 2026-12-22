import { ArrowRight, ShieldCheck } from 'lucide-react';
import type { Language } from '../types/chat';
import { TRANSLATIONS } from '../i18n/translations';
import { LanguageSelector } from './LanguageSelector';
import { BrandMark } from './BrandMark';
import { WifiSecurityGuide } from './WifiSecurityGuide';

interface CapabilitiesViewProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  onStartChat: (initialPrompt?: string) => void;
}

export function CapabilitiesView({
  language,
  onLanguageChange,
  onStartChat,
}: CapabilitiesViewProps) {
  const t = TRANSLATIONS[language];
  const isSw = language === 'sw';

  const scrollToWifiGuide = () => {
    const el = document.getElementById('wifi-security');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#071024] text-white">
      {/* Navy Intro Band */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandMark size="md" />
            <span className="font-display text-sm font-semibold tracking-wide text-slate-200">
              {t.brandName}
            </span>
          </div>
          <LanguageSelector language={language} onChange={onLanguageChange} />
        </div>

        <div className="max-w-3xl space-y-3">
          <h1 className="font-display text-[clamp(2rem,3.8vw,3rem)] font-bold tracking-tight text-white [text-wrap:balance]">
            {t.capabilities.pageTitle}
          </h1>
          <p className="text-base sm:text-lg text-slate-300 leading-relaxed">
            {t.capabilities.pageSubtitle}
          </p>
        </div>

        <div className="pt-2 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onStartChat()}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white text-[#071024] hover:bg-slate-100 text-sm font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <span>{t.capabilities.startChatCta}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={scrollToWifiGuide}
            className="min-h-[44px] px-5 py-2.5 rounded-xl border border-white/25 bg-[#0D1A36] text-white hover:bg-[#162952] text-sm font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-300" aria-hidden="true" />
            <span>
              {isSw ? 'Mwongozo wa Ulinzi wa Wi-Fi' : 'Wi-Fi Security Guide'}
            </span>
          </button>
        </div>
      </section>

      {/* Defensive Wi-Fi Security Guide */}
      <WifiSecurityGuide language={language} onAskAi={(prompt) => onStartChat(prompt)} />

      {/* White Pillars Band */}
      <section className="bg-white text-[#071024] border-t border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {t.capabilities.pillars.map((pillar) => (
              <div
                key={pillar.index}
                className="p-6 rounded-2xl border border-slate-200 bg-slate-50/60 flex flex-col justify-between space-y-5"
              >
                <div className="space-y-2.5">
                  <p className="font-mono text-sm font-semibold text-[#0F2657] tabular-nums">
                    {pillar.index}
                  </p>
                  <h2 className="font-display text-xl font-bold text-[#071024]">{pillar.title}</h2>
                  <p className="text-sm text-slate-600 leading-relaxed">{pillar.summary}</p>
                </div>

                <ul className="space-y-2 pt-3 border-t border-slate-200 text-sm text-slate-700">
                  {pillar.examples.map((example) => (
                    <li key={example} className="leading-snug">
                      {example}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <hr className="border-slate-200" />

          {/* Responsive Architecture Explanation */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-3">
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#071024] [text-wrap:balance]">
                {t.capabilities.responsiveTitle}
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                {t.capabilities.responsiveBody}
              </p>
            </div>

            <div className="lg:col-span-7 divide-y divide-slate-200 border border-slate-200 rounded-2xl overflow-hidden">
              {t.capabilities.devicePoints.map((device) => (
                <div key={device.label} className="p-4 sm:p-5 bg-white space-y-1">
                  <h3 className="font-display text-base font-semibold text-[#071024]">
                    {device.label}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{device.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
