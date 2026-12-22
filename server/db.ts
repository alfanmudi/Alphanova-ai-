import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'alphanova.db');
export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    status TEXT NOT NULL DEFAULT 'active',
    preferred_language TEXT NOT NULL DEFAULT 'en',
    salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    last_active_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS founder_credential (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    email TEXT NOT NULL,
    salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    preferred_language TEXT NOT NULL DEFAULT 'en',
    claimed_at INTEGER NOT NULL,
    last_active_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    language TEXT NOT NULL DEFAULT 'en',
    message_count INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ai_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id TEXT,
    user_id TEXT,
    language TEXT NOT NULL,
    model TEXT NOT NULL,
    status TEXT NOT NULL,
    latency_ms INTEGER NOT NULL,
    error_message TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS security_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type TEXT NOT NULL,
    actor_email TEXT,
    detail TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS credit_wallets (
    account_key TEXT PRIMARY KEY,
    user_id TEXT,
    paid_credits INTEGER NOT NULL DEFAULT 0 CHECK (paid_credits >= 0),
    free_used_date TEXT,
    free_used_count INTEGER NOT NULL DEFAULT 0,
    total_edits_succeeded INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS credit_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_key TEXT NOT NULL,
    delta INTEGER NOT NULL,
    source TEXT NOT NULL,
    note TEXT,
    actor_email TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS free_daily_ip_claims (
    ip_key TEXT NOT NULL,
    claim_date TEXT NOT NULL,
    account_key TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (ip_key, claim_date, account_key)
  );

  CREATE TABLE IF NOT EXISTS payment_requests (
    id TEXT PRIMARY KEY,
    account_key TEXT NOT NULL,
    package_id TEXT NOT NULL,
    amount_tsh INTEGER NOT NULL,
    credits_count INTEGER NOT NULL,
    phone_number TEXT NOT NULL,
    provider TEXT NOT NULL DEFAULT 'pending_integration',
    status TEXT NOT NULL DEFAULT 'coming_soon',
    transaction_ref TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS social_connections (
    owner_id TEXT NOT NULL,
    platform TEXT NOT NULL,
    connected INTEGER NOT NULL DEFAULT 0,
    account_label TEXT,
    mode TEXT NOT NULL DEFAULT 'manual',
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (owner_id, platform)
  );

  CREATE TABLE IF NOT EXISTS social_posts (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL,
    platform TEXT NOT NULL,
    title TEXT NOT NULL,
    caption TEXT NOT NULL,
    hashtags TEXT NOT NULL DEFAULT '',
    media_note TEXT,
    scheduled_for TEXT,
    status TEXT NOT NULL DEFAULT 'draft',
    approved INTEGER NOT NULL DEFAULT 0,
    approved_at INTEGER,
    publish_note TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS whatsapp_inquiries (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    phone_number TEXT NOT NULL,
    message TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'general',
    status TEXT NOT NULL DEFAULT 'open',
    draft_reply TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS agent_runs (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL,
    goal TEXT NOT NULL,
    plan_json TEXT NOT NULL,
    results_json TEXT,
    status TEXT NOT NULL DEFAULT 'planned',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS subscriptions (
    account_key TEXT PRIMARY KEY,
    user_id TEXT,
    plan TEXT NOT NULL DEFAULT 'free',
    status TEXT NOT NULL DEFAULT 'free',
    started_at INTEGER,
    expires_at INTEGER,
    last_payment_id TEXT,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS daily_message_usage (
    usage_key TEXT NOT NULL,
    usage_date TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (usage_key, usage_date)
  );

  CREATE TABLE IF NOT EXISTS subscription_payments (
    id TEXT PRIMARY KEY,
    account_key TEXT NOT NULL,
    plan_id TEXT NOT NULL,
    amount_tsh INTEGER NOT NULL,
    duration_days INTEGER NOT NULL DEFAULT 30,
    phone_number TEXT NOT NULL,
    provider TEXT NOT NULL,
    transaction_ref TEXT,
    status TEXT NOT NULL,
    verified_by TEXT,
    verified_at INTEGER,
    notes TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS referral_codes (
    account_key TEXT PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS referrals (
    id TEXT PRIMARY KEY,
    referrer_key TEXT NOT NULL,
    referred_key TEXT UNIQUE NOT NULL,
    code_used TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_review',
    reward_credits INTEGER NOT NULL DEFAULT 2,
    rewarded_by TEXT,
    rewarded_at INTEGER,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS support_tickets (
    id TEXT PRIMARY KEY,
    account_key TEXT,
    user_email TEXT NOT NULL,
    user_name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'support',
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    admin_reply TEXT,
    replied_by TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    account_key TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'account',
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    dedupe_key TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_dedupe
    ON notifications(account_key, dedupe_key)
    WHERE dedupe_key IS NOT NULL;

  CREATE TABLE IF NOT EXISTS notification_reads (
    notification_id TEXT NOT NULL,
    account_key TEXT NOT NULL,
    read_at INTEGER NOT NULL,
    PRIMARY KEY (notification_id, account_key)
  );
`);

// Safe backward-compatible migration for existing SQLite databases
try {
  db.exec('ALTER TABLE payment_requests ADD COLUMN transaction_ref TEXT');
} catch {
  // Column already exists
}

const defaultSettings: Array<[string, string]> = [
  ['maintenance_mode', 'false'],
  ['allow_registrations', 'true'],
  ['default_language', 'en'],
  ['ai_model', 'gemini-3.5-flash-lite'],
  ['max_history_turns', '16'],
];

const insertDefaultSetting = db.prepare(
  'INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)'
);
const now = Date.now();
for (const [k, v] of defaultSettings) {
  insertDefaultSetting.run(k, v, now);
}

export interface AppSettings {
  maintenanceMode: boolean;
  allowRegistrations: boolean;
  defaultLanguage: 'en' | 'sw';
  aiModel: 'gemini-3.5-flash-lite' | 'gemini-4-hydrogen';
  maxHistoryTurns: number;
}

export function getAppSettings(): AppSettings {
  const rows = db
    .prepare('SELECT key, value FROM app_settings')
    .all() as Array<{ key: string; value: string }>;

  const map = new Map(rows.map((r) => [r.key, r.value]));
  const rawModel = map.get('ai_model');
  const rawTurns = Number(map.get('max_history_turns') ?? '32');

  return {
    maintenanceMode: map.get('maintenance_mode') === 'true',
    allowRegistrations: map.get('allow_registrations') !== 'false',
    defaultLanguage: map.get('default_language') === 'sw' ? 'sw' : 'en',
    aiModel: rawModel === 'gemini-4-hydrogen' ? 'gemini-4-hydrogen' : 'gemini-3.5-flash-lite',
    maxHistoryTurns: Number.isFinite(rawTurns) ? Math.min(32, Math.max(4, Math.floor(rawTurns))) : 32,
  };
}

export function updateAppSettings(patch: Partial<AppSettings>): AppSettings {
  const upsert = db.prepare(
    'INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
  );
  const ts = Date.now();

  if (typeof patch.maintenanceMode === 'boolean') {
    upsert.run('maintenance_mode', patch.maintenanceMode ? 'true' : 'false', ts);
  }
  if (typeof patch.allowRegistrations === 'boolean') {
    upsert.run('allow_registrations', patch.allowRegistrations ? 'true' : 'false', ts);
  }
  if (patch.defaultLanguage === 'en' || patch.defaultLanguage === 'sw') {
    upsert.run('default_language', patch.defaultLanguage, ts);
  }
  if (patch.aiModel === 'gemini-3.5-flash-lite' || patch.aiModel === 'gemini-4-hydrogen') {
    upsert.run('ai_model', patch.aiModel, ts);
  }
  if (typeof patch.maxHistoryTurns === 'number' && Number.isFinite(patch.maxHistoryTurns)) {
    const clamped = Math.min(32, Math.max(4, Math.floor(patch.maxHistoryTurns)));
    upsert.run('max_history_turns', String(clamped), ts);
  }

  return getAppSettings();
}

export interface HaloPesaAccountSettings {
  enabled: boolean;
  accountPhone: string;
  accountName: string;
}

export function getHaloPesaSettings(): HaloPesaAccountSettings {
  const rows = db
    .prepare(
      `SELECT key, value FROM app_settings
       WHERE key IN ('halopesa_enabled', 'halopesa_account_phone', 'halopesa_account_name')`
    )
    .all() as Array<{ key: string; value: string }>;

  const map = new Map(rows.map((r) => [r.key, r.value]));

  const accountPhone = (
    map.get('halopesa_account_phone') ??
    process.env.HALOPESA_ACCOUNT_PHONE ??
    ''
  ).trim();
  const accountName = (
    map.get('halopesa_account_name') ??
    process.env.HALOPESA_ACCOUNT_NAME ??
    ''
  ).trim();

  const rawEnabled = map.get('halopesa_enabled');
  const envEnabled = (process.env.HALOPESA_ENABLED ?? '').toLowerCase() === 'true';
  const enabledFlag = rawEnabled !== undefined ? rawEnabled === 'true' : envEnabled;

  // Only treat HaloPesa as ON when the Founder has entered a HaloPesa phone number
  const hasDestination = Boolean(accountPhone);

  return {
    enabled: enabledFlag && hasDestination,
    accountPhone,
    accountName,
  };
}

export function updateHaloPesaSettings(
  patch: Partial<HaloPesaAccountSettings>
): HaloPesaAccountSettings {
  const upsert = db.prepare(
    'INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
  );
  const ts = Date.now();

  // Remove any previously saved legacy lipa_namba setting
  db.prepare(`DELETE FROM app_settings WHERE key = 'halopesa_lipa_namba'`).run();

  if (typeof patch.accountPhone === 'string') {
    upsert.run('halopesa_account_phone', patch.accountPhone.trim().slice(0, 24), ts);
  }
  if (typeof patch.accountName === 'string') {
    upsert.run('halopesa_account_name', patch.accountName.trim().slice(0, 80), ts);
  }
  if (typeof patch.enabled === 'boolean') {
    upsert.run('halopesa_enabled', patch.enabled ? 'true' : 'false', ts);
  }

  return getHaloPesaSettings();
}

export function logSecurityEvent(
  eventType: string,
  actorEmail: string | null,
  detail: string
): void {
  db.prepare(
    'INSERT INTO security_events (event_type, actor_email, detail, created_at) VALUES (?, ?, ?, ?)'
  ).run(eventType, actorEmail, detail, Date.now());
}

export function recordConversationActivity(
  conversationId: string,
  userId: string | null,
  language: 'en' | 'sw',
  messageCount: number
): void {
  const ts = Date.now();
  db.prepare(
    `INSERT INTO conversations (id, user_id, language, message_count, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       user_id = COALESCE(conversations.user_id, excluded.user_id),
       language = excluded.language,
       message_count = MAX(conversations.message_count, excluded.message_count),
       updated_at = excluded.updated_at`
  ).run(conversationId, userId, language, messageCount, ts, ts);
}

export function recordAiEvent(params: {
  conversationId: string | null;
  userId: string | null;
  language: 'en' | 'sw';
  model: string;
  status: 'success' | 'error' | 'aborted';
  latencyMs: number;
  errorMessage?: string | null;
}): void {
  db.prepare(
    `INSERT INTO ai_events (conversation_id, user_id, language, model, status, latency_ms, error_message, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.conversationId,
    params.userId,
    params.language,
    params.model,
    params.status,
    Math.max(0, Math.round(params.latencyMs)),
    params.errorMessage ?? null,
    Date.now()
  );
}

export function pingDatabase(): { ok: boolean; latencyMs: number; dbPath: string } {
  const start = performance.now();
  const row = db.prepare('SELECT 1 AS ok').get() as { ok?: number } | undefined;
  const latencyMs = Math.max(0, Math.round((performance.now() - start) * 100) / 100);
  return { ok: row?.ok === 1, latencyMs, dbPath: 'data/alphanova.db' };
}
