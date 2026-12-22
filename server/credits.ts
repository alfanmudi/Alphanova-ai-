import crypto from 'node:crypto';
import { db, logSecurityEvent } from './db.ts';

export interface CreditPackage {
  id: 'pack_5' | 'pack_12' | 'pack_35';
  priceTsh: number;
  credits: number;
  popular?: boolean;
}

// Single source of truth for pricing & credit bundles (never trust client-sent prices/credits)
export const CREDIT_PACKAGES: readonly CreditPackage[] = [
  { id: 'pack_5', priceTsh: 1000, credits: 5 },
  { id: 'pack_12', priceTsh: 2000, credits: 12, popular: true },
  { id: 'pack_35', priceTsh: 5000, credits: 35 },
] as const;

export const FREE_DAILY_IMAGE_LIMIT = 3;
// Reasonable anti-abuse limit: max distinct accounts claiming free daily edits from the same IP per day
const MAX_FREE_ACCOUNTS_PER_IP_PER_DAY = 2;

export function getEastAfricaDateKey(timestamp = Date.now()): string {
  // Africa/Dar_es_Salaam (UTC+3, no DST) so "kesho" resets at local midnight EAT
  const eatOffsetMs = 3 * 60 * 60 * 1000;
  const shifted = new Date(timestamp + eatOffsetMs);
  return shifted.toISOString().slice(0, 10);
}

export function normalizeAccountKey(email: string): string {
  return email.trim().toLowerCase();
}

export function findCreditPackage(id: string): CreditPackage | null {
  return CREDIT_PACKAGES.find((pkg) => pkg.id === id) ?? null;
}

interface WalletRow {
  account_key: string;
  user_id: string | null;
  paid_credits: number;
  free_used_date: string | null;
  free_used_count: number;
  total_edits_succeeded: number;
  updated_at: number;
}

