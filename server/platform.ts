import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, logSecurityEvent } from './db.ts';
import { getEastAfricaDateKey, grantCreditsByFounder, normalizeAccountKey } from './credits.ts';
import { PREMIUM_PLAN } from './subscriptions.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const REFERRAL_REWARD_CREDITS = 2;

// --- 1. Lightweight Per-IP Rate Limiter ---
const rateLimitStore = new Map<string, number[]>();

export function checkRateLimit(
  bucket: string,
  ipKey: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const key = `${bucket}:${(ipKey || 'unknown').trim().slice(0, 80)}`;
  const cutoff = now - windowMs;
  const recent = (rateLimitStore.get(key) ?? []).filter((ts) => ts > cutoff);

  if (recent.length >= maxRequests) {
    rateLimitStore.set(key, recent);
    const oldest = recent[0] ?? now;
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)),
    };
  }

  recent.push(now);
  rateLimitStore.set(key, recent);

  // Occasional pruning to keep memory bounded
  if (rateLimitStore.size > 2000) {
    for (const [k, arr] of rateLimitStore.entries()) {
      const alive = arr.filter((ts) => ts > cutoff);
      if (alive.length === 0) rateLimitStore.delete(k);
      else rateLimitStore.set(k, alive);
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}

// --- 2. Notifications & Subscription Expiry Reminders ---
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

export function createNotification(params: {
  accountKey: string;
  type: NotificationType;
  title: string;
  body: string;
  dedupeKey?: string;
}): void {
  const id = `ntf_${crypto.randomUUID().slice(0, 12)}`;
  const targetKey = params.accountKey === 'ALL' ? 'ALL' : normalizeAccountKey(params.accountKey);
  const title = params.title.trim().slice(0, 120);
  const body = params.body.trim().slice(0, 600);
  const dedupeKey = params.dedupeKey ? params.dedupeKey.trim().slice(0, 120) : null;

  if (!title || !body) return;

  db.prepare(
    `INSERT OR IGNORE INTO notifications (id, account_key, type, title, body, dedupe_key, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, targetKey, params.type, title, body, dedupeKey, Date.now());
}

export function publishFeatureAnnouncement(
  actorEmail: string,
  title: string,
  body: string
): { ok: true; id: string } | { ok: false; status: number; error: string } {
  const cleanTitle = title.trim().slice(0, 120);
  const cleanBody = body.trim().slice(0, 600);
  if (cleanTitle.length < 3 || cleanBody.length < 5) {
    return {
      ok: false,
      status: 400,
      error: 'Announcement title (min 3 chars) and message (min 5 chars) are required.',
    };
  }
  const id = `ntf_${crypto.randomUUID().slice(0, 12)}`;
  db.prepare(
    `INSERT INTO notifications (id, account_key, type, title, body, dedupe_key, created_at)
     VALUES (?, 'ALL', 'feature', ?, ?, NULL, ?)`
  ).run(id, cleanTitle, cleanBody, Date.now());

  logSecurityEvent('announcement_published', actorEmail, cleanTitle);
  return { ok: true, id };
}

export function ensureSubscriptionExpiryReminder(email: string): void {
  const accountKey = normalizeAccountKey(email);
  const row = db
    .prepare('SELECT plan, status, expires_at FROM subscriptions WHERE account_key = ?')
    .get(accountKey) as { plan: string; status: string; expires_at: number | null } | undefined;

  if (!row || !row.expires_at) return;

  const now = Date.now();
  const remainingMs = row.expires_at - now;
  const daysLeft = Math.ceil(remainingMs / DAY_MS);
  const expiryDateStr = new Date(row.expires_at).toLocaleDateString('en-GB', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  if (remainingMs <= 0 && (row.plan === 'premium' || row.status === 'expired')) {
    createNotification({
      accountKey,
      type: 'expiry',
      title: 'Premium Subscription Expired',
      body: `Your ALPHANOVA AI Premium plan expired on ${expiryDateStr}. Your account is now on the Free plan. Renew anytime for TZS 5,000/month via HaloPesa.`,
      dedupeKey: `expired:${row.expires_at}`,
    });
  } else if (row.plan === 'premium' && daysLeft > 0 && daysLeft <= 5) {
    const dayBucket = getEastAfricaDateKey(now);
    createNotification({
      accountKey,
      type: 'expiry',
      title: `Premium Expires in ${daysLeft} Day${daysLeft === 1 ? '' : 's'}`,
      body: `Your ALPHANOVA AI Premium plan expires on ${expiryDateStr}. Renew via HaloPesa (TZS 5,000/month) to keep 250 daily messages, 30 daily images, and image editing.`,
      dedupeKey: `reminder:${row.expires_at}:${dayBucket}`,
    });
  }
}

export function getNotificationsForAccount(email: string): {
  items: NotificationItem[];
  unreadCount: number;
} {
  const accountKey = normalizeAccountKey(email);
  ensureSubscriptionExpiryReminder(accountKey);

  const rows = db
    .prepare(
      `SELECT n.id, n.account_key AS accountKey, n.type, n.title, n.body, n.created_at AS createdAt,
              CASE WHEN r.read_at IS NOT NULL THEN 1 ELSE 0 END AS isRead
       FROM notifications n
       LEFT JOIN notification_reads r
         ON r.notification_id = n.id AND r.account_key = ?
       WHERE n.account_key = ? OR n.account_key = 'ALL'
       ORDER BY n.created_at DESC
       LIMIT 40`
    )
    .all(accountKey, accountKey) as unknown as Array<{
    id: string;
    accountKey: string;
    type: NotificationType;
    title: string;
    body: string;
    createdAt: number;
    isRead: number;
  }>;

  const items: NotificationItem[] = rows.map((r) => ({
    id: r.id,
    accountKey: r.accountKey,
    type: r.type,
    title: r.title,
    body: r.body,
    read: r.isRead === 1,
    createdAt: r.createdAt,
  }));

  return {
    items,
    unreadCount: items.filter((n) => !n.read).length,
  };
}

export function markNotificationRead(email: string, notificationId: string): boolean {
  const accountKey = normalizeAccountKey(email);
  const cleanId = notificationId.trim();
  if (!cleanId) return false;

  const row = db
    .prepare('SELECT id FROM notifications WHERE id = ? AND (account_key = ? OR account_key = ?)')
    .get(cleanId, accountKey, 'ALL') as { id: string } | undefined;
  if (!row) return false;

  db.prepare(
    `INSERT INTO notification_reads (notification_id, account_key, read_at)
     VALUES (?, ?, ?)
     ON CONFLICT(notification_id, account_key) DO NOTHING`
  ).run(cleanId, accountKey, Date.now());
  return true;
}

export function markAllNotificationsRead(email: string): number {
  const accountKey = normalizeAccountKey(email);
  const unread = db
    .prepare(
      `SELECT n.id
       FROM notifications n
       LEFT JOIN notification_reads r ON r.notification_id = n.id AND r.account_key = ?
       WHERE (n.account_key = ? OR n.account_key = 'ALL') AND r.read_at IS NULL`
    )
    .all(accountKey, accountKey) as unknown as Array<{ id: string }>;

  const now = Date.now();
  const stmt = db.prepare(
    `INSERT OR IGNORE INTO notification_reads (notification_id, account_key, read_at)
     VALUES (?, ?, ?)`
  );
  for (const row of unread) {
    stmt.run(row.id, accountKey, now);
  }
  return unread.length;
}

// --- 3. Referral System (Anti-abuse, Founder-verified rewards) ---
function generateReferralCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `ALPHA-${suffix}`;
}

export function getOrCreateReferralCode(email: string): string {
  const accountKey = normalizeAccountKey(email);
  const existing = db
    .prepare('SELECT code FROM referral_codes WHERE account_key = ?')
    .get(accountKey) as { code: string } | undefined;
  if (existing) return existing.code;

  for (let attempt = 0; attempt < 6; attempt++) {
    const code = generateReferralCode();
    try {
      db.prepare(
        'INSERT INTO referral_codes (account_key, code, created_at) VALUES (?, ?, ?)'
      ).run(accountKey, code, Date.now());
      return code;
    } catch {
      // Collision retry
    }
  }
  const fallback = `ALPHA-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  db.prepare(
    'INSERT OR REPLACE INTO referral_codes (account_key, code, created_at) VALUES (?, ?, ?)'
  ).run(accountKey, fallback, Date.now());
  return fallback;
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

export function getReferralDashboardForAccount(email: string) {
  const accountKey = normalizeAccountKey(email);
  const code = getOrCreateReferralCode(accountKey);

  const referrals = db
    .prepare(
      `SELECT id, referrer_key AS referrerKey, referred_key AS referredKey, code_used AS codeUsed,
              status, reward_credits AS rewardCredits, rewarded_by AS rewardedBy,
              rewarded_at AS rewardedAt, created_at AS createdAt
       FROM referrals
       WHERE referrer_key = ?
       ORDER BY created_at DESC
       LIMIT 50`
    )
    .all(accountKey) as unknown as ReferralRecord[];

  const applied = db
    .prepare('SELECT code_used AS codeUsed, status, created_at AS createdAt FROM referrals WHERE referred_key = ?')
    .get(accountKey) as { codeUsed: string; status: string; createdAt: number } | undefined;

  const totalInvited = referrals.length;
  const rewardedCount = referrals.filter((r) => r.status === 'rewarded').length;
  const pendingCount = referrals.filter((r) => r.status === 'pending_review').length;
  const totalCreditsEarned = referrals
    .filter((r) => r.status === 'rewarded')
    .reduce((acc, r) => acc + r.rewardCredits, 0);

  return {
    code,
    rewardCreditsPerReferral: REFERRAL_REWARD_CREDITS,
    stats: {
      totalInvited,
      rewardedCount,
      pendingCount,
      totalCreditsEarned,
    },
    appliedReferral: applied ?? null,
    referrals: referrals.map((r) => ({
      ...r,
      // Mask referred user's email address for privacy
      referredKey: maskEmail(r.referredKey),
    })),
  };
}

function maskEmail(email: string): string {
  const [user, domain] = email.split('@');
  if (!user || !domain) return '***';
  const head = user.slice(0, 2);
  return `${head}***@${domain}`;
}

export function applyReferralCode(
  email: string,
  rawCode: string
): { ok: true; referralId: string; codeUsed: string } | { ok: false; status: number; error: string } {
  const referredKey = normalizeAccountKey(email);
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20);

  if (!/^ALPHA-[A-Z0-9]{4,10}$/.test(code)) {
    return { ok: false, status: 400, error: 'Please enter a valid referral code (e.g. ALPHA-XXXXXX).' };
  }

  const ownerRow = db
    .prepare('SELECT account_key FROM referral_codes WHERE code = ?')
    .get(code) as { account_key: string } | undefined;

  if (!ownerRow) {
    return { ok: false, status: 404, error: 'Referral code not found.' };
  }

  if (ownerRow.account_key === referredKey) {
    return { ok: false, status: 400, error: 'You cannot use your own referral code.' };
  }

  const alreadyReferred = db
    .prepare('SELECT id FROM referrals WHERE referred_key = ?')
    .get(referredKey) as { id: string } | undefined;

  if (alreadyReferred) {
    return { ok: false, status: 409, error: 'Your account has already applied a referral code.' };
  }

  const referralId = `ref_${crypto.randomUUID().slice(0, 12)}`;
  db.prepare(
    `INSERT INTO referrals (id, referrer_key, referred_key, code_used, status, reward_credits, created_at)
     VALUES (?, ?, ?, ?, 'pending_review', ?, ?)`
  ).run(referralId, ownerRow.account_key, referredKey, code, REFERRAL_REWARD_CREDITS, Date.now());

  createNotification({
    accountKey: ownerRow.account_key,
    type: 'referral',
    title: 'New Referral Recorded',
    body: `A friend applied your code (${code}). Once reviewed and approved, you will receive +${REFERRAL_REWARD_CREDITS} image credits.`,
    dedupeKey: `ref_new:${referralId}`,
  });

  logSecurityEvent('referral_code_applied', referredKey, `Applied code ${code} (${referralId})`);
  return { ok: true, referralId, codeUsed: code };
}

export function listReferralsForFounder(): ReferralRecord[] {
  return db
    .prepare(
      `SELECT id, referrer_key AS referrerKey, referred_key AS referredKey, code_used AS codeUsed,
              status, reward_credits AS rewardCredits, rewarded_by AS rewardedBy,
              rewarded_at AS rewardedAt, created_at AS createdAt
       FROM referrals
       ORDER BY CASE WHEN status = 'pending_review' THEN 0 ELSE 1 END, created_at DESC
       LIMIT 100`
    )
    .all() as unknown as ReferralRecord[];
}

export function approveReferralReward(
  actorEmail: string,
  referralId: string
): { ok: true; referralId: string; creditsAdded: number; referrerKey: string } | { ok: false; status: number; error: string } {
  const cleanId = referralId.trim();
  if (!cleanId) return { ok: false, status: 400, error: 'Missing referral ID.' };

  const row = db
    .prepare('SELECT id, referrer_key, status, reward_credits, code_used FROM referrals WHERE id = ?')
    .get(cleanId) as
    | { id: string; referrer_key: string; status: string; reward_credits: number; code_used: string }
    | undefined;

  if (!row) return { ok: false, status: 404, error: 'Referral record not found.' };
  if (row.status === 'rewarded') {
    return { ok: false, status: 409, error: 'This referral reward has already been granted.' };
  }

  const now = Date.now();
  const update = db
    .prepare(
      `UPDATE referrals SET status = 'rewarded', rewarded_by = ?, rewarded_at = ? WHERE id = ? AND status != 'rewarded'`
    )
    .run(actorEmail, now, cleanId);

  if (!update.changes) {
    return { ok: false, status: 409, error: 'Referral already processed.' };
  }

  grantCreditsByFounder(
    actorEmail,
    row.referrer_key,
    row.reward_credits,
    `Referral reward (${row.code_used} / ${cleanId})`
  );

  createNotification({
    accountKey: row.referrer_key,
    type: 'referral',
    title: `Referral Reward Unlocked (+${row.reward_credits} Credits)`,
    body: `Your referral (${row.code_used}) was approved and +${row.reward_credits} image credits have been added to your account.`,
    dedupeKey: `ref_reward:${cleanId}`,
  });

  return {
    ok: true,
    referralId: cleanId,
    creditsAdded: row.reward_credits,
    referrerKey: row.referrer_key,
  };
}

export function rejectReferral(
  actorEmail: string,
  referralId: string
): { ok: true; referralId: string } | { ok: false; status: number; error: string } {
  const cleanId = referralId.trim();
  const row = db
    .prepare('SELECT id, status FROM referrals WHERE id = ?')
    .get(cleanId) as { id: string; status: string } | undefined;

  if (!row) return { ok: false, status: 404, error: 'Referral record not found.' };
  if (row.status === 'rewarded') {
    return { ok: false, status: 409, error: 'Already rewarded referrals cannot be rejected.' };
  }

  db.prepare(
    `UPDATE referrals SET status = 'rejected', rewarded_by = ?, rewarded_at = ? WHERE id = ?`
  ).run(actorEmail, Date.now(), cleanId);

  logSecurityEvent('referral_rejected', actorEmail, `Rejected referral ${cleanId}`);
  return { ok: true, referralId: cleanId };
}

// --- 4. Customer Support Tickets ---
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

export function createSupportTicket(params: {
  accountKey: string | null;
  userEmail: string;
  userName: string;
  category: string;
  subject: string;
  message: string;
}): { ok: true; ticket: SupportTicketRecord } | { ok: false; status: number; error: string } {
  const email = params.userEmail.trim().toLowerCase().slice(0, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, status: 400, error: 'Please provide a valid email address so support can reply.' };
  }
  const userName = (params.userName || 'ALPHANOVA User').trim().slice(0, 80);
  const subject = params.subject.trim().slice(0, 140);
  const message = params.message.trim().slice(0, 2000);
  if (subject.length < 3) {
    return { ok: false, status: 400, error: 'Please enter a short subject (at least 3 characters).' };
  }
  if (message.length < 10) {
    return { ok: false, status: 400, error: 'Please describe your question or problem (at least 10 characters).' };
  }

  const allowedCats: SupportCategory[] = ['support', 'bug', 'billing', 'feature'];
  const category: SupportCategory = allowedCats.includes(params.category as SupportCategory)
    ? (params.category as SupportCategory)
    : 'support';

  const id = `tkt_${crypto.randomUUID().slice(0, 10)}`;
  const now = Date.now();
  const acctKey = params.accountKey ? normalizeAccountKey(params.accountKey) : null;

  db.prepare(
    `INSERT INTO support_tickets
     (id, account_key, user_email, user_name, category, subject, message, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`
  ).run(id, acctKey, email, userName, category, subject, message, now, now);

  if (acctKey) {
    createNotification({
      accountKey: acctKey,
      type: 'support',
      title: 'Support Request Received',
      body: `Ticket ${id} ("${subject}") has been received. Our team will review it shortly.`,
      dedupeKey: `tkt_open:${id}`,
    });
  }

  return {
    ok: true,
    ticket: {
      id,
      accountKey: acctKey,
      userEmail: email,
      userName,
      category,
      subject,
      message,
      status: 'open',
      adminReply: null,
      repliedBy: null,
      createdAt: now,
      updatedAt: now,
    },
  };
}

export function listTicketsForAccount(email: string): SupportTicketRecord[] {
  const accountKey = normalizeAccountKey(email);
  return db
    .prepare(
      `SELECT id, account_key AS accountKey, user_email AS userEmail, user_name AS userName,
              category, subject, message, status, admin_reply AS adminReply,
              replied_by AS repliedBy, created_at AS createdAt, updated_at AS updatedAt
       FROM support_tickets
       WHERE account_key = ? OR LOWER(user_email) = ?
       ORDER BY created_at DESC
       LIMIT 30`
    )
    .all(accountKey, accountKey) as unknown as SupportTicketRecord[];
}

export function listAllTicketsForFounder(): SupportTicketRecord[] {
  return db
    .prepare(
      `SELECT id, account_key AS accountKey, user_email AS userEmail, user_name AS userName,
              category, subject, message, status, admin_reply AS adminReply,
              replied_by AS repliedBy, created_at AS createdAt, updated_at AS updatedAt
       FROM support_tickets
       ORDER BY CASE WHEN status = 'open' THEN 0 WHEN status = 'in_progress' THEN 1 ELSE 2 END, updated_at DESC
       LIMIT 100`
    )
    .all() as unknown as SupportTicketRecord[];
}

export function replyToSupportTicket(
  actorEmail: string,
  ticketId: string,
  status: string,
  reply?: string
): { ok: true; ticket: SupportTicketRecord } | { ok: false; status: number; error: string } {
  const cleanId = ticketId.trim();
  const existing = db
    .prepare(
      `SELECT id, account_key AS accountKey, user_email AS userEmail, user_name AS userName,
              category, subject, message, status, admin_reply AS adminReply,
              replied_by AS repliedBy, created_at AS createdAt, updated_at AS updatedAt
       FROM support_tickets WHERE id = ?`
    )
    .get(cleanId) as unknown as SupportTicketRecord | undefined;

  if (!existing) return { ok: false, status: 404, error: 'Support ticket not found.' };

  const allowedStatuses: SupportStatus[] = ['open', 'in_progress', 'resolved'];
  const nextStatus: SupportStatus = allowedStatuses.includes(status as SupportStatus)
    ? (status as SupportStatus)
    : existing.status;

  const cleanReply = typeof reply === 'string' ? reply.trim().slice(0, 2000) : existing.adminReply;
  const now = Date.now();

  db.prepare(
    `UPDATE support_tickets SET status = ?, admin_reply = ?, replied_by = ?, updated_at = ? WHERE id = ?`
  ).run(nextStatus, cleanReply ?? null, actorEmail, now, cleanId);

  if (existing.accountKey) {
    createNotification({
      accountKey: existing.accountKey,
      type: 'support',
      title: `Support Ticket Updated (${nextStatus})`,
      body: cleanReply
        ? `"${existing.subject}": ${cleanReply.slice(0, 240)}`
        : `Your ticket "${existing.subject}" status changed to ${nextStatus}.`,
      dedupeKey: `tkt_upd:${cleanId}:${now}`,
    });
  }

  logSecurityEvent('support_ticket_updated', actorEmail, `Ticket ${cleanId} -> ${nextStatus}`);

  return {
    ok: true,
    ticket: {
      ...existing,
      status: nextStatus,
      adminReply: cleanReply ?? null,
      repliedBy: actorEmail,
      updatedAt: now,
    },
  };
}

// --- 5. Secure Database Backups (strictly confined inside data/backups/) ---
const BACKUPS_DIR = path.resolve(process.cwd(), 'data', 'backups');
const SAFE_BACKUP_FILENAME = /^alphanova-backup-[a-zA-Z0-9_-]+\.json$/;

function ensureBackupsDir(): void {
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }
}

