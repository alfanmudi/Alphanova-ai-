import { useState, type FormEvent } from 'react';
import { ArrowRight, Mic, Music, Palette, Send, Share2, ShieldCheck, User } from 'lucide-react';
import type { ActiveView, AuthUser, Language } from '../types/chat';
import { STARTER_PROMPTS, TRANSLATIONS } from '../i18n/translations';
import { BrandMark } from './BrandMark';
import { LanguageSelector } from './LanguageSelector';
import { PWAInstallButton } from './PWAInstallButton';

interface WelcomeViewProps {
  language: Language;
  authUser: AuthUser | null;
  onLanguageChange: (lang: Language) => void;
  onStartChat: (initialPrompt?: string) => void;
  onNavigate: (view: ActiveView) => void;
  onOpenAuth: () => void;
  onOpenShare: () => void;
  onOpenVoice: () => void;
  onOpenMusic: () => void;
  onOpenImageStudio: () => void;
}

const HERO_IMAGE_SRC = '/src/assets/images/alphanova_hero_visual_1797533608463.jpg';

export function WelcomeView({
  language,
  authUser,
  onLanguageChange,
  onStartChat,
  onNavigate,
  onOpenAuth,
  onOpenShare,
  onOpenVoice,
  onOpenMusic,
  onOpenImageStudio,
}: WelcomeViewProps) {
  const t = TRANSLATIONS[language];
  const prompts = STARTER_PROMPTS[language];
  const [quickInput, setQuickInput] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const handleQuickSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = quickInput.trim();
    if (!cleaned) {
      onStartChat();
      return;
    }
    onStartChat(cleaned);
    setQuickInput('');
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#071024] text-white">
      {/* Dark Navy Hero Section */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-12 sm:pt-12 sm:pb-16">
        {/* Personalized Authenticated Greeting Banner */}
        {authUser && (
          <div className="mb-8 rounded-2xl bg-[#0D1A36] border border-white/15 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white text-[#071024] flex items-center justify-center shrink-0">
                {authUser.isFounder ? (
                  <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <User className="w-5 h-5" aria-hidden="true" />
                )}
              </div>
              <div className="space-y-0.5">
                <p className="font-display text-base font-bold text-white">
                  {authUser.isFounder
                    ? t.auth.founderGreetingTitle
                    : t.auth.memberGreetingTitle(authUser.fullName)}
                </p>
                <p className="text-xs sm:text-sm text-slate-300">
                  {authUser.isFounder
                    ? t.auth.founderGreetingBody
                    : `${authUser.email} · ${t.auth.memberRoleValue}`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {authUser.isFounder && (
                <button
                  type="button"
                  onClick={() => onNavigate('founder')}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-white text-[#071024] hover:bg-slate-100 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <span>{t.auth.openFounderDashboard}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={onOpenAuth}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-white/20 text-slate-200 hover:text-white hover:bg-white/10 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors"
              >
                {t.nav.account}
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* Left Column: Branding, Headline, Language Switcher, Quick Ask */}
          <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <BrandMark size="md" />
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-display text-sm font-semibold tracking-wide text-white">
                        {t.brandName}
                      </p>
                      <span className="px-2 py-0.5 rounded-md border border-emerald-400/40 bg-emerald-500/15 text-[11px] font-bold uppercase tracking-wider text-emerald-300 leading-none">
                        {language === 'sw' ? 'BURE' : 'FREE'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{t.welcome.eyebrow}</p>
                  </div>
                </div>

                <LanguageSelector language={language} onChange={onLanguageChange} />
              </div>

              <h1 className="font-display text-[clamp(2.1rem,4.2vw,3.5rem)] font-bold leading-[1.08] tracking-tight text-white [text-wrap:balance]">
                {t.welcome.headline}
              </h1>

              <p className="text-base sm:text-lg text-slate-200 leading-relaxed max-w-2xl">
                {t.welcome.subheadline}
              </p>

              <p className="text-xs sm:text-sm font-semibold text-emerald-300">
                {language === 'sw'
                  ? 'Bure kupakua na ku-chat · Sauti na Muziki Bure · Picha 3 bure kila siku'
                  : 'Free to install & chat · Free Live Voice & Music Studio · 3 free photo edits daily'}
              </p>
            </div>

            {/* Quick Prompt Composer + Primary CTA */}
            <div className="space-y-4 pt-2">
              <form
                onSubmit={handleQuickSubmit}
                className="bg-white rounded-2xl p-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shadow-lg shadow-black/20"
              >
                <input
                  type="text"
                  value={quickInput}
                  onChange={(e) => setQuickInput(e.target.value)}
                  placeholder={t.welcome.quickInputPlaceholder}
                  aria-label={t.welcome.quickInputPlaceholder}
                  className="flex-1 min-h-[44px] px-3.5 py-2 bg-transparent text-[#071024] placeholder-slate-500 text-sm sm:text-base focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#071024] text-white hover:bg-[#0F1F44] active:scale-[0.98] text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-all"
                >
                  <span>{t.welcome.quickSend}</span>
                  <Send className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onStartChat()}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white text-[#071024] hover:bg-slate-100 active:scale-[0.98] text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all"
                >
                  <span>{t.welcome.primaryCta}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={onOpenVoice}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#102652] border border-sky-300/40 text-white hover:bg-[#17336B] active:scale-[0.98] text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all"
                >
                  <Mic className="w-4 h-4 text-sky-300" aria-hidden="true" />
                  <span>{t.voice.talkButton}</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenMusic}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#102652] border border-emerald-300/40 text-white hover:bg-[#17336B] active:scale-[0.98] text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all"
                >
                  <Music className="w-4 h-4 text-emerald-300" aria-hidden="true" />
                  <span>{language === 'sw' ? 'Imba Muziki (Bure)' : 'Sing Music (Free)'}</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenImageStudio}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#102652] border border-indigo-300/40 text-white hover:bg-[#17336B] active:scale-[0.98] text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all"
                >
                  <Palette className="w-4 h-4 text-indigo-300" aria-hidden="true" />
                  <span>{language === 'sw' ? 'Tengeneza Picha (Bure)' : 'Create Art (Free)'}</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-white/20 text-white hover:bg-white/10 text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                >
                  <User className="w-4 h-4" aria-hidden="true" />
                  <span>{authUser ? authUser.fullName : t.nav.signIn}</span>
                </button>

                <PWAInstallButton language={language} variant="welcome" />

                <button
                  type="button"
                  onClick={onOpenShare}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-white/20 text-white hover:bg-white/10 active:scale-[0.98] text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <Share2 className="w-4 h-4" aria-hidden="true" />
                  <span>{t.share.buttonLabel}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('capabilities')}
                  className="min-h-[44px] px-3 py-2 text-sm font-medium text-slate-200 hover:text-white underline underline-offset-4 decoration-white/30 hover:decoration-white transition-colors whitespace-nowrap shrink-0"
                >
                  {t.welcome.secondaryCta}
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Architectural Visual Asset */}
          <div className="lg:col-span-5 flex">
            <div className="relative w-full min-h-[240px] sm:min-h-[300px] lg:h-full rounded-2xl overflow-hidden border border-white/15 bg-[#0C1936]">
              {!heroImgFailed ? (
                <img
                  src={HERO_IMAGE_SRC}
                  alt="ALPHANOVA AI dark navy and white architectural wave sculpture"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-8 bg-gradient-to-br from-[#0B1733] via-[#132954] to-[#071024]">
                  <BrandMark size="lg" />
                </div>
              )}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#071024]/80 via-[#071024]/20 to-transparent"
              />
              <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-3">
                <p className="text-xs sm:text-sm font-medium text-white">
                  {language === 'sw' ? 'Kiswahili · Kiingereza' : 'English · Kiswahili'}
                </p>
                <p className="font-mono text-xs text-slate-200 tabular-nums">ALPHANOVA AI</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Crisp White Editorial Contrast Band: Starter Prompts & Highlights */}
      <section className="bg-white text-[#071024] border-t border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-14">
          {/* Starter Prompts */}
          <div className="space-y-6">
            <div className="max-w-2xl space-y-1.5">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#071024]">
                {t.welcome.promptsHeading}
              </h2>
              <p className="text-sm sm:text-base text-slate-600">{t.welcome.promptsSubheading}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {prompts.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onStartChat(item.prompt)}
                  className="group text-left p-5 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-[#071024] hover:border-[#071024] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-[#071024]"
                >
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <span className="text-xs font-medium text-slate-500 group-hover:text-slate-300">
                      {item.category}
                    </span>
                    <ArrowRight
                      className="w-4 h-4 text-slate-400 group-hover:text-white group-hover:translate-x-0.5 transition-all"
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="font-display text-base font-semibold text-[#071024] group-hover:text-white mb-1.5">
                    {item.title}
                  </h3>
                  <p className="text-sm text-slate-600 group-hover:text-slate-300 line-clamp-2 leading-relaxed">
                    {item.prompt}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <hr className="border-slate-200" />

          {/* 3-Column Editorial Highlights */}
          <div className="space-y-6">
            <div className="max-w-2xl space-y-1.5">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#071024]">
                {t.welcome.highlightsHeading}
              </h2>
              <p className="text-sm sm:text-base text-slate-600">{t.welcome.highlightsSubheading}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {t.welcome.highlights.map((item) => (
                <div key={item.index} className="space-y-2">
                  <p className="font-mono text-sm font-semibold text-[#0F2657] tabular-nums">
                    {item.index}
                  </p>
                  <h3 className="font-display text-lg font-semibold text-[#071024]">{item.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-[#071024] border-t border-white/12 text-slate-300">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
          <p>{t.footer.tagline}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="text-slate-400">{t.footer.privacyNote}</p>
            <button
              type="button"
              onClick={() => onNavigate('privacy')}
              className="text-sky-300 hover:text-white underline underline-offset-4 transition-colors whitespace-nowrap"
            >
              {language === 'sw' ? 'Sera ya Faragha' : 'Privacy Policy'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
