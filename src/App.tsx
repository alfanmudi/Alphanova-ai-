import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ActiveView,
  AuthUser,
  ChatMessage,
  ChatMode,
  ChatProject,
  ChatSession,
  CreditPackage,
  CreditWallet,
  Language,
  MediaAttachment,
  MemoryItem,
  PaymentProviderStatus,
  SourceCitation,
  SubscriptionSnapshot,
  UserLocation,
} from './types/chat';
import {
  loadStoredAvatarPreferences,
  saveAvatarPreferences,
  type AvatarGender,
  type AvatarPreferences,
} from './types/avatar';
import {
  applyPreferencesToDocument,
  loadStoredPreferences,
  resolveEffectiveTheme,
  savePreferences,
  type ThemeMode,
  type UserPreferences,
} from './types/preferences';
import { TRANSLATIONS } from './i18n/translations';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { WelcomeView } from './components/WelcomeView';
import { ChatView } from './components/ChatView';
import { HistoryView } from './components/HistoryView';
import { CapabilitiesView } from './components/CapabilitiesView';
import { AuthModal } from './components/AuthModal';
import { BuyCreditsModal } from './components/BuyCreditsModal';
import { SubscriptionModal } from './components/SubscriptionModal';
import { FounderDashboardView } from './components/FounderDashboardView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ShareLinkModal } from './components/ShareLinkModal';
import { LiveVoiceModal } from './components/LiveVoiceModal';
import { MusicStudioModal } from './components/MusicStudioModal';
import { ImageStudioModal } from './components/ImageStudioModal';
import { ImageStudioView } from './components/ImageStudioView';
import { SocialMediaView } from './components/SocialMediaView';
import { AgentView } from './components/AgentView';
import { LocationView } from './components/LocationView';
import { PrivacyPolicyView } from './components/PrivacyPolicyView';
import { CameraCaptureModal } from './components/CameraCaptureModal';
import { SettingsView } from './components/SettingsView';
import { AboutView } from './components/AboutView';
import { FullScreenAvatarView } from './components/FullScreenAvatarView';
import { LibraryView } from './components/LibraryView';
import { ReferralsView } from './components/ReferralsView';
import { SupportView } from './components/SupportView';
import { CanvasPanel, type CanvasDocument } from './components/CanvasPanel';
import type { VoiceTranscriptEntry } from './hooks/useLiveVoice';
import {
  auth,
  recordChatActivityInFirestore,
  signOutFirebase,
  subscribeToFirebaseIdToken,
  syncFirebaseUserDocument,
} from './lib/firebase';
import {
  applyEditRecipeToImage,
  createMotionVideoFromImage,
  detectImageCreateIntent,
  detectImageEditIntent,
  detectVideoCreateIntent,
  rasterizeSvgToPng,
  svgToDataUrl,
  type ImageEditRecipe,
  type ImageGenAspectRatio,
  type ImageGenStyle,
} from './utils/imageChat';

const STORAGE_KEYS = {
  SESSIONS: 'alphanova_ai_sessions_v1',
  LANGUAGE: 'alphanova_ai_language_v1',
  ACTIVE_SESSION: 'alphanova_ai_active_session_v1',
  PROJECTS: 'alphanova_ai_projects_v1',
  MEMORIES: 'alphanova_ai_memories_v1',
};

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function buildTitleFromPrompt(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= 42) return normalized;
  return `${normalized.slice(0, 42).trim()}...`;
}

function loadStoredLanguage(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.LANGUAGE);
    if (saved === 'sw' || saved === 'en') return saved;
  } catch {
    // Storage unavailable
  }
  return 'en';
}

function loadStoredSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SESSIONS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // Storage unavailable or malformed
  }
  return [];
}

function loadStoredActiveSessionId(sessions: ChatSession[]): string | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.ACTIVE_SESSION);
    if (saved && sessions.some((s) => s.id === saved)) return saved;
  } catch {
    // Storage unavailable
  }
  return sessions[0]?.id ?? null;
}

function loadStoredProjects(): ChatProject[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PROJECTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // Storage unavailable or malformed
  }
  return [];
}

function loadStoredMemories(): MemoryItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.MEMORIES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // Storage unavailable or malformed
  }
  return [];
}

