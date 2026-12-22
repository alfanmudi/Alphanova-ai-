import { useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  Check,
  MessageSquare,
  Pencil,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { ChatSession, Language } from '../types/chat';
import { TRANSLATIONS } from '../i18n/translations';
import { LanguageSelector } from './LanguageSelector';

interface HistoryViewProps {
  language: Language;
  sessions: ChatSession[];
  onLanguageChange: (lang: Language) => void;
  onSelectSession: (sessionId: string) => void;
  onNewChat: () => void;
  onRenameSession: (sessionId: string, newTitle: string) => void;
  onDeleteSession: (sessionId: string) => void;
  onArchiveSession: (sessionId: string, archived: boolean) => void;
  onClearAll: () => void;
}

function formatDate(timestamp: number, language: Language): string {
  return new Intl.DateTimeFormat(language === 'sw' ? 'sw-KE' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(timestamp);
}

export function HistoryView({
  language,
  sessions,
  onLanguageChange,
  onSelectSession,
  onNewChat,
  onRenameSession,
  onDeleteSession,
  onArchiveSession,
  onClearAll,
}: HistoryViewProps) {
  const t = TRANSLATIONS[language];
  const isSw = language === 'sw';
  const [search, setSearch] = useState('');
  const [langFilter, setLangFilter] = useState<'all' | Language>('all');
  const [archiveFilter, setArchiveFilter] = useState<'active' | 'archived' | 'all'>('active');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const activeCount = useMemo(() => sessions.filter((s) => !s.archived).length, [sessions]);
  const archivedCount = useMemo(() => sessions.filter((s) => Boolean(s.archived)).length, [sessions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...sessions]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .filter((s) => {
        if (archiveFilter === 'active') return !s.archived;
        if (archiveFilter === 'archived') return Boolean(s.archived);
        return true;
      })
      .filter((s) => (langFilter === 'all' ? true : s.language === langFilter))
      .filter((s) => {
        if (!q) return true;
        return (
          s.title.toLowerCase().includes(q) ||
          s.messages.some((m) => m.content.toLowerCase().includes(q))
        );
      });
  }, [sessions, search, langFilter, archiveFilter]);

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

  return (
    <div className="flex-1 overflow-y-auto an-canvas transition-colors">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
        {/* Header Row */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-white/12 pb-5">
          <div className="space-y-1.5 max-w-2xl">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
              {t.history.pageTitle}
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              {t.history.pageSubtitle}
            </p>
          </div>
          <LanguageSelector language={language} onChange={onLanguageChange} />
        </div>

        {/* Search, Archive Tabs, Filter & Clear Controls */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.history.searchPlaceholder}
                aria-label={t.history.searchPlaceholder}
                className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl bg-white dark:bg-[#0D1A36] border border-slate-200 dark:border-white/15 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#3978F6]"
              />
            </div>

            {sessions.length > 0 &&
              (confirmClearAll ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClearAll();
                      setConfirmClearAll(false);
                    }}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-red-600 text-white hover:bg-red-500 text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    {t.history.confirmClearAll}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-medium whitespace-nowrap shrink-0"
                  >
                    {t.history.cancel}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:text-red-600 dark:hover:text-red-200 hover:border-red-400/50 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.history.clearAll}</span>
                </button>
              ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Active / Archived / All segmented tabs */}
            <div className="inline-flex items-center rounded-lg bg-slate-200/80 dark:bg-[#0D1A36] border border-slate-200 dark:border-white/15 p-1">
              {([
                { id: 'active', label: isSw ? `Zinazoendelea (${activeCount})` : `Active (${activeCount})` },
                { id: 'archived', label: isSw ? `Kumbukumbu (${archivedCount})` : `Archived (${archivedCount})` },
                { id: 'all', label: isSw ? `Zote (${sessions.length})` : `All (${sessions.length})` },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setArchiveFilter(tab.id)}
                  className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    archiveFilter === tab.id
                      ? 'bg-[#101B3D] text-white dark:bg-white dark:text-[#071024]'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Language Filter */}
            <div className="inline-flex items-center rounded-lg bg-slate-200/80 dark:bg-[#0D1A36] border border-slate-200 dark:border-white/15 p-1">
              {(['all', 'en', 'sw'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setLangFilter(option)}
                  className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    langFilter === option
                      ? 'bg-white text-[#101B3D] shadow-xs dark:bg-[#3978F6] dark:text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {option === 'all'
                    ? t.history.filterAll
                    : option === 'en'
                    ? t.language.english
                    : t.language.swahili}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* History List */}
        {sessions.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#0D1A36] border border-slate-200 dark:border-white/12 p-8 sm:p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-white/10 flex items-center justify-center mx-auto text-[#3978F6] dark:text-white">
              <MessageSquare className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                {t.history.emptyTitle}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {t.history.emptyBody}
              </p>
            </div>
            <button
              type="button"
              onClick={onNewChat}
              className="min-h-[44px] px-5 py-2.5 rounded-xl alphanova-gradient text-white hover:opacity-95 text-sm font-semibold inline-flex items-center gap-2 transition-opacity"
            >
              <span>{t.history.startFirstChat}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#0D1A36] border border-slate-200 dark:border-white/12 p-8 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {archiveFilter === 'archived' && !search.trim()
                ? isSw
                  ? 'Hakuna mazungumzo yaliyohifadhiwa kwenye kumbukumbu bado.'
                  : 'No archived conversations yet.'
                : t.history.noMatches}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-white/10 rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#0B1730] overflow-hidden">
            {filtered.map((session) => {
              const lastMsg = session.messages[session.messages.length - 1];
              const isEditing = editingId === session.id;
              const isConfirmingDelete = confirmDeleteId === session.id;

              return (
                <div
                  key={session.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    {isEditing ? (
                      <div className="flex items-center gap-2 max-w-md">
                        <input
                          type="text"
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename(session.id);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          autoFocus
                          className="flex-1 min-h-[40px] px-3 rounded-lg bg-slate-100 dark:bg-[#071024] border border-[#3978F6]/50 text-sm text-slate-900 dark:text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => commitRename(session.id)}
                          aria-label={t.chat.saveTitle}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#19BFA5] text-white"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label={t.chat.cancelEdit}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-300 dark:border-white/15 text-slate-600 dark:text-slate-300"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectSession(session.id)}
                        className="text-left group block w-full"
                      >
                        <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white group-hover:underline underline-offset-4 truncate">
                          {session.title}
                        </h3>
                      </button>
                    )}

                    {lastMsg && (
                      <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-1">
                        {lastMsg.content}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>{session.language === 'sw' ? 'Kiswahili' : 'English'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{t.history.messagesCount(session.messages.length)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDate(session.updatedAt, language)}</span>
                      {session.archived && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-600 dark:text-[#FBBF24] font-medium">
                            {isSw ? 'Kumbukumbu' : 'Archived'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isConfirmingDelete ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteSession(session.id);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[38px] px-3 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold whitespace-nowrap"
                        >
                          {isSw ? 'Thibitisha Futa' : 'Confirm Delete'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-white/15 text-slate-700 dark:text-slate-200 text-xs font-medium"
                        >
                          {t.history.cancel}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => startRename(session)}
                          aria-label={`${t.history.rename} ${session.title}`}
                          title={t.history.rename}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-white/12 text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onArchiveSession(session.id, !session.archived)}
                          aria-label={
                            session.archived
                              ? isSw
                                ? `Rudisha ${session.title}`
                                : `Restore ${session.title}`
                              : isSw
                              ? `Hifadhi ${session.title}`
                              : `Archive ${session.title}`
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
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-white/12 text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-[#FBBF24] hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                        >
                          {session.archived ? (
                            <ArchiveRestore className="w-4 h-4" />
                          ) : (
                            <Archive className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(session.id)}
                          aria-label={`${t.history.delete} ${session.title}`}
                          title={t.history.delete}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-white/12 text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-300 hover:border-red-400/50 hover:bg-red-50 dark:hover:bg-white/10 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectSession(session.id)}
                          className="min-h-[38px] px-4 py-2 rounded-lg bg-[#101B3D] text-white hover:bg-[#1B2C5E] dark:bg-white dark:text-[#071024] dark:hover:bg-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                        >
                          <span>{t.history.open}</span>
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
