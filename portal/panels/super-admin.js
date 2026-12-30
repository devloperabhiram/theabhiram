/* ==========================================================================
   SUPER ADMIN PANEL CONTROLLER (/super-admin/)
   Highest administrative authority: 12 unique admin modules + shared Profile.
   Zero fake users, zero mock logs, zero placeholder reports.
   ========================================================================== */

import { bootPanel } from '../core/panel-shell.js';
import { $, $$, esc, fmtTime, showToast, setAlert, renderEmptyState, statusBadge, openModal, confirmDialog, downloadCSV, downloadJSON } from '../core/ui.js';
import { callAdminAPI, writeAuditLog } from '../core/firebase-client.js';
import { PERMISSION_MODULES, ACTION_LABELS, normalizeProfileStatus, formatRole, toExpiryMs, getEffectivePermissions } from '../core/rbac.js';
import { renderProfileModule } from '../core/profile-module.js';
import { renderNotificationsModule } from '../core/content-modules.js';

function getNavItems() {
  return [
    {
      section: 'Command',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: 'fas fa-gauge-high' },
        { id: 'notifications', label: 'Notifications', icon: 'fas fa-bell' }
      ]
    },
    {
      section: 'Administration',
      items: [
        { id: 'admins', label: 'Admin Management', icon: 'fas fa-users-gear' },
        { id: 'permissions', label: 'Roles & Permissions', icon: 'fas fa-user-shield' },
        { id: 'matrix', label: 'Permission Matrix', icon: 'fas fa-table-cells' },
        { id: 'approvals', label: 'Access Requests', icon: 'fas fa-clipboard-check' }
      ]
    },
    {
      section: 'Governance',
      items: [
        { id: 'audit', label: 'Activity & Audit Logs', icon: 'fas fa-clipboard-list' },
        { id: 'security', label: 'Security Center', icon: 'fas fa-shield-halved' },
        { id: 'reports', label: 'Reports', icon: 'fas fa-chart-pie' },
        { id: 'backups', label: 'Backup & Recovery', icon: 'fas fa-database' },
        { id: 'settings', label: 'Admin Settings', icon: 'fas fa-sliders' }
      ]
    },
    {
      section: 'Account',
      items: [
        { id: 'profile', label: 'Profile & Security', icon: 'fas fa-id-card' }
      ]
    }
  ];
}

