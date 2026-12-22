import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { db, getAppSettings, logSecurityEvent, pingDatabase } from './db.ts';

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function getFirebaseAppletConfig(): FirebaseAppletConfig | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    if (!parsed.projectId || parsed.projectId === 'remixed-project-id') return null;
    return parsed;
  } catch {
    return null;
  }
}

let cachedFirebaseCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedFirebaseCerts && now < cachedFirebaseCerts.expiresAt) {
    return cachedFirebaseCerts.certs;
  }

  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public certificates (${res.status})`);
  }
  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;

  cachedFirebaseCerts = {
    certs,
    expiresAt: now + Math.max(60_000, ttlMs),
  };
  return certs;
}

export const FOUNDER_PROFILE = {
  fullName: 'Alfan Mudi',
  roleTitle: 'Founder & Creator',
  project: 'ALPHANOVA AI',
} as const;

export function getFounderEmail(): string {
  const configured = process.env.FOUNDER_EMAIL?.trim().toLowerCase();
  return configured || 'alfanmudi02@gmail.com';
}

function getEnvFounderAccessCode(): string {
  return process.env.FOUNDER_ACCESS_CODE?.trim() || '';
}

const SESSION_SECRET =
  process.env.AUTH_TOKEN_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const SERVER_STARTED_AT = Date.now();

export type AccountRole = 'founder' | 'user';
export type AccountStatus = 'active' | 'suspended';

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: AccountRole;
  roleTitle: string;
  status: AccountStatus;
  isFounder: boolean;
  preferredLanguage: 'en' | 'sw';
  authProvider?: 'firebase' | 'local';
}

interface DbUserRow {
  id: string;
  email: string;
  full_name: string;
  role: string;
  status: string;
  preferred_language: string;
  salt: string;
  password_hash: string;
  created_at: number;
  last_active_at: number;
}

interface DbFounderRow {
  id: number;
  email: string;
  salt: string;
  password_hash: string;
  preferred_language: string;
  claimed_at: number;
  last_active_at: number;
}

interface TokenPayload {
  sub: string;
  email: string;
  role: AccountRole;
  fcv?: boolean;
  iat: number;
  exp: number;
}

const FOUNDER_LOGIN_WINDOW_MS = 10 * 60 * 1000;
const MAX_FOUNDER_FAILURES_PER_KEY = 5;
const MAX_FOUNDER_FAILURES_GLOBAL = 15;
const founderFailureMap = new Map<string, number[]>();
let founderGlobalFailures: number[] = [];

function pruneOldTimestamps(list: number[], now: number): number[] {
  const cutoff = now - FOUNDER_LOGIN_WINDOW_MS;
  return list.filter((ts) => ts > cutoff);
}

function checkFounderRateLimit(clientKey: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  founderGlobalFailures = pruneOldTimestamps(founderGlobalFailures, now);
  const ipKey = clientKey || 'unknown';
  const ipList = pruneOldTimestamps(founderFailureMap.get(ipKey) ?? [], now);
  if (ipList.length === 0) {
    founderFailureMap.delete(ipKey);
  } else {
    founderFailureMap.set(ipKey, ipList);
  }

  if (ipList.length >= MAX_FOUNDER_FAILURES_PER_KEY) {
    const oldest = ipList[0];
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((oldest + FOUNDER_LOGIN_WINDOW_MS - now) / 1000)),
    };
  }

  if (founderGlobalFailures.length >= MAX_FOUNDER_FAILURES_GLOBAL) {
    const oldest = founderGlobalFailures[0];
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((oldest + FOUNDER_LOGIN_WINDOW_MS - now) / 1000)),
    };
  }

  return { allowed: true, retryAfterSec: 0 };
}

function recordFounderFailure(clientKey: string): void {
  const now = Date.now();
  const ipKey = clientKey || 'unknown';
  const ipList = pruneOldTimestamps(founderFailureMap.get(ipKey) ?? [], now);
  ipList.push(now);
  founderFailureMap.set(ipKey, ipList);
  founderGlobalFailures = pruneOldTimestamps(founderGlobalFailures, now);
  founderGlobalFailures.push(now);
}

function clearFounderFailures(clientKey: string): void {
  founderFailureMap.delete(clientKey || 'unknown');
}

function hashSecret(secret: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyHashedSecret(secret: string, salt: string, expectedHashHex: string): boolean {
  const derived = crypto.scryptSync(secret, salt, 64);
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function getClaimedFounderRow(): DbFounderRow | undefined {
  return db
    .prepare('SELECT id, email, salt, password_hash, preferred_language, claimed_at, last_active_at FROM founder_credential WHERE id = 1')
    .get() as DbFounderRow | undefined;
}

export function signAuthToken(user: AuthenticatedUser, options?: { founderCodeVerified?: boolean }): string {
  const now = Date.now();
  const payload: TokenPayload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    ...(user.role === 'founder' && options?.founderCodeVerified ? { fcv: true } : {}),
    iat: now,
    exp: now + TOKEN_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${sig}`;
}

