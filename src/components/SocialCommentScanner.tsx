import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Lightbulb,
  Loader2,
  MessageSquareText,
  ScanSearch,
  Sparkles,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import type { Language } from '../types/chat';
import {
  computePlatformScanSummary,
  resolveDefaultVoiceProfile,
  SCAN_PLATFORMS,
  type PlatformScanInput,
  type PlatformScanSummary,
  type ScanPlatformId,
} from '../utils/cesiCapabilities';
import { VoiceListenButton } from './VoiceListenButton';

interface CommentHighlight {
  platform: string;
  comment: string;
  category: string;
  suggestedReply: string;
}

interface CommentAnalysisResult {
  headline: string;
  positivePercent: number;
  questionsPercent: number;
  criticismPercent: number;
  suggestionsPercent: number;
  keyTakeaway: string;
  improvements: string[];
  highlights: CommentHighlight[];
}

interface SocialCommentScannerProps {
  language: Language;
}

const INITIAL_INPUTS: PlatformScanInput[] = SCAN_PLATFORMS.map((p) => ({
  platform: p.id,
  likes: 0,
  rawComments: '',
}));

function clampPercent(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(100, Math.round(val)));
}

function getCategoryStyle(category: string, isSw: boolean): { label: string; className: string } {
  const norm = category.toLowerCase();
  if (norm === 'positive') {
    return {
      label: isSw ? 'Chanya' : 'Positive',
      className: 'bg-emerald-950/70 text-emerald-200 border-emerald-400/35',
    };
  }
  if (norm === 'question') {
    return {
      label: isSw ? 'Swali' : 'Question',
      className: 'bg-sky-950/70 text-sky-200 border-sky-400/35',
    };
  }
  if (norm === 'criticism') {
    return {
      label: isSw ? 'Ukosoaji' : 'Criticism',
      className: 'bg-rose-950/70 text-rose-200 border-rose-400/35',
    };
  }
  return {
    label: isSw ? 'Pendekezo' : 'Suggestion',
    className: 'bg-amber-950/70 text-amber-200 border-amber-400/35',
  };
}

