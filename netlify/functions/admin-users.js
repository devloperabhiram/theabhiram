/* ==========================================================================
   NETLIFY SERVERLESS — TRUSTED FIREBASE ADMIN BACKEND
   Enforces server-side authentication (ID token + checkRevoked), role checks,
   emergency lockdown, atomic permission transactions, session revocation,
   Custom Claims sync, RTDB mirror, and immutable audit logging.

   REQUIRED SERVER ENVIRONMENT VARIABLES (Netlify → Site Settings → Env vars):
   - FIREBASE_SERVICE_ACCOUNT_JSON  (full JSON string) OR:
     - FIREBASE_PROJECT_ID
     - FIREBASE_CLIENT_EMAIL
     - FIREBASE_PRIVATE_KEY (literal \n newlines preserved)
   - FIREBASE_DATABASE_URL (optional RTDB URL)
   Install `firebase-admin` in package.json ONLY when deploying with live keys.
   ========================================================================== */

let adminApp = null;
const VALID_ROLES = new Set(['super_admin', 'admin', 'developer']);
const VALID_STATUSES = new Set(['active', 'inactive', 'suspended', 'pending']);
const MODULE_ACTIONS = {
  dashboard: ['view'],
  website_content: ['view', 'create', 'edit', 'delete', 'approve', 'publish'],
  projects: ['view', 'create', 'edit', 'delete', 'publish', 'export'],
  skills: ['view', 'create', 'edit', 'delete', 'publish'],
  experience: ['view', 'create', 'edit', 'delete', 'publish'],
  education: ['view', 'create', 'edit', 'delete', 'publish'],
  certifications: ['view', 'create', 'edit', 'delete', 'publish'],
  contact_inquiries: ['view', 'edit', 'delete', 'export', 'manage'],
  media: ['view', 'create', 'edit', 'delete', 'manage'],
  analytics: ['view', 'export'],
  notifications: ['view', 'edit', 'manage'],
  reports: ['view', 'export'],
  data_export: ['view', 'export'],
  account_management: ['view', 'create', 'edit', 'delete', 'approve', 'manage'],
  admin_settings: ['view', 'edit', 'manage']
};

/* Simple in-memory per-instance rate limiter for unauthenticated security logs */
const rateMap = new Map();
function allowRate(key, limit = 12, windowMs = 60_000) {
  const now = Date.now();
  const entry = rateMap.get(key) || { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) { entry.count = 0; entry.resetAt = now + windowMs; }
  entry.count += 1;
  rateMap.set(key, entry);
  return entry.count <= limit;
}

function getAdmin() {
  if (adminApp) return adminApp;
  const admin = require('firebase-admin');
  if (admin.apps.length) { adminApp = admin; return adminApp; }

  let credential;
  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    credential = admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON));
  } else if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
    credential = admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
    });
  } else {
    throw new Error('UNCONFIGURED_ADMIN_SDK');
  }
  admin.initializeApp({
    credential,
    databaseURL: process.env.FIREBASE_DATABASE_URL || undefined
  });
  adminApp = admin;
  return adminApp;
}

function jsonRes(statusCode, payload) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store'
    },
    body: JSON.stringify(payload)
  };
}

function sanitizeMatrix(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  Object.keys(MODULE_ACTIONS).forEach((mod) => {
    const allowed = MODULE_ACTIONS[mod];
    const list = Array.isArray(raw[mod]) ? raw[mod].filter((a) => allowed.includes(a)) : [];
    if (list.length) out[mod] = [...new Set(list)];
  });
  return out;
}

function toLegacyPerms(matrix) {
  const has = (m, acts) => Array.isArray(matrix[m]) && acts.some((a) => matrix[m].includes(a));
  return {
    editContent: has('website_content', ['create', 'edit', 'publish', 'delete']),
    manageUsers: has('account_management', ['create', 'edit', 'delete', 'manage']),
    viewAuditLogs: has('reports', ['view']) && has('account_management', ['view']),
    publishContent: has('website_content', ['publish']),
    manageProjects: has('projects', ['create', 'edit', 'delete', 'publish']),
    manageSkills: has('skills', ['create', 'edit', 'delete', 'publish']),
    manageSettings: has('admin_settings', ['edit', 'manage']),
    manageMedia: has('media', ['create', 'edit', 'delete', 'manage'])
  };
}