export function verifyAuthToken(token: string): AuthenticatedUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  const sigBufA = Buffer.from(providedSig, 'utf8');
  const sigBufB = Buffer.from(expectedSig, 'utf8');
  if (sigBufA.length !== sigBufB.length || !crypto.timingSafeEqual(sigBufA, sigBufB)) {
    return null;
  }

  let payload: TokenPayload;
  try {
    payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as TokenPayload;
  } catch {
    return null;
  }

  if (
    !payload ||
    typeof payload.sub !== 'string' ||
    typeof payload.email !== 'string' ||
    typeof payload.exp !== 'number' ||
    Date.now() > payload.exp
  ) {
    return null;
  }

  const founderEmail = getFounderEmail();
  if (payload.role === 'founder') {
    if (
      payload.sub !== 'founder:alfan-mudi' ||
      payload.email !== founderEmail ||
      payload.fcv !== true
    ) {
      return null;
    }
    const founderRow = getClaimedFounderRow();
    return {
      id: 'founder:alfan-mudi',
      email: founderEmail,
      fullName: FOUNDER_PROFILE.fullName,
      role: 'founder',
      roleTitle: FOUNDER_PROFILE.roleTitle,
      status: 'active',
      isFounder: true,
      preferredLanguage: founderRow?.preferred_language === 'sw' ? 'sw' : 'en',
    };
  }

  const account = db
    .prepare(
      'SELECT id, email, full_name, role, status, preferred_language FROM users WHERE email = ? AND id = ?'
    )
    .get(payload.email, payload.sub) as
    | Pick<DbUserRow, 'id' | 'email' | 'full_name' | 'role' | 'status' | 'preferred_language'>
    | undefined;

  if (!account || account.status !== 'active') {
    return null;
  }

  return {
    id: account.id,
    email: account.email,
    fullName: account.full_name,
    role: 'user',
    roleTitle: 'Member',
    status: 'active',
    isFounder: false,
    preferredLanguage: account.preferred_language === 'sw' ? 'sw' : 'en',
  };
}

