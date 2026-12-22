export type Language = 'en' | 'sw';

export type ActiveView =
  | 'welcome'
  | 'chat'
  | 'image-studio'
  | 'library'
  | 'social'
  | 'agent'
  | 'location'
  | 'history'
  | 'capabilities'
  | 'settings'
  | 'about'
  | 'founder'
  | 'privacy'
  | 'referrals'
  | 'support';

export type ChatMode = 'fast' | 'reasoning' | 'search' | 'research' | 'canvas' | 'tutor';

export interface SourceCitation {
  url: string;
  title?: string;
}

export interface ChatProject {
  id: string;
  name: string;
  instructions?: string;
  createdAt: number;
  updatedAt: number;
}

export interface MemoryItem {
  id: string;
  content: string;
  createdAt: number;
}

export type MessageRole = 'user' | 'assistant';

export type MediaKind = 'image' | 'video' | 'file';

export interface MediaAttachment {
  id: string;
  kind: MediaKind;
  name: string;
  mimeType: string;
  sizeBytes: number;
  url?: string;
  svgUrl?: string;
  base64Data?: string;
  textContent?: string;
  isEdited?: boolean;
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  createdAt: number;
  language: Language;
  isError?: boolean;
  attachments?: MediaAttachment[];
  sources?: SourceCitation[];
  feedback?: 'up' | 'down' | null;
  chatMode?: ChatMode;
  imageProgress?: {
    mode: 'generate' | 'edit';
    label: string;
  };
  imageMeta?: {
    mode: 'generate' | 'edit';
    prompt: string;
    style?: string;
    aspectRatio?: string;
    sourceAttachment?: MediaAttachment;
    requiresAuth?: boolean;
    requiresCredits?: boolean;
    requiresPaidKey?: boolean;
    paidNotice?: boolean;
  };
  videoMeta?: {
    mode: 'video';
    prompt: string;
    requiresPaidKey?: boolean;
    isMotionClip?: boolean;
    sourceAttachment?: MediaAttachment;
  };
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  language: Language;
  createdAt: number;
  updatedAt: number;
  archived?: boolean;
  pinned?: boolean;
  projectId?: string | null;
  isTemporary?: boolean;
}

export interface StarterPrompt {
  id: string;
  category: string;
  title: string;
  prompt: string;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: 'founder' | 'user';
  roleTitle: string;
  status: 'active' | 'suspended';
  isFounder: boolean;
  preferredLanguage: Language;
  authProvider?: 'firebase' | 'local';
}

export interface FounderSetupStatus {
  envConfigured: boolean;
  claimed: boolean;
  readyForLogin: boolean;
  needsFirstRunClaim: boolean;
}

export interface CreditPackage {
  id: 'pack_5' | 'pack_12' | 'pack_35';
  priceTsh: number;
  credits: number;
  popular?: boolean;
}

export interface HaloPesaAccountSettings {
  enabled: boolean;
  accountPhone: string;
  accountName: string;
}

export interface PaymentProviderStatus {
  selcomConfigured: boolean;
  pesapalConfigured: boolean;
  halopesaApiConfigured?: boolean;
  halopesaEnabled?: boolean;
  halopesaAccount?: HaloPesaAccountSettings;
  automaticPaymentsEnabled: boolean;
  activeProvider: 'halopesa' | 'selcom' | 'pesapal' | null;
  statusLabel?: string;
}

export interface CreditWallet {
  accountKey: string;
  paidCredits: number;
  freeDailyLimit: number;
  freeUsedToday: number;
  freeRemainingToday: number;
  totalAvailable: number;
  dailyResetDate: string;
  ipDailyLimitReached: boolean;
  totalEditsSucceeded: number;
  recentTransactions: Array<{
    id: number;
    delta: number;
    source: string;
    note: string | null;
    createdAt: number;
  }>;
}

export type SubscriptionPlanId = 'free' | 'premium';
export type SubscriptionStatus = 'free' | 'pending' | 'active' | 'expired';
export type SubscriptionPaymentStatus =
  | 'pending_verification'
  | 'awaiting_provider'
  | 'verified'
  | 'rejected';

export interface SubscriptionPlanSpec {
  id: 'free' | 'premium_monthly';
  planKey: SubscriptionPlanId;
  name: string;
  priceTsh: number;
  durationDays: number;
  dailyMessagesLimit: number;
  dailyImagesLimit: number;
  imageEditingEnabled: boolean;
  premiumBadge: boolean;
}

export interface SubscriptionPaymentRecord {
  id: string;
  accountKey: string;
  planId: string;
  amountTsh: number;
  durationDays: number;
  phoneNumber: string;
  provider: string;
  transactionRef: string | null;
  status: SubscriptionPaymentStatus;
  verifiedBy: string | null;
  verifiedAt: number | null;
  notes: string | null;
  createdAt: number;
}

export interface SubscriptionSnapshot {
  accountKey: string;
  plan: SubscriptionPlanId;
  status: SubscriptionStatus;
  isActive: boolean;
  isFounder: boolean;
  hasPremiumBadge: boolean;
  priceTsh: number;
  startedAt: number | null;
  expiresAt: number | null;
  dailyResetDate: string;
  dailyMessagesLimit: number;
  dailyMessagesUsedToday: number;
  dailyMessagesRemaining: number;
  dailyImagesLimit: number;
  dailyImagesUsedToday: number;
  dailyImagesRemaining: number;
  imageEditingUnlocked: boolean;
  pendingPaymentId: string | null;
  paymentHistory: SubscriptionPaymentRecord[];
}

