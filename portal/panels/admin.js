/* ==========================================================================
   DYNAMIC PERMISSION-BASED ADMIN PANEL (/admin/)
   Sidebar, widgets, routes, and CRUD actions are generated STRICTLY from the
   authenticated Admin's effectivePermissions (zero unauthorized controls!).
   Includes Request Additional Access workflow + shared Profile & Security.
   ========================================================================== */

import { bootPanel } from '../core/panel-shell.js';
import { $, esc, showToast, setAlert, renderEmptyState, statusBadge, openModal } from '../core/ui.js';
import { can, getEffectivePermissions, PERMISSION_MODULES, ACTION_LABELS } from '../core/rbac.js';
import { renderProfileModule } from '../core/profile-module.js';
import { renderArrayModule, renderInquiriesModule, renderMediaModule, renderNotificationsModule } from '../core/content-modules.js';

const MODULE_NAV = [
  { id: 'projects', label: 'Portfolio Projects', icon: 'fas fa-briefcase' },
  { id: 'skills', label: 'Skills', icon: 'fas fa-code' },
  { id: 'experience', label: 'Experience', icon: 'fas fa-route' },
  { id: 'education', label: 'Education', icon: 'fas fa-graduation-cap' },
  { id: 'certifications', label: 'Certifications', icon: 'fas fa-award' },
  { id: 'contact_inquiries', label: 'Contact Inquiries', icon: 'fas fa-inbox' },
  { id: 'media', label: 'Media Management', icon: 'fas fa-images' },
  { id: 'notifications', label: 'Notifications', icon: 'fas fa-bell' }
];

function getNavItems(ctx) {
  const eff = getEffectivePermissions(ctx.profile);
  const dynamicItems = MODULE_NAV.filter((m) => Array.isArray(eff[m.id]) && eff[m.id].length > 0);
  const groups = [
    {
      section: 'Workspace',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: 'fas fa-gauge-high' },
        { id: 'my-access', label: 'My Access', icon: 'fas fa-key' }
      ]
    }
  ];
  if (dynamicItems.length) {
    groups.push({ section: 'Authorized Modules', items: dynamicItems });
  }
  groups.push({
    section: 'Account',
    items: [
      { id: 'profile', label: 'Profile & Security', icon: 'fas fa-id-card' }
    ]
  });
  return groups;
}