export interface CreditWalletSnapshot {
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

function ensureWalletRow(accountKey: string, userId: string | null): WalletRow {
  const existing = db
    .prepare(
      'SELECT account_key, user_id, paid_credits, free_used_date, free_used_count, total_edits_succeeded, updated_at FROM credit_wallets WHERE account_key = ?'
    )
    .get(accountKey) as WalletRow | undefined;

  if (existing) {
    if (!existing.user_id && userId) {
      db.prepare('UPDATE credit_wallets SET user_id = ?, updated_at = ? WHERE account_key = ?').run(
        userId,
        Date.now(),
        accountKey
      );
      return { ...existing, user_id: userId };
    }
    return existing;
  }

  const ts = Date.now();
  db.prepare(
    `INSERT INTO credit_wallets (account_key, user_id, paid_credits, free_used_date, free_used_count, total_edits_succeeded, updated_at)
     VALUES (?, ?, 0, NULL, 0, 0, ?)`
  ).run(accountKey, userId, ts);

  return {
    account_key: accountKey,
    user_id: userId,
    paid_credits: 0,
    free_used_date: null,
    free_used_count: 0,
    total_edits_succeeded: 0,
    updated_at: ts,
  };
}

function isIpFreeLimitReached(ipKey: string, accountKey: string, today: string): boolean {
  const cleanIp = ipKey.trim() || 'unknown';
  const alreadyClaimed = db
    .prepare(
      'SELECT 1 FROM free_daily_ip_claims WHERE ip_key = ? AND claim_date = ? AND account_key = ?'
    )
    .get(cleanIp, today, accountKey);

  if (alreadyClaimed) return false;

  const row = db
    .prepare('SELECT COUNT(DISTINCT account_key) AS cnt FROM free_daily_ip_claims WHERE ip_key = ? AND claim_date = ?')
    .get(cleanIp, today) as { cnt: number };

  return (row?.cnt ?? 0) >= MAX_FREE_ACCOUNTS_PER_IP_PER_DAY;
}

export function getCreditWalletSnapshot(
  email: string,
  userId: string | null,
  ipKey = 'unknown',
  dailyLimitOverride?: number
): CreditWalletSnapshot {
  const accountKey = normalizeAccountKey(email);
  const wallet = ensureWalletRow(accountKey, userId);
  const today = getEastAfricaDateKey();
  const effectiveDailyLimit =
    typeof dailyLimitOverride === 'number' && dailyLimitOverride > 0
      ? Math.floor(dailyLimitOverride)
      : FREE_DAILY_IMAGE_LIMIT;
  const freeUsedToday = wallet.free_used_date === today ? wallet.free_used_count : 0;
  const ipDailyLimitReached =
    effectiveDailyLimit <= FREE_DAILY_IMAGE_LIMIT
      ? isIpFreeLimitReached(ipKey, accountKey, today)
      : false;
  const rawFreeRemaining = Math.max(0, effectiveDailyLimit - freeUsedToday);
  const freeRemainingToday = ipDailyLimitReached ? 0 : rawFreeRemaining;
  const paidCredits = Math.max(0, wallet.paid_credits);

  const recentTransactions = db
    .prepare(
      `SELECT id, delta, source, note, created_at AS createdAt
       FROM credit_transactions
       WHERE account_key = ?
       ORDER BY created_at DESC
       LIMIT 10`
    )
    .all(accountKey) as Array<{
    id: number;
    delta: number;
    source: string;
    note: string | null;
    createdAt: number;
  }>;

  return {
    accountKey,
    paidCredits,
    freeDailyLimit: effectiveDailyLimit,
    freeUsedToday,
    freeRemainingToday,
    totalAvailable: paidCredits + freeRemainingToday,
    dailyResetDate: today,
    ipDailyLimitReached,
    totalEditsSucceeded: wallet.total_edits_succeeded,
    recentTransactions,
  };
}

export function checkCanEditImage(
  email: string,
  userId: string | null,
  ipKey: string,
  dailyLimitOverride?: number
): { allowed: boolean; source: 'free_daily' | 'paid_edit' | null; wallet: CreditWalletSnapshot } {
  const wallet = getCreditWalletSnapshot(email, userId, ipKey, dailyLimitOverride);
  if (wallet.freeRemainingToday > 0) {
    return { allowed: true, source: 'free_daily', wallet };
  }
  if (wallet.paidCredits > 0) {
    return { allowed: true, source: 'paid_edit', wallet };
  }
  return { allowed: false, source: null, wallet };
}

/**
 * Deducts exactly 1 credit ONLY after an image edit completes successfully.
 * Uses free daily credit first, then paid credits atomically.
 */
export function commitSuccessfulImageEditCredit(
  email: string,
  userId: string | null,
  ipKey: string,
  note = 'Image edit completed',
  dailyLimitOverride?: number
):
  | { ok: true; usedSource: 'free_daily' | 'paid_edit'; wallet: CreditWalletSnapshot }
  | { ok: false; status: number; error: string; wallet: CreditWalletSnapshot } {
  const accountKey = normalizeAccountKey(email);
  const cleanIp = ipKey.trim() || 'unknown';
  const today = getEastAfricaDateKey();
  const ts = Date.now();
  const effectiveDailyLimit =
    typeof dailyLimitOverride === 'number' && dailyLimitOverride > 0
      ? Math.floor(dailyLimitOverride)
      : FREE_DAILY_IMAGE_LIMIT;

  db.exec('BEGIN IMMEDIATE');
  try {
    const wallet = ensureWalletRow(accountKey, userId);
    const freeUsedToday = wallet.free_used_date === today ? wallet.free_used_count : 0;
    const ipBlocked =
      effectiveDailyLimit <= FREE_DAILY_IMAGE_LIMIT
        ? isIpFreeLimitReached(cleanIp, accountKey, today)
        : false;

    if (freeUsedToday < effectiveDailyLimit && !ipBlocked) {
      db.prepare(
        `UPDATE credit_wallets
         SET free_used_date = ?, free_used_count = ?, total_edits_succeeded = total_edits_succeeded + 1, updated_at = ?
         WHERE account_key = ?`
      ).run(today, freeUsedToday + 1, ts, accountKey);

      db.prepare(
        `INSERT OR IGNORE INTO free_daily_ip_claims (ip_key, claim_date, account_key, created_at)
         VALUES (?, ?, ?, ?)`
      ).run(cleanIp, today, accountKey, ts);

      db.prepare(
        `INSERT INTO credit_transactions (account_key, delta, source, note, actor_email, created_at)
         VALUES (?, 0, 'free_daily', ?, ?, ?)`
      ).run(accountKey, note.slice(0, 120), accountKey, ts);

      db.exec('COMMIT');
      return {
        ok: true,
        usedSource: 'free_daily',
        wallet: getCreditWalletSnapshot(accountKey, userId, cleanIp, effectiveDailyLimit),
      };
    }

    if (wallet.paid_credits > 0) {
      db.prepare(
        `UPDATE credit_wallets
         SET paid_credits = paid_credits - 1, total_edits_succeeded = total_edits_succeeded + 1, updated_at = ?
         WHERE account_key = ? AND paid_credits > 0`
      ).run(ts, accountKey);

      db.prepare(
        `INSERT INTO credit_transactions (account_key, delta, source, note, actor_email, created_at)
         VALUES (?, -1, 'paid_edit', ?, ?, ?)`
      ).run(accountKey, note.slice(0, 120), accountKey, ts);

      db.exec('COMMIT');
      return {
        ok: true,
        usedSource: 'paid_edit',
        wallet: getCreditWalletSnapshot(accountKey, userId, cleanIp, effectiveDailyLimit),
      };
    }

    db.exec('ROLLBACK');
    return {
      ok: false,
      status: 402,
      error: ipBlocked
        ? 'Kikomo cha picha za bure kwa leo kwenye mtandao huu kimefikiwa. Nunua kifurushi cha credits au panda Premium kuendelea.'
        : 'Huna credit wala picha ya bure kwa leo. Chagua kifurushi cha credits au panda Premium kuendelea.',
      wallet: getCreditWalletSnapshot(accountKey, userId, cleanIp, effectiveDailyLimit),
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

export function grantCreditsByFounder(
  founderEmail: string,
  targetEmail: string,
  creditsToAdd: number,
  note: string
):
  | { ok: true; wallet: CreditWalletSnapshot }
  | { ok: false; status: number; error: string } {
  const normalizedTarget = normalizeAccountKey(targetEmail);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedTarget)) {
    return { ok: false, status: 400, error: 'Please provide a valid user email address.' };
  }

  const amount = Math.floor(Number(creditsToAdd));
  if (!Number.isFinite(amount) || amount < 1 || amount > 1000) {
    return { ok: false, status: 400, error: 'Credits amount must be between 1 and 1000.' };
  }

  const cleanNote = (note || 'Manual HaloPesa top-up').trim().slice(0, 160);
  const ts = Date.now();

  db.exec('BEGIN IMMEDIATE');
  try {
    ensureWalletRow(normalizedTarget, null);
    db.prepare(
      `UPDATE credit_wallets
       SET paid_credits = paid_credits + ?, updated_at = ?
       WHERE account_key = ?`
    ).run(amount, ts, normalizedTarget);

    db.prepare(
      `INSERT INTO credit_transactions (account_key, delta, source, note, actor_email, created_at)
       VALUES (?, ?, 'founder_grant', ?, ?, ?)`
    ).run(normalizedTarget, amount, cleanNote, founderEmail, ts);

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback error
    }
    throw err;
  }

  logSecurityEvent(
    'founder_credit_grant',
    founderEmail,
    `Added +${amount} credits to ${normalizedTarget} (${cleanNote})`
  );

  return {
    ok: true,
    wallet: getCreditWalletSnapshot(normalizedTarget, null, 'founder'),
  };
}

export function normalizeTzPhone(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, '').trim();
  const normalized = digits.startsWith('+') ? digits.slice(1) : digits;
  if (/^0[67]\d{8}$/.test(normalized)) {
    return `255${normalized.slice(1)}`;
  }
  if (/^255[67]\d{8}$/.test(normalized)) {
    return normalized;
  }
  return null;
}

