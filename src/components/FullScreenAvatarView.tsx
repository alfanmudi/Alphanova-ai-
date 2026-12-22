import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Eye,
  Hand,
  Laugh,
  Loader2,
  MessageSquareText,
  Mic,
  MicOff,
  Minimize2,
  PhoneOff,
  Smile,
  Sparkles,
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
import {
  useLiveVoice,
  type VoiceTranscriptEntry,
} from '../hooks/useLiveVoice';
import { TRANSLATIONS } from '../i18n/translations';
import { HumanAvatar, type HumanAvatarMode } from './HumanAvatar';
import { LanguageSelector } from './LanguageSelector';
import { VoiceProfileSwitcher } from './VoiceProfileSwitcher';

interface FullScreenAvatarViewProps {
  open: boolean;
  language: Language;
  authToken?: string | null;
  conversationContext?: string;
  avatarGender: AvatarGender;
  onSelectAvatarGender: (gender: AvatarGender) => void;
  onLanguageChange: (lang: Language) => void;
  onSaveTranscript: (entries: VoiceTranscriptEntry[]) => void;
  onExit: () => void;
}

const EXPRESSION_LABELS: Record<AvatarExpressionCommand, Record<Language, string>> = {
  smile: { en: 'Smile', sw: 'Tabasamu' },
  laugh: { en: 'Laugh', sw: 'Cheka' },
  blink: { en: 'Blink', sw: 'Pepesa' },
  surprise: { en: 'Surprise', sw: 'Shangaa' },
};

const EXPRESSION_ACTIVE_TEXT: Record<AvatarExpressionCommand, Record<Language, string>> = {
  smile: { en: 'Smiling', sw: 'Anatabasamu' },
  laugh: { en: 'Laughing', sw: 'Anacheka' },
  blink: { en: 'Blinking', sw: 'Anapepesa' },
  surprise: { en: 'Surprised!', sw: 'Ameshangaa!' },
};

