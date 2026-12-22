import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  onIdTokenChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  doc,
  documentId,
  getCountFromServer,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  increment,
  initializeFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AppSettingsRecord,
  AuthUser,
  FounderDashboardData,
  Language,
  ManagedUserRecord,
} from '../types/chat';

export const DESIGNATED_FOUNDER_EMAIL = 'alfanmudi02@gmail.com';
export const SETUP_TEST_DOC_ID = 'setupTest';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
function createFirestoreInstance() {
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        ignoreUndefinedProperties: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}
export const db = createFirestoreInstance();
export const auth = getAuth(app);

export const FIREBASE_RUNTIME_INFO = {
  projectId: firebaseConfig.projectId,
  firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
  authDomain: firebaseConfig.authDomain,
};

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface FirestoreConnectionCheckResult {
  reachable: boolean;
  checkedAt: number;
  projectId: string;
  databaseId: string;
  detail: string;
}

let lastConnectionCheck: FirestoreConnectionCheckResult | null = null;

export async function testConnection(): Promise<FirestoreConnectionCheckResult> {
  const checkedAt = Date.now();
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    lastConnectionCheck = {
      reachable: false,
      checkedAt,
      projectId: firebaseConfig.projectId,
      databaseId: firebaseConfig.firestoreDatabaseId,
      detail: 'Device appears offline; waiting for network connection.',
    };
    return lastConnectionCheck;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    lastConnectionCheck = {
      reachable: true,
      checkedAt,
      projectId: firebaseConfig.projectId,
      databaseId: firebaseConfig.firestoreDatabaseId,
      detail: 'Firestore server responded cleanly.',
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('the client is offline') || msg.includes('unavailable')) {
      lastConnectionCheck = {
        reachable: false,
        checkedAt,
        projectId: firebaseConfig.projectId,
        databaseId: firebaseConfig.firestoreDatabaseId,
        detail: 'Temporarily unable to reach Cloud Firestore backend; retrying automatically.',
      };
    } else {
      lastConnectionCheck = {
        reachable: true,
        checkedAt,
        projectId: firebaseConfig.projectId,
        databaseId: firebaseConfig.firestoreDatabaseId,
        detail: msg.includes('permission')
          ? 'Firestore server reachable (security rules active).'
          : msg,
      };
    }
  }
  return lastConnectionCheck;
}

// Non-blocking startup connectivity check (deferred briefly so proxy transport settles cleanly)
if (typeof window !== 'undefined' && navigator.onLine !== false) {
  window.setTimeout(() => {
    void testConnection().catch(() => {
      // Never surface unhandled connectivity probe rejections to the UI
    });
  }, 1500);
}

export function getLastConnectionCheck(): FirestoreConnectionCheckResult | null {
  return lastConnectionCheck;
}

function toSafeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `id_${Date.now()}`;
}

function timestampToMs(value: unknown, fallback = 0): number {
  if (value instanceof Timestamp) {
    return value.toMillis();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  if (value && typeof value === 'object' && 'seconds' in value) {
    const secs = Number((value as { seconds?: unknown }).seconds);
    if (Number.isFinite(secs)) return secs * 1000;
  }
  return fallback;
}

function mapFirebaseAuthError(err: unknown, language: Language): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  const msg = err instanceof Error ? err.message : String(err);

  if (code === 'auth/operation-not-allowed' || msg.includes('operation-not-allowed')) {
    return language === 'sw'
      ? 'Usajili wa Barua Pepe/Nenosiri haujawashwa kwenye Firebase Console (Authentication → Sign-in method → Email/Password). Tafadhali uwashe kwenye Firebase Console au tumia Endelea na Google.'
      : 'Email/Password sign-in is not enabled in the Firebase Console yet (Authentication → Sign-in method → Email/Password). Please enable it in Firebase Console or use Continue with Google.';
  }
  if (code === 'auth/email-already-in-use') {
    return language === 'sw'
      ? 'Akaunti yenye barua pepe hii tayari ipo. Tafadhali ingia badala yake.'
      : 'An account with this email already exists. Please sign in instead.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return language === 'sw'
      ? 'Barua pepe au nenosiri si sahihi.'
      : 'Invalid email or password.';
  }
  if (code === 'auth/weak-password') {
    return language === 'sw'
      ? 'Nenosiri linapaswa kuwa na angalau herufi 6.'
      : 'Password must be at least 6 characters long.';
  }
  if (code === 'auth/invalid-email') {
    return language === 'sw'
      ? 'Tafadhali weka anuani halali ya barua pepe.'
      : 'Please enter a valid email address.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return language === 'sw'
      ? 'Dirisha la kuingia na Google lilifungwa kabla ya kukamilika.'
      : 'Google sign-in window was closed before completing.';
  }
  if (code === 'auth/too-many-requests') {
    return language === 'sw'
      ? 'Majaribio mengi yamefanywa kwa muda mfupi. Tafadhali subiri dakika chache kisha jaribu tena.'
      : 'Too many attempts in a short time. Please wait a few minutes and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return language === 'sw'
      ? 'Tatizo la mtandao. Hakikisha una intaneti kisha jaribu tena.'
      : 'Network error. Please check your internet connection and try again.';
  }
  if (code === 'auth/user-disabled') {
    return language === 'sw'
      ? 'Akaunti hii imezimwa na msimamizi.'
      : 'This account has been disabled by the administrator.';
  }
  if (code === 'auth/unauthorized-domain') {
    return language === 'sw'
      ? 'Kikoa (domain) hiki hakijaidhinishwa bado kwenye Firebase Console (Authentication → Settings → Authorized domains).'
      : 'This domain is not yet authorized in Firebase Console (Authentication → Settings → Authorized domains).';
  }
  return msg;
}