export async function verifyFirebaseIdToken(token: string): Promise<AuthenticatedUser | null> {
  const fbConfig = getFirebaseAppletConfig();
  if (!fbConfig?.projectId) return null;

  const segments = token.split('.');
  if (segments.length !== 3) return null;

  const [headerB64, payloadB64, signatureB64] = segments;
  if (!headerB64 || !payloadB64 || !signatureB64) return null;

  let header: { alg?: string; kid?: string };
  let payload: {
    iss?: string;
    aud?: string;
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
  };

  try {
    header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return null;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (
    payload.aud !== fbConfig.projectId ||
    payload.iss !== `https://securetoken.google.com/${fbConfig.projectId}` ||
    typeof payload.sub !== 'string' ||
    payload.sub.length === 0 ||
    payload.sub.length > 128 ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 300
  ) {
    return null;
  }

  try {
    const certs = await getFirebasePublicCerts();
    const pem = certs[header.kid];
    if (!pem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const valid = verifier.verify(pem, Buffer.from(signatureB64, 'base64url'));
    if (!valid) return null;
  } catch {
    return null;
  }

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';

  // Never grant founder privileges solely from a Google/Firebase email match.
  // Founder access ALWAYS requires verifying the backend secret founder code first.
  return {
    id: payload.sub,
    email,
    fullName:
      typeof payload.name === 'string' && payload.name.trim()
        ? payload.name.trim().slice(0, 80)
        : email.split('@')[0] || 'ALPHANOVA User',
    role: 'user',
    roleTitle: 'Member',
    status: 'active',
    isFounder: false,
    preferredLanguage: 'en',
    authProvider: 'firebase',
  };
}

export async function verifyAuthTokenAsync(token: string): Promise<AuthenticatedUser | null> {
  const parts = token.split('.');
  if (parts.length === 2) {
    const localUser = verifyAuthToken(token);
    return localUser ? { ...localUser, authProvider: 'local' } : null;
  }
  if (parts.length === 3) {
    return verifyFirebaseIdToken(token);
  }
  return null;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

export interface RequestWithAuth extends Request {
  authUser?: AuthenticatedUser;
}

export function requireAuth(req: RequestWithAuth, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  void verifyAuthTokenAsync(token)
    .then((user) => {
      if (!user) {
        res.status(401).json({ error: 'Invalid, expired, or suspended session token.' });
        return;
      }
      req.authUser = user;
      next();
    })
    .catch(() => {
      res.status(401).json({ error: 'Authentication verification failed.' });
    });
}

export function requireFounder(req: RequestWithAuth, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (
      !req.authUser ||
      !req.authUser.isFounder ||
      req.authUser.role !== 'founder' ||
      req.authUser.authProvider !== 'local'
    ) {
      logSecurityEvent(
        'unauthorized_founder_access',
        req.authUser?.email ?? null,
        `Blocked access to ${req.path}`
      );
      res.status(403).json({
        error:
          'Founder secret code verification required. Please sign in via Founder Sign-In.',
      });
      return;
    }
    next();
  });
}

export function getFounderSetupStatus() {
  const envCodeConfigured = getEnvFounderAccessCode().length > 0;
  const claimedRow = getClaimedFounderRow();
  return {
    envConfigured: envCodeConfigured,
    claimed: Boolean(claimedRow),
    readyForLogin: envCodeConfigured || Boolean(claimedRow),
    needsFirstRunClaim: !envCodeConfigured && !claimedRow,
    founderEmail: getFounderEmail(),
  };
}

export function claimFounderCredential(
  email: string,
  passcode: string,
  clientKey = 'unknown'
): { ok: true; user: AuthenticatedUser; token: string } | { ok: false; status: number; error: string } {
  const rate = checkFounderRateLimit(clientKey);
  if (!rate.allowed) {
    return {
      ok: false,
      status: 429,
      error: `Too many failed attempts. Please wait ${rate.retryAfterSec}s and try again.`,
    };
  }

  const normalizedEmail = email.trim().toLowerCase();
  const founderEmail = getFounderEmail();

  if (normalizedEmail !== founderEmail) {
    recordFounderFailure(clientKey);
    logSecurityEvent('unauthorized_founder_claim', normalizedEmail, 'Non-founder email attempted founder claim');
    return {
      ok: false,
      status: 403,
      error: 'Only the designated ALPHANOVA AI founder account can claim founder credentials.',
    };
  }

  const existingClaim = getClaimedFounderRow();
  if (getEnvFounderAccessCode().length > 0 || existingClaim) {
    return {
      ok: false,
      status: 409,
      error: 'Founder credentials are already configured. Please sign in instead.',
    };
  }

  if (passcode.length < 8) {
    return {
      ok: false,
      status: 400,
      error: 'Founder access passcode must be at least 8 characters long.',
    };
  }

  const { salt, hash } = hashSecret(passcode);
  const ts = Date.now();
  db.prepare(
    'INSERT INTO founder_credential (id, email, salt, password_hash, preferred_language, claimed_at, last_active_at) VALUES (1, ?, ?, ?, ?, ?, ?)'
  ).run(founderEmail, salt, hash, 'en', ts, ts);

  clearFounderFailures(clientKey);
  const user: AuthenticatedUser = {
    id: 'founder:alfan-mudi',
    email: founderEmail,
    fullName: FOUNDER_PROFILE.fullName,
    role: 'founder',
    roleTitle: FOUNDER_PROFILE.roleTitle,
    status: 'active',
    isFounder: true,
    preferredLanguage: 'en',
    authProvider: 'local',
  };

  return { ok: true, user, token: signAuthToken(user, { founderCodeVerified: true }) };
}

export function authenticateFounder(
  email: string,
  passcode: string,
  clientKey = 'unknown'
): { ok: true; user: AuthenticatedUser; token: string } | { ok: false; status: number; error: string } {
  const rate = checkFounderRateLimit(clientKey);
  if (!rate.allowed) {
    logSecurityEvent('failed_founder_login', email.trim().toLowerCase() || null, 'Rate limited founder login attempt');
    return {
      ok: false,
      status: 429,
      error: `Too many failed attempts. Please wait ${rate.retryAfterSec}s before trying again.`,
    };
  }

  const normalizedEmail = email.trim().toLowerCase();
  const founderEmail = getFounderEmail();
  const envCode = getEnvFounderAccessCode();
  const claimedRow = getClaimedFounderRow();

  if (envCode.length === 0 && !claimedRow) {
    return {
      ok: false,
      status: 409,
      error: 'Founder secret code has not been configured yet. Complete first-run founder setup first.',
    };
  }

  const emailMatches = timingSafeStringEqual(normalizedEmail, founderEmail);
  let codeMatches = false;

  if (envCode.length > 0) {
    codeMatches = timingSafeStringEqual(passcode, envCode);
  } else if (claimedRow) {
    codeMatches = verifyHashedSecret(passcode, claimedRow.salt, claimedRow.password_hash);
  }

  if (!emailMatches || !codeMatches) {
    recordFounderFailure(clientKey);
    logSecurityEvent(
      'failed_founder_login',
      normalizedEmail || null,
      emailMatches ? 'Invalid founder secret code' : 'Unrecognized founder email'
    );
    return {
      ok: false,
      status: 401,
      error: 'Invalid founder email or secret founder code.',
    };
  }

  clearFounderFailures(clientKey);
  if (claimedRow) {
    db.prepare('UPDATE founder_credential SET last_active_at = ? WHERE id = 1').run(Date.now());
  }

  const user: AuthenticatedUser = {
    id: 'founder:alfan-mudi',
    email: founderEmail,
    fullName: FOUNDER_PROFILE.fullName,
    role: 'founder',
    roleTitle: FOUNDER_PROFILE.roleTitle,
    status: 'active',
    isFounder: true,
    preferredLanguage: claimedRow?.preferred_language === 'sw' ? 'sw' : 'en',
    authProvider: 'local',
  };

  return { ok: true, user, token: signAuthToken(user, { founderCodeVerified: true }) };
}

const REGISTER_WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_REGISTRATIONS_PER_IP_PER_DAY = 3;
const registrationHistoryByIp = new Map<string, number[]>();

function checkRegistrationIpLimit(clientKey: string): boolean {
  const now = Date.now();
  const key = clientKey || 'unknown';
  const recent = (registrationHistoryByIp.get(key) ?? []).filter(
    (ts) => now - ts < REGISTER_WINDOW_MS
  );
  if (recent.length === 0) {
    registrationHistoryByIp.delete(key);
  } else {
    registrationHistoryByIp.set(key, recent);
  }
  return recent.length < MAX_REGISTRATIONS_PER_IP_PER_DAY;
}

function recordRegistrationForIp(clientKey: string): void {
  const now = Date.now();
  const key = clientKey || 'unknown';
  const recent = (registrationHistoryByIp.get(key) ?? []).filter(
    (ts) => now - ts < REGISTER_WINDOW_MS
  );
  recent.push(now);
  registrationHistoryByIp.set(key, recent);
}

export function registerOrdinaryUser(
  fullName: string,
  email: string,
  password: string,
  preferredLanguage: 'en' | 'sw',
  clientKey = 'unknown'
): { ok: true; user: AuthenticatedUser; token: string } | { ok: false; status: number; error: string } {
  const settings = getAppSettings();
  if (!settings.allowRegistrations) {
    return {
      ok: false,
      status: 403,
      error: 'New user registrations are currently paused by the administrator.',
    };
  }

  if (!checkRegistrationIpLimit(clientKey)) {
    logSecurityEvent(
      'registration_rate_limited',
      email.trim().toLowerCase() || null,
      'Exceeded daily account registration limit from same IP'
    );
    return {
      ok: false,
      status: 429,
      error:
        preferredLanguage === 'sw'
          ? 'Kikomo cha kufungua akaunti mpya kutoka kwenye mtandao huu kwa leo kimefikiwa. Tafadhali jaribu kesho au tumia akaunti yako iliyopo.'
          : 'Too many accounts created from this network today. Please try again tomorrow or sign in to your existing account.',
    };
  }

  const cleanedName = fullName.trim();
  const normalizedEmail = email.trim().toLowerCase();

  if (cleanedName.length < 2 || cleanedName.length > 80) {
    return { ok: false, status: 400, error: 'Please provide a full name (2–80 characters).' };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return { ok: false, status: 400, error: 'Please provide a valid email address.' };
  }

  if (normalizedEmail === getFounderEmail()) {
    logSecurityEvent('blocked_privilege_claim', normalizedEmail, 'Attempted ordinary registration with founder email');
    return {
      ok: false,
      status: 403,
      error: 'This email is reserved for the verified Founder account. Use Founder Sign-In.',
    };
  }

  if (password.length < 6) {
    return { ok: false, status: 400, error: 'Password must be at least 6 characters.' };
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    return { ok: false, status: 409, error: 'An account with this email already exists.' };
  }

  const { salt, hash } = hashSecret(password);
  const ts = Date.now();
  const userId = `user:${crypto.randomUUID()}`;
  const lang = preferredLanguage === 'sw' ? 'sw' : 'en';

  db.prepare(
    `INSERT INTO users (id, email, full_name, role, status, preferred_language, salt, password_hash, created_at, last_active_at)
     VALUES (?, ?, ?, 'user', 'active', ?, ?, ?, ?, ?)`
  ).run(userId, normalizedEmail, cleanedName, lang, salt, hash, ts, ts);

  recordRegistrationForIp(clientKey);

  const user: AuthenticatedUser = {
    id: userId,
    email: normalizedEmail,
    fullName: cleanedName,
    role: 'user',
    roleTitle: 'Member',
    status: 'active',
    isFounder: false,
    preferredLanguage: lang,
  };

  return { ok: true, user, token: signAuthToken(user) };
}

export function loginOrdinaryUser(
  email: string,
  password: string
): { ok: true; user: AuthenticatedUser; token: string } | { ok: false; status: number; error: string } {
  const normalizedEmail = email.trim().toLowerCase();
  if (normalizedEmail === getFounderEmail()) {
    return {
      ok: false,
      status: 403,
      error: 'Please use Founder Sign-In for the founder account.',
    };
  }

  const account = db
    .prepare(
      'SELECT id, email, full_name, role, status, preferred_language, salt, password_hash FROM users WHERE email = ?'
    )
    .get(normalizedEmail) as DbUserRow | undefined;

  if (!account || !verifyHashedSecret(password, account.salt, account.password_hash)) {
    return { ok: false, status: 401, error: 'Invalid email or password.' };
  }

  if (account.status !== 'active') {
    logSecurityEvent('suspended_login_blocked', normalizedEmail, 'Suspended user attempted sign-in');
    return {
      ok: false,
      status: 403,
      error: 'Your account has been suspended by the administrator.',
    };
  }

  db.prepare('UPDATE users SET last_active_at = ? WHERE id = ?').run(Date.now(), account.id);

  const user: AuthenticatedUser = {
    id: account.id,
    email: account.email,
    fullName: account.full_name,
    role: 'user',
    roleTitle: 'Member',
    status: 'active',
    isFounder: false,
    preferredLanguage: account.preferred_language === 'sw' ? 'sw' : 'en',
  };

  return { ok: true, user, token: signAuthToken(user) };
}

export function touchUserActivity(userId: string): void {
  if (userId === 'founder:alfan-mudi') {
    db.prepare('UPDATE founder_credential SET last_active_at = ? WHERE id = 1').run(Date.now());
  } else {
    db.prepare('UPDATE users SET last_active_at = ? WHERE id = ?').run(Date.now(), userId);
  }
}

export function updateUserProfileSafe(
  authUser: AuthenticatedUser,
  body: Record<string, unknown>
): { ok: true; user: AuthenticatedUser } | { ok: false; status: number; error: string } {
  const forbiddenKeys = [
    'role',
    'isFounder',
    'roleTitle',
    'founder',
    'privileges',
    'admin',
    'isAdmin',
    'status',
    'plan',
    'subscription',
    'subscriptionStatus',
    'isPremium',
    'hasPremiumBadge',
    'expiresAt',
    'premiumExpiresAt',
  ];
  for (const key of forbiddenKeys) {
    if (key in body) {
      logSecurityEvent(
        'blocked_privilege_claim',
        authUser.email,
        `Attempted profile mutation with forbidden field: ${key}`
      );
      return {
        ok: false,
        status: 403,
        error: 'Founder privileges and account status cannot be claimed or modified through profile updates.',
      };
    }
  }

  const nextLang =
    body.preferredLanguage === 'sw'
      ? 'sw'
      : body.preferredLanguage === 'en'
      ? 'en'
      : authUser.preferredLanguage;

  if (authUser.isFounder) {
    const claimedRow = getClaimedFounderRow();
    if (claimedRow) {
      db.prepare('UPDATE founder_credential SET preferred_language = ?, last_active_at = ? WHERE id = 1').run(
        nextLang,
        Date.now()
      );
    }
    return {
      ok: true,
      user: {
        ...authUser,
        fullName: FOUNDER_PROFILE.fullName,
        role: 'founder',
        roleTitle: FOUNDER_PROFILE.roleTitle,
        status: 'active',
        isFounder: true,
        preferredLanguage: nextLang,
      },
    };
  }

  const account = db
    .prepare('SELECT id, email, full_name, status, preferred_language FROM users WHERE id = ?')
    .get(authUser.id) as
    | Pick<DbUserRow, 'id' | 'email' | 'full_name' | 'status' | 'preferred_language'>
    | undefined;

  if (!account) {
    return { ok: false, status: 404, error: 'Account not found.' };
  }

  let nextName = account.full_name;
  if (typeof body.fullName === 'string') {
    const cleaned = body.fullName.trim();
    if (cleaned.length < 2 || cleaned.length > 80) {
      return { ok: false, status: 400, error: 'Full name must be between 2 and 80 characters.' };
    }
    nextName = cleaned;
  }

  db.prepare('UPDATE users SET full_name = ?, preferred_language = ?, last_active_at = ? WHERE id = ?').run(
    nextName,
    nextLang,
    Date.now(),
    account.id
  );

  return {
    ok: true,
    user: {
      id: account.id,
      email: account.email,
      fullName: nextName,
      role: 'user',
      roleTitle: 'Member',
      status: account.status === 'suspended' ? 'suspended' : 'active',
      isFounder: false,
      preferredLanguage: nextLang,
    },
  };
}

// --- Founder-Only Database Queries ---

export function getFounderOverviewData() {
  const now = Date.now();
  const cutoff24h = now - DAY_MS;
  const cutoff7d = now - 7 * DAY_MS;

  const userStats = db
    .prepare(
      `SELECT
         COUNT(*) AS totalUsers,
         SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS activeUsers,
         SUM(CASE WHEN status = 'suspended' THEN 1 ELSE 0 END) AS suspendedUsers,
         SUM(CASE WHEN status = 'active' AND last_active_at >= ? THEN 1 ELSE 0 END) AS activeLast24h,
         SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS newRegistrations24h,
         SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS newRegistrations7d
       FROM users`
    )
    .get(cutoff24h, cutoff24h, cutoff7d) as {
    totalUsers: number;
    activeUsers: number | null;
    suspendedUsers: number | null;
    activeLast24h: number | null;
    newRegistrations24h: number | null;
    newRegistrations7d: number | null;
  };

  const convStats = db
    .prepare(
      `SELECT
         COUNT(*) AS totalConversations,
         COALESCE(SUM(message_count), 0) AS totalMessages
       FROM conversations`
    )
    .get() as { totalConversations: number; totalMessages: number };

  const aiStats = db
    .prepare(
      `SELECT
         COUNT(*) AS totalRequests,
         SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) AS successRequests,
         SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) AS errorRequests,
         SUM(CASE WHEN status = 'aborted' THEN 1 ELSE 0 END) AS abortedRequests,
         SUM(CASE WHEN language = 'en' THEN 1 ELSE 0 END) AS englishRequests,
         SUM(CASE WHEN language = 'sw' THEN 1 ELSE 0 END) AS swahiliRequests,
         ROUND(AVG(CASE WHEN status = 'success' THEN latency_ms END)) AS avgLatencyMs
       FROM ai_events`
    )
    .get() as {
    totalRequests: number;
    successRequests: number | null;
    errorRequests: number | null;
    abortedRequests: number | null;
    englishRequests: number | null;
    swahiliRequests: number | null;
    avgLatencyMs: number | null;
  };

  const latencies = db
    .prepare("SELECT latency_ms FROM ai_events WHERE status = 'success' ORDER BY latency_ms ASC")
    .all() as Array<{ latency_ms: number }>;
  const p95LatencyMs =
    latencies.length > 0
      ? latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95))].latency_ms
      : 0;

  const recentAiEvents = db
    .prepare(
      `SELECT id, language, model, status, latency_ms AS latencyMs, error_message AS errorMessage, created_at AS createdAt
       FROM ai_events
       ORDER BY created_at DESC
       LIMIT 12`
    )
    .all() as Array<{
    id: number;
    language: string;
    model: string;
    status: string;
    latencyMs: number;
    errorMessage: string | null;
    createdAt: number;
  }>;

  const recentSecurityEvents = db
    .prepare(
      `SELECT id, event_type AS eventType, actor_email AS actorEmail, detail, created_at AS createdAt
       FROM security_events
       ORDER BY created_at DESC
       LIMIT 10`
    )
    .all() as Array<{
    id: number;
    eventType: string;
    actorEmail: string | null;
    detail: string | null;
    createdAt: number;
  }>;

  const blockedClaimsRow = db
    .prepare(
      "SELECT COUNT(*) AS count FROM security_events WHERE event_type IN ('blocked_privilege_claim', 'unauthorized_founder_access', 'unauthorized_founder_claim')"
    )
    .get() as { count: number };

  const dailyUsage = db
    .prepare(
      `SELECT
         strftime('%Y-%m-%d', created_at / 1000, 'unixepoch') AS day,
         COUNT(*) AS total,
         SUM(CASE WHEN language = 'en' THEN 1 ELSE 0 END) AS english,
         SUM(CASE WHEN language = 'sw' THEN 1 ELSE 0 END) AS swahili,
         SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) AS errors
       FROM ai_events
       WHERE created_at >= ?
       GROUP BY day
       ORDER BY day DESC
       LIMIT 7`
    )
    .all(cutoff7d) as Array<{
    day: string;
    total: number;
    english: number;
    swahili: number;
    errors: number;
  }>;

  const dbPing = pingDatabase();
  const founderStatus = getFounderSetupStatus();
  const settings = getAppSettings();
  const fbConfig = getFirebaseAppletConfig();

  const totalReq = aiStats.totalRequests || 0;
  const errorReq = aiStats.errorRequests || 0;
  const errorRatePercent = totalReq > 0 ? Math.round((errorReq / totalReq) * 1000) / 10 : 0;

  return {
    overview: {
      totalUsers: userStats.totalUsers || 0,
      activeUsers: userStats.activeUsers || 0,
      activeLast24h: userStats.activeLast24h || 0,
      suspendedUsers: userStats.suspendedUsers || 0,
      newRegistrations24h: userStats.newRegistrations24h || 0,
      newRegistrations7d: userStats.newRegistrations7d || 0,
      totalConversations: convStats.totalConversations || 0,
      totalMessages: convStats.totalMessages || 0,
    },
    analytics: {
      totalRequests: totalReq,
      successRequests: aiStats.successRequests || 0,
      errorRequests: errorReq,
      abortedRequests: aiStats.abortedRequests || 0,
      errorRatePercent,
      englishRequests: aiStats.englishRequests || 0,
      swahiliRequests: aiStats.swahiliRequests || 0,
      avgLatencyMs: aiStats.avgLatencyMs || 0,
      p95LatencyMs,
      dailyUsage,
      recentEvents: recentAiEvents,
    },
    system: {
      activeModel: settings.aiModel,
      geminiKeyConfigured: Boolean(process.env.GEMINI_API_KEY),
      databaseConnected: dbPing.ok,
      databaseLatencyMs: dbPing.latencyMs,
      databaseEngine: 'Firestore + SQLite',
      firebaseConfigured: Boolean(fbConfig?.projectId),
      firebaseProjectId: fbConfig?.projectId ?? null,
      firebaseDatabaseId: fbConfig?.firestoreDatabaseId ?? null,
      founderVerificationMode: founderStatus.envConfigured
        ? 'env_secret'
        : 'claimed_scrypt_hash',
      uptimeSeconds: Math.floor((Date.now() - SERVER_STARTED_AT) / 1000),
      nodeVersion: process.version,
      blockedPrivilegeAttempts: blockedClaimsRow.count || 0,
      settings,
      recentSecurityEvents,
    },
  };
}

