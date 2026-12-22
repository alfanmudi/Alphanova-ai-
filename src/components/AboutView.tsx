import {
  ArrowLeft,
  CheckCircle2,
  Globe2,
  Info,
  ShieldCheck,
} from 'lucide-react';
import type { ActiveView, Language } from '../types/chat';
import { BrandMark } from './BrandMark';

interface AboutViewProps {
  language: Language;
  onNavigate: (view: ActiveView) => void;
}

export function AboutView({ language, onNavigate }: AboutViewProps) {
  const isSw = language === 'sw';

  const workingFeatures = isSw
    ? [
        'Mazungumzo ya AI kwa Kiswahili cha Kitanzania na Kiingereza',
        'Kupakia na kuchambua picha, video, na faili za maandishi/code',
        'Kamera ya moja kwa moja na kamera ya simu ya Android',
        'Utambuzi wa eneo kwa GPS (nchi, mkoa, mji, wilaya, eneo la karibu) na hali ya hewa',
        'Uhariri wa picha wa bure (mwangaza, rangi, filters, kuzungusha, maandishi)',
        'Msaidizi wa Sauti (STT/TTS) na Studio ya Muziki',
        'Kusakinisha programu (PWA) kwenye Android na kompyuta',
      ]
    : [
        'Bilingual AI chat in natural English and Tanzanian Kiswahili',
        'Image, video, and text/code file uploads with analysis',
        'Live camera preview and mobile device camera capture',
        'GPS location awareness (country, region, city, district, nearby area) & live weather',
        'Free built-in image editing (brightness, contrast, filters, rotate, captions)',
        'Voice Assistant (speech-to-text, text-to-speech, live voice) & Music Studio',
        'Installable Progressive Web App (PWA) for Android and desktop',
      ];

  const externalFeatures = isSw
    ? [
        'Kuchapisha moja kwa moja Facebook, Instagram, TikTok, YouTube na WhatsApp Business kunahitaji ruhusa rasmi za API.',
        'Uundaji wa picha za kweli (photorealistic AI generation) unahitaji ufunguo wa huduma ya kulipia; studio ya bure ya michoro na uhariri inapatikana.',
      ]
    : [
        'Direct auto-publishing to Facebook, Instagram, TikTok, YouTube, and WhatsApp Business requires official API credentials and platform approval.',
        'Photorealistic AI image generation requires a paid image-model key; free vector graphic generation and built-in editing remain available.',
      ];

  return (
    <div className="flex-1 overflow-y-auto an-canvas transition-colors">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="flex items-center gap-3 border-b border-slate-200 dark:border-white/12 pb-4">
          <button
            type="button"
            onClick={() => onNavigate('chat')}
            aria-label={isSw ? 'Rudi kwenye chat' : 'Back to chat'}
            className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#16244E] hover:bg-slate-100 dark:hover:bg-white/10 text-slate-900 dark:text-white flex items-center justify-center shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white">
            {isSw ? 'Msaada na Kuhusu ALPHANOVA AI' : 'Help & About ALPHANOVA AI'}
          </h1>
        </div>

        <section className="rounded-2xl bg-gradient-to-br from-[#16244E] via-[#101B3D] to-[#1D1B4B] border border-[#3978F6]/30 p-6 flex flex-col sm:flex-row items-start sm:items-center gap-5 text-white shadow-md">
          <img
            src="/alphanova-app-icon.png"
            alt="ALPHANOVA AI app icon"
            className="w-20 h-20 rounded-2xl object-contain shrink-0 drop-shadow-[0_10px_24px_rgba(57,120,246,0.35)]"
          />
          <div className="space-y-2 min-w-0">
            <img
              src="/alphanova-logo-full.svg"
              alt="ALPHANOVA AI"
              className="h-9 sm:h-10 w-auto max-w-full object-contain object-left"
            />
            <p className="text-sm text-slate-200 leading-relaxed">
              {isSw
                ? 'Mimi ni ALPHANOVA AI, msaidizi wa akili mnemba mwenye utambulisho wa Kitanzania. Nimeundwa kusaidia watu Tanzania na duniani kote.'
                : 'I am ALPHANOVA AI, an AI assistant with a Tanzanian identity, built to help people in Tanzania and around the world.'}
            </p>
            <p className="text-xs text-slate-300">
              {isSw ? 'Mwanzilishi: Alfan Mudi' : 'Founder: Alfan Mudi'}
            </p>
            <p className="text-[11px] text-slate-300/85 leading-relaxed">
              {isSw
                ? 'ALPHANOVA AI inatoa kiolesura na uzoefu wake binafsi ukisaidiwa na miundombinu salama ya AI ya watoa huduma wengine kwenye seva.'
                : 'ALPHANOVA AI delivers its own branded assistant experience powered securely on the backend by third-party cloud AI infrastructure.'}
            </p>
          </div>
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#16244E] border border-slate-200 dark:border-white/12 p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
              {isSw ? 'Nembo na Aikoni Rasmi' : 'Official Logo & App Icon'}
            </h2>
            <span className="text-[11px] font-medium text-[#059669] dark:text-[#19BFA5]">
              {isSw ? 'Wavuti & Android' : 'Web & Android'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#0B1430] border border-white/10 p-4 flex items-center gap-4">
              <BrandMark size="lg" variant="icon" />
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-semibold text-white">
                  {isSw ? 'Aikoni ya Programu' : 'App Icon'}
                </p>
                <p className="text-[11px] text-slate-300 leading-snug">
                  {isSw ? 'Pembe za mviringo — Android, kompyuta kibao & PC' : 'Rounded square — Android, tablet & desktop'}
                </p>
              </div>
            </div>
            <div className="rounded-xl bg-[radial-gradient(circle_at_center,_rgba(57,120,246,0.16),_rgba(16,27,61,0.95))] border border-white/10 p-4 flex items-center gap-4">
              <BrandMark size="lg" variant="transparent" />
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-semibold text-white">
                  {isSw ? 'Nembo Isiyo na Mandhari' : 'Transparent Logo'}
                </p>
                <p className="text-[11px] text-slate-300 leading-snug">
                  {isSw ? 'Matumizi ya pekee kwenye rangi yoyote' : 'Standalone transparent background version'}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#16244E] border border-slate-200 dark:border-white/12 p-5 space-y-3 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-white">
            <CheckCircle2 className="w-4 h-4 text-[#19BFA5]" aria-hidden="true" />
            <span>{isSw ? 'Vipengele Vinavyofanya Kazi Sasa' : 'Working Features Right Now'}</span>
          </div>
          <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            {workingFeatures.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#19BFA5] mt-2 shrink-0" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#16244E] border border-slate-200 dark:border-white/12 p-5 space-y-3 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-white">
            <Info className="w-4 h-4 text-[#8B5CF6]" aria-hidden="true" />
            <span>
              {isSw
                ? 'Vipengele Vinavyohitaji API au Ruhusa za Nje'
                : 'Features Requiring External APIs or Approval'}
            </span>
          </div>
          <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {externalFeatures.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#8B5CF6] mt-2 shrink-0" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#16244E] border border-slate-200 dark:border-white/12 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-start gap-3">
            <Globe2 className="w-5 h-5 text-[#3978F6] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-0.5">
              <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                {isSw ? 'Faragha na Usalama' : 'Privacy & Security'}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {isSw
                  ? 'Eneo la GPS halihifadhiwi bila ruhusa yako na funguo zote za API zinalindwa kwenye seva.'
                  : 'GPS location is never stored without permission and all API keys stay protected on the server.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('privacy')}
            className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-white/20 text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <ShieldCheck className="w-4 h-4 text-[#19BFA5]" aria-hidden="true" />
            <span>{isSw ? 'Sera ya Faragha' : 'Privacy Policy'}</span>
          </button>
        </section>
      </div>
    </div>
  );
}