export interface ManagedUserRecord {
  id: string;
  email: string;
  fullName: string;
  role: string;
  status: 'active' | 'suspended';
  preferredLanguage: Language;
  createdAt: number;
  lastActiveAt: number;
  conversationCount: number;
}

export interface AppSettingsRecord {
  maintenanceMode: boolean;
  allowRegistrations: boolean;
  defaultLanguage: Language;
  aiModel: 'gemini-3.5-flash-lite' | 'gemini-4-hydrogen';
  maxHistoryTurns: number;
}

export interface FounderDashboardData {
  founder: {
    fullName: string;
    roleTitle: string;
    project: string;
    email: string;
  };
  overview: {
    totalUsers: number;
    activeUsers: number;
    activeLast24h: number;
    suspendedUsers: number;
    newRegistrations24h: number;
    newRegistrations7d: number;
    totalConversations: number;
    totalMessages: number;
  };
  analytics: {
    totalRequests: number;
    successRequests: number;
    errorRequests: number;
    abortedRequests: number;
    errorRatePercent: number;
    englishRequests: number;
    swahiliRequests: number;
    avgLatencyMs: number;
    p95LatencyMs: number;
    dailyUsage: Array<{
      day: string;
      total: number;
      english: number;
      swahili: number;
      errors: number;
    }>;
    recentEvents: Array<{
      id: number;
      language: Language;
      model: string;
      status: 'success' | 'error' | 'aborted';
      latencyMs: number;
      errorMessage: string | null;
      createdAt: number;
    }>;
  };
  system: {
    activeModel: string;
    geminiKeyConfigured: boolean;
    databaseConnected: boolean;
    databaseLatencyMs: number;
    databaseEngine: string;
    firebaseConfigured: boolean;
    firebaseProjectId?: string | null;
    firebaseDatabaseId?: string | null;
    founderVerificationMode: 'env_secret' | 'claimed_scrypt_hash';
    uptimeSeconds: number;
    nodeVersion: string;
    blockedPrivilegeAttempts: number;
    settings: AppSettingsRecord;
    recentSecurityEvents: Array<{
      id: number;
      eventType: string;
      actorEmail: string | null;
      detail: string | null;
      createdAt: number;
    }>;
  };
}

export interface UserLocation {
  source: 'gps' | 'manual';
  label: string;
  formattedAddress: string;
  neighborhood: string | null;
  district: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  postalCode: string | null;
  lat: number | null;
  lng: number | null;
  accuracyMeters: number | null;
  geocoder: 'google_maps' | 'nominatim' | 'manual';
  sharePreciseCoords: boolean;
  updatedAt: number;
}

export type NotificationType =
  | 'expiry'
  | 'payment'
  | 'feature'
  | 'account'
  | 'referral'
  | 'support';

export interface NotificationItem {
  id: string;
  accountKey: string;
  type: NotificationType;
  title: string;
  body: string;
  read: boolean;
  createdAt: number;
}

export interface ReferralRecord {
  id: string;
  referrerKey: string;
  referredKey: string;
  codeUsed: string;
  status: 'pending_review' | 'rewarded' | 'rejected';
  rewardCredits: number;
  rewardedBy: string | null;
  rewardedAt: number | null;
  createdAt: number;
}

export interface ReferralDashboardData {
  code: string;
  rewardCreditsPerReferral: number;
  stats: {
    totalInvited: number;
    rewardedCount: number;
    pendingCount: number;
    totalCreditsEarned: number;
  };
  appliedReferral: {
    codeUsed: string;
    status: string;
    createdAt: number;
  } | null;
  referrals: ReferralRecord[];
}

export type SupportCategory = 'support' | 'bug' | 'billing' | 'feature';
export type SupportStatus = 'open' | 'in_progress' | 'resolved';

export interface SupportTicketRecord {
  id: string;
  accountKey: string | null;
  userEmail: string;
  userName: string;
  category: SupportCategory;
  subject: string;
  message: string;
  status: SupportStatus;
  adminReply: string | null;
  repliedBy: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface BackupRecord {
  filename: string;
  sizeBytes: number;
  createdAt: number;
}

export interface PlatformAnalyticsWindow {
  newUsers: number;
  activeUsers: number;
  aiRequests: number;
  aiErrors: number;
  verifiedRevenueTsh: number;
  subscriptionRevenueTsh: number;
  creditRevenueTsh: number;
  verifiedPaymentsCount: number;
}

export interface PlatformAnalyticsData {
  subscribers: {
    totalUsers: number;
    freeCount: number;
    activePremiumCount: number;
    expiredPremiumCount: number;
    pendingPaymentsCount: number;
  };
  revenue: {
    totalVerifiedTsh: number;
    subscriptionRevenueTsh: number;
    creditRevenueTsh: number;
    pendingSubscriptionTsh: number;
    estimatedMrrTsh: number;
    currency: string;
  };
  windows: {
    daily: PlatformAnalyticsWindow;
    weekly: PlatformAnalyticsWindow;
    monthly: PlatformAnalyticsWindow;
  };
  usageComparisonToday: {
    date: string;
    freeMessagesToday: number;
    premiumMessagesToday: number;
    guestMessagesToday: number;
    freeImagesToday: number;
    premiumImagesToday: number;
  };
  apiCosts: {
    totalAiRequestsAll: number;
    totalAiRequests30d: number;
    totalImageEdits: number;
    estimatedCost30dUsd: number;
    isEstimate: boolean;
    note: string;
  };
  queues: {
    openTicketsCount: number;
    pendingReferralsCount: number;
    pendingPaymentsCount: number;
  };
}