export default function App() {
  const [language, setLanguage] = useState<Language>(loadStoredLanguage);
  const [sessions, setSessions] = useState<ChatSession[]>(loadStoredSessions);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(() =>
    loadStoredActiveSessionId(loadStoredSessions())
  );
  const [activeView, setActiveView] = useState<ActiveView>(() => {
    if (typeof window !== 'undefined' && window.location.pathname === '/privacy') {
      return 'privacy';
    }
    return 'chat';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(false);
  const [isDesktopViewport, setIsDesktopViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Authentication & Founder session state kept strictly in JS/React memory
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [liveVoiceOpen, setLiveVoiceOpen] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const [imageStudioOpen, setImageStudioOpen] = useState(false);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [pendingCameraAttachment, setPendingCameraAttachment] =
    useState<MediaAttachment | null>(null);
  const [avatarPrefs, setAvatarPrefs] = useState<AvatarPreferences>(
    loadStoredAvatarPreferences
  );
  const [fullScreenAvatarOpen, setFullScreenAvatarOpen] = useState(false);
  const [userPrefs, setUserPrefs] = useState<UserPreferences>(loadStoredPreferences);
  const [effectiveTheme, setEffectiveTheme] = useState<'dark' | 'light'>(() =>
    resolveEffectiveTheme(loadStoredPreferences().themeMode)
  );
  // ChatGPT-parity workspace state
  const [projects, setProjects] = useState<ChatProject[]>(loadStoredProjects);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [memories, setMemories] = useState<MemoryItem[]>(loadStoredMemories);
  const [chatMode, setChatMode] = useState<ChatMode>(
    () => loadStoredPreferences().defaultChatMode || 'fast'
  );
  // Temporary Chat lives strictly in React state (never written to localStorage, never uses Memory)
  const [tempSession, setTempSession] = useState<ChatSession | null>(null);
  const [canvasDoc, setCanvasDoc] = useState<CanvasDocument | null>(null);
  const [canvasOpen, setCanvasOpen] = useState(false);

  // Server-authoritative image editing credits state (never persisted in localStorage)
  const [wallet, setWallet] = useState<CreditWallet | null>(null);
  const [creditPackages, setCreditPackages] = useState<CreditPackage[]>([]);
  const [paymentStatus, setPaymentStatus] = useState<PaymentProviderStatus | null>(null);
  const [buyCreditsOpen, setBuyCreditsOpen] = useState(false);
  const [buyCreditsReason, setBuyCreditsReason] = useState<string | null>(null);
  // Server-authoritative Free/Premium subscription state (never persisted in localStorage)
  const [subscription, setSubscription] = useState<SubscriptionSnapshot | null>(null);
  const [subscriptionOpen, setSubscriptionOpen] = useState(false);
  const [subscriptionReason, setSubscriptionReason] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  // Active user location kept strictly in session memory (never persisted to localStorage or Firestore)
  const [userLocation, setUserLocation] = useState<UserLocation | null>(null);
  const userLocationRef = useRef<UserLocation | null>(null);
  userLocationRef.current = userLocation;

  // Top-level listener for Google Maps Platform quota exhaustion (persists across child unmounts)
  useEffect(() => {
    const handleQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  // Track viewport breakpoint so the top-left hamburger toggle reflects the active menu cleanly
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const syncViewport = () => setIsDesktopViewport(mq.matches);
    syncViewport();
    mq.addEventListener('change', syncViewport);
    return () => mq.removeEventListener('change', syncViewport);
  }, []);

  const abortControllerRef = useRef<AbortController | null>(null);
  const languageRef = useRef<Language>(language);
  languageRef.current = language;
  const authProviderRef = useRef<'firebase' | 'local' | null>(null);
  authProviderRef.current = authUser?.authProvider ?? null;

  // Keep Firebase Auth state & ID token synchronized cleanly
  useEffect(() => {
    const isLocalVerifiedSession = () => authProviderRef.current === 'local';
    const unsubscribe = subscribeToFirebaseIdToken(async (fbUser) => {
      if (!fbUser) {
        if (authProviderRef.current === 'firebase') {
          setAuthUser(null);
          setAuthToken(null);
        }
        return;
      }

      if (isLocalVerifiedSession()) {
        return;
      }

      try {
        const idToken = await fbUser.getIdToken();
        const synced = await syncFirebaseUserDocument(fbUser, languageRef.current);
        if (isLocalVerifiedSession()) {
          return;
        }
        setAuthUser(synced);
        setAuthToken(idToken);
      } catch (err) {
        console.error('Failed to sync Firebase Auth user:', err);
      }
    });
    return unsubscribe;
  }, []);

  // Load public credit packages & payment gateway readiness on startup
  useEffect(() => {
    let active = true;
    fetch('/api/credits/packages')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (Array.isArray(data.packages)) setCreditPackages(data.packages);
        if (data.paymentStatus) setPaymentStatus(data.paymentStatus);
      })
      .catch(() => {
        // Non-fatal; BuyCreditsModal falls back to display defaults until online
      });
    return () => {
      active = false;
    };
  }, []);

  // Load authoritative account credit wallet & subscription status whenever auth session changes
  useEffect(() => {
    if (!authToken) {
      setWallet(null);
      setSubscription(null);
      return;
    }
    let active = true;
    fetch('/api/credits/me', {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.wallet) setWallet(data.wallet);
        if (Array.isArray(data.packages)) setCreditPackages(data.packages);
        if (data.paymentStatus) setPaymentStatus(data.paymentStatus);
      })
      .catch(() => {
        // Keep last server snapshot if temporarily offline
      });
    fetch('/api/subscriptions/me', {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.subscription) setSubscription(data.subscription as SubscriptionSnapshot);
        if (data.paymentStatus) setPaymentStatus(data.paymentStatus as PaymentProviderStatus);
      })
      .catch(() => {
        // Keep last server snapshot if temporarily offline
      });
    return () => {
      active = false;
    };
  }, [authToken]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.LANGUAGE, language);
      document.documentElement.lang = language === 'sw' ? 'sw' : 'en';
    } catch {
      // Storage unavailable
    }
  }, [language]);

  useEffect(() => {
    saveAvatarPreferences(avatarPrefs);
  }, [avatarPrefs]);

  useEffect(() => {
    savePreferences(userPrefs);
    setEffectiveTheme(applyPreferencesToDocument(userPrefs));

    if (userPrefs.themeMode !== 'system' || typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleSystemTheme = () => {
      setEffectiveTheme(applyPreferencesToDocument(userPrefs));
    };
    mq.addEventListener('change', handleSystemTheme);
    return () => mq.removeEventListener('change', handleSystemTheme);
  }, [userPrefs]);

  useEffect(() => {
    try {
      const storageSafe = sessions.map((session) => ({
        ...session,
        messages: session.messages
          .filter((msg) => !msg.imageProgress)
          .map((msg) => ({
            ...msg,
            ...(msg.imageMeta
              ? {
                  imageMeta: {
                    mode: msg.imageMeta.mode,
                    prompt: msg.imageMeta.prompt,
                    style: msg.imageMeta.style,
                    aspectRatio: msg.imageMeta.aspectRatio,
                    paidNotice: msg.imageMeta.paidNotice,
                    requiresPaidKey: msg.imageMeta.requiresPaidKey,
                  },
                }
              : {}),
            ...(msg.videoMeta
              ? {
                  videoMeta: {
                    mode: msg.videoMeta.mode,
                    prompt: msg.videoMeta.prompt,
                    requiresPaidKey: msg.videoMeta.requiresPaidKey,
                    isMotionClip: msg.videoMeta.isMotionClip,
                  },
                }
              : {}),
            attachments: msg.attachments?.map((att) => ({
              id: att.id,
              kind: att.kind,
              name: att.name,
              mimeType: att.mimeType,
              sizeBytes: att.sizeBytes,
              isEdited: att.isEdited,
              // Only keep compact image previews in localStorage; strip videos, raw base64 & svgUrl to avoid quota crashes
              ...(att.kind === 'image' && att.url && att.url.length <= 220_000
                ? { url: att.url }
                : {}),
            })),
          })),
      }));
      localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify(storageSafe));
    } catch {
      // Storage unavailable or full
    }
  }, [sessions]);

  useEffect(() => {
    try {
      if (activeSessionId) {
        localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSION, activeSessionId);
      } else {
        localStorage.removeItem(STORAGE_KEYS.ACTIVE_SESSION);
      }
    } catch {
      // Storage unavailable
    }
  }, [activeSessionId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(projects));
    } catch {
      // Storage unavailable
    }
  }, [projects]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.MEMORIES, JSON.stringify(memories));
    } catch {
      // Storage unavailable
    }
  }, [memories]);

  // Sync browser URL for public /privacy page and support Back/Forward navigation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isPrivacyPath = window.location.pathname === '/privacy';
    if (activeView === 'privacy' && !isPrivacyPath) {
      window.history.pushState({ view: 'privacy' }, '', '/privacy');
    } else if (activeView !== 'privacy' && isPrivacyPath) {
      window.history.pushState({ view: activeView }, '', '/');
    }
  }, [activeView]);

  useEffect(() => {
    const handlePopState = () => {
      if (window.location.pathname === '/privacy') {
        setActiveView('privacy');
      } else {
        setActiveView((prev) => (prev === 'privacy' ? 'chat' : prev));
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const activeSession = tempSession ?? sessions.find((s) => s.id === activeSessionId) ?? null;
  const activeProject =
    !tempSession && activeSession?.projectId
      ? projects.find((p) => p.id === activeSession.projectId) ?? null
      : !tempSession && activeProjectId
      ? projects.find((p) => p.id === activeProjectId) ?? null
      : null;

  const userPrefsRef = useRef<UserPreferences>(userPrefs);
  userPrefsRef.current = userPrefs;
  const memoriesRef = useRef<MemoryItem[]>(memories);
  memoriesRef.current = memories;
  const projectsRef = useRef<ChatProject[]>(projects);
  projectsRef.current = projects;
  const chatModeRef = useRef<ChatMode>(chatMode);
  chatModeRef.current = chatMode;
  const tempSessionRef = useRef<ChatSession | null>(tempSession);
  tempSessionRef.current = tempSession;

  const stopStreaming = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
  }, []);

  const mutateSession = useCallback(
    (sessionId: string, updater: (s: ChatSession) => ChatSession) => {
      if (tempSessionRef.current?.id === sessionId) {
        setTempSession((prev) => (prev && prev.id === sessionId ? updater(prev) : prev));
        return;
      }
      setSessions((prev) => prev.map((s) => (s.id === sessionId ? updater(s) : s)));
    },
    []
  );

  const runAssistantCompletion = useCallback(
    async (
      sessionId: string,
      conversationMessages: ChatMessage[],
      lang: Language,
      options?: { isTemporary?: boolean; projectId?: string | null; modeOverride?: ChatMode }
    ) => {
      stopStreaming();
      setErrorMessage(null);
      setIsStreaming(true);

      const isTemp = Boolean(options?.isTemporary || tempSessionRef.current?.id === sessionId);
      const effectiveMode: ChatMode = options?.modeOverride ?? chatModeRef.current;

      const assistantMsgId = createId();
      const placeholderAssistant: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
        language: lang,
        chatMode: effectiveMode,
      };

      mutateSession(sessionId, (s) => ({
        ...s,
        messages: [...conversationMessages, placeholderAssistant],
        updatedAt: Date.now(),
      }));

      const lastMsg = conversationMessages[conversationMessages.length - 1];
      const hasMedia = Boolean(lastMsg?.attachments && lastMsg.attachments.length > 0);
      const timeoutMs = hasMedia ? 90000 : 45000;

      const controller = new AbortController();
      abortControllerRef.current = controller;
      const startedAt = Date.now();
      let timedOut = false;
      const timeoutId = window.setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs);

      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (authToken) {
          headers.Authorization = `Bearer ${authToken}`;
        }

        const currentLoc = userLocationRef.current;
        const locationPayload = currentLoc
          ? {
              source: currentLoc.source,
              label: currentLoc.label,
              neighborhood: currentLoc.neighborhood,
              district: currentLoc.district,
              city: currentLoc.city,
              region: currentLoc.region,
              country: currentLoc.country,
              lat: currentLoc.lat,
              lng: currentLoc.lng,
              accuracyMeters: currentLoc.accuracyMeters,
              sharePreciseCoords: currentLoc.sharePreciseCoords,
            }
          : null;

        const prefsNow = userPrefsRef.current;
        const proj =
          !isTemp && options?.projectId
            ? projectsRef.current.find((p) => p.id === options.projectId) ?? null
            : null;
        const hasCustomInstructions = Boolean(
          prefsNow.customAbout.trim() || prefsNow.customResponseStyle.trim()
        );
        const activeMemories =
          !isTemp && prefsNow.memoryEnabled && memoriesRef.current.length > 0
            ? memoriesRef.current.map((m) => m.content)
            : undefined;

        const response = await fetch('/api/chat', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            conversationId: sessionId,
            language: lang,
            chatMode: effectiveMode,
            ...(hasCustomInstructions
              ? {
                  customInstructions: {
                    about: prefsNow.customAbout.trim(),
                    responseStyle: prefsNow.customResponseStyle.trim(),
                  },
                }
              : {}),
            ...(activeMemories ? { memories: activeMemories } : {}),
            ...(proj
              ? {
                  projectContext: {
                    name: proj.name,
                    ...(proj.instructions ? { instructions: proj.instructions } : {}),
                  },
                }
              : {}),
            userLocation: locationPayload,
            messages: conversationMessages.map((m, idx) => ({
              role: m.role,
              content: m.content,
              attachments: m.attachments?.map((att) => ({
                kind: att.kind,
                name: att.name,
                mimeType: att.mimeType,
                // Only send raw base64 bytes or file text for the latest user turn to keep follow-ups fast & light
                ...(idx === conversationMessages.length - 1 && att.base64Data
                  ? { base64Data: att.base64Data }
                  : {}),
                ...(idx === conversationMessages.length - 1 && att.textContent
                  ? { textContent: att.textContent }
                  : {}),
              })),
            })),
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          let errText = TRANSLATIONS[lang].chat.connectionErrorTitle;
          let limitHit = false;
          try {
            const data = await response.json();
            if (typeof data?.error === 'string' && data.error) {
              errText = data.error;
            }
            if (response.status === 429 && data?.code === 'DAILY_MESSAGE_LIMIT') {
              limitHit = true;
            }
          } catch {
            // Non-JSON error body
          }
          if (limitHit) {
            setSubscriptionReason(errText);
            setSubscriptionOpen(true);
          }
          throw new Error(errText);
        }

        if (!response.body) {
          throw new Error(TRANSLATIONS[lang].chat.connectionErrorTitle);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let accumulated = '';
        let receivedDone = false;

        const processEvents = (chunkText: string) => {
          buffer += chunkText;
          const events = buffer.split(/\r?\n\r?\n/);
          buffer = events.pop() ?? '';

          for (const rawEvent of events) {
            const dataLines = rawEvent
              .split(/\r?\n/)
              .filter((l) => l.startsWith('data: '))
              .map((l) => l.slice(6));

            if (dataLines.length === 0) continue;

            const payloadStr = dataLines.join('\n').trim();
            if (!payloadStr) continue;

            const payload = JSON.parse(payloadStr) as {
              type?: string;
              text?: string;
              error?: string;
              sources?: SourceCitation[];
            };

            if (payload.type === 'delta' && payload.text) {
              accumulated += payload.text;
              const snapshot = accumulated;
              mutateSession(sessionId, (s) => ({
                ...s,
                messages: s.messages.map((m) =>
                  m.id === assistantMsgId ? { ...m, content: snapshot } : m
                ),
                updatedAt: Date.now(),
              }));
            } else if (payload.type === 'sources' && Array.isArray(payload.sources)) {
              const cleanSources = payload.sources.filter(
                (src): src is SourceCitation =>
                  Boolean(src && typeof src.url === 'string' && /^https?:\/\//i.test(src.url))
              );
              if (cleanSources.length > 0) {
                mutateSession(sessionId, (s) => ({
                  ...s,
                  messages: s.messages.map((m) =>
                    m.id === assistantMsgId ? { ...m, sources: cleanSources } : m
                  ),
                }));
              }
            } else if (payload.type === 'error') {
              throw new Error(payload.error || TRANSLATIONS[lang].chat.connectionErrorTitle);
            } else if (payload.type === 'done') {
              receivedDone = true;
            }
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            const trailing = decoder.decode();
            if (trailing || buffer.trim()) {
              processEvents(`${trailing}\n\n`);
            }
            break;
          }
          processEvents(decoder.decode(value, { stream: true }));
        }

        if (!accumulated.trim() || !receivedDone) {
          if (!accumulated.trim()) {
            throw new Error(TRANSLATIONS[lang].chat.connectionErrorTitle);
          }
        }

        if (auth.currentUser && !isTemp) {
          const title = buildTitleFromPrompt(
            conversationMessages.find((m) => m.role === 'user')?.content || 'New Conversation'
          );
          void recordChatActivityInFirestore({
            conversationId: sessionId,
            title,
            language: lang,
            messageCount: conversationMessages.length + 1,
            model: 'gemini-3.5-flash-lite',
            status: 'success',
            latencyMs: Date.now() - startedAt,
          }).catch(() => {
            // Do not disrupt completed chat response if telemetry fails
          });
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError' && !timedOut) {
          if (auth.currentUser && !isTemp) {
            const title = buildTitleFromPrompt(
              conversationMessages.find((m) => m.role === 'user')?.content || 'New Conversation'
            );
            void recordChatActivityInFirestore({
              conversationId: sessionId,
              title,
              language: lang,
              messageCount: conversationMessages.length,
              model: 'gemini-3.5-flash-lite',
              status: 'aborted',
              latencyMs: Date.now() - startedAt,
            }).catch(() => {});
          }
          mutateSession(sessionId, (s) => ({
            ...s,
            messages: s.messages.filter(
              (m) => !(m.id === assistantMsgId && m.content.trim() === '')
            ),
          }));
          return;
        }

        const timeoutMsg =
          lang === 'sw'
            ? 'Muda wa kusubiri jibu umeisha. Tafadhali jaribu tena.'
            : 'The request timed out while waiting for a response. Please try again.';

        const msg = timedOut
          ? timeoutMsg
          : err instanceof Error && err.message
          ? err.message
          : TRANSLATIONS[lang].chat.connectionErrorTitle;
        setErrorMessage(msg);

        if (auth.currentUser && !isTemp) {
          const title = buildTitleFromPrompt(
            conversationMessages.find((m) => m.role === 'user')?.content || 'New Conversation'
          );
          void recordChatActivityInFirestore({
            conversationId: sessionId,
            title,
            language: lang,
            messageCount: conversationMessages.length,
            model: 'gemini-3.5-flash-lite',
            status: 'error',
            latencyMs: Date.now() - startedAt,
            errorMessage: msg,
          }).catch(() => {});
        }

        mutateSession(sessionId, (s) => ({
          ...s,
          messages: s.messages.filter(
            (m) => !(m.id === assistantMsgId && m.content.trim() === '')
          ),
        }));
      } finally {
        window.clearTimeout(timeoutId);
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setIsStreaming(false);
      }
    },
    [authToken, mutateSession, stopStreaming]
  );

  const handleNewChat = useCallback(() => {
    stopStreaming();
    setErrorMessage(null);
    setTempSession(null);
    const newSession: ChatSession = {
      id: createId(),
      title: TRANSLATIONS[language].chat.untitledChat,
      messages: [],
      language,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      projectId: activeProjectId,
    };
    setSessions((prev) => [newSession, ...prev]);
    setActiveSessionId(newSession.id);
    setActiveView('chat');
  }, [activeProjectId, language, stopStreaming]);

  const handleStartTemporaryChat = useCallback(() => {
    stopStreaming();
    setErrorMessage(null);
    setTempSession({
      id: `temp-${createId()}`,
      title: language === 'sw' ? 'Mazungumzo ya Muda' : 'Temporary Chat',
      messages: [],
      language,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      isTemporary: true,
    });
    setActiveView('chat');
  }, [language, stopStreaming]);

  const handleExitTemporaryChat = useCallback(() => {
    stopStreaming();
    setErrorMessage(null);
    setTempSession(null);
    setActiveView('chat');
  }, [stopStreaming]);

  // Handle Android home-screen / Play Store TWA shortcut deep links (?action=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    if (!action) return;

    if (action === 'new-chat') {
      handleNewChat();
    } else if (action === 'music') {
      setMusicOpen(true);
    } else if (action === 'voice') {
      setLiveVoiceOpen(true);
    } else if (action === 'image-studio') {
      setActiveView('image-studio');
    } else if (action === 'social') {
      setActiveView('social');
    } else if (action === 'agent') {
      setActiveView('agent');
    } else if (action === 'location') {
      setActiveView('location');
    }

    params.delete('action');
    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
    window.history.replaceState(window.history.state, '', nextUrl);
    // Run once on initial mount only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const editImageInChatRef = useRef<
    ((source: MediaAttachment, instruction: string) => Promise<void>) | null
  >(null);
  const generateImageInChatRef = useRef<
    ((prompt: string, style?: ImageGenStyle, ratio?: ImageGenAspectRatio) => Promise<void>) | null
  >(null);
  const requestVideoInChatRef = useRef<
    ((prompt: string, sourceAttachment: MediaAttachment | null) => void) | null
  >(null);

  const handleSendMessage = useCallback(
    (text: string, attachments?: MediaAttachment[]) => {
      const cleaned = text.trim();
      const hasAttachments = Boolean(attachments && attachments.length > 0);
      if (!cleaned && !hasAttachments) return;

      // Auto-detect natural-language image editing requests so users can simply
      // upload a photo (or refer to the last photo) and receive an edited PNG back!
      const attachedImage = attachments?.find((a) => a.kind === 'image' && Boolean(a.url)) ?? null;
      const currentSessionNow =
        tempSessionRef.current ?? sessions.find((s) => s.id === activeSessionId) ?? null;
      let lastSessionImage: MediaAttachment | null = null;
      if (currentSessionNow) {
        for (let i = currentSessionNow.messages.length - 1; i >= 0; i -= 1) {
          const found = currentSessionNow.messages[i].attachments?.find(
            (a) => a.kind === 'image' && Boolean(a.url)
          );
          if (found) {
            lastSessionImage = found;
            break;
          }
        }
      }

      if (cleaned && editImageInChatRef.current) {
        const editTarget = detectImageEditIntent(
          cleaned,
          Boolean(attachedImage),
          Boolean(lastSessionImage)
        );
        if (editTarget === 'attached' && attachedImage) {
          void editImageInChatRef.current(attachedImage, cleaned);
          return;
        }
        if (editTarget === 'recent' && lastSessionImage) {
          void editImageInChatRef.current(lastSessionImage, cleaned);
          return;
        }
      }

      // Auto-detect natural-language video creation requests so we respond honestly
      // and offer a free browser-native motion clip from an attached/recent photo (zero text)
      if (cleaned && requestVideoInChatRef.current && detectVideoCreateIntent(cleaned)) {
        requestVideoInChatRef.current(cleaned, attachedImage ?? lastSessionImage);
        return;
      }

      // Auto-detect natural-language image creation requests when no image is attached
      if (!hasAttachments && cleaned && generateImageInChatRef.current) {
        const createIntent = detectImageCreateIntent(cleaned);
        if (createIntent) {
          void generateImageInChatRef.current(
            cleaned,
            createIntent.style,
            createIntent.aspectRatio
          );
          return;
        }
      }

      const userMessage: ChatMessage = {
        id: createId(),
        role: 'user',
        content: cleaned,
        createdAt: Date.now(),
        language,
        chatMode,
        ...(hasAttachments ? { attachments } : {}),
      };

      const titleSeed =
        cleaned ||
        attachments?.[0]?.name ||
        (language === 'sw' ? 'Faili la Media' : 'Media Upload');

      if (tempSessionRef.current) {
        const currentTemp = tempSessionRef.current;
        const nextMessages = [...currentTemp.messages, userMessage];
        setTempSession({
          ...currentTemp,
          title: currentTemp.messages.length === 0 ? buildTitleFromPrompt(titleSeed) : currentTemp.title,
          language,
          messages: nextMessages,
          updatedAt: Date.now(),
        });
        setActiveView('chat');
        void runAssistantCompletion(currentTemp.id, nextMessages, language, {
          isTemporary: true,
        });
        return;
      }

      let targetSessionId = activeSessionId;
      let targetProjectId: string | null = activeProjectId;
      let nextMessages: ChatMessage[] = [];

      if (!targetSessionId || !sessions.some((s) => s.id === targetSessionId)) {
        const newSessionId = createId();
        const newSession: ChatSession = {
          id: newSessionId,
          title: buildTitleFromPrompt(titleSeed),
          messages: [userMessage],
          language,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          projectId: activeProjectId,
        };
        targetSessionId = newSessionId;
        nextMessages = [userMessage];
        setSessions((prev) => [newSession, ...prev]);
        setActiveSessionId(newSessionId);
      } else {
        const current = sessions.find((s) => s.id === targetSessionId)!;
        const isFirstMessage = current.messages.length === 0;
        targetProjectId = current.projectId ?? activeProjectId;
        nextMessages = [...current.messages, userMessage];
        setSessions((prev) =>
          prev.map((s) =>
            s.id === targetSessionId
              ? {
                  ...s,
                  title: isFirstMessage ? buildTitleFromPrompt(titleSeed) : s.title,
                  language,
                  messages: nextMessages,
                  updatedAt: Date.now(),
                }
              : s
          )
        );
      }

      setActiveView('chat');
      void runAssistantCompletion(targetSessionId, nextMessages, language, {
        projectId: targetProjectId,
      });
    },
    [activeProjectId, activeSessionId, chatMode, language, runAssistantCompletion, sessions]
  );

  const handleSaveEditedImage = useCallback(
    (edited: MediaAttachment, captionNote?: string) => {
      const assistantMessage: ChatMessage = {
        id: createId(),
        role: 'assistant',
        content:
          language === 'sw'
            ? captionNote
              ? `Picha yako imehaririwa (maandishi: "${captionNote}"). Bonyeza **Pakua** ili kuihifadhi kwenye kifaa chako.`
              : 'Picha yako imehaririwa kikamilifu. Bonyeza **Pakua** ili kuihifadhi kwenye kifaa chako.'
            : captionNote
            ? `Your edited photo is ready (caption: "${captionNote}"). Click **Download** to save it to your device.`
            : 'Your edited photo is ready. Click **Download** to save it to your device.',
        createdAt: Date.now(),
        language,
        attachments: [edited],
      };

      if (!activeSessionId || !sessions.some((s) => s.id === activeSessionId)) {
        const newSessionId = createId();
        setSessions((prev) => [
          {
            id: newSessionId,
            title: buildTitleFromPrompt(edited.name),
            messages: [assistantMessage],
            language,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          },
          ...prev,
        ]);
        setActiveSessionId(newSessionId);
      } else {
        setSessions((prev) =>
          prev.map((s) =>
            s.id === activeSessionId
              ? { ...s, messages: [...s.messages, assistantMessage], updatedAt: Date.now() }
              : s
          )
        );
      }
      setActiveView('chat');
    },
    [activeSessionId, language, sessions]
  );

  const ensureSessionForMessages = useCallback(
    (titleSeed: string, initialMessages: ChatMessage[]): string => {
      if (tempSessionRef.current) {
        const currentTemp = tempSessionRef.current;
        const isFirst = currentTemp.messages.length === 0;
        setTempSession({
          ...currentTemp,
          title: isFirst ? buildTitleFromPrompt(titleSeed) : currentTemp.title,
          language,
          messages: [...currentTemp.messages, ...initialMessages],
          updatedAt: Date.now(),
        });
        return currentTemp.id;
      }
      if (activeSessionId && sessions.some((s) => s.id === activeSessionId)) {
        const current = sessions.find((s) => s.id === activeSessionId)!;
        const isFirst = current.messages.length === 0;
        setSessions((prev) =>
          prev.map((s) =>
            s.id === activeSessionId
              ? {
                  ...s,
                  title: isFirst ? buildTitleFromPrompt(titleSeed) : s.title,
                  language,
                  messages: [...s.messages, ...initialMessages],
                  updatedAt: Date.now(),
                }
              : s
          )
        );
        return activeSessionId;
      }
      const newSessionId = createId();
      setSessions((prev) => [
        {
          id: newSessionId,
          title: buildTitleFromPrompt(titleSeed),
          messages: initialMessages,
          language,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          projectId: activeProjectId,
        },
        ...prev,
      ]);
      setActiveSessionId(newSessionId);
      return newSessionId;
    },
    [activeProjectId, activeSessionId, language, sessions]
  );

  const handleGenerateImageInChat = useCallback(
    async (
      promptText: string,
      style: ImageGenStyle = 'realistic',
      aspectRatio: ImageGenAspectRatio = '1:1'
    ) => {
      const cleaned = promptText.trim();
      if (cleaned.length < 3) return;
      const isSw = language === 'sw';

      const styleLabelMap: Record<ImageGenStyle, { en: string; sw: string }> = {
        realistic: { en: 'Realistic Photography', sw: 'Picha Halisi (DSLR)' },
        cartoon: { en: 'Cartoon', sw: 'Katuni' },
        anime: { en: 'Anime', sw: 'Anime' },
        '3d': { en: '3D Render', sw: '3D Render' },
        illustration: { en: 'Digital Illustration', sw: 'Mchoro wa Kidijitali' },
        logo: { en: 'Logo', sw: 'Logo' },
        poster: { en: 'Poster', sw: 'Poster' },
        icon: { en: 'Icon', sw: 'Ikoni' },
        abstract: { en: 'Abstract', sw: 'Sanaa' },
        infographic: { en: 'Diagram', sw: 'Mchoro-Maelezo' },
      };

      const userMsg: ChatMessage = {
        id: createId(),
        role: 'user',
        content: cleaned,
        createdAt: Date.now(),
        language,
        imageMeta: { mode: 'generate', prompt: cleaned, style, aspectRatio },
      };

      // Honestly gate DSLR photorealistic generation when paid API key is declined
      if (style === 'realistic') {
        const honestMsg: ChatMessage = {
          id: createId(),
          role: 'assistant',
          isError: true,
          content: isSw
            ? '**Picha Halisi (DSLR Photography)** zinahitaji huduma ya AI ya kulipia ambayo imezimwa kwa sasa. Hakuna picha ya katuni iliyowekwa badala yake na hakuna credit iliyokatwa.\n\nChagua moja ya mitindo hii **4 ya bure (bila maandishi ndani ya picha)** ili nitengeneze sasa hivi:'
            : '**Realistic Photography (DSLR)** requires a paid cloud AI image service, which is currently disabled. No fake cartoon was substituted and no credit was deducted.\n\nPick one of these **4 free text-free styles** to generate right now:',
          createdAt: Date.now(),
          language,
          imageMeta: {
            mode: 'generate',
            prompt: cleaned,
            style: 'realistic',
            aspectRatio,
            requiresPaidKey: true,
          },
        };
        ensureSessionForMessages(cleaned, [userMsg, honestMsg]);
        setActiveView('chat');
        setErrorMessage(null);
        return;
      }

      const assistantMsgId = createId();
      const progressMsg: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
        language,
        imageProgress: {
          mode: 'generate',
          label: isSw
            ? `Inatengeneza ${styleLabelMap[style].sw} bila maandishi...`
            : `Generating ${styleLabelMap[style].en} (no text)...`,
        },
      };

      const targetSessionId = ensureSessionForMessages(cleaned, [userMsg, progressMsg]);
      setActiveView('chat');
      setErrorMessage(null);

      const patchAssistant = (patch: Partial<ChatMessage>) => {
        mutateSession(targetSessionId, (s) => ({
          ...s,
          messages: s.messages.map((m) =>
            m.id === assistantMsgId ? { ...m, ...patch, imageProgress: undefined } : m
          ),
          updatedAt: Date.now(),
        }));
      };

      if (!authUser || !authToken) {
        patchAssistant({
          isError: true,
          content: isSw
            ? 'Tafadhali ingia kwenye akaunti yako kwanza ili utumie kikomo chako cha bure cha kutengeneza picha 3 kwa siku. Hakuna picha iliyotengenezwa.'
            : 'Please sign in first to use your 3 free daily graphic generations. No image was generated.',
          imageMeta: {
            mode: 'generate',
            prompt: cleaned,
            style,
            aspectRatio,
            requiresAuth: true,
          },
        });
        return;
      }

      try {
        const res = await fetch('/api/images/generate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ prompt: cleaned, style, aspectRatio, language }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          code?: string;
          error?: string;
          title?: string;
          svg?: string;
          width?: number;
          height?: number;
          aspectRatio?: ImageGenAspectRatio;
          wallet?: CreditWallet;
        };

        if (data.wallet) setWallet(data.wallet);

        if (res.status === 401) {
          patchAssistant({
            isError: true,
            content:
              data.error ||
              (isSw
                ? 'Kikao chako kimeisha. Tafadhali ingia tena ili kutengeneza picha.'
                : 'Your session expired. Please sign in again to generate images.'),
            imageMeta: {
              mode: 'generate',
              prompt: cleaned,
              style,
              aspectRatio,
              requiresAuth: true,
            },
          });
          return;
        }

        if (res.status === 403 && data.code === 'PHOTOREALISTIC_PAID_REQUIRED') {
          patchAssistant({
            isError: true,
            content: isSw
              ? '**Picha Halisi (DSLR)** zinahitaji ufunguo wa kulipia ambao haujawashwa. Hakuna credit iliyokatwa. Chagua mtindo wa bure (bila maandishi):'
              : '**Realistic Photography (DSLR)** requires a paid API key, which is currently disabled. No credit was deducted. Choose a free text-free style:',
            imageMeta: {
              mode: 'generate',
              prompt: cleaned,
              style: 'realistic',
              aspectRatio,
              requiresPaidKey: true,
            },
          });
          return;
        }

        if (res.status === 402 || data.code === 'NO_CREDITS') {
          patchAssistant({
            isError: true,
            content:
              data.error ||
              (isSw
                ? 'Kikomo cha bure cha leo kimefikiwa. Chagua kifurushi cha credits kuendelea.'
                : 'Daily free quota reached. Choose a credit bundle to continue.'),
            imageMeta: {
              mode: 'generate',
              prompt: cleaned,
              style,
              aspectRatio,
              requiresCredits: true,
            },
          });
          return;
        }

        if (!res.ok || !data.svg) {
          throw new Error(
            data.error ||
              (isSw
                ? 'Imeshindwa kutengeneza picha wakati huu. Hakuna credit iliyokatwa.'
                : 'Failed to generate the graphic. No credit was deducted.')
          );
        }

        mutateSession(targetSessionId, (s) => ({
          ...s,
          messages: s.messages.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  imageProgress: {
                    mode: 'generate',
                    label: isSw ? 'Inaandaa faili ya PNG...' : 'Preparing downloadable PNG...',
                  },
                }
              : m
          ),
        }));

        const w = data.width || 1024;
        const h = data.height || 1024;
        const raster = await rasterizeSvgToPng(data.svg, w, h);
        const svgUrl = svgToDataUrl(data.svg);
        const title = data.title || buildTitleFromPrompt(cleaned);
        const safeName =
          title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'alphanova-art';

        const attachment: MediaAttachment = {
          id: `gen_${Date.now()}`,
          kind: 'image',
          name: `${safeName}.png`,
          mimeType: 'image/png',
          sizeBytes: raster.sizeBytes,
          url: raster.pngUrl,
          svgUrl,
          base64Data: raster.base64Data,
        };

        const activeStyleLabel = isSw ? styleLabelMap[style].sw : styleLabelMap[style].en;
        patchAssistant({
          isError: false,
          content: isSw
            ? `**${title}** · ${activeStyleLabel} (${aspectRatio})\n\nPicha imetengenezwa bure **bila maandishi ndani ya picha**. Bonyeza **Pakua PNG** au **SVG** kuihifadhi.`
            : `**${title}** · ${activeStyleLabel} (${aspectRatio})\n\nCreated for free with **no text inside the artwork**. Use **PNG** or **SVG** to download.`,
          attachments: [attachment],
          imageMeta: {
            mode: 'generate',
            prompt: cleaned,
            style,
            aspectRatio: data.aspectRatio || aspectRatio,
          },
        });
      } catch (err) {
        patchAssistant({
          isError: true,
          content:
            err instanceof Error && err.message
              ? err.message
              : isSw
              ? 'Hitilafu imetokea wakati wa kutengeneza picha. Hakuna picha iliyotengenezwa.'
              : 'An error occurred while generating the image. No image was created.',
          imageMeta: {
            mode: 'generate',
            prompt: cleaned,
            style,
            aspectRatio,
          },
        });
      }
    },
    [authToken, authUser, ensureSessionForMessages, language, mutateSession]
  );

  const handleRequestVideoInChat = useCallback(
    (promptText: string, sourceAttachment: MediaAttachment | null) => {
      const cleaned = promptText.trim();
      if (!cleaned) return;
      const isSw = language === 'sw';

      const userMsg: ChatMessage = {
        id: createId(),
        role: 'user',
        content: cleaned,
        createdAt: Date.now(),
        language,
        ...(sourceAttachment ? { attachments: [sourceAttachment] } : {}),
        videoMeta: {
          mode: 'video',
          prompt: cleaned,
          sourceAttachment: sourceAttachment ?? undefined,
        },
      };

      const honestVideoMsg: ChatMessage = {
        id: createId(),
        role: 'assistant',
        isError: true,
        content: isSw
          ? sourceAttachment
            ? '**Video ya AI (generative video)** inahitaji huduma ya AI ya kulipia ambayo imezimwa kwa sasa. Siwezi kutengeneza video bandia.\n\nBadala yake, unaweza kutengeneza **Motion Clip ya bure (WebM, sekunde 5, bila maandishi)** kutoka kwenye picha hii — au niandike script ya video.'
            : '**Video ya AI (generative video)** inahitaji huduma ya AI ya kulipia ambayo imezimwa kwa sasa. Siwezi kutengeneza video bandia.\n\nPakia picha ili nitengeneze **Motion Clip ya bure (WebM, bila maandishi)** au bonyeza **Andika Script ya Video**.'
          : sourceAttachment
          ? '**Generative AI video** requires a paid cloud AI video service, which is currently disabled. I will not fake an AI video.\n\nInstead, you can build a **free silent Motion Clip (WebM, 5s, zero text)** directly from your photo — or ask me to write a video script.'
          : '**Generative AI video** requires a paid cloud AI video service, which is currently disabled. I will not fake an AI video.\n\nUpload or generate an image to create a **free silent Motion Clip (WebM, zero text)**, or tap **Write Video Script**.',
        createdAt: Date.now(),
        language,
        videoMeta: {
          mode: 'video',
          prompt: cleaned,
          requiresPaidKey: true,
          sourceAttachment: sourceAttachment ?? undefined,
        },
      };

      ensureSessionForMessages(cleaned, [userMsg, honestVideoMsg]);
      setActiveView('chat');
      setErrorMessage(null);
    },
    [ensureSessionForMessages, language]
  );

  const handleCreateMotionVideoInChat = useCallback(
    async (sourceAttachment: MediaAttachment, promptText: string) => {
      if (!sourceAttachment.url) return;
      const isSw = language === 'sw';
      const cleaned = promptText.trim() || sourceAttachment.name;

      const assistantMsgId = createId();
      const progressMsg: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
        language,
        imageProgress: {
          mode: 'edit',
          label: isSw
            ? 'Inatengeneza Motion Clip ya WebM (bila maandishi)...'
            : 'Building silent WebM motion clip (no text)...',
        },
      };

      const targetSessionId = ensureSessionForMessages(cleaned, [progressMsg]);
      setActiveView('chat');
      setErrorMessage(null);

      const patchAssistant = (patch: Partial<ChatMessage>) => {
        mutateSession(targetSessionId, (s) => ({
          ...s,
          messages: s.messages.map((m) =>
            m.id === assistantMsgId ? { ...m, ...patch, imageProgress: undefined } : m
          ),
          updatedAt: Date.now(),
        }));
      };

      try {
        const result = await createMotionVideoFromImage(sourceAttachment.url, 5, 720);
        const base = sourceAttachment.name.replace(/\.[^.]+$/, '') || 'alphanova-motion';
        const videoAttachment: MediaAttachment = {
          id: `vid_${Date.now()}`,
          kind: 'video',
          name: `${base}-motion.webm`,
          mimeType: result.mimeType,
          sizeBytes: result.sizeBytes,
          url: result.videoUrl,
        };

        patchAssistant({
          isError: false,
          content: isSw
            ? `**Motion Clip (${result.durationSec}s · WebM · Bila maandishi)**\n\nImetengenezwa bure kwenye kivinjari chako kwa mwendo laini wa kamera (Ken Burns) kutoka kwenye picha yako. *Hii ni motion clip ya picha, si video ya AI.*`
            : `**Motion Clip (${result.durationSec}s · WebM · No text)**\n\nCreated for free in your browser with smooth Ken Burns pan & zoom from your photo. *This is a silent motion clip, not generative AI video.*`,
          attachments: [videoAttachment],
          videoMeta: {
            mode: 'video',
            prompt: cleaned,
            isMotionClip: true,
            sourceAttachment,
          },
        });
      } catch (err) {
        patchAssistant({
          isError: true,
          content:
            err instanceof Error && err.message
              ? err.message
              : isSw
              ? 'Kivinjari hiki hakijaweza kutengeneza WebM motion clip.'
              : 'This browser could not encode a WebM motion clip.',
          videoMeta: {
            mode: 'video',
            prompt: cleaned,
            requiresPaidKey: true,
            sourceAttachment,
          },
        });
      }
    },
    [ensureSessionForMessages, language, mutateSession]
  );

  const handleEditImageInChat = useCallback(
    async (sourceAttachment: MediaAttachment, instruction: string) => {
      const cleaned = instruction.trim();
      if (!cleaned || !sourceAttachment.url) return;
      const isSw = language === 'sw';

      const userMsg: ChatMessage = {
        id: createId(),
        role: 'user',
        content: cleaned,
        createdAt: Date.now(),
        language,
        attachments: [sourceAttachment],
        imageMeta: { mode: 'edit', prompt: cleaned, sourceAttachment },
      };
      const assistantMsgId = createId();
      const progressMsg: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
        language,
        imageProgress: {
          mode: 'edit',
          label: isSw
            ? 'Inaandaa marekebisho ya picha yako...'
            : 'Applying AI-guided edits to your image...',
        },
      };

      const targetSessionId = ensureSessionForMessages(cleaned, [userMsg, progressMsg]);
      setActiveView('chat');
      setErrorMessage(null);

      const patchAssistant = (patch: Partial<ChatMessage>) => {
        mutateSession(targetSessionId, (s) => ({
          ...s,
          messages: s.messages.map((m) =>
            m.id === assistantMsgId ? { ...m, ...patch, imageProgress: undefined } : m
          ),
          updatedAt: Date.now(),
        }));
      };

      try {
        const res = await fetch('/api/images/edit-recipe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ instruction: cleaned, language }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          recipe?: ImageEditRecipe;
          error?: string;
        };
        if (!res.ok || !data.recipe) {
          throw new Error(
            data.error ||
              (isSw
                ? 'Imeshindwa kutafsiri maelekezo ya kuhariri picha.'
                : 'Could not prepare the image edit instructions.')
          );
        }

        const edited = await applyEditRecipeToImage(sourceAttachment.url, data.recipe);
        const base = sourceAttachment.name.replace(/\.[^.]+$/, '') || 'alphanova-photo';
        const attachment: MediaAttachment = {
          id: `edit_${Date.now()}`,
          kind: 'image',
          name: `${base}-edited.png`,
          mimeType: 'image/png',
          sizeBytes: edited.sizeBytes,
          url: edited.pngUrl,
          base64Data: edited.base64Data,
          isEdited: true,
        };

        const noteSuffix = data.recipe.requiresPaidForPhotorealistic
          ? isSw
            ? '\n\n*Kumbuka: Mabadiliko halisi ya uso/nguo/mandhari (photorealistic AI) yanahitaji huduma ya AI ya kulipia ambayo haijawashwa.*'
            : '\n\n*Note: Photorealistic face, outfit, or scene replacement requires a paid cloud AI image service, which is currently disabled.*'
          : '';

        patchAssistant({
          isError: false,
          content: `${data.recipe.explanation} (${edited.width}×${edited.height}px)${noteSuffix}`,
          attachments: [attachment],
          imageMeta: {
            mode: 'edit',
            prompt: cleaned,
            sourceAttachment,
            paidNotice: Boolean(data.recipe.requiresPaidForPhotorealistic),
          },
        });
      } catch (err) {
        patchAssistant({
          isError: true,
          content:
            err instanceof Error && err.message
              ? err.message
              : isSw
              ? 'Imeshindwa kuhariri picha. Tafadhali jaribu tena.'
              : 'Failed to edit the image. Please try again.',
          imageMeta: {
            mode: 'edit',
            prompt: cleaned,
            sourceAttachment,
          },
        });
      }
    },
    [ensureSessionForMessages, language, mutateSession]
  );

  editImageInChatRef.current = handleEditImageInChat;
  generateImageInChatRef.current = handleGenerateImageInChat;
  requestVideoInChatRef.current = handleRequestVideoInChat;

  const handleStartFromWelcome = useCallback(
    (initialPrompt?: string) => {
      stopStreaming();
      setErrorMessage(null);

      if (initialPrompt && initialPrompt.trim()) {
        const cleaned = initialPrompt.trim();
        const newSessionId = createId();
        const userMessage: ChatMessage = {
          id: createId(),
          role: 'user',
          content: cleaned,
          createdAt: Date.now(),
          language,
        };
        const newSession: ChatSession = {
          id: newSessionId,
          title: buildTitleFromPrompt(cleaned),
          messages: [userMessage],
          language,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        setSessions((prev) => [newSession, ...prev]);
        setActiveSessionId(newSessionId);
        setActiveView('chat');
        void runAssistantCompletion(newSessionId, [userMessage], language);
        return;
      }

      if (activeSession) {
        setActiveView('chat');
      } else {
        handleNewChat();
      }
    },
    [activeSession, handleNewChat, language, runAssistantCompletion, stopStreaming]
  );

  const handleRegenerate = useCallback(() => {
    if (!activeSession || isStreaming) return;
    const msgs = [...activeSession.messages];
    if (msgs.length === 0) return;

    const trimmed =
      msgs[msgs.length - 1].role === 'assistant' ? msgs.slice(0, -1) : msgs;
    if (trimmed.length === 0) return;

    mutateSession(activeSession.id, (s) => ({
      ...s,
      messages: trimmed,
      updatedAt: Date.now(),
    }));
    void runAssistantCompletion(activeSession.id, trimmed, language, {
      isTemporary: activeSession.isTemporary,
      projectId: activeSession.projectId,
    });
  }, [activeSession, isStreaming, language, mutateSession, runAssistantCompletion]);

  const handleSelectSession = useCallback(
    (sessionId: string) => {
      stopStreaming();
      setErrorMessage(null);
      setTempSession(null);
      setActiveSessionId(sessionId);
      setActiveView('chat');
    },
    [stopStreaming]
  );

  const handleRenameSession = useCallback((sessionId: string, newTitle: string) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === sessionId ? { ...s, title: newTitle } : s))
    );
  }, []);

  const handleArchiveSession = useCallback((sessionId: string, archived: boolean) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === sessionId ? { ...s, archived } : s))
    );
  }, []);

  const handlePinSession = useCallback((sessionId: string, pinned: boolean) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === sessionId ? { ...s, pinned } : s))
    );
  }, []);

  const handleCreateProject = useCallback((name: string, instructions?: string) => {
    const cleaned = name.trim();
    if (!cleaned) return;
    const now = Date.now();
    const project: ChatProject = {
      id: createId(),
      name: cleaned.slice(0, 60),
      instructions: instructions?.trim().slice(0, 1200) || undefined,
      createdAt: now,
      updatedAt: now,
    };
    setProjects((prev) => [project, ...prev]);
    setActiveProjectId(project.id);
    setTempSession(null);
  }, []);

  const handleDeleteProject = useCallback((projectId: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
    setSessions((prev) =>
      prev.map((s) => (s.projectId === projectId ? { ...s, projectId: null } : s))
    );
    setActiveProjectId((curr) => (curr === projectId ? null : curr));
  }, []);

  const handleSelectProject = useCallback((projectId: string | null) => {
    setActiveProjectId(projectId);
    setTempSession(null);
  }, []);

  const handleAddMemory = useCallback((content: string) => {
    const cleaned = content.trim().slice(0, 320);
    if (!cleaned) return;
    setMemories((prev) => {
      if (prev.some((m) => m.content.toLowerCase() === cleaned.toLowerCase())) return prev;
      return [{ id: createId(), content: cleaned, createdAt: Date.now() }, ...prev].slice(0, 40);
    });
  }, []);

  const handleDeleteMemory = useCallback((id: string) => {
    setMemories((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const handleClearMemories = useCallback(() => {
    setMemories([]);
  }, []);

  const handleMessageFeedback = useCallback(
    (messageId: string, value: 'up' | 'down' | null) => {
      if (!activeSession) return;
      mutateSession(activeSession.id, (s) => ({
        ...s,
        messages: s.messages.map((m) => (m.id === messageId ? { ...m, feedback: value } : m)),
      }));
    },
    [activeSession, mutateSession]
  );

  const handleBranchFromMessage = useCallback(
    (messageId: string) => {
      if (!activeSession || activeSession.isTemporary) return;
      const idx = activeSession.messages.findIndex((m) => m.id === messageId);
      if (idx === -1) return;
      const branchedMsgs = activeSession.messages.slice(0, idx + 1).map((m) => ({
        ...m,
        id: createId(),
      }));
      const newSession: ChatSession = {
        id: createId(),
        title: `${activeSession.title} (${language === 'sw' ? 'Tawi' : 'Branch'})`,
        messages: branchedMsgs,
        language,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        projectId: activeSession.projectId ?? null,
      };
      setSessions((prev) => [newSession, ...prev]);
      setActiveSessionId(newSession.id);
      setActiveView('chat');
    },
    [activeSession, language]
  );

  const handleExportChat = useCallback(() => {
    if (!activeSession || activeSession.messages.length === 0) return;
    const lines: string[] = [
      `# ${activeSession.title}`,
      '',
      `Exported from ALPHANOVA AI · ${new Date().toLocaleString()}`,
      '',
      '---',
      '',
    ];
    for (const m of activeSession.messages) {
      const speaker = m.role === 'user' ? 'User' : 'ALPHANOVA AI';
      lines.push(`## ${speaker}`);
      lines.push('');
      lines.push(m.content || '');
      if (m.sources && m.sources.length > 0) {
        lines.push('');
        lines.push('**Sources:**');
        for (const s of m.sources) {
          lines.push(`- [${s.title || s.url}](${s.url})`);
        }
      }
      lines.push('');
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName =
      activeSession.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'alphanova-chat';
    a.href = url;
    a.download = `${safeName}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [activeSession]);

  const handleOpenCanvas = useCallback((doc: CanvasDocument) => {
    setCanvasDoc(doc);
    setCanvasOpen(true);
  }, []);

  const handleEditMessage = useCallback(
    (messageId: string, newContent: string) => {
      if (!activeSession || isStreaming) return;
      const targetIndex = activeSession.messages.findIndex((m) => m.id === messageId);
      if (targetIndex === -1) return;
      const target = activeSession.messages[targetIndex];
      if (target.role !== 'user') return;

      const updatedMsg: ChatMessage = {
        ...target,
        content: newContent,
        createdAt: Date.now(),
      };
      const truncated = [...activeSession.messages.slice(0, targetIndex), updatedMsg];
      mutateSession(activeSession.id, (s) => ({
        ...s,
        title: targetIndex === 0 ? buildTitleFromPrompt(newContent) : s.title,
        messages: truncated,
        updatedAt: Date.now(),
      }));
      void runAssistantCompletion(activeSession.id, truncated, language, {
        isTemporary: activeSession.isTemporary,
        projectId: activeSession.projectId,
      });
    },
    [activeSession, isStreaming, language, mutateSession, runAssistantCompletion]
  );

  const handleClearActiveChat = useCallback(() => {
    if (!activeSession) return;
    stopStreaming();
    setErrorMessage(null);
    mutateSession(activeSession.id, (s) => ({
      ...s,
      title: s.isTemporary
        ? language === 'sw'
          ? 'Mazungumzo ya Muda'
          : 'Temporary Chat'
        : TRANSLATIONS[language].chat.untitledChat,
      messages: [],
      updatedAt: Date.now(),
    }));
  }, [activeSession, language, mutateSession, stopStreaming]);

  const handleDeleteSession = useCallback(
    (sessionId: string) => {
      if (sessionId === activeSessionId) {
        stopStreaming();
        setErrorMessage(null);
      }
      setSessions((prev) => {
        const remaining = prev.filter((s) => s.id !== sessionId);
        if (sessionId === activeSessionId) {
          setActiveSessionId(remaining[0]?.id ?? null);
        }
        return remaining;
      });
    },
    [activeSessionId, stopStreaming]
  );

  const handleClearAll = useCallback(() => {
    stopStreaming();
    setErrorMessage(null);
    setSessions([]);
    setActiveSessionId(null);
  }, [stopStreaming]);

  const handleLanguageChange = useCallback((nextLang: Language) => {
    setLanguage(nextLang);
    setErrorMessage(null);
  }, []);

  const handleSelectAvatarGender = useCallback((gender: AvatarGender) => {
    setAvatarPrefs((prev) => ({ ...prev, gender }));
  }, []);

  const handleToggleAvatarVisible = useCallback((visible: boolean) => {
    setAvatarPrefs((prev) => ({ ...prev, visible }));
  }, []);

  const handleUpdatePrefs = useCallback((patch: Partial<UserPreferences>) => {
    setUserPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleChangeThemeMode = useCallback((themeMode: ThemeMode) => {
    setUserPrefs((prev) => ({ ...prev, themeMode }));
  }, []);

  const handleAuthSuccess = useCallback((user: AuthUser, token: string) => {
    authProviderRef.current = user.authProvider ?? null;
    setAuthUser(user);
    setAuthToken(token);
    setAuthModalOpen(false);
    if (user.isFounder) {
      setActiveView('founder');
    }
  }, []);

  const handleProfileUpdated = useCallback((user: AuthUser) => {
    setAuthUser(user);
    setLanguage(user.preferredLanguage);
  }, []);

  const handleSignOut = useCallback(() => {
    authProviderRef.current = null;
    if (auth.currentUser) {
      void signOutFirebase().catch(() => {});
    }
    setAuthUser(null);
    setAuthToken(null);
    setWallet(null);
    setAuthModalOpen(false);
    if (activeView === 'founder') {
      setActiveView('chat');
    }
  }, [activeView]);

  const openBuyCredits = useCallback((reason?: string) => {
    setBuyCreditsReason(reason ?? null);
    setBuyCreditsOpen(true);
  }, []);

  const handleSaveVoiceTranscript = useCallback(
    (entries: VoiceTranscriptEntry[]) => {
      if (entries.length === 0) return;
      const converted: ChatMessage[] = entries.map((entry) => ({
        id: createId(),
        role: entry.role,
        content: entry.text,
        createdAt: entry.createdAt,
        language,
      }));

      const firstUserLine = entries.find((e) => e.role === 'user')?.text;
      const title = firstUserLine
        ? buildTitleFromPrompt(firstUserLine)
        : language === 'sw'
        ? 'Mazungumzo ya Sauti'
        : 'Voice Conversation';

      if (activeSessionId && sessions.some((s) => s.id === activeSessionId)) {
        setSessions((prev) =>
          prev.map((s) =>
            s.id === activeSessionId
              ? {
                  ...s,
                  title: s.messages.length === 0 ? title : s.title,
                  messages: [...s.messages, ...converted],
                  updatedAt: Date.now(),
                }
              : s
          )
        );
      } else {
        const newSession: ChatSession = {
          id: createId(),
          title,
          messages: converted,
          language,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        setSessions((prev) => [newSession, ...prev]);
        setActiveSessionId(newSession.id);
      }
      setActiveView('chat');
    },
    [activeSessionId, language, sessions]
  );

  return (
    <div className="h-[100dvh] flex flex-col an-canvas overflow-hidden transition-colors">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <Header
        activeView={activeView}
        language={language}
        authUser={authUser}
        authToken={authToken}
        isPremium={Boolean(subscription?.plan === 'premium' && subscription.isActive)}
        menuOpen={isDesktopViewport ? desktopSidebarOpen : mobileMenuOpen}
        onNavigate={(view) => {
          setActiveView(view);
          setMobileMenuOpen(false);
        }}
        onOpenAuth={() => setAuthModalOpen(true)}
        onToggleMenu={() => {
          if (isDesktopViewport) {
            setDesktopSidebarOpen((prev) => !prev);
          } else {
            setMobileMenuOpen((prev) => !prev);
          }
        }}
      />

      <OfflineIndicator language={language} />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {(desktopSidebarOpen || mobileMenuOpen) && (
          <Sidebar
            activeView={activeView}
            language={language}
            authUser={authUser}
            sessions={sessions}
            projects={projects}
            activeProjectId={activeProjectId}
            activeSessionId={tempSession ? null : activeSessionId}
            mobileOpen={mobileMenuOpen}
            desktopOpen={desktopSidebarOpen}
            effectiveTheme={effectiveTheme}
            onChangeThemeMode={handleChangeThemeMode}
            onCloseMobile={() => setMobileMenuOpen(false)}
            onNavigate={(view) => setActiveView(view)}
            onSelectSession={handleSelectSession}
            onSelectProject={handleSelectProject}
            onCreateProject={handleCreateProject}
            onDeleteProject={handleDeleteProject}
            onNewChat={handleNewChat}
            onStartTemporaryChat={handleStartTemporaryChat}
            onRenameSession={handleRenameSession}
            onDeleteSession={handleDeleteSession}
            onArchiveSession={handleArchiveSession}
            onPinSession={handlePinSession}
            onLanguageChange={handleLanguageChange}
            onOpenAuth={() => setAuthModalOpen(true)}
            onOpenShare={() => setShareModalOpen(true)}
            onOpenVoice={() => setLiveVoiceOpen(true)}
            onOpenMusic={() => setMusicOpen(true)}
            onOpenImageStudio={() => setImageStudioOpen(true)}
            onOpenCamera={() => setCameraModalOpen(true)}
            onOpenFullScreenAvatar={() => setFullScreenAvatarOpen(true)}
          />
        )}

        <main className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
          {activeView === 'welcome' && (
            <WelcomeView
              language={language}
              authUser={authUser}
              onLanguageChange={handleLanguageChange}
              onStartChat={handleStartFromWelcome}
              onNavigate={setActiveView}
              onOpenAuth={() => setAuthModalOpen(true)}
              onOpenShare={() => setShareModalOpen(true)}
              onOpenVoice={() => setLiveVoiceOpen(true)}
              onOpenMusic={() => setMusicOpen(true)}
              onOpenImageStudio={() => setImageStudioOpen(true)}
            />
          )}

          {activeView === 'chat' && (
            <ChatView
              language={language}
              authUser={authUser}
              authToken={authToken}
              wallet={wallet}
              session={activeSession}
              isStreaming={isStreaming}
              errorMessage={errorMessage}
              pendingCameraAttachment={pendingCameraAttachment}
              onConsumeCameraAttachment={() => setPendingCameraAttachment(null)}
              onLanguageChange={handleLanguageChange}
              onSendMessage={handleSendMessage}
              onEditMessage={handleEditMessage}
              onClearChat={handleClearActiveChat}
              onSaveEditedImage={handleSaveEditedImage}
              onGenerateImageInChat={handleGenerateImageInChat}
              onEditImageInChat={handleEditImageInChat}
              onCreateMotionVideo={handleCreateMotionVideoInChat}
              onWalletUpdated={setWallet}
              onOpenCredits={openBuyCredits}
              onStopStreaming={stopStreaming}
              onRegenerate={handleRegenerate}
              onDismissError={() => setErrorMessage(null)}
              onOpenAuth={() => setAuthModalOpen(true)}
              onOpenVoice={() => setLiveVoiceOpen(true)}
              onOpenMusic={() => setMusicOpen(true)}
              onOpenImageStudio={() => setImageStudioOpen(true)}
              onOpenCamera={() => setCameraModalOpen(true)}
              onNavigate={setActiveView}
              onNewChat={handleNewChat}
              userLocation={userLocation}
              onSetLocation={setUserLocation}
              avatarGender={avatarPrefs.gender}
              avatarVisible={avatarPrefs.visible}
              onSelectAvatarGender={handleSelectAvatarGender}
              onToggleAvatarVisible={handleToggleAvatarVisible}
              onOpenFullScreenAvatar={() => setFullScreenAvatarOpen(true)}
              chatMode={chatMode}
              onChangeChatMode={setChatMode}
              activeProjectName={activeProject?.name ?? null}
              onStartTemporaryChat={handleStartTemporaryChat}
              onExitTemporaryChat={handleExitTemporaryChat}
              onExportChat={handleExportChat}
              onOpenCanvas={handleOpenCanvas}
              onFeedback={handleMessageFeedback}
              onBranchFromMessage={handleBranchFromMessage}
              onSaveMemory={handleAddMemory}
            />
          )}

          {activeView === 'history' && (
            <HistoryView
              language={language}
              sessions={sessions}
              onLanguageChange={handleLanguageChange}
              onSelectSession={handleSelectSession}
              onNewChat={handleNewChat}
              onRenameSession={handleRenameSession}
              onDeleteSession={handleDeleteSession}
              onArchiveSession={handleArchiveSession}
              onClearAll={handleClearAll}
            />
          )}

          {activeView === 'capabilities' && (
            <CapabilitiesView
              language={language}
              onLanguageChange={handleLanguageChange}
              onStartChat={handleStartFromWelcome}
            />
          )}

          {activeView === 'founder' && (
            <FounderDashboardView
              language={language}
              authUser={authUser}
              authToken={authToken}
              onLanguageChange={handleLanguageChange}
              onBackToChat={() => setActiveView('chat')}
            />
          )}

          {activeView === 'privacy' && (
            <PrivacyPolicyView
              language={language}
              onLanguageChange={handleLanguageChange}
              onBack={() => setActiveView('chat')}
            />
          )}

          {activeView === 'image-studio' && (
            <ImageStudioView
              language={language}
              authUser={authUser}
              authToken={authToken}
              wallet={wallet}
              onLanguageChange={handleLanguageChange}
              onSaveToChat={handleSaveEditedImage}
              onOpenGraphicModal={() => setImageStudioOpen(true)}
              onOpenAuth={() => setAuthModalOpen(true)}
              onOpenCredits={openBuyCredits}
              onWalletUpdated={setWallet}
            />
          )}

          {activeView === 'social' && (
            <SocialMediaView
              language={language}
              authUser={authUser}
              authToken={authToken}
              onLanguageChange={handleLanguageChange}
              onOpenAuth={() => setAuthModalOpen(true)}
            />
          )}

          {activeView === 'agent' && (
            <AgentView
              language={language}
              authUser={authUser}
              authToken={authToken}
              onLanguageChange={handleLanguageChange}
              onNavigate={setActiveView}
              onOpenAuth={() => setAuthModalOpen(true)}
            />
          )}

          {activeView === 'location' && (
            <LocationView
              language={language}
              onLanguageChange={handleLanguageChange}
              onSetSessionLocation={setUserLocation}
              onSendToChat={(prompt) => handleSendMessage(prompt)}
            />
          )}

          {activeView === 'library' && (
            <LibraryView
              language={language}
              sessions={sessions}
              onBack={() => setActiveView('chat')}
              onOpenSession={handleSelectSession}
              onOpenImageStudio={() => setImageStudioOpen(true)}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              language={language}
              authUser={authUser}
              wallet={wallet}
              subscription={subscription}
              userLocation={userLocation}
              sessionCount={sessions.length}
              avatarGender={avatarPrefs.gender}
              avatarVisible={avatarPrefs.visible}
              userPrefs={userPrefs}
              memories={memories}
              onAddMemory={handleAddMemory}
              onDeleteMemory={handleDeleteMemory}
              onClearMemories={handleClearMemories}
              onUpdatePrefs={handleUpdatePrefs}
              onSelectAvatarGender={handleSelectAvatarGender}
              onToggleAvatarVisible={handleToggleAvatarVisible}
              onLanguageChange={handleLanguageChange}
              onOpenAuth={() => setAuthModalOpen(true)}
              onOpenCredits={() => openBuyCredits()}
              onOpenSubscription={() => {
                setSubscriptionReason(null);
                setSubscriptionOpen(true);
              }}
              onOpenVoice={() => setLiveVoiceOpen(true)}
              onOpenMusic={() => setMusicOpen(true)}
              onClearLocation={() => setUserLocation(null)}
              onClearAllHistory={handleClearAll}
              onNavigate={setActiveView}
            />
          )}

          {activeView === 'about' && (
            <AboutView language={language} onNavigate={setActiveView} />
          )}

          {activeView === 'referrals' && (
            <ReferralsView
              language={language}
              authUser={authUser}
              authToken={authToken}
              initialReferralCode={(() => {
                try {
                  return new URLSearchParams(window.location.search).get('ref');
                } catch {
                  return null;
                }
              })()}
              onOpenAuth={() => setAuthModalOpen(true)}
            />
          )}

          {activeView === 'support' && (
            <SupportView
              language={language}
              authUser={authUser}
              authToken={authToken}
            />
          )}
        </main>

        <CanvasPanel
          open={canvasOpen && Boolean(canvasDoc)}
          document={canvasDoc}
          language={language}
          onClose={() => setCanvasOpen(false)}
          onChangeContent={(next) =>
            setCanvasDoc((prev) => (prev ? { ...prev, content: next } : prev))
          }
        />
      </div>

      <AuthModal
        open={authModalOpen}
        language={language}
        authUser={authUser}
        authToken={authToken}
        subscription={subscription}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
        onProfileUpdated={handleProfileUpdated}
        onSignOut={handleSignOut}
        onOpenFounderDashboard={() => setActiveView('founder')}
        onOpenSubscription={() => {
          setSubscriptionReason(null);
          setSubscriptionOpen(true);
        }}
      />

      <ShareLinkModal
        open={shareModalOpen}
        language={language}
        onClose={() => setShareModalOpen(false)}
      />

      <LiveVoiceModal
        open={liveVoiceOpen}
        language={language}
        authToken={authUser?.isFounder && authUser.authProvider === 'local' ? authToken : null}
        autoStart
        avatarGender={avatarPrefs.gender}
        avatarVisible={avatarPrefs.visible}
        onSelectAvatarGender={handleSelectAvatarGender}
        onToggleAvatarVisible={handleToggleAvatarVisible}
        onOpenFullScreen={() => {
          setLiveVoiceOpen(false);
          setFullScreenAvatarOpen(true);
        }}
        conversationContext={
          activeSession && activeSession.messages.length > 0
            ? activeSession.messages
                .slice(-20)
                .map((m) => `${m.role === 'user' ? 'User' : 'ALPHANOVA AI'}: ${m.content.slice(0, 320)}`)
                .join('\n')
            : undefined
        }
        onLanguageChange={handleLanguageChange}
        onSaveTranscript={handleSaveVoiceTranscript}
        onClose={() => setLiveVoiceOpen(false)}
      />

      <BuyCreditsModal
        open={buyCreditsOpen}
        language={language}
        authUser={authUser}
        authToken={authToken}
        wallet={wallet}
        packages={creditPackages}
        paymentStatus={paymentStatus}
        reasonMessage={buyCreditsReason}
        onClose={() => {
          setBuyCreditsOpen(false);
          setBuyCreditsReason(null);
        }}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      <SubscriptionModal
        open={subscriptionOpen}
        language={language}
        authUser={authUser}
        authToken={authToken}
        subscription={subscription}
        paymentStatus={paymentStatus}
        reasonMessage={subscriptionReason}
        onClose={() => {
          setSubscriptionOpen(false);
          setSubscriptionReason(null);
        }}
        onOpenAuth={() => setAuthModalOpen(true)}
        onSubscriptionUpdated={setSubscription}
      />

      <MusicStudioModal
        open={musicOpen}
        language={language}
        onClose={() => setMusicOpen(false)}
        onSendLyricsToChat={(title, lyrics, genreLabel) => {
          const songMsg: ChatMessage = {
            id: createId(),
            role: 'assistant',
            content:
              language === 'sw'
                ? `🎵 **${title}** (${genreLabel})\n\n${lyrics}`
                : `🎵 **${title}** (${genreLabel})\n\n${lyrics}`,
            createdAt: Date.now(),
            language,
          };
          if (activeSessionId && sessions.some((s) => s.id === activeSessionId)) {
            setSessions((prev) =>
              prev.map((s) =>
                s.id === activeSessionId
                  ? {
                      ...s,
                      title: s.messages.length === 0 ? title : s.title,
                      messages: [...s.messages, songMsg],
                      updatedAt: Date.now(),
                    }
                  : s
              )
            );
          } else {
            const newId = createId();
            setSessions((prev) => [
              {
                id: newId,
                title,
                messages: [songMsg],
                language,
                createdAt: Date.now(),
                updatedAt: Date.now(),
              },
              ...prev,
            ]);
            setActiveSessionId(newId);
          }
          setActiveView('chat');
        }}
      />

      <ImageStudioModal
        open={imageStudioOpen}
        language={language}
        authUser={authUser}
        authToken={authToken}
        wallet={wallet}
        onClose={() => setImageStudioOpen(false)}
        onOpenAuth={() => setAuthModalOpen(true)}
        onOpenCredits={openBuyCredits}
        onWalletUpdated={setWallet}
        onSaveToChat={(attachment, title) => {
          const artMsg: ChatMessage = {
            id: createId(),
            role: 'assistant',
            content:
              language === 'sw'
                ? `🎨 **${title}**\n\nPicha ya vector imetengenezwa bure na ALPHANOVA AI. Bonyeza **Pakua** ili kuihifadhi kwenye simu au kompyuta yako.`
                : `🎨 **${title}**\n\nGraphic created for free with ALPHANOVA AI. Click **Download** to save it to your device.`,
            createdAt: Date.now(),
            language,
            attachments: [attachment],
          };
          if (activeSessionId && sessions.some((s) => s.id === activeSessionId)) {
            setSessions((prev) =>
              prev.map((s) =>
                s.id === activeSessionId
                  ? {
                      ...s,
                      title: s.messages.length === 0 ? title : s.title,
                      messages: [...s.messages, artMsg],
                      updatedAt: Date.now(),
                    }
                  : s
              )
            );
          } else {
            const newId = createId();
            setSessions((prev) => [
              {
                id: newId,
                title,
                messages: [artMsg],
                language,
                createdAt: Date.now(),
                updatedAt: Date.now(),
              },
              ...prev,
            ]);
            setActiveSessionId(newId);
          }
          setActiveView('chat');
        }}
      />

      <CameraCaptureModal
        open={cameraModalOpen}
        language={language}
        onClose={() => setCameraModalOpen(false)}
        onCapture={(attachment) => {
          setPendingCameraAttachment(attachment);
          setActiveView('chat');
        }}
      />

      <FullScreenAvatarView
        open={fullScreenAvatarOpen}
        language={language}
        authToken={authUser?.isFounder && authUser.authProvider === 'local' ? authToken : null}
        avatarGender={avatarPrefs.gender}
        conversationContext={
          activeSession && activeSession.messages.length > 0
            ? activeSession.messages
                .slice(-20)
                .map((m) => `${m.role === 'user' ? 'User' : 'ALPHANOVA AI'}: ${m.content.slice(0, 320)}`)
                .join('\n')
            : undefined
        }
        onSelectAvatarGender={handleSelectAvatarGender}
        onLanguageChange={handleLanguageChange}
        onSaveTranscript={handleSaveVoiceTranscript}
        onExit={() => setFullScreenAvatarOpen(false)}
      />
    </div>
  );
}
