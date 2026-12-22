import { useMemo, useState, type ReactNode } from 'react';
import {
  Archive,
  ArchiveRestore,
  Bot,
  Camera,
  Check,
  EyeOff,
  FolderKanban,
  FolderPlus,
  Gift,
  History,
  Home,
  Images,
  Info,
  LifeBuoy,
  MapPin,
  Maximize2,
  MessageSquare,
  Mic,
  Moon,
  Music,
  Palette,
  Pencil,
  Pin,
  PinOff,
  Plus,
  ScanEye,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type { ActiveView, AuthUser, ChatProject, ChatSession, Language } from '../types/chat';
import type { ThemeMode } from '../types/preferences';
import { TRANSLATIONS } from '../i18n/translations';
import { LanguageSelector } from './LanguageSelector';
import { BrandMark } from './BrandMark';
import { PWAInstallButton } from './PWAInstallButton';

interface SidebarProps {
  activeView: ActiveView;
  language: Language;
  authUser: AuthUser | null;
  sessions: ChatSession[];
  projects?: ChatProject[];
  activeProjectId?: string | null;
  activeSessionId: string | null;
  mobileOpen: boolean;
  desktopOpen: boolean;
  effectiveTheme: 'dark' | 'light';
  onChangeThemeMode: (mode: ThemeMode) => void;
  onCloseMobile: () => void;
  onNavigate: (view: ActiveView) => void;
  onSelectSession: (sessionId: string) => void;
  onSelectProject?: (projectId: string | null) => void;
  onCreateProject?: (name: string, instructions?: string) => void;
  onDeleteProject?: (projectId: string) => void;
  onNewChat: () => void;
  onStartTemporaryChat?: () => void;
  onRenameSession: (sessionId: string, newTitle: string) => void;
  onDeleteSession: (sessionId: string) => void;
  onArchiveSession: (sessionId: string, archived: boolean) => void;
  onPinSession?: (sessionId: string, pinned: boolean) => void;
  onLanguageChange: (lang: Language) => void;
  onOpenAuth: () => void;
  onOpenShare: () => void;
  onOpenVoice: () => void;
  onOpenMusic: () => void;
  onOpenImageStudio: () => void;
  onOpenCamera: () => void;
  onOpenFullScreenAvatar?: () => void;
}

function getDateBucket(timestamp: number): 'today' | 'yesterday' | 'earlier' {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  if (timestamp >= startOfToday) return 'today';
  if (timestamp >= startOfYesterday) return 'yesterday';
  return 'earlier';
}

interface MenuRowProps {
  label: string;
  icon: ReactNode;
  active?: boolean;
  accent?: 'blue' | 'purple' | 'emerald' | 'neutral';
  onClick: () => void;
  trailing?: ReactNode;
}

function MenuRow({
  label,
  icon,
  active = false,
  accent = 'neutral',
  onClick,
  trailing,
}: MenuRowProps) {
  const activeStyle =
    accent === 'purple'
      ? 'bg-[#8B5CF6]/15 border border-[#8B5CF6]/45 text-slate-950 dark:text-white'
      : 'bg-[#3978F6]/15 border border-[#3978F6]/45 text-slate-950 dark:text-white';

  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full min-h-[40px] px-3 rounded-xl text-left text-sm font-medium flex items-center justify-between gap-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#3978F6] ${
        active
          ? activeStyle
          : 'border border-transparent text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/6 dark:hover:bg-white/8'
      }`}
    >
      <span className="flex items-center gap-2.5 min-w-0">
        <span className="shrink-0">{icon}</span>
        <span className="truncate">{label}</span>
      </span>
      {trailing}
    </button>
  );
}

export function Sidebar({
  activeView,
  language,
  authUser,
  sessions,
  projects = [],
  activeProjectId = null,
  activeSessionId,
  mobileOpen,
  desktopOpen,
  effectiveTheme,
  onChangeThemeMode,
  onCloseMobile,
  onNavigate,
  onSelectSession,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
  onNewChat,
  onStartTemporaryChat,
  onRenameSession,
  onDeleteSession,
  onArchiveSession,
  onPinSession,
  onLanguageChange,
  onOpenAuth,
  onOpenShare,
  onOpenVoice,
  onOpenMusic,
  onOpenImageStudio,
  onOpenCamera,
  onOpenFullScreenAvatar,
}: SidebarProps) {
  const t = TRANSLATIONS[language];
  const isSw = language === 'sw';
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [addingProject, setAddingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectNote, setNewProjectNote] = useState('');

  const activeCount = useMemo(
    () => sessions.filter((s) => !s.archived && (!activeProjectId || s.projectId === activeProjectId)).length,
    [sessions, activeProjectId]
  );
  const archivedCount = useMemo(
    () => sessions.filter((s) => Boolean(s.archived)).length,
    [sessions]
  );

  const filteredSessions = useMemo(() => {
    const query = search.trim().toLowerCase();
    const sorted = [...sessions]
      .filter((s) => (showArchived ? Boolean(s.archived) : !s.archived))
      .filter((s) => (showArchived || !activeProjectId ? true : s.projectId === activeProjectId))
      .sort((a, b) => b.updatedAt - a.updatedAt);
    if (!query) return sorted;
    return sorted.filter(
      (s) =>
        s.title.toLowerCase().includes(query) ||
        s.messages.some((m) => m.content.toLowerCase().includes(query))
    );
  }, [sessions, search, showArchived, activeProjectId]);

  const pinnedSessions = useMemo(
    () => (showArchived ? [] : filteredSessions.filter((s) => Boolean(s.pinned))),
    [filteredSessions, showArchived]
  );

  const grouped = useMemo(() => {
    const buckets: Record<'today' | 'yesterday' | 'earlier', ChatSession[]> = {
      today: [],
      yesterday: [],
      earlier: [],
    };
    for (const session of filteredSessions) {
      if (!showArchived && session.pinned) continue;
      buckets[getDateBucket(session.updatedAt)].push(session);
    }
    return buckets;
  }, [filteredSessions, showArchived]);

  const startRename = (session: ChatSession) => {
    setEditingId(session.id);
    setDraftTitle(session.title);
    setConfirmDeleteId(null);
  };

  const commitRename = (sessionId: string) => {
    const cleaned = draftTitle.trim();
    if (cleaned) {
      onRenameSession(sessionId, cleaned);
    }
    setEditingId(null);
  };

  const closeAnd = (fn: () => void) => {
    fn();
    onCloseMobile();
  };

  const renderSessionRow = (session: ChatSession) => {
    const isActive = session.id === activeSessionId && activeView === 'chat';
    const isEditing = editingId === session.id;
    const isConfirmingDelete = confirmDeleteId === session.id;

    if (isEditing) {
      return (
        <div
          key={session.id}
          className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-white dark:bg-[#16244E] border border-[#3978F6]/60"
        >
          <input
            type="text"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename(session.id);
              if (e.key === 'Escape') setEditingId(null);
            }}
            autoFocus
            aria-label={t.chat.renameTitle}
            className="flex-1 min-w-0 bg-transparent text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => commitRename(session.id)}
            aria-label={t.chat.saveTitle}
            className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-md text-[#19BFA5] hover:bg-slate-900/6 dark:hover:bg-white/10"
          >
            <Check className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setEditingId(null)}
            aria-label={t.chat.cancelEdit}
            className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-md text-slate-500 dark:text-slate-300 hover:bg-slate-900/6 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      );
    }

    return (
      <div
        key={session.id}
        className={`group flex items-center gap-1 rounded-lg transition-colors ${
          isActive
            ? 'bg-[#101B3D] text-white dark:bg-[#F3F5FA] dark:text-[#101B3D]'
            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-900/6 dark:hover:bg-white/8'
        }`}
      >
        <button
          type="button"
          onClick={() => closeAnd(() => onSelectSession(session.id))}
          className="flex-1 min-w-0 min-h-[38px] px-2.5 py-1.5 text-left flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-[#3978F6] rounded-lg"
        >
          <MessageSquare
            className={`w-3.5 h-3.5 shrink-0 ${
              isActive ? 'text-[#22D3EE] dark:text-[#3978F6]' : 'text-slate-400'
            }`}
            aria-hidden="true"
          />
          <span className="truncate text-xs font-medium">{session.title}</span>
        </button>

        {isConfirmingDelete ? (
          <div className="flex items-center gap-1 pr-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                onDeleteSession(session.id);
                setConfirmDeleteId(null);
              }}
              className="min-h-[28px] px-2 rounded text-[11px] font-semibold bg-red-600 text-white hover:bg-red-500 whitespace-nowrap"
            >
              {t.history.delete}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteId(null)}
              aria-label={t.history.cancel}
              className={`min-h-[28px] min-w-[28px] flex items-center justify-center rounded ${
                isActive
                  ? 'text-white hover:bg-white/15 dark:text-[#101B3D] dark:hover:bg-slate-200'
                  : 'text-slate-500 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10'
              }`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="flex items-center pr-1 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100 transition-opacity shrink-0">
            {onPinSession && !session.archived && (
              <button
                type="button"
                onClick={() => onPinSession(session.id, !session.pinned)}
                aria-label={session.pinned ? (isSw ? 'Ondoa pini' : 'Unpin chat') : isSw ? 'Bandika juu' : 'Pin chat'}
                title={session.pinned ? (isSw ? 'Ondoa pini' : 'Unpin') : isSw ? 'Bandika juu' : 'Pin'}
                className={`min-h-[28px] min-w-[28px] flex items-center justify-center rounded-md ${
                  session.pinned
                    ? 'text-[#3978F6]'
                    : isActive
                    ? 'text-white/80 hover:text-white hover:bg-white/15 dark:text-[#101B3D]/70 dark:hover:text-[#101B3D] dark:hover:bg-slate-200'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/10 dark:hover:bg-white/10'
                }`}
              >
                {session.pinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => startRename(session)}
              aria-label={`${t.history.rename} ${session.title}`}
              title={t.history.rename}
              className={`min-h-[28px] min-w-[28px] flex items-center justify-center rounded-md ${
                isActive
                  ? 'text-white/80 hover:text-white hover:bg-white/15 dark:text-[#101B3D]/70 dark:hover:text-[#101B3D] dark:hover:bg-slate-200'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/10 dark:hover:bg-white/10'
              }`}
            >
              <Pencil className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onArchiveSession(session.id, !session.archived)}
              aria-label={
                session.archived
                  ? isSw
                    ? 'Rudisha mazungumzo'
                    : 'Restore chat'
                  : isSw
                  ? 'Hifadhi kwenye kumbukumbu'
                  : 'Archive chat'
              }
              title={
                session.archived
                  ? isSw
                    ? 'Rudisha'
                    : 'Restore'
                  : isSw
                  ? 'Hifadhi (Archive)'
                  : 'Archive'
              }
              className={`min-h-[28px] min-w-[28px] flex items-center justify-center rounded-md ${
                isActive
                  ? 'text-white/80 hover:text-[#FBBF24] hover:bg-white/15 dark:text-[#101B3D]/70 dark:hover:text-amber-700 dark:hover:bg-amber-100'
                  : 'text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-[#FBBF24] hover:bg-slate-900/10 dark:hover:bg-white/10'
              }`}
            >
              {session.archived ? (
                <ArchiveRestore className="w-3 h-3" />
              ) : (
                <Archive className="w-3 h-3" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteId(session.id)}
              aria-label={`${t.history.delete} ${session.title}`}
              title={t.history.delete}
              className={`min-h-[28px] min-w-[28px] flex items-center justify-center rounded-md ${
                isActive
                  ? 'text-white/80 hover:text-red-300 hover:bg-white/15 dark:text-[#101B3D]/70 dark:hover:text-red-700 dark:hover:bg-red-100'
                  : 'text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-300 hover:bg-slate-900/10 dark:hover:bg-white/10'
              }`}
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>
    );
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#E8EDF6] dark:bg-[#0B1430] border-r border-slate-200 dark:border-white/12 text-slate-900 dark:text-white transition-colors">
      {/* Drawer Header (mobile only) */}
      <div className="lg:hidden flex items-center justify-between px-4 h-14 border-b border-slate-200 dark:border-white/12 shrink-0">
        <div className="flex items-center gap-2.5">
          <BrandMark size="sm" />
          <span className="font-display font-bold text-sm tracking-tight">{t.brandName}</span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label={t.nav.closeMenu}
          className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/8 dark:hover:bg-white/10"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Primary Action: New Chat + Temporary Chat + Search Conversations */}
      <div className="p-3 border-b border-slate-200 dark:border-white/10 space-y-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => closeAnd(onNewChat)}
            className="flex-1 min-h-[42px] px-4 rounded-xl alphanova-gradient hover:opacity-95 active:scale-[0.98] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm shadow-[#3978F6]/25 transition-all"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{isSw ? 'Mazungumzo Mapya' : 'New Chat'}</span>
          </button>
          {onStartTemporaryChat && (
            <button
              type="button"
              onClick={() => closeAnd(onStartTemporaryChat)}
              title={isSw ? 'Mazungumzo ya Muda (Hayahifadhiwi)' : 'Temporary Chat (not saved)'}
              aria-label={isSw ? 'Mazungumzo ya Muda' : 'Temporary Chat'}
              className="min-h-[42px] min-w-[42px] rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#16244E] text-slate-700 dark:text-slate-200 hover:border-[#8B5CF6] flex items-center justify-center shrink-0"
            >
              <EyeOff className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="relative">
          <Search
            className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isSw ? 'Tafuta mazungumzo...' : 'Search conversations...'}
            aria-label={isSw ? 'Tafuta mazungumzo' : 'Search conversations'}
            className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-lg bg-white dark:bg-[#16244E] border border-slate-200 dark:border-white/12 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#3978F6]"
          />
        </div>
      </div>

      {/* Scrollable Navigation + Conversations */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {/* Core Side Menu */}
        <nav aria-label={isSw ? 'Menyu kuu' : 'Main menu'} className="space-y-0.5">
          <MenuRow
            label={isSw ? 'Historia ya Chat' : 'Chat History'}
            icon={<History className="w-4 h-4 text-[#3978F6]" aria-hidden="true" />}
            active={activeView === 'history'}
            onClick={() => closeAnd(() => onNavigate('history'))}
            trailing={
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {activeCount}
              </span>
            }
          />
          <MenuRow
            label={isSw ? 'Gundua Vipengele vya AI' : 'Explore AI Features'}
            icon={<Sparkles className="w-4 h-4 text-[#8B5CF6]" aria-hidden="true" />}
            active={activeView === 'capabilities'}
            accent="purple"
            onClick={() => closeAnd(() => onNavigate('capabilities'))}
          />
          <MenuRow
            label={isSw ? 'Maktaba ya Picha' : 'Library'}
            icon={<Images className="w-4 h-4 text-[#19BFA5]" aria-hidden="true" />}
            active={activeView === 'library'}
            onClick={() => closeAnd(() => onNavigate('library'))}
          />
          <MenuRow
            label={isSw ? 'Tengeneza Picha' : 'Image Generation'}
            icon={<Palette className="w-4 h-4 text-[#8B5CF6]" aria-hidden="true" />}
            accent="purple"
            onClick={() => closeAnd(onOpenImageStudio)}
          />
          <MenuRow
            label={isSw ? 'Hali ya Sauti' : 'Voice Mode'}
            icon={<Mic className="w-4 h-4 text-[#22D3EE]" aria-hidden="true" />}
            onClick={() => closeAnd(onOpenVoice)}
          />
          {onOpenFullScreenAvatar && (
            <MenuRow
              label={isSw ? 'AI Avatar (Skrini Kamili)' : 'AI Avatar'}
              icon={<Maximize2 className="w-4 h-4 text-[#FBBF24]" aria-hidden="true" />}
              accent="purple"
              onClick={() => closeAnd(onOpenFullScreenAvatar)}
            />
          )}
          <MenuRow
            label={isSw ? 'Mialiko (Referrals)' : 'Referrals'}
            icon={<Gift className="w-4 h-4 text-[#FBBF24]" aria-hidden="true" />}
            active={activeView === 'referrals'}
            onClick={() => closeAnd(() => onNavigate('referrals'))}
          />
          <MenuRow
            label={isSw ? 'Kituo cha Msaada' : 'Help & Support'}
            icon={<LifeBuoy className="w-4 h-4 text-[#19BFA5]" aria-hidden="true" />}
            active={activeView === 'support'}
            onClick={() => closeAnd(() => onNavigate('support'))}
          />
          <MenuRow
            label={isSw ? 'Mipangilio' : 'Settings'}
            icon={<Settings className="w-4 h-4 text-slate-500 dark:text-slate-300" aria-hidden="true" />}
            active={activeView === 'settings'}
            onClick={() => closeAnd(() => onNavigate('settings'))}
          />
          <MenuRow
            label={isSw ? 'Msaada na Kuhusu' : 'Help and About'}
            icon={<Info className="w-4 h-4 text-slate-500 dark:text-slate-300" aria-hidden="true" />}
            active={activeView === 'about'}
            onClick={() => closeAnd(() => onNavigate('about'))}
          />
        </nav>

        {/* Preserved Connected Modules */}
        <div className="pt-2.5 border-t border-slate-200 dark:border-white/10 space-y-0.5">
          <p className="px-3 pb-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {isSw ? 'Zana Zaidi' : 'More Tools'}
          </p>
          <MenuRow
            label={isSw ? 'Nyumbani' : 'Home'}
            icon={<Home className="w-4 h-4 text-[#3978F6]" aria-hidden="true" />}
            active={activeView === 'chat' || activeView === 'welcome'}
            onClick={() => closeAnd(() => onNavigate('chat'))}
          />
          <MenuRow
            label={isSw ? 'Uchambuzi wa Picha' : 'Image Analysis'}
            icon={<ScanEye className="w-4 h-4 text-[#8B5CF6]" aria-hidden="true" />}
            active={activeView === 'image-studio'}
            accent="purple"
            onClick={() => closeAnd(() => onNavigate('image-studio'))}
          />
          <MenuRow
            label={isSw ? 'Eneo (Location)' : 'Location'}
            icon={<MapPin className="w-4 h-4 text-[#19BFA5]" aria-hidden="true" />}
            active={activeView === 'location'}
            onClick={() => closeAnd(() => onNavigate('location'))}
          />
          <MenuRow
            label={isSw ? 'Kamera' : 'Camera'}
            icon={<Camera className="w-4 h-4 text-[#3978F6]" aria-hidden="true" />}
            onClick={() => closeAnd(onOpenCamera)}
          />
          <MenuRow
            label={isSw ? 'Studio ya Muziki' : 'Music Studio'}
            icon={<Music className="w-4 h-4 text-[#19BFA5]" aria-hidden="true" />}
            onClick={() => closeAnd(onOpenMusic)}
          />
          <MenuRow
            label={isSw ? 'Mitandao & WhatsApp' : 'Social & WhatsApp'}
            icon={<Share2 className="w-4 h-4 text-[#3978F6]" aria-hidden="true" />}
            active={activeView === 'social'}
            onClick={() => closeAnd(() => onNavigate('social'))}
          />
          <MenuRow
            label={isSw ? 'Wakala wa AI' : 'AI Agent'}
            icon={<Bot className="w-4 h-4 text-[#8B5CF6]" aria-hidden="true" />}
            active={activeView === 'agent'}
            accent="purple"
            onClick={() => closeAnd(() => onNavigate('agent'))}
          />
          {authUser?.isFounder && (
            <MenuRow
              label={t.auth.openFounderDashboard}
              icon={<ShieldCheck className="w-4 h-4 text-[#19BFA5]" aria-hidden="true" />}
              active={activeView === 'founder'}
              onClick={() => closeAnd(() => onNavigate('founder'))}
            />
          )}
        </div>

        {/* Projects (ChatGPT-style Folders with shared instructions) */}
        {onCreateProject && onSelectProject && (
          <div className="pt-2.5 border-t border-slate-200 dark:border-white/10 space-y-1.5">
            <div className="px-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <FolderKanban className="w-3.5 h-3.5 text-[#3978F6]" aria-hidden="true" />
                <span>{isSw ? 'Miradi (Projects)' : 'Projects'}</span>
              </span>
              <button
                type="button"
                onClick={() => setAddingProject((v) => !v)}
                aria-label={isSw ? 'Mradi mpya' : 'New project'}
                className="p-1 rounded-md text-slate-500 dark:text-slate-400 hover:text-[#3978F6] hover:bg-slate-900/6 dark:hover:bg-white/10"
              >
                <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {addingProject && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = newProjectName.trim();
                  if (!name) return;
                  onCreateProject(name, newProjectNote.trim() || undefined);
                  setNewProjectName('');
                  setNewProjectNote('');
                  setAddingProject(false);
                }}
                className="p-2 rounded-xl bg-white dark:bg-[#16244E] border border-[#3978F6]/40 space-y-1.5"
              >
                <input
                  type="text"
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  placeholder={isSw ? 'Jina la mradi...' : 'Project name...'}
                  autoFocus
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0B1430] border border-slate-200 dark:border-white/12 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#3978F6]"
                />
                <input
                  type="text"
                  value={newProjectNote}
                  onChange={(e) => setNewProjectNote(e.target.value)}
                  placeholder={isSw ? 'Maelekezo ya mradi (hiari)' : 'Instructions (optional)'}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0B1430] border border-slate-200 dark:border-white/12 text-[11px] text-slate-900 dark:text-white focus:outline-none focus:border-[#3978F6]"
                />
                <div className="flex justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => setAddingProject(false)}
                    className="px-2 py-1 rounded text-[11px] text-slate-500"
                  >
                    {isSw ? 'Ghairi' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="px-2.5 py-1 rounded alphanova-gradient text-white text-[11px] font-semibold"
                  >
                    {isSw ? 'Unda' : 'Create'}
                  </button>
                </div>
              </form>
            )}

            {activeProjectId && (
              <button
                type="button"
                onClick={() => onSelectProject(null)}
                className="w-full px-2.5 py-1.5 rounded-lg text-left text-[11px] font-semibold text-[#3978F6] hover:bg-slate-900/6 dark:hover:bg-white/10"
              >
                ← {isSw ? 'Onyesha mazungumzo yote' : 'All conversations'}
              </button>
            )}

            {projects.length > 0 && (
              <div className="space-y-0.5">
                {projects.map((proj) => {
                  const selected = activeProjectId === proj.id;
                  const count = sessions.filter((s) => s.projectId === proj.id && !s.archived).length;
                  return (
                    <div
                      key={proj.id}
                      className={`group flex items-center gap-1 rounded-lg ${
                        selected
                          ? 'bg-[#3978F6]/15 border border-[#3978F6]/40'
                          : 'hover:bg-slate-900/6 dark:hover:bg-white/8'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectProject(selected ? null : proj.id)}
                        className="flex-1 min-w-0 min-h-[34px] px-2.5 text-left flex items-center justify-between gap-2 text-xs font-medium text-slate-800 dark:text-slate-200"
                      >
                        <span className="truncate">{proj.name}</span>
                        <span className="text-[10px] font-mono text-slate-400 tabular-nums">{count}</span>
                      </button>
                      {onDeleteProject && (
                        <button
                          type="button"
                          onClick={() => onDeleteProject(proj.id)}
                          aria-label={`${isSw ? 'Futa' : 'Delete'} ${proj.name}`}
                          className="p-1.5 mr-0.5 rounded opacity-100 lg:opacity-0 lg:group-hover:opacity-100 text-slate-400 hover:text-red-500"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Conversations List with Active / Archived Toggle */}
        <div className="pt-2.5 border-t border-slate-200 dark:border-white/10 space-y-2.5">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-white/6">
            <button
              type="button"
              onClick={() => setShowArchived(false)}
              className={`min-h-[30px] px-2 rounded-md text-[11px] font-semibold transition-colors ${
                !showArchived
                  ? 'bg-white dark:bg-[#16244E] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {isSw ? `Zinazoendelea (${activeCount})` : `Chats (${activeCount})`}
            </button>
            <button
              type="button"
              onClick={() => setShowArchived(true)}
              className={`min-h-[30px] px-2 rounded-md text-[11px] font-semibold transition-colors ${
                showArchived
                  ? 'bg-white dark:bg-[#16244E] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {isSw ? `Kumbukumbu (${archivedCount})` : `Archived (${archivedCount})`}
            </button>
          </div>

          {filteredSessions.length === 0 ? (
            <p className="px-2 py-2 text-xs text-slate-500 dark:text-slate-400">
              {showArchived
                ? isSw
                  ? 'Hakuna mazungumzo yaliyohifadhiwa.'
                  : 'No archived conversations yet.'
                : sessions.length === 0
                ? t.history.emptyTitle
                : t.history.noMatches}
            </p>
          ) : (
            <div className="space-y-3">
              {pinnedSessions.length > 0 && (
                <div className="space-y-1">
                  <p className="px-2 text-[11px] font-semibold text-[#3978F6] flex items-center gap-1">
                    <Pin className="w-3 h-3" aria-hidden="true" />
                    <span>{isSw ? 'Zilizobandikwa' : 'Pinned'}</span>
                  </p>
                  <div className="space-y-0.5">{pinnedSessions.map(renderSessionRow)}</div>
                </div>
              )}
              {(['today', 'yesterday', 'earlier'] as const).map((bucketKey) => {
                const items = grouped[bucketKey];
                if (items.length === 0) return null;
                return (
                  <div key={bucketKey} className="space-y-1">
                    <p className="px-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {t.history.groups[bucketKey]}
                    </p>
                    <div className="space-y-0.5">{items.slice(0, 14).map(renderSessionRow)}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Footer Utilities: Language, Quick Light/Dark Toggle, Install App, Account */}
      <div className="p-3 border-t border-slate-200 dark:border-white/10 space-y-2 shrink-0 bg-[#E8EDF6] dark:bg-[#0B1430]">
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <LanguageSelector language={language} onChange={onLanguageChange} compact />
          </div>
          <button
            type="button"
            onClick={() => onChangeThemeMode(effectiveTheme === 'dark' ? 'light' : 'dark')}
            aria-label={
              effectiveTheme === 'dark'
                ? isSw
                  ? 'Badili kwenda Mwanga'
                  : 'Switch to Light Mode'
                : isSw
                ? 'Badili kwenda Giza'
                : 'Switch to Dark Mode'
            }
            title={
              effectiveTheme === 'dark'
                ? isSw
                  ? 'Mwanga (Light)'
                  : 'Light Mode'
                : isSw
                ? 'Giza (Dark)'
                : 'Dark Mode'
            }
            className="min-h-[36px] min-w-[36px] rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#16244E] text-slate-700 dark:text-[#FBBF24] hover:opacity-90 flex items-center justify-center shrink-0 transition-colors"
          >
            {effectiveTheme === 'dark' ? (
              <Sun className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <PWAInstallButton
          language={language}
          variant="sidebar"
          onAfterAction={onCloseMobile}
        />

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => closeAnd(onOpenAuth)}
            className="flex-1 min-w-0 min-h-[38px] px-2.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/6 dark:hover:bg-white/10 flex items-center gap-2 transition-colors"
          >
            <User className="w-3.5 h-3.5 text-[#3978F6] shrink-0" aria-hidden="true" />
            <span className="truncate">{authUser ? authUser.fullName : isSw ? 'Ingia' : 'Login'}</span>
          </button>
          <button
            type="button"
            onClick={() => closeAnd(onOpenShare)}
            aria-label={t.share.buttonLabel}
            title={t.share.buttonLabel}
            className="min-h-[38px] min-w-[38px] rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/6 dark:hover:bg-white/10 flex items-center justify-center transition-colors shrink-0"
          >
            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {desktopOpen && (
        <aside
          aria-label={t.history.sidebarTitle}
          className="hidden lg:block w-[280px] shrink-0 h-full"
        >
          {sidebarContent}
        </aside>
      )}

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-[#070E22]/75 backdrop-blur-xs"
            aria-hidden="true"
          />
          <aside
            aria-label={t.history.sidebarTitle}
            className="relative z-10 w-[86vw] max-w-[320px] h-full shadow-2xl"
          >
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
