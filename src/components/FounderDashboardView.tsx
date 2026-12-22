import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Database,
  RefreshCw,
  Search,
  Server,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  AppSettingsRecord,
  AuthUser,
  FounderDashboardData,
  Language,
  ManagedUserRecord,
} from '../types/chat';
import { TRANSLATIONS } from '../i18n/translations';
import { FounderCreditsPanel } from './FounderCreditsPanel';
import { FounderPlatformPanel } from './FounderPlatformPanel';
import { LanguageSelector } from './LanguageSelector';
import {
  auth,
  fetchFounderFirestoreDashboard,
  FIREBASE_RUNTIME_INFO,
  isVerifiedFounderUser,
  saveSystemSettingsInFirestore,
  setUserStatusInFirestore,
  signInWithGoogleFirebase,
  syncFirebaseUserDocument,
  testConnection,
  type FirestoreConnectionCheckResult,
  type FirestorePermissionCheck,
} from '../lib/firebase';

type DashboardTab = 'overview' | 'users' | 'platform' | 'analytics' | 'system';

interface FounderDashboardViewProps {
  language: Language;
  authUser: AuthUser | null;
  authToken: string | null;
  onLanguageChange: (lang: Language) => void;
  onBackToChat: () => void;
}

function formatUptime(seconds: number, language: Language): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins === 0) return `${secs}s`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs === 0) return language === 'sw' ? `dak ${mins}, sek ${secs}` : `${mins}m ${secs}s`;
  return `${hrs}h ${remMins}m`;
}

function formatDateTime(timestamp: number, language: Language): string {
  return new Intl.DateTimeFormat(language === 'sw' ? 'sw-KE' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(timestamp);
}

function extractReadableError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw) as { error?: string; operationType?: string; path?: string | null };
    if (parsed && typeof parsed.error === 'string') {
      return `${parsed.operationType ?? 'read'} ${parsed.path ?? ''}: ${parsed.error}`.trim();
    }
  } catch {
    // Standard Error string
  }
  return raw;
}