export async function signInWithGoogleFirebase(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function registerWithEmailFirebase(
  fullName: string,
  email: string,
  password: string,
  language: Language
): Promise<{ user: User; authUser: AuthUser; token: string }> {
  const cleanedName = fullName.trim();
  const normalizedEmail = email.trim().toLowerCase();

  if (cleanedName.length < 2 || cleanedName.length > 80) {
    throw new Error(
      language === 'sw'
        ? 'Tafadhali weka jina kamili (herufi 2–80).'
        : 'Please provide a full name (2–80 characters).'
    );
  }
  if (normalizedEmail === DESIGNATED_FOUNDER_EMAIL) {
    throw new Error(
      language === 'sw'
        ? 'Barua pepe hii imehifadhiwa kwa Mwanzilishi. Tafadhali ingia na Google au kichupo cha Mwanzilishi.'
        : 'This email is reserved for the verified Founder account. Please use Google Sign-In or Founder Sign-In.'
    );
  }

  try {
    const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
    await updateProfile(cred.user, { displayName: cleanedName });
    const token = await cred.user.getIdToken(true);
    const authUser = await syncFirebaseUserDocument(cred.user, language, cleanedName);
    return { user: cred.user, authUser, token };
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err, language));
  }
}

export async function signInWithEmailFirebase(
  email: string,
  password: string,
  language: Language
): Promise<{ user: User; authUser: AuthUser; token: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  try {
    const cred = await signInWithEmailAndPassword(auth, normalizedEmail, password);
    const token = await cred.user.getIdToken();
    const authUser = await syncFirebaseUserDocument(cred.user, language);
    return { user: cred.user, authUser, token };
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err, language));
  }
}

export async function sendPasswordResetEmailFirebase(
  email: string,
  language: Language
): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    throw new Error(
      language === 'sw'
        ? 'Tafadhali weka anuani halali ya barua pepe.'
        : 'Please enter a valid email address.'
    );
  }
  try {
    await sendPasswordResetEmail(auth, normalizedEmail);
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err, language));
  }
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export function subscribeToFirebaseIdToken(
  callback: (user: User | null) => void | Promise<void>
): () => void {
  return onIdTokenChanged(auth, (user) => {
    void callback(user);
  });
}

export function isVerifiedFounderUser(user: User | null): boolean {
  if (!user || !user.email || !user.emailVerified) return false;
  return user.email.trim().toLowerCase() === DESIGNATED_FOUNDER_EMAIL;
}

const inFlightUserSync = new Map<string, Promise<AuthUser>>();

export function syncFirebaseUserDocument(
  fbUser: User,
  fallbackLanguage: Language,
  explicitFullName?: string
): Promise<AuthUser> {
  const uid = fbUser.uid;
  const existingPromise = inFlightUserSync.get(uid);
  if (existingPromise) {
    return existingPromise;
  }

  const syncPromise = syncFirebaseUserDocumentInternal(
    fbUser,
    fallbackLanguage,
    explicitFullName
  ).finally(() => {
    inFlightUserSync.delete(uid);
  });

  inFlightUserSync.set(uid, syncPromise);
  return syncPromise;
}

