import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Hand,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  RotateCcw,
  Volume2,
  X,
} from 'lucide-react';
import type { Language } from '../types/chat';
import {
  AVATAR_PROFILES,
  detectAvatarExpressionCommand,
  type AvatarExpressionCommand,
  type AvatarGender,
} from '../types/avatar';
import { TRANSLATIONS } from '../i18n/translations';
import {
  useLiveVoice,
  type VoiceName,
  type VoiceTranscriptEntry,
} from '../hooks/useLiveVoice';
import { BrandMark } from './BrandMark';
import { LanguageSelector } from './LanguageSelector';
import { HumanAvatar, type HumanAvatarMode } from './HumanAvatar';
import { VoiceProfileSwitcher } from './VoiceProfileSwitcher';

interface LiveVoiceModalProps {
  open: boolean;
  language: Language;
  authToken?: string | null;
  autoStart?: boolean;
  conversationContext?: string;
  avatarGender: AvatarGender;
  avatarVisible: boolean;
  onSelectAvatarGender: (gender: AvatarGender) => void;
  onToggleAvatarVisible: (visible: boolean) => void;
  onOpenFullScreen?: () => void;
  onLanguageChange: (lang: Language) => void;
  onSaveTranscript: (entries: VoiceTranscriptEntry[]) => void;
  onClose: () => void;
}

const VOICE_OPTIONS: VoiceName[] = ['Zephyr', 'Kore', 'Puck', 'Charon', 'Fenrir'];

function getHaloScaleClass(level: number, active: boolean): string {
  if (!active || level < 0.06) return 'scale-100 opacity-35';
  if (level < 0.22) return 'scale-105 opacity-55';
  if (level < 0.45) return 'scale-110 opacity-75';
  if (level < 0.7) return 'scale-125 opacity-90';
  return 'scale-135 opacity-100';
}

