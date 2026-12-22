import crypto from 'node:crypto';
import { db, logSecurityEvent } from './db.ts';
import {
  FREE_DAILY_IMAGE_LIMIT,
  getEastAfricaDateKey,
  normalizeAccountKey,
  normalizeTzPhone,
} from './credits.ts';
import { getPaymentProviderStatus } from './payments.ts';
import { createNotification } from './platform.ts';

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

// Single source of truth for plan limits and pricing.
// Client-sent prices, durations, or plan statuses are never trusted.
export const FREE_PLAN: SubscriptionPlanSpec = {
  id: 'free',
  planKey: 'free',
  name: 'Free',
  priceTsh: 0,
  durationDays: 0,
  dailyMessagesLimit: 25,
  dailyImagesLimit: FREE_DAILY_IMAGE_LIMIT,
  imageEditingEnabled: false,
  premiumBadge: false,
};

export const PREMIUM_PLAN: SubscriptionPlanSpec = {
  id: 'premium_monthly',
  planKey: 'premium',
  name: 'Premium',
  priceTsh: 5000,
  durationDays: 30,
  dailyMessagesLimit: 250,
  dailyImagesLimit: 30,
  imageEditingEnabled: true,
  premiumBadge: true,
};

export const GUEST_DAILY_MESSAGE_LIMIT = 15;
const DAY_MS = 24 * 60 * 60 * 1000;