export function listRegisteredUsersForFounder(search: string, statusFilter: string) {
  const q = `%${search.trim().toLowerCase()}%`;
  const hasSearch = search.trim().length > 0;
  const filterStatus = statusFilter === 'active' || statusFilter === 'suspended' ? statusFilter : null;

  const conditions: string[] = [];
  const params: Array<string> = [];

  if (hasSearch) {
    conditions.push('(LOWER(u.full_name) LIKE ? OR LOWER(u.email) LIKE ?)');
    params.push(q, q);
  }
  if (filterStatus) {
    conditions.push('u.status = ?');
    params.push(filterStatus);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const rows = db
    .prepare(
      `SELECT
         u.id,
         u.email,
         u.full_name AS fullName,
         u.role,
         u.status,
         u.preferred_language AS preferredLanguage,
         u.created_at AS createdAt,
         u.last_active_at AS lastActiveAt,
         COUNT(DISTINCT c.id) AS conversationCount
       FROM users u
       LEFT JOIN conversations c ON c.user_id = u.id
       ${whereClause}
       GROUP BY u.id
       ORDER BY u.created_at DESC
       LIMIT 100`
    )
    .all(...params) as Array<{
    id: string;
    email: string;
    fullName: string;
    role: string;
    status: AccountStatus;
    preferredLanguage: 'en' | 'sw';
    createdAt: number;
    lastActiveAt: number;
    conversationCount: number;
  }>;

  return rows;
}

export function setOrdinaryUserStatus(
  founderEmail: string,
  userId: string,
  nextStatus: AccountStatus
):
  | { ok: true; user: { id: string; email: string; fullName: string; status: AccountStatus } }
  | { ok: false; status: number; error: string } {
  if (userId === 'founder:alfan-mudi') {
    return { ok: false, status: 400, error: 'Founder account status cannot be modified.' };
  }

  if (nextStatus !== 'active' && nextStatus !== 'suspended') {
    return { ok: false, status: 400, error: 'Status must be active or suspended.' };
  }

  const target = db
    .prepare('SELECT id, email, full_name, status FROM users WHERE id = ?')
    .get(userId) as { id: string; email: string; full_name: string; status: string } | undefined;

  if (!target) {
    return { ok: false, status: 404, error: 'User account not found.' };
  }

  db.prepare('UPDATE users SET status = ? WHERE id = ?').run(nextStatus, userId);
  logSecurityEvent(
    'user_status_changed',
    founderEmail,
    `Set ${target.email} status to ${nextStatus}`
  );

  return {
    ok: true,
    user: {
      id: target.id,
      email: target.email,
      fullName: target.full_name,
      status: nextStatus,
    },
  };
}