async function renderAdminDashboard(el, ctx) {
  const eff = getEffectivePermissions(ctx.profile);
  const authorized = Object.keys(eff);
  el.innerHTML = `
    <div class="p-stats-grid">
      <div class="p-stat"><span>Authorized Modules</span><strong>${authorized.length}</strong></div>
      <div class="p-stat"><span>Account Status</span><strong style="font-size:1.15rem;">Active</strong></div>
    </div>
    ${authorized.length ? `
      <div class="p-panel">
        <div class="p-panel-head"><h2>Your Effective Permissions</h2><button type="button" class="btn btn-secondary btn-sm" id="ad-req-btn">Request Access</button></div>
        <div class="p-table-wrap">
          <table class="p-table">
            <thead><tr><th>Module</th><th>Allowed Actions</th></tr></thead>
            <tbody>
              ${authorized.map((modId) => {
                const meta = PERMISSION_MODULES.find((m) => m.id === modId);
                return `
                  <tr>
                    <td><strong>${esc(meta?.label || modId)}</strong></td>
                    <td>${eff[modId].map((a) => `<span class="pill pill-accent pill-mono" style="margin:0.1rem;">${esc(ACTION_LABELS[a] || a)}</span>`).join(' ')}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    ` : renderEmptyState({
      icon: 'fas fa-lock',
      title: 'No Modules Assigned Yet',
      desc: 'Your Admin account is active, but Super Admin has not granted any module permissions yet.',
      actionHtml: `<button type="button" class="btn btn-primary btn-sm" id="ad-req-btn">Request Permission Access</button>`
    })}
  `;
  $('#ad-req-btn', el)?.addEventListener('click', () => openAccessRequestModal(ctx));
}

function openAccessRequestModal(ctx) {
  openModal({
    title: 'Request Additional Access',
    html: `
      <form id="ar-form">
        <div class="p-field">
          <label for="ar-mod">Module</label>
          <select class="p-select" id="ar-mod">
            ${PERMISSION_MODULES.map((m) => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('')}
          </select>
        </div>
        <div class="p-field"><label for="ar-reason">Justification *</label><textarea class="p-textarea" id="ar-reason" required maxlength="400" placeholder="Explain which actions you need and why..."></textarea></div>
        <div style="display:flex;justify-content:flex-end;gap:0.5rem;">
          <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Cancel</button>
          <button type="submit" class="btn btn-primary btn-sm">Submit Request</button>
        </div>
      </form>
    `,
    onMount(body, close) {
      $('#ar-form', body).addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await ctx.fb.fsMod.addDoc(ctx.fb.fsMod.collection(ctx.fb.db, 'accessRequests'), {
            requesterUid: ctx.user.uid,
            requesterEmail: ctx.user.email || '',
            requesterName: ctx.profile.displayName || '',
            requesterRole: ctx.profile.role,
            module: $('#ar-mod', body).value,
            reason: $('#ar-reason', body).value.trim(),
            status: 'pending',
            createdAt: ctx.fb.fsMod.serverTimestamp(),
            createdAtMs: Date.now()
          });
          showToast('Access request submitted to Super Admin.');
          close();
        } catch (err) { setAlert($('#modal-alert', body), 'error', err.message); }
      });
    }
  });
}

async function renderMyAccess(el, ctx) {
  const { db, fsMod } = ctx.fb;
  let reqs = [];
  try {
    const snap = await fsMod.getDocs(fsMod.query(fsMod.collection(db, 'accessRequests'), fsMod.where('requesterUid', '==', ctx.user.uid)));
    reqs = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  } catch { reqs = []; }

  el.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head"><h2>My Access Requests</h2><button type="button" class="btn btn-primary btn-sm" id="ma-new">New Request</button></div>
      ${reqs.length ? `
        <div class="p-table-wrap">
          <table class="p-table">
            <thead><tr><th>Module</th><th>Reason</th><th>Status</th><th>Decision Note</th></tr></thead>
            <tbody>
              ${reqs.map((r) => `<tr><td><code>${esc(r.module || r.moduleId)}</code></td><td>${esc(r.reason)}</td><td>${statusBadge(r.status)}</td><td>${esc(r.reviewNote || r.rejectionReason || '—')}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      ` : renderEmptyState({ icon: 'fas fa-key', title: 'No requests submitted', desc: 'Use "New Request" to request module access from Super Admin.' })}
    </div>
  `;
  $('#ma-new', el)?.addEventListener('click', () => openAccessRequestModal(ctx));
}

bootPanel({
  requiredRole: 'admin',
  panelTitle: 'Admin Panel',
  panelSubtitle: 'Admin Workspace',
  panelBadge: 'RESTRICTED ADMIN PORTAL',
  accentIcon: 'fas fa-user-lock',
  getNavItems,
  onProfileRefresh(ctx) {
    // Re-check current route immediately if Super Admin revoked permission live!
    const eff = getEffectivePermissions(ctx.profile);
    if (MODULE_NAV.some((m) => m.id === ctx.activeRoute) && !(eff[ctx.activeRoute]?.length)) {
      showToast('Permission revoked — returning to Dashboard', 'fas fa-ban', 'warning');
      ctx.navigate('dashboard');
    }
  },
  async renderRoute(route, el, ctx) {
    if (route === 'dashboard') return renderAdminDashboard(el, ctx);
    if (route === 'my-access') return renderMyAccess(el, ctx);
    if (route === 'profile') return renderProfileModule(el, ctx);
    if (!can(ctx.profile, route, 'view')) {
      el.innerHTML = renderEmptyState({ icon: 'fas fa-shield-halved', title: 'Access Denied', desc: 'You do not hold View permission for this module.' });
      return;
    }
    if (route === 'projects') return renderArrayModule(el, ctx, { moduleId: 'projects', fieldKey: 'projects', title: 'Portfolio Projects', itemLabel: 'Project', fields: [{ key: 'title', label: 'Title', required: true }, { key: 'status', label: 'Status' }, { key: 'subtitle', label: 'Subtitle' }, { key: 'summary', label: 'Summary', type: 'textarea' }, { key: 'stack', label: 'Tech Stack', type: 'list' }] });
    if (route === 'skills') return renderArrayModule(el, ctx, { moduleId: 'skills', fieldKey: 'skillCategories', title: 'Skills', itemLabel: 'Category', fields: [{ key: 'title', label: 'Title', required: true }, { key: 'headlinePct', label: 'Headline %', type: 'number', min: 0, max: 100 }, { key: 'subtitle', label: 'Subtitle' }] });
    if (route === 'experience') return renderArrayModule(el, ctx, { moduleId: 'experience', fieldKey: 'journeyMilestones', title: 'Experience / Journey', itemLabel: 'Milestone', fields: [{ key: 'date', label: 'Date', required: true }, { key: 'title', label: 'Title', required: true }, { key: 'summary', label: 'Summary', type: 'textarea' }] });
    if (route === 'education') return renderArrayModule(el, ctx, { moduleId: 'education', fieldKey: 'education', title: 'Education', itemLabel: 'Entry', fields: [{ key: 'level', label: 'Level', required: true }, { key: 'institution', label: 'Institution', required: true }, { key: 'details', label: 'Details' }] });
    if (route === 'certifications') return renderArrayModule(el, ctx, { moduleId: 'certifications', fieldKey: 'certifications', title: 'Certifications', itemLabel: 'Certification', fields: [{ key: 'title', label: 'Title', required: true }, { key: 'issuer', label: 'Issuer' }, { key: 'year', label: 'Year' }] });
    if (route === 'contact_inquiries') return renderInquiriesModule(el, ctx);
    if (route === 'media') return renderMediaModule(el, ctx);
    if (route === 'notifications') return renderNotificationsModule(el, ctx);
  }
});