interface SubscriptionRow {
  account_key: string;
  user_id: string | null;
  plan: string;
  status: string;
  started_at: number | null;
  expires_at: number | null;
  last_payment_id: string | null;
  updated_at: number;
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

function readRawSubscription(accountKey: string): SubscriptionRow | undefined {
  return db
    .prepare(
      `SELECT account_key, user_id, plan, status, started_at, expires_at, last_payment_id, updated_at
       FROM subscriptions
       WHERE account_key = ?`
    )
    .get(accountKey) as SubscriptionRow | undefined;
}

function getDailyMessagesUsed(usageKey: string, dateKey: string): number {
  const row = db
    .prepare('SELECT count FROM daily_message_usage WHERE usage_key = ? AND usage_date = ?')
    .get(usageKey, dateKey) as { count: number } | undefined;
  return row?.count ?? 0;
}

function getDailyImagesUsed(accountKey: string, dateKey: string): number {
  const row = db
    .prepare('SELECT free_used_date, free_used_count FROM credit_wallets WHERE account_key = ?')
    .get(accountKey) as { free_used_date: string | null; free_used_count: number } | undefined;
  if (!row || row.free_used_date !== dateKey) return 0;
  return Math.max(0, row.free_used_count);
}

export function getPaymentHistoryForAccount(accountKey: string): SubscriptionPaymentRecord[] {
  const rows = db
    .prepare(
      `SELECT id, account_key AS accountKey, plan_id AS planId, amount_tsh AS amountTsh,
              duration_days AS durationDays, phone_number AS phoneNumber, provider,
              transaction_ref AS transactionRef, status, verified_by AS verifiedBy,
              verified_at AS verifiedAt, notes, created_at AS createdAt
       FROM subscription_payments
       WHERE account_key = ?
       ORDER BY created_at DESC
       LIMIT 30`
    )
    .all(accountKey) as unknown as SubscriptionPaymentRecord[];
  return rows;
}

export function getSubscriptionSnapshot(
  email: string,
  userId: string | null,
  isFounder = false
): SubscriptionSnapshot {
  const accountKey = normalizeAccountKey(email);
  const today = getEastAfricaDateKey();
  const now = Date.now();
  const row = readRawSubscription(accountKey);

  // Sync userId lazily if missing
  if (row && !row.user_id && userId) {
    db.prepare('UPDATE subscriptions SET user_id = ?, updated_at = ? WHERE account_key = ?').run(
      userId,
      now,
      accountKey
    );
  }

  let effectivePlan: SubscriptionPlanId = 'free';
  let status: SubscriptionStatus = 'free';
  let startedAt: number | null = row?.started_at ?? null;
  let expiresAt: number | null = row?.expires_at ?? null;

  if (row?.plan === 'premium' && row.expires_at) {
    if (now < row.expires_at) {
      effectivePlan = 'premium';
      status = 'active';
    } else {
      // Automatically treat expired subscription as free on read and persist status cleanly
      effectivePlan = 'free';
      status = 'expired';
      if (row.status === 'active') {
        db.prepare(
          `UPDATE subscriptions SET plan = 'free', status = 'expired', updated_at = ? WHERE account_key = ?`
        ).run(now, accountKey);
      }
    }
  } else if (row?.status === 'expired') {
    status = 'expired';
  }

  const paymentHistory = getPaymentHistoryForAccount(accountKey);
  const latestPending = paymentHistory.find(
    (p) => p.status === 'pending_verification' || p.status === 'awaiting_provider'
  );

  if (effectivePlan === 'free' && status !== 'expired' && latestPending) {
    status = 'pending';
  }

  const hasPremiumPrivileges = effectivePlan === 'premium' || isFounder;
  const spec = hasPremiumPrivileges ? PREMIUM_PLAN : FREE_PLAN;

  const dailyMessagesUsedToday = getDailyMessagesUsed(`acct:${accountKey}`, today);
  const dailyImagesUsedToday = getDailyImagesUsed(accountKey, today);

  return {
    accountKey,
    plan: isFounder ? 'premium' : effectivePlan,
    status: isFounder ? 'active' : status,
    isActive: hasPremiumPrivileges,
    isFounder,
    hasPremiumBadge: hasPremiumPrivileges,
    priceTsh: PREMIUM_PLAN.priceTsh,
    startedAt,
    expiresAt: isFounder ? null : expiresAt,
    dailyResetDate: today,
    dailyMessagesLimit: spec.dailyMessagesLimit,
    dailyMessagesUsedToday,
    dailyMessagesRemaining: isFounder
      ? spec.dailyMessagesLimit
      : Math.max(0, spec.dailyMessagesLimit - dailyMessagesUsedToday),
    dailyImagesLimit: spec.dailyImagesLimit,
    dailyImagesUsedToday,
    dailyImagesRemaining: isFounder
      ? spec.dailyImagesLimit
      : Math.max(0, spec.dailyImagesLimit - dailyImagesUsedToday),
    imageEditingUnlocked: hasPremiumPrivileges,
    pendingPaymentId: latestPending?.id ?? null,
    paymentHistory,
  };
}

export function isPremiumActive(email: string, userId: string | null, isFounder = false): boolean {
  if (isFounder) return true;
  const accountKey = normalizeAccountKey(email);
  const row = readRawSubscription(accountKey);
  if (!row || row.plan !== 'premium' || !row.expires_at) return false;
  return Date.now() < row.expires_at;
}

export function getEffectiveDailyImageLimit(
  email: string,
  userId: string | null,
  isFounder = false
): number {
  return isPremiumActive(email, userId, isFounder)
    ? PREMIUM_PLAN.dailyImagesLimit
    : FREE_PLAN.dailyImagesLimit;
}

export function checkAndConsumeDailyMessage(params: {
  email: string | null;
  userId: string | null;
  isFounder: boolean;
  ipKey: string;
  language: 'en' | 'sw';
}):
  | {
      ok: true;
      plan: SubscriptionPlanId;
      limit: number;
      used: number;
      remaining: number;
    }
  | {
      ok: false;
      status: 429;
      code: 'DAILY_MESSAGE_LIMIT';
      error: string;
      plan: SubscriptionPlanId;
      limit: number;
      used: number;
      isGuest: boolean;
    } {
  const today = getEastAfricaDateKey();
  const now = Date.now();

  if (params.isFounder) {
    return {
      ok: true,
      plan: 'premium',
      limit: PREMIUM_PLAN.dailyMessagesLimit,
      used: 0,
      remaining: PREMIUM_PLAN.dailyMessagesLimit,
    };
  }

  const isGuest = !params.email;
  const cleanIp = (params.ipKey || 'unknown').trim().slice(0, 80);
  const accountKey = params.email ? normalizeAccountKey(params.email) : null;
  const usageKey = accountKey ? `acct:${accountKey}` : `guest:${cleanIp}`;
  const activePremium = accountKey ? isPremiumActive(accountKey, params.userId, false) : false;
  const plan: SubscriptionPlanId = activePremium ? 'premium' : 'free';
  const limit = isGuest
    ? GUEST_DAILY_MESSAGE_LIMIT
    : activePremium
    ? PREMIUM_PLAN.dailyMessagesLimit
    : FREE_PLAN.dailyMessagesLimit;

  db.exec('BEGIN IMMEDIATE');
  try {
    const used = getDailyMessagesUsed(usageKey, today);
    if (used >= limit) {
      db.exec('ROLLBACK');
      const error = isGuest
        ? params.language === 'sw'
          ? `Umefikia kikomo cha ujumbe ${limit} kwa wageni leo. Ingia au fungua akaunti ya bure (ujumbe 25/siku) au panda Premium (TSh 5,000/mwezi) kwa ujumbe 250/siku.`
          : `You reached the daily guest limit of ${limit} messages. Sign in for a Free account (25/day) or upgrade to Premium (TZS 5,000/month) for 250 messages/day.`
        : activePremium
        ? params.language === 'sw'
          ? `Umefikia kikomo cha Premium cha ujumbe ${limit} kwa leo. Kikomo kitaweka upya saa 6 usiku (EAT).`
          : `You reached your Premium daily limit of ${limit} messages today. Your limit resets at midnight EAT.`
        : params.language === 'sw'
        ? `Umefikia kikomo cha Free Plan cha ujumbe ${limit} kwa leo. Panda daraja hadi Premium (TSh 5,000/mwezi) upate ujumbe 250/siku, picha 30/siku na uhariri wa picha.`
        : `You reached your Free plan daily limit of ${limit} messages today. Upgrade to Premium (TZS 5,000/month) for 250 messages/day, 30 images/day, and image editing features.`;

      return {
        ok: false,
        status: 429,
        code: 'DAILY_MESSAGE_LIMIT',
        error,
        plan,
        limit,
        used,
        isGuest,
      };
    }

    const nextUsed = used + 1;
    db.prepare(
      `INSERT INTO daily_message_usage (usage_key, usage_date, count, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(usage_key, usage_date) DO UPDATE SET count = excluded.count, updated_at = excluded.updated_at`
    ).run(usageKey, today, nextUsed, now);

    db.exec('COMMIT');
    return {
      ok: true,
      plan,
      limit,
      used: nextUsed,
      remaining: Math.max(0, limit - nextUsed),
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Already rolled back
    }
    throw err;
  }
}

/**
 * Prepared HaloPesa Open API checkout adapter.
 * Intentionally returns ready: false until official HaloPesa API credentials
 * are supplied via server environment variables. Never invents credentials or a Lipa Namba.
 */
export async function prepareHaloPesaSubscriptionCheckout(input: {
  paymentId: string;
  accountEmail: string;
  phoneNumber: string;
  amountTsh: number;
}): Promise<{ ready: boolean; status: 'awaiting_official_api'; message: string }> {
  const status = getPaymentProviderStatus();
  const baseUrl = process.env.HALOPESA_BASE_URL?.trim();
  if (!status.halopesaApiConfigured || !baseUrl) {
    return {
      ready: false,
      status: 'awaiting_official_api',
      message:
        'Official HaloPesa Open API credentials are not configured. Transfer to the ordinary HaloPesa receiving account awaits manual verification.',
    };
  }
  return {
    ready: false,
    status: 'awaiting_official_api',
    message: `HaloPesa checkout adapter ready for payment ${input.paymentId}. Connect the official merchant endpoint and HMAC webhook before enabling automatic activation.`,
  };
}

/**
 * Creates a pending TZS 5,000/month HaloPesa subscription payment request.
 * NEVER activates Premium automatically — requires verified payment confirmation.
 */
export function createSubscriptionPaymentRequest(params: {
  email: string;
  userId: string | null;
  phoneNumber: string;
  transactionRef?: string;
}):
  | {
      ok: true;
      payment: SubscriptionPaymentRecord;
      halopesaEnabled: boolean;
      snapshot: SubscriptionSnapshot;
    }
  | { ok: false; status: number; error: string } {
  const normalizedPhone = normalizeTzPhone(params.phoneNumber);
  if (!normalizedPhone) {
    return {
      ok: false,
      status: 400,
      error:
        'Please enter a valid Tanzanian HaloPesa phone number (e.g. 062X XXX XXX or 25562XXXXXXX).',
    };
  }

  const providerStatus = getPaymentProviderStatus();
  const halopesaEnabled = providerStatus.halopesaEnabled;

  const cleanRef = (params.transactionRef ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, 48);

  if (halopesaEnabled && cleanRef.length < 4) {
    return {
      ok: false,
      status: 400,
      error:
        'Please enter the HaloPesa SMS transaction/receipt reference ID (at least 4 characters) so your payment can be verified.',
    };
  }

  const accountKey = normalizeAccountKey(params.email);
  const now = Date.now();
  const paymentId = `sub_${crypto.randomUUID().slice(0, 12)}`;
  const status: SubscriptionPaymentStatus = halopesaEnabled
    ? 'pending_verification'
    : 'awaiting_provider';

  // Prevent duplicate submission of the exact same transaction reference
  if (cleanRef) {
    const dup = db
      .prepare(
        `SELECT id FROM subscription_payments WHERE LOWER(transaction_ref) = LOWER(?) AND status IN ('pending_verification', 'verified')`
      )
      .get(cleanRef) as { id: string } | undefined;
    if (dup) {
      return {
        ok: false,
        status: 409,
        error: 'This transaction reference has already been submitted.',
      };
    }
  }

  // Server-enforced pricing & duration (never trust client-sent amount or plan duration)
  db.prepare(
    `INSERT INTO subscription_payments
     (id, account_key, plan_id, amount_tsh, duration_days, phone_number, provider, transaction_ref, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'halopesa', ?, ?, ?)`
  ).run(
    paymentId,
    accountKey,
    PREMIUM_PLAN.id,
    PREMIUM_PLAN.priceTsh,
    PREMIUM_PLAN.durationDays,
    normalizedPhone,
    cleanRef || null,
    status,
    now
  );

  logSecurityEvent(
    'subscription_payment_requested',
    accountKey,
    `Created ${paymentId} (${status}) for TZS ${PREMIUM_PLAN.priceTsh}`
  );

  createNotification({
    accountKey,
    type: 'payment',
    title: halopesaEnabled
      ? 'HaloPesa Payment Submitted'
      : 'Premium Request Saved',
    body: halopesaEnabled
      ? `Your TZS 5,000 request (${paymentId}) is pending verification. Premium unlocks once confirmed.`
      : `Your upgrade request (${paymentId}) was saved. No charge was made and Premium is not active yet.`,
    dedupeKey: `sub_req:${paymentId}`,
  });

  const payment: SubscriptionPaymentRecord = {
    id: paymentId,
    accountKey,
    planId: PREMIUM_PLAN.id,
    amountTsh: PREMIUM_PLAN.priceTsh,
    durationDays: PREMIUM_PLAN.durationDays,
    phoneNumber: normalizedPhone,
    provider: 'halopesa',
    transactionRef: cleanRef || null,
    status,
    verifiedBy: null,
    verifiedAt: null,
    notes: null,
    createdAt: now,
  };

  return {
    ok: true,
    payment,
    halopesaEnabled,
    snapshot: getSubscriptionSnapshot(accountKey, params.userId, false),
  };
}

/**
 * Atomically approves a verified HaloPesa subscription payment ONCE.
 * Extends Premium expiry by 30 days from max(now, currentExpiresAt).
 */
export function approveSubscriptionPayment(
  actorEmail: string,
  paymentId: string,
  notes?: string
):
  | {
      ok: true;
      paymentId: string;
      accountKey: string;
      expiresAt: number;
      snapshot: SubscriptionSnapshot;
    }
  | { ok: false; status: number; error: string } {
  const cleanId = paymentId.trim();
  if (!cleanId) {
    return { ok: false, status: 400, error: 'Missing subscription payment ID.' };
  }

  const now = Date.now();
  let targetAccount = '';
  let nextExpiresAt = 0;

  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db
      .prepare(
        `SELECT id, account_key, amount_tsh, duration_days, status
         FROM subscription_payments
         WHERE id = ?`
      )
      .get(cleanId) as
      | {
          id: string;
          account_key: string;
          amount_tsh: number;
          duration_days: number;
          status: string;
        }
      | undefined;

    if (!row) {
      db.exec('ROLLBACK');
      return { ok: false, status: 404, error: 'Subscription payment record not found.' };
    }

    if (row.status === 'verified') {
      db.exec('ROLLBACK');
      return { ok: false, status: 409, error: 'This payment has already been verified.' };
    }

    if (row.status === 'rejected') {
      db.exec('ROLLBACK');
      return { ok: false, status: 409, error: 'This payment was previously rejected.' };
    }

    if (row.amount_tsh < PREMIUM_PLAN.priceTsh) {
      db.exec('ROLLBACK');
      return { ok: false, status: 400, error: 'Payment amount does not match Premium plan price.' };
    }

    targetAccount = row.account_key;
    const currentSub = readRawSubscription(targetAccount);
    const baseStart =
      currentSub?.plan === 'premium' && currentSub.expires_at && currentSub.expires_at > now
        ? currentSub.expires_at
        : now;
    const durationDays = row.duration_days > 0 ? row.duration_days : PREMIUM_PLAN.durationDays;
    nextExpiresAt = baseStart + durationDays * DAY_MS;
    const startedAt =
      currentSub?.plan === 'premium' &&
      currentSub.expires_at &&
      currentSub.expires_at > now &&
      currentSub.started_at
        ? currentSub.started_at
        : now;

    const cleanNotes = (notes || 'Verified HaloPesa transfer').trim().slice(0, 160);

    db.prepare(
      `UPDATE subscription_payments
       SET status = 'verified', verified_by = ?, verified_at = ?, notes = ?
       WHERE id = ? AND status != 'verified'`
    ).run(actorEmail, now, cleanNotes, cleanId);

    db.prepare(
      `INSERT INTO subscriptions (account_key, user_id, plan, status, started_at, expires_at, last_payment_id, updated_at)
       VALUES (?, NULL, 'premium', 'active', ?, ?, ?, ?)
       ON CONFLICT(account_key) DO UPDATE SET
         plan = 'premium',
         status = 'active',
         started_at = excluded.started_at,
         expires_at = excluded.expires_at,
         last_payment_id = excluded.last_payment_id,
         updated_at = excluded.updated_at`
    ).run(targetAccount, startedAt, nextExpiresAt, cleanId, now);

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Already rolled back
    }
    throw err;
  }

  logSecurityEvent(
    'subscription_payment_verified',
    actorEmail,
    `Verified ${cleanId} for ${targetAccount}; Premium active until ${new Date(nextExpiresAt).toISOString()}`
  );

  createNotification({
    accountKey: targetAccount,
    type: 'payment',
    title: 'Premium Activated (30 Days)',
    body: `Your HaloPesa payment of TZS 5,000 (${cleanId}) has been verified! Premium is active until ${new Date(nextExpiresAt).toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: 'numeric' })}.`,
    dedupeKey: `sub_ok:${cleanId}`,
  });

  return {
    ok: true,
    paymentId: cleanId,
    accountKey: targetAccount,
    expiresAt: nextExpiresAt,
    snapshot: getSubscriptionSnapshot(targetAccount, null, false),
  };
}