async function syncFirebaseUserDocumentInternal(
  fbUser: User,
  fallbackLanguage: Language,
  explicitFullName?: string
): Promise<AuthUser> {
  // Always use Firebase Authentication UID directly as the Firestore document ID
  const uid = fbUser.uid;
  if (!uid || uid === SETUP_TEST_DOC_ID) {
    throw new Error('Invalid authenticated user UID.');
  }

  const email = (fbUser.email ?? '').trim().toLowerCase();
  const isFounder = isVerifiedFounderUser(fbUser);
  const rawName =
    (isFounder ? 'Alfan Mudi' : explicitFullName?.trim() || fbUser.displayName?.trim()) ||
    email.split('@')[0] ||
    'ALPHANOVA User';
  const safeName = rawName.slice(0, 80).length >= 2 ? rawName.slice(0, 80) : 'User';

  const userDocPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userDocPath);
  }

  if (!existingSnap.exists()) {
    // Enforce allowRegistrations setting before creating a new ordinary user account
    if (!isFounder) {
      try {
        const settingsSnap = await getDoc(doc(db, 'systemSettings', 'global'));
        if (settingsSnap.exists() && settingsSnap.data()?.allowRegistrations === false) {
          await signOut(auth);
          throw new Error('New user registrations are currently paused by the administrator.');
        }
      } catch (err) {
        if (err instanceof Error && err.message.includes('paused')) {
          throw err;
        }
      }
    }

    let createdNow = false;
    try {
      await setDoc(userRef, {
        uid,
        email,
        fullName: safeName,
        role: isFounder ? 'founder' : 'user',
        status: 'active',
        preferredLanguage: fallbackLanguage,
        conversationCount: 0,
        createdAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
      });
      createdNow = true;
    } catch (error) {
      // Handle race condition where another tab/listener created the doc between getDoc and setDoc
      let raceSnap;
      try {
        raceSnap = await getDoc(userRef);
      } catch {
        handleFirestoreError(error, OperationType.CREATE, userDocPath);
      }
      if (raceSnap && raceSnap.exists()) {
        existingSnap = raceSnap;
      } else {
        handleFirestoreError(error, OperationType.CREATE, userDocPath);
      }
    }

    if (createdNow) {
      if (isFounder) {
        try {
          const adminRef = doc(db, 'admins', uid);
          const adminSnap = await getDoc(adminRef);
          if (!adminSnap.exists()) {
            await setDoc(adminRef, {
              uid,
              email,
              createdAt: serverTimestamp(),
            });
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `admins/${uid}`);
        }
      }

      return {
        id: uid,
        email,
        fullName: explicitFullName?.trim() || fbUser.displayName?.trim() || safeName,
        role: 'user',
        roleTitle: 'Member',
        status: 'active',
        isFounder: false,
        preferredLanguage: fallbackLanguage,
        authProvider: 'firebase',
      };
    }
  }

  const data = existingSnap.data() ?? {};
  const status = data.status === 'suspended' ? 'suspended' : 'active';
  if (status === 'suspended' && !isFounder) {
    await signOut(auth);
    throw new Error('Your account has been suspended by the administrator.');
  }

  try {
    if (!isFounder || data.status === 'active') {
      await updateDoc(userRef, {
        lastActiveAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userDocPath);
  }

  if (isFounder) {
    try {
      const adminRef = doc(db, 'admins', uid);
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(adminRef, {
          uid,
          email,
          createdAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `admins/${uid}`);
    }
  }

  const resolvedName =
    typeof data.fullName === 'string' && data.fullName.trim()
      ? data.fullName
      : typeof data.displayName === 'string' && data.displayName.trim()
      ? data.displayName
      : typeof data.name === 'string' && data.name.trim()
      ? data.name
      : safeName;

  // Never grant founder privileges solely from a Firebase/Google email match.
  // Founder dashboard and AI founder recognition ALWAYS require backend secret-code verification.
  return {
    id: uid,
    email: typeof data.email === 'string' && data.email ? data.email : email,
    fullName: resolvedName,
    role: 'user',
    roleTitle: 'Member',
    status,
    isFounder: false,
    preferredLanguage: data.preferredLanguage === 'sw' ? 'sw' : 'en',
    authProvider: 'firebase',
  };
}

export async function updateFirebaseUserProfile(
  fbUser: User,
  updates: { fullName?: string; preferredLanguage: Language }
): Promise<AuthUser> {
  const uid = fbUser.uid;
  const isFounder = isVerifiedFounderUser(fbUser);
  const userDocPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  const payload: Record<string, unknown> = {
    preferredLanguage: updates.preferredLanguage,
    lastActiveAt: serverTimestamp(),
  };

  if (!isFounder && typeof updates.fullName === 'string') {
    const cleaned = updates.fullName.trim();
    if (cleaned.length < 2 || cleaned.length > 80) {
      throw new Error('Full name must be between 2 and 80 characters.');
    }
    payload.fullName = cleaned;
  }

  try {
    await updateDoc(userRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userDocPath);
  }

  const snap = await getDoc(userRef);
  const data = snap.data() ?? {};

  return {
    id: uid,
    email: (fbUser.email ?? '').toLowerCase(),
    fullName: String(data.fullName ?? updates.fullName ?? 'User'),
    role: 'user',
    roleTitle: 'Member',
    status: data.status === 'suspended' ? 'suspended' : 'active',
    isFounder: false,
    preferredLanguage: updates.preferredLanguage,
    authProvider: 'firebase',
  };
}

export async function recordChatActivityInFirestore(params: {
  conversationId: string;
  title: string;
  language: Language;
  messageCount: number;
  model: string;
  status: 'success' | 'error' | 'aborted';
  latencyMs: number;
  errorMessage?: string | null;
}): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || fbUser.isAnonymous) return;

  const uid = fbUser.uid;
  const convId = toSafeId(params.conversationId);
  const safeTitle = (params.title.trim() || 'New Conversation').slice(0, 160);
  const convPath = `conversations/${convId}`;
  const convRef = doc(db, 'conversations', convId);

  let isNewConversation = false;
  try {
    const existing = await getDoc(convRef);
    if (!existing.exists()) {
      isNewConversation = true;
      await setDoc(convRef, {
        id: convId,
        userId: uid,
        title: safeTitle,
        language: params.language,
        messageCount: Math.max(0, Math.floor(params.messageCount)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(convRef, {
        title: safeTitle,
        language: params.language,
        messageCount: Math.max(0, Math.floor(params.messageCount)),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, convPath);
  }

  if (isNewConversation) {
    try {
      await updateDoc(doc(db, 'users', uid), {
        conversationCount: increment(1),
        lastActiveAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking activity increment
    }
  }

  const eventId = toSafeId(`evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const eventPath = `aiEvents/${eventId}`;
  try {
    const eventDoc: Record<string, unknown> = {
      id: eventId,
      userId: uid,
      conversationId: convId,
      language: params.language,
      model: params.model.slice(0, 80),
      status: params.status,
      latencyMs: Math.max(0, Math.round(params.latencyMs)),
      createdAt: serverTimestamp(),
    };
    if (params.errorMessage) {
      eventDoc.errorMessage = params.errorMessage.slice(0, 400);
    }
    await setDoc(doc(db, 'aiEvents', eventId), eventDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, eventPath);
  }
}

export interface FirestorePermissionCheck {
  collection: string;
  granted: boolean;
  detail: string;
}

export interface FirestoreDashboardLoadResult {
  usersCountExact: number;
  ignoredSetupTest: boolean;
  usersList: ManagedUserRecord[];
  dashboardPatch: {
    overview: FounderDashboardData['overview'];
    analytics: FounderDashboardData['analytics'];
    settings: AppSettingsRecord | null;
    securityEvents: FounderDashboardData['system']['recentSecurityEvents'];
    blockedPrivilegeAttempts: number;
  };
  permissionChecks: FirestorePermissionCheck[];
  connectionCheck: FirestoreConnectionCheckResult;
}

export async function fetchFounderFirestoreDashboard(): Promise<FirestoreDashboardLoadResult> {
  const fbUser = auth.currentUser;
  if (!fbUser || !isVerifiedFounderUser(fbUser)) {
    throw new Error('Verified founder Firebase Authentication session is required to query Firestore.');
  }

  const connectionCheck = await testConnection();
  const permissionChecks: FirestorePermissionCheck[] = [];

  // 1. Read real registered user accounts from `users` collection, explicitly ignoring `setupTest`
  let usersCountExact = 0;
  let ignoredSetupTest = false;
  const usersList: ManagedUserRecord[] = [];
  try {
    const usersSnap = await getDocs(query(collection(db, 'users'), limit(500)));

    usersSnap.forEach((docSnap) => {
      if (
        docSnap.id === SETUP_TEST_DOC_ID ||
        docSnap.id.toLowerCase() === 'setuptest'
      ) {
        ignoredSetupTest = true;
        return;
      }

      const d = docSnap.data();
      const email = typeof d.email === 'string' ? d.email : '';
      const rawName =
        typeof d.fullName === 'string' && d.fullName.trim()
          ? d.fullName
          : typeof d.displayName === 'string' && d.displayName.trim()
          ? d.displayName
          : typeof d.name === 'string' && d.name.trim()
          ? d.name
          : email.split('@')[0] || docSnap.id;

      const createdAtMs = timestampToMs(d.createdAt ?? d.created_at ?? d.updatedAt, 0);
      const lastActiveMs = timestampToMs(
        d.lastActiveAt ?? d.last_active_at ?? d.updatedAt,
        createdAtMs
      );

      usersList.push({
        id: docSnap.id,
        email,
        fullName: rawName,
        role: d.role === 'founder' ? 'founder' : 'user',
        status: d.status === 'suspended' ? 'suspended' : 'active',
        preferredLanguage: d.preferredLanguage === 'sw' ? 'sw' : 'en',
        createdAt: createdAtMs,
        lastActiveAt: lastActiveMs,
        conversationCount: typeof d.conversationCount === 'number' ? d.conversationCount : 0,
      });
    });

    usersList.sort((a, b) => b.createdAt - a.createdAt);

    if (usersSnap.size === 500) {
      const countSnap = await getCountFromServer(
        query(collection(db, 'users'), where(documentId(), '!=', SETUP_TEST_DOC_ID))
      );
      usersCountExact = countSnap.data().count;
    } else {
      usersCountExact = usersList.length;
    }

    permissionChecks.push({
      collection: 'users',
      granted: true,
      detail: `Read verified (${usersCountExact} real account${usersCountExact === 1 ? '' : 's'}${
        ignoredSetupTest ? ', setupTest ignored' : ''
      })`,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    permissionChecks.push({
      collection: 'users',
      granted: false,
      detail: msg,
    });
    handleFirestoreError(error, OperationType.LIST, 'users');
  }

  // 2. Conversations count & message sum
  let totalConversations = 0;
  let totalMessages = 0;
  try {
    const convCountSnap = await getCountFromServer(collection(db, 'conversations'));
    totalConversations = convCountSnap.data().count;

    const convSnap = await getDocs(
      query(collection(db, 'conversations'), orderBy('updatedAt', 'desc'), limit(200))
    );
    convSnap.forEach((docSnap) => {
      const d = docSnap.data();
      totalMessages += typeof d.messageCount === 'number' ? d.messageCount : 0;
    });

    permissionChecks.push({
      collection: 'conversations',
      granted: true,
      detail: `Read verified (${totalConversations} conversation${totalConversations === 1 ? '' : 's'})`,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    permissionChecks.push({
      collection: 'conversations',
      granted: false,
      detail: msg,
    });
    handleFirestoreError(error, OperationType.LIST, 'conversations');
  }

  // 3. AI Usage Events
  const aiEvents: Array<{
    id: string;
    language: Language;
    model: string;
    status: 'success' | 'error' | 'aborted';
    latencyMs: number;
    errorMessage: string | null;
    createdAt: number;
  }> = [];
  try {
    const aiSnap = await getDocs(
      query(collection(db, 'aiEvents'), orderBy('createdAt', 'desc'), limit(200))
    );
    aiSnap.forEach((docSnap) => {
      const d = docSnap.data();
      aiEvents.push({
        id: docSnap.id,
        language: d.language === 'sw' ? 'sw' : 'en',
        model: typeof d.model === 'string' ? d.model : 'gemini-3.5-flash-lite',
        status: d.status === 'error' ? 'error' : d.status === 'aborted' ? 'aborted' : 'success',
        latencyMs: typeof d.latencyMs === 'number' ? d.latencyMs : 0,
        errorMessage: typeof d.errorMessage === 'string' ? d.errorMessage : null,
        createdAt: timestampToMs(d.createdAt, Date.now()),
      });
    });

    permissionChecks.push({
      collection: 'aiEvents',
      granted: true,
      detail: `Read verified (${aiEvents.length} recent event${aiEvents.length === 1 ? '' : 's'})`,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    permissionChecks.push({
      collection: 'aiEvents',
      granted: false,
      detail: msg,
    });
    handleFirestoreError(error, OperationType.LIST, 'aiEvents');
  }

  // 4. Security Audit Events
  const securityEvents: FounderDashboardData['system']['recentSecurityEvents'] = [];
  try {
    const secSnap = await getDocs(
      query(collection(db, 'securityEvents'), orderBy('createdAt', 'desc'), limit(20))
    );
    let secIdx = 1;
    secSnap.forEach((docSnap) => {
      const d = docSnap.data();
      securityEvents.push({
        id: secIdx++,
        eventType: typeof d.eventType === 'string' ? d.eventType : 'event',
        actorEmail: typeof d.actorEmail === 'string' ? d.actorEmail : null,
        detail: typeof d.detail === 'string' ? d.detail : null,
        createdAt: timestampToMs(d.createdAt, Date.now()),
      });
    });

    permissionChecks.push({
      collection: 'securityEvents',
      granted: true,
      detail: 'Read verified',
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    permissionChecks.push({
      collection: 'securityEvents',
      granted: false,
      detail: msg,
    });
    handleFirestoreError(error, OperationType.LIST, 'securityEvents');
  }

  // 5. System Settings
  let settings: AppSettingsRecord | null = null;
  try {
    const settingsSnap = await getDoc(doc(db, 'systemSettings', 'global'));
    if (settingsSnap.exists()) {
      const d = settingsSnap.data();
      settings = {
        maintenanceMode: Boolean(d.maintenanceMode),
        allowRegistrations: d.allowRegistrations !== false,
        defaultLanguage: d.defaultLanguage === 'sw' ? 'sw' : 'en',
        aiModel: d.aiModel === 'gemini-4-hydrogen' ? 'gemini-4-hydrogen' : 'gemini-3.5-flash-lite',
        maxHistoryTurns:
          typeof d.maxHistoryTurns === 'number'
            ? Math.min(32, Math.max(4, Math.floor(d.maxHistoryTurns)))
            : 16,
      };
    }
    permissionChecks.push({
      collection: 'systemSettings',
      granted: true,
      detail: settings ? 'Read verified (global doc active)' : 'Read verified (using defaults)',
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    permissionChecks.push({
      collection: 'systemSettings',
      granted: false,
      detail: msg,
    });
    handleFirestoreError(error, OperationType.GET, 'systemSettings/global');
  }

  const now = Date.now();
  const cutoff24h = now - 24 * 60 * 60 * 1000;
  const cutoff7d = now - 7 * 24 * 60 * 60 * 1000;

  const activeUsers = usersList.filter((u) => u.status === 'active').length;
  const suspendedUsers = usersList.filter((u) => u.status === 'suspended').length;
  const activeLast24h = usersList.filter(
    (u) => u.status === 'active' && u.lastActiveAt >= cutoff24h
  ).length;
  const newRegistrations24h = usersList.filter((u) => u.createdAt >= cutoff24h).length;
  const newRegistrations7d = usersList.filter((u) => u.createdAt >= cutoff7d).length;

  const totalRequests = aiEvents.length;
  const successEvents = aiEvents.filter((e) => e.status === 'success');
  const errorRequests = aiEvents.filter((e) => e.status === 'error').length;
  const abortedRequests = aiEvents.filter((e) => e.status === 'aborted').length;
  const englishRequests = aiEvents.filter((e) => e.language === 'en').length;
  const swahiliRequests = aiEvents.filter((e) => e.language === 'sw').length;

  const sortedLatencies = successEvents.map((e) => e.latencyMs).sort((a, b) => a - b);
  const avgLatencyMs =
    sortedLatencies.length > 0
      ? Math.round(sortedLatencies.reduce((acc, v) => acc + v, 0) / sortedLatencies.length)
      : 0;
  const p95LatencyMs =
    sortedLatencies.length > 0
      ? sortedLatencies[
          Math.min(sortedLatencies.length - 1, Math.floor(sortedLatencies.length * 0.95))
        ]
      : 0;

  const dailyMap = new Map<
    string,
    { day: string; total: number; english: number; swahili: number; errors: number }
  >();
  for (const ev of aiEvents) {
    if (ev.createdAt < cutoff7d) continue;
    const day = new Date(ev.createdAt).toISOString().slice(0, 10);
    const entry = dailyMap.get(day) ?? { day, total: 0, english: 0, swahili: 0, errors: 0 };
    entry.total += 1;
    if (ev.language === 'sw') entry.swahili += 1;
    else entry.english += 1;
    if (ev.status === 'error') entry.errors += 1;
    dailyMap.set(day, entry);
  }
  const dailyUsage = Array.from(dailyMap.values()).sort((a, b) => b.day.localeCompare(a.day)).slice(0, 7);

  const blockedPrivilegeAttempts = securityEvents.filter((ev) =>
    ['blocked_privilege_claim', 'unauthorized_founder_access', 'unauthorized_founder_claim'].includes(
      ev.eventType
    )
  ).length;

  return {
    usersCountExact,
    ignoredSetupTest,
    usersList,
    dashboardPatch: {
      overview: {
        totalUsers: usersCountExact,
        activeUsers,
        activeLast24h,
        suspendedUsers,
        newRegistrations24h,
        newRegistrations7d,
        totalConversations,
        totalMessages,
      },
      analytics: {
        totalRequests,
        successRequests: successEvents.length,
        errorRequests,
        abortedRequests,
        errorRatePercent:
          totalRequests > 0 ? Math.round((errorRequests / totalRequests) * 1000) / 10 : 0,
        englishRequests,
        swahiliRequests,
        avgLatencyMs,
        p95LatencyMs,
        dailyUsage,
        recentEvents: aiEvents.slice(0, 12).map((ev, idx) => ({
          id: idx + 1,
          language: ev.language,
          model: ev.model,
          status: ev.status,
          latencyMs: ev.latencyMs,
          errorMessage: ev.errorMessage,
          createdAt: ev.createdAt,
        })),
      },
      settings,
      securityEvents: securityEvents.slice(0, 10),
      blockedPrivilegeAttempts,
    },
    permissionChecks,
    connectionCheck,
  };
}

export async function setUserStatusInFirestore(
  targetUserId: string,
  targetEmail: string,
  nextStatus: 'active' | 'suspended'
): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !isVerifiedFounderUser(fbUser)) {
    throw new Error('Founder privileges required.');
  }
  if (
    targetUserId === fbUser.uid ||
    targetUserId === SETUP_TEST_DOC_ID ||
    targetEmail.toLowerCase() === DESIGNATED_FOUNDER_EMAIL
  ) {
    throw new Error('Founder or system setup document cannot be modified.');
  }

  const userDocPath = `users/${targetUserId}`;
  try {
    await updateDoc(doc(db, 'users', targetUserId), {
      status: nextStatus,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userDocPath);
  }

  const secId = toSafeId(`sec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  try {
    await setDoc(doc(db, 'securityEvents', secId), {
      id: secId,
      eventType: 'user_status_changed',
      actorEmail: (fbUser.email ?? DESIGNATED_FOUNDER_EMAIL).toLowerCase(),
      detail: `Set ${targetEmail} status to ${nextStatus}`,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `securityEvents/${secId}`);
  }
}

export async function saveSystemSettingsInFirestore(
  settings: AppSettingsRecord
): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !isVerifiedFounderUser(fbUser)) {
    throw new Error('Founder privileges required.');
  }

  const uid = fbUser.uid;
  try {
    await setDoc(doc(db, 'systemSettings', 'global'), {
      maintenanceMode: Boolean(settings.maintenanceMode),
      allowRegistrations: Boolean(settings.allowRegistrations),
      defaultLanguage: settings.defaultLanguage === 'sw' ? 'sw' : 'en',
      aiModel:
        settings.aiModel === 'gemini-4-hydrogen' ? 'gemini-4-hydrogen' : 'gemini-3.5-flash-lite',
      maxHistoryTurns: Math.min(32, Math.max(4, Math.floor(settings.maxHistoryTurns))),
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'systemSettings/global');
  }

  const secId = toSafeId(`sec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  try {
    await setDoc(doc(db, 'securityEvents', secId), {
      id: secId,
      eventType: 'system_settings_updated',
      actorEmail: (fbUser.email ?? DESIGNATED_FOUNDER_EMAIL).toLowerCase(),
      detail: JSON.stringify(settings).slice(0, 380),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `securityEvents/${secId}`);
  }
}
