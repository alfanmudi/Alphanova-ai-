import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Gift,
  Link2,
  Loader2,
  LogIn,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import type { AuthUser, Language, ReferralDashboardData } from '../types/chat';

interface ReferralsViewProps {
  language: Language;
  authUser: AuthUser | null;
  authToken: string | null;
  initialReferralCode?: string | null;
  onOpenAuth: () => void;
  onBack?: () => void;
}

function formatDate(ts: number, isSw: boolean): string {
  try {
    return new Date(ts).toLocaleDateString(isSw ? 'sw-TZ' : 'en-GB', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return new Date(ts).toISOString().slice(0, 10);
  }
}

export function ReferralsView({
  language,
  authUser,
  authToken,
  initialReferralCode,
  onOpenAuth,
}: ReferralsViewProps) {
  const isSw = language === 'sw';
  const [data, setData] = useState<ReferralDashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const [applyInput, setApplyInput] = useState(initialReferralCode?.trim().toUpperCase() ?? '');
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [applySuccess, setApplySuccess] = useState<string | null>(null);

  useEffect(() => {
    if (initialReferralCode && !applyInput) {
      setApplyInput(initialReferralCode.trim().toUpperCase());
    }
  }, [initialReferralCode, applyInput]);

  const loadDashboard = useCallback(async () => {
    if (!authToken || !authUser) {
      setData(null);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/referrals/me', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = (await res.json()) as ReferralDashboardData & { error?: string };
      if (!res.ok) {
        throw new Error(json.error || (isSw ? 'Imeshindwa kupakia taarifa za rufaa.' : 'Could not load referrals.'));
      }
      setData(json);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : isSw ? 'Hitilafu ya mtandao.' : 'Network error.');
    } finally {
      setLoading(false);
    }
  }, [authToken, authUser, isSw]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const inviteLink = data?.code ? `${window.location.origin}/?ref=${encodeURIComponent(data.code)}` : '';

  const copyText = async (value: string, kind: 'code' | 'link') => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      if (kind === 'code') {
        setCopiedCode(true);
        window.setTimeout(() => setCopiedCode(false), 1800);
      } else {
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 1800);
      }
    } catch {
      // Clipboard unavailable
    }
  };

  const handleApply = async (e: FormEvent) => {
    e.preventDefault();
    if (!authToken) {
      onOpenAuth();
      return;
    }
    setApplyError(null);
    setApplySuccess(null);
    setApplying(true);
    try {
      const res = await fetch('/api/referrals/apply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ code: applyInput.trim().toUpperCase() }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        codeUsed?: string;
        error?: string;
        dashboard?: ReferralDashboardData;
      };
      if (!res.ok) {
        throw new Error(json.error || (isSw ? 'Msimbo haukukubalika.' : 'Could not apply referral code.'));
      }
      if (json.dashboard) {
        setData(json.dashboard);
      } else {
        await loadDashboard();
      }
      setApplySuccess(
        isSw
          ? `Msimbo ${json.codeUsed ?? applyInput} umewasilishwa kwa uhakiki. Zawadi itatolewa baada ya kuthibitishwa.`
          : `Referral code ${json.codeUsed ?? applyInput} submitted for review. Rewards are granted after verification.`
      );
      setApplyInput('');
    } catch (err) {
      setApplyError(err instanceof Error ? err.message : isSw ? 'Hitilafu imetokea.' : 'An error occurred.');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#071024] text-white">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6">
        {/* Header */}
        <div className="space-y-2 border-b border-white/12 pb-6">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#8B5CF6]">
            <Gift className="w-4 h-4" aria-hidden="true" />
            <span>{isSw ? 'Mpango wa Mialiko (Referrals)' : 'Referral Program'}</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {isSw ? 'Alika Marafiki, Pata Credits' : 'Invite Friends, Earn Image Credits'}
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">
            {isSw
              ? 'Shiriki msimbo wako wa kipekee na marafiki. Kila rufaa itakayothibitishwa inakuletea +2 credits za bure za picha.'
              : 'Share your unique referral code with friends. Every verified referral earns +2 bonus image credits.'}
          </p>
        </div>

        {!authUser || !authToken ? (
          <div className="rounded-2xl bg-[#0B1730] border border-white/12 p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-[#16244E] border border-white/15 flex items-center justify-center mx-auto text-[#FBBF24]">
              <Gift className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h2 className="font-display text-lg font-bold text-white">
                {isSw ? 'Ingia kupata msimbo wako wa mialiko' : 'Sign in to get your unique referral code'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300">
                {isSw
                  ? 'Akaunti inahitajika ili kulinda zawadi za mialiko na kufuatilia marafiki uliowaalika.'
                  : 'An account is required to protect referral rewards and track your invited friends.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="min-h-[44px] px-6 rounded-xl alphanova-gradient text-white text-sm font-semibold inline-flex items-center gap-2 hover:opacity-95 transition-opacity"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>{isSw ? 'Ingia / Fungua Akaunti' : 'Sign In / Create Account'}</span>
            </button>
          </div>
        ) : loading && !data ? (
          <div className="rounded-2xl bg-[#0B1730] border border-white/12 p-10 text-center text-sm text-slate-300 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{isSw ? 'Inapakia mialiko yako...' : 'Loading your referrals...'}</span>
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="rounded-2xl bg-red-950/70 border border-red-400/40 p-5 text-sm text-red-100 flex items-start gap-2.5"
          >
            <AlertCircle className="w-5 h-5 text-red-300 shrink-0 mt-0.5" />
            <span>{loadError}</span>
          </div>
        ) : data ? (
          <>
            {/* Unique Code & Invite Link Card */}
            <section className="rounded-2xl bg-[#0B1730] border border-[#3978F6]/35 p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    {isSw ? 'Msimbo Wako wa Kipekee' : 'Your Unique Referral Code'}
                  </p>
                  <p className="font-mono text-2xl sm:text-3xl font-bold tracking-wider text-white select-all">
                    {data.code}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void copyText(data.code, 'code')}
                    className="min-h-[42px] px-4 rounded-xl bg-white text-[#071024] hover:bg-slate-100 text-xs font-bold inline-flex items-center gap-2 transition-colors"
                  >
                    {copiedCode ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedCode ? (isSw ? 'Imenakiliwa' : 'Copied') : isSw ? 'Nakili Msimbo' : 'Copy Code'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyText(inviteLink, 'link')}
                    className="min-h-[42px] px-4 rounded-xl border border-white/20 bg-white/8 hover:bg-white/15 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                  >
                    {copiedLink ? <Check className="w-4 h-4 text-emerald-300" /> : <Link2 className="w-4 h-4" />}
                    <span>{copiedLink ? (isSw ? 'Kiungo kimenakiliwa' : 'Link Copied') : isSw ? 'Nakili Kiungo' : 'Copy Invite Link'}</span>
                  </button>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-xl bg-sky-950/50 border border-sky-400/30 px-3.5 py-2.5 text-xs text-sky-100">
                <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {isSw
                    ? `Zawadi za rufaa (+${data.rewardCreditsPerReferral} credits kwa kila rafiki) hukaguliwa na msimamizi kabla ya kuongezwa ili kuzuia udanganyifu.`
                    : `To prevent abuse, referral rewards (+${data.rewardCreditsPerReferral} image credits per friend) are verified by the admin before crediting.`}
                </span>
              </div>
            </section>

            {/* KPI Strip */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="rounded-2xl bg-[#0B1730] border border-white/12 p-4 space-y-1">
                <p className="text-[11px] font-medium text-slate-400">
                  {isSw ? 'Walioalikwa' : 'Total Invited'}
                </p>
                <p className="font-mono text-2xl font-bold text-white tabular-nums">
                  {data.stats.totalInvited}
                </p>
              </div>
              <div className="rounded-2xl bg-[#0B1730] border border-white/12 p-4 space-y-1">
                <p className="text-[11px] font-medium text-slate-400">
                  {isSw ? 'Zilizothibitishwa' : 'Verified'}
                </p>
                <p className="font-mono text-2xl font-bold text-emerald-300 tabular-nums">
                  {data.stats.rewardedCount}
                </p>
              </div>
              <div className="rounded-2xl bg-[#0B1730] border border-white/12 p-4 space-y-1">
                <p className="text-[11px] font-medium text-slate-400">
                  {isSw ? 'Zinasubiri' : 'Pending Review'}
                </p>
                <p className="font-mono text-2xl font-bold text-amber-300 tabular-nums">
                  {data.stats.pendingCount}
                </p>
              </div>
              <div className="rounded-2xl bg-[#0B1730] border border-white/12 p-4 space-y-1">
                <p className="text-[11px] font-medium text-slate-400 inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-[#FBBF24]" />
                  <span>{isSw ? 'Credits Ulizopata' : 'Credits Earned'}</span>
                </p>
                <p className="font-mono text-2xl font-bold text-[#FBBF24] tabular-nums">
                  +{data.stats.totalCreditsEarned}
                </p>
              </div>
            </section>

            {/* Apply a Friend's Code */}
            <section className="rounded-2xl bg-[#0B1730] border border-white/12 p-5 sm:p-6 space-y-3">
              <h2 className="font-display text-base font-bold text-white">
                {isSw ? 'Una msimbo wa rafiki?' : "Have a friend's referral code?"}
              </h2>
              {data.appliedReferral ? (
                <div className="rounded-xl bg-emerald-950/50 border border-emerald-400/35 px-4 py-3 text-xs text-emerald-100 flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                  <span>
                    {isSw
                      ? `Umetumia msimbo ${data.appliedReferral.codeUsed} (${data.appliedReferral.status}).`
                      : `You applied code ${data.appliedReferral.codeUsed} (status: ${data.appliedReferral.status}).`}
                  </span>
                </div>
              ) : (
                <form onSubmit={handleApply} className="space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      value={applyInput}
                      onChange={(e) => setApplyInput(e.target.value.toUpperCase())}
                      placeholder="ALPHA-XXXXXX"
                      aria-label={isSw ? 'Msimbo wa rufaa' : 'Referral code'}
                      className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#071024] border border-white/15 font-mono text-sm text-white placeholder-slate-500 uppercase focus:outline-none focus:border-[#3978F6]"
                    />
                    <button
                      type="submit"
                      disabled={applying || !applyInput.trim()}
                      className="min-h-[42px] px-5 rounded-xl alphanova-gradient hover:opacity-95 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shrink-0"
                    >
                      {applying && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{isSw ? 'Tumia Msimbo' : 'Apply Code'}</span>
                    </button>
                  </div>
                  {applyError && (
                    <p role="alert" className="text-xs text-red-300 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{applyError}</span>
                    </p>
                  )}
                  {applySuccess && (
                    <p role="status" className="text-xs text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{applySuccess}</span>
                    </p>
                  )}
                </form>
              )}
            </section>

            {/* Referral History */}
            <section className="rounded-2xl bg-[#0B1730] border border-white/12 p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#19BFA5]" aria-hidden="true" />
                <h2 className="font-display text-base font-bold text-white">
                  {isSw ? 'Historia ya Mialiko Yako' : 'Your Referral History'}
                </h2>
              </div>

              {data.referrals.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  {isSw
                    ? 'Bado hujapata rufaa. Shiriki msimbo wako kuanza.'
                    : 'No referrals recorded yet. Share your code above to get started.'}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/12 text-slate-400">
                        <th className="py-2 pr-3 font-medium">{isSw ? 'Rafiki' : 'Friend'}</th>
                        <th className="py-2 px-3 font-medium">{isSw ? 'Tarehe' : 'Date'}</th>
                        <th className="py-2 px-3 font-medium">{isSw ? 'Zawadi' : 'Reward'}</th>
                        <th className="py-2 pl-3 font-medium">{isSw ? 'Hali' : 'Status'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {data.referrals.map((r) => (
                        <tr key={r.id}>
                          <td className="py-2.5 pr-3 font-mono text-slate-200">{r.referredKey}</td>
                          <td className="py-2.5 px-3 text-slate-400 whitespace-nowrap">
                            {formatDate(r.createdAt, isSw)}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[#FBBF24] whitespace-nowrap">
                            +{r.rewardCredits}
                          </td>
                          <td className="py-2.5 pl-3 whitespace-nowrap">
                            {r.status === 'rewarded' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-semibold">
                                <Check className="w-3 h-3" />
                                {isSw ? 'Imelipwa' : 'Rewarded'}
                              </span>
                            ) : r.status === 'rejected' ? (
                              <span className="px-2 py-0.5 rounded-full bg-red-500/20 border border-red-400/40 text-red-200 text-[11px] font-semibold">
                                {isSw ? 'Imekataliwa' : 'Rejected'}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-semibold">
                                <Clock className="w-3 h-3" />
                                {isSw ? 'Inakaguliwa' : 'Pending'}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}
