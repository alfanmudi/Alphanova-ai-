import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Brain,
  Camera,
  Check,
  ChevronRight,
  Code2,
  Copy,
  Download,
  Eraser,
  ExternalLink,
  Eye,
  EyeOff,
  FileDown,
  FileText,
  Film,
  FolderKanban,
  GitBranch,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Maximize2,
  Mic,
  MicOff,
  Music,
  Palette,
  Paperclip,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import type {
  ActiveView,
  AuthUser,
  ChatMode,
  ChatSession,
  CreditWallet,
  Language,
  MediaAttachment,
  UserLocation,
} from '../types/chat';
import {
  AVATAR_PROFILES,
  detectAvatarExpressionCommand,
  type AvatarExpressionCommand,
  type AvatarGender,
} from '../types/avatar';
import { STARTER_PROMPTS, TRANSLATIONS } from '../i18n/translations';
import {
  ACCEPTED_IMAGE_ATTR,
  ACCEPTED_TEXT_FILE_ATTR,
  ACCEPTED_VIDEO_ATTR,
  downloadMediaUrl,
  formatFileSize,
  prepareMediaAttachment,
} from '../utils/media';
import { BrandMark } from './BrandMark';
import { ImageEditModal } from './ImageEditModal';
import { LanguageSelector } from './LanguageSelector';
import { MessageContent } from './MessageContent';
import { VoiceListenButton } from './VoiceListenButton';
import { LocationPermissionModal } from './LocationPermissionModal';
import { HumanAvatar, type HumanAvatarMode } from './HumanAvatar';
import {
  SILENT_LIP_SYNC_FRAME,
  ttsLipSyncBus,
  type TtsLipSyncSnapshot,
} from '../utils/lipSync';
import { matchVoiceCommand, startVoiceDictation } from '../utils/voiceCommands';
import type { ImageGenAspectRatio, ImageGenStyle } from '../utils/imageChat';

const IN_CHAT_STYLES: Array<{ id: ImageGenStyle; en: string; sw: string }> = [
  { id: 'realistic', en: 'Realistic Photography', sw: 'Picha Halisi (DSLR)' },
  { id: 'cartoon', en: 'Cartoon', sw: 'Katuni' },
  { id: 'anime', en: 'Anime', sw: 'Anime' },
  { id: '3d', en: '3D Render', sw: '3D Render' },
  { id: 'illustration', en: 'Digital Illustration', sw: 'Mchoro wa Kidijitali' },
];

const FREE_ALTERNATIVE_STYLES: Array<{ id: ImageGenStyle; en: string; sw: string }> = [
  { id: 'illustration', en: 'Digital Illustration', sw: 'Mchoro wa Kidijitali' },
  { id: 'cartoon', en: 'Cartoon', sw: 'Katuni' },
  { id: 'anime', en: 'Anime', sw: 'Anime' },
  { id: '3d', en: '3D Render', sw: '3D Render' },
];

const IN_CHAT_RATIOS: ImageGenAspectRatio[] = ['1:1', '4:5', '16:9'];

const CHAT_MODES: Array<{
  id: ChatMode;
  en: string;
  sw: string;
  descEn: string;
  descSw: string;
  accent: string;
}> = [
  {
    id: 'fast',
    en: 'Fast',
    sw: 'Haraka',
    descEn: 'Quick everyday answers',
    descSw: 'Majibu ya haraka ya kila siku',
    accent: 'text-[#3978F6]',
  },
  {
    id: 'reasoning',
    en: 'Reasoning',
    sw: 'Fikra',
    descEn: 'Step-by-step deep thinking',
    descSw: 'Uchambuzi wa kina hatua kwa hatua',
    accent: 'text-[#8B5CF6]',
  },
  {
    id: 'search',
    en: 'Web Search',
    sw: 'Tafuta Mtandaoni',
    descEn: 'Live answers with sources',
    descSw: 'Majibu ya sasa na vyanzo',
    accent: 'text-[#19BFA5]',
  },
  {
    id: 'research',
    en: 'Deep Research',
    sw: 'Utafiti wa Kina',
    descEn: 'Structured research reports',
    descSw: 'Ripoti ya utafiti yenye vyanzo',
    accent: 'text-[#22D3EE]',
  },
  {
    id: 'canvas',
    en: 'Canvas',
    sw: 'Canvas',
    descEn: 'Side-by-side writing & code',
    descSw: 'Andika na hariri kodi pembeni',
    accent: 'text-[#FBBF24]',
  },
  {
    id: 'tutor',
    en: 'Study Tutor',
    sw: 'Mwalimu',
    descEn: 'Step-by-step homework & study guide',
    descSw: 'Mwalimu wa hesabu, sayansi na masomo',
    accent: 'text-[#10B981]',
  },
];

function renderChatModeIcon(mode: ChatMode, className = 'w-3.5 h-3.5') {
  switch (mode) {
    case 'reasoning':
      return <Brain className={className} aria-hidden="true" />;
    case 'search':
      return <Globe className={className} aria-hidden="true" />;
    case 'research':
      return <BookOpen className={className} aria-hidden="true" />;
    case 'canvas':
      return <Code2 className={className} aria-hidden="true" />;
    case 'tutor':
      return <GraduationCap className={className} aria-hidden="true" />;
    case 'fast':
    default:
      return <Zap className={className} aria-hidden="true" />;
  }
}

function getSafeHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

interface ChatViewProps {
  language: Language;
  authUser: AuthUser | null;
  authToken: string | null;
  wallet: CreditWallet | null;
  session: ChatSession | null;
  isStreaming: boolean;
  errorMessage: string | null;
  pendingCameraAttachment?: MediaAttachment | null;
  onConsumeCameraAttachment?: () => void;
  onLanguageChange: (lang: Language) => void;
  onSendMessage: (text: string, attachments?: MediaAttachment[]) => void;
  onEditMessage?: (messageId: string, newContent: string) => void;
  onClearChat?: () => void;
  onSaveEditedImage: (edited: MediaAttachment, captionNote?: string) => void;
  onGenerateImageInChat?: (
    prompt: string,
    style: ImageGenStyle,
    aspectRatio: ImageGenAspectRatio
  ) => void;
  onEditImageInChat?: (source: MediaAttachment, instruction: string) => void;
  onCreateMotionVideo?: (source: MediaAttachment, prompt: string) => void;
  onWalletUpdated: (wallet: CreditWallet) => void;
  onOpenCredits: (reason?: string) => void;
  onStopStreaming: () => void;
  onRegenerate: () => void;
  onDismissError: () => void;
  onOpenAuth: () => void;
  onOpenVoice: () => void;
  onOpenMusic: () => void;
  onOpenImageStudio: () => void;
  onOpenCamera: () => void;
  onNavigate?: (view: ActiveView) => void;
  onNewChat?: () => void;
  userLocation?: UserLocation | null;
  onSetLocation?: (location: UserLocation | null) => void;
  avatarGender: AvatarGender;
  avatarVisible: boolean;
  onSelectAvatarGender: (gender: AvatarGender) => void;
  onToggleAvatarVisible: (visible: boolean) => void;
  onOpenFullScreenAvatar?: () => void;
  chatMode?: ChatMode;
  onChangeChatMode?: (mode: ChatMode) => void;
  activeProjectName?: string | null;
  onStartTemporaryChat?: () => void;
  onExitTemporaryChat?: () => void;
  onExportChat?: () => void;
  onOpenCanvas?: (doc: { title: string; docLanguage: string; content: string }) => void;
  onFeedback?: (messageId: string, value: 'up' | 'down' | null) => void;
  onBranchFromMessage?: (messageId: string) => void;
  onSaveMemory?: (content: string) => void;
}

