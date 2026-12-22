import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Coins,
  Copy,
  Loader2,
  LogIn,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  CreditPackage,
  CreditWallet,
  Language,
  PaymentProviderStatus,
} from '../types/chat';

interface BuyCreditsModalProps {
  open: boolean;
  language: Language;
  authUser: AuthUser | null;
  authToken: string | null;
  wallet: CreditWallet | null;
  packages: CreditPackage[];
  paymentStatus: PaymentProviderStatus | null;
  reasonMessage?: string | null;
  onClose: () => void;
  onOpenAuth: () => void;
}

const DEFAULT_PACKAGES: CreditPackage[] = [
  { id: 'pack_5', priceTsh: 1000, credits: 5 },
  { id: 'pack_12', priceTsh: 2000, credits: 12, popular: true },
  { id: 'pack_35', priceTsh: 5000, credits: 35 },
];

function formatTsh(amount: number): string {
  return `TSh ${amount.toLocaleString('en-US')}`;
}

export function BuyCreditsModal({
  open,
  language,
  authUser,
  authToken,
  wallet,
  packages,
  paymentStatus,
  reasonMessage,
  onClose,
  onOpenAuth,
}: BuyCreditsModalProps) {
  const isSw = language === 'sw';
  const catalog = packages.length > 0 ? packages : DEFAULT_PACKAGES;

  const [selectedId, setSelectedId] = useState<CreditPackage['id']>('pack_12');
  const [phone, setPhone] = useState('');
  const [transactionRef, setTransactionRef] = useState('');
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [liveStatus, setLiveStatus] = useState<PaymentProviderStatus | null>(paymentStatus);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{
    message: string;
    requestId: string;
    isHaloPesa: boolean;
  } | null>(null);

  useEffect(() => {
    setLiveStatus(paymentStatus);
  }, [paymentStatus]);

  // Refresh live payment method availability (including Founder HaloPesa ON/OFF toggle) whenever modal opens
  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch('/api/credits/packages')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.paymentStatus) return;
        setLiveStatus(data.paymentStatus as PaymentProviderStatus);
      })
      .catch(() => {
        // Keep last known snapshot
      });
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  const activeStatus = liveStatus ?? paymentStatus;
  const halopesa = activeStatus?.halopesaAccount;
  const halopesaOn = Boolean(activeStatus?.halopesaEnabled && halopesa && halopesa.accountPhone);
  const selectedPkg = catalog.find((p) => p.id === selectedId) ?? catalog[0];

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
      const res = await fetch('/api/credits/payment-request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          packageId: selectedId,
          phoneNumber: phone,
          paymentMethod: halopesaOn ? 'halopesa' : undefined,
          transactionRef: halopesaOn ? transactionRef : undefined,
          language,
        }),
      });
      const data = (await res.json()) as {
        message?: string;
        requestId?: string;
        provider?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || (isSw ? 'Imeshindwa kutuma ombi.' : 'Could not save request.'));
      }
      setConfirmation({
        message:
          data.message ||
          (halopesaOn
            ? isSw
              ? 'Ombi lako la HaloPesa limepokelewa na kusubiri uthibitisho wa Mwanzilishi.'
              : 'Your HaloPesa request is recorded and awaiting Founder confirmation.'
            : isSw
            ? 'Malipo ya simu yanakuja hivi karibuni.'
            : 'Mobile money payments are coming soon.'),
        requestId: data.requestId || '',
        isHaloPesa: data.provider === 'halopesa',
      });
      if (data.provider === 'halopesa') {
        setTransactionRef('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : isSw ? 'Hitilafu imetokea.' : 'An error occurred.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="buy-credits-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#040914]/85 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg max-h-[92dvh] rounded-2xl bg-[#0B1730] border border-white/15 text-white shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/12 bg-[#09142B] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <Coins className="w-5 h-5 text-amber-300 shrink-0" aria-hidden="true" />
            <h2 id="buy-credits-title" className="font-display text-base font-bold">
              {isSw ? 'Credits za Kuedit Picha' : 'Image Editing Credits'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isSw ? 'Funga' : 'Close'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto">
          {reasonMessage && (
            <div className="rounded-xl bg-amber-950/70 border border-amber-400/40 px-3.5 py-3 text-xs text-amber-100 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="leading-relaxed">{reasonMessage}</span>
            </div>
          )}

          {/* Balance Summary */}
          <div className="p-4 rounded-xl bg-[#071024] border border-white/12 grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs text-slate-400">{isSw ? 'Bure Leo' : 'Free Today'}</p>
              <p className="font-display text-xl font-bold text-emerald-300 tabular-nums">
                {authUser && wallet ? wallet.freeRemainingToday : 3}
                <span className="text-xs font-normal text-slate-400 ml-1">
                  / {authUser && wallet ? wallet.freeDailyLimit : 3}
                </span>
              </p>
              <p className="text-[11px] text-slate-400">
                {isSw ? 'Inarudi 3 kila kesho' : 'Resets to 3 tomorrow'}
              </p>
            </div>
            <div className="border-l border-white/10 pl-3">
              <p className="text-xs text-slate-400">{isSw ? 'Credits Ulizonazo' : 'Paid Credits'}</p>
              <p className="font-display text-xl font-bold text-white tabular-nums">
                {authUser && wallet ? wallet.paidCredits : 0}
              </p>
              <p className="text-[11px] text-slate-400">
                {isSw ? 'Zinahifadhiwa kwenye akaunti' : 'Saved on your account'}
              </p>
            </div>
          </div>

          {!authUser && (
            <div className="p-3.5 rounded-xl bg-[#071024] border border-sky-400/30 flex items-center justify-between gap-3">
              <p className="text-xs text-slate-200 leading-relaxed">
                {isSw
                  ? 'Ingia kwenye akaunti yako ili kupata picha 3 bure kila siku na kuhifadhi credits zako ukibadilisha simu.'
                  : 'Sign in to claim your 3 free daily edits and keep credits synced across devices.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth();
                }}
                className="min-h-[38px] px-3.5 rounded-xl bg-white text-[#071024] hover:bg-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isSw ? 'Ingia' : 'Sign In'}</span>
              </button>
            </div>
          )}

          {/* HaloPesa Active Method OR Coming Soon Notice */}
          {halopesaOn && halopesa ? (
            <div className="rounded-xl bg-orange-950/35 border border-orange-400/45 px-4 py-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-orange-200 flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-orange-300 shrink-0" aria-hidden="true" />
                  <span>{isSw ? 'Malipo ya HaloPesa (IMEWASHWA)' : 'HaloPesa Payment (ACTIVE)'}</span>
                </p>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                  ON
                </span>
              </div>

              <div className="space-y-1.5 text-xs text-slate-100">
                {halopesa.accountPhone && (
                  <div className="flex items-center justify-between gap-2 bg-[#071024] border border-white/12 rounded-lg px-3 py-2">
                    <div>
                      <p className="text-[11px] text-slate-400">
                        {isSw ? 'Namba ya HaloPesa (Founder)' : 'Founder HaloPesa Number'}
                      </p>
                      <p className="font-mono text-sm font-bold text-white tracking-wide">
                        {halopesa.accountPhone}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyPhone(halopesa.accountPhone)}
                      className="min-h-[32px] px-2.5 rounded-lg border border-white/15 hover:bg-white/10 text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      {copiedPhone ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedPhone ? (isSw ? 'Imenakiliwa' : 'Copied') : (isSw ? 'Nakili' : 'Copy')}</span>
                    </button>
                  </div>
                )}

                {halopesa.accountName && (
                  <p className="text-[11px] text-orange-100">
                    {isSw ? 'Jina la Akaunti:' : 'Account Name:'}{' '}
                    <strong className="text-white">{halopesa.accountName}</strong>
                  </p>
                )}
              </div>

              <ol className="text-[11px] text-slate-200 space-y-1 list-decimal list-inside leading-relaxed pt-1">
                <li>
                  {isSw
                    ? `Piga *150*88# kisha tuma ${formatTsh(selectedPkg.priceTsh)} kwenda akaunti ya HaloPesa iliyo hapo juu.`
                    : `Dial *150*88# and send ${formatTsh(selectedPkg.priceTsh)} to the HaloPesa account above.`}
                </li>
                <li>
                  {isSw
                    ? 'Weka namba yako ya simu uliyotumia kulipa na kodi ya ujumbe wa HaloPesa (Transaction ID) hapa chini.'
                    : 'Enter your payment phone number and the HaloPesa SMS confirmation code below.'}
                </li>
                <li>
                  {isSw
                    ? 'Baada ya Founder kuthibitisha malipo kwenye HaloPesa yake, credits zitaongezwa kwenye akaunti yako.'
                    : 'Credits are added right after the Founder confirms the transfer in their HaloPesa account.'}
                </li>
              </ol>
            </div>
          ) : (
            <div className="rounded-xl bg-[#071024] border border-sky-400/35 px-4 py-3 space-y-1">
              <p className="text-xs font-semibold text-sky-200 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {isSw
                    ? 'Malipo ya simu (HaloPesa / Selcom / Pesapal): Yanakuja hivi karibuni'
                    : 'Mobile money (HaloPesa / Selcom / Pesapal): Coming soon'}
                </span>
              </p>
              <p className="text-xs text-slate-300 leading-relaxed">
                {isSw
                  ? 'Mwanzilishi bado hajaweka namba ya HaloPesa au funguo za API za malipo ya moja kwa moja. Akiiwasha HaloPesa kwenye Dashibodi ya Mwanzilishi, itaonekana hapa moja kwa moja.'
                  : 'The Founder has not activated a HaloPesa receiving number or automatic API keys yet. Once HaloPesa is turned ON in the Founder Dashboard, it will appear here immediately.'}
              </p>
              <p className="text-[11px] text-slate-400">
                {isSw ? 'Ku-chat kwa maandishi ni bure siku zote.' : 'Text chatting is always free.'}
              </p>
            </div>
          )}

          {/* 3 Credit Packages */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-slate-200">
              {isSw ? 'Chagua Kifurushi' : 'Choose a Bundle'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {catalog.map((pkg) => {
                const selected = pkg.id === selectedId;
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(pkg.id);
                      setError(null);
                      setConfirmation(null);
                    }}
                    className={`relative p-3.5 rounded-xl border text-left transition-colors ${
                      selected
                        ? 'bg-white text-[#071024] border-white'
                        : 'bg-[#071024] text-white border-white/15 hover:border-white/35'
                    }`}
                  >
                    {pkg.popular && (
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide mb-1 ${
                          selected ? 'text-[#071024]' : 'text-amber-300'
                        }`}
                      >
                        <Sparkles className="w-3 h-3" aria-hidden="true" />
                        {isSw ? 'Bora Zaidi' : 'Best Value'}
                      </span>
                    )}
                    <p className="font-display text-lg font-bold tabular-nums">
                      {formatTsh(pkg.priceTsh)}
                    </p>
                    <p
                      className={`text-xs font-semibold mt-0.5 tabular-nums ${
                        selected ? 'text-slate-700' : 'text-sky-200'
                      }`}
                    >
                      {pkg.credits} {isSw ? 'credits' : 'credits'}
                    </p>
                    <p
                      className={`text-[11px] mt-1 tabular-nums ${
                        selected ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      ~TSh {Math.round(pkg.priceTsh / pkg.credits)} / {isSw ? 'picha' : 'edit'}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Phone Number + HaloPesa Receipt Form */}
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="credits-phone" className="block text-xs font-medium text-slate-300">
                {halopesaOn
                  ? isSw
                    ? 'Namba Yako ya HaloPesa / Simu'
                    : 'Your HaloPesa / Phone Number'
                  : isSw
                  ? 'Namba ya Simu ya Malipo (Tanzania)'
                  : 'Mobile Money Phone Number (Tanzania)'}
              </label>
              <div className="relative">
                <Smartphone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  id="credits-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="062X XXX XXX"
                  className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-[#071024] border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-white/40"
                />
              </div>
            </div>

            {halopesaOn && (
              <div className="space-y-1.5">
                <label htmlFor="halopesa-ref" className="block text-xs font-medium text-slate-300">
                  {isSw
                    ? 'Kodi ya Uthibitisho ya HaloPesa (SMS Receipt ID)'
                    : 'HaloPesa Confirmation Code (SMS Receipt ID)'}
                </label>
                <input
                  id="halopesa-ref"
                  type="text"
                  maxLength={40}
                  value={transactionRef}
                  onChange={(e) => setTransactionRef(e.target.value)}
                  placeholder={isSw ? 'Mf. HP261219ABC123' : 'e.g. HP261219ABC123'}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#071024] border border-white/15 text-sm font-mono text-white placeholder-slate-500 focus:outline-none focus:border-white/40"
                />
              </div>
            )}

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
              <div className="rounded-xl bg-sky-950/70 border border-sky-400/40 px-3.5 py-3 text-xs text-sky-100 space-y-1">
                <p className="font-semibold flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-sky-300 shrink-0" />
                  <span>
                    {confirmation.isHaloPesa
                      ? isSw
                        ? 'Ombi la HaloPesa Linasubiri Uthibitisho'
                        : 'HaloPesa Request Awaiting Verification'
                      : isSw
                      ? 'Ombi Limerekodiwa (Hali: Inakuja)'
                      : 'Request Recorded (Coming Soon)'}
                  </span>
                </p>
                <p className="leading-relaxed">{confirmation.message}</p>
                {confirmation.requestId && (
                  <p className="font-mono text-[11px] text-sky-200">
                    Ref: {confirmation.requestId}
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] px-4 rounded-xl bg-white text-[#071024] hover:bg-slate-100 disabled:opacity-60 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {authUser
                  ? halopesaOn
                    ? isSw
                      ? `Tuma Uthibitisho wa HaloPesa · ${formatTsh(selectedPkg.priceTsh)}`
                      : `Submit HaloPesa Request · ${formatTsh(selectedPkg.priceTsh)}`
                    : isSw
                    ? `Rekodi Ombi · ${formatTsh(selectedPkg.priceTsh)} (${selectedPkg.credits} credits)`
                    : `Save Request · ${formatTsh(selectedPkg.priceTsh)} (${selectedPkg.credits} credits)`
                  : isSw
                  ? 'Ingia Kwanza Kuendelea'
                  : 'Sign In to Continue'}
              </span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