export function rejectSubscriptionPayment(
  actorEmail: string,
  paymentId: string,
  reason?: string
): { ok: true; paymentId: string } | { ok: false; status: number; error: string } {
  const cleanId = paymentId.trim();
  if (!cleanId) {
    return { ok: false, status: 400, error: 'Missing subscription payment ID.' };
  }

  const row = db
    .prepare('SELECT id, account_key, status FROM subscription_payments WHERE id = ?')
    .get(cleanId) as { id: string; account_key: string; status: string } | undefined;

  if (!row) {
    return { ok: false, status: 404, error: 'Subscription payment record not found.' };
  }
  if (row.status === 'verified') {
    return { ok: false, status: 409, error: 'Verified payments cannot be rejected.' };
  }

  const cleanReason = (reason || 'Payment could not be verified').trim().slice(0, 160);
  db.prepare(
    `UPDATE subscription_payments
     SET status = 'rejected', verified_by = ?, verified_at = ?, notes = ?
     WHERE id = ? AND status != 'verified'`
  ).run(actorEmail, Date.now(), cleanReason, cleanId);

  logSecurityEvent(
    'subscription_payment_rejected',
    actorEmail,
    `Rejected ${cleanId} for ${row.account_key}: ${cleanReason}`
  );

  createNotification({
    accountKey: row.account_key,
    type: 'payment',
    title: 'HaloPesa Payment Verification Declined',
    body: `Your request (${cleanId}) could not be verified: ${cleanReason}. Contact Support if you already sent TZS 5,000.`,
    dedupeKey: `sub_rej:${cleanId}`,
  });

  return { ok: true, paymentId: cleanId };
}

