import { ArrowLeft, Database, Lock, Mail, ShieldCheck, Trash2 } from 'lucide-react';
import type { Language } from '../types/chat';
import { LanguageSelector } from './LanguageSelector';
import { BrandMark } from './BrandMark';

interface PrivacyPolicyViewProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  onBack: () => void;
}

const CONTACT_EMAIL = 'alfanmudi02@gmail.com';
const LAST_UPDATED = '2026-12-19';

export function PrivacyPolicyView({
  language,
  onLanguageChange,
  onBack,
}: PrivacyPolicyViewProps) {
  const isSw = language === 'sw';

  return (
    <div className="flex-1 overflow-y-auto bg-[#071024] text-white">
      {/* Header Band */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-10 sm:pt-12 sm:pb-12">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-white/20 text-slate-200 hover:text-white hover:bg-white/10 text-sm font-medium inline-flex items-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{isSw ? 'Rudi kwenye App' : 'Back to App'}</span>
          </button>

          <LanguageSelector language={language} onChange={onLanguageChange} />
        </div>

        <div className="flex items-center gap-3 mb-4">
          <BrandMark size="md" />
          <p className="font-mono text-xs uppercase tracking-widest text-sky-300">
            ALPHANOVA AI · {isSw ? 'Sera ya Faragha' : 'Privacy Policy'}
          </p>
        </div>

        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white mb-3">
          {isSw ? 'Sera ya Faragha ya ALPHANOVA AI' : 'ALPHANOVA AI Privacy Policy'}
        </h1>
        <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
          {isSw
            ? 'Sera hii inaeleza kwa uwazi ni taarifa zipi tunakusanya, jinsi tunavyozitumia, jinsi tunavyozilinda, na haki zako unapotumia programu ya wavuti na ya Android (Play Store) ya ALPHANOVA AI.'
            : 'This policy explains what information we collect, how we use and protect it, and your rights when using the ALPHANOVA AI web and Android (Play Store) application.'}
        </p>
        <p className="mt-3 font-mono text-xs text-slate-400">
          {isSw ? 'Ilisasishwa mwisho:' : 'Last updated:'} {LAST_UPDATED}
        </p>
      </section>

      {/* Main Content Band */}
      <section className="bg-white text-[#071024] border-t border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-10">
          {/* 1. Data Collected */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <Database className="w-5 h-5 text-[#0F2657] shrink-0" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold text-[#071024]">
                {isSw ? '1. Taarifa Tunazokusanya' : '1. Information We Collect'}
              </h2>
            </div>
            <ul className="space-y-2 text-sm sm:text-base text-slate-700 leading-relaxed list-disc pl-6">
              <li>
                <strong>{isSw ? 'Taarifa za Akaunti:' : 'Account Details:'}</strong>{' '}
                {isSw
                  ? 'Unapofungua akaunti au ku-login kupitia Firebase Authentication, tunahifadhi jina lako na barua pepe yako.'
                  : 'When you register or sign in via Firebase Authentication, we store your display name and email address.'}
              </li>
              <li>
                <strong>{isSw ? 'Ujumbe wa Mazungumzo:' : 'Chat Messages:'}</strong>{' '}
                {isSw
                  ? 'Ujumbe unaoutuma kwa AI unachakatwa kwa muda kupitia seva zetu salama ili kukupa majibu. Historia ya mazungumzo yako ya sasa inahifadhiwa kwenye kifaa chako (local storage) isipokuwa muhtasari wa shughuli ukiwa umeingia kwenye akaunti.'
                  : 'Prompts you send to the assistant are processed through our secure server routes to generate responses. Full chat history is stored locally on your device, with minimal session metadata synced when signed in.'}
              </li>
              <li>
                <strong>{isSw ? 'Picha, Video na Sauti:' : 'Images, Video, and Audio:'}</strong>{' '}
                {isSw
                  ? 'Picha au video unazopakia hiari zinatumika tu kujibu ombi lako la uchambuzi au uhariri. Sauti ya moja kwa moja inatumika tu unapobonyeza kitufe cha sauti.'
                  : 'Images or videos you voluntarily upload are used solely to fulfill your analysis or editing request. Live microphone audio is only active when you explicitly start a voice session.'}
              </li>
              <li>
                <strong>{isSw ? 'Salio la Credits:' : 'Credit Balance:'}</strong>{' '}
                {isSw
                  ? 'Salio la credits za kuedit picha na historia ya miamala vinahifadhiwa upande wa seva ili kulinda akaunti yako hata ukibadilisha simu.'
                  : 'Your image editing credit balance and transaction records are stored server-side so your credits remain protected across devices.'}
              </li>
            </ul>
          </div>

          <hr className="border-slate-200" />

          {/* 2. What We Do NOT Do */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-[#0F2657] shrink-0" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold text-[#071024]">
                {isSw ? '2. Tunachohakikisha Hatufanyi' : '2. What We Do Not Do'}
              </h2>
            </div>
            <ul className="space-y-2 text-sm sm:text-base text-slate-700 leading-relaxed list-disc pl-6">
              <li>
                {isSw
                  ? 'Hatuuzi wala kukodisha taarifa zako binafsi kwa mtu au kampuni yoyote ya matangazo.'
                  : 'We do not sell or rent your personal information to advertisers or third-party data brokers.'}
              </li>
              <li>
                {isSw
                  ? 'Kikagua nguvu ya nenosiri la Wi-Fi hufanya kazi kwenye kifaa chako pekee — nenosiri lako halitumwi kwenye seva.'
                  : 'The Wi-Fi password strength checker runs strictly on your device — entered passwords are never transmitted to our servers.'}
              </li>
              <li>
                {isSw
                  ? 'Hatuchunguzi mitandao, router, au vifaa vya watu wengine bila ruhusa.'
                  : 'ALPHANOVA AI does not perform unauthorized network, router, or device scanning.'}
              </li>
            </ul>
          </div>

          <hr className="border-slate-200" />

          {/* 3. Security */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <Lock className="w-5 h-5 text-[#0F2657] shrink-0" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold text-[#071024]">
                {isSw ? '3. Usalama wa Data' : '3. Data Security'}
              </h2>
            </div>
            <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
              {isSw
                ? 'Mawasiliano yote kati ya programu na seva zetu yanalindwa kwa usimbaji fiche wa HTTPS. Uthibitishaji wa akaunti unasimamiwa na Firebase Authentication, na funguo za siri za huduma za AI zinahifadhiwa kwenye seva pekee — hazifichuliwi kwenye programu ya mtumiaji.'
                : 'All communication between the app and our servers is encrypted over HTTPS. Account sign-in is secured via Firebase Authentication, and service API keys remain strictly server-side.'}
            </p>
          </div>

          <hr className="border-slate-200" />

          {/* 4. Deletion & Rights */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <Trash2 className="w-5 h-5 text-[#0F2657] shrink-0" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold text-[#071024]">
                {isSw ? '4. Kufuta Data na Akaunti' : '4. Data & Account Deletion'}
              </h2>
            </div>
            <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
              {isSw
                ? 'Unaweza kufuta historia ya mazungumzo wakati wowote kupitia ukurasa wa Historia ndani ya app. Ili kuomba kufutwa kwa akaunti yako ya ALPHANOVA AI na rekodi zake zote upande wa seva, tuma barua pepe kupitia anwani iliyo hapa chini ukitumia barua pepe ya akaunti yako.'
                : 'You can delete your local chat history at any time from the History page inside the app. To request permanent deletion of your ALPHANOVA AI account and associated server-side records, email the contact below from your registered email address.'}
            </p>
          </div>

          <hr className="border-slate-200" />

          {/* 5. Contact */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-6 space-y-2">
            <div className="flex items-center gap-2.5">
              <Mail className="w-5 h-5 text-[#0F2657] shrink-0" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-[#071024]">
                {isSw ? '5. Mawasiliano' : '5. Contact Us'}
              </h2>
            </div>
            <p className="text-sm text-slate-700">
              {isSw
                ? 'Kwa maswali yoyote kuhusu faragha au maombi ya kufuta data, wasiliana na mwanzilishi (Alfan Mudi):'
                : 'For any privacy questions or data deletion requests, contact the founder (Alfan Mudi):'}
            </p>
            <a
              href={`mailto:${CONTACT_EMAIL}?subject=ALPHANOVA%20AI%20Privacy%20Request`}
              className="inline-block font-mono text-sm font-semibold text-[#0F2657] underline underline-offset-4 hover:text-[#1D3E8A]"
            >
              {CONTACT_EMAIL}
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
