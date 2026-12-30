/* ==========================================================================
   SHARED INDEPENDENT PANEL SHELL
   Handles Firebase Auth login, Forgot Password, STRICT panel role isolation,
   real-time Firestore + RTDB suspension/revocation/lockdown enforcement,
   session tracking, dynamic sidebar, hash routing & unauthorized guard.
   ========================================================================== */

import { $, $$, esc, showToast, setAlert, initTheme, renderEmptyState } from './ui.js';
import {
  getFirebaseConfig, loadFirebase, createUnsubBag, friendlyAuthError,
  writeAuditLog, reportSecurityEvent, getSessionId, detectDeviceLabel
} from './firebase-client.js';
import { formatRole, isAccountActive, normalizeProfileStatus, ROLE_HOME } from './rbac.js';

export function bootPanel({ requiredRole, panelTitle, panelSubtitle, panelBadge, accentIcon, getNavItems, renderRoute, onProfileRefresh }) {
  initTheme(['#auth-theme-toggle', '#portal-theme-toggle']);

  const loginForm = $('#login-form');
  const forgotForm = $('#forgot-form');
  const clearResetStage = () => $('#reset-anim-stage')?.remove();
  $('#show-forgot-btn')?.addEventListener('click', () => {
    clearResetStage();
    loginForm?.classList.add('hidden');
    forgotForm?.classList.remove('hidden');
    setAlert('#auth-alert', '', '');
  });
  $('#show-login-btn')?.addEventListener('click', () => {
    clearResetStage();
    forgotForm?.classList.add('hidden');
    loginForm?.classList.remove('hidden');
    setAlert('#auth-alert', '', '');
  });
  $('#pw-toggle')?.addEventListener('click', () => {
    const inp = $('#login-password');
    const ic = $('#pw-toggle i');
    if (!inp) return;
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    if (ic) ic.className = show ? 'fas fa-eye-slash' : 'fas fa-eye';
  });

  /* Set panel identity headers */
  const titleEl = $('#auth-panel-title');
  if (titleEl) titleEl.textContent = panelTitle;
  const subEl = $('#auth-panel-badge');
  if (subEl) subEl.textContent = panelBadge;
  const sbTitle = $('#sb-panel-title');
  if (sbTitle) sbTitle.textContent = panelSubtitle;
  const sbIcon = $('#sb-panel-icon');
  if (sbIcon && accentIcon) sbIcon.className = accentIcon;

  const { configured } = getFirebaseConfig();
  if (!configured) {
    $('#firebase-setup-banner')?.classList.remove('hidden');
    loginForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      setAlert('#auth-alert', 'error', 'Internal error. Please try again later.');
    });
    forgotForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      setAlert('#auth-alert', 'error', 'Internal error. Please try again later.');
    });
    return;
  }

  startAuthenticatedShell({ requiredRole, panelTitle, getNavItems, renderRoute, onProfileRefresh, loginForm, forgotForm });
}

