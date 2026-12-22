import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Coins,
  Crown,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Smartphone,
  X,
} from 'lucide-react';
import type {
  CreditPackage,
  HaloPesaAccountSettings,
  Language,
  PaymentProviderStatus,
  SubscriptionPaymentRecord,
} from '../types/chat';

interface FounderWalletRow {
  accountKey: string;
  paidCredits: number;
  freeUsedToday: number;
  totalEditsSucceeded: number;
  updatedAt: number;
}

interface PendingPaymentRequestRow {
  id: string;
  accountKey: string;
  packageId: string;
  amountTsh: number;
  creditsCount: number;
  phoneNumber: string;
  provider: string;
  status: string;
  transactionRef?: string | null;
  createdAt: number;
}

interface FounderCreditsPanelProps {
  language: Language;
  authToken: string | null;
}

export function FounderCreditsPanel({ language, authToken }: FounderCreditsPanelProps) {
  const isSw = language === 'sw';
  const [wallets, setWallets] = useState<FounderWalletRow[]>([]);
  const [requests, setRequests] = useState<PendingPaymentRequestRow[]>([]);
  const [packages, setPackages] = useState<CreditPackage[]>([]);
  const [paymentStatus, setPaymentStatus] = useState<PaymentProviderStatus | null>(null);
  const [loading, setLoading] = useState(false);

  // Founder HaloPesa receiving account state
  const [hpEnabled, setHpEnabled] = useState(false);
  const [hpPhone, setHpPhone] = useState('');
  const [hpName, setHpName] = useState('Alfan Mudi');
  const [savingHp, setSavingHp] = useState(false);
  const [hpFeedback, setHpFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Manual top-up state
  const [targetEmail, setTargetEmail] = useState('');
  const [creditsAmount, setCreditsAmount] = useState('5');
  const [note, setNote] = useState('HaloPesa');
  const [granting, setGranting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Premium subscriptions state
  const [subPayments, setSubPayments] = useState<SubscriptionPaymentRecord[]>([]);
  const [activePremiumCount, setActivePremiumCount] = useState(0);

  const loadOverview = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    try {
      const [creditsRes, subsRes] = await Promise.all([
        fetch('/api/founder/credits/overview', {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        fetch('/api/founder/subscriptions/overview', {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
      ]);
      const json = (await creditsRes.json()) as {
        wallets?: FounderWalletRow[];
        pendingRequests?: PendingPaymentRequestRow[];
        packages?: CreditPackage[];
        paymentStatus?: PaymentProviderStatus;
        halopesaSettings?: HaloPesaAccountSettings;
        error?: string;
      };
      if (!creditsRes.ok) {
        throw new Error(json.error || 'Failed to load credits overview.');
      }
      setWallets(json.wallets ?? []);
      setRequests(json.pendingRequests ?? []);
      setPackages(json.packages ?? []);
      setPaymentStatus(json.paymentStatus ?? null);
      if (json.halopesaSettings) {
        setHpEnabled(json.halopesaSettings.enabled);
        setHpPhone(json.halopesaSettings.accountPhone);
        setHpName(json.halopesaSettings.accountName || 'Alfan Mudi');
      }
      if (subsRes.ok) {
        const subsJson = (await subsRes.json()) as {
          payments?: SubscriptionPaymentRecord[];
          activePremiumCount?: number;
        };
        setSubPayments(subsJson.payments ?? []);
        setActivePremiumCount(subsJson.activePremiumCount ?? 0);
      }
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to load credits overview.',
      });
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleSaveHaloPesa = async (e: FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setHpFeedback(null);
    setSavingHp(true);
    try {
      const res = await fetch('/api/founder/halopesa/settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          enabled: hpEnabled,
          accountPhone: hpPhone.trim(),
          accountName: hpName.trim(),
        }),
      });
      const json = (await res.json()) as {
        halopesaSettings?: HaloPesaAccountSettings;
        paymentStatus?: PaymentProviderStatus;
        error?: string;
      };
      if (!res.ok || !json.halopesaSettings) {
        throw new Error(json.error || 'Could not save HaloPesa settings.');
      }
      setHpEnabled(json.halopesaSettings.enabled);
      setPaymentStatus(json.paymentStatus ?? null);
      setHpFeedback({
        ok: true,
        text: json.halopesaSettings.enabled
          ? isSw
            ? 'HaloPesa IMEWASHWA (ON). Watumiaji sasa wataona akaunti yako ya HaloPesa wakati wa kununua credits.'
            : 'HaloPesa is now ON. Users will see your HaloPesa account details in the credits screen.'
          : isSw
          ? 'Mipangilio ya HaloPesa imehifadhiwa (hali: IMEZIMWA).'
          : 'HaloPesa settings saved (status: OFF).',
      });
    } catch (err) {
      setHpFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to save HaloPesa settings.',
      });
    } finally {
      setSavingHp(false);
    }
  };

  const executeApproveRequest = async (requestId: string) => {
    if (!authToken) return;
    setFeedback(null);
    setGranting(true);
    try {
      const res = await fetch('/api/founder/credits/approve-request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ requestId }),
      });
      const json = (await res.json()) as {
        accountKey?: string;
        creditsAdded?: number;
        wallet?: { paidCredits: number };
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || 'Could not approve request.');
      }
      setFeedback({
        ok: true,
        text: isSw
          ? `Malipo yameidhinishwa! +${json.creditsAdded} credits zimeongezwa kwa ${json.accountKey} (Jumla: ${json.wallet?.paidCredits}).`
          : `Payment approved! +${json.creditsAdded} credits added to ${json.accountKey} (Balance: ${json.wallet?.paidCredits}).`,
      });
      await loadOverview();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to approve request.',
      });
    } finally {
      setGranting(false);
    }
  };

  const executeSubscriptionAction = async (paymentId: string, action: 'approve' | 'reject') => {
    if (!authToken) return;
    setFeedback(null);
    setGranting(true);
    try {
      const res = await fetch(
        action === 'approve'
          ? '/api/founder/subscriptions/approve'
          : '/api/founder/subscriptions/reject',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ paymentId }),
        }
      );
      const json = (await res.json()) as {
        accountKey?: string;
        expiresAt?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || 'Subscription action failed.');
      }
      setFeedback({
        ok: true,
        text:
          action === 'approve'
            ? isSw
              ? `Premium imewashwa kwa siku 30 kwa ${json.accountKey}!`
              : `Activated 30 days of Premium for ${json.accountKey}!`
            : isSw
            ? 'Ombi la Premium limekataliwa.'
            : 'Premium payment request rejected.',
      });
      await loadOverview();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Subscription action failed.',
      });
    } finally {
      setGranting(false);
    }
  };

  const executeGrant = async (email: string, amount: number, grantNote: string) => {
    if (!authToken) return;
    setFeedback(null);
    setGranting(true);
    try {
      const res = await fetch('/api/founder/credits/grant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          email,
          credits: amount,
          note: grantNote,
        }),
      });
      const json = (await res.json()) as {
        wallet?: { accountKey: string; paidCredits: number };
        error?: string;
      };
      if (!res.ok || !json.wallet) {
        throw new Error(json.error || 'Could not grant credits.');
      }
      setFeedback({
        ok: true,
        text: isSw
          ? `Credits +${amount} zimeongezwa kwa ${json.wallet.accountKey} (Jumla mpya: ${json.wallet.paidCredits}).`
          : `Added +${amount} credits to ${json.wallet.accountKey} (New balance: ${json.wallet.paidCredits}).`,
      });
      setTargetEmail('');
      await loadOverview();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to add credits.',
      });
    } finally {
      setGranting(false);
    }
  };

  const handleGrantSubmit = (e: FormEvent) => {
    e.preventDefault();
    void executeGrant(targetEmail, Number(creditsAmount), note);
  };

  return (
    <div className="space-y-4 pt-6 border-t border-white/12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
            <Coins className="w-5 h-5 text-amber-300 shrink-0" aria-hidden="true" />
            <span>
              {isSw ? 'HaloPesa & Credits za Watumiaji' : 'HaloPesa & User Credits'}
            </span>
          </h3>
          <p className="text-xs text-slate-400">
            {isSw
              ? 'Unganisha akaunti yako ya HaloPesa na uthibitishe malipo ya watumiaji. Kila mtumiaji ana picha 3 bure kwa siku.'
              : 'Configure your HaloPesa receiving account and verify user payments. Each account also gets 3 free daily edits.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="min-h-[38px] px-3 rounded-xl border border-white/15 bg-[#0B1730] hover:bg-[#14274E] text-xs font-semibold text-white inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isSw ? 'Sasisha' : 'Refresh'}</span>
        </button>
      </div>

      {/* Founder HaloPesa Account Settings */}
      <form
        onSubmit={handleSaveHaloPesa}
        className="p-4 sm:p-5 rounded-2xl bg-[#0B1730] border border-orange-400/35 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-orange-300 shrink-0" aria-hidden="true" />
            <h4 className="text-sm font-bold text-white">
              {isSw ? 'Akaunti ya HaloPesa ya Mwanzilishi' : 'Founder HaloPesa Account'}
            </h4>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer select-none">
            <input
              type="checkbox"
              checked={hpEnabled}
              onChange={(e) => setHpEnabled(e.target.checked)}
              className="w-4 h-4 accent-emerald-400"
            />
            <span className={hpEnabled ? 'text-emerald-300' : 'text-slate-400'}>
              {hpEnabled
                ? isSw
                  ? 'HaloPesa ON (Imewashwa)'
                  : 'HaloPesa ON'
                : isSw
                ? 'HaloPesa OFF (Imezimwa)'
                : 'HaloPesa OFF'}
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="hp-phone" className="block text-[11px] font-medium text-slate-300">
              {isSw ? 'Namba ya HaloPesa *' : 'HaloPesa Phone Number *'}
            </label>
            <input
              id="hp-phone"
              type="tel"
              required
              value={hpPhone}
              onChange={(e) => setHpPhone(e.target.value)}
              placeholder="062X XXX XXX"
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#071024] border border-white/15 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-white/40"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="hp-name" className="block text-[11px] font-medium text-slate-300">
              {isSw ? 'Jina la Akaunti (hiari)' : 'Account Name (optional)'}
            </label>
            <input
              id="hp-name"
              type="text"
              value={hpName}
              onChange={(e) => setHpName(e.target.value)}
              placeholder="Alfan Mudi"
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#071024] border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-white/40"
            />
          </div>
        </div>

        {hpFeedback && (
          <div
            role="status"
            className={`rounded-xl px-3.5 py-2.5 text-xs flex items-center gap-2 border ${
              hpFeedback.ok
                ? 'bg-emerald-950/70 border-emerald-400/40 text-emerald-100'
                : 'bg-red-950/70 border-red-400/40 text-red-100'
            }`}
          >
            {hpFeedback.ok ? (
              <Check className="w-4 h-4 text-emerald-300 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-300 shrink-0" />
            )}
            <span>{hpFeedback.text}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-slate-400">
            {isSw
              ? 'HaloPesa API ya kiotomatiki:'
              : 'Automatic HaloPesa API webhook:'}{' '}
            <strong className={paymentStatus?.halopesaApiConfigured ? 'text-emerald-300' : 'text-slate-300'}>
              {paymentStatus?.halopesaApiConfigured
                ? isSw
                  ? 'Imewekwa'
                  : 'Configured'
                : isSw
                ? 'Uthibitisho wa Founder (manual)'
                : 'Manual Founder Verification'}
            </strong>
          </p>
          <button
            type="submit"
            disabled={savingHp}
            className="min-h-[40px] px-4 rounded-xl bg-white text-[#071024] hover:bg-slate-100 disabled:opacity-60 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            {savingHp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{isSw ? 'Hifadhi HaloPesa' : 'Save HaloPesa'}</span>
          </button>
        </div>
      </form>

      {/* Gateway Readiness Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-[#0B1730] border border-white/12">
          <p className="text-slate-400">HaloPesa (Founder)</p>
          <p
            className={`font-semibold mt-1 ${
              paymentStatus?.halopesaEnabled ? 'text-emerald-300' : 'text-amber-200'
            }`}
          >
            {paymentStatus?.halopesaEnabled
              ? isSw
                ? 'ON — Inapokea maombi'
                : 'ON — Accepting requests'
              : isSw
              ? 'OFF — Weka namba juu'
              : 'OFF — Set account above'}
          </p>
        </div>
        <div className="p-3.5 rounded-xl bg-[#0B1730] border border-white/12">
          <p className="text-slate-400">Selcom / Pesapal API</p>
          <p className="font-semibold text-amber-200 mt-1">
            {paymentStatus?.selcomConfigured || paymentStatus?.pesapalConfigured
              ? isSw
                ? 'Funguo zipo (Standby)'
                : 'Keys set (Standby)'
              : isSw
              ? 'Yanakuja hivi karibuni'
              : 'Coming soon'}
          </p>
        </div>
        <div className="p-3.5 rounded-xl bg-[#0B1730] border border-white/12">
          <p className="text-slate-400">{isSw ? 'Vifurushi' : 'Bundles'}</p>
          <p className="font-mono text-white mt-1 tabular-nums">
            {packages.length > 0
              ? packages.map((p) => `${p.priceTsh / 1000}k=${p.credits}`).join(' · ')
              : '1k=5 · 2k=12 · 5k=35'}
          </p>
        </div>
      </div>

      {/* Premium Subscription Requests (TZS 5,000/month) */}
      <div className="rounded-2xl bg-[#0B1730] border border-amber-400/35 overflow-hidden">
        <div className="px-4 py-3 border-b border-white/10 text-xs font-semibold text-amber-200 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <Crown className="w-4 h-4 text-amber-300" aria-hidden="true" />
            <span>
              {isSw
                ? `Vifurushi vya Premium (TZS 5,000/mwezi) · Maombi ${subPayments.length}`
                : `Premium Subscriptions (TZS 5,000/mo) · ${subPayments.length} Requests`}
            </span>
          </span>
          <span className="text-[11px] font-mono text-emerald-300 tabular-nums">
            {isSw ? `${activePremiumCount} active` : `${activePremiumCount} active`}
          </span>
        </div>
        {subPayments.length === 0 ? (
          <p className="px-4 py-3 text-xs text-slate-400">
            {isSw
              ? 'Hakuna maombi ya Premium bado. Maombi ya HaloPesa ya TZS 5,000 yataonekana hapa.'
              : 'No Premium subscription requests yet. HaloPesa TZS 5,000 requests will appear here for verification.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="py-2.5 px-4 font-medium">{isSw ? 'Akaunti' : 'Account'}</th>
                  <th className="py-2.5 px-4 font-medium">{isSw ? 'Simu & Kodi' : 'Phone & Ref'}</th>
                  <th className="py-2.5 px-4 font-medium">{isSw ? 'Kiasi' : 'Amount'}</th>
                  <th className="py-2.5 px-4 font-medium text-right">{isSw ? 'Hatua' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {subPayments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-4 text-white">
                      <div>{p.accountKey}</div>
                      <div className="text-[10px] text-slate-400">
                        {new Date(p.createdAt).toLocaleDateString()}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-300">
                      <div>{p.phoneNumber}</div>
                      {p.transactionRef && (
                        <div className="text-[11px] text-orange-200">Ref: {p.transactionRef}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-slate-200 tabular-nums">
                      TZS {p.amountTsh.toLocaleString('en-US')} / 30d
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      {p.status === 'verified' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                          <Check className="w-3.5 h-3.5" />
                          {isSw ? 'Imethibitishwa' : 'Verified'}
                        </span>
                      ) : p.status === 'rejected' ? (
                        <span className="text-[11px] font-semibold text-red-300">
                          {isSw ? 'Imekataliwa' : 'Rejected'}
                        </span>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={granting}
                            onClick={() => void executeSubscriptionAction(p.id, 'approve')}
                            className="min-h-[30px] px-2.5 rounded-lg bg-amber-400 text-[#101B3D] hover:bg-amber-300 disabled:opacity-50 text-xs font-bold"
                          >
                            {isSw ? 'Washa +30d' : 'Approve +30d'}
                          </button>
                          <button
                            type="button"
                            disabled={granting}
                            aria-label={isSw ? 'Kataa' : 'Reject'}
                            onClick={() => void executeSubscriptionAction(p.id, 'reject')}
                            className="min-h-[30px] min-w-[30px] inline-flex items-center justify-center rounded-lg border border-red-400/40 text-red-300 hover:bg-red-950/60 disabled:opacity-50"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pending HaloPesa / Payment Requests */}
      {requests.length > 0 && (
        <div className="rounded-2xl bg-[#0B1730] border border-white/12 overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10 text-xs font-semibold text-slate-200 flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-orange-300" aria-hidden="true" />
            <span>
              {isSw
                ? `Maombi ya Malipo (${requests.length})`
                : `Payment Requests (${requests.length})`}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="py-2.5 px-4 font-medium">{isSw ? 'Akaunti' : 'Account'}</th>
                  <th className="py-2.5 px-4 font-medium">{isSw ? 'Simu & Kodi' : 'Phone & Ref'}</th>
                  <th className="py-2.5 px-4 font-medium">{isSw ? 'Kifurushi' : 'Bundle'}</th>
                  <th className="py-2.5 px-4 font-medium text-right">{isSw ? 'Hatua' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {requests.map((r) => {
                  const approved = r.status === 'approved';
                  return (
                    <tr key={r.id}>
                      <td className="py-2.5 px-4 text-white">
                        <div>{r.accountKey}</div>
                        <div className="text-[10px] uppercase tracking-wider text-slate-400">
                          {r.provider}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-300">
                        <div>{r.phoneNumber}</div>
                        {r.transactionRef && (
                          <div className="text-[11px] text-orange-200">
                            Ref: {r.transactionRef}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-slate-200 tabular-nums">
                        TSh {r.amountTsh.toLocaleString('en-US')} ({r.creditsCount} cr)
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {approved ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                            <Check className="w-3.5 h-3.5" />
                            {isSw ? 'Imethibitishwa' : 'Approved'}
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={granting}
                            onClick={() => void executeApproveRequest(r.id)}
                            className="min-h-[30px] px-2.5 rounded-lg bg-white text-[#071024] hover:bg-slate-100 disabled:opacity-50 text-xs font-semibold whitespace-nowrap"
                          >
                            {isSw ? `Thibitisha +${r.creditsCount}` : `Approve +${r.creditsCount}`}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Manual Credit Grant Form */}
      <form
        onSubmit={handleGrantSubmit}
        className="p-4 sm:p-5 rounded-2xl bg-[#0B1730] border border-white/12 space-y-3"
      >
        <p className="text-sm font-semibold text-white">
          {isSw ? 'Ongeza Credits kwa Mtumiaji (Mkono)' : 'Grant Credits Manually'}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5">
            <input
              type="email"
              required
              value={targetEmail}
              onChange={(e) => setTargetEmail(e.target.value)}
              placeholder={isSw ? 'Barua pepe ya mtumiaji' : 'User email address'}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#071024] border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-white/40"
            />
          </div>
          <div className="sm:col-span-2">
            <input
              type="number"
              required
              min={1}
              max={1000}
              value={creditsAmount}
              onChange={(e) => setCreditsAmount(e.target.value)}
              aria-label={isSw ? 'Idadi ya credits' : 'Credits amount'}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#071024] border border-white/15 text-xs text-white tabular-nums focus:outline-none focus:border-white/40"
            />
          </div>
          <div className="sm:col-span-3">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={isSw ? 'Maelezo (mf. HaloPesa)' : 'Note (e.g. HaloPesa)'}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#071024] border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-white/40"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={granting}
              className="w-full min-h-[42px] px-3 rounded-xl bg-white text-[#071024] hover:bg-slate-100 disabled:opacity-60 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              {granting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              <span>{isSw ? 'Ongeza' : 'Add'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
          <span className="text-slate-400">{isSw ? 'Vifurushi:' : 'Quick fill:'}</span>
          {[
            { label: 'TSh 1,000 → 5', val: '5' },
            { label: 'TSh 2,000 → 12', val: '12' },
            { label: 'TSh 5,000 → 35', val: '35' },
          ].map((q) => (
            <button
              key={q.val}
              type="button"
              onClick={() => setCreditsAmount(q.val)}
              className="px-2.5 py-1 rounded-lg border border-white/15 hover:bg-white/10 tabular-nums"
            >
              {q.label}
            </button>
          ))}
        </div>

        {feedback && (
          <div
            role="status"
            className={`rounded-xl px-3.5 py-2.5 text-xs flex items-center gap-2 border ${
              feedback.ok
                ? 'bg-emerald-950/70 border-emerald-400/40 text-emerald-100'
                : 'bg-red-950/70 border-red-400/40 text-red-100'
            }`}
          >
            {feedback.ok ? (
              <Check className="w-4 h-4 text-emerald-300 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-300 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </form>

      {/* Existing Credit Wallets */}
      {wallets.length > 0 && (
        <div className="rounded-2xl bg-[#0B1730] border border-white/12 overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10 text-xs font-semibold text-slate-200">
            {isSw ? 'Salio la Credits za Watumiaji' : 'User Credit Wallets'}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="py-2.5 px-4 font-medium">{isSw ? 'Akaunti' : 'Account'}</th>
                  <th className="py-2.5 px-4 font-medium text-right">{isSw ? 'Credits' : 'Paid Credits'}</th>
                  <th className="py-2.5 px-4 font-medium text-right">{isSw ? 'Bure Leo' : 'Free Used Today'}</th>
                  <th className="py-2.5 px-4 font-medium text-right">{isSw ? 'Jumla Edit' : 'Total Edits'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {wallets.map((w) => (
                  <tr key={w.accountKey}>
                    <td className="py-2.5 px-4 text-white">{w.accountKey}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-amber-200 tabular-nums">
                      {w.paidCredits}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-300 tabular-nums">
                      {w.freeUsedToday} / 3
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-300 tabular-nums">
                      {w.totalEditsSucceeded}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
