import { useEffect, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  Languages,
  Loader2,
  Minimize2,
  Maximize2,
  Sparkles,
  Undo2,
  Wrench,
  X,
} from 'lucide-react';
import type { Language } from '../types/chat';

export interface CanvasDocument {
  title: string;
  docLanguage: string;
  content: string;
}

interface CanvasPanelProps {
  open: boolean;
  document: CanvasDocument | null;
  language: Language;
  onClose: () => void;
  onChangeContent: (next: string) => void;
}

function getFileExtension(docLanguage: string): string {
  const map: Record<string, string> = {
    html: 'html',
    htm: 'html',
    svg: 'svg',
    css: 'css',
    js: 'js',
    javascript: 'js',
    ts: 'ts',
    typescript: 'ts',
    tsx: 'tsx',
    jsx: 'jsx',
    py: 'py',
    python: 'py',
    json: 'json',
    md: 'md',
    markdown: 'md',
    sql: 'sql',
    sh: 'sh',
    bash: 'sh',
  };
  return map[docLanguage.toLowerCase()] ?? 'txt';
}

export function CanvasPanel({
  open,
  document: doc,
  language,
  onClose,
  onChangeContent,
}: CanvasPanelProps) {
  const isSw = language === 'sw';
  const [tab, setTab] = useState<'edit' | 'preview'>('edit');
  const [copied, setCopied] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<string[]>([]);

  const isPreviewable = Boolean(
    doc &&
      (['html', 'htm', 'svg'].includes(doc.docLanguage.toLowerCase()) ||
        /<(!doctype|html|body|svg|div|style)\b/i.test(doc.content))
  );

  useEffect(() => {
    setError(null);
    setUndoStack([]);
    if (open && doc && ['html', 'htm', 'svg'].includes(doc.docLanguage.toLowerCase())) {
      setTab('preview');
    } else {
      setTab('edit');
    }
  }, [open, doc?.title, doc?.docLanguage]);

  if (!open || !doc) return null;

  const wordCount = doc.content.trim() ? doc.content.trim().split(/\s+/).length : 0;
  const lineCount = doc.content.split('\n').length;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(doc.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDownload = () => {
    const ext = getFileExtension(doc.docLanguage);
    const safeName =
      doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36) || 'alphanova-canvas';
    const blob = new Blob([doc.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = globalThis.document.createElement('a');
    a.href = url;
    a.download = `${safeName}.${ext}`;
    globalThis.document.body.appendChild(a);
    a.click();
    globalThis.document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleTransform = async (
    action: 'improve' | 'shorter' | 'longer' | 'fix' | 'translate_sw' | 'translate_en'
  ) => {
    if (!doc.content.trim() || busyAction) return;
    setBusyAction(action);
    setError(null);
    try {
      const res = await fetch('/api/canvas/transform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: doc.content,
          action,
          docLanguage: doc.docLanguage,
          uiLanguage: language,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; content?: string; error?: string };
      if (!res.ok || !data.content) {
        throw new Error(
          data.error || (isSw ? 'Imeshindwa kuboresha maudhui.' : 'Could not update Canvas.')
        );
      }
      setUndoStack((prev) => [...prev.slice(-10), doc.content]);
      onChangeContent(data.content);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isSw
          ? 'Hitilafu imetokea.'
          : 'An error occurred.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    onChangeContent(prev);
  };

  const previewSrcDoc =
    doc.docLanguage.toLowerCase() === 'svg'
      ? `<!doctype html><html><body style="margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#f8fafc;">${doc.content}</body></html>`
      : doc.content;

  return (
    <aside
      aria-label="Canvas"
      className="fixed inset-0 z-40 lg:static lg:z-auto lg:w-[48%] xl:w-[50%] flex flex-col bg-white dark:bg-[#0B1430] border-l border-slate-200 dark:border-white/12 shadow-2xl lg:shadow-none shrink-0"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#09142B] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg alphanova-gradient text-white flex items-center justify-center shrink-0">
            <Code2 className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-slate-950 dark:text-white truncate">
              {doc.title}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {doc.docLanguage.toUpperCase()} · {lineCount} {isSw ? 'mistari' : 'lines'} · {wordCount}{' '}
              {isSw ? 'maneno' : 'words'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {undoStack.length > 0 && (
            <button
              type="button"
              onClick={handleUndo}
              title={isSw ? 'Rudisha' : 'Undo'}
              aria-label={isSw ? 'Rudisha' : 'Undo'}
              className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center"
            >
              <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleCopy()}
            title={isSw ? 'Nakili' : 'Copy'}
            aria-label={isSw ? 'Nakili' : 'Copy'}
            className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold inline-flex items-center gap-1"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[#19BFA5]" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{copied ? (isSw ? 'Imenakiliwa' : 'Copied') : isSw ? 'Nakili' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            title={isSw ? 'Pakua faili' : 'Download file'}
            aria-label={isSw ? 'Pakua faili' : 'Download file'}
            className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={isSw ? 'Funga Canvas' : 'Close Canvas'}
            className="min-h-[34px] min-w-[34px] rounded-lg text-slate-500 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-white/10 flex items-center justify-center"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Mode Switch (Edit / Preview) + AI Transform Bar */}
      <div className="px-3.5 py-2 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1736] flex flex-wrap items-center justify-between gap-2 shrink-0">
        {isPreviewable ? (
          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/12">
            <button
              type="button"
              onClick={() => setTab('edit')}
              className={`min-h-[30px] px-2.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                tab === 'edit'
                  ? 'bg-white dark:bg-[#3978F6] text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Code2 className="w-3 h-3" aria-hidden="true" />
              <span>{isSw ? 'Hariri' : 'Code'}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('preview')}
              className={`min-h-[30px] px-2.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                tab === 'preview'
                  ? 'bg-white dark:bg-[#3978F6] text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Eye className="w-3 h-3" aria-hidden="true" />
              <span>{isSw ? 'Hakiki' : 'Preview'}</span>
            </button>
          </div>
        ) : (
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {isSw ? 'Mhariri wa Canvas' : 'Canvas Editor'}
          </span>
        )}

        <div className="flex flex-wrap items-center gap-1">
          {[
            { id: 'improve' as const, icon: Sparkles, label: isSw ? 'Boresha' : 'Polish' },
            { id: 'shorter' as const, icon: Minimize2, label: isSw ? 'Fupisha' : 'Shorter' },
            { id: 'longer' as const, icon: Maximize2, label: isSw ? 'Refusha' : 'Expand' },
            { id: 'fix' as const, icon: Wrench, label: isSw ? 'Rekebisha' : 'Fix' },
            {
              id: (isSw ? 'translate_en' : 'translate_sw') as 'translate_en' | 'translate_sw',
              icon: Languages,
              label: isSw ? 'EN' : 'SW',
            },
          ].map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => void handleTransform(id)}
              className="min-h-[30px] px-2 rounded-lg border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-white/5 hover:bg-[#3978F6]/15 hover:border-[#3978F6]/40 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 disabled:opacity-50 transition-colors"
            >
              {busyAction === id ? (
                <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
              ) : (
                <Icon className="w-3 h-3 text-[#8B5CF6]" aria-hidden="true" />
              )}
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="px-4 py-2 bg-red-50 dark:bg-red-950/60 border-b border-red-200 dark:border-red-400/30 text-xs text-red-700 dark:text-red-100"
        >
          {error}
        </div>
      )}

      {/* Body */}
      <div className="flex-1 min-h-0 flex flex-col">
        {tab === 'preview' && isPreviewable ? (
          <iframe
            title={doc.title}
            sandbox="allow-scripts"
            srcDoc={previewSrcDoc}
            className="w-full h-full bg-white border-0"
          />
        ) : (
          <textarea
            value={doc.content}
            onChange={(e) => onChangeContent(e.target.value)}
            spellCheck={doc.docLanguage === 'markdown' || doc.docLanguage === 'text'}
            aria-label={doc.title}
            className="flex-1 w-full p-4 sm:p-5 bg-white dark:bg-[#0B1430] text-slate-900 dark:text-slate-100 font-mono text-xs sm:text-sm leading-relaxed resize-none focus:outline-none"
          />
        )}
      </div>
    </aside>
  );
}