export function SocialCommentScanner({ language }: SocialCommentScannerProps) {
  const isSw = language === 'sw';
  const [inputs, setInputs] = useState<PlatformScanInput[]>(INITIAL_INPUTS);
  const [scanning, setScanning] = useState(false);
  const [scanStatuses, setScanStatuses] = useState<PlatformScanSummary[] | null>(null);
  const [analysis, setAnalysis] = useState<CommentAnalysisResult | null>(null);
  const [totals, setTotals] = useState<{ totalLikes: number; totalComments: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const liveSummary = useMemo(() => computePlatformScanSummary(inputs), [inputs]);

  const updatePlatformField = (
    platform: ScanPlatformId,
    field: 'likes' | 'rawComments',
    value: string
  ) => {
    setInputs((prev) =>
      prev.map((item) => {
        if (item.platform !== platform) return item;
        if (field === 'likes') {
          const parsed = Number(value.replace(/[^\d]/g, ''));
          return { ...item, likes: Number.isFinite(parsed) ? parsed : 0 };
        }
        return { ...item, rawComments: value };
      })
    );
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleClearAll = () => {
    setInputs(INITIAL_INPUTS);
    setScanStatuses(null);
    setAnalysis(null);
    setTotals(null);
    setError(null);
  };

  const handleScan = async () => {
    setError(null);
    const summary = computePlatformScanSummary(inputs);
    setScanStatuses(summary.platforms);

    if (summary.totalComments === 0) {
      setAnalysis(null);
      setTotals(null);
      setError(
        isSw
          ? 'Bandika angalau comment moja halisi kwenye mtandao wowote ili kuchambua maoni.'
          : 'Paste at least one real comment from any platform to run sentiment analysis.'
      );
      return;
    }

    setScanning(true);
    setAnalysis(null);
    try {
      const payloadPlatforms = summary.platforms
        .filter((p) => p.comments.length > 0 || p.likes > 0)
        .map((p) => ({
          platform: p.platform,
          likes: p.likes,
          comments: p.comments,
        }));

      const res = await fetch('/api/social/analyze-comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language,
          platforms: payloadPlatforms,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        totals?: { totalLikes: number; totalComments: number };
        analysis?: CommentAnalysisResult;
        error?: string;
      };

      if (!res.ok || !data.analysis) {
        setError(
          data.error ||
            (isSw
              ? 'Imeshindwa kuchambua comments kwa sasa. Tafadhali jaribu tena.'
              : 'Could not analyze comments right now. Please try again.')
        );
        return;
      }

      setTotals(data.totals ?? { totalLikes: summary.totalLikes, totalComments: summary.totalComments });
      setAnalysis(data.analysis);
    } catch {
      setError(
        isSw
          ? 'Hakuna muunganisho wa mtandao. Jaribu tena.'
          : 'Network error while analyzing comments. Please try again.'
      );
    } finally {
      setScanning(false);
    }
  };

  const activeVoiceProfile = resolveDefaultVoiceProfile(language);

  return (
    <div className="space-y-6">
      {/* Intro & Honest Policy */}
      <div className="rounded-2xl border border-cyan-400/25 bg-[#0B1730] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2 text-cyan-300 text-xs font-semibold tracking-wide">
            <ScanSearch className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {isSw ? 'Uchambuzi wa Maoni ya Wafuasi' : 'Cross-Platform Comment Scanner'}
            </span>
          </div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-white">
            {isSw
              ? 'Bandika comments halisi za post zako — AI ichambue yote'
              : 'Paste real comments from your posts — AI breaks down every signal'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            {isSw
              ? 'ALPHANOVA AI haibuni takwimu wala kuingia kwenye akaunti bila API rasmi. Bandika comments halisi (mstari mmoja kwa comment) na likes kama unazo; mtandao ambao huna data utaonyeshwa wazi kama "Hakuna data".'
              : 'ALPHANOVA AI never scrapes private accounts or invents engagement counts. Paste real comments (one per line) and optional actual likes; empty platforms are honestly marked "Post not found".'}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0 rounded-xl bg-[#071024] border border-white/10 px-4 py-3 text-center">
          <div>
            <p className="text-lg font-bold tabular-nums text-white">
              {liveSummary.totalComments}
            </p>
            <p className="text-[11px] text-slate-400">{isSw ? 'Comments' : 'Comments'}</p>
          </div>
          <div className="h-8 w-px bg-white/12" aria-hidden="true" />
          <div>
            <p className="text-lg font-bold tabular-nums text-cyan-300">
              {liveSummary.totalLikes.toLocaleString()}
            </p>
            <p className="text-[11px] text-slate-400">Likes</p>
          </div>
        </div>
      </div>

      {/* Platform Input Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {SCAN_PLATFORMS.map((meta) => {
          const entry = inputs.find((i) => i.platform === meta.id) ?? {
            platform: meta.id,
            likes: 0,
            rawComments: '',
          };
          const livePlat = liveSummary.platforms.find((p) => p.platform === meta.id);
          const hasData = (livePlat?.commentCount ?? 0) > 0 || (livePlat?.likes ?? 0) > 0;

          return (
            <div
              key={meta.id}
              className={`rounded-2xl border p-4 bg-[#0B1730] space-y-3 transition-colors ${
                hasData ? 'border-cyan-400/45' : 'border-white/12'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className={`w-7 h-7 rounded-lg bg-gradient-to-br ${meta.accent} text-white text-[11px] font-bold flex items-center justify-center shrink-0`}
                  >
                    {meta.shortCode}
                  </span>
                  <h3 className="font-display text-sm font-bold text-white">{meta.label}</h3>
                </div>
                <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                  {livePlat?.commentCount ?? 0} {isSw ? 'maoni' : 'comments'}
                </span>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-400">
                  {isSw ? 'Likes halisi (hiari)' : 'Actual likes (optional)'}
                </span>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={entry.likes > 0 ? entry.likes : ''}
                  onChange={(e) => updatePlatformField(meta.id, 'likes', e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[38px] px-3 rounded-xl bg-[#071024] border border-white/12 text-sm text-white placeholder-slate-500 tabular-nums focus:outline-none focus:border-cyan-400/60"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-400">
                  {isSw ? 'Comments (mstari 1 kwa comment)' : 'Comments (1 per line)'}
                </span>
                <textarea
                  rows={4}
                  value={entry.rawComments}
                  onChange={(e) => updatePlatformField(meta.id, 'rawComments', e.target.value)}
                  placeholder={
                    isSw
                      ? `Mfano:\nKazi nzuri sana aisee!\nBei gani kwa package ya mwezi?\nOngezeni video za mafunzo`
                      : `Example:\nLove how natural the Swahili sounds!\nHow much is the monthly plan?\nPlease add more tutorial clips`
                  }
                  className="w-full p-2.5 rounded-xl bg-[#071024] border border-white/12 text-xs text-white placeholder-slate-500 resize-y leading-relaxed focus:outline-none focus:border-cyan-400/60"
                />
              </label>
            </div>
          );
        })}
      </div>

      {/* Action Row */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void handleScan()}
          disabled={scanning}
          className="min-h-[44px] px-6 rounded-xl bg-white text-[#071024] hover:bg-slate-100 disabled:opacity-60 text-sm font-semibold inline-flex items-center gap-2 transition-colors"
        >
          {scanning ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="w-4 h-4" aria-hidden="true" />
          )}
          <span>
            {scanning
              ? isSw
                ? 'Inachambua maoni...'
                : 'Scanning & analyzing...'
              : isSw
              ? 'Scan & Chambua Comments'
              : 'Scan & Analyze Comments'}
          </span>
        </button>

        {(liveSummary.totalComments > 0 || liveSummary.totalLikes > 0 || analysis) && (
          <button
            type="button"
            onClick={handleClearAll}
            disabled={scanning}
            className="min-h-[44px] px-4 rounded-xl border border-white/15 bg-[#0D1A36] hover:bg-white/10 text-xs sm:text-sm font-semibold text-slate-200 transition-colors"
          >
            {isSw ? 'Futa Zote' : 'Clear All'}
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-red-950/70 border border-red-400/40 px-4 py-3 text-xs sm:text-sm text-red-100 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Platform Scan Checklist */}
      {scanStatuses && (
        <div className="rounded-2xl border border-white/12 bg-[#0B1730] p-4 space-y-2.5">
          <h3 className="text-xs font-semibold tracking-wide text-slate-300">
            {isSw ? 'Hali ya Kila Mtandao' : 'Platform Scan Status'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {scanStatuses.map((p) => {
              const scanned = p.status === 'scanned';
              return (
                <div
                  key={p.platform}
                  className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 text-xs ${
                    scanned
                      ? 'bg-emerald-950/40 border-emerald-400/35 text-emerald-100'
                      : 'bg-[#071024] border-white/10 text-slate-400'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-semibold truncate">{p.label}</p>
                    <p className="text-[11px] tabular-nums opacity-85 truncate">
                      {scanned
                        ? `${p.commentCount} ${isSw ? 'maoni' : 'comments'}${p.likes > 0 ? ` · ${p.likes.toLocaleString()} likes` : ''}`
                        : isSw
                        ? 'Post haikupatikana'
                        : 'Post not found'}
                    </p>
                  </div>
                  {scanned ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                  ) : (
                    <XCircle className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Analysis Output */}
      {analysis && totals && (
        <div className="space-y-5">
          {/* Headline & Exact Totals */}
          <div className="rounded-2xl border border-emerald-400/30 bg-[#0B1730] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-emerald-300 inline-flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4" aria-hidden="true" />
                  <span>{isSw ? 'Muhtasari wa Uchambuzi' : 'Sentiment Summary'}</span>
                </p>
                <h3 className="font-display text-lg sm:text-xl font-bold text-white leading-snug">
                  {analysis.headline}
                </h3>
              </div>

              <div className="flex items-center gap-3 shrink-0 rounded-xl bg-[#071024] border border-white/10 px-3.5 py-2 text-xs">
                <div>
                  <span className="text-slate-400 block">{isSw ? 'Likes Halisi' : 'Actual Likes'}</span>
                  <span className="font-bold text-base tabular-nums text-white">
                    {totals.totalLikes.toLocaleString()}
                  </span>
                </div>
                <div className="h-7 w-px bg-white/10" aria-hidden="true" />
                <div>
                  <span className="text-slate-400 block">{isSw ? 'Comments' : 'Comments'}</span>
                  <span className="font-bold text-base tabular-nums text-cyan-300">
                    {totals.totalComments}
                  </span>
                </div>
              </div>
            </div>

            {/* Sentiment Bars */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              {[
                {
                  label: isSw ? 'Chanya' : 'Positive',
                  pct: clampPercent(analysis.positivePercent),
                  bar: 'bg-emerald-400',
                  text: 'text-emerald-300',
                },
                {
                  label: isSw ? 'Maswali' : 'Questions',
                  pct: clampPercent(analysis.questionsPercent),
                  bar: 'bg-sky-400',
                  text: 'text-sky-300',
                },
                {
                  label: isSw ? 'Mapendekezo' : 'Suggestions',
                  pct: clampPercent(analysis.suggestionsPercent),
                  bar: 'bg-amber-400',
                  text: 'text-amber-300',
                },
                {
                  label: isSw ? 'Ukosoaji' : 'Criticism',
                  pct: clampPercent(analysis.criticismPercent),
                  bar: 'bg-rose-400',
                  text: 'text-rose-300',
                },
              ].map((row) => (
                <div key={row.label} className="rounded-xl bg-[#071024] border border-white/10 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-medium">{row.label}</span>
                    <span className={`font-bold tabular-nums ${row.text}`}>{row.pct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${row.bar} transition-all duration-500`}
                      style={{ width: `${row.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Umejifunza Nini? + Improvements */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 rounded-2xl border border-sky-400/30 bg-[#0D1A36] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-display text-base font-bold text-white flex items-center gap-2">
                  <MessageSquareText className="w-4 h-4 text-sky-300" aria-hidden="true" />
                  <span>{isSw ? 'Umejifunza Nini?' : 'Key Takeaway'}</span>
                </h4>
                <VoiceListenButton
                  text={`${analysis.headline}. ${analysis.keyTakeaway}`}
                  language={language}
                  voiceProfile={activeVoiceProfile}
                />
              </div>
              <p className="text-sm text-slate-200 leading-relaxed">{analysis.keyTakeaway}</p>
            </div>

            <div className="lg:col-span-6 rounded-2xl border border-amber-400/25 bg-[#0B1730] p-5 space-y-3">
              <h4 className="font-display text-base font-bold text-white flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-amber-300" aria-hidden="true" />
                <span>{isSw ? 'Vitu vya Kuboresha' : 'What to Improve'}</span>
              </h4>
              <ul className="space-y-2 text-sm text-slate-200">
                {analysis.improvements.map((item, idx) => (
                  <li key={`${idx}-${item.slice(0, 16)}`} className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-md bg-amber-400/20 text-amber-200 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Highlighted Comments & Suggested Replies */}
          {analysis.highlights.length > 0 && (
            <div className="space-y-3">
              <h4 className="font-display text-base font-bold text-white">
                {isSw
                  ? 'Comments Muhimu & Majibu ya AI'
                  : 'Notable Comments & Suggested Replies'}
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {analysis.highlights.map((item, idx) => {
                  const style = getCategoryStyle(item.category, isSw);
                  const copyId = `hl_${idx}`;
                  return (
                    <div
                      key={copyId}
                      className="rounded-2xl border border-white/15 bg-[#0B1730] p-4 space-y-3 flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-cyan-300 uppercase tracking-wide">
                            {item.platform}
                          </span>
                          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${style.className}`}>
                            {style.label}
                          </span>
                        </div>
                        <p className="text-sm text-slate-100 leading-relaxed">
                          &ldquo;{item.comment}&rdquo;
                        </p>
                      </div>

                      <div className="rounded-xl bg-[#071024] border border-white/10 p-3 space-y-2">
                        <p className="text-[11px] font-semibold text-emerald-300">
                          {isSw ? 'Pendekezo la jibu' : 'Draft reply'}
                        </p>
                        <p className="text-xs text-slate-200 leading-relaxed">
                          {item.suggestedReply}
                        </p>
                        <button
                          type="button"
                          onClick={() => void handleCopy(copyId, item.suggestedReply)}
                          className="text-xs text-sky-300 hover:text-sky-200 font-semibold inline-flex items-center gap-1"
                        >
                          {copiedKey === copyId ? (
                            <Check className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {copiedKey === copyId
                              ? isSw
                                ? 'Imenakiliwa'
                                : 'Copied'
                              : isSw
                              ? 'Nakili jibu'
                              : 'Copy reply'}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
