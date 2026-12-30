/* ==========================================================================
   SHARED FIREBASE CLIENT, SESSION TRACKER & LOGGING SERVICE
   Zero fake connections, automatic secret redaction, clean unsub registry.
   ========================================================================== */

import { redactValue } from './ui.js';

const SDK_VER = '11.1.0';
let cached = null;

export function getFirebaseConfig() {
  const appNS = window.ABPortfolio || {};
  return {
    config: appNS.FIREBASE_CONFIG || null,
    configured: typeof appNS.isFirebaseConfigured === 'function' && appNS.isFirebaseConfigured(),
    adminEndpoint: appNS.ADMIN_USERS_ENDPOINT || '/.netlify/functions/admin-users',
    healthEndpoint: appNS.HEALTH_ENDPOINT || '/.netlify/functions/system-health',
    contactEndpoint: appNS.DATA?.config?.contactEndpoint || '/.netlify/functions/contact'
  };
}

export async function loadFirebase(appName = 'portfolio-portal') {
  const { config, configured } = getFirebaseConfig();
  if (!configured) throw new Error('FIREBASE_NOT_CONFIGURED');
  if (cached && cached.appName === appName) return cached;

  const [{ initializeApp, getApps, getApp }, authMod, fsMod, dbMod, stMod] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${SDK_VER}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${SDK_VER}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${SDK_VER}/firebase-firestore.js`),
    import(`https://www.gstatic.com/firebasejs/${SDK_VER}/firebase-database.js`),
    import(`https://www.gstatic.com/firebasejs/${SDK_VER}/firebase-storage.js`)
  ]);

  const fbApp = getApps().some((a) => a.name === appName) ? getApp(appName) : initializeApp(config, appName);
  const auth = authMod.getAuth(fbApp);
  const fsDbId = window.ABPortfolio?.FIRESTORE_DATABASE_ID || 'default';
  const db = fsMod.getFirestore(fbApp, fsDbId);
  let rtdb = null;
  try {
    if (config.databaseURL && !String(config.databaseURL).includes('YOUR_')) {
      rtdb = dbMod.getDatabase(fbApp);
    }
  } catch { rtdb = null; }
  let storage = null;
  try {
    if (config.storageBucket && !String(config.storageBucket).includes('YOUR_')) {
      storage = stMod.getStorage(fbApp);
    }
  } catch { storage = null; }

  cached = { appName, fbApp, auth, db, rtdb, storage, authMod, fsMod, dbMod, stMod };
  return cached;
}

export function friendlyAuthError(code) {
  const map = {
    'auth/invalid-credential': 'Incorrect email or password.',
    'auth/wrong-password': 'Incorrect email or password.',
    'auth/user-not-found': 'No account found with this email.',
    'auth/user-disabled': 'This account has been deactivated or suspended.',
    'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
    'auth/invalid-email': 'Please enter a valid email address.',
    'auth/email-already-in-use': 'That email address is already registered.',
    'auth/weak-password': 'Password is too weak. Use at least 8 characters with letters and numbers.',
    'auth/requires-recent-login': 'Please reauthenticate with your current password to complete this action.',
    'auth/invalid-verification-code': 'Invalid verification code.',
    'auth/code-expired': 'Verification code expired. Please request a new code.',
    'auth/operation-not-allowed': 'Internal error. Please try again later.',
    'auth/configuration-not-found': 'Internal error. Please try again later.',
    'auth/internal-error': 'Internal error. Please try again later.',
    'auth/invalid-api-key': 'Internal error. Please try again later.',
    'auth/network-request-failed': 'Something went wrong. Please check your connection and try again after some time.',
    'auth/quota-exceeded': 'Too many requests right now. Please try again after some time.',
    'auth/captcha-check-failed': 'Verification failed. Please refresh and try again.'
  };
  return map[code] || 'Something went wrong. Please try again after some time.';
}

