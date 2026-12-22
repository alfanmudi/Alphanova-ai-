import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  Clock,
  Copy,
  Crown,
  ImageIcon,
  Loader2,
  LogIn,
  MessageSquare,
  Receipt,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  Language,
  PaymentProviderStatus,
  SubscriptionSnapshot,
} from '../types/chat';

interface SubscriptionModalProps {
  open: boolean;
  language: Language;
  authUser: AuthUser | null;
  authToken: string | null;
  subscription: SubscriptionSnapshot | null;
  paymentStatus: PaymentProviderStatus | null;
  reasonMessage?: string | null;
  onClose: () => void;
  onOpenAuth: () => void;
  onSubscriptionUpdated: (snapshot: SubscriptionSnapshot) => void;
}

function formatDateShort(ts: number | null, isSw: boolean): string {
  if (!ts) return isSw ? 'Haipo' : 'None';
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

export function SubscriptionModal({
  open,
  language,
  authUser,
  authToken,
  subscription,
  paymentStatus,
  reasonMessage,
  onClose,
  onOpenAuth,
  onSubscriptionUpdated,
}: SubscriptionModalProps) {
  const isSw = language === 'sw';
  const [tab, setTab] = useState<'upgrade' | 'history'>('upgrade');
  const [phone, setPhone] = useState('');
  const [transactionRef, setTransactionRef] = useState('');
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [liveStatus, setLiveStatus] = useState<PaymentProviderStatus | null>(paymentStatus);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDowngrade, setConfirmDowngrade] = useState(false);
  const [downgrading, setDowngrading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);

  useEffect(() => {
    setLiveStatus(paymentStatus);
  }, [paymentStatus]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmation(null);
    let active = true;

    fetch('/api/subscriptions/plans')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.paymentStatus) return;
        setLiveStatus(data.paymentStatus as PaymentProviderStatus);
      })
      .catch(() => {
        // Keep last known payment status
      });

    if (authToken) {
      fetch('/api/subscriptions/me', {
        headers: { Authorization: `Bearer ${authToken}` },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active || !data) return;
          if (data.subscription) {
            onSubscriptionUpdated(data.subscription as SubscriptionSnapshot);
          }
          if (data.paymentStatus) {
            setLiveStatus(data.paymentStatus as PaymentProviderStatus);
          }
        })
        .catch(() => {
          // Keep current state
        });
    }

    return () => {
      active = false;
    };
  }, [open, authToken, onSubscriptionUpdated]);

  if (!open) return null;

  const activeStatus = liveStatus ?? paymentStatus;
  const halopesa = activeStatus?.halopesaAccount;
  const halopesaOn = Boolean(activeStatus?.halopesaEnabled && halopesa?.accountPhone);
  const isPremium = Boolean(subscription?.plan === 'premium' && subscription.isActive);
  const statusLabel = (() => {
    if (!subscription) return isSw ? 'Bure (Free)' : 'Free';
    if (subscription.isFounder) return isSw ? 'Founder (Premium)' : 'Founder (Premium)';
    if (subscription.status === 'active') return isSw ? 'Inatumika (Active)' : 'Active';
    if (subscription.status === 'pending') return isSw ? 'Inasubiri Uthibitisho' : 'Pending Verification';
    if (subscription.status === 'expired') return isSw ? 'Imeisha Muda (Expired)' : 'Expired';
    return isSw ? 'Bure (Free)' : 'Free';
  })();

  const handleCopyPhone = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedPhone(true);
      window.setTimeout(() => setCopiedPhone(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!authUser || !authToken) {
      onClose();
      onOpenAuth();
      return;
    }

    setError(null);
    setConfirmation(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/subscriptions/request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          phoneNumber: phone.trim(),
          transactionRef: transactionRef.trim(),
          language,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
        subscription?: SubscriptionSnapshot;
        paymentStatus?: PaymentProviderStatus;
      };
      if (!res.ok) {
        throw new Error(json.error || (isSw ? 'Imeshindwa kutuma ombi.' : 'Could not submit payment request.'));
      }
      if (json.subscription) {
        onSubscriptionUpdated(json.subscription);
      }
      if (json.paymentStatus) {
        setLiveStatus(json.paymentStatus);
      }
      setConfirmation(
        json.message ||
          (isSw
            ? 'Ombi lako limepokelewa na kusubiri uthibitisho. Premium haijawashwa kiotomatiki.'
            : 'Your request is pending verification. Premium is not activated automatically.')
      );
      setTransactionRef('');
    } catch (err) {
      setError(err instanceof Error ? err.message : isSw ? 'Hitilafu imetokea.' : 'An error occurred.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDowngrade = async () => {
    if (!authToken) return;
    setError(null);
    setConfirmation(null);
    setDowngrading(true);
    try {
      const res = await fetch('/api/subscriptions/downgrade', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        subscription?: SubscriptionSnapshot;
      };
      if (!res.ok) {
        throw new Error(
          json.error || (isSw ? 'Imeshindwa kurudi kwenye Free Plan.' : 'Could not downgrade to Free plan.')
        );
      }
      if (json.subscription) {
        onSubscriptionUpdated(json.subscription);
      }
      setConfirmDowngrade(false);
      setConfirmation(
        isSw
          ? 'Akaunti yako imerudi kwenye mpango wa Bure (Free Plan).'
          : 'Your account has been downgraded to the Free Plan.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : isSw ? 'Hitilafu imetokea.' : 'An error occurred.');
    } finally {
      setDowngrading(false);
    }
  };

  const msgLimit = subscription?.dailyMessagesLimit ?? 25;
  const msgUsed = subscription?.dailyMessagesUsedToday ?? 0;
  const msgPct = Math.min(100, Math.round((msgUsed / Math.max(1, msgLimit)) * 100));

  const imgLimit = subscription?.dailyImagesLimit ?? 3;
  const imgUsed = subscription?.dailyImagesUsedToday ?? 0;
  const imgPct = Math.min(100, Math.round((imgUsed / Math.max(1, imgLimit)) * 100));

  const payments = subscription?.paymentHistory ?? [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="subscription-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#040914]/82 backdrop-blur-sm"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-[#0B1730] border border-white/15 text-white shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/12 bg-[#09142B] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-lg shadow-amber-500/20">
              <Crown className="w-5 h-5 text-[#101B3D]" aria-hidden="true" />
            </div>
            <div>
              <h2 id="subscription-modal-title" className="font-display text-base font-bold text-white">
                {isSw ? 'ALPHANOVA AI Premium' : 'ALPHANOVA AI Plans'}
              </h2>
              <p className="text-[11px] text-slate-300">
                {isSw ? 'Free & Premium (TZS 5,000 / mwezi)' : 'Free & Premium (TZS 5,000 / month)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isSw ? 'Funga' : 'Close'}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto">
          {reasonMessage && (
            <div
              role="status"
              className="rounded-xl bg-amber-950/60 border border-amber-400/40 px-3.5 py-2.5 text-xs text-amber-100 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <span>{reasonMessage}</span>
            </div>
          )}

          {/* Current Account Subscription Status Strip */}
          {authUser && (
            <div className="p-4 rounded-2xl bg-[#071024] border border-white/12 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      isPremium
                        ? 'bg-gradient-to-r from-amber-400/25 to-orange-500/25 border border-amber-400/50 text-amber-200'
                        : 'bg-white/10 border border-white/15 text-slate-200'
                    }`}
                  >
                    {isPremium && <Crown className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />}
                    <span>{isPremium ? 'PREMIUM' : 'FREE PLAN'}</span>
                  </span>
                  <span className="text-xs font-medium text-slate-300">{statusLabel}</span>
                </div>
                {subscription?.expiresAt && !subscription.isFounder && (
                  <div className="flex items-center gap-1.5 text-xs text-slate-300 tabular-nums">
                    <Calendar className="w-3.5 h-3.5 text-[#19BFA5]" aria-hidden="true" />
                    <span>
                      {isSw ? 'Mwisho: ' : 'Expires: '}
                      <strong className="text-white">{formatDateShort(subscription.expiresAt, isSw)}</strong>
                    </span>
                  </div>
                )}
              </div>

              {/* Daily Usage Progress */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-300">
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="w-3 h-3 text-[#3978F6]" aria-hidden="true" />
                      {isSw ? 'Ujumbe wa AI leo' : 'AI Messages today'}
                    </span>
                    <span className="font-mono font-semibold text-white tabular-nums">
                      {msgUsed} / {msgLimit}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#3978F6] to-[#8B5CF6]"
                      style={{ width: `${msgPct}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-300">
                    <span className="inline-flex items-center gap-1">
                      <ImageIcon className="w-3 h-3 text-[#19BFA5]" aria-hidden="true" />
                      {isSw ? 'Picha za AI leo' : 'AI Images today'}
                    </span>
                    <span className="font-mono font-semibold text-white tabular-nums">
                      {imgUsed} / {imgLimit}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#19BFA5] to-emerald-400"
                      style={{ width: `${imgPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Modal Navigation Tabs */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#071024] border border-white/12">
            <button
              type="button"
              onClick={() => setTab('upgrade')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                tab === 'upgrade' ? 'bg-white text-[#071024]' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Crown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isSw ? 'Vifurushi & Malipo' : 'Plans & Upgrade'}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                tab === 'history' ? 'bg-white text-[#071024]' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {isSw ? `Historia (${payments.length})` : `Payment History (${payments.length})`}
              </span>
            </button>
          </div>

          {tab === 'upgrade' ? (
            <div className="space-y-5">
              {/* Plan Comparison Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Free Plan */}
                <div className="p-4 rounded-2xl bg-[#071024] border border-white/12 space-y-3 flex flex-col">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      {isSw ? 'Mpango wa Bure' : 'Free Plan'}
                    </p>
                    <p className="font-display text-2xl font-bold text-white mt-1 tabular-nums">
                      TZS 0
                      <span className="text-xs font-normal text-slate-400">
                        {isSw ? ' / mwezi' : ' / month'}
                      </span>
                    </p>
                  </div>
                  <ul className="space-y-2 text-xs text-slate-300 flex-1">
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>{isSw ? 'Ujumbe 25 wa AI kwa siku' : '25 AI messages per day'}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>{isSw ? 'Picha 3 za AI kwa siku' : '3 AI image generations per day'}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>{isSw ? 'Akaunti ya bure kwa watumiaji wapya' : 'Free account for new users'}</span>
                    </li>
                  </ul>
                  {!isPremium ? (
                    <div className="pt-2 border-t border-white/10 text-[11px] font-semibold text-slate-400">
                      {isSw ? 'Mpango wako wa sasa' : 'Your current plan'}
                    </div>
                  ) : (
                    subscription &&
                    !subscription.isFounder && (
                      <div className="pt-2 border-t border-white/10 space-y-2">
                        {confirmDowngrade ? (
                          <div className="space-y-2">
                            <p className="text-[11px] text-amber-200 leading-snug">
                              {isSw
                                ? 'Una uhakika unataka kurudi Free Plan sasa? Vikomo vya kila siku vitapungua.'
                                : 'Downgrade to Free now? Daily limits will return to 25 msgs / 3 images.'}
                            </p>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={downgrading}
                                onClick={() => void handleDowngrade()}
                                className="min-h-[32px] px-3 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[11px] font-bold disabled:opacity-60"
                              >
                                {downgrading ? '...' : isSw ? 'Ndio, Rudi Free' : 'Confirm Downgrade'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDowngrade(false)}
                                className="min-h-[32px] px-2.5 rounded-lg border border-white/15 text-[11px] text-slate-300 hover:text-white"
                              >
                                {isSw ? 'Ghairi' : 'Cancel'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDowngrade(true)}
                            className="w-full min-h-[34px] px-3 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-[11px] font-semibold text-slate-200 transition-colors"
                          >
                            {isSw ? 'Rudi kwenye Free Plan' : 'Downgrade to Free'}
                          </button>
                        )}
                      </div>
                    )
                  )}
                </div>

                {/* Premium Plan */}
                <div className="p-4 rounded-2xl bg-gradient-to-br from-[#162755] via-[#1C2150] to-[#27194B] border border-amber-400/50 space-y-3 flex flex-col shadow-lg shadow-amber-500/10">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1">
                        <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isSw ? 'Premium Plan' : 'Premium Plan'}</span>
                      </p>
                      <p className="font-display text-2xl font-bold text-white mt-1 tabular-nums">
                        TZS 5,000
                        <span className="text-xs font-normal text-slate-300">
                          {isSw ? ' / mwezi' : ' / month'}
                        </span>
                      </p>
                    </div>
                  </div>
                  <ul className="space-y-2 text-xs text-slate-100 flex-1">
                    <li className="flex items-start gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                      <span>{isSw ? 'Ujumbe 250 wa AI kwa siku (10× zaidi)' : '250 AI messages per day (10× higher)'}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                      <span>{isSw ? 'Picha 30 za AI kwa siku (10× zaidi)' : '30 AI image generations per day (10× more)'}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                      <span>{isSw ? 'Uwezo wa kuhariri picha (Image Editing)' : 'Image editing features included'}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                      <span>{isSw ? 'Beji ya Premium kwenye akaunti yako' : 'Premium badge on your account'}</span>
                    </li>
                  </ul>
                  {isPremium && (
                    <div className="pt-2 border-t border-white/15 text-[11px] font-semibold text-emerald-300 flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5" />
                      <span>{isSw ? 'Inatumika sasa — ongeza siku 30 chini' : 'Active now — renew +30 days below'}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* HaloPesa Payment Instructions (Ordinary HaloPesa Account ONLY — No Lipa Namba!) */}
              <div className="p-4 rounded-2xl bg-[#071024] border border-orange-400/35 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-orange-300 shrink-0" aria-hidden="true" />
                    <h3 className="text-sm font-bold text-white">
                      {isSw ? 'Njia ya Malipo: HaloPesa' : 'Payment Method: HaloPesa'}
                    </h3>
                  </div>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                      halopesaOn
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : 'bg-amber-500/15 text-amber-200 border border-amber-400/35'
                    }`}
                  >
                    {halopesaOn
                      ? isSw
                        ? 'Akaunti ipo tayari'
                        : 'Receiving Account Ready'
                      : isSw
                      ? 'Inasubiri muunganisho'
                      : 'Awaiting Setup'}
                  </span>
                </div>

                {halopesaOn && halopesa ? (
                  <div className="space-y-2.5 text-xs text-slate-200">
                    <p className="text-slate-300 leading-relaxed">
                      {isSw
                        ? 'Tuma TZS 5,000 kwenda akaunti ya kawaida ya HaloPesa hapa chini, kisha weka namba yako na kumbukumbu ya muamala (SMS Transaction ID) kwa ajili ya uthibitisho.'
                        : 'Send TZS 5,000 to the ordinary HaloPesa account below, then submit your HaloPesa phone number and SMS transaction reference ID for verification.'}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#0B1730] border border-white/12">
                      <div>
                        <p className="text-[11px] text-slate-400">
                          {isSw ? 'Akaunti ya kawaida ya HaloPesa' : 'Ordinary HaloPesa Account'}
                        </p>
                        <p className="font-mono text-base font-bold text-white tracking-wide mt-0.5">
                          {halopesa.accountPhone}
                        </p>
                        {halopesa.accountName && (
                          <p className="text-xs text-slate-300 mt-0.5">{halopesa.accountName}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyPhone(halopesa.accountPhone)}
                        className="min-h-[36px] px-3 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                      >
                        {copiedPhone ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedPhone ? (isSw ? 'Imenakiliwa' : 'Copied') : isSw ? 'Nakili' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-amber-100/90 leading-relaxed">
                    {isSw
                      ? 'Malipo ya HaloPesa (akaunti ya kawaida) bado hayajawashwa na msimamizi. Unaweza kuhifadhi ombi lako hapa chini, lakini hakuna malipo yaliyokatwa wala Premium haijawashwa hadi huduma rasmi itakapounganishwa na malipo kuthibitishwa.'
                      : 'HaloPesa receiving account is not configured yet. You can record an upgrade request below, and no charge will be made or Premium activated until the ordinary HaloPesa account or official HaloPesa payment service is connected and verified.'}
                  </p>
                )}

                <div className="flex items-start gap-2 rounded-xl bg-sky-950/50 border border-sky-400/30 px-3 py-2 text-[11px] text-sky-100">
                  <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    {isSw
                      ? 'Ulinzi wa malipo: Premium HAIWASHWI kiotomatiki. Itawashwa kwa siku 30 mara tu malipo yako ya TZS 5,000 yatakapothibitishwa.'
                      : 'Payment security: Premium is NEVER activated automatically. It unlocks for 30 days only after your TZS 5,000 HaloPesa payment is verified.'}
                  </span>
                </div>
              </div>

              {/* Submit Form */}
              {!authUser ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAuth();
                  }}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:opacity-95 text-[#101B3D] text-sm font-bold flex items-center justify-center gap-2"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>{isSw ? 'Ingia Ili Kupanda Premium' : 'Sign In to Upgrade to Premium'}</span>
                </button>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="sub-hp-phone" className="block text-xs font-medium text-slate-300">
                        {isSw ? 'Namba yako ya HaloPesa *' : 'Your HaloPesa Phone Number *'}
                      </label>
                      <input
                        id="sub-hp-phone"
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="062X XXX XXX"
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#071024] border border-white/15 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-white/40"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="sub-hp-ref" className="block text-xs font-medium text-slate-300">
                        {halopesaOn
                          ? isSw
                            ? 'Kumbukumbu ya Muamala (SMS Ref) *'
                            : 'Transaction Reference ID *'
                          : isSw
                          ? 'Kumbukumbu ya Muamala (hiari)'
                          : 'Transaction Reference (optional)'}
                      </label>
                      <input
                        id="sub-hp-ref"
                        type="text"
                        required={halopesaOn}
                        value={transactionRef}
                        onChange={(e) => setTransactionRef(e.target.value)}
                        placeholder={isSw ? 'Mf: HP123456789' : 'e.g. HP123456789'}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#071024] border border-white/15 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-white/40"
                      />
                    </div>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl bg-red-950/70 border border-red-400/40 px-3.5 py-2.5 text-xs text-red-100 flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  {confirmation && (
                    <div
                      role="status"
                      className="rounded-xl bg-emerald-950/70 border border-emerald-400/40 px-3.5 py-2.5 text-xs text-emerald-100 flex items-start gap-2"
                    >
                      <Clock className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                      <span>{confirmation}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:opacity-95 disabled:opacity-60 text-[#101B3D] text-sm font-bold flex items-center justify-center gap-2 transition-opacity"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Crown className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>
                      {halopesaOn
                        ? isSw
                          ? 'Wasilisha Malipo ya TZS 5,000 (Thibitisha)'
                          : 'Submit TZS 5,000 HaloPesa Verification'
                        : isSw
                        ? 'Hifadhi Ombi la Premium (TZS 5,000/mwezi)'
                        : 'Save Premium Upgrade Request (TZS 5,000/mo)'}
                    </span>
                  </button>
                </form>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {payments.length === 0 ? (
                <div className="p-8 rounded-2xl bg-[#071024] border border-white/12 text-center space-y-2">
                  <Receipt className="w-8 h-8 text-slate-500 mx-auto" aria-hidden="true" />
                  <p className="text-sm font-semibold text-white">
                    {isSw ? 'Hakuna historia ya malipo bado' : 'No payment history yet'}
                  </p>
                  <p className="text-xs text-slate-400">
                    {isSw
                      ? 'Maombi yako yote ya Premium ya HaloPesa yataonekana hapa.'
                      : 'All your HaloPesa Premium payment requests and verifications will appear here.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {payments.map((p) => {
                    const badgeClass =
                      p.status === 'verified'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                        : p.status === 'rejected'
                        ? 'bg-red-500/20 text-red-200 border-red-400/40'
                        : 'bg-amber-500/20 text-amber-200 border-amber-400/40';
                    const badgeLabel =
                      p.status === 'verified'
                        ? isSw
                          ? 'Imethibitishwa'
                          : 'Verified'
                        : p.status === 'rejected'
                        ? isSw
                          ? 'Imekataliwa'
                          : 'Rejected'
                        : p.status === 'pending_verification'
                        ? isSw
                          ? 'Inasubiri Uthibitisho'
                          : 'Pending Verification'
                        : isSw
                        ? 'Inasubiri HaloPesa'
                        : 'Awaiting Setup';

                    return (
                      <div
                        key={p.id}
                        className="p-3.5 rounded-xl bg-[#071024] border border-white/12 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-white">
                              Premium · TZS {p.amountTsh.toLocaleString('en-US')}
                            </span>
                            <span className="text-[10px] uppercase tracking-wider text-slate-400">
                              {p.provider}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono flex flex-wrap gap-x-3 gap-y-0.5">
                            <span>{formatDateShort(p.createdAt, isSw)}</span>
                            <span>{p.phoneNumber}</span>
                            {p.transactionRef && <span className="text-orange-200">Ref: {p.transactionRef}</span>}
                          </div>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold whitespace-nowrap ${badgeClass}`}>
                          {badgeLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
