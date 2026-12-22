import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MessageSquare,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import type { Language } from '../types/chat';

interface WifiSecurityGuideProps {
  language: Language;
  onAskAi?: (prompt: string) => void;
}

interface ChecklistItem {
  id: string;
  priority: 'high' | 'medium';
  title: { sw: string; en: string };
  detail: { sw: string; en: string };
  tip: { sw: string; en: string };
}

const STORAGE_KEY = 'alphanova_wifi_checklist_v1';

const WIFI_CHECKLIST: ChecklistItem[] = [
  {
    id: 'admin-password',
    priority: 'high',
    title: {
      sw: 'Badilisha nenosiri la msimamizi (Admin Password)',
      en: 'Change the router admin password',
    },
    detail: {
      sw: 'Usitumie nenosiri la awali la kiwandani kwenye ukurasa wa mipangilio ya router yako. Weka jina na nenosiri jipya lililo refu na la kipekee.',
      en: 'Replace the factory default login on your router settings page with a unique, strong password only you know.',
    },
    tip: {
      sw: 'Hifadhi nenosiri hili kwenye password manager badala ya kuliandika juu ya router.',
      en: 'Store it in a password manager rather than writing it on a sticker.',
    },
  },
  {
    id: 'wpa-encryption',
    priority: 'high',
    title: {
      sw: 'Tumia usimbaji wa WPA2-AES au WPA3',
      en: 'Enable WPA2-AES or WPA3 encryption',
    },
    detail: {
      sw: 'Zima WEP au WPA ya zamani kwa sababu hazina ulinzi wa kutosha. Chagua WPA3-Personal ikiwa router na vifaa vyako vinaiunga mkono, au WPA2/WPA3.',
      en: 'Avoid legacy WEP or WPA-TKIP. Choose WPA3-Personal when supported, or WPA2-AES / WPA2-WPA3 transitional mode.',
    },
    tip: {
      sw: 'Kwenye mipangilio ya Wireless Security, epuka chaguo la "Open" au "None".',
      en: 'Never leave a home or office primary network set to "Open" or "None".',
    },
  },
  {
    id: 'disable-wps',
    priority: 'high',
    title: {
      sw: 'Zima WPS (Wi-Fi Protected Setup)',
      en: 'Disable WPS (Wi-Fi Protected Setup)',
    },
    detail: {
      sw: 'WPS hurahisisha kuunganisha vifaa kwa namba ya PIN, lakini huongeza hatari ya kiusalama kwenye router nyingi. Zima chaguo hili ikiwa hulitumii.',
      en: 'WPS PIN pairing weakens router security on many models. Turn it off inside wireless settings unless strictly required.',
    },
    tip: {
      sw: 'Tumia nenosiri la Wi-Fi moja kwa moja kuunganisha simu na kompyuta.',
      en: 'Connect phones and laptops directly with your strong Wi-Fi passphrase.',
    },
  },
  {
    id: 'firmware-update',
    priority: 'high',
    title: {
      sw: 'Sasisha Firmware ya router yako',
      en: 'Update router firmware',
    },
    detail: {
      sw: 'Watengenezaji hutoa masasisho ya firmware kuziba mianya ya kiusalama. Kagua ukurasa wa System/Administration mara kwa mara na washa auto-update ikiwepo.',
      en: 'Manufacturers release firmware patches to fix newly discovered flaws. Check System updates regularly and enable auto-updates if available.',
    },
    tip: {
      sw: 'Pakua firmware kutoka tovuti rasmi ya mtengenezaji wa router pekee.',
      en: 'Only install firmware obtained directly from the official manufacturer.',
    },
  },
  {
    id: 'remote-management',
    priority: 'high',
    title: {
      sw: 'Zima Remote Management (WAN Access)',
      en: 'Disable remote management (WAN access)',
    },
    detail: {
      sw: 'Hakikisha ukurasa wa mipangilio ya router unafikiwa na vifaa vilivyo ndani ya mtandao wako pekee, siyo kutoka mtandaoni (internet ya nje).',
      en: 'Restrict router administration strictly to your local network so the settings page cannot be exposed to the public internet.',
    },
    tip: {
      sw: 'Kama unahitaji kusimamia router ukiwa mbali, tumia programu rasmi ya mtengenezaji yenye 2FA au VPN.',
      en: 'If remote access is needed, use the manufacturer app with 2FA or a private VPN.',
    },
  },
  {
    id: 'guest-network',
    priority: 'medium',
    title: {
      sw: 'Washa mtandao wa wageni (Guest Network)',
      en: 'Set up a guest network',
    },
    detail: {
      sw: 'Tenga vifaa vya wageni na vifaa vya nyumbani (TV, kamera, balbu mahiri) kutoka kwenye kompyuta na simu zako binafsi.',
      en: 'Isolate visitors and smart home devices from your primary laptops and phones using a separate guest SSID with client isolation.',
    },
    tip: {
      sw: 'Washa chaguo la "AP/Client Isolation" kwenye mtandao wa wageni.',
      en: 'Enable AP/Client Isolation on the guest network when available.',
    },
  },
  {
    id: 'connected-devices',
    priority: 'medium',
    title: {
      sw: 'Kagua vifaa vilivyounganishwa mara kwa mara',
      en: 'Review connected devices regularly',
    },
    detail: {
      sw: 'Angalia orodha ya "Connected Devices" au "DHCP Clients" ili kuhakikisha vifaa vyote vilivyounganishwa ni vyako au vya familia yako.',
      en: 'Periodically inspect your Connected Devices / DHCP Clients list and change your Wi-Fi password if you spot unfamiliar devices.',
    },
    tip: {
      sw: 'Ukiona kifaa usichokijua, badilisha nenosiri la Wi-Fi kisha uwashe upya router.',
      en: 'If an unknown device appears, rotate your Wi-Fi password and reboot the router.',
    },
  },
  {
    id: 'ssid-name',
    priority: 'medium',
    title: {
      sw: 'Badilisha jina la mtandao (SSID)',
      en: 'Rename your Wi-Fi network (SSID)',
    },
    detail: {
      sw: 'Chagua jina lisilotaja modeli ya router, jina lako kamili, wala anwani yako ya nyumbani au ofisi.',
      en: 'Pick a neutral network name that does not reveal your router brand/model, full name, or street address.',
    },
    tip: {
      sw: 'Tumia majina mafupi na rahisi kukumbuka kwako bila taarifa binafsi.',
      en: 'Keep it simple and personal-data free.',
    },
  },
];

