/* ==========================================================================
   SHARED PROFILE & SECURITY MODULE (Section 5 — Used by ALL 3 Panels)
   Identifies the currently authenticated Firebase user, loads actual data,
   and supports: Personal Info, Account Info, Edit Profile, Change Email
   (verifyBeforeUpdateEmail), Change Password (Old -> New -> Confirm with
   reauthentication), Change Phone (OTP + reCAPTCHA), Account Security
   (MFA, active sessions, revoke sessions), and Preferences.
   Never stores, logs, or displays passwords, tokens, or secrets.
   ========================================================================== */

import { $, esc, fmtTime, showToast, setAlert, statusBadge, confirmDialog, renderEmptyState } from './ui.js';
import { callAdminAPI, friendlyAuthError, writeAuditLog } from './firebase-client.js';
import { formatRole, normalizeProfileStatus } from './rbac.js';

export async function renderProfileModule(container, ctx) {
  const { user, profile, fb } = ctx;
  if (!user || !profile || !fb) {
    container.innerHTML = renderEmptyState({ icon: 'fas fa-user-slash', title: 'Not signed in', desc: 'Sign in with Firebase Authentication to load your profile.' });
    return;
  }
  const { db, auth, fsMod, authMod, storage, stMod } = fb;
  const status = normalizeProfileStatus(profile);
  const providers = (user.providerData || []).map((p) => p.providerId).join(', ') || 'password';
  const mfaCount = authMod.multiFactor ? (authMod.multiFactor(user).enrolledFactors || []).length : 0;
  const activeTab = container._profileTab || 'overview';

  let sessions = [];
  if (activeTab === 'security') {
    try {
      const snap = await fsMod.getDocs(fsMod.collection(db, 'sessions', user.uid, 'devices'));
      sessions = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.lastActiveMs || 0) - (a.lastActiveMs || 0));
    } catch { sessions = []; }
  }

  let recentActivity = [];
  if (activeTab === 'security' && profile.role === 'super_admin') {
    try {
      const q = fsMod.query(fsMod.collection(db, 'auditLogs'), fsMod.where('actorUid', '==', user.uid), fsMod.limit(12));
      const snap = await fsMod.getDocs(q);
      recentActivity = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
    } catch { recentActivity = []; }
  }

  const avatarHtml = profile.photoURL
    ? `<img src="${esc(profile.photoURL)}" alt="${esc(profile.displayName || 'Profile photo')}" class="prof-avatar-img">`
    : `<div class="prof-avatar-fallback" aria-hidden="true">${esc((profile.displayName || user.email || '?').slice(0, 2).toUpperCase())}</div>`;

  container.innerHTML = `
    <div class="p-panel prof-hero">
      <div class="prof-hero-left">
        ${avatarHtml}
        <div>
          <h2 class="prof-name">${esc(profile.displayName || 'Unnamed User')}</h2>
          <p class="prof-email">${esc(user.email || '—')}</p>
          <div style="display:flex;flex-wrap:wrap;gap:0.4rem;margin-top:0.4rem;">
            <span class="pill pill-accent pill-mono">${esc(formatRole(profile.role))}</span>
            ${statusBadge(status)}
            ${statusBadge(user.emailVerified ? 'verified' : 'unverified', user.emailVerified ? 'Email Verified' : 'Email Unverified')}
          </div>
        </div>
      </div>
      <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
        ${!user.emailVerified ? `<button type="button" class="btn btn-secondary btn-sm" id="prof-send-verify"><i class="fas fa-envelope-circle-check"></i> Verify Email</button>` : ''}
      </div>
    </div>

    <div class="cms-tabs" role="tablist" aria-label="Profile sections">
      ${[
        ['overview', 'Personal & Account', 'fas fa-id-card'],
        ['edit', 'Edit Profile', 'fas fa-user-pen'],
        ['email', 'Change Email', 'fas fa-envelope'],
        ['password', 'Change Password', 'fas fa-key'],
        ['phone', 'Change Phone', 'fas fa-mobile-screen'],
        ['security', 'Security & Sessions', 'fas fa-shield-halved'],
        ['prefs', 'Preferences', 'fas fa-sliders']
      ].map(([id, label, icon]) => `
        <button type="button" class="cms-tab ${activeTab === id ? 'active' : ''}" data-ptab="${id}">
          <i class="${icon}" aria-hidden="true"></i> ${label}
        </button>
      `).join('')}
    </div>

    <div class="p-alert" id="prof-alert" role="status" aria-live="polite"></div>
    <div class="p-panel" id="prof-tab-body"></div>
  `;

  container.querySelectorAll('[data-ptab]').forEach((b) => b.addEventListener('click', () => {
    container._profileTab = b.getAttribute('data-ptab');
    renderProfileModule(container, ctx);
  }));

  $('#prof-send-verify', container)?.addEventListener('click', async () => {
    try {
      await authMod.sendEmailVerification(user);
      showToast('Verification email sent via Firebase Auth.');
      await writeAuditLog(ctx, { action: 'EMAIL_VERIFICATION_SENT', target: user.email, summary: 'Requested email verification link' });
    } catch (e) { setAlert('#prof-alert', 'error', friendlyAuthError(e.code) || e.message); }
  });

  const body = $('#prof-tab-body', container);

  if (activeTab === 'overview') {
    body.innerHTML = `
      <div class="p-two-col">
        <div>
          <h3 class="p-subhead">Personal Information</h3>
          <dl class="p-kv-list">
            <div><dt>Full Name</dt><dd>${esc(profile.displayName || '—')}</dd></div>
            <div><dt>Email</dt><dd>${esc(user.email || '—')}</dd></div>
            <div><dt>Mobile</dt><dd>${esc(profile.mobile || user.phoneNumber || 'Not set')}</dd></div>
            <div><dt>Alternate Mobile</dt><dd>${esc(profile.altMobile || 'Not set')}</dd></div>
            <div><dt>Designation</dt><dd>${esc(profile.designation || 'Not set')}</dd></div>
            <div><dt>Department</dt><dd>${esc(profile.department || 'Not set')}</dd></div>
            <div><dt>Bio</dt><dd>${esc(profile.bio || 'Not set')}</dd></div>
            <div><dt>Language</dt><dd>${esc(profile.language || profile.preferences?.language || 'English')}</dd></div>
            <div><dt>Timezone</dt><dd>${esc(profile.timezone || profile.preferences?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone)}</dd></div>
          </dl>
        </div>
        <div>
          <h3 class="p-subhead">Account Information</h3>
          <dl class="p-kv-list">
            <div><dt>Firebase UID</dt><dd><code>${esc(user.uid)}</code></dd></div>
            <div><dt>Assigned Role</dt><dd>${esc(formatRole(profile.role))}</dd></div>
            <div><dt>Account Status</dt><dd>${statusBadge(status)}</dd></div>
            <div><dt>Created</dt><dd>${esc(user.metadata?.creationTime || fmtTime(profile.createdAt))}</dd></div>
            <div><dt>Last Login</dt><dd>${esc(user.metadata?.lastSignInTime || fmtTime(profile.lastLoginAt))}</dd></div>
            <div><dt>Last Profile Update</dt><dd>${esc(fmtTime(profile.updatedAt))}</dd></div>
            <div><dt>Email Verification</dt><dd>${user.emailVerified ? 'Verified' : 'Pending verification'}</dd></div>
            <div><dt>Phone Verification</dt><dd>${user.phoneNumber ? `Verified (${esc(user.phoneNumber)})` : 'Not verified'}</dd></div>
            <div><dt>Auth Provider</dt><dd>${esc(providers)}</dd></div>
            <div><dt>MFA Status</dt><dd>${mfaCount > 0 ? `Enabled (${mfaCount} factor)` : 'Not enrolled'}</dd></div>
          </dl>
        </div>
      </div>
    `;
    return;
  }

  if (activeTab === 'edit') {
    body.innerHTML = `
      <h3 class="p-subhead">Edit Personal Profile</h3>
      <form id="prof-edit-form">
        <div class="cms-row-grid">
          <div class="p-field"><label for="pe-name">Full Name *</label><input class="p-input" id="pe-name" required maxlength="100" value="${esc(profile.displayName || '')}"></div>
          <div class="p-field"><label for="pe-photo">Profile Photo URL (or upload below)</label><input class="p-input" id="pe-photo" type="url" placeholder="https://..." value="${esc(profile.photoURL || '')}"></div>
          <div class="p-field"><label for="pe-alt">Alternate Mobile</label><input class="p-input" id="pe-alt" maxlength="24" placeholder="+91 ..." value="${esc(profile.altMobile || '')}"></div>
          <div class="p-field"><label for="pe-desig">Designation</label><input class="p-input" id="pe-desig" maxlength="80" value="${esc(profile.designation || '')}"></div>
          <div class="p-field"><label for="pe-dept">Department</label><input class="p-input" id="pe-dept" maxlength="80" value="${esc(profile.department || '')}"></div>
          <div class="p-field"><label for="pe-upload">Upload Photo (Firebase Storage)</label><input class="p-input" id="pe-upload" type="file" accept="image/png,image/jpeg,image/webp" style="padding:0.42rem;"></div>
        </div>
        <div class="p-field"><label for="pe-bio">Bio</label><textarea class="p-textarea" id="pe-bio" maxlength="500">${esc(profile.bio || '')}</textarea></div>
        <div style="display:flex;gap:0.5rem;justify-content:flex-end;">
          <button type="submit" class="btn btn-primary btn-sm" id="pe-save"><i class="fas fa-floppy-disk"></i> Save Profile</button>
        </div>
      </form>
    `;
    $('#prof-edit-form', body).addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('#pe-save', body);
      btn.disabled = true;
      setAlert('#prof-alert', '', '');
      try {
        const displayName = $('#pe-name', body).value.trim();
        if (!displayName) throw new Error('Full name is required.');
        let photoURL = $('#pe-photo', body).value.trim();
        const file = $('#pe-upload', body).files?.[0];
        if (file) {
          if (!storage || !stMod) throw new Error('Firebase Storage is not configured for photo uploads.');
          if (file.size > 3 * 1024 * 1024) throw new Error('Photo must be 3 MB or smaller.');
          const fileRef = stMod.ref(storage, `avatars/${user.uid}/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`);
          await stMod.uploadBytes(fileRef, file, { contentType: file.type });
          photoURL = await stMod.getDownloadURL(fileRef);
        }
        const patch = {
          displayName,
          altMobile: $('#pe-alt', body).value.trim(),
          designation: $('#pe-desig', body).value.trim(),
          department: $('#pe-dept', body).value.trim(),
          bio: $('#pe-bio', body).value.trim(),
          updatedAt: fsMod.serverTimestamp()
        };
        if (photoURL) patch.photoURL = photoURL;
        await fsMod.updateDoc(fsMod.doc(db, 'users', user.uid), patch);
        await authMod.updateProfile(user, { displayName, ...(photoURL ? { photoURL } : {}) });
        await writeAuditLog(ctx, { action: 'PROFILE_UPDATED', target: user.uid, summary: 'Updated personal profile details' });
        showToast('Profile updated and synchronized.');
        ctx.profile = { ...ctx.profile, ...patch };
        renderProfileModule(container, ctx);
      } catch (err) {
        setAlert('#prof-alert', 'error', err.message || 'Could not update profile.');
      } finally { btn.disabled = false; }
    });
    return;
  }

  if (activeTab === 'email') {
    body.innerHTML = `
      <h3 class="p-subhead">Change Email Address</h3>
      <p class="p-help">Requires fresh password reauthentication. Firebase sends a verification link to the new address; your email updates <strong>only after</strong> verification is completed.</p>
      <form id="prof-email-form" style="max-width:460px;">
        <div class="p-field"><label>Current Email</label><input class="p-input" value="${esc(user.email || '')}" disabled></div>
        <div class="p-field"><label for="pem-new">New Email Address *</label><input class="p-input" id="pem-new" type="email" required placeholder="new@domain.com"></div>
        <div class="p-field"><label for="pem-pw">Current Password (for verification) *</label><input class="p-input" id="pem-pw" type="password" required autocomplete="current-password"></div>
        <button type="submit" class="btn btn-primary btn-sm" id="pem-submit"><i class="fas fa-paper-plane"></i> Send Verification Link</button>
      </form>
    `;
    $('#prof-email-form', body).addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('#pem-submit', body);
      btn.disabled = true;
      setAlert('#prof-alert', '', '');
      try {
        const newEmail = $('#pem-new', body).value.trim().toLowerCase();
        const curPw = $('#pem-pw', body).value;
        if (newEmail === (user.email || '').toLowerCase()) throw new Error('New email must differ from your current email.');
        const cred = authMod.EmailAuthProvider.credential(user.email, curPw);
        await authMod.reauthenticateWithCredential(user, cred);
        await authMod.verifyBeforeUpdateEmail(user, newEmail);
        await writeAuditLog(ctx, { action: 'EMAIL_CHANGE_REQUESTED', target: user.uid, summary: `Verification sent for pending email change to ${newEmail}` });
        $('#pem-pw', body).value = '';
        setAlert('#prof-alert', 'info', `Pending verification: a confirmation email was sent to ${newEmail}. Your email will update only after you click the verification link.`);
      } catch (err) {
        setAlert('#prof-alert', 'error', err.code ? friendlyAuthError(err.code) : err.message);
      } finally { btn.disabled = false; }
    });
    return;
  }

  if (activeTab === 'password') {
    body.innerHTML = `
      <h3 class="p-subhead">Change Password</h3>
      <p class="p-help">Password is verified through Firebase reauthentication and updated securely. Passwords are never saved to any database, log, or browser storage.</p>
      <form id="prof-pw-form" style="max-width:460px;">
        <div class="p-field"><label for="ppw-old">Old Password *</label><input class="p-input" id="ppw-old" type="password" required autocomplete="current-password"></div>
        <div class="p-field"><label for="ppw-new">New Password *</label><input class="p-input" id="ppw-new" type="password" required minlength="8" autocomplete="new-password" placeholder="Min 8 chars, letters &amp; numbers"></div>
        <div class="p-field"><label for="ppw-confirm">Confirm New Password *</label><input class="p-input" id="ppw-confirm" type="password" required minlength="8" autocomplete="new-password"></div>
        <button type="submit" class="btn btn-primary btn-sm" id="ppw-submit"><i class="fas fa-lock"></i> Update Password</button>
      </form>
    `;
    $('#prof-pw-form', body).addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('#ppw-submit', body);
      btn.disabled = true;
      setAlert('#prof-alert', '', '');
      const oldPw = $('#ppw-old', body).value;
      const newPw = $('#ppw-new', body).value;
      const confPw = $('#ppw-confirm', body).value;
      try {
        if (newPw.length < 8 || !/[A-Za-z]/.test(newPw) || !/\d/.test(newPw)) {
          throw new Error('New password must be at least 8 characters and include both letters and numbers.');
        }
        if (newPw !== confPw) throw new Error('New Password and Confirm New Password do not match.');
        if (newPw === oldPw) throw new Error('New password must be different from your old password.');
        const cred = authMod.EmailAuthProvider.credential(user.email, oldPw);
        await authMod.reauthenticateWithCredential(user, cred);
        await authMod.updatePassword(user, newPw);
        await fsMod.updateDoc(fsMod.doc(db, 'users', user.uid), { updatedAt: fsMod.serverTimestamp() }).catch(() => {});
        await writeAuditLog(ctx, { action: 'PASSWORD_CHANGED', target: user.uid, summary: 'Account password updated after reauthentication' });
        $('#prof-pw-form', body).reset();
        showToast('Password updated securely.');
        setAlert('#prof-alert', 'success', 'Your password has been updated successfully.');
      } catch (err) {
        setAlert('#prof-alert', 'error', err.code ? friendlyAuthError(err.code) : err.message);
      } finally { btn.disabled = false; }
    });
    return;
  }

  if (activeTab === 'phone') {
    body.innerHTML = `
      <h3 class="p-subhead">Change / Verify Phone Number</h3>
      <p class="p-help">Current verified phone: <strong>${esc(user.phoneNumber || 'None')}</strong>. Uses Firebase Phone Auth OTP + reCAPTCHA protection (requires Phone sign-in provider enabled in Firebase Console).</p>
      <div id="phone-recaptcha"></div>
      <form id="prof-phone-send" style="max-width:460px;">
        <div class="p-field"><label for="pph-num">New Mobile Number (E.164 format) *</label><input class="p-input" id="pph-num" type="tel" required placeholder="+916372545510"></div>
        <button type="submit" class="btn btn-primary btn-sm" id="pph-send-btn"><i class="fas fa-sms"></i> Send OTP Code</button>
      </form>
      <form id="prof-phone-confirm" class="hidden" style="max-width:460px;margin-top:1rem;">
        <div class="p-field"><label for="pph-code">6-Digit OTP Code *</label><input class="p-input" id="pph-code" type="text" inputmode="numeric" maxlength="6" required placeholder="123456"></div>
        <button type="submit" class="btn btn-primary btn-sm" id="pph-confirm-btn"><i class="fas fa-check"></i> Verify &amp; Update Number</button>
      </form>
    `;
    let verificationId = null;
    let recaptcha = null;
    $('#prof-phone-send', body).addEventListener('submit', async (e) => {
      e.preventDefault();
      setAlert('#prof-alert', '', '');
      const num = $('#pph-num', body).value.trim();
      if (!/^\+[1-9]\d{7,14}$/.test(num)) {
        setAlert('#prof-alert', 'error', 'Enter a valid international E.164 number (e.g., +916372545510).');
        return;
      }
      try {
        if (!recaptcha) {
          recaptcha = new authMod.RecaptchaVerifier(auth, 'phone-recaptcha', { size: 'invisible' });
        }
        const provider = new authMod.PhoneAuthProvider(auth);
        verificationId = await provider.verifyPhoneNumber(num, recaptcha);
        $('#prof-phone-confirm', body).classList.remove('hidden');
        setAlert('#prof-alert', 'info', `OTP sent to ${num}. Enter the 6-digit code to finish verification.`);
      } catch (err) {
        setAlert('#prof-alert', 'error', err.code ? friendlyAuthError(err.code) : err.message);
      }
    });
    $('#prof-phone-confirm', body).addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!verificationId) return;
      try {
        const code = $('#pph-code', body).value.trim();
        const cred = authMod.PhoneAuthProvider.credential(verificationId, code);
        await authMod.updatePhoneNumber(user, cred);
        await fsMod.updateDoc(fsMod.doc(db, 'users', user.uid), {
          mobile: $('#pph-num', body).value.trim(),
          phoneVerified: true,
          updatedAt: fsMod.serverTimestamp()
        });
        await writeAuditLog(ctx, { action: 'PHONE_UPDATED', target: user.uid, summary: 'Verified and updated mobile number via OTP' });
        showToast('Phone number verified and updated.');
        renderProfileModule(container, ctx);
      } catch (err) {
        setAlert('#prof-alert', 'error', err.code ? friendlyAuthError(err.code) : err.message);
      }
    });
    return;
  }

  if (activeTab === 'security') {
    body.innerHTML = `
      <h3 class="p-subhead">Account Security &amp; Active Sessions</h3>
      <div class="p-stats-grid" style="margin-bottom:1.1rem;">
        <div class="p-stat"><span>MFA Status</span><strong style="font-size:1.1rem;">${mfaCount > 0 ? `Enabled (${mfaCount})` : 'Not Enrolled'}</strong></div>
        <div class="p-stat"><span>Active Devices</span><strong>${sessions.length}</strong></div>
        <div class="p-stat"><span>Email Verified</span><strong style="font-size:1.1rem;">${user.emailVerified ? 'Yes' : 'No'}</strong></div>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-bottom:1.15rem;">
        <button type="button" class="btn btn-secondary btn-sm" id="sec-logout-here"><i class="fas fa-right-from-bracket"></i> Sign Out This Device</button>
        <button type="button" class="btn btn-danger btn-sm" id="sec-revoke-all"><i class="fas fa-ban"></i> Revoke All Sessions</button>
      </div>

      <h4 class="p-subhead" style="margin-top:1rem;">Tracked Browser Sessions</h4>
      ${sessions.length ? `
        <div class="p-table-wrap">
          <table class="p-table">
            <thead><tr><th>Device</th><th>Panel</th><th>Last Active</th><th>Status</th></tr></thead>
            <tbody>
              ${sessions.map((s) => `
                <tr>
                  <td>${esc(s.deviceName || s.device || 'Browser')}</td>
                  <td><span class="pill pill-mono">${esc(s.panel || '—')}</span></td>
                  <td style="font-family:var(--font-mono);font-size:0.75rem;">${esc(fmtTime(s.lastActiveAt || s.lastActiveMs || s.updatedAt || s.createdAt))}</td>
                  <td>${s.id === ctx.sessionId ? statusBadge('active', 'Current') : statusBadge('neutral', 'Active')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : renderEmptyState({ icon: 'fas fa-laptop', title: 'No active session records', desc: 'Session records appear here when active devices sign in.' })}

      ${recentActivity.length ? `
        <h4 class="p-subhead" style="margin-top:1.35rem;">Recent Account Activity</h4>
        <div class="p-table-wrap">
          <table class="p-table">
            <thead><tr><th>Action</th><th>Summary</th><th>Time</th></tr></thead>
            <tbody>
              ${recentActivity.map((a) => `
                <tr>
                  <td><span class="pill pill-accent pill-mono">${esc(a.action)}</span></td>
                  <td>${esc(a.summary)}</td>
                  <td style="font-family:var(--font-mono);font-size:0.74rem;white-space:nowrap;">${esc(fmtTime(a.createdAtMs || a.timestamp))}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}
    `;

    $('#sec-logout-here', body)?.addEventListener('click', () => ctx.signOut());
    $('#sec-revoke-all', body)?.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Revoke All Active Sessions',
        message: 'This revokes refresh tokens across every device signed in with your account. You will need to sign in again.',
        confirmLabel: 'Revoke All',
        danger: true
      });
      if (!ok) return;
      try {
        await callAdminAPI(ctx, { action: 'revokeSessions', uid: user.uid });
        showToast('All sessions revoked.');
        await ctx.signOut();
      } catch (err) {
        setAlert('#prof-alert', 'error', err.message);
      }
    });
    return;
  }

  if (activeTab === 'prefs') {
    const prefs = profile.preferences || {};
    const curTheme = document.documentElement.getAttribute('data-theme') || 'light';
    const curLang = profile.language || prefs.language || 'English';
    const curTz = profile.timezone || prefs.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    body.innerHTML = `
      <h3 class="p-subhead">Interface Preferences</h3>
      <form id="prof-prefs-form" style="max-width:460px;">
        <div class="p-field">
          <label for="pp-theme">Theme</label>
          <select class="p-select" id="pp-theme">
            <option value="light" ${curTheme === 'light' ? 'selected' : ''}>Cool Glacial Ocean (Light)</option>
            <option value="dark" ${curTheme === 'dark' ? 'selected' : ''}>Deep Ocean (Dark)</option>
          </select>
        </div>
        <div class="p-field">
          <label for="pp-lang">Preferred Language</label>
          <select class="p-select" id="pp-lang">
            ${['English', 'Hindi', 'Odia'].map((l) => `<option value="${l}" ${curLang === l ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </div>
        <div class="p-field"><label for="pp-tz">Timezone</label><input class="p-input" id="pp-tz" value="${esc(curTz)}"></div>
        <button type="submit" class="btn btn-primary btn-sm"><i class="fas fa-floppy-disk"></i> Save Preferences</button>
      </form>
    `;
    $('#prof-prefs-form', body).addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const theme = $('#pp-theme', body).value;
        const language = $('#pp-lang', body).value;
        const timezone = $('#pp-tz', body).value.trim() || 'Asia/Kolkata';
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('ab_theme_v4', theme);
        await fsMod.updateDoc(fsMod.doc(db, 'users', user.uid), {
          language, timezone, preferences: { theme, language, timezone }, updatedAt: fsMod.serverTimestamp()
        });
        ctx.profile = { ...ctx.profile, language, timezone, preferences: { theme, language, timezone } };
        showToast('Preferences saved.');
      } catch (err) {
        setAlert('#prof-alert', 'error', err.message);
      }
    });
  }
}
