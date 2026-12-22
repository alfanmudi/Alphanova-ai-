import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Check, Crown, Eye, EyeOff, Lock, Mail, ShieldCheck, UserCheck, X } from 'lucide-react';
import type { AuthUser, FounderSetupStatus, Language, SubscriptionSnapshot } from '../types/chat';
import { TRANSLATIONS } from '../i18n/translations';
import { BrandMark } from './BrandMark';
import {
  auth,
  registerWithEmailFirebase,
  sendPasswordResetEmailFirebase,
  signInWithEmailFirebase,
  signInWithGoogleFirebase,
  syncFirebaseUserDocument,
  updateFirebaseUserProfile,
} from '../lib/firebase';

type AuthTab = 'login' | 'register' | 'founder';

interface AuthModalProps {
  open: boolean;
  language: Language;
  authUser: AuthUser | null;
  authToken: string | null;
  subscription?: SubscriptionSnapshot | null;
  onClose: () => void;
  onAuthSuccess: (user: AuthUser, token: string) => void;
  onProfileUpdated: (user: AuthUser) => void;
  onSignOut: () => void;
  onOpenFounderDashboard: () => void;
  onOpenSubscription?: () => void;
}

export function AuthModal({
  open,
  language,
  authUser,
  authToken,
  subscription,
  onClose,
  onAuthSuccess,
  onProfileUpdated,
  onSignOut,
  onOpenFounderDashboard,
  onOpenSubscription,
}: AuthModalProps) {
  const t = TRANSLATIONS[language];
  const isSw = language === 'sw';
  const [tab, setTab] = useState<AuthTab>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [founderStatus, setFounderStatus] = useState<FounderSetupStatus | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);

  const [editName, setEditName] = useState('');
  const [editLang, setEditLang] = useState<Language>(language);

  const [founderUnlockOpen, setFounderUnlockOpen] = useState(false);
  const [founderEmailInput, setFounderEmailInput] = useState('');
  const [founderCodeInput, setFounderCodeInput] = useState('');
  const [founderError, setFounderError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setFounderError(null);
    setFounderCodeInput('');
    setConfirmPassword('');
    setShowPassword(false);
    setResetMode(false);
    setResetSent(false);
    setProfileSaved(false);
    setFounderUnlockOpen(false);
    if (authUser) {
      setEditName(authUser.fullName);
      setEditLang(authUser.preferredLanguage);
      setFounderEmailInput(authUser.email || '');
    }
    fetch('/api/auth/founder-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: FounderSetupStatus | null) => {
        if (data) setFounderStatus(data);
      })
      .catch(() => {
        // Ignore network error during background status check
      });
  }, [open, authUser]);

  if (!open) return null;

  const handleGoogleAuth = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const fbUser = await signInWithGoogleFirebase();
      const idToken = await fbUser.getIdToken();
      const syncedUser = await syncFirebaseUserDocument(fbUser, language);
      onAuthSuccess(syncedUser, idToken);
    } catch (err) {
      let msg = err instanceof Error ? err.message : t.chat.connectionErrorTitle;
      try {
        const parsed = JSON.parse(msg) as { error?: string };
        if (parsed?.error) msg = parsed.error;
      } catch {
        // Non-JSON error string
      }
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (resetMode) {
        await sendPasswordResetEmailFirebase(email, language);
        setResetSent(true);
        return;
      }

      if (tab === 'register') {
        if (password !== confirmPassword) {
          throw new Error(
            isSw
              ? 'Nenosiri na uthibitisho wa nenosiri havifanani.'
              : 'Passwords do not match.'
          );
        }
        const result = await registerWithEmailFirebase(fullName, email, password, language);
        setPassword('');
        setConfirmPassword('');
        onAuthSuccess(result.authUser, result.token);
        return;
      }

      if (tab === 'login') {
        const result = await signInWithEmailFirebase(email, password, language);
        setPassword('');
        onAuthSuccess(result.authUser, result.token);
        return;
      }

      // Founder Passcode fallback (Google Sign-In is also available above)
      const endpoint = founderStatus?.needsFirstRunClaim
        ? '/api/auth/founder-claim'
        : '/api/auth/founder-login';
      const payload = { email, passcode: password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        user?: AuthUser;
        token?: string;
        error?: string;
      };

      if (!res.ok || !data.user || !data.token) {
        setPassword('');
        throw new Error(data.error || t.chat.connectionErrorTitle);
      }

      setPassword('');
      onAuthSuccess({ ...data.user, authProvider: 'local' }, data.token);
    } catch (err) {
      let msg = err instanceof Error ? err.message : t.chat.connectionErrorTitle;
      try {
        const parsed = JSON.parse(msg) as { error?: string };
        if (parsed?.error) msg = parsed.error;
      } catch {
        // Non-JSON error string
      }
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleFounderVerifySubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFounderError(null);
    setSubmitting(true);

    try {
      const endpoint = founderStatus?.needsFirstRunClaim
        ? '/api/auth/founder-claim'
        : '/api/auth/founder-login';
      const codeToSend = founderCodeInput;
      setFounderCodeInput('');

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: founderEmailInput,
          passcode: codeToSend,
        }),
      });

      const data = (await res.json()) as {
        user?: AuthUser;
        token?: string;
        error?: string;
      };

      if (!res.ok || !data.user || !data.token) {
        throw new Error(data.error || t.chat.connectionErrorTitle);
      }

      setFounderUnlockOpen(false);
      onAuthSuccess({ ...data.user, authProvider: 'local' }, data.token);
    } catch (err) {
      setFounderError(err instanceof Error ? err.message : t.chat.connectionErrorTitle);
    } finally {
      setSubmitting(false);
    }
  };

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!authToken || !authUser) return;
    setError(null);
    setProfileSaved(false);
    setSubmitting(true);

    try {
      if (authUser.authProvider === 'firebase' && auth.currentUser) {
        const updated = await updateFirebaseUserProfile(auth.currentUser, {
          fullName: authUser.isFounder ? undefined : editName,
          preferredLanguage: editLang,
        });
        onProfileUpdated(updated);
        setProfileSaved(true);
        return;
      }

      const payload: Record<string, unknown> = { preferredLanguage: editLang };
      if (!authUser.isFounder) {
        payload.fullName = editName;
      }

      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as { user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        throw new Error(data.error || t.chat.connectionErrorTitle);
      }

      onProfileUpdated({ ...data.user, authProvider: 'local' });
      setProfileSaved(true);
    } catch (err) {
      let msg = err instanceof Error ? err.message : t.chat.connectionErrorTitle;
      try {
        const parsed = JSON.parse(msg) as { error?: string };
        if (parsed?.error) msg = parsed.error;
      } catch {
        // Non-JSON error
      }
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#040914]/80 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#0B1730] border border-white/15 text-white shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/12 bg-[#09142B]">
          <div className="flex items-center gap-2.5">
            <BrandMark size="sm" />
            <h2 id="auth-modal-title" className="font-display text-base font-bold text-white">
              {authUser ? t.auth.modalTitleAccount : t.auth.modalTitleSignIn}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.auth.close}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[82dvh] overflow-y-auto">
          {authUser ? (
            <div className="space-y-5">
              {/* Verified Account Identity Summary */}
              <div className="p-4 rounded-xl bg-[#071024] border border-white/12 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {authUser.isFounder ? (
                      <ShieldCheck className="w-5 h-5 text-sky-300 shrink-0" aria-hidden="true" />
                    ) : (
                      <UserCheck className="w-5 h-5 text-slate-300 shrink-0" aria-hidden="true" />
                    )}
                    <p className="font-display text-base font-semibold text-white">
                      {authUser.fullName}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-slate-300">{authUser.email}</p>
                {authUser.authProvider === 'firebase' && (
                  <p className="text-xs text-emerald-300">{t.auth.firebaseVerifiedNote}</p>
                )}
                <div className="pt-1 border-t border-white/10 flex items-center justify-between text-xs">
                  <span className="text-slate-400">{t.auth.roleLabel}</span>
                  <span className="font-medium text-white">
                    {authUser.isFounder ? t.auth.founderRoleValue : t.auth.memberRoleValue}
                  </span>
                </div>
                <div className="pt-2 border-t border-white/10 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-400">
                      {isSw ? 'Kifurushi' : 'Plan'}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        subscription?.plan === 'premium' && subscription.isActive
                          ? 'bg-amber-400/20 border border-amber-400/50 text-amber-200'
                          : 'bg-white/10 border border-white/15 text-slate-200'
                      }`}
                    >
                      {subscription?.plan === 'premium' && subscription.isActive && (
                        <Crown className="w-3 h-3 text-amber-300" aria-hidden="true" />
                      )}
                      <span>
                        {subscription?.plan === 'premium' && subscription.isActive ? 'PREMIUM' : 'FREE'}
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-400">
                      {isSw ? 'Hali ya Malipo' : 'Status'}
                    </span>
                    <span className="text-slate-200 font-medium">
                      {subscription?.isFounder
                        ? isSw
                          ? 'Inatumika (Founder)'
                          : 'Active (Founder)'
                        : subscription?.status === 'active'
                        ? isSw
                          ? 'Inatumika'
                          : 'Active'
                        : subscription?.status === 'pending'
                        ? isSw
                          ? 'Inasubiri uthibitisho'
                          : 'Pending verification'
                        : subscription?.status === 'expired'
                        ? isSw
                          ? 'Imeisha muda'
                          : 'Expired'
                        : isSw
                        ? 'Bure'
                        : 'Free'}
                    </span>
                  </div>
                  {subscription?.expiresAt && !subscription.isFounder && (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-400">
                        {isSw ? 'Mwisho wa Kifurushi' : 'Expiry Date'}
                      </span>
                      <span className="text-white font-mono tabular-nums">
                        {new Date(subscription.expiresAt).toLocaleDateString(
                          isSw ? 'sw-TZ' : 'en-GB',
                          { year: 'numeric', month: 'short', day: 'numeric' }
                        )}
                      </span>
                    </div>
                  )}
                  {onOpenSubscription && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSubscription();
                      }}
                      className="w-full min-h-[38px] px-3 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:opacity-95 text-[#101B3D] text-xs font-bold inline-flex items-center justify-center gap-1.5 mt-1"
                    >
                      <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {subscription?.plan === 'premium' && subscription.isActive
                          ? isSw
                            ? 'Dhibiti Premium & Historia'
                            : 'Manage Premium & History'
                          : isSw
                          ? 'Panda Premium (TZS 5,000/mwezi)'
                          : 'Upgrade to Premium (TZS 5,000/mo)'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {authUser.isFounder ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFounderDashboard();
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white text-[#071024] hover:bg-slate-100 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>{t.auth.openFounderDashboard}</span>
                </button>
              ) : (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setFounderUnlockOpen((prev) => !prev);
                      setFounderError(null);
                      setFounderCodeInput('');
                    }}
                    className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-white/15 bg-[#071024] hover:bg-[#122347] text-xs font-semibold text-slate-200 flex items-center justify-center gap-2 transition-colors"
                  >
                    <Lock className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                    <span>{t.auth.founderVerifyToggle}</span>
                  </button>

                  {founderUnlockOpen && (
                    <form
                      onSubmit={handleFounderVerifySubmit}
                      className="p-4 rounded-xl bg-[#071024] border border-sky-400/30 space-y-3"
                    >
                      <div className="space-y-1">
                        <p className="text-xs font-semibold text-sky-200 flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            {founderStatus?.needsFirstRunClaim
                              ? t.auth.founderClaimHeading
                              : t.auth.founderVerifySectionTitle}
                          </span>
                        </p>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {founderStatus?.needsFirstRunClaim
                            ? t.auth.founderClaimBody
                            : t.auth.founderVerifyBody}
                        </p>
                      </div>

                      <div className="space-y-1">
                        <label htmlFor="founder-verify-email" className="block text-xs font-medium text-slate-300">
                          {t.auth.emailLabel}
                        </label>
                        <input
                          id="founder-verify-email"
                          type="email"
                          required
                          autoComplete="off"
                          value={founderEmailInput}
                          onChange={(e) => setFounderEmailInput(e.target.value)}
                          placeholder={t.auth.emailPlaceholder}
                          className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B1730] border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-white/40"
                        />
                      </div>

                      <div className="space-y-1">
                        <label htmlFor="founder-verify-code" className="block text-xs font-medium text-slate-300">
                          {t.auth.founderPasscodeLabel}
                        </label>
                        <input
                          id="founder-verify-code"
                          type="password"
                          required
                          autoComplete="off"
                          value={founderCodeInput}
                          onChange={(e) => setFounderCodeInput(e.target.value)}
                          placeholder={t.auth.founderPasscodePlaceholder}
                          className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B1730] border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-white/40"
                        />
                      </div>

                      {founderError && (
                        <div
                          role="alert"
                          className="rounded-xl bg-red-950/70 border border-red-400/40 px-3 py-2 text-xs text-red-100 flex items-start gap-2"
                        >
                          <AlertCircle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
                          <span>{founderError}</span>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full min-h-[42px] px-4 rounded-xl bg-white text-[#071024] hover:bg-slate-100 disabled:opacity-60 text-xs font-semibold transition-colors"
                      >
                        {founderStatus?.needsFirstRunClaim
                          ? t.auth.founderClaimButton
                          : t.auth.founderLoginButton}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* Profile Settings Form */}
              <form onSubmit={handleProfileSave} className="space-y-4">
                <h3 className="font-display text-sm font-semibold text-slate-200">
                  {t.auth.profileSectionTitle}
                </h3>

                {!authUser.isFounder && (
                  <div className="space-y-1.5">
                    <label htmlFor="profile-fullname" className="block text-xs font-medium text-slate-300">
                      {t.auth.fullNameLabel}
                    </label>
                    <input
                      id="profile-fullname"
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#071024] border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-white/40"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-300">
                    {t.language.label}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['en', 'sw'] as const).map((langOpt) => (
                      <button
                        key={langOpt}
                        type="button"
                        onClick={() => setEditLang(langOpt)}
                        className={`min-h-[42px] rounded-xl border text-xs font-semibold transition-colors ${
                          editLang === langOpt
                            ? 'bg-white text-[#071024] border-white'
                            : 'bg-[#071024] text-slate-300 border-white/15 hover:text-white'
                        }`}
                      >
                        {langOpt === 'en' ? t.language.english : t.language.swahili}
                      </button>
                    ))}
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

                {profileSaved && (
                  <div className="rounded-xl bg-emerald-950/70 border border-emerald-400/40 px-3.5 py-2.5 text-xs text-emerald-100 flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-300 shrink-0" />
                    <span>{t.auth.profileSaved}</span>
                  </div>
                )}

                <p className="text-xs text-slate-400 leading-relaxed">{t.auth.ordinaryAccessNote}</p>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 min-h-[44px] px-4 rounded-xl border border-white/20 bg-[#122347] hover:bg-[#193061] text-sm font-semibold text-white transition-colors"
                  >
                    {t.auth.saveProfileButton}
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="min-h-[44px] px-4 rounded-xl border border-red-400/35 text-red-200 hover:bg-red-950/60 text-sm font-semibold transition-colors"
                  >
                    {t.auth.signOutButton}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Primary Firebase Google Sign-In */}
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleGoogleAuth()}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-white text-[#071024] hover:bg-slate-100 disabled:opacity-60 text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>{t.auth.googleSignInButton}</span>
              </button>

              <div className="flex items-center gap-3 text-xs text-slate-400">
                <div className="h-px flex-1 bg-white/12" />
                <span>{t.auth.orDivider}</span>
                <div className="h-px flex-1 bg-white/12" />
              </div>

              {/* Auth Mode Tabs */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#071024] border border-white/12">
                {(
                  [
                    { id: 'login', label: t.auth.tabMemberSignIn },
                    { id: 'register', label: t.auth.tabMemberRegister },
                    { id: 'founder', label: t.auth.tabFounderSignIn },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setError(null);
                      setResetMode(false);
                      setResetSent(false);
                      setConfirmPassword('');
                    }}
                    className={`min-h-[38px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors truncate ${
                      tab === item.id && !resetMode
                        ? 'bg-white text-[#071024]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {tab === 'founder' && (
                <div className="p-3.5 rounded-xl bg-[#071024] border border-sky-400/35 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-sky-200">
                    <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {founderStatus?.needsFirstRunClaim
                        ? t.auth.founderClaimHeading
                        : t.auth.founderVerifySectionTitle}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {founderStatus?.needsFirstRunClaim
                      ? t.auth.founderClaimBody
                      : t.auth.founderVerifyBody}
                  </p>
                </div>
              )}

              {resetMode && (
                <div className="p-3.5 rounded-xl bg-[#071024] border border-sky-400/35 space-y-1">
                  <p className="text-xs font-semibold text-sky-200 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{isSw ? 'Weka Upya Nenosiri (Firebase)' : 'Reset Password (Firebase)'}</span>
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {isSw
                      ? 'Weka barua pepe ya akaunti yako ili tukutumie kiungo cha kubadilisha nenosiri.'
                      : 'Enter your account email and we will send you a password reset link.'}
                  </p>
                </div>
              )}

              <form onSubmit={handleAuthSubmit} className="space-y-4">
                {tab === 'register' && !resetMode && (
                  <div className="space-y-1.5">
                    <label htmlFor="auth-fullname" className="block text-xs font-medium text-slate-300">
                      {t.auth.fullNameLabel}
                    </label>
                    <input
                      id="auth-fullname"
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={t.auth.fullNamePlaceholder}
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#071024] border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-white/40"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300">
                    {t.auth.emailLabel}
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t.auth.emailPlaceholder}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#071024] border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-white/40"
                  />
                </div>

                {!resetMode && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300">
                        {tab === 'founder' ? t.auth.founderPasscodeLabel : t.auth.passwordLabel}
                      </label>
                      {tab === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setResetMode(true);
                            setResetSent(false);
                            setError(null);
                          }}
                          className="text-xs text-sky-300 hover:text-sky-200 underline underline-offset-2"
                        >
                          {isSw ? 'Umesahau nenosiri?' : 'Forgot password?'}
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete={
                          tab === 'founder'
                            ? 'off'
                            : tab === 'register'
                            ? 'new-password'
                            : 'current-password'
                        }
                        minLength={tab === 'founder' ? 1 : 6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          tab === 'founder'
                            ? t.auth.founderPasscodePlaceholder
                            : t.auth.passwordPlaceholder
                        }
                        className="w-full min-h-[44px] pl-3.5 pr-11 rounded-xl bg-[#071024] border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-white/40"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword
                            ? isSw
                              ? 'Ficha nenosiri'
                              : 'Hide password'
                            : isSw
                            ? 'Onyesha nenosiri'
                            : 'Show password'
                        }
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white absolute right-1.5 top-1/2 -translate-y-1/2"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {tab === 'register' && !resetMode && (
                  <div className="space-y-1.5">
                    <label htmlFor="auth-confirm-password" className="block text-xs font-medium text-slate-300">
                      {isSw ? 'Thibitisha Nenosiri' : 'Confirm Password'}
                    </label>
                    <input
                      id="auth-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder={isSw ? 'Rudia nenosiri lako' : 'Repeat your password'}
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#071024] border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-white/40"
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

                {resetSent && (
                  <div
                    role="status"
                    className="rounded-xl bg-emerald-950/70 border border-emerald-400/40 px-3.5 py-2.5 text-xs text-emerald-100 flex items-start gap-2"
                  >
                    <Check className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                    <span>
                      {isSw
                        ? 'Kiungo cha kubadilisha nenosiri kimetumwa kwenye barua pepe yako. Kagua inbox au spam.'
                        : 'Password reset link sent to your email. Please check your inbox or spam folder.'}
                    </span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-white/20 bg-[#122347] hover:bg-[#193061] disabled:opacity-60 text-sm font-semibold text-white transition-colors"
                >
                  {resetMode
                    ? isSw
                      ? 'Tuma Kiungo cha Nenosiri'
                      : 'Send Reset Link'
                    : tab === 'register'
                    ? t.auth.registerButton
                    : tab === 'founder'
                    ? founderStatus?.needsFirstRunClaim
                      ? t.auth.founderClaimButton
                      : t.auth.founderLoginButton
                    : t.auth.signInButton}
                </button>

                {resetMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setResetMode(false);
                      setResetSent(false);
                      setError(null);
                    }}
                    className="w-full text-xs text-slate-300 hover:text-white underline underline-offset-2"
                  >
                    {isSw ? 'Rudi kwenye Kuingia' : 'Back to Sign In'}
                  </button>
                )}
              </form>

              <p className="text-xs text-slate-400 leading-relaxed">{t.auth.ordinaryAccessNote}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