function sanitizeExpiry(raw, admin) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  Object.keys(raw).forEach((mod) => {
    if (!MODULE_ACTIONS[mod]) return;
    const ms = typeof raw[mod] === 'number' ? raw[mod] : Date.parse(raw[mod]);
    if (Number.isFinite(ms) && ms > 0) {
      out[mod] = admin?.firestore?.Timestamp ? admin.firestore.Timestamp.fromMillis(ms) : ms;
    }
  });
  return out;
}

exports.handler = async function (event) {
  if (event.httpMethod !== 'POST') {
    return jsonRes(405, { ok: false, error: 'Method Not Allowed' });
  }

  let body;
  try { body = JSON.parse(event.body || '{}'); }
  catch { return jsonRes(400, { ok: false, error: 'Invalid JSON request body.' }); }

  const action = String(body.action || '');
  let admin;
  try { admin = getAdmin(); }
  catch (err) {
    console.error('[admin-users] backend init failed:', err.message);
    return jsonRes(503, {
      ok: false,
      error: 'Internal error. Please try again later.'
    });
  }

  const { getFirestore, FieldValue, Timestamp } = require('firebase-admin/firestore');
  const db = getFirestore(process.env.FIREBASE_FIRESTORE_DATABASE_ID || 'default');
  const rtdb = process.env.FIREBASE_DATABASE_URL ? admin.database() : null;
  const nowMs = Date.now();
  const serverTs = FieldValue.serverTimestamp();
  const ip = event.headers['x-forwarded-for']?.split(',')[0]?.trim() || 'unknown';

  /* Unauthenticated rate-limited failed-login event logger (never logs secrets!) */
  if (action === 'logSecurityEvent') {
    if (!allowRate(`sec_${ip}`, 15, 60_000)) return jsonRes(429, { ok: false, error: 'Rate limited' });
    await db.collection('securityEvents').add({
      type: String(body.type || 'login_failed').replace(/[^a-zA-Z0-9_:-]/g, '').slice(0, 48),
      email: String(body.email || '').toLowerCase().slice(0, 200),
      panel: String(body.panel || 'unknown').slice(0, 32),
      code: String(body.code || '').slice(0, 64),
      timestamp: serverTs,
      createdAtMs: nowMs
    });
    return jsonRes(200, { ok: true });
  }

  /* Verify caller Firebase ID Token (with revocation check) */
  const authHeader = event.headers.authorization || event.headers.Authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  if (!match) return jsonRes(401, { ok: false, error: 'Missing Authorization Bearer token.' });

  let caller;
  try { caller = await admin.auth().verifyIdToken(match[1], true); }
  catch { return jsonRes(401, { ok: false, error: 'Invalid, expired, or revoked authentication token.' }); }

  const callerSnap = await db.collection('users').doc(caller.uid).get();
  if (!callerSnap.exists) return jsonRes(403, { ok: false, error: 'Portal profile not found.' });
  const callerProfile = callerSnap.data();
  const callerActive = callerProfile.active === true && (!callerProfile.status || callerProfile.status === 'active');
  if (!callerActive) return jsonRes(403, { ok: false, error: 'Account is inactive or suspended.' });

  const isSuper = callerProfile.role === 'super_admin';

  async function writeAudit(act, target, summary, before = null, after = null, details = {}) {
    const doc = {
      actorUid: caller.uid,
      actorEmail: caller.email || callerProfile.email || '',
      actorRole: callerProfile.role,
      action: act,
      target: String(target || '').slice(0, 200),
      summary: String(summary || '').slice(0, 500),
      details,
      timestamp: serverTs,
      createdAtMs: nowMs
    };
    if (before) doc.before = before;
    if (after) doc.after = after;
    await db.collection('auditLogs').add(doc);
  }

  /* Any active user may revoke all of their own sessions */
  if (action === 'revokeSessions') {
    const targetUid = String(body.uid || caller.uid);
    if (targetUid !== caller.uid && !isSuper) {
      return jsonRes(403, { ok: false, error: 'Super Admin authority required to revoke another user\'s sessions.' });
    }
    await admin.auth().revokeRefreshTokens(targetUid);
    const sessionsRef = db.collection('sessions').doc(targetUid).collection('devices');
    const sessSnap = await sessionsRef.get();
    const batch = db.batch();
    sessSnap.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    await writeAudit('SESSION_REVOKED', targetUid, `Revoked all active sessions for ${targetUid}`);
    return jsonRes(200, { ok: true, uid: targetUid, revoked: sessSnap.size });
  }

  /* All remaining actions strictly require active Super Admin */
  if (!isSuper) {
    return jsonRes(403, { ok: false, error: 'Super Admin authority required.' });
  }

  try {
    if (action === 'createUser') {
      const email = String(body.email || '').trim().toLowerCase();
      const displayName = String(body.displayName || '').trim().slice(0, 100);
      const role = String(body.role || 'admin');
      const password = String(body.password || '');
      const mobile = String(body.mobile || '').trim().slice(0, 24);
      const designation = String(body.designation || '').trim().slice(0, 80);
      const department = String(body.department || '').trim().slice(0, 80);
      const permissionsMatrix = role === 'admin' ? sanitizeMatrix(body.permissionsMatrix) : {};
      const permissionExpiry = role === 'admin' ? sanitizeExpiry(body.permissionExpiry, admin) : {};

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonRes(422, { ok: false, error: 'Valid email is required.' });
      if (!displayName) return jsonRes(422, { ok: false, error: 'Full name is required.' });
      if (!VALID_ROLES.has(role)) return jsonRes(422, { ok: false, error: 'Invalid role.' });
      if (password.length < 8) return jsonRes(422, { ok: false, error: 'Initial password must be at least 8 characters.' });

      const userRecord = await admin.auth().createUser({
        email, password, displayName, disabled: false, emailVerified: false
      });
      await admin.auth().setCustomUserClaims(userRecord.uid, { role, active: true });

      const profileDoc = {
        uid: userRecord.uid,
        email,
        displayName,
        role,
        active: true,
        status: 'active',
        mobile,
        designation,
        department,
        permissionsMatrix,
        permissionExpiry,
        permissions: role === 'super_admin'
          ? { editContent: true, manageUsers: true, viewAuditLogs: true, publishContent: true, manageProjects: true, manageSkills: true, manageSettings: true, manageMedia: true }
          : toLegacyPerms(permissionsMatrix),
        createdAt: serverTs,
        updatedAt: serverTs,
        createdBy: caller.uid
      };
      await db.collection('users').doc(userRecord.uid).set(profileDoc);
      if (rtdb) {
        await rtdb.ref(`userStatus/${userRecord.uid}`).set({ active: true, role, updatedAt: nowMs });
        await rtdb.ref(`liveSync/permissionsVersion/${userRecord.uid}`).set({ version: 1, updatedAt: nowMs });
      }
      await writeAudit('USER_CREATED', email, `Created ${role} account for ${displayName}`, null, { role, status: 'active', modules: Object.keys(permissionsMatrix) });
      return jsonRes(201, { ok: true, uid: userRecord.uid, email, role });
    }

    if (action === 'inviteUser') {
      const email = String(body.email || '').trim().toLowerCase();
      const displayName = String(body.displayName || '').trim().slice(0, 100);
      const role = String(body.role || 'admin');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !VALID_ROLES.has(role)) {
        return jsonRes(422, { ok: false, error: 'Valid email and role required.' });
      }
      const days = Math.max(1, Math.min(30, Number(body.expiresDays) || 7));
      const invRef = await db.collection('invitations').add({
        email,
        displayName,
        role,
        permissionsMatrix: role === 'admin' ? sanitizeMatrix(body.permissionsMatrix) : {},
        status: 'pending',
        expiresAt: Timestamp.fromMillis(nowMs + days * 86_400_000),
        createdBy: caller.uid,
        createdByEmail: caller.email || '',
        createdAt: serverTs,
        updatedAt: serverTs
      });
      await writeAudit('INVITATION_CREATED', email, `Created ${role} invitation for ${email}`, null, { role, invitationId: invRef.id });
      return jsonRes(201, { ok: true, invitationId: invRef.id });
    }

    if (action === 'toggleStatus' || action === 'toggleActive') {
      const targetUid = String(body.uid || '');
      const status = action === 'toggleActive'
        ? (body.active ? 'active' : 'inactive')
        : String(body.status || 'inactive');
      if (!targetUid || !VALID_STATUSES.has(status)) return jsonRes(422, { ok: false, error: 'Valid uid and status required.' });
      if (targetUid === caller.uid && status !== 'active') {
        return jsonRes(400, { ok: false, error: 'You cannot deactivate or suspend your own Super Admin account.' });
      }
      const active = status === 'active';
      const snap = await db.collection('users').doc(targetUid).get();
      if (!snap.exists) return jsonRes(404, { ok: false, error: 'User profile not found.' });
      const prev = snap.data();

      await admin.auth().updateUser(targetUid, { disabled: !active });
      await admin.auth().setCustomUserClaims(targetUid, { role: prev.role, active });
      if (!active) await admin.auth().revokeRefreshTokens(targetUid);

      await db.collection('users').doc(targetUid).update({ active, status, updatedAt: serverTs });
      if (rtdb) {
        await rtdb.ref(`userStatus/${targetUid}`).set({ active, role: prev.role, updatedAt: nowMs });
        await rtdb.ref(`liveSync/permissionsVersion/${targetUid}`).set({ version: nowMs, updatedAt: nowMs });
      }
      await writeAudit(
        status === 'suspended' ? 'USER_SUSPENDED' : active ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
        prev.email || targetUid,
        `Changed account status for ${prev.email || targetUid}: ${prev.status || prev.active} → ${status}`,
        { status: prev.status || (prev.active ? 'active' : 'inactive') },
        { status }
      );
      return jsonRes(200, { ok: true, uid: targetUid, status, active });
    }

    if (action === 'updatePermissions') {
      const targetUid = String(body.uid || '');
      if (!targetUid) return jsonRes(422, { ok: false, error: 'Target uid required.' });
      const permissionsMatrix = sanitizeMatrix(body.permissionsMatrix);
      const permissionExpiry = sanitizeExpiry(body.permissionExpiry, admin);
      const legacyPerms = toLegacyPerms(permissionsMatrix);

      let prevMatrix = {};
      let targetEmail = targetUid;
      let targetRole = 'admin';
      await db.runTransaction(async (tx) => {
        const ref = db.collection('users').doc(targetUid);
        const snap = await tx.get(ref);
        if (!snap.exists) throw new Error('User profile not found.');
        const cur = snap.data();
        prevMatrix = cur.permissionsMatrix || {};
        targetEmail = cur.email || targetUid;
        targetRole = cur.role || 'admin';
        if (targetRole === 'super_admin') throw new Error('Super Admin permissions cannot be restricted via matrix.');
        tx.update(ref, { permissionsMatrix, permissionExpiry, permissions: legacyPerms, updatedAt: serverTs });
        tx.set(db.collection('permissionHistory').doc(), {
          targetUid, targetEmail,
          actorUid: caller.uid,
          actorEmail: caller.email || '',
          before: prevMatrix,
          after: permissionsMatrix,
          expiry: permissionExpiry,
          timestamp: serverTs,
          createdAtMs: nowMs
        });
      });

      if (rtdb) {
        await rtdb.ref(`liveSync/permissionsVersion/${targetUid}`).set({ version: nowMs, updatedAt: nowMs });
      }
      await writeAudit('PERMISSIONS_UPDATED', targetEmail, `Updated granular permissions for ${targetEmail}`, prevMatrix, permissionsMatrix);
      return jsonRes(200, { ok: true, uid: targetUid });
    }

    if (action === 'updateUser') {
      const targetUid = String(body.uid || '');
      if (!targetUid) return jsonRes(422, { ok: false, error: 'Target uid required.' });
      const snap = await db.collection('users').doc(targetUid).get();
      if (!snap.exists) return jsonRes(404, { ok: false, error: 'User profile not found.' });
      const cur = snap.data();

      const role = body.role ? String(body.role) : cur.role;
      if (!VALID_ROLES.has(role)) return jsonRes(422, { ok: false, error: 'Invalid role.' });
      if (targetUid === caller.uid && role !== 'super_admin') {
        return jsonRes(400, { ok: false, error: 'Cannot demote your own Super Admin role.' });
      }

      const patch = { role, updatedAt: serverTs };
      if (typeof body.displayName === 'string' && body.displayName.trim()) {
        patch.displayName = body.displayName.trim().slice(0, 100);
        await admin.auth().updateUser(targetUid, { displayName: patch.displayName });
      }
      ['mobile', 'designation', 'department', 'notes'].forEach((k) => {
        if (typeof body[k] === 'string') patch[k] = body[k].trim().slice(0, k === 'notes' ? 500 : 80);
      });
      if (body.permissionsMatrix && role === 'admin') {
        patch.permissionsMatrix = sanitizeMatrix(body.permissionsMatrix);
        patch.permissions = toLegacyPerms(patch.permissionsMatrix);
      }
      if (body.permissionExpiry && role === 'admin') {
        patch.permissionExpiry = sanitizeExpiry(body.permissionExpiry, admin);
      }

      await admin.auth().setCustomUserClaims(targetUid, { role, active: cur.active !== false });
      await db.collection('users').doc(targetUid).update(patch);
      if (rtdb) {
        await rtdb.ref(`userStatus/${targetUid}`).set({ active: cur.active !== false, role, updatedAt: nowMs });
        await rtdb.ref(`liveSync/permissionsVersion/${targetUid}`).set({ version: nowMs, updatedAt: nowMs });
      }
      await writeAudit('USER_UPDATED', cur.email || targetUid, `Updated user profile/role for ${cur.email || targetUid}`, { role: cur.role, displayName: cur.displayName }, { role, displayName: patch.displayName || cur.displayName });
      return jsonRes(200, { ok: true, uid: targetUid });
    }

    if (action === 'deleteUser') {
      const targetUid = String(body.uid || '');
      if (!targetUid) return jsonRes(422, { ok: false, error: 'Target uid required.' });
      if (targetUid === caller.uid) return jsonRes(400, { ok: false, error: 'Cannot delete your own Super Admin account.' });

      const snap = await db.collection('users').doc(targetUid).get();
      const targetEmail = snap.exists ? (snap.data().email || targetUid) : targetUid;
      try { await admin.auth().deleteUser(targetUid); }
      catch (e) { if (e.code !== 'auth/user-not-found') throw e; }
      await db.collection('users').doc(targetUid).delete();
      if (rtdb) {
        await rtdb.ref(`userStatus/${targetUid}`).remove();
        await rtdb.ref(`presence/${targetUid}`).remove();
        await rtdb.ref(`liveSync/permissionsVersion/${targetUid}`).remove();
      }
      await writeAudit('USER_DELETED', targetEmail, `Deleted portal account ${targetEmail}`, { uid: targetUid }, null);
      return jsonRes(200, { ok: true, uid: targetUid });
    }

    if (action === 'setLockdown') {
      const lockdown = Boolean(body.lockdown);
      const reason = String(body.reason || '').trim().slice(0, 240);
      await db.collection('systemConfig').doc('security').set({
        lockdown,
        reason,
        updatedAt: serverTs,
        updatedAtMs: nowMs,
        updatedBy: caller.uid
      }, { merge: true });
      if (rtdb) await rtdb.ref('liveSync/lockdown').set({ active: lockdown, updatedAt: nowMs });
      await writeAudit(lockdown ? 'EMERGENCY_LOCKDOWN_ON' : 'EMERGENCY_LOCKDOWN_OFF', 'systemConfig/security', lockdown ? `Activated emergency lockdown: ${reason}` : 'Lifted emergency lockdown');
      return jsonRes(200, { ok: true, lockdown });
    }

    return jsonRes(400, { ok: false, error: `Unknown action: ${action}` });
  } catch (err) {
    console.error('[admin-users] action failed:', err.message);
    return jsonRes(500, { ok: false, error: 'Internal error. Please try again later.' });
  }
};