export function FounderDashboardView({
  language,
  authUser,
  authToken,
  onLanguageChange,
  onBackToChat,
}: FounderDashboardViewProps) {
  const t = TRANSLATIONS[language];
  const fd = t.founderDashboard;

  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [data, setData] = useState<FounderDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [deniedMessage, setDeniedMessage] = useState<string | null>(null);

  // Live Firestore & Firebase Auth verification state
  const [firebaseConnectedUser, setFirebaseConnectedUser] = useState<string | null>(null);
  const [connectionCheck, setConnectionCheck] = useState<FirestoreConnectionCheckResult | null>(null);
  const [permissionChecks, setPermissionChecks] = useState<FirestorePermissionCheck[]>([]);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);
  const [firestoreUsers, setFirestoreUsers] = useState<ManagedUserRecord[]>([]);
  const [ignoredSetupTest, setIgnoredSetupTest] = useState(false);
  const [connectingGoogle, setConnectingGoogle] = useState(false);

  // User Management state
  const [localUsers, setLocalUsers] = useState<ManagedUserRecord[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [confirmSuspendId, setConfirmSuspendId] = useState<string | null>(null);
  const [userActionError, setUserActionError] = useState<string | null>(null);

  // System Management state
  const [settingsDraft, setSettingsDraft] = useState<AppSettingsRecord | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [testingAi, setTestingAi] = useState(false);
  const [aiTestResult, setAiTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const loadLocalUsers = useCallback(
    async (searchText: string, statusFilter: string) => {
      if (!authToken || !authUser?.isFounder) return;
      setUsersLoading(true);
      try {
        const params = new URLSearchParams();
        if (searchText.trim()) params.set('search', searchText.trim());
        if (statusFilter !== 'all') params.set('status', statusFilter);
        const res = await fetch(`/api/founder/users?${params.toString()}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        const json = (await res.json()) as { users?: ManagedUserRecord[]; error?: string };
        if (!res.ok) {
          throw new Error(json.error || 'Failed to load users');
        }
        setLocalUsers(json.users ?? []);
      } catch (err) {
        setUserActionError(err instanceof Error ? err.message : 'Failed to load users');
      } finally {
        setUsersLoading(false);
      }
    },
    [authToken, authUser?.isFounder]
  );

  const loadDashboard = useCallback(async () => {
    if (!authToken || !authUser?.isFounder) {
      setData(null);
      setDeniedMessage(fd.accessDeniedBody);
      setLoading(false);
      return;
    }

    setLoading(true);
    setDeniedMessage(null);
    setFirestoreError(null);

    try {
      const res = await fetch('/api/founder/dashboard', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const backendData = (await res.json()) as FounderDashboardData & { error?: string };
      if (!res.ok) {
        throw new Error(backendData.error || fd.accessDeniedBody);
      }

      const probe = await testConnection();
      setConnectionCheck(probe);

      const fbUser = auth.currentUser;
      if (fbUser && isVerifiedFounderUser(fbUser)) {
        setFirebaseConnectedUser(fbUser.email ?? authUser.email);
        try {
          const fsResult = await fetchFounderFirestoreDashboard();
          setPermissionChecks(fsResult.permissionChecks);
          setConnectionCheck(fsResult.connectionCheck);
          setFirestoreUsers(fsResult.usersList);
          setIgnoredSetupTest(fsResult.ignoredSetupTest);

          const mergedSettings = fsResult.dashboardPatch.settings ?? backendData.system.settings;
          const mergedAnalytics =
            fsResult.dashboardPatch.analytics.totalRequests > 0
              ? fsResult.dashboardPatch.analytics
              : backendData.analytics;

          setData({
            ...backendData,
            overview: fsResult.dashboardPatch.overview,
            analytics: mergedAnalytics,
            system: {
              ...backendData.system,
              settings: mergedSettings,
              blockedPrivilegeAttempts:
                fsResult.dashboardPatch.blockedPrivilegeAttempts +
                backendData.system.blockedPrivilegeAttempts,
              recentSecurityEvents:
                fsResult.dashboardPatch.securityEvents.length > 0
                  ? fsResult.dashboardPatch.securityEvents
                  : backendData.system.recentSecurityEvents,
            },
          });
          setSettingsDraft(mergedSettings);
        } catch (fsErr) {
          const msg = extractReadableError(fsErr);
          setFirestoreError(msg);
          setData(backendData);
          setSettingsDraft(backendData.system.settings);
        }
      } else {
        setFirebaseConnectedUser(null);
        setPermissionChecks([]);
        setFirestoreUsers([]);
        setData(backendData);
        setSettingsDraft(backendData.system.settings);
      }
    } catch (err) {
      setData(null);
      setDeniedMessage(err instanceof Error ? err.message : fd.accessDeniedBody);
    } finally {
      setLoading(false);
    }
  }, [authToken, authUser?.email, authUser?.isFounder, fd.accessDeniedBody]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (authToken && authUser?.isFounder && !firebaseConnectedUser) {
      const timer = window.setTimeout(() => {
        void loadLocalUsers(userSearch, userStatusFilter);
      }, 150);
      return () => window.clearTimeout(timer);
    }
  }, [authToken, authUser?.isFounder, firebaseConnectedUser, loadLocalUsers, userSearch, userStatusFilter]);

  const filteredUsers = useMemo(() => {
    const source = firebaseConnectedUser ? firestoreUsers : localUsers;
    const term = userSearch.trim().toLowerCase();
    return source.filter((u) => {
      if (userStatusFilter !== 'all' && u.status !== userStatusFilter) return false;
      if (term) {
        return (
          u.fullName.toLowerCase().includes(term) ||
          u.email.toLowerCase().includes(term)
        );
      }
      return true;
    });
  }, [firebaseConnectedUser, firestoreUsers, localUsers, userSearch, userStatusFilter]);

  const handleConnectGoogleFirebase = async () => {
    setConnectingGoogle(true);
    setFirestoreError(null);
    try {
      const fbUser = await signInWithGoogleFirebase();
      await syncFirebaseUserDocument(fbUser, language);
      await loadDashboard();
    } catch (err) {
      setFirestoreError(extractReadableError(err));
    } finally {
      setConnectingGoogle(false);
    }
  };

  const handleToggleUserStatus = async (
    userId: string,
    email: string,
    nextStatus: 'active' | 'suspended'
  ) => {
    if (!authToken) return;
    setUserActionError(null);
    try {
      if (firebaseConnectedUser && isVerifiedFounderUser(auth.currentUser)) {
        await setUserStatusInFirestore(userId, email, nextStatus);
        setConfirmSuspendId(null);
        await loadDashboard();
        return;
      }

      const res = await fetch(`/api/founder/users/${encodeURIComponent(userId)}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || 'Could not update user status');
      }
      setConfirmSuspendId(null);
      await Promise.all([loadLocalUsers(userSearch, userStatusFilter), loadDashboard()]);
    } catch (err) {
      setUserActionError(extractReadableError(err));
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!authToken || !settingsDraft) return;
    setSavingSettings(true);
    setSettingsSaved(false);
    setSettingsError(null);

    try {
      const res = await fetch('/api/founder/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(settingsDraft),
      });
      const json = (await res.json()) as { settings?: AppSettingsRecord; error?: string };
      if (!res.ok || !json.settings) {
        throw new Error(json.error || 'Failed to save settings');
      }

      if (firebaseConnectedUser && isVerifiedFounderUser(auth.currentUser)) {
        await saveSystemSettingsInFirestore(json.settings);
      }

      setSettingsDraft(json.settings);
      setSettingsSaved(true);
      await loadDashboard();
    } catch (err) {
      setSettingsError(extractReadableError(err));
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTestAiConnection = async () => {
    if (!authToken) return;
    setTestingAi(true);
    setAiTestResult(null);
    try {
      const res = await fetch('/api/founder/test-ai', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = (await res.json()) as {
        ok?: boolean;
        latencyMs?: number;
        model?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setAiTestResult({ ok: false, message: json.error || 'AI connectivity test failed' });
      } else {
        setAiTestResult({
          ok: true,
          message: fd.systemSection.testAiSuccess(json.latencyMs ?? 0, json.model ?? ''),
        });
      }
    } catch (err) {
      setAiTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Network error',
      });
    } finally {
      setTestingAi(false);
    }
  };

  const tabs: Array<{ id: DashboardTab; label: string; icon: typeof Activity }> = [
    { id: 'overview', label: fd.tabs.overview, icon: ShieldCheck },
    { id: 'users', label: fd.tabs.users, icon: Users },
    { id: 'platform', label: language === 'sw' ? 'Mapato & Jukwaa' : 'Revenue & Platform', icon: BarChart3 },
    { id: 'analytics', label: fd.tabs.analytics, icon: Activity },
    { id: 'system', label: fd.tabs.system, icon: Settings },
  ];

  return (
    <div className="flex-1 overflow-y-auto bg-[#071024] text-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6">
        {/* Top Dashboard Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/12 pb-6">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-sky-300">{fd.eyebrow}</p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {fd.title}
            </h1>
            <p className="text-sm sm:text-base text-slate-300">{fd.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <LanguageSelector language={language} onChange={onLanguageChange} />
            {authUser?.isFounder && (
              <button
                type="button"
                onClick={() => {
                  void loadDashboard();
                }}
                disabled={loading}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-white text-[#071024] hover:bg-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{fd.refreshButton}</span>
              </button>
            )}
          </div>
        </div>

        {loading && !data ? (
          <div className="rounded-2xl bg-[#0B1730] border border-white/12 p-8 text-center text-sm text-slate-300">
            {fd.loading}
          </div>
        ) : deniedMessage || !data ? (
          <div className="rounded-2xl bg-[#0B1730] border border-red-400/35 p-8 sm:p-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-red-950/80 border border-red-400/30 flex items-center justify-center mx-auto text-red-300">
              <ShieldAlert className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h2 className="font-display text-lg font-bold text-white">{fd.accessDeniedTitle}</h2>
              <p className="text-sm text-slate-300 leading-relaxed">{deniedMessage}</p>
            </div>
            <button
              type="button"
              onClick={onBackToChat}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white text-[#071024] hover:bg-slate-100 text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>{fd.backToChat}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Firebase Error Banner if any permission or loading error occurred */}
            {firestoreError && (
              <div
                role="alert"
                className="rounded-2xl bg-red-950/80 border border-red-400/40 p-4 sm:p-5 flex items-start gap-3 text-sm text-red-100"
              >
                <AlertCircle className="w-5 h-5 text-red-300 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1 min-w-0">
                  <p className="font-semibold text-white">Firestore Permission / Loading Error</p>
                  <p className="text-xs font-mono break-all text-red-200">{firestoreError}</p>
                </div>
              </div>
            )}

            {/* Prompt to link Google Firebase session if founder signed in via legacy passcode */}
            {!firebaseConnectedUser && (
              <div className="rounded-2xl bg-[#0B1730] border border-sky-400/35 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-white">{fd.systemSection.firebaseAuthLabel}</p>
                  <p className="text-xs text-slate-300">{fd.systemSection.firebaseAuthMissing}</p>
                </div>
                <button
                  type="button"
                  disabled={connectingGoogle}
                  onClick={() => void handleConnectGoogleFirebase()}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-white text-[#071024] hover:bg-slate-100 disabled:opacity-60 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                >
                  {fd.systemSection.connectGoogleButton}
                </button>
              </div>
            )}

            {/* Section Navigation Tabs */}
            <div
              role="tablist"
              aria-label={fd.title}
              className="flex items-center gap-1.5 p-1 rounded-xl bg-[#0B1730] border border-white/12 overflow-x-auto"
            >
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tab.id)}
                    className={`min-h-[42px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                      isActive
                        ? 'bg-white text-[#071024]'
                        : 'text-slate-300 hover:text-white hover:bg-white/8'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* TAB 1: OVERVIEW */}
            {activeTab === 'overview' && (
              <div className="space-y-6">
                {/* Verified Founder Identity Card */}
                <section className="rounded-2xl bg-white text-[#071024] p-6 sm:p-7 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl bg-[#071024] text-white flex items-center justify-center shrink-0">
                        <ShieldCheck className="w-6 h-6" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-xs font-medium text-slate-500">{fd.identitySection}</p>
                        <h2 className="font-display text-xl font-bold text-[#071024]">
                          {data.founder.fullName}
                        </h2>
                      </div>
                    </div>
                    <p className="font-mono text-xs font-semibold text-[#0F2657]">
                      {data.founder.roleTitle} · {data.founder.project}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                    <div className="space-y-1">
                      <p className="text-xs text-slate-500">{fd.nameLabel}</p>
                      <p className="font-display text-base font-semibold text-[#071024]">
                        {data.founder.fullName}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-slate-500">{fd.roleLabel}</p>
                      <p className="font-display text-base font-semibold text-[#071024]">
                        {data.founder.roleTitle}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-slate-500">{fd.projectLabel}</p>
                      <p className="font-display text-base font-semibold text-[#071024]">
                        {data.founder.project}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-slate-500">{fd.emailLabel}</p>
                      <p className="text-sm font-medium text-[#071024] break-all">
                        {data.founder.email}
                      </p>
                    </div>
                  </div>
                </section>

                {/* 4 Overview KPI Cards */}
                <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-2xl bg-[#0B1730] border border-white/12 p-5 space-y-2">
                    <p className="text-xs font-medium text-slate-400">
                      {fd.overviewCards.totalUsers}
                    </p>
                    <p className="font-mono text-3xl font-bold text-white tabular-nums">
                      {data.overview.totalUsers}
                    </p>
                    <p className="text-xs text-slate-400 tabular-nums">
                      {fd.usersSection.statusSuspended}: {data.overview.suspendedUsers}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[#0B1730] border border-white/12 p-5 space-y-2">
                    <p className="text-xs font-medium text-slate-400">
                      {fd.overviewCards.activeUsers}
                    </p>
                    <p className="font-mono text-3xl font-bold text-white tabular-nums">
                      {data.overview.activeUsers}
                    </p>
                    <p className="text-xs text-sky-300 tabular-nums">
                      {fd.overviewCards.active24hSub(data.overview.activeLast24h)}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[#0B1730] border border-white/12 p-5 space-y-2">
                    <p className="text-xs font-medium text-slate-400">
                      {fd.overviewCards.newRegistrations}
                    </p>
                    <p className="font-mono text-3xl font-bold text-white tabular-nums">
                      {data.overview.newRegistrations7d}
                    </p>
                    <p className="text-xs text-slate-400 tabular-nums">
                      {fd.overviewCards.new24hSub(data.overview.newRegistrations24h)}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[#0B1730] border border-white/12 p-5 space-y-2">
                    <p className="text-xs font-medium text-slate-400">
                      {fd.overviewCards.totalConversations}
                    </p>
                    <p className="font-mono text-3xl font-bold text-white tabular-nums">
                      {data.overview.totalConversations}
                    </p>
                    <p className="text-xs text-slate-400 tabular-nums">
                      {fd.overviewCards.totalMessagesSub(data.overview.totalMessages)}
                    </p>
                  </div>
                </section>

                {/* Real Firestore Connection & Permissions Quick Status Strip */}
                <section className="rounded-2xl bg-[#0B1730] border border-white/12 p-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                    <div className="space-y-1">
                      <p className="text-xs text-slate-400">{fd.systemSection.firebaseStatusLabel}</p>
                      <p className="font-medium text-white flex items-center gap-2">
                        {connectionCheck?.reachable ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                        ) : (
                          <XCircle className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          {connectionCheck?.reachable
                            ? `${fd.systemSection.firebaseConnected} · ${FIREBASE_RUNTIME_INFO.projectId}`
                            : fd.systemSection.dbDisconnected}
                        </span>
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-slate-400">{fd.systemSection.firebaseAuthLabel}</p>
                      <p className="font-medium text-white flex items-center gap-2">
                        {firebaseConnectedUser ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                        )}
                        <span className="truncate">
                          {firebaseConnectedUser
                            ? fd.systemSection.firebaseAuthSignedIn(firebaseConnectedUser)
                            : 'Local session active'}
                        </span>
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-slate-400">{fd.systemSection.geminiStatusLabel}</p>
                      <p className="font-medium text-white flex items-center gap-2">
                        {data.system.geminiKeyConfigured ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                        ) : (
                          <XCircle className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          {data.system.geminiKeyConfigured
                            ? `${fd.systemSection.aiKeyReady} · ${data.system.activeModel}`
                            : fd.systemSection.aiKeyMissing}
                        </span>
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-400 border-t border-white/10 pt-3">
                    {fd.systemSection.firestoreRealCountNote}
                    {ignoredSetupTest
                      ? language === 'sw'
                        ? ' Hati ya setupTest imepuuzwa kwenye hesabu ya watumiaji.'
                        : ' (setupTest document detected and excluded from user counts.)'
                      : ''}
                  </p>
                </section>
              </div>
            )}

            {/* TAB 2: USER MANAGEMENT */}
            {activeTab === 'users' && (
              <section className="space-y-5">
                <div className="space-y-1">
                  <h2 className="font-display text-xl font-bold text-white">
                    {fd.usersSection.title}
                  </h2>
                  <p className="text-sm text-slate-300">{fd.usersSection.subtitle}</p>
                </div>

                {/* Search & Status Filter */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <Search
                      className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder={fd.usersSection.searchPlaceholder}
                      aria-label={fd.usersSection.searchPlaceholder}
                      className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl bg-[#0B1730] border border-white/15 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-white/40"
                    />
                  </div>

                  <div className="inline-flex items-center rounded-xl bg-[#0B1730] border border-white/15 p-1">
                    {(
                      [
                        { id: 'all', label: fd.usersSection.filterAll },
                        { id: 'active', label: fd.usersSection.filterActive },
                        { id: 'suspended', label: fd.usersSection.filterSuspended },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setUserStatusFilter(opt.id)}
                        className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          userStatusFilter === opt.id
                            ? 'bg-white text-[#071024]'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {userActionError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-red-950/70 border border-red-400/40 px-4 py-3 text-sm text-red-100 flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4 text-red-300 shrink-0" />
                    <span>{userActionError}</span>
                  </div>
                )}

                {usersLoading && filteredUsers.length === 0 ? (
                  <div className="rounded-2xl bg-[#0B1730] border border-white/12 p-8 text-center text-sm text-slate-300">
                    {fd.loading}
                  </div>
                ) : filteredUsers.length === 0 ? (
                  <div className="rounded-2xl bg-[#0B1730] border border-white/12 p-8 text-center space-y-1.5">
                    <p className="font-display text-base font-semibold text-white">
                      {fd.usersSection.emptyTitle}
                    </p>
                    <p className="text-sm text-slate-400">{fd.usersSection.emptyBody}</p>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-[#0B1730] border border-white/12 overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-white/12 text-xs text-slate-400">
                            <th className="py-3.5 px-4 font-medium">{fd.usersSection.columns.user}</th>
                            <th className="py-3.5 px-4 font-medium">{fd.usersSection.columns.status}</th>
                            <th className="py-3.5 px-4 font-medium hidden sm:table-cell">
                              {fd.usersSection.columns.language}
                            </th>
                            <th className="py-3.5 px-4 font-medium text-right hidden md:table-cell">
                              {fd.usersSection.columns.conversations}
                            </th>
                            <th className="py-3.5 px-4 font-medium hidden lg:table-cell">
                              {fd.usersSection.columns.joined}
                            </th>
                            <th className="py-3.5 px-4 font-medium text-right">
                              {fd.usersSection.columns.action}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/10 text-sm">
                          {filteredUsers.map((u) => {
                            const isSuspended = u.status === 'suspended';
                            const isConfirming = confirmSuspendId === u.id;
                            const isFounderAccount =
                              u.role === 'founder' ||
                              u.email.toLowerCase() === 'alfanmudi02@gmail.com';

                            return (
                              <tr key={u.id} className="hover:bg-white/[0.03]">
                                <td className="py-3.5 px-4">
                                  <p className="font-medium text-white">
                                    {u.fullName}{' '}
                                    {isFounderAccount && (
                                      <span className="text-xs text-sky-300 font-normal">
                                        (Founder)
                                      </span>
                                    )}
                                  </p>
                                  <p className="text-xs text-slate-400 break-all">{u.email}</p>
                                </td>
                                <td className="py-3.5 px-4">
                                  <span
                                    className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                                      isSuspended ? 'text-red-300' : 'text-emerald-300'
                                    }`}
                                  >
                                    {isSuspended ? (
                                      <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                    ) : (
                                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                    )}
                                    <span>
                                      {isSuspended
                                        ? fd.usersSection.statusSuspended
                                        : fd.usersSection.statusActive}
                                    </span>
                                  </span>
                                </td>
                                <td className="py-3.5 px-4 text-xs text-slate-300 hidden sm:table-cell">
                                  {u.preferredLanguage === 'sw' ? 'Kiswahili' : 'English'}
                                </td>
                                <td className="py-3.5 px-4 font-mono text-xs text-right tabular-nums text-slate-200 hidden md:table-cell">
                                  {u.conversationCount}
                                </td>
                                <td className="py-3.5 px-4 text-xs text-slate-400 tabular-nums hidden lg:table-cell">
                                  {formatDateTime(u.createdAt, language)}
                                </td>
                                <td className="py-3.5 px-4 text-right">
                                  {isFounderAccount ? (
                                    <span className="text-xs text-slate-400">—</span>
                                  ) : isSuspended ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleToggleUserStatus(u.id, u.email, 'active')}
                                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white text-[#071024] hover:bg-slate-100 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                                    >
                                      {fd.usersSection.activateButton}
                                    </button>
                                  ) : isConfirming ? (
                                    <div className="inline-flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => void handleToggleUserStatus(u.id, u.email, 'suspended')}
                                        className="min-h-[36px] px-2.5 py-1 rounded-lg bg-red-600 text-white hover:bg-red-500 text-xs font-semibold whitespace-nowrap"
                                      >
                                        {fd.usersSection.confirmSuspend}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmSuspendId(null)}
                                        className="min-h-[36px] px-2.5 py-1 rounded-lg border border-white/15 text-xs text-slate-300 hover:text-white"
                                      >
                                        {fd.usersSection.cancel}
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmSuspendId(u.id)}
                                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-red-400/35 text-red-200 hover:bg-red-950/60 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                                    >
                                      {fd.usersSection.suspendButton}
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

                <div className="pt-2">
                  <FounderCreditsPanel language={language} authToken={authToken} />
                </div>
              </section>
            )}

            {/* TAB 3: AI ANALYTICS */}
            {activeTab === 'analytics' && (
              <div className="space-y-6">
                <div className="space-y-1">
                  <h2 className="font-display text-xl font-bold text-white">
                    {fd.analyticsSection.title}
                  </h2>
                  <p className="text-sm text-slate-300">{fd.analyticsSection.subtitle}</p>
                </div>

                {/* Analytics Summary Grid */}
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                  <div className="rounded-xl bg-[#0B1730] border border-white/12 p-4 space-y-1">
                    <p className="text-xs text-slate-400">{fd.analyticsSection.totalRequests}</p>
                    <p className="font-mono text-2xl font-bold text-white tabular-nums">
                      {data.analytics.totalRequests}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#0B1730] border border-white/12 p-4 space-y-1">
                    <p className="text-xs text-slate-400">{fd.analyticsSection.successRate}</p>
                    <p className="font-mono text-2xl font-bold text-emerald-300 tabular-nums">
                      {data.analytics.successRequests}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#0B1730] border border-white/12 p-4 space-y-1">
                    <p className="text-xs text-slate-400">{fd.analyticsSection.errorCount}</p>
                    <p className="font-mono text-2xl font-bold text-white tabular-nums">
                      {data.analytics.errorRequests}{' '}
                      <span className="text-xs font-normal text-slate-400">
                        ({data.analytics.errorRatePercent}%)
                      </span>
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#0B1730] border border-white/12 p-4 space-y-1">
                    <p className="text-xs text-slate-400">{fd.analyticsSection.avgLatency}</p>
                    <p className="font-mono text-2xl font-bold text-white tabular-nums">
                      {data.analytics.avgLatencyMs} ms
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#0B1730] border border-white/12 p-4 space-y-1 col-span-2 lg:col-span-1">
                    <p className="text-xs text-slate-400">{fd.analyticsSection.p95Latency}</p>
                    <p className="font-mono text-2xl font-bold text-white tabular-nums">
                      {data.analytics.p95LatencyMs} ms
                    </p>
                  </div>
                </div>

                {/* Language Split + 7-Day Daily Table */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-4 rounded-2xl bg-white text-[#071024] p-5 space-y-4">
                    <h3 className="font-display text-base font-bold text-[#071024]">
                      {fd.analyticsSection.languageSplit}
                    </h3>
                    {(() => {
                      const totalLang =
                        data.analytics.englishRequests + data.analytics.swahiliRequests;
                      const enPct =
                        totalLang > 0
                          ? Math.round((data.analytics.englishRequests / totalLang) * 100)
                          : 0;
                      const swPct = totalLang > 0 ? 100 - enPct : 0;
                      return (
                        <div className="space-y-4">
                          <div className="space-y-1.5">
                            <div className="flex justify-between text-xs font-medium">
                              <span>{fd.analyticsSection.englishLabel}</span>
                              <span className="font-mono tabular-nums">
                                {data.analytics.englishRequests} ({enPct}%)
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                              <div
                                className="h-full bg-[#071024]"
                                style={{ width: `${enPct}%` }}
                              />
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex justify-between text-xs font-medium">
                              <span>{fd.analyticsSection.swahiliLabel}</span>
                              <span className="font-mono tabular-nums">
                                {data.analytics.swahiliRequests} ({swPct}%)
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                              <div
                                className="h-full bg-sky-600"
                                style={{ width: `${swPct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  <div className="lg:col-span-8 rounded-2xl bg-[#0B1730] border border-white/12 p-5 space-y-3">
                    <h3 className="font-display text-base font-bold text-white">
                      {fd.analyticsSection.dailyBreakdownTitle}
                    </h3>
                    {data.analytics.dailyUsage.length === 0 ? (
                      <p className="text-sm text-slate-400">{fd.analyticsSection.noEvents}</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-white/12 text-slate-400">
                              <th className="py-2 pr-3 font-medium">Date</th>
                              <th className="py-2 px-3 font-medium text-right">Total</th>
                              <th className="py-2 px-3 font-medium text-right">EN</th>
                              <th className="py-2 px-3 font-medium text-right">SW</th>
                              <th className="py-2 pl-3 font-medium text-right">Errors</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/10 font-mono tabular-nums">
                            {data.analytics.dailyUsage.map((row) => (
                              <tr key={row.day}>
                                <td className="py-2.5 pr-3 text-slate-200">{row.day}</td>
                                <td className="py-2.5 px-3 text-right text-white">{row.total}</td>
                                <td className="py-2.5 px-3 text-right text-slate-300">
                                  {row.english}
                                </td>
                                <td className="py-2.5 px-3 text-right text-slate-300">
                                  {row.swahili}
                                </td>
                                <td className="py-2.5 pl-3 text-right text-red-300">{row.errors}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>

                {/* Recent AI Request Log */}
                <div className="rounded-2xl bg-[#0B1730] border border-white/12 p-5 space-y-3">
                  <h3 className="font-display text-base font-bold text-white">
                    {fd.analyticsSection.recentEventsTitle}
                  </h3>
                  {data.analytics.recentEvents.length === 0 ? (
                    <p className="text-sm text-slate-400">{fd.analyticsSection.noEvents}</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-white/12 text-slate-400">
                            <th className="py-2 pr-3 font-medium">Time</th>
                            <th className="py-2 px-3 font-medium">Model</th>
                            <th className="py-2 px-3 font-medium">Lang</th>
                            <th className="py-2 px-3 font-medium">Status</th>
                            <th className="py-2 px-3 font-medium text-right">Latency</th>
                            <th className="py-2 pl-3 font-medium">Detail</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/10">
                          {data.analytics.recentEvents.map((ev) => (
                            <tr key={ev.id}>
                              <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-300 whitespace-nowrap">
                                {formatDateTime(ev.createdAt, language)}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-slate-200 whitespace-nowrap">
                                {ev.model}
                              </td>
                              <td className="py-2.5 px-3 text-slate-300 uppercase">
                                {ev.language}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span
                                  className={
                                    ev.status === 'success'
                                      ? 'text-emerald-300'
                                      : ev.status === 'error'
                                      ? 'text-red-300'
                                      : 'text-amber-300'
                                  }
                                >
                                  {ev.status === 'success'
                                    ? fd.analyticsSection.statusSuccess
                                    : ev.status === 'error'
                                    ? fd.analyticsSection.statusError
                                    : fd.analyticsSection.statusAborted}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-200 whitespace-nowrap">
                                {ev.latencyMs} ms
                              </td>
                              <td className="py-2.5 pl-3 text-slate-400 max-w-xs truncate">
                                {ev.errorMessage || '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: SYSTEM MANAGEMENT */}
            {activeTab === 'system' && settingsDraft && (
              <div className="space-y-6">
                <div className="space-y-1">
                  <h2 className="font-display text-xl font-bold text-white">
                    {fd.systemSection.title}
                  </h2>
                  <p className="text-sm text-slate-300">{fd.systemSection.subtitle}</p>
                </div>

                {/* Live Firestore Permissions & Connectivity Verification Table */}
                <section className="rounded-2xl bg-[#0B1730] border border-white/12 p-5 sm:p-6 space-y-4">
                  <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                    <Database className="w-4 h-4 text-sky-300" aria-hidden="true" />
                    <span>{fd.systemSection.firestorePermissionsTitle}</span>
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-[#071024] border border-white/10 space-y-1">
                      <p className="text-slate-400">Firebase Project ID</p>
                      <p className="font-mono text-white break-all">{FIREBASE_RUNTIME_INFO.projectId}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-[#071024] border border-white/10 space-y-1">
                      <p className="text-slate-400">Firestore Database ID</p>
                      <p className="font-mono text-white break-all">{FIREBASE_RUNTIME_INFO.firestoreDatabaseId}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-[#071024] border border-white/10 space-y-1">
                      <p className="text-slate-400">Startup Probe</p>
                      <p className={connectionCheck?.reachable ? 'text-emerald-300' : 'text-red-300'}>
                        {connectionCheck?.detail ?? 'Pending'}
                      </p>
                    </div>
                  </div>

                  {permissionChecks.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {permissionChecks.map((check) => (
                        <div
                          key={check.collection}
                          className="p-3 rounded-xl bg-[#071024] border border-white/10 flex items-start gap-2.5 text-xs"
                        >
                          {check.granted ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                          ) : (
                            <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
                          )}
                          <div className="min-w-0 space-y-0.5">
                            <p className="font-mono font-semibold text-white">/{check.collection}</p>
                            <p className={check.granted ? 'text-slate-300' : 'text-red-200 break-words'}>
                              {check.detail}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Backend Connections & AI Health Check */}
                  <div className="lg:col-span-5 rounded-2xl bg-[#0B1730] border border-white/12 p-5 sm:p-6 space-y-5">
                    <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                      <Server className="w-4 h-4 text-sky-300" aria-hidden="true" />
                      <span>{fd.systemSection.connectionsTitle}</span>
                    </h3>

                    <div className="space-y-4 text-sm">
                      <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/10">
                        <span className="text-slate-300 flex items-center gap-2">
                          <Database className="w-4 h-4 text-slate-400" aria-hidden="true" />
                          <span>{fd.systemSection.dbStatusLabel}</span>
                        </span>
                        <span className="font-medium text-right text-emerald-300 tabular-nums">
                          {data.system.databaseConnected
                            ? `${fd.systemSection.dbConnected} · ${data.system.databaseLatencyMs} ms`
                            : fd.systemSection.dbDisconnected}
                        </span>
                      </div>

                      <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/10">
                        <span className="text-slate-300">{fd.systemSection.geminiStatusLabel}</span>
                        <span
                          className={`font-medium text-right ${
                            data.system.geminiKeyConfigured ? 'text-emerald-300' : 'text-red-300'
                          }`}
                        >
                          {data.system.geminiKeyConfigured
                            ? fd.systemSection.aiKeyReady
                            : fd.systemSection.aiKeyMissing}
                        </span>
                      </div>

                      <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/10">
                        <span className="text-slate-300">{fd.systemSection.firebaseStatusLabel}</span>
                        <span
                          className={`text-xs font-medium text-right max-w-[210px] ${
                            data.system.firebaseConfigured && connectionCheck?.reachable
                              ? 'text-emerald-300'
                              : 'text-amber-300'
                          }`}
                        >
                          {data.system.firebaseConfigured && connectionCheck?.reachable
                            ? `${fd.systemSection.firebaseConnected} · ${data.system.firebaseProjectId}`
                            : fd.systemSection.firebaseNotConfigured}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <span className="text-slate-300">{fd.systemSection.uptimeLabel}</span>
                        <span className="font-mono text-white tabular-nums">
                          {formatUptime(data.system.uptimeSeconds, language)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <span className="text-slate-300">{fd.systemSection.nodeVersionLabel}</span>
                        <span className="font-mono text-slate-200">{data.system.nodeVersion}</span>
                      </div>
                    </div>

                    <div className="pt-2 space-y-3">
                      <button
                        type="button"
                        onClick={() => void handleTestAiConnection()}
                        disabled={testingAi}
                        className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white text-[#071024] hover:bg-slate-100 disabled:opacity-60 text-sm font-semibold transition-colors"
                      >
                        {testingAi ? fd.systemSection.testingAi : fd.systemSection.testAiButton}
                      </button>

                      {aiTestResult && (
                        <div
                          role="status"
                          className={`rounded-xl px-3.5 py-2.5 text-xs border ${
                            aiTestResult.ok
                              ? 'bg-emerald-950/70 border-emerald-400/40 text-emerald-100'
                              : 'bg-red-950/70 border-red-400/40 text-red-100'
                          }`}
                        >
                          {aiTestResult.message}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Application Settings Form */}
                  <form
                    onSubmit={handleSaveSettings}
                    className="lg:col-span-7 rounded-2xl bg-white text-[#071024] p-5 sm:p-6 space-y-5"
                  >
                    <h3 className="font-display text-base font-bold text-[#071024]">
                      {fd.systemSection.settingsTitle}
                    </h3>

                    <div className="space-y-4">
                      {/* Allow Registrations */}
                      <label className="flex items-start justify-between gap-4 p-3.5 rounded-xl border border-slate-200 cursor-pointer">
                        <div className="space-y-0.5">
                          <p className="text-sm font-semibold text-[#071024]">
                            {fd.systemSection.allowRegistrationsLabel}
                          </p>
                          <p className="text-xs text-slate-600">
                            {fd.systemSection.allowRegistrationsHelp}
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={settingsDraft.allowRegistrations}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              allowRegistrations: e.target.checked,
                            })
                          }
                          className="w-5 h-5 mt-0.5 accent-[#071024] shrink-0"
                        />
                      </label>

                      {/* Maintenance Mode */}
                      <label className="flex items-start justify-between gap-4 p-3.5 rounded-xl border border-slate-200 cursor-pointer">
                        <div className="space-y-0.5">
                          <p className="text-sm font-semibold text-[#071024]">
                            {fd.systemSection.maintenanceModeLabel}
                          </p>
                          <p className="text-xs text-slate-600">
                            {fd.systemSection.maintenanceModeHelp}
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={settingsDraft.maintenanceMode}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              maintenanceMode: e.target.checked,
                            })
                          }
                          className="w-5 h-5 mt-0.5 accent-[#071024] shrink-0"
                        />
                      </label>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="sys-model"
                            className="block text-xs font-semibold text-slate-700"
                          >
                            {fd.systemSection.aiModelLabel}
                          </label>
                          <select
                            id="sys-model"
                            value={settingsDraft.aiModel}
                            onChange={(e) =>
                              setSettingsDraft({
                                ...settingsDraft,
                                aiModel:
                                  e.target.value === 'gemini-4-hydrogen'
                                    ? 'gemini-4-hydrogen'
                                    : 'gemini-3.5-flash-lite',
                              })
                            }
                            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-sm text-[#071024] focus:outline-none focus:border-[#071024]"
                          >
                            <option value="gemini-3.5-flash-lite">ALPHANOVA Fast Engine</option>
                            <option value="gemini-4-hydrogen">ALPHANOVA Deep Engine</option>
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="sys-turns"
                            className="block text-xs font-semibold text-slate-700"
                          >
                            {fd.systemSection.maxHistoryTurnsLabel}
                          </label>
                          <input
                            id="sys-turns"
                            type="number"
                            min={4}
                            max={32}
                            value={settingsDraft.maxHistoryTurns}
                            onChange={(e) =>
                              setSettingsDraft({
                                ...settingsDraft,
                                maxHistoryTurns: Number(e.target.value) || 16,
                              })
                            }
                            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white font-mono text-sm text-[#071024] focus:outline-none focus:border-[#071024]"
                          />
                        </div>
                      </div>
                    </div>

                    {settingsError && (
                      <div
                        role="alert"
                        className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800"
                      >
                        {settingsError}
                      </div>
                    )}

                    {settingsSaved && (
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800">
                        {fd.systemSection.settingsSaved}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#071024] text-white hover:bg-[#11244E] disabled:opacity-60 text-sm font-semibold transition-colors"
                    >
                      {fd.systemSection.saveSettingsButton}
                    </button>
                  </form>
                </div>

                {/* Security Audit Trail */}
                <section className="rounded-2xl bg-[#0B1730] border border-white/12 p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="font-display text-base font-bold text-white">
                      {fd.systemSection.securityAuditTitle}
                    </h3>
                    <span className="text-xs text-slate-300">
                      {fd.systemSection.verificationModeLabel}:{' '}
                      <strong className="text-white">
                        {firebaseConnectedUser
                          ? 'Firebase Auth (Verified Google)'
                          : data.system.founderVerificationMode === 'env_secret'
                          ? fd.systemSection.modeEnvSecret
                          : fd.systemSection.modeClaimedHash}
                      </strong>
                    </span>
                  </div>

                  {data.system.recentSecurityEvents.length === 0 ? (
                    <p className="text-sm text-slate-400">{fd.systemSection.noSecurityEvents}</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-white/12 text-slate-400">
                            <th className="py-2 pr-3 font-medium">Time</th>
                            <th className="py-2 px-3 font-medium">Event</th>
                            <th className="py-2 px-3 font-medium">Actor</th>
                            <th className="py-2 pl-3 font-medium">Detail</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/10">
                          {data.system.recentSecurityEvents.map((ev) => (
                            <tr key={ev.id}>
                              <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-300 whitespace-nowrap">
                                {formatDateTime(ev.createdAt, language)}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-sky-200 whitespace-nowrap">
                                {ev.eventType}
                              </td>
                              <td className="py-2.5 px-3 text-slate-300">
                                {ev.actorEmail || '—'}
                              </td>
                              <td className="py-2.5 pl-3 text-slate-400">{ev.detail || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <p className="text-xs text-slate-400 pt-2 border-t border-white/10 leading-relaxed">
                    {fd.systemSection.securityNote}
                  </p>
                </section>
              </div>
            )}

            {/* TAB: PLATFORM, REVENUE, REFERRALS, SUPPORT, BACKUPS */}
            {activeTab === 'platform' && (
              <FounderPlatformPanel language={language} authToken={authToken} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