const COMMON_WEAK_PATTERNS = [
  '123456',
  '12345678',
  'password',
  'admin',
  'qwerty',
  'wifi',
  'karibu',
  'tanzania',
  '000000',
  'default',
];

function evaluatePassword(pw: string, isSw: boolean) {
  if (!pw) {
    return {
      score: 0,
      label: isSw ? 'Andika nenosiri la majaribio' : 'Type a test passphrase',
      colorClass: 'bg-slate-200',
      textClass: 'text-slate-500',
      checks: {
        length: false,
        mixedCase: false,
        digit: false,
        symbol: false,
        notCommon: true,
      },
    };
  }

  const lower = pw.toLowerCase();
  const length = pw.length >= 12;
  const decentLength = pw.length >= 8;
  const mixedCase = /[a-z]/.test(pw) && /[A-Z]/.test(pw);
  const digit = /\d/.test(pw);
  const symbol = /[^a-zA-Z0-9\s]/.test(pw);
  const notCommon = !COMMON_WEAK_PATTERNS.some((pat) => lower.includes(pat));

  let score = 0;
  if (decentLength) score += 1;
  if (length) score += 1;
  if (mixedCase) score += 1;
  if (digit) score += 1;
  if (symbol) score += 1;
  if (!notCommon) score = Math.max(1, score - 2);

  if (score <= 2) {
    return {
      score: Math.max(1, score),
      label: isSw ? 'Dhaifu' : 'Weak',
      colorClass: 'bg-red-500',
      textClass: 'text-red-700',
      checks: { length, mixedCase, digit, symbol, notCommon },
    };
  }
  if (score === 3) {
    return {
      score,
      label: isSw ? 'Wastani' : 'Fair',
      colorClass: 'bg-amber-500',
      textClass: 'text-amber-700',
      checks: { length, mixedCase, digit, symbol, notCommon },
    };
  }
  if (score === 4) {
    return {
      score,
      label: isSw ? 'Imara' : 'Strong',
      colorClass: 'bg-emerald-500',
      textClass: 'text-emerald-700',
      checks: { length, mixedCase, digit, symbol, notCommon },
    };
  }
  return {
    score: 5,
    label: isSw ? 'Imara Sana' : 'Very Strong',
    colorClass: 'bg-[#0F2657]',
    textClass: 'text-[#0F2657]',
    checks: { length, mixedCase, digit, symbol, notCommon },
  };
}

function loadCheckedIds(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is string => typeof id === 'string');
    }
  } catch {
    // Ignore storage errors
  }
  return [];
}