/* Create/manage a clean subscription registry */
export function createUnsubBag() {
  const list = [];
  return {
    add(fn) { if (typeof fn === 'function') list.push(fn); return fn; },
    clear() {
      while (list.length) {
        const fn = list.pop();
        try { fn(); } catch { /* ignore teardown race */ }
      }
    }
  };
}

export async function writeAuditLog(ctx, { action, target, summary, before = null, after = null, details = null }) {
  if (!ctx?.fb || !ctx?.user || !ctx?.profile) return;
  const { db, fsMod } = ctx.fb;
  try {
    const payload = {
      actorUid: ctx.user.uid,
      actorEmail: ctx.user.email || ctx.profile.email || '',
      actorRole: ctx.profile.role,
      action: String(action || 'ACTION').replace(/[^a-zA-Z0-9_.:-]/g, '_').slice(0, 64),
      target: String(target || 'system').slice(0, 200),
      summary: String(summary || action || 'Action recorded').slice(0, 500),
      timestamp: fsMod.serverTimestamp(),
      createdAtMs: Date.now()
    };
    if (before && typeof before === 'object') payload.before = redactValue(before);
    if (after && typeof after === 'object') payload.after = redactValue(after);
    if (details && typeof details === 'object') payload.details = redactValue(details);
    await fsMod.addDoc(fsMod.collection(db, 'auditLogs'), payload);
  } catch (err) {
    console.warn('Audit log write skipped:', err.message);
  }
}

export async function writeSystemLog(ctx, { level = 'info', source = 'portal', message, meta = null }) {
  if (!ctx?.fb || !ctx?.user) return;
  const { db, fsMod } = ctx.fb;
  try {
    await fsMod.addDoc(fsMod.collection(db, 'systemLogs'), {
      level: ['info', 'warning', 'error', 'critical'].includes(level) ? level : 'info',
      source: String(source || 'portal').slice(0, 80),
      message: String(redactValue(String(message || ''))).slice(0, 600),
      meta: meta && typeof meta === 'object' ? redactValue(meta) : {},
      actorUid: ctx.user.uid,
      timestamp: fsMod.serverTimestamp(),
      createdAtMs: Date.now()
    });
  } catch { /* avoid recursive error loops */ }
}

export async function callAdminAPI(ctx, payload) {
  const { adminEndpoint } = getFirebaseConfig();
  if (!ctx?.user) throw new Error('Not authenticated.');
  const token = await ctx.user.getIdToken(true);
  const res = await fetch(adminEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    const safeMsg = res.status >= 500
      ? 'Internal error. Please try again later.'
      : (data.error || 'Something went wrong. Please try again after some time.');
    const err = new Error(safeMsg);
    err.status = res.status;
    err.code = '';
    throw err;
  }
  return data;
}

/* Best-effort failed-login security event reporter (never logs passwords) */
export async function reportSecurityEvent(payload) {
  try {
    const { adminEndpoint } = getFirebaseConfig();
    await fetch(adminEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'logSecurityEvent',
        type: String(payload.type || 'login_failed').slice(0, 48),
        email: String(payload.email || '').slice(0, 200),
        panel: String(payload.panel || 'unknown').slice(0, 32),
        code: String(payload.code || '').slice(0, 64)
      })
    });
  } catch { /* non-blocking */ }
}

/* Stable per-tab/browser session ID (no secrets stored) */
export function getSessionId() {
  let id = sessionStorage.getItem('ab_portal_sid');
  if (!id) {
    id = (crypto?.randomUUID ? crypto.randomUUID() : `s_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);
    sessionStorage.setItem('ab_portal_sid', id);
  }
  return id;
}

export function detectDeviceLabel() {
  const ua = navigator.userAgent || '';
  const os = /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'macOS' : /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iOS' : /Linux/i.test(ua) ? 'Linux' : 'Unknown OS';
  const br = /Edg\//i.test(ua) ? 'Edge' : /Chrome\//i.test(ua) ? 'Chrome' : /Firefox\//i.test(ua) ? 'Firefox' : /Safari\//i.test(ua) ? 'Safari' : 'Browser';
  return `${br} on ${os}`;
}