export function LiveVoiceModal({
  open,
  language,
  authToken = null,
  autoStart = false,
  conversationContext,
  avatarGender,
  avatarVisible,
  onSelectAvatarGender,
  onToggleAvatarVisible,
  onOpenFullScreen,
  onLanguageChange,
  onSaveTranscript,
  onClose,
}: LiveVoiceModalProps) {
  const t = TRANSLATIONS[language].voice;
  const isSw = language === 'sw';
  const defaultVoiceForAvatar = AVATAR_PROFILES[avatarGender].defaultVoice;
  const {
    status,
    isMuted,
    voice,
    voiceProfile,
    error,
    audioLevel,
    lipSyncFrame,
    transcript,
    liveUserDraft,
    liveAssistantDraft,
    start,
    stop,
    toggleMute,
    interrupt,
    switchLanguage,
    setVoice,
    setVoiceProfile,
  } = useLiveVoice(language, conversationContext, authToken, defaultVoiceForAvatar);

  const hasAutoStartedRef = useRef(false);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const [expressionCmd, setExpressionCmd] = useState<AvatarExpressionCommand | null>(null);
  const [expressionSeq, setExpressionSeq] = useState(0);
  const lastCmdRef = useRef('');

  useEffect(() => {
    if (!open || !liveUserDraft.trim()) return;
    const cmd = detectAvatarExpressionCommand(liveUserDraft);
    const sig = `${cmd}:${liveUserDraft.trim().slice(0, 48)}`;
    if (cmd && sig !== lastCmdRef.current) {
      lastCmdRef.current = sig;
      setExpressionCmd(cmd);
      setExpressionSeq((s) => s + 1);
    }
  }, [liveUserDraft, open]);

  useEffect(() => {
    if (open && autoStart && !hasAutoStartedRef.current && status === 'idle') {
      hasAutoStartedRef.current = true;
      void start(defaultVoiceForAvatar);
    }
    if (!open) {
      hasAutoStartedRef.current = false;
      if (status !== 'idle') {
        stop();
      }
    }
  }, [open, autoStart, start, stop, status, defaultVoiceForAvatar]);

  // Keep matched voice in sync when user switches avatar before starting a session
  useEffect(() => {
    if (status === 'idle' || status === 'error') {
      setVoice(defaultVoiceForAvatar);
    }
  }, [defaultVoiceForAvatar, setVoice, status]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript.length, liveUserDraft, liveAssistantDraft]);

  if (!open) return null;

  const isSessionActive =
    status === 'connecting' || status === 'listening' || status === 'speaking';

  const handleLanguageSwitch = (nextLang: Language) => {
    onLanguageChange(nextLang);
    switchLanguage(nextLang);
  };

  const handleCloseAndSave = () => {
    const entries = [...transcript];
    if (liveUserDraft.trim()) {
      entries.push({
        id: `vt_u_${Date.now()}`,
        role: 'user',
        text: liveUserDraft.trim(),
        createdAt: Date.now(),
      });
    }
    if (liveAssistantDraft.trim()) {
      entries.push({
        id: `vt_a_${Date.now()}`,
        role: 'assistant',
        text: liveAssistantDraft.trim(),
        createdAt: Date.now(),
      });
    }
    stop();
    if (entries.length > 0) {
      onSaveTranscript(entries);
    }
    onClose();
  };

  const handleEndSession = () => {
    const entries = [...transcript];
    if (liveUserDraft.trim()) {
      entries.push({
        id: `vt_u_${Date.now()}`,
        role: 'user',
        text: liveUserDraft.trim(),
        createdAt: Date.now(),
      });
    }
    if (liveAssistantDraft.trim()) {
      entries.push({
        id: `vt_a_${Date.now()}`,
        role: 'assistant',
        text: liveAssistantDraft.trim(),
        createdAt: Date.now(),
      });
    }
    stop();
    if (entries.length > 0) {
      onSaveTranscript(entries);
    }
    onClose();
  };

  const statusText =
    status === 'connecting'
      ? t.statusConnecting
      : status === 'speaking'
      ? t.statusSpeaking
      : status === 'listening'
      ? isMuted
        ? t.statusMuted
        : t.statusListening
      : status === 'error'
      ? t.statusError
      : t.statusIdle;

  const haloScale = getHaloScaleClass(
    audioLevel,
    (status === 'listening' && !isMuted) || status === 'speaking'
  );

  return (
    <div
      className="fixed inset-0 z-[80] bg-[#071024] text-white flex flex-col h-[100dvh]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-voice-modal-title"
    >
      {/* Top Bar */}
      <header className="px-4 sm:px-6 h-16 border-b border-white/12 bg-[#09142B] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <BrandMark size="sm" />
          <div className="min-w-0">
            <h2
              id="live-voice-modal-title"
              className="font-display text-sm sm:text-base font-bold text-white truncate"
            >
              {t.modalTitle}
            </h2>
            <p className="text-xs text-slate-300 truncate hidden sm:block">
              {t.modalSubtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden md:block">
            <LanguageSelector language={language} onChange={handleLanguageSwitch} compact />
          </div>

          {onOpenFullScreen && (
            <button
              type="button"
              onClick={() => {
                stop();
                onOpenFullScreen();
              }}
              aria-label={isSw ? 'Skrini kamili' : 'Full-screen avatar mode'}
              title={isSw ? 'Skrini kamili' : 'Full-screen avatar mode'}
              className="min-h-[40px] px-3 rounded-xl border border-[#8B5CF6]/50 bg-[#8B5CF6]/20 hover:bg-[#8B5CF6]/35 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{isSw ? 'Skrini Kamili' : 'Full Screen'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCloseAndSave}
            aria-label={t.close}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Center Stage */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Acoustic Orb Pane */}
        <div className="flex-1 flex flex-col items-center justify-center px-6 py-8 gap-6 min-h-[280px]">
          <div className="md:hidden">
            <LanguageSelector language={language} onChange={handleLanguageSwitch} compact />
          </div>

          {/* Stage: Live Voice-Synchronized Human Avatar OR Acoustic Orb */}
          {avatarVisible ? (
            <button
              type="button"
              onClick={() => {
                if (status === 'idle' || status === 'error') {
                  void start(defaultVoiceForAvatar);
                } else if (status === 'speaking') {
                  interrupt();
                } else if (status === 'listening') {
                  toggleMute();
                }
              }}
              aria-label={
                status === 'idle' || status === 'error'
                  ? t.startSession
                  : status === 'speaking'
                  ? t.interrupt
                  : isMuted
                  ? t.unmuteMic
                  : t.muteMic
              }
              className="group relative focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3978F6] rounded-3xl"
            >
              <HumanAvatar
                gender={avatarGender}
                mode={
                  (status === 'speaking'
                    ? 'speaking'
                    : status === 'connecting'
                    ? 'thinking'
                    : status === 'listening'
                    ? isMuted
                      ? 'muted'
                      : 'listening'
                    : 'idle') as HumanAvatarMode
                }
                lipSync={lipSyncFrame}
                micLevel={status === 'listening' && !isMuted ? audioLevel : 0}
                size="stage"
                expressionCommand={expressionCmd}
                expressionSeq={expressionSeq}
                label={AVATAR_PROFILES[avatarGender].label[language]}
              />

              {/* Compact state indicator badge anchored cleanly inside bottom edge */}
              <span
                className={`absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 backdrop-blur-md border shadow-lg whitespace-nowrap ${
                  status === 'speaking'
                    ? 'bg-[#3978F6]/90 border-white/30 text-white'
                    : status === 'listening' && !isMuted
                    ? 'bg-[#19BFA5]/90 border-white/30 text-[#071024]'
                    : status === 'connecting'
                    ? 'bg-[#8B5CF6]/90 border-white/30 text-white'
                    : status === 'error'
                    ? 'bg-red-900/90 border-red-400/50 text-red-100'
                    : 'bg-[#0B1430]/85 border-white/20 text-slate-100'
                }`}
              >
                {status === 'connecting' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : status === 'speaking' ? (
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                ) : status === 'listening' && isMuted ? (
                  <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
                ) : status === 'error' ? (
                  <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{statusText}</span>
              </span>
            </button>
          ) : (
            <div className="relative flex items-center justify-center w-52 h-52 sm:w-64 sm:h-64">
              <div
                aria-hidden="true"
                className={`absolute inset-0 rounded-full border border-white/15 bg-white/5 transition-all duration-150 ${haloScale}`}
              />
              <div
                aria-hidden="true"
                className={`absolute inset-5 rounded-full border transition-all duration-150 ${
                  status === 'speaking'
                    ? 'border-sky-300/60 bg-sky-300/12'
                    : status === 'listening' && !isMuted
                    ? 'border-white/40 bg-white/10'
                    : 'border-white/15 bg-white/5'
                } ${haloScale}`}
              />

              <button
                type="button"
                onClick={() => {
                  if (status === 'idle' || status === 'error') {
                    void start(defaultVoiceForAvatar);
                  } else if (status === 'speaking') {
                    interrupt();
                  } else if (status === 'listening') {
                    toggleMute();
                  }
                }}
                aria-label={
                  status === 'idle' || status === 'error'
                    ? t.startSession
                    : status === 'speaking'
                    ? t.interrupt
                    : isMuted
                    ? t.unmuteMic
                    : t.muteMic
                }
                className={`relative z-10 w-32 h-32 sm:w-36 sm:h-36 rounded-full flex items-center justify-center border shadow-2xl transition-all active:scale-95 ${
                  status === 'speaking'
                    ? 'bg-white text-[#071024] border-white shadow-sky-300/20'
                    : status === 'listening' && !isMuted
                    ? 'bg-[#10234A] text-white border-white/50 shadow-white/10'
                    : status === 'listening' && isMuted
                    ? 'bg-[#0D1A36] text-slate-400 border-white/20'
                    : status === 'connecting'
                    ? 'bg-[#0D1A36] text-sky-200 border-sky-300/35'
                    : status === 'error'
                    ? 'bg-red-950/80 text-red-200 border-red-400/50'
                    : 'bg-white text-[#071024] border-white hover:bg-slate-100'
                }`}
              >
                {status === 'connecting' ? (
                  <Loader2 className="w-10 h-10 animate-spin" aria-hidden="true" />
                ) : status === 'speaking' ? (
                  <Volume2 className="w-11 h-11" aria-hidden="true" />
                ) : status === 'listening' ? (
                  isMuted ? (
                    <MicOff className="w-10 h-10" aria-hidden="true" />
                  ) : (
                    <Mic className="w-11 h-11" aria-hidden="true" />
                  )
                ) : status === 'error' ? (
                  <AlertCircle className="w-10 h-10" aria-hidden="true" />
                ) : (
                  <Mic className="w-11 h-11" aria-hidden="true" />
                )}
              </button>
            </div>
          )}

          {/* Quick Avatar Appearance Switch & Hide/Show Control */}
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {(['female', 'male'] as AvatarGender[]).map((g) => {
              const active = avatarGender === g;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => onSelectAvatarGender(g)}
                  aria-pressed={active}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold border transition-colors ${
                    active
                      ? 'bg-[#8B5CF6]/25 border-[#8B5CF6] text-white'
                      : 'bg-[#0D1A36] border-white/15 text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {AVATAR_PROFILES[g].shortLabel[language]}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onToggleAvatarVisible(!avatarVisible)}
              aria-pressed={avatarVisible}
              className="min-h-[34px] px-3 rounded-lg text-xs font-medium border border-white/15 bg-[#0D1A36] text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5 transition-colors"
            >
              {avatarVisible ? (
                <>
                  <EyeOff className="w-3.5 h-3.5 text-slate-300" aria-hidden="true" />
                  <span>{isSw ? 'Ficha Avatar' : 'Hide Avatar'}</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5 text-[#19BFA5]" aria-hidden="true" />
                  <span>{isSw ? 'Onyesha Avatar' : 'Show Avatar'}</span>
                </>
              )}
            </button>
          </div>

          {/* Tanzanian Kiswahili / Sanifu / English Voice Profile Switcher */}
          <VoiceProfileSwitcher
            language={language}
            value={voiceProfile}
            onChange={setVoiceProfile}
          />

          <div className="text-center space-y-1.5 max-w-md">
            {!avatarVisible && (
              <p className="font-display text-lg sm:text-xl font-semibold text-white">
                {statusText}
              </p>
            )}
            {!error && (
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {t.hint}
              </p>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="w-full max-w-md rounded-xl bg-red-950/75 border border-red-400/40 px-4 py-3 text-xs sm:text-sm text-red-100 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="leading-relaxed">{error}</p>
            </div>
          )}

          {/* Voice selector (when idle/before connecting) */}
          {!isSessionActive && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="text-xs font-medium text-slate-400 mr-1">{t.voiceLabel}:</span>
              {VOICE_OPTIONS.map((name) => {
                const selected = voice === name;
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setVoice(name)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-medium border transition-colors ${
                      selected
                        ? 'bg-white text-[#071024] border-white'
                        : 'bg-[#0D1A36] text-slate-200 border-white/15 hover:bg-white/10'
                    }`}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Live Spoken Transcript Panel */}
        <aside className="lg:w-[380px] shrink-0 border-t lg:border-t-0 lg:border-l border-white/12 bg-[#09142B] flex flex-col max-h-[36dvh] lg:max-h-none">
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wide text-slate-200">
              {language === 'sw' ? 'Maandishi ya Mazungumzo' : 'Live Transcript'}
            </span>
            <span className="text-xs font-mono text-slate-400 tabular-nums">
              {transcript.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {transcript.length === 0 && !liveUserDraft && !liveAssistantDraft ? (
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed text-center py-6">
                {t.transcriptEmpty}
              </p>
            ) : (
              <>
                {transcript.map((entry) => (
                  <div
                    key={entry.id}
                    className={`rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                      entry.role === 'user'
                        ? 'bg-white text-[#071024] ml-6'
                        : 'bg-[#0E1E3F] border border-white/10 text-slate-100 mr-6'
                    }`}
                  >
                    <p
                      className={`text-[11px] font-semibold mb-1 ${
                        entry.role === 'user' ? 'text-slate-600' : 'text-sky-300'
                      }`}
                    >
                      {entry.role === 'user' ? t.youSaid : t.aiSaid}
                    </p>
                    <p>{entry.text}</p>
                  </div>
                ))}

                {liveUserDraft && (
                  <div className="rounded-xl px-3.5 py-2.5 text-sm leading-relaxed bg-white/90 text-[#071024] ml-6">
                    <p className="text-[11px] font-semibold mb-1 text-slate-600">{t.youSaid}</p>
                    <p>{liveUserDraft}</p>
                  </div>
                )}

                {liveAssistantDraft && (
                  <div className="rounded-xl px-3.5 py-2.5 text-sm leading-relaxed bg-[#0E1E3F] border border-sky-300/30 text-white mr-6">
                    <p className="text-[11px] font-semibold mb-1 text-sky-300">{t.aiSaid}</p>
                    <p>{liveAssistantDraft}</p>
                  </div>
                )}
              </>
            )}
            <div ref={transcriptEndRef} />
          </div>
        </aside>
      </div>

      {/* Bottom Control Dock */}
      <footer className="px-4 sm:px-6 py-4 border-t border-white/12 bg-[#09142B] shrink-0">
        <div className="max-w-xl mx-auto flex flex-wrap items-center justify-center gap-3">
          {!isSessionActive ? (
            <button
              type="button"
              onClick={() => {
                void start();
              }}
              className="min-h-[48px] px-6 rounded-xl bg-white text-[#071024] hover:bg-slate-100 active:scale-[0.98] text-sm font-semibold inline-flex items-center gap-2 transition-all"
            >
              {status === 'error' ? (
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
              ) : (
                <PhoneCall className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{status === 'error' ? t.retry : t.startSession}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={toggleMute}
                className={`min-h-[48px] px-5 rounded-xl border text-sm font-medium inline-flex items-center gap-2 transition-colors ${
                  isMuted
                    ? 'bg-amber-950/70 border-amber-400/50 text-amber-100 hover:bg-amber-900/70'
                    : 'bg-[#0D1A36] border-white/20 text-white hover:bg-white/10'
                }`}
              >
                {isMuted ? (
                  <MicOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Mic className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{isMuted ? t.unmuteMic : t.muteMic}</span>
              </button>

              {status === 'speaking' && (
                <button
                  type="button"
                  onClick={interrupt}
                  className="min-h-[48px] px-5 rounded-xl border border-sky-300/40 bg-sky-950/70 text-sky-100 hover:bg-sky-900/70 text-sm font-medium inline-flex items-center gap-2 transition-colors"
                >
                  <Hand className="w-4 h-4" aria-hidden="true" />
                  <span>{t.interrupt}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleEndSession}
                className="min-h-[48px] px-6 rounded-xl bg-red-600 text-white hover:bg-red-700 active:scale-[0.98] text-sm font-semibold inline-flex items-center gap-2 transition-all"
              >
                <PhoneOff className="w-4 h-4" aria-hidden="true" />
                <span>{t.endSession}</span>
              </button>
            </>
          )}
        </div>
      </footer>
    </div>
  );
}