export function WifiSecurityGuide({ language, onAskAi }: WifiSecurityGuideProps) {
  const isSw = language === 'sw';
  const [checkedIds, setCheckedIds] = useState<string[]>(loadCheckedIds);
  const [testPassword, setTestPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(checkedIds));
    } catch {
      // Ignore storage errors
    }
  }, [checkedIds]);

  const toggleItem = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const resetChecklist = () => {
    setCheckedIds([]);
  };

  const completedCount = WIFI_CHECKLIST.filter((item) => checkedIds.includes(item.id)).length;
  const totalCount = WIFI_CHECKLIST.length;

  const ratingLabel =
    completedCount === totalCount
      ? isSw
        ? 'Ulinzi Bora Zaidi'
        : 'Well Protected'
      : completedCount >= 5
      ? isSw
        ? 'Ulinzi Mzuri'
        : 'Good Baseline'
      : completedCount >= 1
      ? isSw
        ? 'Inaendelea Kuboreshwa'
        : 'In Progress'
      : isSw
      ? 'Bado Haijakaguliwa'
      : 'Not Started';

  const pwEval = useMemo(() => evaluatePassword(testPassword, isSw), [testPassword, isSw]);

  const askPrompt = isSw
    ? 'Nipe hatua rahisi za kulinda Wi-Fi router yangu ya nyumbani (kubadilisha admin password, WPA2/WPA3, kuzima WPS na kusasisha firmware).'
    : 'Give me simple step-by-step instructions to secure my own home Wi-Fi router (admin password, WPA2/WPA3, disabling WPS, and firmware updates).';

  return (
    <section
      id="wifi-security"
      aria-labelledby="wifi-security-heading"
      className="bg-white text-[#071024] border-t border-slate-200"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-10">
        {/* Section Header */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
          <div className="lg:col-span-8 space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#0F2657]">
              <Wifi className="w-4 h-4" aria-hidden="true" />
              <span>{isSw ? 'Usalama wa Mtandao' : 'Network Defense'}</span>
            </div>
            <h2
              id="wifi-security-heading"
              className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#071024] [text-wrap:balance]"
            >
              {isSw
                ? 'Mwongozo wa Ulinzi wa Wi-Fi Router Yako'
                : 'Wi-Fi Router Security Guide'}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
              {isSw
                ? 'Mwongozo huu ni kwa ajili ya kulinda router yako mwenyewe ya nyumbani au ofisini. Weka alama kwenye kila hatua unayokamilisha ili kupima kiwango cha ulinzi wako.'
                : 'Use this practical defensive checklist to harden your own home or office Wi-Fi router. Check off each setting as you verify it.'}
            </p>
          </div>

          <div className="lg:col-span-4 flex lg:justify-end">
            {onAskAi && (
              <button
                type="button"
                onClick={() => onAskAi(askPrompt)}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#071024] text-white hover:bg-[#11244E] text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isSw ? 'Uliza ALPHANOVA AI' : 'Ask ALPHANOVA AI'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Progress Summary */}
        <div className="rounded-2xl bg-[#071024] text-white p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {completedCount === totalCount ? (
                <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0" aria-hidden="true" />
              ) : (
                <ShieldAlert className="w-6 h-6 text-amber-300 shrink-0" aria-hidden="true" />
              )}
              <div>
                <p className="text-xs text-slate-300">
                  {isSw ? 'Hali ya Ulinzi wa Router Yako' : 'Router Protection Score'}
                </p>
                <p className="font-display text-lg font-bold text-white">
                  {ratingLabel}{' '}
                  <span className="font-mono text-sm font-normal text-slate-300 tabular-nums">
                    ({completedCount}/{totalCount})
                  </span>
                </p>
              </div>
            </div>

            {completedCount > 0 && (
              <button
                type="button"
                onClick={resetChecklist}
                className="min-h-[36px] px-3 rounded-lg border border-white/20 text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 inline-flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isSw ? 'Anza Upya' : 'Reset'}</span>
              </button>
            )}
          </div>

          <div
            role="progressbar"
            aria-valuenow={completedCount}
            aria-valuemin={0}
            aria-valuemax={totalCount}
            aria-label={isSw ? 'Maendeleo ya ulinzi wa Wi-Fi' : 'Wi-Fi security progress'}
            className="grid grid-cols-8 gap-1.5"
          >
            {WIFI_CHECKLIST.map((item, idx) => (
              <div
                key={item.id}
                className={`h-2.5 rounded-full transition-colors duration-300 ${
                  idx < completedCount
                    ? completedCount === totalCount
                      ? 'bg-emerald-400'
                      : 'bg-sky-400'
                    : 'bg-white/15'
                }`}
              />
            ))}
          </div>
          <p className="text-xs text-slate-300">
            {isSw
              ? 'Maendeleo yako yanahifadhiwa kwenye kifaa hiki pekee. App haiunganishi wala haichanganui router yako.'
              : 'Your checklist progress is saved locally on this device only. This app never connects to or scans your router.'}
          </p>
        </div>

        {/* Checklist Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {WIFI_CHECKLIST.map((item) => {
            const checked = checkedIds.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => toggleItem(item.id)}
                aria-pressed={checked}
                className={`text-left p-5 rounded-2xl border transition-colors flex items-start gap-3.5 ${
                  checked
                    ? 'bg-emerald-50/70 border-emerald-300'
                    : 'bg-slate-50/60 border-slate-200 hover:border-[#0F2657]/40'
                }`}
              >
                {checked ? (
                  <CheckCircle2
                    className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                ) : (
                  <Circle
                    className="w-5 h-5 text-slate-400 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                )}
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3
                      className={`font-display text-sm sm:text-base font-bold leading-snug ${
                        checked ? 'text-emerald-950' : 'text-[#071024]'
                      }`}
                    >
                      {item.title[language]}
                    </h3>
                    {item.priority === 'high' && !checked && (
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
                        · {isSw ? 'Muhimu Sana' : 'High Priority'}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {item.detail[language]}
                  </p>
                  <p className="text-xs text-slate-500 pt-1">
                    {item.tip[language]}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Local Password Strength Tester */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 sm:p-6 space-y-5">
          <div className="flex items-start gap-3">
            <KeyRound className="w-5 h-5 text-[#0F2657] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h3 className="font-display text-lg font-bold text-[#071024]">
                {isSw
                  ? 'Kipima Nguvu ya Nenosiri (Kwenye Simu/Kompyuta Yako Tu)'
                  : 'Local Password Strength Checker'}
              </h3>
              <p className="text-sm text-slate-600">
                {isSw
                  ? 'Jaribu mfano wa nenosiri jipya hapa chini. Kinachokiandika hakitumwi kwenye seva wala hakihifadhiwi popote.'
                  : 'Test a sample passphrase before updating your router. Input stays strictly in your browser memory and is never sent or saved.'}
              </p>
            </div>
          </div>

          <div className="space-y-3 max-w-xl">
            <div className="relative">
              <Lock
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type={showPassword ? 'text' : 'password'}
                value={testPassword}
                onChange={(e) => setTestPassword(e.target.value)}
                autoComplete="off"
                placeholder={
                  isSw ? 'Mfano: Mlima@Kilimanjaro2026!' : 'Example: Mount@Kilimanjaro2026!'
                }
                aria-label={
                  isSw ? 'Andika nenosiri la majaribio' : 'Enter a test passphrase'
                }
                className="w-full min-h-[44px] pl-10 pr-12 rounded-xl bg-white border border-slate-300 text-sm text-[#071024] placeholder-slate-400 focus:outline-none focus:border-[#0F2657]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword
                    ? isSw
                      ? 'Ficha nenosiri'
                      : 'Hide passphrase'
                    : isSw
                    ? 'Onyesha nenosiri'
                    : 'Show passphrase'
                }
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-[#071024] absolute right-1.5 top-1/2 -translate-y-1/2"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-slate-600">
                  {isSw ? 'Kiwango cha uimara:' : 'Strength rating:'}
                </span>
                <span className={pwEval.textClass}>{pwEval.label}</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((step) => (
                  <div
                    key={step}
                    className={`h-2 rounded-full transition-colors ${
                      step <= pwEval.score ? pwEval.colorClass : 'bg-slate-200'
                    }`}
                  />
                ))}
              </div>
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-slate-600 pt-1">
              <li className={pwEval.checks.length ? 'text-emerald-700 font-medium' : ''}>
                {pwEval.checks.length ? '✓' : '○'}{' '}
                {isSw ? 'Herufi/alama 12 au zaidi' : 'At least 12 characters'}
              </li>
              <li className={pwEval.checks.mixedCase ? 'text-emerald-700 font-medium' : ''}>
                {pwEval.checks.mixedCase ? '✓' : '○'}{' '}
                {isSw ? 'Herufi kubwa na ndogo' : 'Uppercase & lowercase letters'}
              </li>
              <li className={pwEval.checks.digit ? 'text-emerald-700 font-medium' : ''}>
                {pwEval.checks.digit ? '✓' : '○'} {isSw ? 'Ina tarakimu (0-9)' : 'Includes numbers'}
              </li>
              <li className={pwEval.checks.symbol ? 'text-emerald-700 font-medium' : ''}>
                {pwEval.checks.symbol ? '✓' : '○'}{' '}
                {isSw ? 'Ina alama maalum (@, #, !, ...)' : 'Includes symbols (@, #, !)'}
              </li>
              {!pwEval.checks.notCommon && (
                <li className="text-red-700 font-medium sm:col-span-2">
                  !{' '}
                  {isSw
                    ? 'Epuka maneno rahisi kama password, admin, wifi, au 123456.'
                    : 'Avoid common words like password, admin, wifi, or 123456.'}
                </li>
              )}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