async function fetchUsers(ctx) {
  const snap = await ctx.fb.fsMod.getDocs(ctx.fb.fsMod.collection(ctx.fb.db, 'users'));
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
}
async function fetchCollection(ctx, name, max = 200) {
  try {
    const snap = await ctx.fb.fsMod.getDocs(ctx.fb.fsMod.query(ctx.fb.fsMod.collection(ctx.fb.db, name), ctx.fb.fsMod.limit(max)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  } catch { return []; }
}

async function renderDashboard(el, ctx) {
  const [users, invites, approvals, auditLogs, secEvents] = await Promise.all([
    fetchUsers(ctx),
    fetchCollection(ctx, 'invitations'),
    fetchCollection(ctx, 'accessRequests'),
    fetchCollection(ctx, 'auditLogs', 25),
    fetchCollection(ctx, 'securityEvents', 20)
  ]);

  const admins = users.filter((u) => u.role === 'admin');
  const active = admins.filter((u) => normalizeProfileStatus(u) === 'active').length;
  const inactive = admins.filter((u) => normalizeProfileStatus(u) === 'inactive').length;
  const suspended = admins.filter((u) => normalizeProfileStatus(u) === 'suspended').length;
  const pendingInv = invites.filter((i) => i.status === 'pending').length;
  const pendingApp = approvals.filter((a) => a.status === 'pending').length;
  const permChanges = auditLogs.filter((l) => /PERMISSION/i.test(l.action || '')).length;

  el.innerHTML = `
    <div class="p-stats-grid">
      <div class="p-stat"><span>Total Admins</span><strong>${admins.length}</strong></div>
      <div class="p-stat"><span>Active Admins</span><strong>${active}</strong></div>
      <div class="p-stat"><span>Inactive</span><strong>${inactive}</strong></div>
      <div class="p-stat"><span>Suspended</span><strong>${suspended}</strong></div>
      <div class="p-stat"><span>Pending Invitations</span><strong>${pendingInv}</strong></div>
      <div class="p-stat"><span>Pending Approvals</span><strong>${pendingApp}</strong></div>
      <div class="p-stat"><span>Permission Changes</span><strong>${permChanges}</strong></div>
      <div class="p-stat"><span>Security Alerts</span><strong>${secEvents.length}</strong></div>
    </div>

    <div class="p-two-col">
      <div class="p-panel">
        <div class="p-panel-head"><h2>Recent Administrative Activity</h2><button type="button" class="btn btn-secondary btn-sm" id="sa-go-audit">Open Audit Log</button></div>
        ${auditLogs.length ? `
          <div class="p-table-wrap">
            <table class="p-table">
              <thead><tr><th>Action</th><th>Actor</th><th>Time</th></tr></thead>
              <tbody>
                ${auditLogs.slice(0, 8).map((l) => `
                  <tr>
                    <td><span class="pill pill-accent pill-mono">${esc(l.action)}</span><div style="font-size:0.75rem;color:var(--ink-tertiary);">${esc(l.summary)}</div></td>
                    <td>${esc(l.actorEmail || l.actorUid)}</td>
                    <td style="font-family:var(--font-mono);font-size:0.72rem;white-space:nowrap;">${esc(fmtTime(l.createdAtMs || l.timestamp))}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : renderEmptyState({ icon: 'fas fa-clipboard-list', title: 'No audit activity yet', desc: 'Real login, permission, and account events will appear here.' })}
      </div>

      <div class="p-panel">
        <div class="p-panel-head"><h2>Security &amp; Sync Status</h2><button type="button" class="btn btn-secondary btn-sm" id="sa-go-sec">Security Center</button></div>
        <dl class="p-kv-list">
          <div><dt>Total Portal Accounts</dt><dd>${users.length}</dd></div>
          <div><dt>Super Admins</dt><dd>${users.filter((u) => u.role === 'super_admin').length}</dd></div>
          <div><dt>Developers</dt><dd>${users.filter((u) => u.role === 'developer').length}</dd></div>
          <div><dt>Firestore Status</dt><dd>${statusBadge('healthy', 'Connected')}</dd></div>
          <div><dt>RTDB Sync</dt><dd>${ctx.fb.rtdb ? statusBadge(ctx.rtdbConnected ? 'online' : 'degraded', ctx.rtdbConnected ? 'Connected' : 'Reconnecting') : statusBadge('not configured', 'Not Configured')}</dd></div>
        </dl>
      </div>
    </div>
  `;
  $('#sa-go-audit', el)?.addEventListener('click', () => ctx.navigate('audit'));
  $('#sa-go-sec', el)?.addEventListener('click', () => ctx.navigate('security'));
}

async function renderAdmins(el, ctx) {
  const [users, invites] = await Promise.all([fetchUsers(ctx), fetchCollection(ctx, 'invitations')]);
  el.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head">
        <div>
          <h2>Accounts &amp; Lifecycle Management</h2>
          <p class="p-help" style="margin:0.15rem 0 0;">Account creation, suspension, revocation, and deletion run through the trusted Netlify Admin SDK endpoint. Passwords are never stored or displayed.</p>
        </div>
        <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary btn-sm" id="adm-invite-btn"><i class="fas fa-envelope-open-text"></i> Invite Account</button>
          <button type="button" class="btn btn-primary btn-sm" id="adm-create-btn"><i class="fas fa-user-plus"></i> Create Account</button>
        </div>
      </div>

      ${users.length ? `
        <div class="p-table-wrap">
          <table class="p-table">
            <thead><tr><th>Account</th><th>Role</th><th>Status</th><th>Last Login</th><th>Actions</th></tr></thead>
            <tbody>
              ${users.map((u) => {
                const st = normalizeProfileStatus(u);
                const isSelf = u.uid === ctx.user.uid;
                return `
                  <tr>
                    <td><strong>${esc(u.displayName || 'Unnamed')}</strong><div style="font-size:0.75rem;color:var(--ink-tertiary);">${esc(u.email)}</div></td>
                    <td><span class="pill pill-mono">${esc(formatRole(u.role))}</span></td>
                    <td>${statusBadge(st)}</td>
                    <td style="font-family:var(--font-mono);font-size:0.73rem;">${esc(fmtTime(u.lastLoginAt || u.updatedAt))}</td>
                    <td style="white-space:nowrap;">
                      <div style="display:flex;flex-wrap:wrap;gap:0.3rem;">
                        <button type="button" class="btn btn-secondary btn-sm" data-u-edit="${esc(u.uid)}">Edit</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-u-reset="${esc(u.email)}" title="Send password reset email"><i class="fas fa-key"></i></button>
                        ${!isSelf ? `
                          <button type="button" class="btn btn-secondary btn-sm" data-u-status="${esc(u.uid)}" data-u-next="${st === 'active' ? 'suspended' : 'active'}">${st === 'active' ? 'Suspend' : 'Restore'}</button>
                          <button type="button" class="btn btn-secondary btn-sm" data-u-revoke="${esc(u.uid)}" title="Force logout"><i class="fas fa-ban"></i></button>
                          <button type="button" class="btn btn-ghost btn-sm" style="color:var(--status-danger);" data-u-del="${esc(u.uid)}" data-u-email="${esc(u.email)}" aria-label="Delete"><i class="fas fa-trash"></i></button>
                        ` : `<span class="pill pill-accent pill-mono">You</span>`}
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      ` : renderEmptyState({ icon: 'fas fa-users', title: 'No user profiles found', desc: 'Create your first Admin or Developer account.' })}
    </div>

    <div class="p-panel">
      <div class="p-panel-head"><h2>Pending &amp; Past Invitations (${invites.length})</h2></div>
      ${invites.length ? `
        <div class="p-table-wrap">
          <table class="p-table">
            <thead><tr><th>Email</th><th>Role</th><th>Status</th><th>Expires</th><th>Actions</th></tr></thead>
            <tbody>
              ${invites.map((i) => `
                <tr>
                  <td><strong>${esc(i.email)}</strong>${i.displayName ? `<div style="font-size:0.74rem;color:var(--ink-tertiary);">${esc(i.displayName)}</div>` : ''}</td>
                  <td><span class="pill pill-mono">${esc(formatRole(i.role))}</span></td>
                  <td>${statusBadge(i.status || 'pending')}</td>
                  <td style="font-family:var(--font-mono);font-size:0.74rem;">${esc(fmtTime(i.expiresAt || i.expiresAtMs))}</td>
                  <td style="white-space:nowrap;">
                    <button type="button" class="btn btn-secondary btn-sm" data-inv-copy="${esc(i.role)}">Copy Link</button>
                    ${i.status === 'pending' ? `<button type="button" class="btn btn-ghost btn-sm" style="color:var(--status-danger);" data-inv-rev="${esc(i.id)}">Revoke</button>` : ''}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : renderEmptyState({ icon: 'fas fa-envelope', title: 'No invitations recorded', desc: 'Invited accounts will appear here with real expiry tracking.' })}
    </div>
  `;

  $$('[data-inv-copy]', el).forEach((b) => b.addEventListener('click', () => {
    const r = b.getAttribute('data-inv-copy');
    const path = r === 'developer' ? '/developer/' : r === 'super_admin' ? '/super-admin/' : '/admin/';
    const link = `${window.location.origin}${path}`;
    navigator.clipboard?.writeText(link).then(() => showToast(`Copied login link: ${link}`)).catch(() => showToast(link));
  }));

  $$('[data-inv-rev]', el).forEach((b) => b.addEventListener('click', async () => {
    const id = b.getAttribute('data-inv-rev');
    await ctx.fb.fsMod.updateDoc(ctx.fb.fsMod.doc(ctx.fb.db, 'invitations', id), {
      status: 'revoked', revokedBy: ctx.user.uid, revokedAt: ctx.fb.fsMod.serverTimestamp(), updatedAt: ctx.fb.fsMod.serverTimestamp()
    });
    showToast('Invitation revoked.');
    renderAdmins(el, ctx);
  }));

  $('#adm-create-btn', el)?.addEventListener('click', () => {
    openModal({
      title: 'Create Portal Account',
      html: `
        <form id="cr-form">
          <div class="cms-row-grid">
            <div class="p-field"><label>Full Name *</label><input class="p-input" id="cr-name" required maxlength="100"></div>
            <div class="p-field"><label>Email Address *</label><input class="p-input" id="cr-email" type="email" required></div>
            <div class="p-field"><label>Role *</label><select class="p-select" id="cr-role"><option value="admin">Admin (Permission-Scoped)</option><option value="developer">Developer</option><option value="super_admin">Super Admin</option></select></div>
            <div class="p-field"><label>Initial Password (min 8 chars) *</label><input class="p-input" id="cr-pw" type="password" minlength="8" required></div>
            <div class="p-field"><label>Designation</label><input class="p-input" id="cr-desig" maxlength="80"></div>
            <div class="p-field"><label>Department</label><input class="p-input" id="cr-dept" maxlength="80"></div>
          </div>
          <p class="p-help">After creation, assign fine-grained permissions inside <strong>Permission Matrix</strong>.</p>
          <div style="display:flex;justify-content:flex-end;gap:0.5rem;">
            <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Cancel</button>
            <button type="submit" class="btn btn-primary btn-sm" id="cr-go">Create Account</button>
          </div>
        </form>
      `,
      onMount(body, close) {
        $('#cr-form', body).addEventListener('submit', async (e) => {
          e.preventDefault();
          const btn = $('#cr-go', body);
          btn.disabled = true;
          try {
            await callAdminAPI(ctx, {
              action: 'createUser',
              displayName: $('#cr-name', body).value.trim(),
              email: $('#cr-email', body).value.trim(),
              role: $('#cr-role', body).value,
              password: $('#cr-pw', body).value,
              designation: $('#cr-desig', body).value.trim(),
              department: $('#cr-dept', body).value.trim(),
              permissionsMatrix: {}
            });
            showToast('Account created securely.');
            close();
            renderAdmins(el, ctx);
          } catch (err) { setAlert($('#modal-alert', body), 'error', err.message); }
          finally { btn.disabled = false; }
        });
      }
    });
  });

  $('#adm-invite-btn', el)?.addEventListener('click', () => {
    openModal({
      title: 'Create Account Invitation',
      html: `
        <form id="inv-form">
          <div class="p-field"><label>Full Name</label><input class="p-input" id="iv-name" maxlength="100"></div>
          <div class="p-field"><label>Email *</label><input class="p-input" id="iv-email" type="email" required></div>
          <div class="p-field"><label>Role</label><select class="p-select" id="iv-role"><option value="admin">Admin</option><option value="developer">Developer</option></select></div>
          <div class="p-field"><label>Expires In (Days)</label><input class="p-input" id="iv-days" type="number" min="1" max="30" value="7"></div>
          <div style="display:flex;justify-content:flex-end;gap:0.5rem;">
            <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Cancel</button>
            <button type="submit" class="btn btn-primary btn-sm">Record Invitation</button>
          </div>
        </form>
      `,
      onMount(body, close) {
        $('#inv-form', body).addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await callAdminAPI(ctx, {
              action: 'inviteUser',
              displayName: $('#iv-name', body).value.trim(),
              email: $('#iv-email', body).value.trim(),
              role: $('#iv-role', body).value,
              expiresDays: Number($('#iv-days', body).value) || 7
            });
            showToast('Invitation recorded.');
            close();
            renderAdmins(el, ctx);
          } catch (err) { setAlert($('#modal-alert', body), 'error', err.message); }
        });
      }
    });
  });

  $$('[data-u-edit]', el).forEach((b) => b.addEventListener('click', () => {
    const u = users.find((x) => x.uid === b.getAttribute('data-u-edit'));
    if (!u) return;
    openModal({
      title: `Edit ${u.displayName || u.email}`,
      html: `
        <form id="eu-form">
          <div class="p-field"><label>Full Name *</label><input class="p-input" id="eu-name" required value="${esc(u.displayName || '')}"></div>
          <div class="p-field"><label>Role</label><select class="p-select" id="eu-role" ${u.uid === ctx.user.uid ? 'disabled' : ''}>
            <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin</option>
            <option value="developer" ${u.role === 'developer' ? 'selected' : ''}>Developer</option>
            <option value="super_admin" ${u.role === 'super_admin' ? 'selected' : ''}>Super Admin</option>
          </select></div>
          <div class="cms-row-grid">
            <div class="p-field"><label>Designation</label><input class="p-input" id="eu-desig" value="${esc(u.designation || '')}"></div>
            <div class="p-field"><label>Department</label><input class="p-input" id="eu-dept" value="${esc(u.department || '')}"></div>
          </div>
          <div class="p-field"><label>Notes</label><textarea class="p-textarea" id="eu-notes">${esc(u.notes || '')}</textarea></div>
          <div style="display:flex;justify-content:flex-end;gap:0.5rem;">
            <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Cancel</button>
            <button type="submit" class="btn btn-primary btn-sm">Save Changes</button>
          </div>
        </form>
      `,
      onMount(body, close) {
        $('#eu-form', body).addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await callAdminAPI(ctx, {
              action: 'updateUser',
              uid: u.uid,
              displayName: $('#eu-name', body).value.trim(),
              role: $('#eu-role', body).value,
              designation: $('#eu-desig', body).value.trim(),
              department: $('#eu-dept', body).value.trim(),
              notes: $('#eu-notes', body).value.trim()
            });
            showToast('Account updated.');
            close();
            renderAdmins(el, ctx);
          } catch (err) { setAlert($('#modal-alert', body), 'error', err.message); }
        });
      }
    });
  }));

  $$('[data-u-reset]', el).forEach((b) => b.addEventListener('click', async () => {
    const email = b.getAttribute('data-u-reset');
    try {
      await ctx.fb.authMod.sendPasswordResetEmail(ctx.fb.auth, email);
      await writeAuditLog(ctx, { action: 'PASSWORD_RESET_SENT', target: email, summary: `Sent password reset email to ${email}` });
      showToast(`Reset email sent to ${email}`);
    } catch (err) { setAlert('#portal-alert', 'error', err.message); }
  }));

  $$('[data-u-status]', el).forEach((b) => b.addEventListener('click', async () => {
    const uid = b.getAttribute('data-u-status');
    const next = b.getAttribute('data-u-next');
    try {
      await callAdminAPI(ctx, { action: 'toggleStatus', uid, status: next });
      showToast(`Account set to ${next}.`);
      renderAdmins(el, ctx);
    } catch (err) { setAlert('#portal-alert', 'error', err.message); }
  }));

  $$('[data-u-revoke]', el).forEach((b) => b.addEventListener('click', async () => {
    const uid = b.getAttribute('data-u-revoke');
    if (!(await confirmDialog({ title: 'Force Logout', message: 'Revoke all active refresh tokens and sessions for this account?', confirmLabel: 'Revoke Sessions', danger: true }))) return;
    try {
      await callAdminAPI(ctx, { action: 'revokeSessions', uid });
      showToast('Sessions revoked.');
    } catch (err) { setAlert('#portal-alert', 'error', err.message); }
  }));

  $$('[data-u-del]', el).forEach((b) => b.addEventListener('click', async () => {
    const uid = b.getAttribute('data-u-del');
    const email = b.getAttribute('data-u-email');
    if (!(await confirmDialog({ title: 'Delete Account', message: `Permanently delete ${email} from Firebase Auth and Firestore?`, confirmLabel: 'Delete Account', danger: true, requireText: email }))) return;
    try {
      await callAdminAPI(ctx, { action: 'deleteUser', uid });
      showToast(`Deleted ${email}.`);
      renderAdmins(el, ctx);
    } catch (err) { setAlert('#portal-alert', 'error', err.message); }
  }));
}

async function renderRolesPermissions(el, ctx) {
  const [users, history] = await Promise.all([fetchUsers(ctx), fetchCollection(ctx, 'permissionHistory', 40)]);
  const admins = users.filter((u) => u.role === 'admin');
  el.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head"><h2>Effective Access Preview (Admin Accounts)</h2><button type="button" class="btn btn-primary btn-sm" id="rp-go-matrix">Edit Permission Matrix</button></div>
      ${admins.length ? `
        <div class="p-table-wrap">
          <table class="p-table">
            <thead><tr><th>Admin</th><th>Status</th><th>Active Modules</th><th>Expiring Soon</th></tr></thead>
            <tbody>
              ${admins.map((a) => {
                const eff = getEffectivePermissions(a);
                const mods = Object.keys(eff);
                const expCount = Object.keys(a.permissionExpiry || {}).filter((k) => toExpiryMs(a.permissionExpiry[k]) > Date.now()).length;
                return `
                  <tr>
                    <td><strong>${esc(a.displayName)}</strong><div style="font-size:0.74rem;color:var(--ink-tertiary);">${esc(a.email)}</div></td>
                    <td>${statusBadge(normalizeProfileStatus(a))}</td>
                    <td>${mods.length ? mods.map((m) => `<span class="pill pill-mono" style="margin:0.1rem;">${esc(m)}</span>`).join(' ') : '<span style="color:var(--ink-tertiary);">No active grants</span>'}</td>
                    <td>${expCount > 0 ? statusBadge('warning', `${expCount} temporary`) : '—'}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      ` : renderEmptyState({ icon: 'fas fa-user-shield', title: 'No Admin accounts yet', desc: 'Create an Admin account under Admin Management to configure granular permissions.' })}
    </div>

    <div class="p-panel">
      <div class="p-panel-head"><h2>Permission Change History</h2></div>
      ${history.length ? `
        <div class="p-table-wrap">
          <table class="p-table">
            <thead><tr><th>Target</th><th>Changed By</th><th>Time</th><th>Modules Granted</th></tr></thead>
            <tbody>
              ${history.map((h) => `
                <tr>
                  <td>${esc(h.targetEmail || h.targetUid)}</td>
                  <td>${esc(h.actorEmail || h.actorUid)}</td>
                  <td style="font-family:var(--font-mono);font-size:0.74rem;">${esc(fmtTime(h.createdAtMs || h.timestamp))}</td>
                  <td>${esc(Object.keys(h.after || {}).join(', ') || 'None')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : renderEmptyState({ icon: 'fas fa-clock-rotate-left', title: 'No permission changes recorded', desc: 'Every update via the Permission Matrix writes an immutable history snapshot.' })}
    </div>
  `;
  $('#rp-go-matrix', el)?.addEventListener('click', () => ctx.navigate('matrix'));
}

async function renderPermissionMatrix(el, ctx) {
  const users = (await fetchUsers(ctx)).filter((u) => u.role === 'admin');
  if (!users.length) {
    el.innerHTML = renderEmptyState({ icon: 'fas fa-table-cells', title: 'No Admin accounts to configure', desc: 'Create an Admin account first under Admin Management.' });
    return;
  }
  const selectedUid = el._selectedUid && users.some((u) => u.uid === el._selectedUid) ? el._selectedUid : users[0].uid;
  const target = users.find((u) => u.uid === selectedUid);
  const curMatrix = target.permissionsMatrix || {};
  const curExpiry = target.permissionExpiry || {};

  el.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head">
        <div>
          <h2>15-Module Granular Permission Matrix</h2>
          <p class="p-help" style="margin:0.15rem 0 0;">Changes commit atomically via the server endpoint with instant RTDB permission-refresh broadcast.</p>
        </div>
        <div style="display:flex;gap:0.5rem;flex-wrap:wrap;align-items:center;">
          <select class="p-select" id="mx-user" style="width:auto;min-width:220px;">
            ${users.map((u) => `<option value="${esc(u.uid)}" ${u.uid === selectedUid ? 'selected' : ''}>${esc(u.displayName || u.email)} (${esc(u.email)})</option>`).join('')}
          </select>
          <button type="button" class="btn btn-primary btn-sm" id="mx-save"><i class="fas fa-floppy-disk"></i> Save Permissions</button>
        </div>
      </div>

      <div class="p-table-wrap">
        <table class="p-table mx-table">
          <thead>
            <tr>
              <th>Module</th>
              <th>Applicable Actions</th>
              <th>Temporary Expiry (Optional)</th>
            </tr>
          </thead>
          <tbody>
            ${PERMISSION_MODULES.map((m) => {
              const granted = Array.isArray(curMatrix[m.id]) ? curMatrix[m.id] : [];
              const expMs = toExpiryMs(curExpiry[m.id]);
              const expVal = expMs ? new Date(expMs - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
              return `
                <tr>
                  <td><strong>${esc(m.label)}</strong><div style="font-size:0.72rem;color:var(--ink-tertiary);">${esc(m.id)}</div></td>
                  <td>
                    <div class="mx-actions">
                      ${m.actions.map((a) => `
                        <label class="perm-check" style="padding:0.3rem 0.52rem;">
                          <input type="checkbox" data-mx-mod="${esc(m.id)}" data-mx-act="${esc(a)}" ${granted.includes(a) ? 'checked' : ''}>
                          <span>${esc(ACTION_LABELS[a] || a)}</span>
                        </label>
                      `).join('')}
                    </div>
                  </td>
                  <td><input type="datetime-local" class="p-input" data-mx-exp="${esc(m.id)}" value="${esc(expVal)}" style="min-height:36px;font-size:0.76rem;min-width:175px;"></td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  $('#mx-user', el).addEventListener('change', (e) => { el._selectedUid = e.target.value; renderPermissionMatrix(el, ctx); });
  $('#mx-save', el).addEventListener('click', async () => {
    const permissionsMatrix = {};
    const permissionExpiry = {};
    $$('[data-mx-mod]', el).forEach((chk) => {
      if (!chk.checked) return;
      const m = chk.getAttribute('data-mx-mod');
      const a = chk.getAttribute('data-mx-act');
      permissionsMatrix[m] = permissionsMatrix[m] || [];
      permissionsMatrix[m].push(a);
    });
    $$('[data-mx-exp]', el).forEach((inp) => {
      if (inp.value) permissionExpiry[inp.getAttribute('data-mx-exp')] = new Date(inp.value).getTime();
    });
    try {
      await callAdminAPI(ctx, { action: 'updatePermissions', uid: selectedUid, permissionsMatrix, permissionExpiry });
      showToast('Permissions saved & synced in real time.');
      renderPermissionMatrix(el, ctx);
    } catch (err) { setAlert('#portal-alert', 'error', err.message); }
  });
}

async function renderApprovals(el, ctx) {
  const list = await fetchCollection(ctx, 'accessRequests');
  el.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head"><h2>Access Requests &amp; Approvals (${list.filter((r) => r.status === 'pending').length} pending)</h2></div>
      ${list.length ? `
        <div class="p-table-wrap">
          <table class="p-table">
            <thead><tr><th>Requester</th><th>Requested Module / Reason</th><th>Status</th><th>Submitted</th><th>Actions</th></tr></thead>
            <tbody>
              ${list.map((r) => `
                <tr>
                  <td><strong>${esc(r.requesterEmail || r.requesterUid)}</strong></td>
                  <td><span class="pill pill-mono">${esc(r.module || r.moduleId || 'general')}</span><div style="font-size:0.78rem;margin-top:0.2rem;">${esc(r.reason)}</div></td>
                  <td>${statusBadge(r.status)}</td>
                  <td style="font-family:var(--font-mono);font-size:0.72rem;">${esc(fmtTime(r.createdAtMs || r.createdAt))}</td>
                  <td style="white-space:nowrap;">
                    ${r.status === 'pending' ? `
                      <button type="button" class="btn btn-primary btn-sm" data-ar-act="approved" data-ar-id="${esc(r.id)}">Approve</button>
                      <button type="button" class="btn btn-secondary btn-sm" data-ar-act="rejected" data-ar-id="${esc(r.id)}">Reject</button>
                    ` : esc(r.reviewNote || r.rejectionReason || 'Reviewed')}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : renderEmptyState({ icon: 'fas fa-clipboard-check', title: 'No access requests', desc: 'Requests submitted by Admins for additional permissions appear here.' })}
    </div>
  `;

  $$('[data-ar-act]', el).forEach((b) => b.addEventListener('click', async () => {
    const id = b.getAttribute('data-ar-id');
    const decision = b.getAttribute('data-ar-act');
    const reason = decision === 'rejected' ? (prompt('Optional rejection reason:') || '') : '';
    await ctx.fb.fsMod.updateDoc(ctx.fb.fsMod.doc(ctx.fb.db, 'accessRequests', id), {
      status: decision,
      reviewNote: reason.slice(0, 300),
      reviewedBy: ctx.user.uid,
      reviewedByEmail: ctx.user.email || '',
      reviewedAt: ctx.fb.fsMod.serverTimestamp(),
      updatedAt: ctx.fb.fsMod.serverTimestamp()
    });
    await writeAuditLog(ctx, { action: `ACCESS_REQUEST_${decision.toUpperCase()}`, target: id, summary: `${decision} access request ${id}` });
    showToast(`Request ${decision}.`);
    renderApprovals(el, ctx);
  }));
}

async function renderAudit(el, ctx) {
  const logs = await fetchCollection(ctx, 'auditLogs', 250);
  el.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head">
        <h2>Immutable Activity &amp; Audit Logs (${logs.length})</h2>
        <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
          <input class="p-input" id="au-q" placeholder="Filter action, actor, target..." style="min-height:36px;width:220px;">
          <button type="button" class="btn btn-secondary btn-sm" id="au-json"><i class="fas fa-download"></i> JSON</button>
          <button type="button" class="btn btn-secondary btn-sm" id="au-csv"><i class="fas fa-file-csv"></i> CSV</button>
        </div>
      </div>
      ${logs.length ? `
        <div class="p-table-wrap">
          <table class="p-table">
            <thead><tr><th>Time</th><th>Action</th><th>Actor</th><th>Role</th><th>Target</th><th>Summary</th></tr></thead>
            <tbody id="au-body"></tbody>
          </table>
        </div>
      ` : renderEmptyState({ icon: 'fas fa-clipboard-list', title: 'No audit records yet', desc: 'Immutable logs are appended automatically on sensitive actions.' })}
    </div>
  `;
  const paint = () => {
    const tb = $('#au-body', el);
    if (!tb) return;
    const q = ($('#au-q', el)?.value || '').toLowerCase();
    const filtered = q ? logs.filter((l) => `${l.action} ${l.actorEmail} ${l.actorUid} ${l.target} ${l.summary}`.toLowerCase().includes(q)) : logs;
    tb.innerHTML = filtered.map((l) => `
      <tr>
        <td style="font-family:var(--font-mono);font-size:0.72rem;white-space:nowrap;">${esc(fmtTime(l.createdAtMs || l.timestamp))}</td>
        <td><span class="pill pill-accent pill-mono">${esc(l.action)}</span></td>
        <td>${esc(l.actorEmail || l.actorUid)}</td>
        <td><span class="pill pill-mono">${esc(l.actorRole)}</span></td>
        <td style="font-size:0.76rem;">${esc(l.target)}</td>
        <td style="font-size:0.8rem;">${esc(l.summary)}</td>
      </tr>
    `).join('');
  };
  paint();
  $('#au-q', el)?.addEventListener('input', paint);
  $('#au-json', el)?.addEventListener('click', () => downloadJSON(`audit-logs-${Date.now()}.json`, logs));
  $('#au-csv', el)?.addEventListener('click', () => downloadCSV(`audit-logs-${Date.now()}.csv`, ['Time', 'Action', 'Actor', 'Role', 'Target', 'Summary'], logs.map((l) => [fmtTime(l.createdAtMs), l.action, l.actorEmail, l.actorRole, l.target, l.summary])));
}

async function renderSecurityCenter(el, ctx) {
  const [events, lockSnap] = await Promise.all([
    fetchCollection(ctx, 'securityEvents', 80),
    ctx.fb.fsMod.getDoc(ctx.fb.fsMod.doc(ctx.fb.db, 'systemConfig', 'security')).catch(() => null)
  ]);
  const locked = lockSnap && lockSnap.exists() && lockSnap.data().lockdown === true;

  el.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head">
        <div>
          <h2>Emergency Access Lockdown</h2>
          <p class="p-help" style="margin:0.15rem 0 0;">Immediately blocks Admin and Developer sign-in and disconnects active non-Super-Admin sessions via RTDB &amp; Firestore rules.</p>
        </div>
        <button type="button" class="btn ${locked ? 'btn-primary' : 'btn-danger'} btn-sm" id="sec-lock-btn">
          <i class="fas ${locked ? 'fa-lock-open' : 'fa-lock'}"></i> ${locked ? 'Lift Lockdown' : 'Activate Lockdown'}
        </button>
      </div>
      <div>Current State: ${statusBadge(locked ? 'locked' : 'active', locked ? 'Lockdown Active' : 'Normal Operations')}</div>
    </div>

    <div class="p-panel">
      <div class="p-panel-head"><h2>Recorded Security Events (${events.length})</h2></div>
      ${events.length ? `
        <div class="p-table-wrap">
          <table class="p-table">
            <thead><tr><th>Type</th><th>Email</th><th>Panel</th><th>Code</th><th>Time</th></tr></thead>
            <tbody>
              ${events.map((e) => `
                <tr>
                  <td>${statusBadge('warning', e.type)}</td>
                  <td>${esc(e.email || '—')}</td>
                  <td><span class="pill pill-mono">${esc(e.panel || '—')}</span></td>
                  <td><code>${esc(e.code || '—')}</code></td>
                  <td style="font-family:var(--font-mono);font-size:0.72rem;">${esc(fmtTime(e.createdAtMs || e.timestamp))}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : renderEmptyState({ icon: 'fas fa-shield-check', title: 'No security alerts logged', desc: 'Failed login attempts and security events will appear here when Netlify Admin SDK logging is active.' })}
    </div>
  `;

  $('#sec-lock-btn', el)?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: locked ? 'Lift Emergency Lockdown' : 'Activate Emergency Lockdown',
      message: locked ? 'Restore normal login access for authorized Admins and Developers?' : 'Block all Admin and Developer access immediately until lifted?',
      confirmLabel: locked ? 'Lift Lockdown' : 'Lock Down Now',
      danger: !locked
    });
    if (!ok) return;
    try {
      await callAdminAPI(ctx, { action: 'setLockdown', lockdown: !locked, reason: 'Manual Super Admin toggle' });
      showToast(locked ? 'Lockdown lifted.' : 'Emergency lockdown activated.');
      renderSecurityCenter(el, ctx);
    } catch (err) { setAlert('#portal-alert', 'error', err.message); }
  });
}

async function renderReports(el, ctx) {
  const [users, audits, approvals, secEvents] = await Promise.all([
    fetchUsers(ctx), fetchCollection(ctx, 'auditLogs', 500), fetchCollection(ctx, 'accessRequests', 200), fetchCollection(ctx, 'securityEvents', 200)
  ]);
  el.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head"><h2>Authorized Administrative Reports</h2></div>
      <div class="p-stats-grid">
        <div class="p-stat"><span>Accounts Report</span><strong>${users.length}</strong><button type="button" class="btn btn-secondary btn-sm" style="margin-top:0.65rem;" id="rep-users">Export CSV</button></div>
        <div class="p-stat"><span>Audit Events</span><strong>${audits.length}</strong><button type="button" class="btn btn-secondary btn-sm" style="margin-top:0.65rem;" id="rep-audit">Export CSV</button></div>
        <div class="p-stat"><span>Approvals Log</span><strong>${approvals.length}</strong><button type="button" class="btn btn-secondary btn-sm" style="margin-top:0.65rem;" id="rep-app">Export CSV</button></div>
        <div class="p-stat"><span>Security Log</span><strong>${secEvents.length}</strong><button type="button" class="btn btn-secondary btn-sm" style="margin-top:0.65rem;" id="rep-sec">Export CSV</button></div>
      </div>
    </div>
  `;
  $('#rep-users', el).onclick = () => downloadCSV('accounts-report.csv', ['UID', 'Name', 'Email', 'Role', 'Status'], users.map((u) => [u.uid, u.displayName, u.email, u.role, normalizeProfileStatus(u)]));
  $('#rep-audit', el).onclick = () => downloadCSV('audit-report.csv', ['Time', 'Action', 'Actor', 'Target', 'Summary'], audits.map((a) => [fmtTime(a.createdAtMs), a.action, a.actorEmail, a.target, a.summary]));
  $('#rep-app', el).onclick = () => downloadCSV('approvals-report.csv', ['Time', 'Requester', 'Module', 'Status', 'Reason'], approvals.map((a) => [fmtTime(a.createdAtMs), a.requesterEmail, a.moduleId, a.status, a.reason]));
  $('#rep-sec', el).onclick = () => downloadCSV('security-report.csv', ['Time', 'Type', 'Email', 'Panel', 'Code'], secEvents.map((s) => [fmtTime(s.createdAtMs), s.type, s.email, s.panel, s.code]));
}

async function renderBackups(el, ctx) {
  const backups = await fetchCollection(ctx, 'backups');
  el.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head">
        <div>
          <h2>Backup &amp; Recovery Records</h2>
          <p class="p-help" style="margin:0.15rem 0 0;">Automated cloud backups are never simulated. Record a real exported JSON snapshot or request a scheduled Firestore export.</p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="bk-export-snapshot"><i class="fas fa-download"></i> Export Live Snapshot JSON</button>
      </div>
      ${backups.length ? `
        <div class="p-table-wrap">
          <table class="p-table">
            <thead><tr><th>Type</th><th>Status</th><th>Requested By</th><th>Time</th></tr></thead>
            <tbody>
              ${backups.map((b) => `<tr><td>${esc(b.label || b.type)}</td><td>${statusBadge(b.status)}</td><td>${esc(b.createdByEmail || b.requestedBy || b.createdBy)}</td><td>${esc(fmtTime(b.createdAt || b.createdAtMs))}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      ` : renderEmptyState({ icon: 'fas fa-database', title: 'No automated backups configured', desc: 'Configure Firebase scheduled exports (GCP Cloud Storage) for automated backups.' })}
    </div>
  `;
  $('#bk-export-snapshot', el)?.addEventListener('click', async () => {
    const pub = await ctx.fb.fsMod.getDoc(ctx.fb.fsMod.doc(ctx.fb.db, 'siteContent', 'public')).catch(() => null);
    if (!pub || !pub.exists()) { setAlert('#portal-alert', 'info', 'No published siteContent/public document exists yet to export.'); return; }
    downloadJSON(`portfolio-public-backup-${Date.now()}.json`, pub.data());
    await ctx.fb.fsMod.addDoc(ctx.fb.fsMod.collection(ctx.fb.db, 'backups'), {
      label: `Manual export ${new Date().toISOString().slice(0, 10)}`,
      type: 'manual',
      status: 'completed',
      createdBy: ctx.user.uid,
      createdByEmail: ctx.user.email || '',
      createdAt: ctx.fb.fsMod.serverTimestamp()
    }).catch(() => {});
    showToast('Backup JSON downloaded.');
    renderBackups(el, ctx);
  });
}

async function renderSettings(el, ctx) {
  const snap = await ctx.fb.fsMod.getDoc(ctx.fb.fsMod.doc(ctx.fb.db, 'systemConfig', 'adminPolicies')).catch(() => null);
  const p = snap && snap.exists() ? snap.data() : {
    inviteExpiryDays: 7,
    sessionTimeoutHours: 24,
    requireApprovalForDelete: true,
    notifyOnFailedLogin: true,
    notifyOnPermissionChange: true
  };
  el.innerHTML = `
    <div class="p-panel" style="max-width:680px;">
      <div class="p-panel-head"><h2>Administrative Policies &amp; Settings</h2></div>
      <form id="pol-form">
        <div class="cms-row-grid">
          <div class="p-field"><label>Default Invitation Expiry (days)</label><input class="p-input" type="number" min="1" max="30" id="pl-inv" value="${esc(p.inviteExpiryDays)}"></div>
          <div class="p-field"><label>Session Policy (hours)</label><input class="p-input" type="number" min="1" max="168" id="pl-sess" value="${esc(p.sessionTimeoutHours)}"></div>
        </div>
        <div class="perm-grid" style="margin:0.8rem 0 1.2rem;">
          <label class="perm-check"><input type="checkbox" id="pl-del" ${p.requireApprovalForDelete ? 'checked' : ''}><span>Require approval for destructive ops</span></label>
          <label class="perm-check"><input type="checkbox" id="pl-fail" ${p.notifyOnFailedLogin ? 'checked' : ''}><span>Alert on failed login spikes</span></label>
          <label class="perm-check"><input type="checkbox" id="pl-perm" ${p.notifyOnPermissionChange ? 'checked' : ''}><span>Notify on permission changes</span></label>
        </div>
        <button type="submit" class="btn btn-primary btn-sm"><i class="fas fa-floppy-disk"></i> Save Policies</button>
      </form>
    </div>
  `;
  $('#pol-form', el).addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await ctx.fb.fsMod.setDoc(ctx.fb.fsMod.doc(ctx.fb.db, 'systemConfig', 'adminPolicies'), {
        inviteExpiryDays: Number($('#pl-inv', el).value) || 7,
        sessionTimeoutHours: Number($('#pl-sess', el).value) || 24,
        requireApprovalForDelete: $('#pl-del', el).checked,
        notifyOnFailedLogin: $('#pl-fail', el).checked,
        notifyOnPermissionChange: $('#pl-perm', el).checked,
        updatedAt: ctx.fb.fsMod.serverTimestamp(),
        updatedBy: ctx.user.uid
      });
      await writeAuditLog(ctx, { action: 'ADMIN_POLICIES_UPDATED', target: 'systemConfig/adminPolicies', summary: 'Updated administrative security policies' });
      showToast('Administrative policies saved.');
    } catch (err) { setAlert('#portal-alert', 'error', err.message); }
  });
}

bootPanel({
  requiredRole: 'super_admin',
  panelTitle: 'Super Admin Panel',
  panelSubtitle: 'Super Admin',
  panelBadge: 'SUPER ADMIN CONSOLE',
  accentIcon: 'fas fa-shield-halved',
  getNavItems,
  async renderRoute(route, el, ctx) {
    if (route === 'dashboard') return renderDashboard(el, ctx);
    if (route === 'admins') return renderAdmins(el, ctx);
    if (route === 'permissions') return renderRolesPermissions(el, ctx);
    if (route === 'matrix') return renderPermissionMatrix(el, ctx);
    if (route === 'approvals') return renderApprovals(el, ctx);
    if (route === 'audit') return renderAudit(el, ctx);
    if (route === 'security') return renderSecurityCenter(el, ctx);
    if (route === 'notifications') return renderNotificationsModule(el, ctx);
    if (route === 'reports') return renderReports(el, ctx);
    if (route === 'backups') return renderBackups(el, ctx);
    if (route === 'settings') return renderSettings(el, ctx);
    if (route === 'profile') return renderProfileModule(el, ctx);
  }
});
