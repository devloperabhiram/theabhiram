/* ==========================================================================
   SHARED FIREBASE CLIENT, SESSION TRACKER & LOGGING SERVICE
   Zero fake connections, automatic secret redaction, clean unsub registry.
   ========================================================================== */

import { redactValue } from './ui.js';
import { toLegacyPermFlags } from './rbac.js';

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
    if (res.status === 503 || res.status === 404) {
      return runSuperAdminClientFallback(ctx, payload);
    }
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

/* Real Super Admin fallback via isolated secondary Auth app + Firestore/RTDB rules */
async function runSuperAdminClientFallback(ctx, payload) {
  const { config } = getFirebaseConfig();
  const { db, rtdb, fsMod, dbMod, authMod } = ctx.fb;
  const action = String(payload.action || '');
  const nowMs = Date.now();
  const serverTs = fsMod.serverTimestamp();

  if (action === 'createUser') {
    const email = String(payload.email || '').trim().toLowerCase();
    const displayName = String(payload.displayName || '').trim().slice(0, 100);
    const role = String(payload.role || 'admin');
    const password = String(payload.password || '');
    if (!email || !displayName || password.length < 8) {
      throw new Error('Valid name, email, and 8+ character password are required.');
    }

    const { initializeApp, getApps, deleteApp } = await import(`https://www.gstatic.com/firebasejs/${SDK_VER}/firebase-app.js`);
    const appName = `provisioner-${Date.now()}`;
    const secApp = getApps().some((a) => a.name === appName)
      ? getApps().find((a) => a.name === appName)
      : initializeApp(config, appName);
    const secAuth = authMod.getAuth(secApp);
    if (authMod.setPersistence && authMod.inMemoryPersistence) {
      await authMod.setPersistence(secAuth, authMod.inMemoryPersistence);
    }

    let newUid = '';
    try {
      const cred = await authMod.createUserWithEmailAndPassword(secAuth, email, password);
      newUid = cred.user.uid;
      await authMod.updateProfile(cred.user, { displayName }).catch(() => {});
      await authMod.signOut(secAuth).catch(() => {});
    } catch (err) {
      await deleteApp(secApp).catch(() => {});
      throw new Error(friendlyAuthError(err.code));
    }
    await deleteApp(secApp).catch(() => {});

    const permissionsMatrix = role === 'admin' ? (payload.permissionsMatrix || {}) : {};
    const permissions = role === 'super_admin'
      ? { editContent: true, manageUsers: true, viewAuditLogs: true, publishContent: true, manageProjects: true, manageSkills: true, manageSettings: true, manageMedia: true }
      : (role === 'developer'
          ? { editContent: true, manageUsers: false, viewAuditLogs: false, publishContent: true, manageProjects: true, manageSkills: true, manageSettings: false, manageMedia: true }
          : toLegacyPermFlags(permissionsMatrix));

    const docData = {
      uid: newUid,
      email,
      displayName,
      role,
      active: true,
      status: 'active',
      permissions,
      permissionsMatrix,
      createdAt: serverTs,
      updatedAt: serverTs,
      createdBy: ctx.user.uid
    };
    if (payload.designation) docData.designation = String(payload.designation).slice(0, 80);
    if (payload.department) docData.department = String(payload.department).slice(0, 80);

    await fsMod.setDoc(fsMod.doc(db, 'users', newUid), docData);
    if (rtdb) {
      await dbMod.set(dbMod.ref(rtdb, `userStatus/${newUid}`), { active: true, role, updatedAt: nowMs }).catch(() => {});
      await dbMod.set(dbMod.ref(rtdb, `liveSync/permissionsVersion/${newUid}`), { version: 1, updatedAt: nowMs }).catch(() => {});
    }
    await writeAuditLog(ctx, { action: 'USER_CREATED', target: email, summary: `Created ${role} account for ${displayName}` });
    return { ok: true, uid: newUid, email, role };
  }

  if (action === 'inviteUser') {
    const email = String(payload.email || '').trim().toLowerCase();
    const displayName = String(payload.displayName || '').trim().slice(0, 100);
    const role = String(payload.role || 'admin');
    const days = Math.max(1, Math.min(30, Number(payload.expiresDays) || 7));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Valid email is required.');

    const invRef = await fsMod.addDoc(fsMod.collection(db, 'invitations'), {
      email,
      displayName,
      role,
      status: 'pending',
      expiresAt: fsMod.Timestamp.fromMillis(nowMs + days * 86_400_000),
      createdBy: ctx.user.uid,
      createdByEmail: ctx.user.email || '',
      createdAt: serverTs,
      updatedAt: serverTs
    });
    await writeAuditLog(ctx, { action: 'INVITATION_CREATED', target: email, summary: `Created ${role} invitation for ${email}` });
    return { ok: true, invitationId: invRef.id };
  }

  if (action === 'toggleStatus' || action === 'toggleActive') {
    const targetUid = String(payload.uid || '');
    const status = action === 'toggleActive' ? (payload.active ? 'active' : 'inactive') : String(payload.status || 'inactive');
    if (targetUid === ctx.user.uid && status !== 'active') throw new Error('Cannot deactivate your own account.');
    const active = status === 'active';
    const snap = await fsMod.getDoc(fsMod.doc(db, 'users', targetUid));
    if (!snap.exists()) throw new Error('Account not found.');
    const prev = snap.data();

    await fsMod.updateDoc(fsMod.doc(db, 'users', targetUid), { active, status, updatedAt: serverTs });
    if (rtdb) {
      await dbMod.set(dbMod.ref(rtdb, `userStatus/${targetUid}`), { active, role: prev.role, updatedAt: nowMs }).catch(() => {});
      await dbMod.set(dbMod.ref(rtdb, `liveSync/permissionsVersion/${targetUid}`), { version: nowMs, updatedAt: nowMs }).catch(() => {});
    }
    await writeAuditLog(ctx, {
      action: status === 'suspended' ? 'USER_SUSPENDED' : active ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
      target: prev.email || targetUid,
      summary: `Changed status for ${prev.email || targetUid} to ${status}`
    });
    return { ok: true, uid: targetUid, status, active };
  }

  if (action === 'updatePermissions') {
    const targetUid = String(payload.uid || '');
    const permissionsMatrix = payload.permissionsMatrix || {};
    const legacyPerms = toLegacyPermFlags(permissionsMatrix);
    const expiryTs = {};
    Object.entries(payload.permissionExpiry || {}).forEach(([mod, val]) => {
      const ms = typeof val === 'number' ? val : Date.parse(val);
      if (Number.isFinite(ms) && ms > 0) expiryTs[mod] = fsMod.Timestamp.fromMillis(ms);
    });

    let prevMatrix = {};
    let targetEmail = targetUid;
    await fsMod.runTransaction(db, async (tx) => {
      const ref = fsMod.doc(db, 'users', targetUid);
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Account not found.');
      const cur = snap.data();
      prevMatrix = cur.permissionsMatrix || {};
      targetEmail = cur.email || targetUid;
      tx.update(ref, { permissionsMatrix, permissionExpiry: expiryTs, permissions: legacyPerms, updatedAt: serverTs });
      tx.set(fsMod.doc(fsMod.collection(db, 'permissionHistory')), {
        targetUid, targetEmail, actorUid: ctx.user.uid, actorEmail: ctx.user.email || '',
        before: prevMatrix, after: permissionsMatrix, timestamp: serverTs, createdAtMs: nowMs
      });
    });
    if (rtdb) await dbMod.set(dbMod.ref(rtdb, `liveSync/permissionsVersion/${targetUid}`), { version: nowMs, updatedAt: nowMs }).catch(() => {});
    await writeAuditLog(ctx, { action: 'PERMISSIONS_UPDATED', target: targetEmail, summary: `Updated granular permissions for ${targetEmail}` });
    return { ok: true, uid: targetUid };
  }

  if (action === 'updateUser') {
    const targetUid = String(payload.uid || '');
    const patch = { role: payload.role, updatedAt: serverTs };
    if (payload.displayName) patch.displayName = String(payload.displayName).slice(0, 100);
    ['designation', 'department', 'notes'].forEach((k) => {
      if (typeof payload[k] === 'string') patch[k] = payload[k].slice(0, k === 'notes' ? 500 : 80);
    });
    await fsMod.updateDoc(fsMod.doc(db, 'users', targetUid), patch);
    if (rtdb) await dbMod.set(dbMod.ref(rtdb, `userStatus/${targetUid}`), { active: true, role: patch.role, updatedAt: nowMs }).catch(() => {});
    await writeAuditLog(ctx, { action: 'USER_UPDATED', target: targetUid, summary: `Updated account details (${patch.role})` });
    return { ok: true, uid: targetUid };
  }

  if (action === 'deleteUser') {
    const targetUid = String(payload.uid || '');
    if (targetUid === ctx.user.uid) throw new Error('Cannot delete your own account.');
    await fsMod.deleteDoc(fsMod.doc(db, 'users', targetUid));
    if (rtdb) {
      await dbMod.remove(dbMod.ref(rtdb, `userStatus/${targetUid}`)).catch(() => {});
      await dbMod.remove(dbMod.ref(rtdb, `presence/${targetUid}`)).catch(() => {});
    }
    await writeAuditLog(ctx, { action: 'USER_DELETED', target: targetUid, summary: `Removed portal access for ${targetUid}` });
    return { ok: true, uid: targetUid };
  }

  if (action === 'setLockdown') {
    const lockdown = Boolean(payload.lockdown);
    await fsMod.setDoc(fsMod.doc(db, 'systemConfig', 'security'), {
      lockdown, reason: String(payload.reason || '').slice(0, 240), updatedAt: serverTs, updatedBy: ctx.user.uid
    }, { merge: true });
    if (rtdb) await dbMod.set(dbMod.ref(rtdb, 'liveSync/lockdown'), { active: lockdown, updatedAt: nowMs }).catch(() => {});
    await writeAuditLog(ctx, { action: lockdown ? 'EMERGENCY_LOCKDOWN_ON' : 'EMERGENCY_LOCKDOWN_OFF', target: 'systemConfig/security', summary: lockdown ? 'Activated emergency lockdown' : 'Lifted emergency lockdown' });
    return { ok: true, lockdown };
  }

  if (action === 'revokeSessions') {
    throw new Error('Internal error. Please try again later.');
  }

  throw new Error('Something went wrong. Please try again after some time.');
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
