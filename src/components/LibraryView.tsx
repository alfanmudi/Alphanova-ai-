import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Image as ImageIcon,
  MessageSquare,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { ChatSession, Language, MediaAttachment } from '../types/chat';
import { downloadMediaUrl, formatFileSize } from '../utils/media';

interface LibraryViewProps {
  language: Language;
  sessions: ChatSession[];
  onBack: () => void;
  onOpenSession: (sessionId: string) => void;
  onOpenImageStudio: () => void;
}

interface LibraryItem {
  id: string;
  sessionId: string;
  sessionTitle: string;
  createdAt: number;
  source: 'generated' | 'edited' | 'uploaded';
  attachment: MediaAttachment;
}

export function LibraryView({
  language,
  sessions,
  onBack,
  onOpenSession,
  onOpenImageStudio,
}: LibraryViewProps) {
  const isSw = language === 'sw';
  const [filter, setFilter] = useState<'all' | 'generated' | 'edited' | 'uploaded'>('all');

  const items = useMemo<LibraryItem[]>(() => {
    const collected: LibraryItem[] = [];
    for (const session of sessions) {
      for (const msg of session.messages) {
        if (!msg.attachments) continue;
        for (const att of msg.attachments) {
          if (att.kind !== 'image' || !att.url) continue;
          const source: LibraryItem['source'] =
            msg.imageMeta?.mode === 'generate' || att.svgUrl
              ? 'generated'
              : att.isEdited || msg.imageMeta?.mode === 'edit'
              ? 'edited'
              : 'uploaded';
          collected.push({
            id: `${msg.id}-${att.id}`,
            sessionId: session.id,
            sessionTitle: session.title,
            createdAt: msg.createdAt,
            source,
            attachment: att,
          });
        }
      }
    }
    return collected.sort((a, b) => b.createdAt - a.createdAt);
  }, [sessions]);

  const filtered = useMemo(
    () => (filter === 'all' ? items : items.filter((item) => item.source === filter)),
    [filter, items]
  );

  return (
    <div className="flex-1 overflow-y-auto an-canvas transition-colors">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-white/12 pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              aria-label={isSw ? 'Rudi kwenye chat' : 'Back to chat'}
              className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#16244E] hover:bg-slate-100 dark:hover:bg-white/10 text-slate-900 dark:text-white flex items-center justify-center shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white">
                {isSw ? 'Maktaba ya Picha' : 'Media Library'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isSw
                  ? `Picha ${items.length} kutoka kwenye mazungumzo yako`
                  : `${items.length} images across your conversations`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenImageStudio}
            className="min-h-[40px] px-4 rounded-xl alphanova-gradient text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shadow-sm hover:opacity-95"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>{isSw ? 'Tengeneza Picha' : 'Create Image'}</span>
          </button>
        </div>

        {/* Filter Chips */}
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all' as const, label: isSw ? 'Zote' : 'All' },
            { id: 'generated' as const, label: isSw ? 'Zilizotengenezwa' : 'Generated' },
            { id: 'edited' as const, label: isSw ? 'Zilizohaririwa' : 'Edited' },
            { id: 'uploaded' as const, label: isSw ? 'Zilizopakiwa' : 'Uploaded' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[34px] px-3.5 rounded-xl text-xs font-semibold border transition-colors ${
                filter === tab.id
                  ? 'bg-[#3978F6] text-white border-[#3978F6]'
                  : 'bg-white dark:bg-[#16244E] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/12 hover:border-[#3978F6]/50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-white/60 dark:bg-[#16244E]/40 p-10 text-center space-y-3">
            <ImageIcon className="w-10 h-10 text-[#3978F6] mx-auto opacity-80" aria-hidden="true" />
            <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {isSw ? 'Hakuna picha bado' : 'No images in your library yet'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              {isSw
                ? 'Tengeneza logo, poster, au pakia picha kwenye mazungumzo ili zionekane hapa.'
                : 'Generate logos, posters, or upload photos in chat and they will appear here.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl overflow-hidden bg-white dark:bg-[#16244E] border border-slate-200 dark:border-white/12 shadow-xs flex flex-col"
              >
                <div className="aspect-square bg-slate-100 dark:bg-[#0B1430] flex items-center justify-center overflow-hidden p-2">
                  <img
                    src={item.attachment.url}
                    alt={item.attachment.name}
                    className="w-full h-full object-contain rounded-lg"
                  />
                </div>
                <div className="p-3 space-y-2.5 flex-1 flex flex-col justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {item.attachment.name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5 truncate">
                      {item.source === 'generated' ? (
                        <Sparkles className="w-3 h-3 text-[#8B5CF6] shrink-0" aria-hidden="true" />
                      ) : item.source === 'edited' ? (
                        <Wand2 className="w-3 h-3 text-[#19BFA5] shrink-0" aria-hidden="true" />
                      ) : (
                        <ImageIcon className="w-3 h-3 text-[#3978F6] shrink-0" aria-hidden="true" />
                      )}
                      <span className="truncate">{item.sessionTitle}</span>
                      <span className="shrink-0 tabular-nums">
                        · {formatFileSize(item.attachment.sizeBytes)}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenSession(item.sessionId)}
                      className="flex-1 min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold text-slate-800 dark:text-white inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isSw ? 'Fungua Chat' : 'Open'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadMediaUrl(item.attachment.url!, item.attachment.name)}
                      className="min-h-[34px] px-3 rounded-lg alphanova-gradient text-white hover:opacity-95 text-xs font-semibold inline-flex items-center justify-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isSw ? 'Pakua' : 'Save'}</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
