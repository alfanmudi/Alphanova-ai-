import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BarChart3,
  Check,
  CheckCircle2,
  DatabaseBackup,
  Download,
  Gift,
  LifeBuoy,
  Loader2,
  Megaphone,
  RefreshCw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BackupRecord,
  Language,
  PlatformAnalyticsData,
  ReferralRecord,
  SupportStatus,
  SupportTicketRecord,
} from '../types/chat';

interface FounderPlatformPanelProps {
  language: Language;
  authToken: string | null;
}

type SubTab = 'revenue' | 'referrals' | 'support' | 'backups';
type TimeWindow = 'daily' | 'weekly' | 'monthly';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(ts: number, isSw: boolean): string {
  try {
    return new Date(ts).toLocaleString(isSw ? 'sw-TZ' : 'en-GB', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return new Date(ts).toISOString().slice(0, 16).replace('T', ' ');
  }
}

export function FounderPlatformPanel({ language, authToken }: FounderPlatformPanelProps) {
  const isSw = language === 'sw';
  const [subTab, setSubTab] = useState<SubTab>('revenue');
  const [windowKey, setWindowKey] = useState<TimeWindow>('monthly');

  const [analytics, setAnalytics] = useState<PlatformAnalyticsData | null>(null);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [ticketFilter, setTicketFilter] = useState<'all' | SupportStatus>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<string, SupportStatus>>({});

  const [announcementTitle, setAnnouncementTitle] = useState('');
  const [announcementBody, setAnnouncementBody] = useState('');
  const [publishing, setPublishing] = useState(false);

  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadAll = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    try {
      const headers = { Authorization: `Bearer ${authToken}` };
      const [aRes, rRes, tRes, bRes] = await Promise.all([
        fetch('/api/founder/platform/analytics', { headers }),
        fetch('/api/founder/referrals', { headers }),
        fetch('/api/founder/support/tickets', { headers }),
        fetch('/api/founder/backups', { headers }),
      ]);

      if (aRes.ok) {
        setAnalytics((await aRes.json()) as PlatformAnalyticsData);
      }
      if (rRes.ok) {
        const rJson = (await rRes.json()) as { referrals?: ReferralRecord[] };
        setReferrals(rJson.referrals ?? []);
      }
      if (tRes.ok) {
        const tJson = (await tRes.json()) as { tickets?: SupportTicketRecord[] };
        const list = tJson.tickets ?? [];
        setTickets(list);
        const nextStatuses: Record<string, SupportStatus> = {};
        for (const t of list) nextStatuses[t.id] = t.status;
        setStatusDrafts(nextStatuses);
      }
      if (bRes.ok) {
        const bJson = (await bRes.json()) as { backups?: BackupRecord[] };
        setBackups(bJson.backups ?? []);
      }
    } catch {
      setFeedback({
        kind: 'err',
        text: isSw ? 'Imeshindwa kupakia taarifa za jukwaa.' : 'Failed to load platform data.',
      });
    } finally {
      setLoading(false);
    }
  }, [authToken, isSw]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handlePublishAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setPublishing(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/founder/announcements', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          title: announcementTitle.trim(),
          body: announcementBody.trim(),
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Could not publish announcement.');
      setAnnouncementTitle('');
      setAnnouncementBody('');
      setFeedback({
        kind: 'ok',
        text: isSw ? 'Tangazo limetumwa kwa watumiaji wote.' : 'Feature announcement sent to all users.',
      });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Error' });
    } finally {
      setPublishing(false);
    }
  };

  const handleReferralAction = async (referralId: string, action: 'approve' | 'reject') => {
    if (!authToken) return;
    setBusyKey(`${action}:${referralId}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/founder/referrals/${action}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ referralId }),
      });
      const json = (await res.json()) as { error?: string; creditsAdded?: number };
      if (!res.ok) throw new Error(json.error || 'Action failed');
      setFeedback({
        kind: 'ok',
        text:
          action === 'approve'
            ? isSw
              ? `Rufaa imethibitishwa (+${json.creditsAdded ?? 2} credits).`
              : `Referral approved (+${json.creditsAdded ?? 2} credits granted).`
            : isSw
            ? 'Rufaa imekataliwa.'
            : 'Referral rejected.',
      });
      await loadAll();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Error' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpdateTicket = async (ticketId: string) => {
    if (!authToken) return;
    setBusyKey(`ticket:${ticketId}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/founder/support/tickets/${encodeURIComponent(ticketId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          status: statusDrafts[ticketId] ?? 'in_progress',
          reply: (replyDrafts[ticketId] ?? '').trim() || undefined,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Update failed');
      setReplyDrafts((prev) => ({ ...prev, [ticketId]: '' }));
      setFeedback({
        kind: 'ok',
        text: isSw ? 'Ombi la msaada limesasishwa.' : 'Support ticket updated and user notified.',
      });
      await loadAll();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Error' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateBackup = async () => {
    if (!authToken) return;
    setBusyKey('backup:create');
    setFeedback(null);
    try {
      const res = await fetch('/api/founder/backups/create', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = (await res.json()) as { backups?: BackupRecord[]; error?: string };
      if (!res.ok) throw new Error(json.error || 'Backup creation failed');
      if (json.backups) setBackups(json.backups);
      setFeedback({
        kind: 'ok',
        text: isSw
          ? 'Nakala rudufu (JSON) imeundwa bila nywila wala siri za seva.'
          : 'Safe JSON backup created (password hashes and secrets excluded).',
      });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Error' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDownloadBackup = async (filename: string) => {
    if (!authToken) return;
    setBusyKey(`backup:dl:${filename}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/founder/backups/${encodeURIComponent(filename)}/download`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Download error' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteBackup = async (filename: string) => {
    if (!authToken) return;
    setBusyKey(`backup:del:${filename}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/founder/backups/${encodeURIComponent(filename)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = (await res.json()) as { backups?: BackupRecord[]; error?: string };
      if (!res.ok) throw new Error(json.error || 'Delete failed');
      if (json.backups) setBackups(json.backups);
      setFeedback({ kind: 'ok', text: isSw ? 'Backup imefutwa.' : 'Backup deleted.' });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Error' });
    } finally {
      setBusyKey(null);
    }
  };

  const activeWindow = analytics?.windows[windowKey];
  const filteredTickets = tickets.filter((t) => ticketFilter === 'all' || t.status === ticketFilter);
  const totalMsgToday = Math.max(
    1,
    (analytics?.usageComparisonToday.freeMessagesToday ?? 0) +
      (analytics?.usageComparisonToday.premiumMessagesToday ?? 0) +
      (analytics?.usageComparisonToday.guestMessagesToday ?? 0)
  );
  const totalImgToday = Math.max(
    1,
    (analytics?.usageComparisonToday.freeImagesToday ?? 0) +
      (analytics?.usageComparisonToday.premiumImagesToday ?? 0)
  );

  return (
    <div className="space-y-6">
      {/* Sub-tabs + Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#0B1730] border border-white/12 overflow-x-auto">
          {(
            [
              { id: 'revenue', label: isSw ? 'Mapato & Takwimu' : 'Revenue & Stats', icon: BarChart3 },
              {
                id: 'referrals',
                label: `${isSw ? 'Rufaa' : 'Referrals'} (${analytics?.queues.pendingReferralsCount ?? 0})`,
                icon: Gift,
              },
              {
                id: 'support',
                label: `${isSw ? 'Msaada' : 'Support'} (${analytics?.queues.openTicketsCount ?? 0})`,
                icon: LifeBuoy,
              },
              { id: 'backups', label: isSw ? 'Usalama & Backups' : 'Security & Backups', icon: DatabaseBackup },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  active ? 'bg-white text-[#071024]' : 'text-slate-300 hover:text-white hover:bg-white/8'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="min-h-[38px] px-3.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isSw ? 'Sasisha' : 'Refresh'}</span>
        </button>
      </div>

      {feedback && (
        <div
          role={feedback.kind === 'err' ? 'alert' : 'status'}
          className={`rounded-xl px-4 py-2.5 text-xs flex items-center gap-2 border ${
            feedback.kind === 'ok'
              ? 'bg-emerald-950/70 border-emerald-400/40 text-emerald-100'
              : 'bg-red-950/70 border-red-400/40 text-red-100'
          }`}
        >
          {feedback.kind === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-300 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* SUB-TAB 1: REVENUE, SUBSCRIBERS, DAILY/WEEKLY/MONTHLY, ANNOUNCEMENTS */}
      {subTab === 'revenue' && analytics && (
        <div className="space-y-6">
          {/* Subscriber & Revenue KPI Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-2xl bg-[#0B1730] border border-white/12 p-4 space-y-1">
              <p className="text-[11px] text-slate-400">{isSw ? 'Watumiaji Wote' : 'Registered Users'}</p>
              <p className="font-mono text-2xl font-bold text-white tabular-nums">
                {analytics.subscribers.totalUsers}
              </p>
              <p className="text-[11px] text-slate-400 tabular-nums">
                Free: {analytics.subscribers.freeCount} · Exp: {analytics.subscribers.expiredPremiumCount}
              </p>
            </div>
            <div className="rounded-2xl bg-[#0B1730] border border-amber-400/35 p-4 space-y-1">
              <p className="text-[11px] text-amber-200">{isSw ? 'Wateja wa Premium' : 'Active Premium'}</p>
              <p className="font-mono text-2xl font-bold text-amber-300 tabular-nums">
                {analytics.subscribers.activePremiumCount}
              </p>
              <p className="text-[11px] text-slate-300 tabular-nums">
                Pending: {analytics.subscribers.pendingPaymentsCount}
              </p>
            </div>
            <div className="rounded-2xl bg-[#0B1730] border border-emerald-400/35 p-4 space-y-1">
              <p className="text-[11px] text-emerald-200">
                {isSw ? 'Mapato Yaliyothibitishwa' : 'Verified Revenue'}
              </p>
              <p className="font-mono text-xl sm:text-2xl font-bold text-emerald-300 tabular-nums">
                TZS {analytics.revenue.totalVerifiedTsh.toLocaleString('en-US')}
              </p>
              <p className="text-[11px] text-slate-400 tabular-nums">
                Pending: TZS {analytics.revenue.pendingSubscriptionTsh.toLocaleString('en-US')}
              </p>
            </div>
            <div className="rounded-2xl bg-[#0B1730] border border-white/12 p-4 space-y-1">
              <p className="text-[11px] text-slate-400">{isSw ? 'Kadirio la MRR' : 'Estimated MRR'}</p>
              <p className="font-mono text-xl sm:text-2xl font-bold text-sky-300 tabular-nums">
                TZS {analytics.revenue.estimatedMrrTsh.toLocaleString('en-US')}
              </p>
              <p className="text-[11px] text-slate-400">TZS 5,000 × Active</p>
            </div>
          </div>

          {/* Daily / Weekly / Monthly Selector */}
          <section className="rounded-2xl bg-[#0B1730] border border-white/12 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-base font-bold text-white">
                {isSw ? 'Takwimu za Kila Siku / Wiki / Mwezi' : 'Daily / Weekly / Monthly Growth'}
              </h3>
              <div className="inline-flex p-1 rounded-lg bg-[#071024] border border-white/12">
                {(['daily', 'weekly', 'monthly'] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setWindowKey(w)}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                      windowKey === w ? 'bg-white text-[#071024]' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {w === 'daily'
                      ? isSw
                        ? 'Siku (24h)'
                        : 'Daily'
                      : w === 'weekly'
                      ? isSw
                        ? 'Wiki (7d)'
                        : 'Weekly'
                      : isSw
                      ? 'Mwezi (30d)'
                      : 'Monthly'}
                  </button>
                ))}
              </div>
            </div>

            {activeWindow && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#071024] border border-white/10">
                  <p className="text-slate-400">{isSw ? 'Watumiaji Wapya' : 'New Users'}</p>
                  <p className="font-mono text-xl font-bold text-white mt-1 tabular-nums">{activeWindow.newUsers}</p>
                </div>
                <div className="p-3 rounded-xl bg-[#071024] border border-white/10">
                  <p className="text-slate-400">{isSw ? 'Walio Hai' : 'Active Users'}</p>
                  <p className="font-mono text-xl font-bold text-sky-300 mt-1 tabular-nums">{activeWindow.activeUsers}</p>
                </div>
                <div className="p-3 rounded-xl bg-[#071024] border border-white/10">
                  <p className="text-slate-400">{isSw ? 'Maombi ya AI' : 'AI Requests'}</p>
                  <p className="font-mono text-xl font-bold text-[#8B5CF6] mt-1 tabular-nums">{activeWindow.aiRequests}</p>
                </div>
                <div className="p-3 rounded-xl bg-[#071024] border border-white/10">
                  <p className="text-slate-400">{isSw ? 'Hitilafu' : 'AI Errors'}</p>
                  <p className="font-mono text-xl font-bold text-amber-300 mt-1 tabular-nums">{activeWindow.aiErrors}</p>
                </div>
                <div className="p-3 rounded-xl bg-[#071024] border border-white/10 col-span-2 sm:col-span-1">
                  <p className="text-slate-400">{isSw ? 'Mapato (TZS)' : 'Revenue (TZS)'}</p>
                  <p className="font-mono text-lg font-bold text-emerald-300 mt-1 tabular-nums">
                    {activeWindow.verifiedRevenueTsh.toLocaleString('en-US')}
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* Free vs Premium Usage + API Cost Estimate */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-2xl bg-[#0B1730] border border-white/12 p-5 space-y-4">
              <h3 className="font-display text-sm font-bold text-white">
                {isSw
                  ? `Matumizi Leo (${analytics.usageComparisonToday.date}): Free vs Premium`
                  : `Today’s Usage (${analytics.usageComparisonToday.date}): Free vs Premium`}
              </h3>
              <div className="space-y-3 text-xs">
                <div className="space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span>{isSw ? 'Ujumbe wa Free / Guest' : 'Messages (Free / Guest)'}</span>
                    <span className="font-mono text-white tabular-nums">
                      {analytics.usageComparisonToday.freeMessagesToday} / {analytics.usageComparisonToday.guestMessagesToday}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#3978F6]"
                      style={{
                        width: `${Math.round(
                          ((analytics.usageComparisonToday.freeMessagesToday +
                            analytics.usageComparisonToday.guestMessagesToday) /
                            totalMsgToday) *
                            100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span>{isSw ? 'Ujumbe wa Premium' : 'Messages (Premium)'}</span>
                    <span className="font-mono text-amber-300 tabular-nums">
                      {analytics.usageComparisonToday.premiumMessagesToday}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-amber-400"
                      style={{
                        width: `${Math.round(
                          (analytics.usageComparisonToday.premiumMessagesToday / totalMsgToday) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
                <div className="pt-2 border-t border-white/10 space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span>{isSw ? 'Picha leo (Free vs Premium)' : 'Images today (Free vs Premium)'}</span>
                    <span className="font-mono text-white tabular-nums">
                      {analytics.usageComparisonToday.freeImagesToday} vs {analytics.usageComparisonToday.premiumImagesToday}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden flex">
                    <div
                      className="h-full bg-[#19BFA5]"
                      style={{
                        width: `${Math.round(
                          (analytics.usageComparisonToday.freeImagesToday / totalImgToday) * 100
                        )}%`,
                      }}
                    />
                    <div
                      className="h-full bg-[#8B5CF6]"
                      style={{
                        width: `${Math.round(
                          (analytics.usageComparisonToday.premiumImagesToday / totalImgToday) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-2xl bg-[#0B1730] border border-white/12 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-white">
                  {isSw ? 'Matumizi na Kadirio la Gharama ya API' : 'API Usage & Estimated Cost'}
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-[10px] font-semibold text-amber-200">
                  {isSw ? 'KADIRIO TU' : 'ESTIMATE ONLY'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-[#071024] border border-white/10">
                  <p className="text-slate-400">{isSw ? 'Maombi (30d)' : 'Requests (30d)'}</p>
                  <p className="font-mono text-lg font-bold text-white mt-1 tabular-nums">
                    {analytics.apiCosts.totalAiRequests30d}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#071024] border border-white/10">
                  <p className="text-slate-400">{isSw ? 'Picha Zilizohaririwa' : 'Image Edits'}</p>
                  <p className="font-mono text-lg font-bold text-white mt-1 tabular-nums">
                    {analytics.apiCosts.totalImageEdits}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#071024] border border-white/10">
                  <p className="text-slate-400">{isSw ? 'Kadirio (USD)' : 'Est. (30d)'}</p>
                  <p className="font-mono text-lg font-bold text-emerald-300 mt-1 tabular-nums">
                    ${analytics.apiCosts.estimatedCost30dUsd.toFixed(4)}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">{analytics.apiCosts.note}</p>
            </section>
          </div>

          {/* Publish Feature Announcement */}
          <section className="rounded-2xl bg-[#0B1730] border border-white/12 p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#3978F6]" aria-hidden="true" />
              <span>{isSw ? 'Tuma Tangazo la Kipengele Kipya' : 'Publish Feature Announcement'}</span>
            </h3>
            <form onSubmit={handlePublishAnnouncement} className="space-y-3">
              <input
                type="text"
                required
                minLength={3}
                value={announcementTitle}
                onChange={(e) => setAnnouncementTitle(e.target.value)}
                placeholder={isSw ? 'Kichwa cha tangazo (mf. Kipengele kipya!)' : 'Announcement title'}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#071024] border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#3978F6]"
              />
              <textarea
                required
                minLength={5}
                rows={2}
                value={announcementBody}
                onChange={(e) => setAnnouncementBody(e.target.value)}
                placeholder={
                  isSw
                    ? 'Andika ujumbe utakaonekana kwenye arifa za watumiaji wote...'
                    : 'Write a message that appears in every signed-in user’s notifications bell...'
                }
                className="w-full p-3 rounded-xl bg-[#071024] border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#3978F6]"
              />
              <button
                type="submit"
                disabled={publishing}
                className="min-h-[40px] px-4 rounded-xl alphanova-gradient hover:opacity-95 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-2"
              >
                {publishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Megaphone className="w-3.5 h-3.5" />}
                <span>{isSw ? 'Chapisha kwa Wote' : 'Send Announcement'}</span>
              </button>
            </form>
          </section>
        </div>
      )}

      {/* SUB-TAB 2: REFERRALS REVIEW */}
      {subTab === 'referrals' && (
        <section className="rounded-2xl bg-[#0B1730] border border-white/12 p-5 space-y-4">
          <h3 className="font-display text-base font-bold text-white">
            {isSw ? 'Udhibiti wa Rufaa na Zawadi' : 'Referral Verification & Rewards'}
          </h3>
          {referrals.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              {isSw ? 'Hakuna rufaa bado.' : 'No referrals recorded yet.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/12 text-slate-400">
                    <th className="py-2 pr-3 font-medium">Referrer</th>
                    <th className="py-2 px-3 font-medium">Referred</th>
                    <th className="py-2 px-3 font-medium">Code</th>
                    <th className="py-2 px-3 font-medium">Status</th>
                    <th className="py-2 pl-3 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {referrals.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 pr-3 font-mono text-slate-200">{r.referrerKey}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-300">{r.referredKey}</td>
                      <td className="py-2.5 px-3 font-mono text-sky-300">{r.codeUsed}</td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded-full border border-white/15 bg-white/5 text-[11px] text-slate-200">
                          {r.status}
                        </span>
                      </td>
                      <td className="py-2.5 pl-3">
                        {r.status === 'pending_review' ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyKey === `approve:${r.id}`}
                              onClick={() => void handleReferralAction(r.id, 'approve')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                            >
                              <Check className="w-3 h-3" />
                              +{r.rewardCredits}
                            </button>
                            <button
                              type="button"
                              disabled={busyKey === `reject:${r.id}`}
                              onClick={() => void handleReferralAction(r.id, 'reject')}
                              className="px-2.5 py-1 rounded-lg bg-red-600/80 hover:bg-red-600 text-white text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-500">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* SUB-TAB 3: SUPPORT TICKET INBOX */}
      {subTab === 'support' && (
        <section className="rounded-2xl bg-[#0B1730] border border-white/12 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-white">
              {isSw ? 'Kikasha cha Maombi ya Msaada' : 'Customer Support Inbox'}
            </h3>
            <div className="inline-flex p-1 rounded-lg bg-[#071024] border border-white/12 text-xs">
              {(['all', 'open', 'in_progress', 'resolved'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setTicketFilter(s)}
                  className={`px-2.5 py-1 rounded-md font-semibold capitalize ${
                    ticketFilter === s ? 'bg-white text-[#071024]' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {s.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>

          {filteredTickets.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              {isSw ? 'Hakuna maombi katika kichujio hiki.' : 'No tickets in this filter.'}
            </p>
          ) : (
            <div className="space-y-3">
              {filteredTickets.map((t) => (
                <div
                  key={t.id}
                  className="p-4 rounded-xl bg-[#071024] border border-white/12 space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-bold text-white">{t.subject}</p>
                      <p className="text-[11px] text-slate-400 font-mono">
                        {t.id} · {t.userName} ({t.userEmail}) · {t.category.toUpperCase()} ·{' '}
                        {formatDateTime(t.createdAt, isSw)}
                      </p>
                    </div>
                    <select
                      aria-label="Ticket status"
                      value={statusDrafts[t.id] ?? t.status}
                      onChange={(e) =>
                        setStatusDrafts((prev) => ({
                          ...prev,
                          [t.id]: e.target.value as SupportStatus,
                        }))
                      }
                      className="min-h-[34px] px-2.5 rounded-lg bg-[#0B1730] border border-white/15 text-xs text-white"
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In Progress</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>
                  <p className="text-slate-200 whitespace-pre-wrap leading-relaxed">{t.message}</p>
                  {t.adminReply && (
                    <div className="p-2.5 rounded-lg bg-[#102044] text-emerald-100">
                      <strong className="text-[10px] uppercase tracking-wider text-emerald-300">
                        Previous reply:{' '}
                      </strong>
                      {t.adminReply}
                    </div>
                  )}
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={replyDrafts[t.id] ?? ''}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))
                      }
                      placeholder={isSw ? 'Andika jibu kwa mtumiaji...' : 'Write a reply to notify the user...'}
                      className="flex-1 min-h-[36px] px-3 rounded-lg bg-[#0B1730] border border-white/15 text-xs text-white placeholder-slate-500"
                    />
                    <button
                      type="button"
                      disabled={busyKey === `ticket:${t.id}`}
                      onClick={() => void handleUpdateTicket(t.id)}
                      className="min-h-[36px] px-4 rounded-lg bg-white text-[#071024] hover:bg-slate-100 text-xs font-bold shrink-0 disabled:opacity-50"
                    >
                      {busyKey === `ticket:${t.id}`
                        ? '...'
                        : isSw
                        ? 'Hifadhi & Jibu'
                        : 'Save & Notify'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* SUB-TAB 4: SECURITY, BACKUPS & EXTERNAL INTEGRATIONS CHECKLIST */}
      {subTab === 'backups' && (
        <div className="space-y-4">
          <section className="rounded-2xl bg-[#0B1730] border border-white/12 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  {isSw ? 'Nakala Rudufu za Hifadhidata (JSON)' : 'Database Backups (Safe JSON Snapshots)'}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {isSw
                    ? 'Nywila (hashes/salts) na siri za seva hazijumuishwi kwenye nakala rudufu.'
                    : 'Password hashes, salts, and server secrets are deliberately excluded from every snapshot.'}
                </p>
              </div>
              <button
                type="button"
                disabled={busyKey === 'backup:create'}
                onClick={() => void handleCreateBackup()}
                className="min-h-[40px] px-4 rounded-xl alphanova-gradient hover:opacity-95 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-2 shrink-0"
              >
                {busyKey === 'backup:create' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <DatabaseBackup className="w-4 h-4" />
                )}
                <span>{isSw ? 'Unda Backup Mpya' : 'Create Backup Now'}</span>
              </button>
            </div>

            {backups.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                {isSw ? 'Hakuna backup iliyohifadhiwa bado.' : 'No backup snapshots created yet.'}
              </p>
            ) : (
              <div className="divide-y divide-white/10">
                {backups.map((b) => (
                  <div
                    key={b.filename}
                    className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-white truncate">{b.filename}</p>
                      <p className="text-[11px] text-slate-400">
                        {formatBytes(b.sizeBytes)} · {formatDateTime(b.createdAt, isSw)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyKey === `backup:dl:${b.filename}`}
                        onClick={() => void handleDownloadBackup(b.filename)}
                        className="min-h-[34px] px-3 rounded-lg bg-white text-[#071024] hover:bg-slate-100 text-[11px] font-bold inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{isSw ? 'Pakua' : 'Download'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `backup:del:${b.filename}`}
                        onClick={() => void handleDeleteBackup(b.filename)}
                        aria-label={`Delete ${b.filename}`}
                        className="min-h-[34px] px-2.5 rounded-lg border border-red-400/35 bg-red-950/40 text-red-200 hover:bg-red-900/60"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl bg-[#0B1730] border border-amber-400/30 p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-amber-200 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {isSw
                  ? 'Huduma Zinazohitaji API Credentials Rasmi'
                  : 'External Services Requiring Official API Connections'}
              </span>
            </h3>
            <ul className="space-y-2 text-xs text-slate-300 leading-relaxed list-disc pl-5">
              <li>
                <strong className="text-white">HaloPesa Open API / Webhook:</strong>{' '}
                {isSw
                  ? 'Malipo ya kiotomatiki yanahitaji HALOPESA_WEBHOOK_SECRET au muunganisho rasmi wa Selcom/Pesapal.'
                  : 'Automatic payment activation requires official HaloPesa Open API credentials + HALOPESA_WEBHOOK_SECRET (or Selcom/Pesapal).'}
              </li>
              <li>
                <strong className="text-white">Photorealistic DSLR & Generative AI Video:</strong>{' '}
                {isSw
                  ? 'Inahitaji ufunguo wa kulipia wa huduma ya AI kwenye seva (hivi sasa umezimwa).'
                  : 'Requires a paid server-side cloud AI API key (currently disabled; never faked).'}
              </li>
              <li>
                <strong className="text-white">Social Media Direct Publishing:</strong>{' '}
                {isSw
                  ? 'Kuchapisha moja kwa moja Instagram/TikTok/Facebook/X kunahitaji OAuth App tokens za kila mtandao.'
                  : 'Direct auto-posting to external networks requires official platform OAuth tokens.'}
              </li>
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