async function startAuthenticatedShell({ requiredRole, panelTitle, getNavItems, renderRoute, onProfileRefresh, loginForm, forgotForm }) {
  let fb;
  try {
    fb = await loadFirebase(`portal-${requiredRole}`);
  } catch {
    setAlert('#auth-alert', 'error', 'Internal error. Please try again later.');
    loginForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      setAlert('#auth-alert', 'error', 'Internal error. Please try again later.');
    });
    forgotForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      setAlert('#auth-alert', 'error', 'Internal error. Please try again later.');
    });
    return;
  }

  const { auth, db, rtdb, authMod, fsMod, dbMod } = fb;
  const unsubs = createUnsubBag();
  const sessionId = getSessionId();

  const ctx = {
    fb,
    requiredRole,
    sessionId,
    user: null,
    profile: null,
    online: navigator.onLine,
    rtdbConnected: false,
    lockdown: false,
    activeRoute: 'dashboard',
    navigate: (route) => {
      const clean = String(route || 'dashboard').replace(/^#\/?/, '') || 'dashboard';
      if (window.location.hash !== `#/${clean}`) window.location.hash = `#/${clean}`;
      else renderCurrentRoute();
    },
    refreshNav: () => buildSidebar(),
    async signOut() {
      try {
        if (ctx.user) {
          await writeAuditLog(ctx, { action: 'PORTAL_LOGOUT', target: ctx.user.email || ctx.user.uid, summary: `Signed out from ${panelTitle}` });
          await fsMod.deleteDoc(fsMod.doc(db, 'sessions', ctx.user.uid, 'devices', sessionId)).catch(() => {});
          if (rtdb) {
            await dbMod.set(dbMod.ref(rtdb, `presence/${ctx.user.uid}`), {
              online: false, lastSeen: dbMod.serverTimestamp(), role: ctx.profile?.role || ''
            }).catch(() => {});
          }
        }
      } finally {
        unsubs.clear();
        await authMod.signOut(auth);
      }
    }
  };

  /* Network online/offline listeners */
  const syncConnBadge = () => {
    const dot = $('#rtdb-dot');
    const lbl = $('#rtdb-label');
    const good = navigator.onLine && (rtdb ? ctx.rtdbConnected : true);
    dot?.classList.toggle('online', good);
    if (lbl) lbl.textContent = !navigator.onLine ? 'Offline' : (rtdb && !ctx.rtdbConnected ? 'Reconnecting' : 'Live Sync');
  };
  window.addEventListener('online', syncConnBadge);
  window.addEventListener('offline', syncConnBadge);

  /* Login & Forgot Password */
  loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    setAlert('#auth-alert', '', '');
    const email = ($('#login-email')?.value || '').trim();
    const password = $('#login-password')?.value || '';
    if (!email || !password) {
      setAlert('#auth-alert', 'error', 'Enter both email address and password.');
      return;
    }
    const btn = $('#login-btn');
    const origHtml = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-circle-notch fa-spin" aria-hidden="true"></i><span>Signing in…</span>'; }
    try {
      await authMod.signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setAlert('#auth-alert', 'error', friendlyAuthError(err.code));
      if (!['localhost', '127.0.0.1'].includes(window.location.hostname)) {
        reportSecurityEvent({ type: 'login_failed', email, panel: requiredRole, code: err.code || '' });
      }
      if (btn) { btn.disabled = false; btn.innerHTML = origHtml; }
    }
  });

  /* Animated Paper-Plane Reset Password Stage */
  function createResetStage(state, email = '', errorMsg = '') {
    $('#reset-anim-stage')?.remove();
    const card = forgotForm?.parentElement;
    if (!card) return null;
    const stage = document.createElement('div');
    stage.id = 'reset-anim-stage';
    stage.className = `mail-anim-stage is-${state}`;
    stage.setAttribute('aria-live', 'polite');

    const planeSvg = `
      <svg class="paper-plane" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path d="M58 8L6 29l20 7 7 20L58 8z" fill="currentColor" opacity="0.92"/>
        <path d="M58 8L26 36l4 13 6-9" fill="#0C253A" opacity="0.24"/>
      </svg>`;
    const trailSvg = `
      <svg class="mail-trail" viewBox="0 0 360 148" preserveAspectRatio="none" aria-hidden="true">
        <path d="M22 108 Q 160 32 346 18"/>
      </svg>`;
    const tickSvg = `
      <svg class="mail-tick-wrap" viewBox="0 0 64 64" aria-hidden="true">
        <circle class="mail-tick-circle" cx="32" cy="32" r="28"/>
        <path class="mail-tick-check" d="M20 33.5l8.5 8.5L45 24"/>
      </svg>`;

    if (state === 'sending') {
      stage.innerHTML = `
        <div class="mail-sky">${trailSvg}${planeSvg}</div>
        <div class="mail-stage-copy show">
          <h3 class="mail-stage-title">Sending reset link…</h3>
          <p class="mail-stage-desc">Delivering instructions to <strong>${esc(email)}</strong></p>
        </div>
      `;
    } else if (state === 'success') {
      stage.innerHTML = `
        <div class="mail-sky">${trailSvg}${planeSvg}${tickSvg}</div>
        <div class="mail-stage-copy" id="mail-success-copy">
          <h3 class="mail-stage-title">Link sent to email!</h3>
          <p class="mail-stage-desc">Please check your <strong>inbox</strong> and <strong>spam folder</strong> for <strong>${esc(email)}</strong>.</p>
          <button type="button" class="btn btn-primary btn-sm" id="stage-back-login"><i class="fas fa-arrow-left" aria-hidden="true"></i> Back to Sign In</button>
        </div>
      `;
      setTimeout(() => $('#mail-success-copy', stage)?.classList.add('show'), 1050);
    } else {
      stage.innerHTML = `
        <div class="mail-sky">${trailSvg}${planeSvg}</div>
        <div class="mail-error-popup" id="mail-err-popup" role="alert">
          <div class="mail-error-popup-head"><i class="fas fa-circle-exclamation" aria-hidden="true"></i><span>Could not send reset link</span></div>
          <p>${esc(errorMsg || 'Something went wrong. Please try again after some time.')}</p>
          <div class="mail-error-actions">
            <button type="button" class="btn btn-primary btn-sm" id="stage-resend-btn"><i class="fas fa-rotate-right" aria-hidden="true"></i> Resend Link</button>
            <button type="button" class="btn btn-secondary btn-sm" id="stage-back-login">Back to Sign In</button>
          </div>
        </div>
      `;
      setTimeout(() => $('#mail-err-popup', stage)?.classList.add('show'), 950);
    }

    card.appendChild(stage);
    $('#stage-back-login', stage)?.addEventListener('click', () => {
      stage.remove();
      forgotForm?.classList.add('hidden');
      loginForm?.classList.remove('hidden');
      setAlert('#auth-alert', '', '');
    });
    $('#stage-resend-btn', stage)?.addEventListener('click', () => {
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        stage.remove();
        forgotForm?.classList.remove('hidden');
        $('#forgot-email')?.focus();
        return;
      }
      runResetFlow(email);
    });
    return stage;
  }

  async function runResetFlow(email) {
    setAlert('#auth-alert', '', '');
    forgotForm?.classList.add('hidden');
    loginForm?.classList.add('hidden');
    createResetStage('sending', email);
    try {
      await authMod.sendPasswordResetEmail(auth, email);
      createResetStage('success', email);
    } catch (err) {
      createResetStage('error', email, friendlyAuthError(err.code));
    }
  }

  forgotForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    setAlert('#auth-alert', '', '');
    const email = ($('#forgot-email')?.value || '').trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      forgotForm?.classList.add('hidden');
      createResetStage('error', email || 'your email', 'Please enter a valid registered email address.');
      return;
    }
    await runResetFlow(email);
  });

  /* Sidebar drawer & logout controls */
  $('#sb-toggle')?.addEventListener('click', () => {
    $('#portal-sidebar')?.classList.toggle('open');
    $('#sb-overlay')?.classList.toggle('open');
  });
  $('#sb-overlay')?.addEventListener('click', () => {
    $('#portal-sidebar')?.classList.remove('open');
    $('#sb-overlay')?.classList.remove('open');
  });
  $('#logout-btn')?.addEventListener('click', () => ctx.signOut());
  $('#resend-verify-btn')?.addEventListener('click', async () => {
    if (!ctx.user) return;
    try {
      await authMod.sendEmailVerification(ctx.user);
      showToast('Verification email sent!');
    } catch (err) { setAlert('#portal-alert', 'error', friendlyAuthError(err.code)); }
  });

  function buildSidebar() {
    const navEl = $('#sb-nav');
    if (!navEl) return;
    const groups = getNavItems(ctx) || [];
    navEl.innerHTML = groups.map((g) => `
      <div class="sb-section-label">${esc(g.section)}</div>
      ${g.items.map((item) => `
        <button type="button" class="sb-btn ${ctx.activeRoute === item.id ? 'active' : ''}" data-route="${esc(item.id)}">
          <i class="${esc(item.icon)}" aria-hidden="true"></i>
          <span>${esc(item.label)}</span>
          ${item.badge ? `<span class="sb-badge">${esc(item.badge)}</span>` : ''}
        </button>
      `).join('')}
    `).join('');
    $$('[data-route]', navEl).forEach((b) => b.addEventListener('click', () => {
      $('#portal-sidebar')?.classList.remove('open');
      $('#sb-overlay')?.classList.remove('open');
      ctx.navigate(b.getAttribute('data-route'));
    }));
  }

  function findNavItem(routeId) {
    for (const g of (getNavItems(ctx) || [])) {
      const hit = g.items.find((i) => i.id === routeId);
      if (hit) return hit;
    }
    return null;
  }

  async function renderCurrentRoute() {
    const mount = $('#panel-view');
    if (!mount || !ctx.profile) return;
    const hash = window.location.hash.replace(/^#\/?/, '').split('?')[0];
    const desired = hash || 'dashboard';
    const item = findNavItem(desired);

    if (!item) {
      ctx.activeRoute = '';
      buildSidebar();
      const tb = $('#topbar-title');
      if (tb) tb.textContent = 'Access Restricted';
      mount.innerHTML = renderEmptyState({
        icon: 'fas fa-shield-halved',
        title: 'Unauthorized or Unknown Module',
        desc: `You do not have permission to access "#/${desired}" in ${panelTitle}. Manually entered URLs cannot bypass role or permission enforcement.`,
        actionHtml: `<button type="button" class="btn btn-primary btn-sm" id="unauth-home">Return to Dashboard</button>`
      });
      $('#unauth-home', mount)?.addEventListener('click', () => ctx.navigate('dashboard'));
      return;
    }

    ctx.activeRoute = item.id;
    buildSidebar();
    const tb = $('#topbar-title');
    if (tb) tb.textContent = item.label;
    setAlert('#portal-alert', '', '');
    try {
      await renderRoute(item.id, mount, ctx);
    } catch {
      mount.innerHTML = renderEmptyState({
        icon: 'fas fa-triangle-exclamation',
        title: 'Something went wrong',
        desc: 'Unable to load this section right now. Please try again after some time.'
      });
    }
  }

  window.addEventListener('hashchange', () => {
    if (ctx.profile) renderCurrentRoute();
  });

  function resetLoginBtn() {
    const btn = $('#login-btn');
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-right-to-bracket" aria-hidden="true"></i><span>Sign In</span>';
    }
  }

  /* Auth Gate — Strict Role Verification & Real-Time Enforcement */
  authMod.onAuthStateChanged(auth, async (user) => {
    unsubs.clear();
    if (!user) {
      ctx.user = null;
      ctx.profile = null;
      resetLoginBtn();
      $('#portal-shell')?.classList.add('hidden');
      $('#auth-screen')?.classList.remove('hidden');
      return;
    }

    try {
      const snap = await fsMod.getDoc(fsMod.doc(db, 'users', user.uid));
      if (!snap.exists()) {
        await authMod.signOut(auth);
        setAlert('#auth-alert', 'error', 'Access denied. Contact the administrator.');
        return;
      }
      const profile = { uid: user.uid, ...snap.data() };
      const status = normalizeProfileStatus(profile);

      if (!isAccountActive(profile)) {
        await authMod.signOut(auth);
        setAlert('#auth-alert', 'error', `Account is ${status}. Contact Super Admin to restore access.`);
        return;
      }

      /* Strict panel role separation — no cross-panel entry! */
      if (profile.role !== requiredRole) {
        await authMod.signOut(auth);
        setAlert('#auth-alert', 'error', 'You do not have access to this workspace.');
        return;
      }

      /* Check Emergency Lockdown (never blocks Super Admin) */
      if (requiredRole !== 'super_admin') {
        const lockSnap = await fsMod.getDoc(fsMod.doc(db, 'systemConfig', 'security')).catch(() => null);
        if (lockSnap && lockSnap.exists() && lockSnap.data().lockdown === true) {
          await authMod.signOut(auth);
          setAlert('#auth-alert', 'error', 'Emergency security lockdown is active. Only Super Admin may sign in right now.');
          return;
        }
      }

      ctx.user = user;
      ctx.profile = profile;
    } catch {
      await authMod.signOut(auth);
      setAlert('#auth-alert', 'error', 'Something went wrong. Please try again after some time.');
      return;
    }

    /* Mount Portal Shell */
    $('#auth-screen')?.classList.add('hidden');
    $('#portal-shell')?.classList.remove('hidden');
    const roleLbl = $('#sb-role-label');
    if (roleLbl) roleLbl.textContent = formatRole(ctx.profile.role);
    const userChip = $('#tb-user-name');
    if (userChip) userChip.textContent = ctx.profile.displayName || user.email || '';
    $('#verify-banner')?.classList.toggle('hidden', Boolean(user.emailVerified));

    /* Sync real lastLoginAt timestamp in Firestore users/{uid} */
    fsMod.updateDoc(fsMod.doc(db, 'users', user.uid), {
      lastLoginAt: fsMod.serverTimestamp(),
      updatedAt: fsMod.serverTimestamp()
    }).catch(() => {});

    /* Track real active session (strictly matches firestore.rules isValidSession schema) */
    fsMod.setDoc(fsMod.doc(db, 'sessions', user.uid, 'devices', sessionId), {
      uid: user.uid,
      sessionId,
      panel: requiredRole,
      deviceName: detectDeviceLabel(),
      active: true,
      lastActiveAt: fsMod.serverTimestamp(),
      updatedAt: fsMod.serverTimestamp()
    }, { merge: true }).catch(() => {});

    /* Record real login audit event */
    writeAuditLog(ctx, {
      action: 'PORTAL_LOGIN',
      target: user.email || user.uid,
      summary: `Signed in to ${panelTitle}`
    });

    /* Real-time own profile listener (instant revocation / permission refresh!) */
    unsubs.add(fsMod.onSnapshot(fsMod.doc(db, 'users', user.uid), (snap) => {
      if (!snap.exists()) {
        showToast('Session ended: account removed', 'fas fa-ban', 'danger');
        ctx.signOut();
        return;
      }
      const next = { uid: user.uid, ...snap.data() };
      if (!isAccountActive(next) || next.role !== requiredRole) {
        showToast('Session ended: account status or role changed', 'fas fa-ban', 'danger');
        ctx.signOut();
        return;
      }
      ctx.profile = next;
      if (userChip) userChip.textContent = next.displayName || user.email || '';
      if (typeof onProfileRefresh === 'function') onProfileRefresh(ctx);
      buildSidebar();
    }, () => {
      /* Suppress raw snapshot errors in public console */
    }));

    /* Real-time RTDB presence, status & lockdown mirror */
    if (rtdb) {
      const presRef = dbMod.ref(rtdb, `presence/${user.uid}`);
      unsubs.add(dbMod.onValue(dbMod.ref(rtdb, '.info/connected'), (snap) => {
        ctx.rtdbConnected = snap.val() === true;
        syncConnBadge();
        if (ctx.rtdbConnected) {
          dbMod.onDisconnect(presRef).set({ online: false, lastSeen: dbMod.serverTimestamp(), role: ctx.profile.role });
          dbMod.set(presRef, { online: true, lastSeen: dbMod.serverTimestamp(), role: ctx.profile.role });
        }
      }));

      unsubs.add(dbMod.onValue(dbMod.ref(rtdb, `userStatus/${user.uid}`), (snap) => {
        const val = snap.val();
        if (val && val.active === false) {
          showToast('Account deactivated in real time', 'fas fa-ban', 'danger');
          ctx.signOut();
        }
      }));

      if (requiredRole !== 'super_admin') {
        unsubs.add(dbMod.onValue(dbMod.ref(rtdb, 'liveSync/lockdown'), (snap) => {
          const val = snap.val();
          if (val && val.active === true) {
            showToast('Emergency lockdown activated', 'fas fa-lock', 'danger');
            ctx.signOut();
          }
        }));
      }
    }
    syncConnBadge();
    renderCurrentRoute();
  });
}
