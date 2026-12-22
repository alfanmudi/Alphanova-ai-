import { Check, Eye, EyeOff, UserRound } from 'lucide-react';
import {
  AVATAR_PROFILES,
  type AvatarGender,
} from '../types/avatar';
import type { Language } from '../types/chat';
import { HumanAvatar } from './HumanAvatar';

interface AvatarSelectorProps {
  language: Language;
  selectedGender: AvatarGender;
  avatarVisible: boolean;
  onSelectGender: (gender: AvatarGender) => void;
  onToggleVisible: (visible: boolean) => void;
  compact?: boolean;
}

export function AvatarSelector({
  language,
  selectedGender,
  avatarVisible,
  onSelectGender,
  onToggleVisible,
  compact = false,
}: AvatarSelectorProps) {
  const isSw = language === 'sw';
  const options: AvatarGender[] = ['female', 'male'];

  return (
    <section
      aria-labelledby="choose-avatar-heading"
      className={
        compact
          ? 'space-y-3'
          : 'rounded-2xl bg-white dark:bg-[#16244E] border border-slate-200 dark:border-white/12 p-5 space-y-4 shadow-xs'
      }
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <UserRound className="w-5 h-5 text-[#8B5CF6] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h2
              id="choose-avatar-heading"
              className="font-display text-sm sm:text-base font-semibold text-slate-950 dark:text-white"
            >
              {isSw ? 'Chagua Avatar Yako ya AI' : 'Choose Your AI Avatar'}
            </h2>
            {!compact && (
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                {isSw
                  ? 'Chagua mwonekano wa Kike au Kiume. Avatar zote mbili zinatumia akili na seva ileile ya ALPHANOVA AI.'
                  : 'Select Female or Male appearance. Both avatars share the exact same ALPHANOVA AI intelligence and backend.'}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onToggleVisible(!avatarVisible)}
          aria-pressed={avatarVisible}
          className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
            avatarVisible
              ? 'border-[#19BFA5]/50 bg-[#19BFA5]/12 text-[#047857] dark:text-white hover:bg-[#19BFA5]/22'
              : 'border-slate-300 dark:border-white/20 bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10'
          }`}
        >
          {avatarVisible ? (
            <>
              <Eye className="w-3.5 h-3.5 text-[#19BFA5]" aria-hidden="true" />
              <span>{isSw ? 'Onyesha Avatar' : 'Avatar Visible'}</span>
            </>
          ) : (
            <>
              <EyeOff className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              <span>{isSw ? 'Avatar Imefichwa' : 'Avatar Hidden'}</span>
            </>
          )}
        </button>
      </div>

      {/* Female & Male Live Preview Cards */}
      <div className={`grid gap-3 ${compact ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`}>
        {options.map((gender) => {
          const profile = AVATAR_PROFILES[gender];
          const isSelected = selectedGender === gender;

          return (
            <button
              key={gender}
              type="button"
              onClick={() => onSelectGender(gender)}
              aria-pressed={isSelected}
              className={`group relative rounded-2xl border p-3.5 text-left transition-all focus-visible:outline-2 focus-visible:outline-[#8B5CF6] ${
                isSelected
                  ? 'border-[#8B5CF6] bg-[#8B5CF6]/10 dark:bg-[#8B5CF6]/18 shadow-[0_0_24px_rgba(139,92,246,0.18)]'
                  : 'border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#101B3D] hover:border-[#3978F6]/60 hover:bg-slate-100 dark:hover:bg-[#13214A]'
              }`}
            >
              <div className="flex items-center gap-3.5">
                <HumanAvatar
                  gender={gender}
                  mode="idle"
                  size={compact ? 'md' : 'lg'}
                  showRing={false}
                  label={profile.label[language]}
                />

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm sm:text-base font-bold text-slate-950 dark:text-white truncate">
                      {profile.shortLabel[language]}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        isSelected
                          ? 'bg-[#19BFA5] text-white dark:text-[#071024]'
                          : 'border border-slate-300 dark:border-white/25 bg-white/50 dark:bg-white/5 text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                  </div>

                  {!compact && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {profile.description[language]}
                    </p>
                  )}

                  <p className="text-[11px] font-medium text-[#059669] dark:text-[#19BFA5]">
                    {isSelected
                      ? isSw
                        ? 'Imechaguliwa sasa'
                        : 'Active avatar'
                      : isSw
                      ? 'Gusa kuchagua'
                      : 'Tap to select'}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