export interface BackupRecord {
  filename: string;
  sizeBytes: number;
  createdAt: number;
}

export function listBackups(): BackupRecord[] {
  ensureBackupsDir();
  const entries = fs.readdirSync(BACKUPS_DIR, { withFileTypes: true });
  const records: BackupRecord[] = [];
  for (const entry of entries) {
    if (!entry.isFile() || !SAFE_BACKUP_FILENAME.test(entry.name)) continue;
    const resolved = path.resolve(BACKUPS_DIR, entry.name);
    if (!resolved.startsWith(BACKUPS_DIR + path.sep)) continue;
    const stat = fs.statSync(resolved);
    records.push({
      filename: entry.name,
      sizeBytes: stat.size,
      createdAt: Math.round(stat.mtimeMs),
    });
  }
  return records.sort((a, b) => b.createdAt - a.createdAt).slice(0, 30);
}

export function createDatabaseBackup(actorEmail: string): BackupRecord {
  ensureBackupsDir();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `alphanova-backup-${stamp}.json`;
  const targetPath = path.resolve(BACKUPS_DIR, filename);
  if (!targetPath.startsWith(BACKUPS_DIR + path.sep)) {
    throw new Error('Invalid backup destination path.');
  }

  // Export safe structured snapshot — deliberately excludes password_hash, salt, and any server secrets
  const snapshot = {
    app: 'ALPHANOVA AI',
    exportedAt: new Date().toISOString(),
    exportedBy: actorEmail,
    tables: {
      users: db
        .prepare(
          'SELECT id, email, full_name, role, status, preferred_language, created_at, last_active_at FROM users'
        )
        .all(),
      subscriptions: db.prepare('SELECT * FROM subscriptions').all(),
      subscription_payments: db.prepare('SELECT * FROM subscription_payments').all(),
      credit_wallets: db.prepare('SELECT * FROM credit_wallets').all(),
      credit_transactions: db.prepare('SELECT * FROM credit_transactions').all(),
      payment_requests: db.prepare('SELECT * FROM payment_requests').all(),
      referral_codes: db.prepare('SELECT * FROM referral_codes').all(),
      referrals: db.prepare('SELECT * FROM referrals').all(),
      support_tickets: db.prepare('SELECT * FROM support_tickets').all(),
      notifications: db.prepare('SELECT * FROM notifications').all(),
      app_settings: db
        .prepare(
          "SELECT key, value, updated_at FROM app_settings WHERE key NOT LIKE '%secret%' AND key NOT LIKE '%token%' AND key NOT LIKE '%key%'"
        )
        .all(),
      conversations_summary: db
        .prepare('SELECT id, user_id, language, message_count, created_at, updated_at FROM conversations')
        .all(),
      ai_events_recent: db
        .prepare('SELECT id, language, model, status, latency_ms, created_at FROM ai_events ORDER BY created_at DESC LIMIT 500')
        .all(),
    },
  };

  const payload = JSON.stringify(snapshot, null, 2);
  fs.writeFileSync(targetPath, payload, { encoding: 'utf8', mode: 0o600 });

  logSecurityEvent('database_backup_created', actorEmail, `Created ${filename} (${Buffer.byteLength(payload)} bytes)`);
  const stat = fs.statSync(targetPath);
  return {
    filename,
    sizeBytes: stat.size,
    createdAt: Math.round(stat.mtimeMs),
  };
}

