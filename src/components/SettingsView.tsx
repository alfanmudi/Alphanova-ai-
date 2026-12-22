import { useState } from 'react';
import {
  Accessibility,
  ArrowLeft,
  Brain,
  Check,
  Coins,
  Crown,
  Globe,
  MapPin,
  Mic,
  Monitor,
  Moon,
  Music,
  Palette,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import type {
  ActiveView,
  AuthUser,
  ChatMode,
  CreditWallet,
  Language,
  MemoryItem,
  SubscriptionSnapshot,
  UserLocation,
} from '../types/chat';
import type { AvatarGender } from '../types/avatar';
import {
  THEME_PRESETS,
  type ColorTheme,
  type FontScale,
  type ThemeMode,
  type UserPreferences,
} from '../types/preferences';
import { LanguageSelector } from './LanguageSelector';
import { AvatarSelector } from './AvatarSelector';

interface SettingsViewProps {
  language: Language;
  authUser: AuthUser | null;
  wallet: CreditWallet | null;
  subscription?: SubscriptionSnapshot | null;
  userLocation: UserLocation | null;
  sessionCount: number;
  avatarGender: AvatarGender;
  avatarVisible: boolean;
  userPrefs: UserPreferences;
  memories?: MemoryItem[];
  onAddMemory?: (text: string) => void;
  onDeleteMemory?: (id: string) => void;
  onClearMemories?: () => void;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onSelectAvatarGender: (gender: AvatarGender) => void;
  onToggleAvatarVisible: (visible: boolean) => void;
  onLanguageChange: (lang: Language) => void;
  onOpenAuth: () => void;
  onOpenCredits: () => void;
  onOpenSubscription?: () => void;
  onOpenVoice: () => void;
  onOpenMusic: () => void;
  onClearLocation: () => void;
  onClearAllHistory: () => void;
  onNavigate: (view: ActiveView) => void;
}

export function SettingsView({
  language,
  authUser,
  wallet,
  subscription,
  userLocation,
  sessionCount,
  avatarGender,
  avatarVisible,
  userPrefs,
  memories = [],
  onAddMemory,
  onDeleteMemory,
  onClearMemories,
  onUpdatePrefs,
  onSelectAvatarGender,
  onToggleAvatarVisible,
  onLanguageChange,
  onOpenAuth,
  onOpenCredits,
  onOpenSubscription,
  onOpenVoice,
  onOpenMusic,
  onClearLocation,
  onClearAllHistory,
  onNavigate,
}: SettingsViewProps) {
  const isSw = language === 'sw';
  const [confirmClear, setConfirmClear] = useState(false);
  const [memoryDraft, setMemoryDraft] = useState('');

  const themeModes: Array<{ id: ThemeMode; label: string; icon: typeof Sun }> = [
    { id: 'light', label: isSw ? 'Mwanga' : 'Light', icon: Sun },
    { id: 'dark', label: isSw ? 'Giza' : 'Dark', icon: Moon },
    { id: 'system', label: isSw ? 'Mfumo' : 'System', icon: Monitor },
  ];

  const fontScales: Array<{ id: FontScale; label: string; sample: string }> = [
    { id: 'sm', label: isSw ? 'Ndogo' : 'Small', sample: 'Aa' },
    { id: 'md', label: isSw ? 'Wastani' : 'Medium', sample: 'Aa' },
    { id: 'lg', label: isSw ? 'Kubwa' : 'Large', sample: 'Aa' },
  ];

  return (
    <div className="flex-1 overflow-y-auto an-canvas transition-colors">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-white/12 pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('chat')}
              aria-label={isSw ? 'Rudi kwenye chat' : 'Back to chat'}
              className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#16244E] hover:bg-slate-100 dark:hover:bg-white/10 text-slate-900 dark:text-white flex items-center justify-center shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white">
                {isSw ? 'Mipangilio' : 'Settings'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                {isSw
                  ? 'Badilisha mwonekano, rangi, maandishi, lugha, avatar, na akaunti yako.'
                  : 'Personalize appearance, color themes, accessibility, language, avatar, and account.'}
              </p>
            </div>
          </div>
        </div>

        {/* Appearance: Light / Dark / System + Color Themes */}
        <section className="rounded-2xl bg-white dark:bg-[#16244E] border border-slate-200 dark:border-white/12 p-5 space-y-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Palette className="w-5 h-5 text-[#8B5CF6] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                  {isSw ? 'Mwonekano (Light / Dark)' : 'Appearance'}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  {isSw
                    ? 'Chagua hali ya mwanga, giza, au fuata mpangilio wa simu yako.'
                    : 'Choose light mode, dark mode, or match your device setting.'}
                </p>
              </div>
            </div>

            <div className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-[#0B1430] border border-slate-200 dark:border-white/12 p-1 shrink-0">
              {themeModes.map((mode) => {
                const Icon = mode.icon;
                const active = userPrefs.themeMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onUpdatePrefs({ themeMode: mode.id })}
                    aria-pressed={active}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      active
                        ? 'alphanova-gradient text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{mode.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-white/10 space-y-3">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              {isSw ? 'Chagua Mandhari ya Rangi' : 'Color Theme'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {THEME_PRESETS.map((preset) => {
                const active = userPrefs.colorTheme === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onUpdatePrefs({ colorTheme: preset.id as ColorTheme })}
                    aria-pressed={active}
                    className={`p-3.5 rounded-xl border text-left transition-all flex items-center justify-between gap-3 ${
                      active
                        ? 'border-[#3978F6] bg-[#3978F6]/8 dark:bg-[#3978F6]/15 ring-1 ring-[#3978F6]/40'
                        : 'border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1430]/70 hover:border-slate-300 dark:hover:border-white/25'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-semibold text-slate-950 dark:text-white truncate">
                        {preset.label[language]}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {preset.description[language]}
                      </p>
                      <div className="flex items-center gap-1.5 pt-1" aria-hidden="true">
                        {preset.swatches.map((hex) => (
                          <span
                            key={hex}
                            className="w-4 h-4 rounded-full border border-black/10 dark:border-white/20"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-[#19BFA5] text-white'
                          : 'border border-slate-300 dark:border-white/20'
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Font & Accessibility */}
        <section className="rounded-2xl bg-white dark:bg-[#16244E] border border-slate-200 dark:border-white/12 p-5 space-y-4 shadow-xs">
          <div className="flex items-start gap-3">
            <Accessibility className="w-5 h-5 text-[#19BFA5] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                {isSw ? 'Maandishi na Ufikivu' : 'Font & Accessibility'}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {isSw
                  ? 'Rekebisha ukubwa wa maandishi, utofautishaji, na mwendo wa michoro.'
                  : 'Adjust text size, contrast, and motion comfort for easier reading.'}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
              {isSw ? 'Ukubwa wa Maandishi' : 'Text Size'}
            </span>
            <div className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-[#0B1430] border border-slate-200 dark:border-white/12 p-1">
              {fontScales.map((scale) => {
                const active = userPrefs.fontScale === scale.id;
                return (
                  <button
                    key={scale.id}
                    type="button"
                    onClick={() => onUpdatePrefs({ fontScale: scale.id })}
                    aria-pressed={active}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      active
                        ? 'bg-[#101B3D] text-white dark:bg-white dark:text-[#101B3D]'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    <span
                      className={
                        scale.id === 'sm'
                          ? 'text-[11px]'
                          : scale.id === 'lg'
                          ? 'text-[15px]'
                          : 'text-[13px]'
                      }
                    >
                      {scale.sample}
                    </span>
                    <span>{scale.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={() => onUpdatePrefs({ highContrast: !userPrefs.highContrast })}
              aria-pressed={userPrefs.highContrast}
              className={`min-h-[46px] px-4 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors ${
                userPrefs.highContrast
                  ? 'border-[#3978F6] bg-[#3978F6]/10 dark:bg-[#3978F6]/20'
                  : 'border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1430]/60'
              }`}
            >
              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                {isSw ? 'Utofautishaji Mkubwa' : 'High Contrast'}
              </span>
              <span
                className={`text-[11px] font-semibold ${
                  userPrefs.highContrast
                    ? 'text-[#059669] dark:text-[#19BFA5]'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {userPrefs.highContrast ? (isSw ? 'Washa' : 'On') : isSw ? 'Zima' : 'Off'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onUpdatePrefs({ reducedMotion: !userPrefs.reducedMotion })}
              aria-pressed={userPrefs.reducedMotion}
              className={`min-h-[46px] px-4 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors ${
                userPrefs.reducedMotion
                  ? 'border-[#3978F6] bg-[#3978F6]/10 dark:bg-[#3978F6]/20'
                  : 'border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1430]/60'
              }`}
            >
              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                {isSw ? 'Punguza Mwendo' : 'Reduce Motion'}
              </span>
              <span
                className={`text-[11px] font-semibold ${
                  userPrefs.reducedMotion
                    ? 'text-[#059669] dark:text-[#19BFA5]'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {userPrefs.reducedMotion ? (isSw ? 'Washa' : 'On') : isSw ? 'Zima' : 'Off'}
              </span>
            </button>
          </div>
        </section>

        {/* Language */}
        <section className="rounded-2xl bg-white dark:bg-[#16244E] border border-slate-200 dark:border-white/12 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-start gap-3">
            <Globe className="w-5 h-5 text-[#3978F6] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                {isSw ? 'Lugha ya Programu' : 'Interface Language'}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {isSw
                  ? 'Badili kati ya Kiswahili na Kiingereza wakati wowote.'
                  : 'Switch between English and Kiswahili anytime.'}
              </p>
            </div>
          </div>
          <LanguageSelector language={language} onChange={onLanguageChange} compact />
        </section>

        {/* Choose Your AI Avatar */}
        <AvatarSelector
          language={language}
          selectedGender={avatarGender}
          avatarVisible={avatarVisible}
          onSelectGender={onSelectAvatarGender}
          onToggleVisible={onToggleAvatarVisible}
        />

        {/* Custom Instructions & Default Mode */}
        <section className="rounded-2xl bg-white dark:bg-[#16244E] border border-slate-200 dark:border-white/12 p-5 space-y-4 shadow-xs">
          <div className="flex items-start gap-3">
            <SlidersHorizontal className="w-5 h-5 text-[#3978F6] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                {isSw ? 'Maelekezo Maalum (Custom Instructions)' : 'Custom Instructions'}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {isSw
                  ? 'Mweleze ALPHANOVA AI kukuhusu na jinsi unavyotaka akujibu kwenye kila mazungumzo.'
                  : 'Tell ALPHANOVA AI about yourself and how you prefer responses to be formatted.'}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {isSw
                  ? 'Unataka ALPHANOVA AI ajue nini kukuhusu?'
                  : 'What would you like ALPHANOVA AI to know about you?'}
              </span>
              <textarea
                rows={2}
                maxLength={1200}
                value={userPrefs.customAbout}
                onChange={(e) => onUpdatePrefs({ customAbout: e.target.value })}
                placeholder={
                  isSw
                    ? 'Mf: Mimi ni mjasiriamali Dar es Salaam, ninafanya biashara ya nguo...'
                    : 'e.g. I am a software developer & entrepreneur based in Tanzania...'
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B1430] border border-slate-200 dark:border-white/12 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#3978F6] resize-y"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {isSw
                  ? 'Unataka ALPHANOVA AI akujibu vipi?'
                  : 'How would you like ALPHANOVA AI to respond?'}
              </span>
              <textarea
                rows={2}
                maxLength={1200}
                value={userPrefs.customResponseStyle}
                onChange={(e) => onUpdatePrefs({ customResponseStyle: e.target.value })}
                placeholder={
                  isSw
                    ? 'Mf: Jibu kwa ufupi, tumia pointi na mifano ya vitendo, lugha ya kirafiki...'
                    : 'e.g. Be concise, use bullet points and tables, give actionable steps...'
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B1430] border border-slate-200 dark:border-white/12 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#3978F6] resize-y"
              />
            </label>

            <div className="space-y-1.5 pt-1">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                {isSw ? 'Hali ya Kawaida ya Chat' : 'Default Chat Mode'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'fast', label: isSw ? 'Haraka' : 'Fast' },
                    { id: 'reasoning', label: isSw ? 'Fikra Kina' : 'Reasoning' },
                    { id: 'search', label: isSw ? 'Tafuta Wavuti' : 'Web Search' },
                    { id: 'research', label: isSw ? 'Utafiti Kina' : 'Deep Research' },
                    { id: 'canvas', label: 'Canvas' },
                  ] as Array<{ id: ChatMode; label: string }>
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onUpdatePrefs({ defaultChatMode: mode.id })}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold border transition-colors ${
                      userPrefs.defaultChatMode === mode.id
                        ? 'bg-[#3978F6] text-white border-[#3978F6]'
                        : 'bg-slate-50 dark:bg-[#0B1430] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/12'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Saved Memory */}
        <section className="rounded-2xl bg-white dark:bg-[#16244E] border border-slate-200 dark:border-white/12 p-5 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Brain className="w-5 h-5 text-[#8B5CF6] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                  {isSw ? 'Kumbukumbu (Memory)' : 'Saved Memory'}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  {isSw
                    ? 'Hifadhi mambo muhimu ili ALPHANOVA AI ayakumbuke kwenye mazungumzo yajayo.'
                    : 'Save facts and preferences for ALPHANOVA AI to remember across chats.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onUpdatePrefs({ memoryEnabled: !userPrefs.memoryEnabled })}
              aria-pressed={userPrefs.memoryEnabled}
              className={`min-h-[34px] px-3.5 rounded-lg text-xs font-semibold border shrink-0 ${
                userPrefs.memoryEnabled
                  ? 'bg-[#19BFA5]/15 border-[#19BFA5]/50 text-[#047857] dark:text-[#5EEAD4]'
                  : 'bg-slate-100 dark:bg-[#0B1430] border-slate-300 dark:border-white/15 text-slate-600 dark:text-slate-300'
              }`}
            >
              {userPrefs.memoryEnabled ? (isSw ? 'IMEWASHWA' : 'ON') : isSw ? 'IMEZIMWA' : 'OFF'}
            </button>
          </div>

          {onAddMemory && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleaned = memoryDraft.trim();
                if (!cleaned) return;
                onAddMemory(cleaned);
                setMemoryDraft('');
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                maxLength={240}
                value={memoryDraft}
                onChange={(e) => setMemoryDraft(e.target.value)}
                placeholder={
                  isSw
                    ? 'Ongeza kumbukumbu (mf. Napenda majibu mafupi)...'
                    : 'Add a memory (e.g. I prefer TypeScript and concise answers)...'
                }
                className="flex-1 min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B1430] border border-slate-200 dark:border-white/12 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#8B5CF6]"
              />
              <button
                type="submit"
                disabled={!memoryDraft.trim()}
                className="min-h-[40px] px-3.5 rounded-xl alphanova-gradient text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isSw ? 'Hifadhi' : 'Save'}</span>
              </button>
            </form>
          )}

          {memories.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isSw ? 'Hakuna kumbukumbu zilizohifadhiwa bado.' : 'No saved memories yet.'}
            </p>
          ) : (
            <div className="space-y-2">
              {memories.map((mem) => (
                <div
                  key={mem.id}
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B1430] border border-slate-200 dark:border-white/10 flex items-center justify-between gap-2 text-xs text-slate-800 dark:text-slate-200"
                >
                  <span className="leading-relaxed">{mem.content}</span>
                  {onDeleteMemory && (
                    <button
                      type="button"
                      onClick={() => onDeleteMemory(mem.id)}
                      aria-label={isSw ? 'Futa kumbukumbu' : 'Delete memory'}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {onClearMemories && memories.length > 1 && (
                <button
                  type="button"
                  onClick={onClearMemories}
                  className="text-xs font-semibold text-red-600 dark:text-red-300 hover:underline pt-1"
                >
                  {isSw ? 'Futa kumbukumbu zote' : 'Clear all memories'}
                </button>
              )}
            </div>
          )}
        </section>

        {/* Account & Credits */}
        <section className="rounded-2xl bg-white dark:bg-[#16244E] border border-slate-200 dark:border-white/12 p-5 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <User className="w-5 h-5 text-[#8B5CF6] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                  {authUser ? authUser.fullName : isSw ? 'Akaunti ya Mtumiaji' : 'Profile & Account'}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  {authUser
                    ? authUser.email
                    : isSw
                    ? 'Ingia ili kuhifadhi na kufikia akaunti yako.'
                    : 'Sign in to access your profile and account settings.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="min-h-[40px] px-4 rounded-xl alphanova-gradient text-white text-xs font-semibold hover:opacity-95 whitespace-nowrap shrink-0"
            >
              {authUser ? (isSw ? 'Dhibiti Akaunti' : 'Manage Account') : isSw ? 'Ingia' : 'Login'}
            </button>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Crown className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                    {isSw ? 'Kifurushi & Malipo (Subscription)' : 'Subscription Plan'}
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      subscription?.plan === 'premium' && subscription.isActive
                        ? 'bg-amber-400/20 border border-amber-400/50 text-amber-700 dark:text-amber-200'
                        : 'bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {subscription?.plan === 'premium' && subscription.isActive ? 'PREMIUM' : 'FREE'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  {subscription?.isFounder
                    ? isSw
                      ? 'Founder — Ufikiaji wa Premium umewashwa.'
                      : 'Founder — Full Premium access enabled.'
                    : subscription?.status === 'active' && subscription.expiresAt
                    ? isSw
                      ? `Inatumika hadi ${new Date(subscription.expiresAt).toLocaleDateString('sw-TZ', { year: 'numeric', month: 'short', day: 'numeric' })} · Ujumbe ${subscription.dailyMessagesUsedToday}/${subscription.dailyMessagesLimit} · Picha ${subscription.dailyImagesUsedToday}/${subscription.dailyImagesLimit}`
                      : `Active until ${new Date(subscription.expiresAt).toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: 'numeric' })} · Messages ${subscription.dailyMessagesUsedToday}/${subscription.dailyMessagesLimit} · Images ${subscription.dailyImagesUsedToday}/${subscription.dailyImagesLimit}`
                    : subscription?.status === 'pending'
                    ? isSw
                      ? 'Hali: Inasubiri uthibitisho wa malipo ya HaloPesa (TZS 5,000/mwezi).'
                      : 'Status: Pending HaloPesa payment verification (TZS 5,000/month).'
                    : subscription?.status === 'expired'
                    ? isSw
                      ? 'Hali: Kifurushi kimeisha muda — panda tena kwa TZS 5,000/mwezi.'
                      : 'Status: Expired — renew Premium for TZS 5,000/month.'
                    : isSw
                    ? `Free Plan: ujumbe ${subscription?.dailyMessagesLimit ?? 25}/siku, picha ${subscription?.dailyImagesLimit ?? 3}/siku · Historia: ${subscription?.paymentHistory?.length ?? 0}`
                    : `Free Plan: ${subscription?.dailyMessagesLimit ?? 25} msgs/day, ${subscription?.dailyImagesLimit ?? 3} images/day · Payments: ${subscription?.paymentHistory?.length ?? 0}`}
                </p>
              </div>
            </div>
            {onOpenSubscription && (
              <button
                type="button"
                onClick={onOpenSubscription}
                className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-[#101B3D] hover:opacity-95 text-xs font-bold whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5"
              >
                <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {subscription?.plan === 'premium' && subscription.isActive
                    ? isSw
                      ? 'Dhibiti & Historia'
                      : 'Manage & History'
                    : isSw
                    ? 'Panda Premium'
                    : 'Upgrade to Premium'}
                </span>
              </button>
            )}
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Coins className="w-5 h-5 text-[#19BFA5] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                  {isSw ? 'Credits za Kuhariri Picha' : 'Image Editing Credits'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
                  {wallet
                    ? isSw
                      ? `Jumla inayopatikana: ${wallet.totalAvailable} (Bure leo: ${wallet.freeRemainingToday})`
                      : `Available balance: ${wallet.totalAvailable} (Free today: ${wallet.freeRemainingToday})`
                    : isSw
                    ? 'Unapata matumizi 3 ya bure kila siku.'
                    : 'Includes 3 free edits daily.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenCredits}
              className="min-h-[40px] px-4 rounded-xl border border-[#19BFA5]/50 bg-[#19BFA5]/12 text-[#047857] dark:text-white hover:bg-[#19BFA5]/22 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              {isSw ? 'Angalia / Nunua Credits' : 'View / Buy Credits'}
            </button>
          </div>
        </section>

        {/* Location Privacy */}
        <section className="rounded-2xl bg-white dark:bg-[#16244E] border border-slate-200 dark:border-white/12 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start gap-3">
            <MapPin className="w-5 h-5 text-[#19BFA5] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                {isSw ? 'Eneo la Sasa' : 'Active Location'}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {userLocation
                  ? userLocation.label
                  : isSw
                  ? 'Hakuna eneo lililoshirikiwa. Eneo linabaki kwenye kipindi hiki pekee.'
                  : 'No location shared. Location stays in session memory only.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('location')}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-white/20 bg-slate-50 dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold text-slate-900 dark:text-white"
            >
              {isSw ? 'Fungua Ramani' : 'Open Map'}
            </button>
            {userLocation && (
              <button
                type="button"
                onClick={onClearLocation}
                className="min-h-[40px] px-3.5 rounded-xl border border-red-400/50 text-red-600 dark:text-red-200 hover:bg-red-50 dark:hover:bg-red-500/20 text-xs font-semibold"
              >
                {isSw ? 'Futa' : 'Clear'}
              </button>
            )}
          </div>
        </section>

        {/* Voice & Music Shortcuts */}
        <section className="rounded-2xl bg-white dark:bg-[#16244E] border border-slate-200 dark:border-white/12 p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 shadow-xs">
          <button
            type="button"
            onClick={onOpenVoice}
            className="min-h-[48px] px-4 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#101B3D] hover:border-[#3978F6] text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2.5 transition-colors"
          >
            <Mic className="w-4 h-4 text-[#3978F6]" aria-hidden="true" />
            <span>{isSw ? 'Hali ya Sauti' : 'Voice Mode'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenMusic}
            className="min-h-[48px] px-4 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#101B3D] hover:border-[#8B5CF6] text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2.5 transition-colors"
          >
            <Music className="w-4 h-4 text-[#8B5CF6]" aria-hidden="true" />
            <span>{isSw ? 'Studio ya Muziki' : 'Music Studio'}</span>
          </button>
        </section>

        {/* Local Chat History & Privacy */}
        <section className="rounded-2xl bg-white dark:bg-[#16244E] border border-slate-200 dark:border-white/12 p-5 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Trash2 className="w-5 h-5 text-red-500 dark:text-red-300 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                  {isSw ? 'Historia ya Mazungumzo' : 'Chat History'}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
                  {isSw
                    ? `Mazungumzo ${sessionCount} yamehifadhiwa kwenye kivinjari hiki.`
                    : `${sessionCount} conversation(s) saved locally in this browser.`}
                </p>
              </div>
            </div>
            {sessionCount > 0 &&
              (confirmClear ? (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onClearAllHistory();
                      setConfirmClear(false);
                    }}
                    className="min-h-[38px] px-3 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
                  >
                    {isSw ? 'Thibitisha Futa' : 'Confirm Clear'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-white/20 text-slate-700 dark:text-slate-200 text-xs font-medium"
                  >
                    {isSw ? 'Ghairi' : 'Cancel'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="min-h-[38px] px-3.5 rounded-xl border border-red-400/50 text-red-600 dark:text-red-200 hover:bg-red-50 dark:hover:bg-red-500/20 text-xs font-semibold shrink-0"
                >
                  {isSw ? 'Futa Historia Yote' : 'Clear All History'}
                </button>
              ))}
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
              <ShieldCheck className="w-4 h-4 text-[#19BFA5] shrink-0" aria-hidden="true" />
              <span>{isSw ? 'Sera ya Faragha na Usalama' : 'Privacy Policy & Security'}</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('privacy')}
              className="text-xs font-semibold text-[#2563EB] dark:text-[#3978F6] hover:underline whitespace-nowrap"
            >
              {isSw ? 'Soma Sera' : 'View Policy'}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