export function FullScreenAvatarView({
  open,
  language,
  authToken = null,
  conversationContext,
  avatarGender,
  onSelectAvatarGender,
  onLanguageChange,
  onSaveTranscript,
  onExit,
}: FullScreenAvatarViewProps) {
  const t = TRANSLATIONS[language].voice;
  const isSw = language === 'sw';
  const defaultVoice = AVATAR_PROFILES[avatarGender].defaultVoice;

  const {
    status,
    isMuted,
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
  } = useLiveVoice(language, conversationContext, authToken, defaultVoice);

  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [expressionCmd, setExpressionCmd] = useState<AvatarExpressionCommand | null>(null);
  const [expressionSeq, setExpressionSeq] = useState(0);
  const [expressionBadge, setExpressionBadge] = useState<AvatarExpressionCommand | null>(null);

  const badgeTimerRef = useRef<number | null>(null);
  const lastProcessedDraftCmdRef = useRef<string>('');
  const lastTranscriptCountRef = useRef(0);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const triggerExpression = useCallback((cmd: AvatarExpressionCommand) => {
    setExpressionCmd(cmd);
    setExpressionSeq((s) => s + 1);
    setExpressionBadge(cmd);
    if (badgeTimerRef.current !== null) {
      window.clearTimeout(badgeTimerRef.current);
    }
    const duration = cmd === 'blink' ? 1100 : cmd === 'smile' ? 3000 : 2500;
    badgeTimerRef.current = window.setTimeout(() => {
      setExpressionBadge(null);
    }, duration);
  }, []);

  // Keep matched voice synced when switching Male/Female avatar while idle
  useEffect(() => {
    if (status === 'idle' || status === 'error') {
      setVoice(defaultVoice);
    }
  }, [defaultVoice, setVoice, status]);

  // Stop voice session & timers cleanly when full-screen closes
  useEffect(() => {
    if (!open) {
      if (status !== 'idle') {
        stop();
      }
      setTranscriptOpen(false);
      setExpressionBadge(null);
      lastProcessedDraftCmdRef.current = '';
      lastTranscriptCountRef.current = 0;
    }
  }, [open, status, stop]);

  useEffect(() => {
    return () => {
      if (badgeTimerRef.current !== null) {
        window.clearTimeout(badgeTimerRef.current);
      }
    };
  }, []);

  // Escape key exits full-screen mode cleanly on desktop
  const handleExit = useCallback(() => {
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
    onExit();
  }, [liveAssistantDraft, liveUserDraft, onExit, onSaveTranscript, stop, transcript]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleExit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleExit, open]);

  // Detect live voice expression commands from ongoing user speech transcript
  useEffect(() => {
    if (!open || !liveUserDraft.trim()) return;
    const cmd = detectAvatarExpressionCommand(liveUserDraft);
    const signature = `${cmd}:${liveUserDraft.trim().slice(0, 48)}`;
    if (cmd && signature !== lastProcessedDraftCmdRef.current) {
      lastProcessedDraftCmdRef.current = signature;
      triggerExpression(cmd);
    }
  }, [liveUserDraft, open, triggerExpression]);

  // Also check finalized user/assistant turns for expression commands
  useEffect(() => {
    if (!open || transcript.length <= lastTranscriptCountRef.current) {
      lastTranscriptCountRef.current = transcript.length;
      return;
    }
    const newest = transcript[transcript.length - 1];
    lastTranscriptCountRef.current = transcript.length;
    if (newest?.role === 'user') {
      const cmd = detectAvatarExpressionCommand(newest.text);
      if (cmd) {
        triggerExpression(cmd);
      }
      lastProcessedDraftCmdRef.current = '';
    }
  }, [open, transcript, triggerExpression]);

  useEffect(() => {
    if (transcriptOpen) {
      transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [transcriptOpen, transcript.length, liveUserDraft, liveAssistantDraft]);

  if (!open) return null;

  const isSessionActive =
    status === 'connecting' || status === 'listening' || status === 'speaking';

  const avatarMode: HumanAvatarMode =
    status === 'speaking'
      ? 'speaking'
      : status === 'connecting'
      ? 'thinking'
      : status === 'listening'
      ? isMuted
        ? 'muted'
        : 'listening'
      : 'idle';

  const statusText = expressionBadge
    ? EXPRESSION_ACTIVE_TEXT[expressionBadge][language]
    : status === 'connecting'
    ? t.statusConnecting
    : status === 'speaking'
    ? t.statusSpeaking
    : status === 'listening'
    ? isMuted
      ? t.statusMuted
      : t.statusListening
    : status === 'error'
    ? t.statusError
    : isSw
    ? 'Gusa maikrofoni kuanza kuzungumza'
    : 'Tap the microphone to start talking';

  const latestSubtitle = liveAssistantDraft.trim()
    ? { role: 'assistant' as const, text: liveAssistantDraft.trim() }
    : liveUserDraft.trim()
    ? { role: 'user' as const, text: liveUserDraft.trim() }
    : transcript.length > 0
    ? transcript[transcript.length - 1]
    : null;

  const handleLanguageSwitch = (nextLang: Language) => {
    onLanguageChange(nextLang);
    switchLanguage(nextLang);
  };

  const handleMicPress = () => {
    if (status === 'idle' || status === 'error') {
      void start(defaultVoice);
    } else {
      toggleMute();
    }
  };

  const reactionItems: { id: AvatarExpressionCommand; icon: typeof Smile }[] = [
    { id: 'smile', icon: Smile },
    { id: 'laugh', icon: Laugh },
    { id: 'blink', icon: Eye },
    { id: 'surprise', icon: Sparkles },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isSw ? 'Avatar ya Skrini Kamili' : 'Full-Screen AI Avatar'}
      className="fixed inset-0 z-[85] h-[100dvh] w-full avatar-fullscreen-bg text-white flex flex-col overflow-hidden"
    >
      {/* Top Bar: Avatar Switch (Male/Female) + Language + Visible Exit Full-Screen */}
      <header className="px-3.5 sm:px-6 pt-[max(env(safe-area-inset-top),10px)] pb-2 flex items-center justify-between gap-2 shrink-0 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <div
            role="group"
            aria-label={isSw ? 'Badili Avatar' : 'Switch Avatar'}
            className="inline-flex items-center p-1 rounded-xl bg-[#0B1430]/75 backdrop-blur-md border border-white/15 shrink-0"
          >
            {(['female', 'male'] as AvatarGender[]).map((g) => {
              const active = avatarGender === g;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => onSelectAvatarGender(g)}
                  aria-pressed={active}
                  className={`min-h-[34px] px-2.5 sm:px-3 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                    active
                      ? 'bg-gradient-to-r from-[#3978F6] to-[#8B5CF6] text-white shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {AVATAR_PROFILES[g].shortLabel[language]}
                </button>
              );
            })}
          </div>

          <div className="hidden sm:block">
            <LanguageSelector language={language} onChange={handleLanguageSwitch} compact />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExit}
            aria-label={isSw ? 'Toka skrini kamili' : 'Exit full-screen mode'}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#0B1430]/80 hover:bg-[#16244E] border border-white/25 backdrop-blur-md text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shadow-lg transition-colors whitespace-nowrap"
          >
            <Minimize2 className="w-4 h-4 text-[#3978F6]" aria-hidden="true" />
            <span>{isSw ? 'Toka' : 'Exit'}</span>
          </button>
        </div>
      </header>

      {/* Center Stage: Prominent Centered Full-Screen Human Avatar Portrait */}
      <main className="flex-1 min-h-0 flex flex-col items-center justify-center px-3 sm:px-6 pb-2 gap-2 relative z-10 overflow-visible">
        <div className="relative flex-1 min-h-0 flex items-center justify-center max-w-full w-full overflow-hidden">
          <HumanAvatar
            gender={avatarGender}
            mode={avatarMode}
            lipSync={lipSyncFrame}
            micLevel={status === 'listening' && !isMuted ? audioLevel : 0}
            size="fullscreen"
            expressionCommand={expressionCmd}
            expressionSeq={expressionSeq}
            label={AVATAR_PROFILES[avatarGender].label[language]}
          />
        </div>

        {/* Status Indicator (always positioned cleanly BELOW portrait, never over face) */}
        <div className="flex items-center justify-center gap-2 max-w-xl text-center">
          <span
            className={`px-3 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 backdrop-blur-md border transition-colors ${
              expressionBadge
                ? 'bg-[#8B5CF6]/85 border-white/30 text-white'
                : status === 'speaking'
                ? 'bg-[#3978F6]/85 border-white/30 text-white'
                : status === 'listening' && !isMuted
                ? 'bg-[#19BFA5]/90 border-white/30 text-[#071024]'
                : status === 'connecting'
                ? 'bg-[#8B5CF6]/80 border-white/25 text-white'
                : status === 'error'
                ? 'bg-red-900/90 border-red-400/50 text-red-100'
                : 'bg-[#0B1430]/70 border-white/15 text-slate-200'
            }`}
          >
            {status === 'connecting' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : status === 'speaking' ? (
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : status === 'error' ? (
              <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
            ) : status === 'listening' && isMuted ? (
              <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Mic className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{statusText}</span>
          </span>
        </div>

        {/* Compact Live Subtitle Caption (1-2 lines below portrait) */}
        {error ? (
          <p
            role="alert"
            className="max-w-md px-3.5 py-2 rounded-xl bg-red-950/80 border border-red-400/40 text-xs text-red-100 text-center leading-relaxed"
          >
            {error}
          </p>
        ) : latestSubtitle ? (
          <p className="max-w-lg px-4 py-1.5 rounded-xl bg-[#0B1430]/65 border border-white/10 backdrop-blur-sm text-xs sm:text-sm text-slate-100 text-center line-clamp-2 leading-relaxed">
            <span className="font-semibold text-[#3978F6] mr-1.5">
              {latestSubtitle.role === 'user' ? `${t.youSaid}:` : `${t.aiSaid}:`}
            </span>
            {latestSubtitle.text}
          </p>
        ) : null}

        <VoiceProfileSwitcher
          language={language}
          value={voiceProfile}
          onChange={setVoiceProfile}
          compact
        />
      </main>

      {/* Bottom Floating Dock: Expression Commands + Small Floating Mic + Voice Controls */}
      <footer className="px-3.5 sm:px-6 pb-[max(env(safe-area-inset-bottom),16px)] pt-1.5 flex flex-col items-center gap-2.5 shrink-0 z-20">
        {/* Compact Expression Reaction Strip (voice commands also trigger these live!) */}
        <div
          role="group"
          aria-label={isSw ? 'Mihemko ya uso' : 'Avatar facial expressions'}
          className="flex flex-wrap items-center justify-center gap-1.5"
        >
          {reactionItems.map(({ id, icon: Icon }) => {
            const active = expressionBadge === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => triggerExpression(id)}
                className={`min-h-[34px] px-2.5 sm:px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 backdrop-blur-md border transition-all active:scale-95 ${
                  active
                    ? 'bg-[#8B5CF6] border-white/40 text-white shadow-md shadow-[#8B5CF6]/35'
                    : 'bg-[#0B1430]/65 border-white/15 text-slate-200 hover:bg-[#16244E] hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{EXPRESSION_LABELS[id][language]}</span>
              </button>
            );
          })}
        </div>

        {/* Small Floating Microphone & Voice Controls Dock */}
        <div className="flex items-center justify-center gap-2.5 px-3 py-1.5 rounded-full bg-[#0B1430]/75 backdrop-blur-md border border-white/15 shadow-2xl">
          {/* Mobile language toggle inside dock */}
          <button
            type="button"
            onClick={() => handleLanguageSwitch(language === 'en' ? 'sw' : 'en')}
            aria-label={isSw ? 'Badili lugha' : 'Switch language'}
            className="sm:hidden min-h-[40px] min-w-[40px] px-2 rounded-full bg-white/5 hover:bg-white/12 text-xs font-bold text-slate-100 border border-white/10"
          >
            {language.toUpperCase()}
          </button>

          {isSessionActive && status === 'speaking' && (
            <button
              type="button"
              onClick={interrupt}
              aria-label={t.interrupt}
              title={t.interrupt}
              className="min-h-[42px] min-w-[42px] rounded-full bg-[#3978F6]/25 border border-[#3978F6]/50 text-white hover:bg-[#3978F6]/40 flex items-center justify-center transition-colors"
            >
              <Hand className="w-4 h-4" aria-hidden="true" />
            </button>
          )}

          {/* Small Floating Primary Microphone Button */}
          <button
            type="button"
            onClick={handleMicPress}
            aria-label={
              !isSessionActive
                ? t.startSession
                : isMuted
                ? t.unmuteMic
                : t.muteMic
            }
            title={
              !isSessionActive
                ? t.startSession
                : isMuted
                ? t.unmuteMic
                : t.muteMic
            }
            className={`w-12 h-12 rounded-full flex items-center justify-center shadow-lg transition-all active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
              status === 'listening' && !isMuted
                ? 'bg-[#19BFA5] text-[#071024] ring-4 ring-[#19BFA5]/30'
                : status === 'listening' && isMuted
                ? 'bg-amber-500 text-[#071024] ring-4 ring-amber-400/25'
                : status === 'speaking'
                ? 'bg-gradient-to-br from-[#3978F6] to-[#8B5CF6] text-white ring-4 ring-[#3978F6]/30'
                : status === 'connecting'
                ? 'bg-[#8B5CF6] text-white'
                : 'bg-gradient-to-br from-[#3978F6] to-[#8B5CF6] text-white hover:opacity-95'
            }`}
          >
            {status === 'connecting' ? (
              <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
            ) : status === 'listening' && isMuted ? (
              <MicOff className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Mic className="w-5 h-5" aria-hidden="true" />
            )}
          </button>

          {isSessionActive && (
            <button
              type="button"
              onClick={stop}
              aria-label={t.endSession}
              title={t.endSession}
              className="min-h-[42px] min-w-[42px] rounded-full bg-red-600 hover:bg-red-500 text-white flex items-center justify-center transition-colors"
            >
              <PhoneOff className="w-4 h-4" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setTranscriptOpen((prev) => !prev)}
            aria-label={isSw ? 'Onyesha maandishi' : 'Toggle transcript'}
            aria-expanded={transcriptOpen}
            title={isSw ? 'Maandishi ya mazungumzo' : 'Live transcript'}
            className={`min-h-[42px] min-w-[42px] rounded-full border flex items-center justify-center transition-colors ${
              transcriptOpen
                ? 'bg-[#8B5CF6]/35 border-[#8B5CF6] text-white'
                : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/12'
            }`}
          >
            <MessageSquareText className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </footer>

      {/* Optional Slide-Up Transcript Drawer (keeps portrait completely clear when closed) */}
      {transcriptOpen && (
        <aside
          aria-label={isSw ? 'Maandishi ya mazungumzo' : 'Live Transcript'}
          className="fixed inset-x-0 bottom-0 sm:inset-x-auto sm:right-4 sm:bottom-24 sm:w-[360px] max-h-[56dvh] z-30 rounded-t-2xl sm:rounded-2xl bg-[#0B1430]/95 backdrop-blur-xl border border-white/15 shadow-2xl flex flex-col overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
            <span className="text-xs font-semibold text-white">
              {isSw ? 'Maandishi ya Mazungumzo' : 'Conversation Transcript'}
            </span>
            <button
              type="button"
              onClick={() => setTranscriptOpen(false)}
              aria-label={t.close}
              className="min-h-[32px] min-w-[32px] rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
            {transcript.length === 0 && !liveUserDraft && !liveAssistantDraft ? (
              <p className="text-xs text-slate-400 text-center py-5">{t.transcriptEmpty}</p>
            ) : (
              <>
                {transcript.map((entry) => (
                  <div
                    key={entry.id}
                    className={`rounded-xl px-3 py-2 text-xs leading-relaxed ${
                      entry.role === 'user'
                        ? 'bg-[#F3F5FA] text-[#101B3D] ml-6'
                        : 'bg-[#16244E] border border-white/10 text-white mr-6'
                    }`}
                  >
                    <p
                      className={`text-[10px] font-semibold mb-0.5 ${
                        entry.role === 'user' ? 'text-slate-600' : 'text-[#3978F6]'
                      }`}
                    >
                      {entry.role === 'user' ? t.youSaid : t.aiSaid}
                    </p>
                    <p>{entry.text}</p>
                  </div>
                ))}
                {liveUserDraft && (
                  <div className="rounded-xl px-3 py-2 text-xs leading-relaxed bg-[#F3F5FA]/90 text-[#101B3D] ml-6">
                    <p className="text-[10px] font-semibold mb-0.5 text-slate-600">{t.youSaid}</p>
                    <p>{liveUserDraft}</p>
                  </div>
                )}
                {liveAssistantDraft && (
                  <div className="rounded-xl px-3 py-2 text-xs leading-relaxed bg-[#16244E] border border-[#3978F6]/40 text-white mr-6">
                    <p className="text-[10px] font-semibold mb-0.5 text-[#3978F6]">{t.aiSaid}</p>
                    <p>{liveAssistantDraft}</p>
                  </div>
                )}
              </>
            )}
            <div ref={transcriptEndRef} />
          </div>
        </aside>
      )}
    </div>
  );
}