export function resolveSafeBackupPath(filename: string): string | null {
  if (!SAFE_BACKUP_FILENAME.test(filename)) return null;
  ensureBackupsDir();
  const resolved = path.resolve(BACKUPS_DIR, filename);
  if (!resolved.startsWith(BACKUPS_DIR + path.sep)) return null;
  if (!fs.existsSync(resolved)) return null;
  return resolved;
}

export function deleteBackupFile(actorEmail: string, filename: string): boolean {
  const safePath = resolveSafeBackupPath(filename);
  if (!safePath) return false;
  fs.unlinkSync(safePath);
  logSecurityEvent('database_backup_deleted', actorEmail, `Deleted ${filename}`);
  return true;
}

// --- 6. Platform Revenue, Subscriber & Growth Analytics (Daily / Weekly / Monthly) ---
export function getPlatformAnalytics() {
  const now = Date.now();
  const d1 = now - DAY_MS;
  const d7 = now - 7 * DAY_MS;
  const d30 = now - 30 * DAY_MS;

  const subRows = db
    .prepare('SELECT account_key, plan, status, expires_at FROM subscriptions')
    .all() as unknown as Array<{
    account_key: string;
    plan: string;
    status: string;
    expires_at: number | null;
  }>;

  const activePremiumKeys = new Set<string>();
  let expiredPremiumCount = 0;
  for (const s of subRows) {
    if (s.plan === 'premium' && s.expires_at && s.expires_at > now) {
      activePremiumKeys.add(s.account_key);
    } else if (s.status === 'expired' || (s.expires_at && s.expires_at <= now)) {
      expiredPremiumCount++;
    }
  }

  const totalUsersRow = db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };
  const totalUsers = totalUsersRow?.cnt ?? 0;
  const activePremiumCount = activePremiumKeys.size;
  const freeSubscribersCount = Math.max(0, totalUsers - activePremiumCount);

  const buildWindowStats = (sinceMs: number) => {
    const newUsers = (
      db.prepare('SELECT COUNT(*) AS cnt FROM users WHERE created_at >= ?').get(sinceMs) as { cnt: number }
    )?.cnt ?? 0;
    const activeUsers = (
      db.prepare('SELECT COUNT(*) AS cnt FROM users WHERE last_active_at >= ?').get(sinceMs) as { cnt: number }
    )?.cnt ?? 0;
    const aiRequests = (
      db.prepare('SELECT COUNT(*) AS cnt FROM ai_events WHERE created_at >= ?').get(sinceMs) as { cnt: number }
    )?.cnt ?? 0;
    const aiErrors = (
      db
        .prepare("SELECT COUNT(*) AS cnt FROM ai_events WHERE created_at >= ? AND status = 'error'")
        .get(sinceMs) as { cnt: number }
    )?.cnt ?? 0;
    const verifiedSubRev = (
      db
        .prepare(
          "SELECT COALESCE(SUM(amount_tsh), 0) AS sum FROM subscription_payments WHERE status = 'verified' AND COALESCE(verified_at, created_at) >= ?"
        )
        .get(sinceMs) as { sum: number }
    )?.sum ?? 0;
    const verifiedCreditRev = (
      db
        .prepare(
          "SELECT COALESCE(SUM(amount_tsh), 0) AS sum FROM payment_requests WHERE status = 'approved' AND created_at >= ?"
        )
        .get(sinceMs) as { sum: number }
    )?.sum ?? 0;
    const paidCount = (
      db
        .prepare(
          "SELECT COUNT(*) AS cnt FROM subscription_payments WHERE status = 'verified' AND COALESCE(verified_at, created_at) >= ?"
        )
        .get(sinceMs) as { cnt: number }
    )?.cnt ?? 0;

    return {
      newUsers,
      activeUsers,
      aiRequests,
      aiErrors,
      verifiedRevenueTsh: verifiedSubRev + verifiedCreditRev,
      subscriptionRevenueTsh: verifiedSubRev,
      creditRevenueTsh: verifiedCreditRev,
      verifiedPaymentsCount: paidCount,
    };
  };

  const totalSubRevenueTsh = (
    db
      .prepare("SELECT COALESCE(SUM(amount_tsh), 0) AS sum FROM subscription_payments WHERE status = 'verified'")
      .get() as { sum: number }
  )?.sum ?? 0;
  const totalCreditRevenueTsh = (
    db
      .prepare("SELECT COALESCE(SUM(amount_tsh), 0) AS sum FROM payment_requests WHERE status = 'approved'")
      .get() as { sum: number }
  )?.sum ?? 0;
  const pendingSubRevenueTsh = (
    db
      .prepare(
        "SELECT COALESCE(SUM(amount_tsh), 0) AS sum FROM subscription_payments WHERE status IN ('pending_verification', 'awaiting_provider')"
      )
      .get() as { sum: number }
  )?.sum ?? 0;
  const pendingSubCount = (
    db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM subscription_payments WHERE status IN ('pending_verification', 'awaiting_provider')"
      )
      .get() as { cnt: number }
  )?.cnt ?? 0;

  // Free vs Premium today's message & image usage
  const today = getEastAfricaDateKey();
  const usageRows = db
    .prepare('SELECT usage_key, count FROM daily_message_usage WHERE usage_date = ?')
    .all(today) as unknown as Array<{ usage_key: string; count: number }>;

  let freeMessagesToday = 0;
  let premiumMessagesToday = 0;
  let guestMessagesToday = 0;
  for (const row of usageRows) {
    if (row.usage_key.startsWith('guest:')) {
      guestMessagesToday += row.count;
    } else if (row.usage_key.startsWith('acct:')) {
      const acct = row.usage_key.slice(5);
      if (activePremiumKeys.has(acct)) premiumMessagesToday += row.count;
      else freeMessagesToday += row.count;
    }
  }

  const walletUsageRows = db
    .prepare('SELECT account_key, free_used_count FROM credit_wallets WHERE free_used_date = ?')
    .all(today) as unknown as Array<{ account_key: string; free_used_count: number }>;
  let freeImagesToday = 0;
  let premiumImagesToday = 0;
  for (const w of walletUsageRows) {
    if (activePremiumKeys.has(w.account_key)) premiumImagesToday += w.free_used_count;
    else freeImagesToday += w.free_used_count;
  }

  // Honest, clearly labeled API usage & estimated infrastructure cost (standard text free-tier ~$0.0004/req estimate)
  const totalAiRequestsAll = (
    db.prepare('SELECT COUNT(*) AS cnt FROM ai_events').get() as { cnt: number }
  )?.cnt ?? 0;
  const totalAiRequests30d = (
    db.prepare('SELECT COUNT(*) AS cnt FROM ai_events WHERE created_at >= ?').get(d30) as { cnt: number }
  )?.cnt ?? 0;
  const totalImageEdits = (
    db.prepare('SELECT COALESCE(SUM(total_edits_succeeded), 0) AS sum FROM credit_wallets').get() as { sum: number }
  )?.sum ?? 0;

  const estimatedCost30dUsd = Number(((totalAiRequests30d * 0.00025) + (totalImageEdits * 0.0005)).toFixed(4));
  const openTicketsCount = (
    db.prepare("SELECT COUNT(*) AS cnt FROM support_tickets WHERE status != 'resolved'").get() as { cnt: number }
  )?.cnt ?? 0;
  const pendingReferralsCount = (
    db.prepare("SELECT COUNT(*) AS cnt FROM referrals WHERE status = 'pending_review'").get() as { cnt: number }
  )?.cnt ?? 0;

  return {
    subscribers: {
      totalUsers,
      freeCount: freeSubscribersCount,
      activePremiumCount,
      expiredPremiumCount,
      pendingPaymentsCount: pendingSubCount,
    },
    revenue: {
      totalVerifiedTsh: totalSubRevenueTsh + totalCreditRevenueTsh,
      subscriptionRevenueTsh: totalSubRevenueTsh,
      creditRevenueTsh: totalCreditRevenueTsh,
      pendingSubscriptionTsh: pendingSubRevenueTsh,
      estimatedMrrTsh: activePremiumCount * PREMIUM_PLAN.priceTsh,
      currency: 'TZS',
    },
    windows: {
      daily: buildWindowStats(d1),
      weekly: buildWindowStats(d7),
      monthly: buildWindowStats(d30),
    },
    usageComparisonToday: {
      date: today,
      freeMessagesToday,
      premiumMessagesToday,
      guestMessagesToday,
      freeImagesToday,
      premiumImagesToday,
    },
    apiCosts: {
      totalAiRequestsAll,
      totalAiRequests30d,
      totalImageEdits,
      estimatedCost30dUsd,
      isEstimate: true,
      note: 'Estimated from logged cloud AI text/SVG calls only; actual billing depends on your cloud provider plan and API quota.',
    },
    queues: {
      openTicketsCount,
      pendingReferralsCount,
      pendingPaymentsCount: pendingSubCount,
    },
  };
}
