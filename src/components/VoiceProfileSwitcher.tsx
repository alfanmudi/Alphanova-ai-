import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Globe2, Loader2 } from 'lucide-react';
import type { Language } from '../types/chat';
import {
  VOICE_PROFILE_LIST,
  VOICE_PROFILES,
  type VoiceProfileId,
} from '../utils/cesiCapabilities';

interface VoiceProfileSwitcherProps {
  language: Language;
  value: VoiceProfileId;
  onChange: (profile: VoiceProfileId) => void;
  compact?: boolean;
}

export function VoiceProfileSwitcher({
  language,
  value,
  onChange,
  compact = false,
}: VoiceProfileSwitcherProps) {
  const isSw = language === 'sw';
  const [updatingTo, setUpdatingTo] = useState<VoiceProfileId | null>(null);
  const [progress, setProgress] = useState(0);
  const [confirmed, setConfirmed] = useState<VoiceProfileId | null>(null);
  const timerRef = useRef<number | null>(null);
  const hideRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      if (hideRef.current !== null) window.clearTimeout(hideRef.current);
    };
  }, []);

  const handleSelect = (next: VoiceProfileId) => {
    if (next === value && !updatingTo) return;
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    if (hideRef.current !== null) window.clearTimeout(hideRef.current);

    setUpdatingTo(next);
    setConfirmed(null);
    setProgress(12);
    onChange(next);

    let pct = 12;
    timerRef.current = window.setInterval(() => {
      pct = Math.min(100, pct + 22);
      setProgress(pct);
      if (pct >= 100) {
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setUpdatingTo(null);
        setConfirmed(next);
        hideRef.current = window.setTimeout(() => {
          setConfirmed(null);
        }, 2600);
      }
    }, 110);
  };

  const activeMeta = updatingTo
    ? VOICE_PROFILES[updatingTo]
    : confirmed
    ? VOICE_PROFILES[confirmed]
    : null;

  const statusStepText = !updatingTo
    ? ''
    : progress < 45
    ? isSw
      ? 'Inapakia lafudhi ya sauti...'
      : 'Loading voice profile...'
    : progress < 80
    ? isSw
      ? 'Inarekebisha matamshi...'
      : 'Adjusting pronunciation...'
    : isSw
    ? 'Inaboresha mdundo wa mazungumzo...'
    : 'Optimising conversational rhythm...';

  return (
    <div className="relative flex flex-col items-center gap-2 w-full max-w-lg shrink-0 z-30">
      <div
        role="group"
        aria-label={isSw ? 'Chagua lafudhi ya sauti' : 'Choose voice accent profile'}
        className={`flex flex-wrap items-center justify-center gap-1.5 ${compact ? '' : 'px-2'}`}
      >
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 mr-0.5">
          <Globe2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isSw ? 'Lafudhi:' : 'Accent:'}</span>
        </span>
        {VOICE_PROFILE_LIST.map((profile) => {
          const active = value === profile.id;
          return (
            <button
              key={profile.id}
              type="button"
              onClick={() => handleSelect(profile.id)}
              aria-pressed={active}
              title={isSw ? profile.descriptionSw : profile.descriptionEn}
              className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#19BFA5]/20 border-[#19BFA5] text-[#7FF3DF]'
                  : 'bg-[#0B1430]/75 border-white/15 text-slate-300 hover:text-white hover:bg-white/10'
              }`}
            >
              {isSw ? profile.labelSw : profile.labelEn}
            </button>
          );
        })}
      </div>

      {/* Live 0% -> 100% update card matching natural voice switch feedback */}
      {updatingTo && activeMeta && (
        <div
          role="status"
          className={`${
            compact ? 'absolute -top-24 left-1/2 -translate-x-1/2 z-40' : ''
          } w-full max-w-xs rounded-xl bg-[#0B1430]/95 backdrop-blur-md border border-[#19BFA5]/55 px-3.5 py-2.5 space-y-1.5 shadow-2xl`}
        >
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-slate-100 font-semibold truncate">
              <Loader2 className="w-3.5 h-3.5 text-[#19BFA5] animate-spin shrink-0" aria-hidden="true" />
              <span className="truncate">{statusStepText}</span>
            </span>
            <span className="font-mono text-[#7FF3DF] tabular-nums shrink-0">{progress}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#19BFA5] to-[#3978F6] transition-all duration-100"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {!updatingTo && confirmed && activeMeta && (
        <div
          role="status"
          className={`${
            compact ? 'absolute -top-20 left-1/2 -translate-x-1/2 z-40 whitespace-nowrap' : ''
          } inline-flex items-center gap-1.5 rounded-full bg-emerald-950/95 border border-emerald-400/55 px-3 py-1 text-[11px] font-semibold text-emerald-200 shadow-2xl`}
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
          <span>{isSw ? activeMeta.badgeSw : activeMeta.badgeEn}</span>
        </div>
      )}
    </div>
  );
}