function formatTime(timestamp: number, language: Language): string {
  return new Intl.DateTimeFormat(language === 'sw' ? 'sw-KE' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(timestamp);
}

export function ChatView({
  language,
  authUser,
  authToken,
  wallet,
  session,
  isStreaming,
  errorMessage,
  pendingCameraAttachment = null,
  onConsumeCameraAttachment,
  onLanguageChange,
  onSendMessage,
  onEditMessage,
  onClearChat,
  onSaveEditedImage,
  onGenerateImageInChat,
  onEditImageInChat,
  onCreateMotionVideo,
  onWalletUpdated,
  onOpenCredits,
  onStopStreaming,
  onRegenerate,
  onDismissError,
  onOpenAuth,
  onOpenVoice,
  onOpenMusic,
  onOpenImageStudio,
  onOpenCamera,
  onNavigate,
  onNewChat,
  userLocation = null,
  onSetLocation,
  avatarGender,
  avatarVisible,
  onSelectAvatarGender,
  onToggleAvatarVisible,
  onOpenFullScreenAvatar,
  chatMode = 'fast',
  onChangeChatMode,
  activeProjectName = null,
  onStartTemporaryChat,
  onExitTemporaryChat,
  onExportChat,
  onOpenCanvas,
  onFeedback,
  onBranchFromMessage,
  onSaveMemory,
}: ChatViewProps) {
  const t = TRANSLATIONS[language];
  const isSw = language === 'sw';
  const prompts = STARTER_PROMPTS[language];

  const [input, setInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [rememberedId, setRememberedId] = useState<string | null>(null);
  const [comparingOriginalIds, setComparingOriginalIds] = useState<Record<string, boolean>>({});
  const [pendingAttachments, setPendingAttachments] = useState<MediaAttachment[]>([]);
  const [isPreparingMedia, setIsPreparingMedia] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [editorTarget, setEditorTarget] = useState<{
    attachment: MediaAttachment;
    source: 'pending' | 'message';
  } | null>(null);
  const [isDictating, setIsDictating] = useState(false);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [showOtherOptions, setShowOtherOptions] = useState(false);
  const [ttsState, setTtsState] = useState<TtsLipSyncSnapshot>({
    speaking: false,
    frame: SILENT_LIP_SYNC_FRAME,
    sourceId: null,
  });
  const [expressionCmd, setExpressionCmd] = useState<AvatarExpressionCommand | null>(null);
  const [expressionSeq, setExpressionSeq] = useState(0);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const [confirmClearChat, setConfirmClearChat] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [composerMode, setComposerMode] = useState<'chat' | 'generate' | 'edit'>('chat');
  const [genStyle, setGenStyle] = useState<ImageGenStyle>('realistic');
  const [genRatio, setGenRatio] = useState<ImageGenAspectRatio>('1:1');
  const [editSourceAttachment, setEditSourceAttachment] = useState<MediaAttachment | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const attachMenuRef = useRef<HTMLDivElement | null>(null);
  const stopDictationRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => stopDictationRef.current?.();
  }, []);

  // Subscribe to real-time Web Audio TTS lip-sync frames from VoiceListenButton
  useEffect(() => {
    return ttsLipSyncBus.subscribe((snapshot) => {
      setTtsState(snapshot);
    });
  }, []);

  // Accept photo captured via the Camera button in the hamburger menu or composer
  useEffect(() => {
    if (!pendingCameraAttachment) return;
    setPendingAttachments((prev) => {
      const onlyImages = prev.filter((item) => item.kind !== 'video');
      if (onlyImages.length >= 3) {
        return [...onlyImages.slice(1), pendingCameraAttachment];
      }
      return [...onlyImages, pendingCameraAttachment];
    });
    onConsumeCameraAttachment?.();
    textareaRef.current?.focus();
  }, [pendingCameraAttachment, onConsumeCameraAttachment]);

  // Close (+) menu when tapping outside or pressing Escape
  useEffect(() => {
    if (!attachMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (attachMenuRef.current && !attachMenuRef.current.contains(event.target as Node)) {
        setAttachMenuOpen(false);
        setShowOtherOptions(false);
      }
    };
    const handleEsc = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAttachMenuOpen(false);
        setShowOtherOptions(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [attachMenuOpen]);

  const toggleDictation = () => {
    if (isDictating) {
      stopDictationRef.current?.();
      setIsDictating(false);
      return;
    }
    setMediaError(null);
    setAttachMenuOpen(false);
    setShowOtherOptions(false);
    setIsDictating(true);
    const stop = startVoiceDictation({
      language,
      onResult: (transcript) => {
        const cmd = matchVoiceCommand(transcript, language);
        if (cmd) {
          if (cmd.type === 'navigate' && onNavigate) {
            onNavigate(cmd.view);
            return;
          }
          if (cmd.type === 'music') {
            onOpenMusic();
            return;
          }
          if (cmd.type === 'new-chat' && onNewChat) {
            onNewChat();
            return;
          }
        }
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      },
      onError: (msg) => setMediaError(msg),
      onEnd: () => setIsDictating(false),
    });
    stopDictationRef.current = stop;
    if (!stop) setIsDictating(false);
  };

  const messages = session?.messages ?? [];
  const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');
  const waitingForVideo = Boolean(lastUserMsg?.attachments?.some((a) => a.kind === 'video'));
  const waitingForImage = Boolean(lastUserMsg?.attachments?.some((a) => a.kind === 'image'));

  const handleScrollContainer = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distance < 140;
    isNearBottomRef.current = nearBottom;
    setShowScrollBottom(!nearBottom && messages.length > 0);
  };

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    scrollEndRef.current?.scrollIntoView({ behavior });
    isNearBottomRef.current = true;
    setShowScrollBottom(false);
  };

  useEffect(() => {
    if (isNearBottomRef.current) {
      scrollEndRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
    }
  }, [messages.length, messages[messages.length - 1]?.content, isStreaming]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setAttachMenuOpen(false);
    setShowOtherOptions(false);
    setMediaError(null);
    setIsPreparingMedia(true);
    try {
      const result = await prepareMediaAttachment(file, language);
      if (!result.ok) {
        setMediaError(result.error);
        return;
      }

      const next = result.attachment;
      setPendingAttachments((prev) => {
        if (next.kind === 'video') {
          return [next];
        }
        const withoutVideos = prev.filter((item) => item.kind !== 'video');
        if (withoutVideos.length >= 3) {
          setMediaError(
            isSw
              ? 'Unaweza kuambatisha hadi faili 3 kwa wakati mmoja.'
              : 'You can attach up to 3 items at a time.'
          );
          return withoutVideos;
        }
        return [...withoutVideos, next];
      });
    } finally {
      setIsPreparingMedia(false);
    }
  };

  const removePendingAttachment = (id: string) => {
    setPendingAttachments((prev) => prev.filter((a) => a.id !== id));
    setMediaError(null);
  };

  const startEditWithAttachment = (att: MediaAttachment) => {
    if (!att.url) return;
    setEditSourceAttachment(att);
    setComposerMode('edit');
    setAttachMenuOpen(false);
    setShowOtherOptions(false);
    setTimeout(() => textareaRef.current?.focus(), 40);
  };

  const submitMessage = () => {
    const trimmed = input.trim();
    if (isStreaming || isPreparingMedia) return;

    if (composerMode === 'generate' && onGenerateImageInChat) {
      if (trimmed.length < 3) {
        setMediaError(
          isSw
            ? 'Andika maelezo ya picha unayotaka (angalau herufi 3).'
            : 'Describe the graphic you want to create (at least 3 characters).'
        );
        return;
      }
      onGenerateImageInChat(trimmed, genStyle, genRatio);
      setInput('');
      setMediaError(null);
      setComposerMode('chat');
      setAttachMenuOpen(false);
      setShowOtherOptions(false);
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
      return;
    }

    if (composerMode === 'edit' && onEditImageInChat) {
      const targetImage =
        editSourceAttachment ??
        pendingAttachments.find((a) => a.kind === 'image' && Boolean(a.url)) ??
        null;
      if (!targetImage) {
        setMediaError(
          isSw
            ? 'Pakia au chagua picha kwanza kabla ya kuhariri.'
            : 'Upload or select an image first before editing.'
        );
        return;
      }
      if (trimmed.length < 2) {
        setMediaError(
          isSw
            ? 'Andika maelekezo ya kuhariri picha (mf. "fanya iwe angavu, crop mraba").'
            : 'Enter an edit instruction (e.g., "make it brighter, square crop").'
        );
        return;
      }
      onEditImageInChat(targetImage, trimmed);
      setInput('');
      setPendingAttachments([]);
      setEditSourceAttachment(null);
      setComposerMode('chat');
      setMediaError(null);
      setAttachMenuOpen(false);
      setShowOtherOptions(false);
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
      return;
    }

    if (!trimmed && pendingAttachments.length === 0) return;
    const expr = detectAvatarExpressionCommand(trimmed);
    if (expr) {
      setExpressionCmd(expr);
      setExpressionSeq((s) => s + 1);
    }
    const toSend = pendingAttachments.length > 0 ? pendingAttachments : undefined;
    onSendMessage(trimmed, toSend);
    setInput('');
    setPendingAttachments([]);
    setMediaError(null);
    setAttachMenuOpen(false);
    setShowOtherOptions(false);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitMessage();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitMessage();
    }
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const hasContentToSend =
    composerMode === 'generate'
      ? input.trim().length >= 3
      : composerMode === 'edit'
      ? input.trim().length >= 2 &&
        Boolean(editSourceAttachment || pendingAttachments.some((a) => a.kind === 'image' && a.url))
      : Boolean(input.trim()) || pendingAttachments.length > 0;

  const avatarMode: HumanAvatarMode = ttsState.speaking
    ? 'speaking'
    : isDictating
    ? 'listening'
    : isStreaming
    ? 'thinking'
    : 'idle';

  const avatarStatusLabel = ttsState.speaking
    ? isSw
      ? 'Anazungumza...'
      : 'Speaking...'
    : isDictating
    ? isSw
      ? 'Anasikiliza...'
      : 'Listening...'
    : isStreaming
    ? isSw
      ? 'ALPHANOVA inafikiria...'
      : 'ALPHANOVA is thinking...'
    : AVATAR_PROFILES[avatarGender].label[language];

  const matchedVoice = AVATAR_PROFILES[avatarGender].defaultVoice;

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full an-canvas transition-colors relative">
      {/* Compact ChatGPT-Style Mode Selector Bar (ALPHANOVA colors) */}
      {(onChangeChatMode || onExportChat || onStartTemporaryChat || activeProjectName || session?.isTemporary) && (
        <div className="px-3 sm:px-6 py-1.5 border-b border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#0D1736]/85 backdrop-blur-sm shrink-0">
          <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
            <div
              className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5 min-w-0"
              role="tablist"
              aria-label={isSw ? 'Hali ya mazungumzo' : 'Chat mode'}
            >
              {onChangeChatMode &&
                CHAT_MODES.map((m) => {
                  const active = chatMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      title={isSw ? m.descSw : m.descEn}
                      onClick={() => onChangeChatMode(m.id)}
                      className={`min-h-[30px] px-2.5 rounded-lg text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all border ${
                        active
                          ? 'bg-[#101B3D] dark:bg-[#3978F6]/25 text-white border-[#3978F6]/60 shadow-xs'
                          : 'bg-transparent text-slate-600 dark:text-slate-300 border-transparent hover:bg-slate-900/6 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white'
                      }`}
                    >
                      <span className={active ? 'text-[#22D3EE]' : m.accent}>
                        {renderChatModeIcon(m.id, 'w-3.5 h-3.5')}
                      </span>
                      <span>{isSw ? m.sw : m.en}</span>
                    </button>
                  );
                })}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {activeProjectName && !session?.isTemporary && (
                <span
                  title={activeProjectName}
                  className="hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#8B5CF6]/12 border border-[#8B5CF6]/30 text-[11px] font-medium text-[#6D28D9] dark:text-[#C4B5FD] max-w-[140px]"
                >
                  <FolderKanban className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{activeProjectName}</span>
                </span>
              )}
              {onExportChat && messages.length > 0 && (
                <button
                  type="button"
                  onClick={onExportChat}
                  title={isSw ? 'Pakua mazungumzo (.md)' : 'Export chat (.md)'}
                  aria-label={isSw ? 'Pakua mazungumzo' : 'Export chat'}
                  className="min-h-[30px] min-w-[30px] px-2 rounded-lg border border-slate-200 dark:border-white/12 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white inline-flex items-center justify-center gap-1 text-[11px] font-medium"
                >
                  <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden lg:inline">{isSw ? 'Pakua' : 'Export'}</span>
                </button>
              )}
              {session?.isTemporary ? (
                onExitTemporaryChat && (
                  <button
                    type="button"
                    onClick={onExitTemporaryChat}
                    title={isSw ? 'Ondoka kwenye mazungumzo ya muda' : 'Exit Temporary Chat'}
                    aria-label={isSw ? 'Ondoka kwenye mazungumzo ya muda' : 'Exit Temporary Chat'}
                    className="min-h-[30px] px-2 rounded-lg bg-[#8B5CF6] text-white hover:bg-[#7C3AED] inline-flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap"
                  >
                    <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">{isSw ? 'Toka Muda' : 'Exit Temp'}</span>
                  </button>
                )
              ) : (
                onStartTemporaryChat && (
                  <button
                    type="button"
                    onClick={onStartTemporaryChat}
                    title={isSw ? 'Mazungumzo ya Muda (hayahifadhiwi)' : 'Temporary Chat (not saved)'}
                    aria-label={isSw ? 'Mazungumzo ya Muda' : 'Temporary Chat'}
                    className="min-h-[30px] min-w-[30px] px-2 rounded-lg border border-slate-200 dark:border-white/12 text-slate-600 dark:text-slate-300 hover:border-[#8B5CF6]/50 hover:text-[#6D28D9] dark:hover:text-[#C4B5FD] inline-flex items-center justify-center gap-1 text-[11px] font-medium whitespace-nowrap"
                  >
                    <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden lg:inline">{isSw ? 'Muda' : 'Temp'}</span>
                  </button>
                )
              )}
            </div>
          </div>
        </div>
      )}

      {/* Temporary Chat Privacy Banner */}
      {session?.isTemporary && (
        <div className="px-3.5 sm:px-6 py-2 bg-[#8B5CF6]/12 border-b border-[#8B5CF6]/30 shrink-0">
          <div className="max-w-3xl mx-auto flex items-center justify-center gap-2 text-xs text-[#4C1D95] dark:text-[#DDD6FE] text-center">
            <EyeOff className="w-3.5 h-3.5 shrink-0 text-[#8B5CF6]" aria-hidden="true" />
            <span>
              {isSw
                ? 'Mazungumzo ya Muda — hayahifadhiwi kwenye historia wala hayatumi Kumbukumbu.'
                : "Temporary Chat — won't be saved to history or use Memory."}
            </span>
          </div>
        </div>
      )}

      {/* Compact Live Human Avatar Companion Bar (shown during active chats when enabled) */}
      {messages.length > 0 && avatarVisible && (
        <div className="px-3.5 sm:px-6 py-2 border-b border-slate-200 dark:border-white/10 bg-white/92 dark:bg-[#0D1736]/95 backdrop-blur-sm shrink-0">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <HumanAvatar
                gender={avatarGender}
                mode={avatarMode}
                lipSync={ttsState.frame}
                size={ttsState.speaking || isDictating ? 'md' : 'sm'}
                expressionCommand={expressionCmd}
                expressionSeq={expressionSeq}
                label={AVATAR_PROFILES[avatarGender].label[language]}
              />
              <div className="min-w-0">
                <p className="font-display text-xs sm:text-sm font-semibold text-slate-950 dark:text-white truncate">
                  ALPHANOVA AI
                </p>
                <p
                  className={`text-[11px] font-medium truncate ${
                    ttsState.speaking
                      ? 'text-[#2563EB] dark:text-[#22D3EE]'
                      : isDictating
                      ? 'text-[#059669] dark:text-[#19BFA5]'
                      : isStreaming
                      ? 'text-[#7C3AED] dark:text-[#8B5CF6]'
                      : 'text-slate-500 dark:text-slate-300'
                  }`}
                >
                  {avatarStatusLabel}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onOpenVoice}
                aria-label={isSw ? 'Mazungumzo ya sauti' : 'Live Voice Chat'}
                title={isSw ? 'Mazungumzo ya sauti' : 'Live Voice Chat'}
                className="min-h-[34px] px-2.5 rounded-lg bg-[#3978F6]/15 border border-[#3978F6]/40 text-[#1D4ED8] dark:text-white hover:bg-[#3978F6]/25 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Mic className="w-3.5 h-3.5 text-[#3978F6]" aria-hidden="true" />
                <span className="hidden sm:inline">{isSw ? 'Sauti' : 'Voice'}</span>
              </button>
              {onOpenFullScreenAvatar && (
                <button
                  type="button"
                  onClick={onOpenFullScreenAvatar}
                  title={isSw ? 'Skrini Kamili' : 'Full-Screen Avatar'}
                  aria-label={isSw ? 'Fungua Avatar Skrini Kamili' : 'Open Full-Screen Avatar'}
                  className="min-h-[34px] min-w-[34px] rounded-lg border border-[#8B5CF6]/45 bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 text-[#6D28D9] dark:text-white flex items-center justify-center"
                >
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onSelectAvatarGender(avatarGender === 'female' ? 'male' : 'female')}
                title={isSw ? 'Badili Avatar' : 'Switch Avatar'}
                aria-label={isSw ? 'Badili Avatar' : 'Switch Avatar'}
                className="hidden sm:inline-flex min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 items-center whitespace-nowrap"
              >
                {AVATAR_PROFILES[avatarGender].shortLabel[language]}
              </button>
              {onClearChat && (
                confirmClearChat ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onClearChat();
                        setConfirmClearChat(false);
                      }}
                      className="min-h-[34px] px-2 rounded-lg bg-red-600 text-white text-[11px] font-semibold hover:bg-red-500 whitespace-nowrap"
                    >
                      {isSw ? 'Futa' : 'Clear'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearChat(false)}
                      aria-label={isSw ? 'Ghairi' : 'Cancel'}
                      className="min-h-[34px] min-w-[30px] rounded-lg border border-slate-300 dark:border-white/15 text-slate-600 dark:text-slate-300 flex items-center justify-center"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearChat(true)}
                    title={isSw ? 'Futa mazungumzo ya sasa' : 'Clear Chat'}
                    aria-label={isSw ? 'Futa mazungumzo ya sasa' : 'Clear Chat'}
                    className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/5 hover:text-red-600 dark:hover:text-red-300 text-slate-600 dark:text-slate-300 flex items-center justify-center"
                  >
                    <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )
              )}
              <button
                type="button"
                onClick={() => onToggleAvatarVisible(false)}
                title={isSw ? 'Ficha Avatar' : 'Hide Avatar'}
                aria-label={isSw ? 'Ficha Avatar' : 'Hide Avatar'}
                className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white flex items-center justify-center"
              >
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Slim Restore & Clear Bar when avatar is hidden during active chat */}
      {messages.length > 0 && !avatarVisible && (
        <div className="px-3.5 sm:px-6 pt-2 flex justify-end shrink-0">
          <div className="w-full max-w-3xl mx-auto flex items-center justify-end gap-2">
            {onClearChat && (
              confirmClearChat ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClearChat();
                      setConfirmClearChat(false);
                    }}
                    className="min-h-[30px] px-2.5 rounded-lg bg-red-600 text-white text-[11px] font-semibold"
                  >
                    {isSw ? 'Thibitisha Futa' : 'Confirm Clear'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearChat(false)}
                    className="min-h-[30px] px-2 rounded-lg border border-slate-300 dark:border-white/15 text-[11px]"
                  >
                    {isSw ? 'Ghairi' : 'Cancel'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearChat(true)}
                  className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#16244E]/80 text-[11px] font-medium text-slate-600 dark:text-slate-200 hover:text-red-600 dark:hover:text-red-300 inline-flex items-center gap-1.5"
                >
                  <Eraser className="w-3 h-3" aria-hidden="true" />
                  <span>{isSw ? 'Futa Chat' : 'Clear Chat'}</span>
                </button>
              )
            )}
            <button
              type="button"
              onClick={() => onToggleAvatarVisible(true)}
              className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#16244E]/80 hover:bg-slate-100 dark:hover:bg-[#1C2D60] text-[11px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
            >
              <Eye className="w-3 h-3 text-[#19BFA5]" aria-hidden="true" />
              <span>{isSw ? 'Onyesha Avatar' : 'Show Avatar'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Scrollable Chat & Welcome Stage */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScrollContainer}
        className={`flex-1 overflow-y-auto px-3.5 sm:px-6 ${
          messages.length === 0 ? 'alphanova-hero-gradient flex flex-col' : 'py-5 sm:py-7'
        }`}
      >
        <div
          className={`w-full max-w-3xl mx-auto ${
            messages.length === 0 ? 'flex-1 flex flex-col justify-center py-6 sm:py-10 gap-8' : ''
          }`}
        >
          {messages.length === 0 ? (
            <>
              <div className="flex flex-col items-center text-center space-y-5">
                {avatarVisible ? (
                  <div className="flex flex-col items-center gap-3">
                    <button
                      type="button"
                      onClick={onOpenVoice}
                      aria-label={isSw ? 'Anza mazungumzo ya sauti' : 'Start live voice chat'}
                      className="rounded-3xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3978F6]"
                    >
                      <HumanAvatar
                        gender={avatarGender}
                        mode={avatarMode}
                        lipSync={ttsState.frame}
                        size="lg"
                        expressionCommand={expressionCmd}
                        expressionSeq={expressionSeq}
                        label={AVATAR_PROFILES[avatarGender].label[language]}
                      />
                    </button>

                    <div className="inline-flex flex-wrap items-center justify-center gap-1 p-1 rounded-xl bg-white/90 dark:bg-[#0B1430]/80 border border-slate-200 dark:border-white/12 shadow-xs">
                      {(['female', 'male'] as AvatarGender[]).map((g) => {
                        const active = avatarGender === g;
                        return (
                          <button
                            key={g}
                            type="button"
                            onClick={() => onSelectAvatarGender(g)}
                            aria-pressed={active}
                            className={`min-h-[30px] px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                              active
                                ? 'bg-[#8B5CF6] text-white'
                                : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/6 dark:hover:bg-white/10'
                            }`}
                          >
                            {AVATAR_PROFILES[g].shortLabel[language]}
                          </button>
                        );
                      })}
                      {onOpenFullScreenAvatar && (
                        <button
                          type="button"
                          onClick={onOpenFullScreenAvatar}
                          aria-label={isSw ? 'Fungua Avatar Skrini Kamili' : 'Open Full-Screen Avatar'}
                          title={isSw ? 'Skrini Kamili' : 'Full Screen'}
                          className="min-h-[30px] px-2.5 rounded-lg bg-[#3978F6]/15 hover:bg-[#3978F6]/25 border border-[#3978F6]/40 text-[#1D4ED8] dark:text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                        >
                          <Maximize2 className="w-3 h-3" aria-hidden="true" />
                          <span>{isSw ? 'Skrini Kamili' : 'Full Screen'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onToggleAvatarVisible(false)}
                        aria-label={isSw ? 'Ficha Avatar' : 'Hide Avatar'}
                        title={isSw ? 'Ficha Avatar' : 'Hide Avatar'}
                        className="min-h-[30px] min-w-[30px] rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/6 dark:hover:bg-white/10 flex items-center justify-center"
                      >
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2.5">
                    <BrandMark size="lg" variant="transparent" className="h-20 w-20 drop-shadow-[0_12px_28px_rgba(57,120,246,0.3)]" />
                    <button
                      type="button"
                      onClick={() => onToggleAvatarVisible(true)}
                      className="min-h-[30px] px-3 rounded-lg border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/5 hover:bg-white dark:hover:bg-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#19BFA5]" aria-hidden="true" />
                      <span>{isSw ? 'Onyesha Avatar' : 'Show Avatar'}</span>
                    </button>
                  </div>
                )}

                <div className="space-y-2.5 max-w-xl">
                  <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
                    {isSw ? 'Habari! Ninawezaje kukusaidia leo?' : 'Hello! How can I help you today?'}
                  </h1>
                  <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg mx-auto">
                    {isSw
                      ? 'Uliza swali lolote kwa Kiswahili au Kiingereza, pakia picha au nyaraka, piga picha kwa kamera, au tumia sauti na eneo lako.'
                      : 'Ask anything in English or Kiswahili, upload images or documents, use your camera, or talk with live voice and location insights.'}
                  </p>
                </div>

                <div className="pt-0.5 flex flex-wrap items-center justify-center gap-2">
                  <LanguageSelector language={language} onChange={onLanguageChange} compact />
                </div>

                {/* Quick-action ChatGPT capability chips */}
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1 max-w-4xl">
                  {onChangeChatMode && (
                    <>
                      <button
                        type="button"
                        onClick={() => onChangeChatMode('search')}
                        className={`min-h-[34px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                          chatMode === 'search'
                            ? 'bg-[#19BFA5] text-[#0B1430] border-[#19BFA5]'
                            : 'bg-white/90 dark:bg-[#16244E]/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/12 hover:border-[#19BFA5]'
                        }`}
                      >
                        <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isSw ? 'Tafuta Mtandaoni' : 'Web Search'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeChatMode('reasoning')}
                        className={`min-h-[34px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                          chatMode === 'reasoning'
                            ? 'bg-[#8B5CF6] text-white border-[#8B5CF6]'
                            : 'bg-white/90 dark:bg-[#16244E]/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/12 hover:border-[#8B5CF6]'
                        }`}
                      >
                        <Brain className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isSw ? 'Fikra za Kina' : 'Reasoning'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeChatMode('research')}
                        className={`min-h-[34px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                          chatMode === 'research'
                            ? 'bg-[#22D3EE] text-[#0B1430] border-[#22D3EE]'
                            : 'bg-white/90 dark:bg-[#16244E]/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/12 hover:border-[#22D3EE]'
                        }`}
                      >
                        <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isSw ? 'Utafiti' : 'Deep Research'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeChatMode('canvas')}
                        className={`min-h-[34px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                          chatMode === 'canvas'
                            ? 'bg-[#FBBF24] text-[#0B1430] border-[#FBBF24]'
                            : 'bg-white/90 dark:bg-[#16244E]/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/12 hover:border-[#FBBF24]'
                        }`}
                      >
                        <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Canvas</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeChatMode('tutor')}
                        className={`min-h-[34px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                          chatMode === 'tutor'
                            ? 'bg-[#10B981] text-[#071024] border-[#10B981]'
                            : 'bg-white/90 dark:bg-[#16244E]/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/12 hover:border-[#10B981]'
                        }`}
                      >
                        <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isSw ? 'Mwalimu' : 'Study Tutor'}</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (onGenerateImageInChat) {
                        setComposerMode('generate');
                        setTimeout(() => textareaRef.current?.focus(), 40);
                      } else {
                        onOpenImageStudio();
                      }
                    }}
                    className="min-h-[34px] px-3 rounded-xl border bg-white/90 dark:bg-[#16244E]/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/12 hover:border-[#3978F6] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#3978F6]" aria-hidden="true" />
                    <span>{isSw ? 'Tengeneza Picha' : 'Create Image'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                {prompts.slice(0, 4).map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSendMessage(item.prompt)}
                    className={`text-left p-4 rounded-2xl border transition-all active:scale-[0.99] group bg-white dark:bg-[#16244E]/90 shadow-xs ${
                      idx === 0
                        ? 'border-[#3978F6]/35 hover:border-[#3978F6]'
                        : idx === 1
                        ? 'border-[#8B5CF6]/35 hover:border-[#8B5CF6]'
                        : idx === 2
                        ? 'border-[#22D3EE]/40 hover:border-[#22D3EE]'
                        : 'border-[#FBBF24]/40 hover:border-[#19BFA5]'
                    }`}
                  >
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                      {item.category}
                    </p>
                    <p className="font-display text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                      {item.title}
                    </p>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="space-y-6">
              {messages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const isLastAssistant = !isUser && idx === messages.length - 1;

                if (isUser) {
                  const isEditingThis = editingMsgId === msg.id;
                  return (
                    <section
                      key={msg.id}
                      aria-label={t.chat.youLabel}
                      className="group flex flex-col items-end gap-1.5"
                    >
                      <div className="max-w-[92%] sm:max-w-[80%] w-fit rounded-2xl rounded-tr-sm an-user-bubble px-4 py-3 shadow-md space-y-2.5">
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="space-y-2">
                            {msg.attachments.map((att) => (
                              <div
                                key={att.id}
                                className="rounded-xl overflow-hidden border border-slate-200 bg-white"
                              >
                                {att.kind === 'image' && att.url ? (
                                  <div className="space-y-2">
                                    <img
                                      src={att.url}
                                      alt={att.name}
                                      className="max-h-72 w-auto max-w-full rounded-t-xl object-contain bg-[#F3F5FA]"
                                    />
                                    <div className="px-2.5 pb-2 flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-xs text-slate-600 truncate max-w-[160px]">
                                        {att.isEdited ? `${t.media.editedBadge} · ` : ''}
                                        {att.name}
                                      </span>
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        {onEditImageInChat && (
                                          <button
                                            type="button"
                                            onClick={() => startEditWithAttachment(att)}
                                            className="min-h-[30px] px-2.5 rounded-lg bg-[#8B5CF6] text-white hover:bg-[#7C3AED] text-xs font-semibold inline-flex items-center gap-1"
                                          >
                                            <Wand2 className="w-3 h-3" aria-hidden="true" />
                                            <span>{isSw ? 'Hariri AI' : 'AI Edit'}</span>
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setEditorTarget({ attachment: att, source: 'message' })
                                          }
                                          className="min-h-[30px] px-2.5 rounded-lg bg-[#101B3D] text-white hover:bg-[#1E3168] text-xs font-semibold inline-flex items-center gap-1"
                                        >
                                          <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                                          <span>{t.media.editAndDownload}</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => downloadMediaUrl(att.url!, att.name)}
                                          className="min-h-[30px] px-2.5 rounded-lg border border-slate-300 bg-white text-[#101B3D] hover:bg-slate-100 text-xs font-semibold inline-flex items-center gap-1"
                                        >
                                          <Download className="w-3 h-3" aria-hidden="true" />
                                          <span>{t.media.download}</span>
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                ) : att.kind === 'video' && att.url ? (
                                  <div className="space-y-2">
                                    <video
                                      src={att.url}
                                      controls
                                      playsInline
                                      className="max-h-72 w-full rounded-t-xl bg-black"
                                    />
                                    <div className="px-2.5 pb-2 flex items-center justify-between gap-2">
                                      <span className="text-xs text-slate-600 truncate">
                                        {att.name} · {formatFileSize(att.sizeBytes)}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => downloadMediaUrl(att.url!, att.name)}
                                        className="min-h-[30px] px-2.5 rounded-lg border border-slate-300 bg-white text-[#101B3D] hover:bg-slate-100 text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                                      >
                                        <Download className="w-3 h-3" aria-hidden="true" />
                                        <span>{t.media.download}</span>
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="px-3 py-2.5 flex items-center gap-2.5 text-xs text-slate-700">
                                    {att.kind === 'file' ? (
                                      <FileText className="w-4 h-4 shrink-0 text-[#3978F6]" aria-hidden="true" />
                                    ) : att.kind === 'video' ? (
                                      <Film className="w-4 h-4 shrink-0 text-[#8B5CF6]" aria-hidden="true" />
                                    ) : (
                                      <ImageIcon className="w-4 h-4 shrink-0 text-[#3978F6]" aria-hidden="true" />
                                    )}
                                    <div className="min-w-0">
                                      <p className="font-semibold text-[#101B3D] truncate">{att.name}</p>
                                      <p className="text-[11px] text-slate-500">
                                        {formatFileSize(att.sizeBytes)}
                                        {att.kind === 'file'
                                          ? isSw
                                            ? ' · Faili ya maandishi'
                                            : ' · Text file'
                                          : ` · ${t.media.savedLocallyUnavailable}`}
                                      </p>
                                    </div>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                        {isEditingThis ? (
                          <div className="space-y-2 min-w-[220px] sm:min-w-[340px]">
                            <textarea
                              value={editingDraft}
                              onChange={(e) => setEditingDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault();
                                  const cleaned = editingDraft.trim();
                                  if (cleaned && onEditMessage) {
                                    onEditMessage(msg.id, cleaned);
                                  }
                                  setEditingMsgId(null);
                                }
                                if (e.key === 'Escape') setEditingMsgId(null);
                              }}
                              rows={3}
                              autoFocus
                              aria-label={isSw ? 'Hariri ujumbe' : 'Edit message'}
                              className="w-full rounded-xl bg-white/15 dark:bg-white border border-white/25 dark:border-slate-300 px-3 py-2 text-sm text-white dark:text-[#101B3D] focus:outline-none focus:ring-2 focus:ring-[#3978F6] resize-y"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingMsgId(null)}
                                className="min-h-[32px] px-3 rounded-lg bg-white/15 dark:bg-slate-200 text-white dark:text-[#101B3D] text-xs font-medium"
                              >
                                {isSw ? 'Ghairi' : 'Cancel'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const cleaned = editingDraft.trim();
                                  if (cleaned && onEditMessage) {
                                    onEditMessage(msg.id, cleaned);
                                  }
                                  setEditingMsgId(null);
                                }}
                                disabled={!editingDraft.trim() || isStreaming}
                                className="min-h-[32px] px-3 rounded-lg alphanova-gradient text-white text-xs font-semibold disabled:opacity-50"
                              >
                                {isSw ? 'Hifadhi & Tuma Tena' : 'Save & Resend'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          msg.content && (
                            <p className="text-[0.95rem] leading-relaxed whitespace-pre-wrap break-words">
                              {msg.content}
                            </p>
                          )
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 px-1">
                        {onEditMessage && !isEditingThis && !isStreaming && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMsgId(msg.id);
                              setEditingDraft(msg.content);
                            }}
                            aria-label={isSw ? 'Hariri na tuma tena' : 'Edit and resend message'}
                            title={isSw ? 'Hariri na tuma tena' : 'Edit & resend'}
                            className="min-h-[26px] px-2 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/6 dark:hover:bg-white/10 inline-flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity"
                          >
                            <Pencil className="w-3 h-3" aria-hidden="true" />
                            <span>{isSw ? 'Hariri' : 'Edit'}</span>
                          </button>
                        )}
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {t.chat.youLabel} · {formatTime(msg.createdAt, language)}
                        </span>
                      </div>
                    </section>
                  );
                }

                return (
                  <section
                    key={msg.id}
                    aria-label={t.chat.assistantLabel}
                    className="flex items-start gap-3"
                  >
                    <div className="pt-0.5 hidden sm:block shrink-0">
                      <BrandMark size="sm" />
                    </div>
                    <div className="flex-1 min-w-0 space-y-2">
                      <div
                        className={`rounded-2xl rounded-tl-sm px-4 py-3.5 sm:px-5 sm:py-4 space-y-3 shadow-xs border ${
                          msg.isError
                            ? 'bg-red-50 dark:bg-red-950/45 border-red-300 dark:border-red-400/40'
                            : 'bg-white dark:bg-[#16244E] border-slate-200 dark:border-white/10'
                        }`}
                      >
                        {msg.imageProgress && (
                          <div className="space-y-3" role="status" aria-live="polite">
                            <div className="w-full max-w-sm aspect-square sm:aspect-[4/3] rounded-xl bg-gradient-to-br from-[#3978F6]/15 via-[#8B5CF6]/15 to-[#19BFA5]/15 border border-[#3978F6]/30 flex flex-col items-center justify-center gap-3 p-5 text-center animate-pulse">
                              <div className="w-12 h-12 rounded-2xl alphanova-gradient flex items-center justify-center text-white shadow-md">
                                <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />
                              </div>
                              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                {msg.imageProgress.label}
                              </p>
                              <div className="w-40 h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                                <div className="h-full w-2/3 rounded-full alphanova-gradient" />
                              </div>
                            </div>
                          </div>
                        )}
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="space-y-2">
                            {msg.attachments.map((att) => {
                              if (att.kind === 'video' && att.url) {
                                return (
                                  <div
                                    key={att.id}
                                    className="rounded-xl overflow-hidden border border-slate-200 dark:border-white/15 bg-black"
                                  >
                                    <video
                                      src={att.url}
                                      controls
                                      playsInline
                                      className="max-h-96 w-full object-contain mx-auto"
                                    />
                                    <div className="px-3 py-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 bg-[#0B1430]/95">
                                      <span className="text-xs text-slate-200 truncate max-w-[200px] inline-flex items-center gap-1.5">
                                        <Film className="w-3.5 h-3.5 text-[#22D3EE] shrink-0" aria-hidden="true" />
                                        <span className="truncate">{att.name}</span>
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => downloadMediaUrl(att.url!, att.name)}
                                        className="min-h-[34px] px-3 rounded-lg alphanova-gradient text-white hover:opacity-95 text-xs font-semibold inline-flex items-center gap-1.5"
                                      >
                                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>{isSw ? 'Pakua WebM' : 'Download WebM'}</span>
                                      </button>
                                    </div>
                                  </div>
                                );
                              }
                              if (att.kind !== 'image' || !att.url) return null;
                              const originalUrl = msg.imageMeta?.sourceAttachment?.url;
                              const showingOriginal = Boolean(
                                originalUrl && comparingOriginalIds[msg.id]
                              );
                              return (
                                <div
                                  key={att.id}
                                  className="rounded-xl overflow-hidden border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-[#0B1430]"
                                >
                                  <div className="relative">
                                    <img
                                      src={showingOriginal ? originalUrl! : att.url}
                                      alt={showingOriginal ? (isSw ? 'Picha ya awali' : 'Original image') : att.name}
                                      className="max-h-96 w-auto max-w-full object-contain mx-auto"
                                    />
                                    {originalUrl && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setComparingOriginalIds((prev) => ({
                                            ...prev,
                                            [msg.id]: !prev[msg.id],
                                          }))
                                        }
                                        className="absolute top-2.5 left-2.5 min-h-[28px] px-2.5 rounded-lg bg-[#101B3D]/85 hover:bg-[#101B3D] text-white border border-white/20 text-[11px] font-semibold backdrop-blur-sm transition-colors"
                                      >
                                        {showingOriginal
                                          ? isSw
                                            ? 'Kabla (Onyesha Baada)'
                                            : 'Before (Show After)'
                                          : isSw
                                          ? 'Baada (Onyesha Kabla)'
                                          : 'After (Show Before)'}
                                      </button>
                                    )}
                                  </div>
                                  <div className="px-3 py-2.5 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 bg-white/80 dark:bg-[#0B1430]/90">
                                    <span className="text-xs text-slate-600 dark:text-slate-300 truncate max-w-[180px]">
                                      {att.isEdited ? `${t.media.editedBadge} · ` : ''}
                                      {att.name}
                                    </span>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {onCreateMotionVideo && (
                                        <button
                                          type="button"
                                          onClick={() => onCreateMotionVideo(att, msg.content || att.name)}
                                          title={isSw ? 'Tengeneza Motion Clip ya WebM bure (bila maandishi)' : 'Build a free silent WebM motion clip'}
                                          className="min-h-[34px] px-2.5 rounded-lg border border-[#22D3EE]/45 bg-[#22D3EE]/12 text-[#0E7490] dark:text-[#67E8F9] hover:bg-[#22D3EE]/20 text-xs font-semibold inline-flex items-center gap-1.5"
                                        >
                                          <Film className="w-3.5 h-3.5" aria-hidden="true" />
                                          <span>{isSw ? 'Video Fupi' : 'Motion Clip'}</span>
                                        </button>
                                      )}
                                      {onEditImageInChat && (
                                        <button
                                          type="button"
                                          onClick={() => startEditWithAttachment(att)}
                                          className="min-h-[34px] px-2.5 rounded-lg border border-[#8B5CF6]/40 bg-[#8B5CF6]/12 text-[#6D28D9] dark:text-[#C4B5FD] hover:bg-[#8B5CF6]/20 text-xs font-semibold inline-flex items-center gap-1.5"
                                        >
                                          <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                                          <span>{isSw ? 'Hariri Tena' : 'Edit Again'}</span>
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEditorTarget({ attachment: att, source: 'message' })
                                        }
                                        className="min-h-[34px] px-2.5 rounded-lg border border-[#3978F6]/40 bg-[#3978F6]/10 text-[#1D4ED8] dark:text-[#93C5FD] hover:bg-[#3978F6]/20 text-xs font-semibold inline-flex items-center gap-1.5"
                                      >
                                        <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>{isSw ? 'Studio' : 'Studio'}</span>
                                      </button>
                                      {att.svgUrl && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            downloadMediaUrl(
                                              att.svgUrl!,
                                              att.name.replace(/\.png$/i, '.svg')
                                            )
                                          }
                                          className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-white/20 text-slate-800 dark:text-white hover:bg-slate-200 dark:hover:bg-white/10 text-xs font-semibold inline-flex items-center gap-1"
                                        >
                                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                          <span>SVG</span>
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => downloadMediaUrl(att.url!, att.name)}
                                        className="min-h-[34px] px-3 rounded-lg alphanova-gradient text-white hover:opacity-95 text-xs font-semibold inline-flex items-center gap-1.5"
                                      >
                                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>{att.svgUrl || att.isEdited ? (isSw ? 'Pakua PNG' : 'PNG') : t.media.download}</span>
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                        {msg.content ? (
                          <MessageContent
                            content={msg.content}
                            copyLabel={t.chat.copy}
                            copiedLabel={t.chat.copied}
                            onOpenCanvas={onOpenCanvas}
                          />
                        ) : msg.imageProgress ? null : isStreaming && isLastAssistant ? (
                          <div
                            className="flex items-center gap-3 py-1 text-sm text-slate-700 dark:text-slate-200"
                            role="status"
                            aria-live="polite"
                          >
                            <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
                              <span className="w-2 h-2 rounded-full bg-[#3978F6] typing-dot" />
                              <span className="w-2 h-2 rounded-full bg-[#8B5CF6] typing-dot typing-dot-2" />
                              <span className="w-2 h-2 rounded-full bg-[#19BFA5] typing-dot typing-dot-3" />
                            </div>
                            <span>
                              {waitingForVideo
                                ? t.media.analyzingVideo
                                : waitingForImage
                                ? t.media.analyzingImage
                                : t.chat.thinking}
                            </span>
                          </div>
                        ) : !msg.attachments?.length ? (
                          <p className="text-sm text-slate-500 dark:text-slate-400">
                            {t.chat.connectionErrorTitle}
                          </p>
                        ) : null}

                        {msg.isError && msg.imageMeta && (
                          <div className="flex flex-wrap items-center gap-2 pt-1.5">
                            {msg.imageMeta.requiresPaidKey && onGenerateImageInChat && (
                              FREE_ALTERNATIVE_STYLES.map((st) => (
                                <button
                                  key={st.id}
                                  type="button"
                                  onClick={() =>
                                    onGenerateImageInChat(
                                      msg.imageMeta!.prompt,
                                      st.id,
                                      (msg.imageMeta!.aspectRatio as ImageGenAspectRatio) || '1:1'
                                    )
                                  }
                                  className="min-h-[34px] px-3 rounded-lg border border-[#3978F6]/45 bg-white dark:bg-[#101B3D] text-[#1D4ED8] dark:text-[#93C5FD] hover:bg-[#3978F6]/15 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                                >
                                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>{isSw ? st.sw : st.en}</span>
                                </button>
                              ))
                            )}
                            {msg.imageMeta.requiresAuth && (
                              <button
                                type="button"
                                onClick={onOpenAuth}
                                className="min-h-[36px] px-3.5 rounded-lg alphanova-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5"
                              >
                                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{isSw ? 'Ingia Sasa' : 'Sign In'}</span>
                              </button>
                            )}
                            {msg.imageMeta.requiresCredits && (
                              <button
                                type="button"
                                onClick={() => onOpenCredits(msg.content)}
                                className="min-h-[36px] px-3.5 rounded-lg bg-[#8B5CF6] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                              >
                                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{isSw ? 'Nunua Credits' : 'Get Credits'}</span>
                              </button>
                            )}
                            {!msg.imageMeta.requiresPaidKey &&
                              msg.imageMeta.mode === 'generate' &&
                              onGenerateImageInChat && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onGenerateImageInChat(
                                      msg.imageMeta!.prompt,
                                      (msg.imageMeta!.style as ImageGenStyle) || 'illustration',
                                      (msg.imageMeta!.aspectRatio as ImageGenAspectRatio) || '1:1'
                                    )
                                  }
                                  className="min-h-[36px] px-3.5 rounded-lg border border-red-300 dark:border-red-400/40 bg-white dark:bg-white/10 text-red-700 dark:text-red-100 text-xs font-semibold inline-flex items-center gap-1.5"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>{isSw ? 'Jaribu Tena' : 'Retry'}</span>
                                </button>
                              )}
                            {msg.imageMeta.mode === 'edit' &&
                              msg.imageMeta.sourceAttachment &&
                              onEditImageInChat && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onEditImageInChat(
                                      msg.imageMeta!.sourceAttachment!,
                                      msg.imageMeta!.prompt
                                    )
                                  }
                                  className="min-h-[36px] px-3.5 rounded-lg border border-red-300 dark:border-red-400/40 bg-white dark:bg-white/10 text-red-700 dark:text-red-100 text-xs font-semibold inline-flex items-center gap-1.5"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>{isSw ? 'Jaribu Tena' : 'Retry'}</span>
                                </button>
                              )}
                          </div>
                        )}
                        {msg.isError && msg.videoMeta?.requiresPaidKey && (
                          <div className="flex flex-wrap items-center gap-2 pt-1.5">
                            {msg.videoMeta.sourceAttachment?.url && onCreateMotionVideo && (
                              <button
                                type="button"
                                onClick={() =>
                                  onCreateMotionVideo(
                                    msg.videoMeta!.sourceAttachment!,
                                    msg.videoMeta!.prompt
                                  )
                                }
                                className="min-h-[36px] px-3.5 rounded-lg alphanova-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5"
                              >
                                <Film className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>
                                  {isSw
                                    ? 'Tengeneza Motion Clip (WebM bure)'
                                    : 'Create Free Motion Clip (WebM)'}
                                </span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                onSendMessage(
                                  isSw
                                    ? `Niandikie script fupi ya video (sekunde 30, hatua kwa hatua) kwa: ${msg.videoMeta!.prompt}`
                                    : `Write a concise 30-second video script with shot-by-shot visuals for: ${msg.videoMeta!.prompt}`
                                )
                              }
                              className="min-h-[36px] px-3.5 rounded-lg border border-[#3978F6]/45 bg-white dark:bg-[#101B3D] text-[#1D4ED8] dark:text-[#93C5FD] hover:bg-[#3978F6]/15 text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{isSw ? 'Andika Script ya Video' : 'Write Video Script'}</span>
                            </button>
                          </div>
                        )}
                        {/* Grounded Web Search / Deep Research Sources */}
                        {msg.sources && msg.sources.length > 0 && (
                          <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 space-y-2">
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                              <Globe className="w-3.5 h-3.5 text-[#19BFA5]" aria-hidden="true" />
                              <span>
                                {isSw
                                  ? `Vyanzo (${msg.sources.length})`
                                  : `Sources (${msg.sources.length})`}
                              </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {msg.sources
                                .filter((src) => /^https?:\/\//i.test(src.url))
                                .map((src, sIdx) => {
                                  const host = getSafeHostname(src.url);
                                  return (
                                    <a
                                      key={`${src.url}-${sIdx}`}
                                      href={src.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="group flex items-start justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#0B1430]/75 border border-slate-200 dark:border-white/10 hover:border-[#19BFA5]/60 transition-colors"
                                    >
                                      <div className="min-w-0 space-y-0.5">
                                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate group-hover:text-[#0F766E] dark:group-hover:text-[#19BFA5]">
                                          {src.title || host}
                                        </p>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                          {host}
                                        </p>
                                      </div>
                                      <ExternalLink
                                        className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5 group-hover:text-[#19BFA5]"
                                        aria-hidden="true"
                                      />
                                    </a>
                                  );
                                })}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums inline-flex items-center gap-1.5">
                          {msg.chatMode && msg.chatMode !== 'fast' && (
                            <span className="text-[#3978F6] dark:text-[#22D3EE]">
                              {renderChatModeIcon(msg.chatMode, 'w-3 h-3')}
                            </span>
                          )}
                          <span>
                            {t.chat.assistantLabel} ·{' '}
                            {isStreaming && isLastAssistant && msg.content
                              ? t.chat.sendingHint
                              : formatTime(msg.createdAt, language)}
                          </span>
                        </span>

                        {msg.content && !(isStreaming && isLastAssistant) && (
                          <div className="flex flex-wrap items-center gap-0.5 sm:gap-1">
                            <VoiceListenButton
                              text={msg.content}
                              language={language}
                              voice={matchedVoice}
                            />
                            <button
                              type="button"
                              onClick={() => handleCopyMessage(msg.id, msg.content)}
                              className="min-h-[32px] px-2 py-1 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/6 dark:hover:bg-white/10 inline-flex items-center gap-1 transition-colors"
                            >
                              {copiedId === msg.id ? (
                                <Check className="w-3.5 h-3.5 text-[#19BFA5]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span className="hidden sm:inline">
                                {copiedId === msg.id ? t.chat.copied : t.chat.copy}
                              </span>
                            </button>
                            {onFeedback && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onFeedback(msg.id, msg.feedback === 'up' ? null : 'up')
                                  }
                                  aria-label={isSw ? 'Jibu zuri' : 'Good response'}
                                  title={isSw ? 'Jibu zuri' : 'Good response'}
                                  aria-pressed={msg.feedback === 'up'}
                                  className={`min-h-[32px] min-w-[32px] rounded-md inline-flex items-center justify-center transition-colors ${
                                    msg.feedback === 'up'
                                      ? 'text-[#059669] dark:text-[#19BFA5] bg-[#19BFA5]/15'
                                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/6 dark:hover:bg-white/10'
                                  }`}
                                >
                                  <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onFeedback(msg.id, msg.feedback === 'down' ? null : 'down')
                                  }
                                  aria-label={isSw ? 'Jibu baya' : 'Bad response'}
                                  title={isSw ? 'Jibu baya' : 'Bad response'}
                                  aria-pressed={msg.feedback === 'down'}
                                  className={`min-h-[32px] min-w-[32px] rounded-md inline-flex items-center justify-center transition-colors ${
                                    msg.feedback === 'down'
                                      ? 'text-red-600 dark:text-red-400 bg-red-500/15'
                                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/6 dark:hover:bg-white/10'
                                  }`}
                                >
                                  <ThumbsDown className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </>
                            )}
                            {onOpenCanvas && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenCanvas({
                                    title: session?.title || (isSw ? 'Rasimu ya Canvas' : 'Canvas Draft'),
                                    docLanguage: 'markdown',
                                    content: msg.content,
                                  })
                                }
                                title={isSw ? 'Fungua kwenye Canvas' : 'Open in Canvas'}
                                aria-label={isSw ? 'Fungua kwenye Canvas' : 'Open in Canvas'}
                                className="min-h-[32px] min-w-[32px] rounded-md text-slate-500 dark:text-slate-400 hover:text-[#B45309] dark:hover:text-[#FBBF24] hover:bg-slate-900/6 dark:hover:bg-white/10 inline-flex items-center justify-center transition-colors"
                              >
                                <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                            {onSaveMemory && !session?.isTemporary && (
                              <button
                                type="button"
                                onClick={() => {
                                  const snippet = msg.content.replace(/\s+/g, ' ').trim().slice(0, 220);
                                  if (!snippet) return;
                                  onSaveMemory(snippet);
                                  setRememberedId(msg.id);
                                  setTimeout(() => setRememberedId(null), 1800);
                                }}
                                title={isSw ? 'Hifadhi kwenye Kumbukumbu' : 'Save to Memory'}
                                aria-label={isSw ? 'Hifadhi kwenye Kumbukumbu' : 'Save to Memory'}
                                className="min-h-[32px] min-w-[32px] rounded-md text-slate-500 dark:text-slate-400 hover:text-[#6D28D9] dark:hover:text-[#C4B5FD] hover:bg-slate-900/6 dark:hover:bg-white/10 inline-flex items-center justify-center transition-colors"
                              >
                                {rememberedId === msg.id ? (
                                  <Check className="w-3.5 h-3.5 text-[#19BFA5]" aria-hidden="true" />
                                ) : (
                                  <Brain className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                              </button>
                            )}
                            {onBranchFromMessage && !session?.isTemporary && (
                              <button
                                type="button"
                                onClick={() => onBranchFromMessage(msg.id)}
                                title={isSw ? 'Tengeneza tawi la mazungumzo' : 'Branch in new chat'}
                                aria-label={isSw ? 'Tengeneza tawi la mazungumzo' : 'Branch in new chat'}
                                className="min-h-[32px] min-w-[32px] rounded-md text-slate-500 dark:text-slate-400 hover:text-[#1D4ED8] dark:hover:text-[#22D3EE] hover:bg-slate-900/6 dark:hover:bg-white/10 inline-flex items-center justify-center transition-colors"
                              >
                                <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                            {isLastAssistant && (
                              <button
                                type="button"
                                onClick={onRegenerate}
                                className="min-h-[32px] px-2 py-1 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/6 dark:hover:bg-white/10 inline-flex items-center gap-1 transition-colors"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">{t.chat.regenerate}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </section>
                );
              })}
              <div ref={scrollEndRef} />
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mt-5 rounded-xl bg-red-950/70 border border-red-400/40 px-4 py-3 flex items-start justify-between gap-3 text-sm text-red-100"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-semibold text-white">{t.chat.connectionErrorTitle}</p>
                  <p className="text-red-100/90 leading-relaxed">{errorMessage}</p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={onRegenerate}
                    className="min-h-[36px] px-3 rounded-lg bg-white text-[#101B3D] text-xs font-semibold hover:bg-slate-100 whitespace-nowrap"
                  >
                    {t.chat.retry}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onDismissError}
                  aria-label={t.chat.cancelEdit}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-red-200 hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Floating Scroll-to-Bottom Button for long conversations */}
      {showScrollBottom && (
        <div className="relative z-20 flex justify-center -mt-12 mb-2 pointer-events-none">
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            aria-label={isSw ? 'Shuka chini' : 'Scroll to latest message'}
            title={isSw ? 'Shuka chini' : 'Scroll to bottom'}
            className="pointer-events-auto min-h-[38px] min-w-[38px] rounded-full bg-white dark:bg-[#16244E] border border-slate-300 dark:border-white/20 text-slate-800 dark:text-white shadow-lg hover:scale-105 active:scale-95 transition-transform flex items-center justify-center"
          >
            <ArrowDown className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Prominent Modern Bottom Composer */}
      <div className="px-3 sm:px-6 pb-3 sm:pb-5 pt-2 bg-gradient-to-t from-[#F3F5FA] via-[#F3F5FA] dark:from-[#101B3D] dark:via-[#101B3D] to-transparent shrink-0">
        <div className="max-w-3xl mx-auto space-y-2">
          {/* Media / File error */}
          {mediaError && (
            <div
              role="alert"
              className="rounded-xl bg-amber-950/80 border border-amber-400/40 px-3.5 py-2.5 flex items-start justify-between gap-2 text-xs text-amber-100"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="leading-relaxed">{mediaError}</span>
              </div>
              <button
                type="button"
                onClick={() => setMediaError(null)}
                aria-label={t.chat.cancelEdit}
                className="p-1 rounded-md text-amber-200 hover:bg-white/10 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Pending attachment previews */}
          {(pendingAttachments.length > 0 || isPreparingMedia) && (
            <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-2xl bg-[#16244E] border border-white/15">
              {isPreparingMedia && (
                <div className="px-3 py-2 rounded-xl bg-[#0B1430] border border-white/10 flex items-center gap-2 text-xs text-slate-200">
                  <Loader2 className="w-4 h-4 animate-spin text-[#3978F6]" />
                  <span>{t.media.processingAttachment}</span>
                </div>
              )}

              {pendingAttachments.map((att) => (
                <div
                  key={att.id}
                  className="relative flex items-center gap-2.5 p-1.5 pr-2.5 rounded-xl bg-[#0B1430] border border-white/15 max-w-full"
                >
                  {att.kind === 'image' && att.url ? (
                    <img
                      src={att.url}
                      alt={att.name}
                      className="w-11 h-11 rounded-lg object-cover shrink-0 border border-white/10"
                    />
                  ) : att.kind === 'video' ? (
                    <div className="w-14 h-11 rounded-lg overflow-hidden bg-black shrink-0 border border-white/10 flex items-center justify-center">
                      {att.url ? (
                        <video src={att.url} className="w-full h-full object-cover" muted />
                      ) : (
                        <Film className="w-4 h-4 text-[#8B5CF6]" aria-hidden="true" />
                      )}
                    </div>
                  ) : (
                    <div className="w-11 h-11 rounded-lg bg-[#3978F6]/20 border border-[#3978F6]/35 shrink-0 flex items-center justify-center">
                      <FileText className="w-5 h-5 text-[#3978F6]" aria-hidden="true" />
                    </div>
                  )}

                  <div className="min-w-0 max-w-[150px] sm:max-w-[200px]">
                    <p className="text-xs font-medium text-white truncate">{att.name}</p>
                    <p className="text-[11px] text-slate-400 tabular-nums">
                      {formatFileSize(att.sizeBytes)}
                    </p>
                  </div>

                  {att.kind === 'image' && att.url && (
                    <div className="flex items-center gap-1">
                      {onEditImageInChat && (
                        <button
                          type="button"
                          onClick={() => startEditWithAttachment(att)}
                          aria-label={isSw ? 'Hariri kwa AI' : 'Edit with AI'}
                          title={isSw ? 'Hariri kwa maelezo ya maandishi' : 'Edit with text instructions'}
                          className="min-h-[30px] px-2 flex items-center justify-center gap-1 rounded-lg bg-[#8B5CF6]/25 text-[#DDD6FE] hover:bg-[#8B5CF6]/40 text-[11px] font-semibold transition-colors"
                        >
                          <Wand2 className="w-3 h-3" aria-hidden="true" />
                          <span className="hidden sm:inline">{isSw ? 'AI' : 'Edit'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditorTarget({ attachment: att, source: 'pending' })}
                        aria-label={t.media.editAndDownload}
                        title={t.media.editAndDownload}
                        className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg bg-white/10 text-[#3978F6] hover:bg-white/20 transition-colors"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => removePendingAttachment(att.id)}
                    aria-label={t.media.removeAttachment}
                    className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg bg-white/10 text-slate-200 hover:bg-red-500/30 hover:text-red-100 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Active Location Indicator */}
          {userLocation && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#16244E] border border-[#19BFA5]/40 text-xs">
              <button
                type="button"
                onClick={() => setLocationModalOpen(true)}
                className="flex items-center gap-2 min-w-0 text-left hover:text-[#19BFA5] transition-colors"
              >
                <MapPin className="w-3.5 h-3.5 text-[#19BFA5] shrink-0" aria-hidden="true" />
                <span className="truncate font-medium text-white">{userLocation.label}</span>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setLocationModalOpen(true)}
                  className="px-2 py-1 rounded-lg text-[11px] font-medium text-[#19BFA5] hover:bg-white/10"
                >
                  {isSw ? 'Badili' : 'Change'}
                </button>
                {onSetLocation && (
                  <button
                    type="button"
                    onClick={() => onSetLocation(null)}
                    aria-label={isSw ? 'Ondoa eneo' : 'Remove location'}
                    className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Hidden native pickers for each real (+) menu tool */}
          <input
            ref={imageInputRef}
            type="file"
            accept={ACCEPTED_IMAGE_ATTR}
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_TEXT_FILE_ATTR}
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
          <input
            ref={videoInputRef}
            type="file"
            accept={ACCEPTED_VIDEO_ATTR}
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />

          {/* Main Spacious Composer with ONE expandable (+) button and Send on right */}
          <div ref={attachMenuRef} className="relative">
            {attachMenuOpen && (
              <div
                role="menu"
                aria-label={isSw ? 'Zana za kuambatisha' : 'Attachment tools'}
                className="animate-menu-pop absolute bottom-full left-0 mb-2.5 w-[272px] max-w-[calc(100vw-2rem)] rounded-2xl bg-[#16244E] border border-white/15 shadow-2xl shadow-black/45 p-2 z-30 space-y-1"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAttachMenuOpen(false);
                    setShowOtherOptions(false);
                    if (onGenerateImageInChat) {
                      setComposerMode('generate');
                      setTimeout(() => textareaRef.current?.focus(), 40);
                    } else {
                      onOpenImageStudio();
                    }
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl text-left text-sm font-medium text-white hover:bg-white/10 flex items-center gap-3 transition-colors"
                >
                  <span className="w-8 h-8 rounded-lg bg-[#8B5CF6]/25 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4 text-[#C4B5FD]" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <span className="block">{isSw ? 'Tengeneza Picha' : 'Generate Image'}</span>
                    <span className="block text-[11px] text-slate-400">
                      {isSw ? 'Logo, poster, mchoro (bure)' : 'Logos, posters & vector art'}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAttachMenuOpen(false);
                    imageInputRef.current?.click();
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl text-left text-sm font-medium text-white hover:bg-white/10 flex items-center gap-3 transition-colors"
                >
                  <span className="w-8 h-8 rounded-lg bg-[#3978F6]/20 flex items-center justify-center shrink-0">
                    <ImageIcon className="w-4 h-4 text-[#3978F6]" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <span className="block">{isSw ? 'Pakia Picha' : 'Upload Image'}</span>
                    <span className="block text-[11px] text-slate-400">
                      JPG, PNG, WEBP
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAttachMenuOpen(false);
                    setShowOtherOptions(false);
                    onOpenCamera();
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl text-left text-sm font-medium text-white hover:bg-white/10 flex items-center gap-3 transition-colors"
                >
                  <span className="w-8 h-8 rounded-lg bg-[#8B5CF6]/20 flex items-center justify-center shrink-0">
                    <Camera className="w-4 h-4 text-[#8B5CF6]" aria-hidden="true" />
                  </span>
                  <span>{isSw ? 'Kamera' : 'Camera'}</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAttachMenuOpen(false);
                    setShowOtherOptions(false);
                    setLocationModalOpen(true);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl text-left text-sm font-medium text-white hover:bg-white/10 flex items-center gap-3 transition-colors"
                >
                  <span className="w-8 h-8 rounded-lg bg-[#19BFA5]/20 flex items-center justify-center shrink-0">
                    <MapPin className="w-4 h-4 text-[#19BFA5]" aria-hidden="true" />
                  </span>
                  <span>{isSw ? 'Shiriki Eneo' : 'Share Location'}</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAttachMenuOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl text-left text-sm font-medium text-white hover:bg-white/10 flex items-center gap-3 transition-colors"
                >
                  <span className="w-8 h-8 rounded-lg bg-[#3978F6]/20 flex items-center justify-center shrink-0">
                    <Paperclip className="w-4 h-4 text-[#3978F6]" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <span className="block">{isSw ? 'Pakia Nyaraka' : 'Upload Document'}</span>
                    <span className="block text-[11px] text-slate-400">
                      TXT, MD, CSV, JSON, Code
                    </span>
                  </div>
                </button>

                <div className="border-t border-white/10 my-1" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => setShowOtherOptions((v) => !v)}
                  aria-expanded={showOtherOptions}
                  className="w-full min-h-[42px] px-3 rounded-xl text-left text-sm font-medium text-slate-200 hover:text-white hover:bg-white/10 flex items-center justify-between gap-2 transition-colors"
                >
                  <span className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                      <Plus className="w-4 h-4 text-slate-200" aria-hidden="true" />
                    </span>
                    <span>{isSw ? 'Viambatisho Vingine' : 'Other Attachments'}</span>
                  </span>
                  <ChevronRight
                    className={`w-4 h-4 text-slate-400 transition-transform ${
                      showOtherOptions ? 'rotate-90' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {showOtherOptions && (
                  <div className="pl-2 pt-1 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setAttachMenuOpen(false);
                        setShowOtherOptions(false);
                        videoInputRef.current?.click();
                      }}
                      className="w-full min-h-[38px] px-3 rounded-lg text-left text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 flex items-center gap-2.5"
                    >
                      <Film className="w-3.5 h-3.5 text-[#8B5CF6]" aria-hidden="true" />
                      <span>{isSw ? 'Pakia Video (MP4/MOV)' : 'Upload Video (MP4/MOV)'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={toggleDictation}
                      className="w-full min-h-[38px] px-3 rounded-lg text-left text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 flex items-center gap-2.5"
                    >
                      {isDictating ? (
                        <MicOff className="w-3.5 h-3.5 text-red-400" aria-hidden="true" />
                      ) : (
                        <Mic className="w-3.5 h-3.5 text-[#3978F6]" aria-hidden="true" />
                      )}
                      <span>{isSw ? 'Andika kwa Sauti' : 'Voice Dictation'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachMenuOpen(false);
                        setShowOtherOptions(false);
                        onOpenVoice();
                      }}
                      className="w-full min-h-[38px] px-3 rounded-lg text-left text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 flex items-center gap-2.5"
                    >
                      <Mic className="w-3.5 h-3.5 text-[#19BFA5]" aria-hidden="true" />
                      <span>{isSw ? 'Mazungumzo ya Sauti' : 'Live Voice Chat'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachMenuOpen(false);
                        setShowOtherOptions(false);
                        onOpenImageStudio();
                      }}
                      className="w-full min-h-[38px] px-3 rounded-lg text-left text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 flex items-center gap-2.5"
                    >
                      <Palette className="w-3.5 h-3.5 text-[#8B5CF6]" aria-hidden="true" />
                      <span>{isSw ? 'Tengeneza Picha (Bure)' : 'Image Generation'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachMenuOpen(false);
                        setShowOtherOptions(false);
                        onOpenMusic();
                      }}
                      className="w-full min-h-[38px] px-3 rounded-lg text-left text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 flex items-center gap-2.5"
                    >
                      <Music className="w-3.5 h-3.5 text-[#19BFA5]" aria-hidden="true" />
                      <span>{isSw ? 'Studio ya Muziki' : 'Music Studio'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {composerMode === 'generate' && (
              <div className="mb-2 p-2.5 rounded-2xl bg-white dark:bg-[#16244E] border border-[#8B5CF6]/40 shadow-sm space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD]">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {isSw
                        ? 'Tengeneza Picha · Bila maandishi kwa chaguo-msingi'
                        : 'Create Image · No text by default'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={onOpenImageStudio}
                      className="text-[11px] px-2 py-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"
                    >
                      {isSw ? 'Studio' : 'Studio'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setComposerMode('chat')}
                      aria-label={isSw ? 'Ondoka kwenye hali ya picha' : 'Exit image mode'}
                      className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {IN_CHAT_STYLES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setGenStyle(st.id)}
                      className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                        genStyle === st.id
                          ? 'bg-[#8B5CF6] text-white border-[#8B5CF6]'
                          : 'bg-slate-50 dark:bg-[#0B1430] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/12'
                      }`}
                    >
                      {isSw ? st.sw : st.en}
                      {st.id === 'realistic' && (
                        <span className="ml-1 opacity-75 text-[10px]">
                          {isSw ? '(Chaguo-msingi)' : '(Default)'}
                        </span>
                      )}
                    </button>
                  ))}
                  <span className="h-4 w-px bg-slate-200 dark:bg-white/15 mx-0.5 hidden sm:inline-block" />
                  {IN_CHAT_RATIOS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setGenRatio(r)}
                      className={`min-h-[28px] px-2 rounded-lg text-[11px] font-mono font-semibold border transition-colors ${
                        genRatio === r
                          ? 'bg-[#3978F6] text-white border-[#3978F6]'
                          : 'bg-slate-50 dark:bg-[#0B1430] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/12'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                {genStyle === 'realistic' && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-300/95 leading-snug">
                    {isSw
                      ? 'Picha halisi za DSLR zinahitaji paid API key (imezimwa kwa sasa). Mitindo mingine 4 (Katuni, Anime, 3D Render, Mchoro wa Kidijitali) inafanya kazi bure bila maandishi.'
                      : 'Photorealistic DSLR generation requires a paid API key (currently disabled). The other 4 styles (Cartoon, Anime, 3D Render, Digital Illustration) work free with no text.'}
                  </p>
                )}
              </div>
            )}

            {composerMode === 'edit' && (
              <div className="mb-2 px-3 py-2 rounded-2xl bg-white dark:bg-[#16244E] border border-[#3978F6]/40 shadow-sm flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  {editSourceAttachment?.url && (
                    <img
                      src={editSourceAttachment.url}
                      alt={editSourceAttachment.name}
                      className="w-9 h-9 rounded-lg object-cover border border-slate-200 dark:border-white/15 shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#1D4ED8] dark:text-[#7DD3FC] flex items-center gap-1.5">
                      <Wand2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{isSw ? 'Hariri Picha kwa Maandishi' : 'Edit Image with Instructions'}</span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-300 truncate">
                      {editSourceAttachment?.name ||
                        (isSw ? 'Andika marekebisho (mwangaza, crop, background...)' : 'Type edits (brighter, crop, remove background...)')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setComposerMode('chat');
                    setEditSourceAttachment(null);
                  }}
                  aria-label={isSw ? 'Ghairi kuhariri' : 'Cancel image edit'}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}

            <form
              onSubmit={handleFormSubmit}
              className="bg-white dark:bg-[#F3F5FA] text-[#101B3D] rounded-3xl p-2 sm:p-2.5 flex items-end gap-1.5 sm:gap-2 shadow-xl shadow-slate-900/10 dark:shadow-black/30 ring-1 ring-slate-300/80 dark:ring-white/20 focus-within:ring-2 focus-within:ring-[#3978F6] transition-shadow"
            >
              <button
                type="button"
                disabled={isStreaming || isPreparingMedia}
                onClick={() => {
                  setAttachMenuOpen((prev) => !prev);
                  setShowOtherOptions(false);
                }}
                aria-label={isSw ? 'Fungua zana za kuambatisha' : 'Open attachment tools'}
                aria-expanded={attachMenuOpen}
                className={`min-h-[42px] min-w-[42px] sm:min-h-[44px] sm:min-w-[44px] rounded-full flex items-center justify-center shrink-0 transition-all ${
                  attachMenuOpen
                    ? 'bg-[#8B5CF6] text-white rotate-45'
                    : 'bg-[#101B3D]/8 text-[#101B3D] hover:bg-[#101B3D] hover:text-white'
                }`}
              >
                <Plus className="w-5 h-5" aria-hidden="true" />
              </button>

              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  composerMode === 'generate'
                    ? isSw
                      ? 'Eleza logo, poster au mchoro unaotaka...'
                      : 'Describe the logo, poster, or graphic to create...'
                    : composerMode === 'edit'
                    ? isSw
                      ? 'Mf: fanya iwe angavu, crop 1:1, ondoa background...'
                      : 'e.g. make it brighter, square crop, remove background...'
                    : chatMode === 'search'
                    ? isSw
                      ? 'Tafuta habari za sasa mtandaoni...'
                      : 'Search the web for live answers with sources...'
                    : chatMode === 'research'
                    ? isSw
                      ? 'Andika mada ya utafiti wa kina...'
                      : 'Ask for an in-depth structured research report...'
                    : chatMode === 'reasoning'
                    ? isSw
                      ? 'Uliza tatizo la hesabu, kodi au mantiki...'
                      : 'Ask a complex logic, math, or architecture question...'
                    : chatMode === 'canvas'
                    ? isSw
                      ? 'Omba kodi, makala au HTML ya kuhariri kwenye Canvas...'
                      : 'Ask for code, HTML, or writing to edit in Canvas...'
                    : chatMode === 'tutor'
                    ? isSw
                      ? 'Uliza swali la hesabu, sayansi, Kiingereza au homework nikufundishe hatua kwa hatua...'
                      : 'Ask a math, science, English, or homework question to learn step by step...'
                    : isSw
                    ? 'Niulize chochote...'
                    : 'Message ALPHANOVA AI...'
                }
                aria-label={isSw ? 'Andika ujumbe wako' : 'Message ALPHANOVA AI'}
                className="flex-1 min-h-[42px] sm:min-h-[44px] max-h-[160px] py-2.5 px-1 bg-transparent text-[#101B3D] placeholder-slate-500 text-sm sm:text-[15px] leading-relaxed resize-none focus:outline-none"
              />

              <button
                type="button"
                disabled={isStreaming || isPreparingMedia}
                onClick={toggleDictation}
                aria-label={
                  isDictating
                    ? isSw
                      ? 'Simamisha sauti'
                      : 'Stop voice input'
                    : isSw
                    ? 'Ingiza ujumbe kwa sauti'
                    : 'Voice input'
                }
                title={
                  isDictating
                    ? isSw
                      ? 'Simamisha sauti'
                      : 'Stop listening'
                    : isSw
                    ? 'Sauti'
                    : 'Voice input'
                }
                className={`min-h-[42px] min-w-[42px] sm:min-h-[44px] sm:min-w-[44px] rounded-full flex items-center justify-center shrink-0 transition-all ${
                  isDictating
                    ? 'bg-red-600 text-white animate-pulse'
                    : 'bg-[#101B3D]/8 text-[#101B3D] hover:bg-[#3978F6] hover:text-white'
                }`}
              >
                {isDictating ? (
                  <MicOff className="w-4.5 h-4.5" aria-hidden="true" />
                ) : (
                  <Mic className="w-4.5 h-4.5" aria-hidden="true" />
                )}
              </button>

              {isStreaming ? (
                <button
                  type="button"
                  onClick={onStopStreaming}
                  aria-label={t.chat.stop}
                  className="min-h-[42px] min-w-[42px] sm:min-h-[44px] sm:min-w-[44px] rounded-full bg-red-600 text-white hover:bg-red-700 inline-flex items-center justify-center shrink-0 transition-colors"
                >
                  <Square className="w-4 h-4 fill-current" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!hasContentToSend || isPreparingMedia}
                  aria-label={t.chat.send}
                  className={`min-h-[42px] min-w-[42px] sm:min-h-[44px] sm:min-w-[44px] rounded-full inline-flex items-center justify-center shrink-0 transition-all ${
                    hasContentToSend && !isPreparingMedia
                      ? 'alphanova-gradient text-white hover:opacity-95 shadow-md shadow-[#3978F6]/30 active:scale-[0.96]'
                      : 'bg-[#101B3D]/15 text-[#101B3D]/40 cursor-not-allowed'
                  }`}
                >
                  <ArrowUp className="w-5 h-5" aria-hidden="true" />
                </button>
              )}
            </form>
          </div>

          <p className="text-center text-[11px] text-slate-500 dark:text-slate-400 px-2">
            {isDictating
              ? isSw
                ? 'Inasikiliza sauti yako... gusa maikrofoni kusimamisha.'
                : 'Listening... tap the microphone button to stop.'
              : isSw
              ? 'ALPHANOVA AI inaweza kufanya makosa. Hakikisha taarifa muhimu.'
              : 'ALPHANOVA AI can make mistakes. Verify important information.'}
          </p>
        </div>
      </div>

      <ImageEditModal
        open={Boolean(editorTarget)}
        language={language}
        attachment={editorTarget?.attachment ?? null}
        authUser={authUser}
        authToken={authToken}
        wallet={wallet}
        onClose={() => setEditorTarget(null)}
        onWalletUpdated={onWalletUpdated}
        onOpenCredits={onOpenCredits}
        onOpenAuth={onOpenAuth}
        onApplyEdited={(edited, captionNote) => {
          if (editorTarget?.source === 'pending') {
            setPendingAttachments((prev) =>
              prev.map((item) => (item.id === editorTarget.attachment.id ? edited : item))
            );
          } else {
            onSaveEditedImage(edited, captionNote);
          }
        }}
      />
      <LocationPermissionModal
        open={locationModalOpen}
        language={language}
        currentLocation={userLocation}
        onClose={() => setLocationModalOpen(false)}
        onSetLocation={(loc) => onSetLocation?.(loc)}
        onOpenFullMap={onNavigate ? () => onNavigate('location') : undefined}
      />
    </div>
  );
}