export function createPendingPaymentRequest(params: {
  email: string;
  packageId: string;
  phoneNumber: string;
  provider: 'halopesa' | 'selcom' | 'pesapal' | 'pending_integration';
  transactionRef?: string;
}):
  | {
      ok: true;
      requestId: string;
      pkg: CreditPackage;
      phoneNumber: string;
      provider: 'halopesa' | 'selcom' | 'pesapal' | 'pending_integration';
      transactionRef: string | null;
      status: 'pending_verification' | 'coming_soon';
    }
  | { ok: false; status: number; error: string } {
  const pkg = findCreditPackage(params.packageId);
  if (!pkg) {
    return { ok: false, status: 400, error: 'Invalid credit package selected.' };
  }

  const normalizedPhone = normalizeTzPhone(params.phoneNumber);
  if (!normalizedPhone) {
    return {
      ok: false,
      status: 400,
      error: 'Please enter a valid Tanzanian mobile money number (e.g. 062X XXX XXX or 07XX XXX XXX).',
    };
  }

  const cleanRef = (params.transactionRef ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, 40);

  const status: 'pending_verification' | 'coming_soon' =
    params.provider === 'halopesa' ? 'pending_verification' : 'coming_soon';

  const accountKey = normalizeAccountKey(params.email);
  const requestId = `${params.provider === 'halopesa' ? 'hp' : 'pay'}_${crypto.randomUUID().slice(0, 12)}`;
  db.prepare(
    `INSERT INTO payment_requests (id, account_key, package_id, amount_tsh, credits_count, phone_number, provider, status, transaction_ref, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    requestId,
    accountKey,
    pkg.id,
    pkg.priceTsh,
    pkg.credits,
    normalizedPhone,
    params.provider,
    status,
    cleanRef || null,
    Date.now()
  );

  return {
    ok: true,
    requestId,
    pkg,
    phoneNumber: normalizedPhone,
    provider: params.provider,
    transactionRef: cleanRef || null,
    status,
  };
}

/**
 * Atomically approves a pending payment request (e.g. HaloPesa) ONLY once.
 * Prevents double-granting credits if Founder clicks twice or webhook replays.
 */
export function approvePaymentRequestByFounder(
  actorEmail: string,
  requestId: string
):
  | { ok: true; wallet: CreditWalletSnapshot; creditsAdded: number; accountKey: string }
  | { ok: false; status: number; error: string } {
  const cleanId = requestId.trim();
  if (!cleanId) {
    return { ok: false, status: 400, error: 'Missing payment request ID.' };
  }

  const ts = Date.now();
  let targetAccount = '';
  let creditsCount = 0;

  db.exec('BEGIN IMMEDIATE');
  try {
    const reqRow = db
      .prepare(
        `SELECT id, account_key, credits_count, provider, status, transaction_ref
         FROM payment_requests
         WHERE id = ?`
      )
      .get(cleanId) as
      | {
          id: string;
          account_key: string;
          credits_count: number;
          provider: string;
          status: string;
          transaction_ref: string | null;
        }
      | undefined;

    if (!reqRow) {
      db.exec('ROLLBACK');
      return { ok: false, status: 404, error: 'Payment request not found.' };
    }

    if (reqRow.status === 'approved') {
      db.exec('ROLLBACK');
      return { ok: false, status: 409, error: 'This payment request has already been approved.' };
    }

    targetAccount = reqRow.account_key;
    creditsCount = reqRow.credits_count;

    ensureWalletRow(targetAccount, null);

    db.prepare(
      `UPDATE payment_requests SET status = 'approved' WHERE id = ? AND status != 'approved'`
    ).run(cleanId);

    db.prepare(
      `UPDATE credit_wallets
       SET paid_credits = paid_credits + ?, updated_at = ?
       WHERE account_key = ?`
    ).run(creditsCount, ts, targetAccount);

    const refSuffix = reqRow.transaction_ref ? ` | Ref ${reqRow.transaction_ref}` : '';
    const note = `${reqRow.provider.toUpperCase()} verified (${cleanId}${refSuffix})`;

    db.prepare(
      `INSERT INTO credit_transactions (account_key, delta, source, note, actor_email, created_at)
       VALUES (?, ?, 'halopesa_verified', ?, ?, ?)`
    ).run(targetAccount, creditsCount, note.slice(0, 160), actorEmail, ts);

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback error
    }
    throw err;
  }

  logSecurityEvent(
    'payment_request_approved',
    actorEmail,
    `Approved ${cleanId}: +${creditsCount} credits to ${targetAccount}`
  );

  return {
    ok: true,
    accountKey: targetAccount,
    creditsAdded: creditsCount,
    wallet: getCreditWalletSnapshot(targetAccount, null, 'founder'),
  };
}

export function getFounderCreditsOverview() {
  const today = getEastAfricaDateKey();
  const wallets = db
    .prepare(
      `SELECT account_key AS accountKey, paid_credits AS paidCredits, free_used_date AS freeUsedDate,
              free_used_count AS freeUsedCount, total_edits_succeeded AS totalEditsSucceeded, updated_at AS updatedAt
       FROM credit_wallets
       ORDER BY updated_at DESC
       LIMIT 100`
    )
    .all() as Array<{
    accountKey: string;
    paidCredits: number;
    freeUsedDate: string | null;
    freeUsedCount: number;
    totalEditsSucceeded: number;
    updatedAt: number;
  }>;

  const formattedWallets = wallets.map((w) => ({
    accountKey: w.accountKey,
    paidCredits: w.paidCredits,
    freeUsedToday: w.freeUsedDate === today ? w.freeUsedCount : 0,
    totalEditsSucceeded: w.totalEditsSucceeded,
    updatedAt: w.updatedAt,
  }));

  const pendingRequests = db
    .prepare(
      `SELECT id, account_key AS accountKey, package_id AS packageId, amount_tsh AS amountTsh,
              credits_count AS creditsCount, phone_number AS phoneNumber, provider, status,
              transaction_ref AS transactionRef, created_at AS createdAt
       FROM payment_requests
       ORDER BY CASE WHEN status = 'pending_verification' THEN 0 WHEN status = 'coming_soon' THEN 1 ELSE 2 END, created_at DESC
       LIMIT 50`
    )
    .all() as Array<{
    id: string;
    accountKey: string;
    packageId: string;
    amountTsh: number;
    creditsCount: number;
    phoneNumber: string;
    provider: string;
    status: string;
    transactionRef: string | null;
    createdAt: number;
  }>;

  return { wallets: formattedWallets, pendingRequests };
}