/**
 * Allows an active Premium user to voluntarily downgrade their account back to the Free plan.
 */
export function downgradeSubscriptionToFree(
  email: string,
  userId: string | null
): { ok: true; snapshot: SubscriptionSnapshot } {
  const accountKey = normalizeAccountKey(email);
  const now = Date.now();
  db.prepare(
    `INSERT INTO subscriptions (account_key, user_id, plan, status, started_at, expires_at, updated_at)
     VALUES (?, ?, 'free', 'free', NULL, NULL, ?)
     ON CONFLICT(account_key) DO UPDATE SET
       plan = 'free',
       status = 'free',
       expires_at = NULL,
       updated_at = excluded.updated_at`
  ).run(accountKey, userId, now);

  createNotification({
    accountKey,
    type: 'account',
    title: 'Switched to Free Plan',
    body: 'Your account has been downgraded to the Free plan (25 AI messages/day, 3 AI images/day). You can upgrade again anytime.',
    dedupeKey: `downgrade:${now}`,
  });

  logSecurityEvent('subscription_downgraded', accountKey, 'User downgraded subscription to Free plan');
  return { ok: true, snapshot: getSubscriptionSnapshot(accountKey, userId, false) };
}

export function getFounderSubscriptionsOverview() {
  const now = Date.now();
  const payments = db
    .prepare(
      `SELECT id, account_key AS accountKey, plan_id AS planId, amount_tsh AS amountTsh,
              duration_days AS durationDays, phone_number AS phoneNumber, provider,
              transaction_ref AS transactionRef, status, verified_by AS verifiedBy,
              verified_at AS verifiedAt, notes, created_at AS createdAt
       FROM subscription_payments
       ORDER BY CASE WHEN status = 'pending_verification' THEN 0 WHEN status = 'awaiting_provider' THEN 1 WHEN status = 'verified' THEN 2 ELSE 3 END, created_at DESC
       LIMIT 100`
    )
    .all() as unknown as SubscriptionPaymentRecord[];

  const rawSubs = db
    .prepare(
      `SELECT account_key AS accountKey, plan, status, started_at AS startedAt, expires_at AS expiresAt, updated_at AS updatedAt
       FROM subscriptions
       ORDER BY updated_at DESC
       LIMIT 100`
    )
    .all() as Array<{
    accountKey: string;
    plan: string;
    status: string;
    startedAt: number | null;
    expiresAt: number | null;
    updatedAt: number;
  }>;

  const subscribers = rawSubs.map((s) => {
    const active = s.plan === 'premium' && Boolean(s.expiresAt && s.expiresAt > now);
    return {
      accountKey: s.accountKey,
      plan: active ? 'premium' : 'free',
      status: active ? 'active' : s.expiresAt && s.expiresAt <= now ? 'expired' : s.status,
      startedAt: s.startedAt,
      expiresAt: s.expiresAt,
      updatedAt: s.updatedAt,
    };
  });

  const activePremiumCount = subscribers.filter((s) => s.plan === 'premium' && s.status === 'active').length;

  return {
    plans: { free: FREE_PLAN, premium: PREMIUM_PLAN },
    activePremiumCount,
    subscribers,
    payments,
  };
}
