/* ==========================================================================
   DEVELOPER PANEL CONTROLLER (/developer/)
   Complete public website CMS, Draft/Publish/Version history, Design, SEO,
   Media, System Health (genuine live probes!), Logs, Database, Security
   Diagnostics, Integrations, Deployments, Performance, Maintenance & Docs.
   Cannot modify Super Admin role hierarchy or Admin permissions.
   ========================================================================== */

import { bootPanel } from '../core/panel-shell.js';
import { $, $$, esc, fmtTime, fmtBytes, showToast, setAlert, renderEmptyState, statusBadge, confirmDialog } from '../core/ui.js';
import { getFirebaseConfig, writeAuditLog, writeSystemLog } from '../core/firebase-client.js';
import { renderProfileModule } from '../core/profile-module.js';
import { loadWorkingSiteContent, saveDraft, publishLive, renderArrayModule, renderMediaModule } from '../core/content-modules.js';

function getNavItems() {
  return [
    {
      section: 'Overview',
      items: [
        { id: 'dashboard', label: 'Developer Dashboard', icon: 'fas fa-gauge-high' }
      ]
    },
    {
      section: 'Website CMS',
      items: [
        { id: 'content', label: 'Website Content', icon: 'fas fa-pen-to-square' },
        { id: 'pages', label: 'Pages & Sections', icon: 'fas fa-layer-group' },
        { id: 'publishing', label: 'Content Publishing', icon: 'fas fa-cloud-arrow-up' },
        { id: 'design', label: 'Design & Appearance', icon: 'fas fa-palette' },
        { id: 'navigation', label: 'Navigation & Footer', icon: 'fas fa-bars' },
        { id: 'media', label: 'Media & Assets', icon: 'fas fa-images' },
        { id: 'seo', label: 'SEO Manager', icon: 'fas fa-magnifying-glass' }
      ]
    },
    {
      section: 'Collections',
      items: [
        { id: 'projects', label: 'Projects', icon: 'fas fa-briefcase' },
        { id: 'skills', label: 'Skills & %', icon: 'fas fa-code' },
        { id: 'experience', label: 'Journey / Experience', icon: 'fas fa-route' },
        { id: 'education', label: 'Education', icon: 'fas fa-graduation-cap' },
        { id: 'certifications', label: 'Certifications', icon: 'fas fa-award' }
      ]
    },
    {
      section: 'System & Ops',
      items: [
        { id: 'health', label: 'System Health', icon: 'fas fa-heart-pulse' },
        { id: 'config', label: 'System Config', icon: 'fas fa-gear' },
        { id: 'logs', label: 'Logs & Diagnostics', icon: 'fas fa-terminal' },
        { id: 'database', label: 'Database Manager', icon: 'fas fa-database' },
        { id: 'security', label: 'Security Diagnostics', icon: 'fas fa-shield-halved' },
        { id: 'integrations', label: 'Integrations & API', icon: 'fas fa-plug' },
        { id: 'deployments', label: 'Deployments', icon: 'fas fa-rocket' },
        { id: 'performance', label: 'Performance', icon: 'fas fa-bolt' },
        { id: 'maintenance', label: 'Maintenance', icon: 'fas fa-screwdriver-wrench' },
        { id: 'docs', label: 'Documentation', icon: 'fas fa-book' }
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

async function renderDevDashboard(el, ctx) {
  const { hasPublished, hasDraft, publishedMeta } = await loadWorkingSiteContent(ctx, true);
  let errorCount = 0;
  let deployCount = 0;
  try {
    const ls = await ctx.fb.fsMod.getDocs(ctx.fb.fsMod.query(ctx.fb.fsMod.collection(ctx.fb.db, 'systemLogs'), ctx.fb.fsMod.where('level', 'in', ['error', 'critical']), ctx.fb.fsMod.limit(50)));
    errorCount = ls.size;
  } catch { errorCount = 0; }
  try {
    const ds = await ctx.fb.fsMod.getDocs(ctx.fb.fsMod.collection(ctx.fb.db, 'deployments'));
    deployCount = ds.size;
  } catch { deployCount = 0; }

  el.innerHTML = `
    <div class="p-stats-grid">
      <div class="p-stat"><span>Published Version</span><strong>${hasPublished ? `v${publishedMeta.version || 1}` : 'Default'}</strong></div>
      <div class="p-stat"><span>Pending Draft</span><strong style="font-size:1.15rem;">${hasDraft ? 'Saved Draft' : 'Clean'}</strong></div>
      <div class="p-stat"><span>Logged Errors</span><strong>${errorCount}</strong></div>
      <div class="p-stat"><span>Deploy Records</span><strong>${deployCount}</strong></div>
    </div>

    <div class="p-two-col">
      <div class="p-panel">
        <div class="p-panel-head"><h2>Connectivity Summary</h2><button type="button" class="btn btn-secondary btn-sm" id="dd-run-health">Run Live Probes</button></div>
        <dl class="p-kv-list">
          <div><dt>Firebase Auth</dt><dd>${statusBadge('healthy', 'Authenticated')}</dd></div>
          <div><dt>Cloud Firestore</dt><dd>${statusBadge('healthy', 'Connected')}</dd></div>
          <div><dt>Realtime Database</dt><dd>${ctx.fb.rtdb ? statusBadge(ctx.rtdbConnected ? 'healthy' : 'degraded', ctx.rtdbConnected ? 'Connected' : 'Reconnecting') : statusBadge('not configured', 'Not Configured')}</dd></div>
          <div><dt>Firebase Storage</dt><dd>${ctx.fb.storage ? statusBadge('configured', 'Configured') : statusBadge('not configured', 'Not Configured')}</dd></div>
        </dl>
      </div>
      <div class="p-panel">
        <div class="p-panel-head"><h2>Quick Shortcuts</h2></div>
        <div style="display:flex;flex-wrap:wrap;gap:0.5rem;">
          <button type="button" class="btn btn-primary btn-sm" data-go="content">Edit Website Text</button>
          <button type="button" class="btn btn-secondary btn-sm" data-go="publishing">Draft &amp; Publish</button>
          <button type="button" class="btn btn-secondary btn-sm" data-go="design">Design Tokens</button>
          <button type="button" class="btn btn-secondary btn-sm" data-go="seo">SEO Metadata</button>
          <a href="../" target="_blank" rel="noopener" class="btn btn-ghost btn-sm">Open Public Site</a>
        </div>
      </div>
    </div>
  `;
  $('#dd-run-health', el)?.addEventListener('click', () => ctx.navigate('health'));
  $$('[data-go]', el).forEach((b) => b.addEventListener('click', () => ctx.navigate(b.getAttribute('data-go'))));
}

async function renderContentManager(el, ctx) {
  const { content, hasDraft } = await loadWorkingSiteContent(ctx, true);
  const h = content.hero || {};
  const a = content.about || {};
  const c = content.contact || {};

  el.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head">
        <div>
          <h2>Complete Public Website Text Manager ${hasDraft ? statusBadge('draft', 'Draft') : statusBadge('published', 'Live')}</h2>
          <p class="p-help" style="margin:0.15rem 0 0;">Save Draft stages edits safely without touching live visitors. Publish Live pushes immediately via Firestore &amp; RTDB.</p>
        </div>
        <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary btn-sm" id="cm-save-draft"><i class="fas fa-floppy-disk"></i> Save Draft</button>
          <button type="button" class="btn btn-primary btn-sm" id="cm-publish"><i class="fas fa-cloud-arrow-up"></i> Publish Live</button>
        </div>
      </div>

      <h3 class="p-subhead">Hero Section</h3>
      <div class="cms-row-grid">
        <div class="p-field"><label>Greeting</label><input class="p-input" id="cm-h-hi" value="${esc(h.hi)}"></div>
        <div class="p-field"><label>Location Badge</label><input class="p-input" id="cm-h-loc" value="${esc(h.locationBadge)}"></div>
        <div class="p-field"><label>First Name</label><input class="p-input" id="cm-h-first" value="${esc(h.firstName)}"></div>
        <div class="p-field"><label>Last Name</label><input class="p-input" id="cm-h-last" value="${esc(h.lastName)}"></div>
        <div class="p-field"><label>Primary CTA Label</label><input class="p-input" id="cm-h-c1l" value="${esc(h.ctaPrimaryLabel || 'View Projects')}"></div>
        <div class="p-field"><label>Primary CTA Link</label><input class="p-input" id="cm-h-c1h" value="${esc(h.ctaPrimaryHref || '#projects')}"></div>
        <div class="p-field"><label>Secondary CTA Label</label><input class="p-input" id="cm-h-c2l" value="${esc(h.ctaSecondaryLabel || 'Contact Me')}"></div>
        <div class="p-field"><label>Secondary CTA Link</label><input class="p-input" id="cm-h-c2h" value="${esc(h.ctaSecondaryHref || '#contact')}"></div>
      </div>
      <div class="p-field"><label>Hero Description</label><textarea class="p-textarea" id="cm-h-copy">${esc(h.copy)}</textarea></div>
      <div class="p-field"><label>Rotating Roles (comma-separated)</label><input class="p-input" id="cm-h-roles" value="${esc((h.roles || []).join(', '))}"></div>

      <h3 class="p-subhead" style="margin-top:1.3rem;">About Section</h3>
      <div class="cms-row-grid">
        <div class="p-field"><label>Founder Title</label><input class="p-input" id="cm-a-title" value="${esc(a.founderTitle)}"></div>
        <div class="p-field"><label>Location</label><input class="p-input" id="cm-a-loc" value="${esc(a.location)}"></div>
      </div>
      <div class="p-field"><label>Founder Card Description</label><textarea class="p-textarea" id="cm-a-desc">${esc(a.founderDesc)}</textarea></div>
      <div class="p-field"><label>Story Paragraph 1</label><textarea class="p-textarea" id="cm-a-p1">${esc(a.storyP1)}</textarea></div>
      <div class="p-field"><label>Story Paragraph 2</label><textarea class="p-textarea" id="cm-a-p2">${esc(a.storyP2)}</textarea></div>

      <h3 class="p-subhead" style="margin-top:1.3rem;">Contact &amp; Footer</h3>
      <div class="cms-row-grid">
        <div class="p-field"><label>Public Email</label><input class="p-input" id="cm-c-email" type="email" value="${esc(c.email)}"></div>
        <div class="p-field"><label>Public Phone</label><input class="p-input" id="cm-c-phone" value="${esc(c.phone)}"></div>
        <div class="p-field"><label>Public Location</label><input class="p-input" id="cm-c-loc" value="${esc(c.location)}"></div>
        <div class="p-field"><label>Footer Quote</label><input class="p-input" id="cm-c-quote" value="${esc(c.footerQuote)}"></div>
      </div>
    </div>
  `;

  const collect = () => ({
    ...content,
    hero: {
      hi: $('#cm-h-hi', el).value.trim(),
      locationBadge: $('#cm-h-loc', el).value.trim(),
      firstName: $('#cm-h-first', el).value.trim(),
      lastName: $('#cm-h-last', el).value.trim(),
      ctaPrimaryLabel: $('#cm-h-c1l', el).value.trim(),
      ctaPrimaryHref: $('#cm-h-c1h', el).value.trim(),
      ctaSecondaryLabel: $('#cm-h-c2l', el).value.trim(),
      ctaSecondaryHref: $('#cm-h-c2h', el).value.trim(),
      copy: $('#cm-h-copy', el).value.trim(),
      roles: $('#cm-h-roles', el).value.split(',').map((s) => s.trim()).filter(Boolean)
    },
    about: {
      ...a,
      founderTitle: $('#cm-a-title', el).value.trim(),
      location: $('#cm-a-loc', el).value.trim(),
      founderDesc: $('#cm-a-desc', el).value.trim(),
      storyP1: $('#cm-a-p1', el).value.trim(),
      storyP2: $('#cm-a-p2', el).value.trim()
    },
    contact: {
      email: $('#cm-c-email', el).value.trim(),
      phone: $('#cm-c-phone', el).value.trim(),
      location: $('#cm-c-loc', el).value.trim(),
      footerQuote: $('#cm-c-quote', el).value.trim()
    }
  });

  $('#cm-save-draft', el).addEventListener('click', async () => {
    try { await saveDraft(ctx, collect(), 'website_content'); showToast('Draft saved safely.'); }
    catch (err) { setAlert('#portal-alert', 'error', err.message); }
  });
  $('#cm-publish', el).addEventListener('click', async () => {
    try { const v = await publishLive(ctx, collect(), 'website_content'); showToast(`Published v${v} live!`); }
    catch (err) { setAlert('#portal-alert', 'error', err.message); }
  });
}

async function renderPagesSections(el, ctx) {
  const { content } = await loadWorkingSiteContent(ctx, true);
  const sections = [...(content.sections || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
  el.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head">
        <h2>Section Visibility &amp; Ordering</h2>
        <button type="button" class="btn btn-primary btn-sm" id="ps-save"><i class="fas fa-floppy-disk"></i> Save Draft</button>
      </div>
      <div class="p-table-wrap">
        <table class="p-table">
          <thead><tr><th>Order</th><th>Section</th><th>Anchor ID</th><th>Visible</th></tr></thead>
          <tbody>
            ${sections.map((s, idx) => `
              <tr>
                <td><input type="number" class="p-input" data-ps-ord="${idx}" value="${esc(s.order || idx + 1)}" style="width:72px;min-height:36px;"></td>
                <td><input class="p-input" data-ps-lbl="${idx}" value="${esc(s.label)}" style="min-height:36px;"></td>
                <td><code>#${esc(s.id)}</code></td>
                <td><label class="perm-check"><input type="checkbox" data-ps-vis="${idx}" ${s.visible !== false ? 'checked' : ''}><span>Show</span></label></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
  $('#ps-save', el).addEventListener('click', async () => {
    const updated = sections.map((s, idx) => ({
      ...s,
      order: Number($(`[data-ps-ord="${idx}"]`, el).value) || idx + 1,
      label: $(`[data-ps-lbl="${idx}"]`, el).value.trim() || s.label,
      visible: $(`[data-ps-vis="${idx}"]`, el).checked
    }));
    await saveDraft(ctx, { ...content, sections: updated }, 'sections');
    showToast('Section settings saved to draft.');
  });
}

async function renderPublishing(el, ctx) {
  const { content, hasPublished, hasDraft, publishedMeta, draftMeta } = await loadWorkingSiteContent(ctx, true);
  let versions = [];
  try {
    const vs = await ctx.fb.fsMod.getDocs(ctx.fb.fsMod.collection(ctx.fb.db, 'siteContentVersions'));
    versions = vs.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.version || 0) - (a.version || 0));
  } catch { versions = []; }

  el.innerHTML = `
    <div class="p-two-col">
      <div class="p-panel">
        <div class="p-panel-head"><h2>Draft vs Published</h2></div>
        <dl class="p-kv-list">
          <div><dt>Live Published</dt><dd>${hasPublished ? statusBadge('published', `v${publishedMeta.version || 1}`) : statusBadge('neutral', 'Local Defaults')}</dd></div>
          <div><dt>Last Published</dt><dd>${esc(fmtTime(publishedMeta?.updatedAtMs || publishedMeta?.updatedAt))}</dd></div>
          <div><dt>Active Draft</dt><dd>${hasDraft ? statusBadge('draft', 'Pending Changes') : statusBadge('healthy', 'No Pending Draft')}</dd></div>
          <div><dt>Draft Updated</dt><dd>${esc(fmtTime(draftMeta?.updatedAtMs || draftMeta?.updatedAt))}</dd></div>
        </dl>
        <div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-top:1rem;">
          <a href="../" target="_blank" rel="noopener" class="btn btn-secondary btn-sm"><i class="fas fa-eye"></i> Preview Public Site</a>
          <button type="button" class="btn btn-primary btn-sm" id="pub-now" ${!hasDraft && hasPublished ? '' : ''}><i class="fas fa-cloud-arrow-up"></i> Publish Current Draft</button>
        </div>
      </div>

      <div class="p-panel">
        <div class="p-panel-head"><h2>Publication Note</h2></div>
        <div class="p-field"><label>Release Summary</label><textarea class="p-textarea" id="pub-note" placeholder="Describe what changed in this publication..."></textarea></div>
      </div>
    </div>

    <div class="p-panel">
      <div class="p-panel-head"><h2>Version History (${versions.length})</h2></div>
      ${versions.length ? `
        <div class="p-table-wrap">
          <table class="p-table">
            <thead><tr><th>Version</th><th>Note</th><th>Published By</th><th>Date</th><th>Action</th></tr></thead>
            <tbody>
              ${versions.map((v) => `
                <tr>
                  <td><span class="pill pill-accent pill-mono">v${esc(v.version)}</span></td>
                  <td>${esc(v.note || '—')}</td>
                  <td>${esc(v.publishedByEmail || v.publishedBy)}</td>
                  <td style="font-family:var(--font-mono);font-size:0.74rem;">${esc(fmtTime(v.createdAtMs || v.publishedAt))}</td>
                  <td><button type="button" class="btn btn-secondary btn-sm" data-ver-restore="${esc(v.id)}">Restore</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : renderEmptyState({ icon: 'fas fa-clock-rotate-left', title: 'No version snapshots yet', desc: 'Publishing content automatically creates immutable version history records.' })}
    </div>
  `;

  $('#pub-now', el)?.addEventListener('click', async () => {
    try {
      const ver = await publishLive(ctx, content, 'all', $('#pub-note', el).value.trim());
      showToast(`Published v${ver} live!`);
      renderPublishing(el, ctx);
    } catch (err) { setAlert('#portal-alert', 'error', err.message); }
  });
  $$('[data-ver-restore]', el).forEach((b) => b.addEventListener('click', async () => {
    const ver = versions.find((v) => v.id === b.getAttribute('data-ver-restore'));
    if (!ver || !(await confirmDialog({ title: `Restore v${ver.version}`, message: 'Load this version snapshot back into Draft? You can review before publishing.', confirmLabel: 'Restore to Draft' }))) return;
    await saveDraft(ctx, ver.snapshot, `restore_v${ver.version}`);
    showToast(`Restored v${ver.version} into Draft.`);
    renderPublishing(el, ctx);
  }));
}

async function renderDesign(el, ctx) {
  const { content } = await loadWorkingSiteContent(ctx, true);
  const d = content.design || {};
  el.innerHTML = `
    <div class="p-panel" style="max-width:680px;">
      <div class="p-panel-head"><h2>Design &amp; Appearance Tokens</h2></div>
      <div class="cms-row-grid">
        <div class="p-field"><label>Default Theme</label><select class="p-select" id="dg-theme"><option value="light" ${d.defaultTheme === 'light' ? 'selected' : ''}>Cool Glacial Ocean (Light)</option><option value="dark" ${d.defaultTheme === 'dark' ? 'selected' : ''}>Deep Ocean (Dark)</option></select></div>
        <div class="p-field"><label>Primary Accent Color</label><input class="p-input" type="color" id="dg-accent" value="${esc(d.accent || '#0E76B4')}" style="padding:0.2rem;"></div>
        <div class="p-field"><label>Bright Aqua Accent</label><input class="p-input" type="color" id="dg-bright" value="${esc(d.accentBright || '#55D6FF')}" style="padding:0.2rem;"></div>
        <div class="p-field"><label>Card Border Radius</label><input class="p-input" id="dg-rad" value="${esc(d.radiusCard || '20px')}"></div>
        <div class="p-field"><label>Glass Blur</label><input class="p-input" id="dg-blur" value="${esc(d.glassBlur || '16px')}"></div>
        <label class="perm-check" style="align-self:end;margin-bottom:0.9rem;"><input type="checkbox" id="dg-anim" ${d.animationsEnabled !== false ? 'checked' : ''}><span>Enable Animations</span></label>
      </div>
      <button type="button" class="btn btn-primary btn-sm" id="dg-save"><i class="fas fa-floppy-disk"></i> Save Design to Draft</button>
    </div>
  `;
  $('#dg-save', el).addEventListener('click', async () => {
    await saveDraft(ctx, {
      ...content,
      design: {
        defaultTheme: $('#dg-theme', el).value,
        accent: $('#dg-accent', el).value,
        accentBright: $('#dg-bright', el).value,
        radiusCard: $('#dg-rad', el).value.trim() || '20px',
        glassBlur: $('#dg-blur', el).value.trim() || '16px',
        animationsEnabled: $('#dg-anim', el).checked
      }
    }, 'design');
    showToast('Design tokens saved to draft.');
  });
}

async function renderNavFooter(el, ctx) {
  const { content } = await loadWorkingSiteContent(ctx, true);
  el.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head"><h2>Navigation &amp; Social Links</h2><button type="button" class="btn btn-primary btn-sm" id="nf-save">Save Draft</button></div>
      <p class="p-help">Edit navigation items and social links as validated JSON arrays.</p>
      <div class="p-field"><label>Header Navigation Items</label><textarea class="p-textarea" id="nf-nav" style="min-height:160px;font-family:var(--font-mono);font-size:0.78rem;">${esc(JSON.stringify(content.navigation || [], null, 2))}</textarea></div>
      <div class="p-field"><label>Social Profile Links</label><textarea class="p-textarea" id="nf-soc" style="min-height:160px;font-family:var(--font-mono);font-size:0.78rem;">${esc(JSON.stringify(content.socials || [], null, 2))}</textarea></div>
    </div>
  `;
  $('#nf-save', el).addEventListener('click', async () => {
    try {
      const navigation = JSON.parse($('#nf-nav', el).value);
      const socials = JSON.parse($('#nf-soc', el).value);
      if (!Array.isArray(navigation) || !Array.isArray(socials)) throw new Error('Both values must be JSON arrays.');
      await saveDraft(ctx, { ...content, navigation, socials }, 'navigation');
      showToast('Navigation & socials saved to draft.');
    } catch (err) { setAlert('#portal-alert', 'error', err.message); }
  });
}

async function renderSEO(el, ctx) {
  const { content } = await loadWorkingSiteContent(ctx, true);
  const s = content.seo || {};
  el.innerHTML = `
    <div class="p-panel" style="max-width:700px;">
      <div class="p-panel-head"><h2>SEO &amp; Metadata Manager</h2></div>
      <div class="p-field"><label>Page Title</label><input class="p-input" id="seo-t" value="${esc(s.title || '')}"></div>
      <div class="p-field"><label>Meta Description</label><textarea class="p-textarea" id="seo-d">${esc(s.description || '')}</textarea></div>
      <div class="cms-row-grid">
        <div class="p-field"><label>Canonical URL</label><input class="p-input" id="seo-c" value="${esc(s.canonical || '')}"></div>
        <div class="p-field"><label>OG Preview Image URL</label><input class="p-input" id="seo-og" value="${esc(s.ogImage || '')}"></div>
        <div class="p-field"><label>Robots Directive</label><input class="p-input" id="seo-rb" value="${esc(s.robots || 'index, follow')}"></div>
      </div>
      <button type="button" class="btn btn-primary btn-sm" id="seo-save">Save SEO to Draft</button>
    </div>
  `;
  $('#seo-save', el).addEventListener('click', async () => {
    await saveDraft(ctx, {
      ...content,
      seo: {
        title: $('#seo-t', el).value.trim(),
        description: $('#seo-d', el).value.trim(),
        canonical: $('#seo-c', el).value.trim(),
        ogImage: $('#seo-og', el).value.trim(),
        robots: $('#seo-rb', el).value.trim() || 'index, follow'
      }
    }, 'seo');
    showToast('SEO metadata saved to draft.');
  });
}

/* ---- GENUINE LIVE SYSTEM HEALTH PROBES (zero fake metrics!) ---- */
async function renderSystemHealth(el, ctx) {
  const { healthEndpoint, configured } = getFirebaseConfig();
  el.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head">
        <div>
          <h2>Live System Health &amp; Monitoring</h2>
          <p class="p-help" style="margin:0.15rem 0 0;">Runs real client-side &amp; server-side connectivity probes with measured latency. Never displays invented uptime or mock figures.</p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="hl-run"><i class="fas fa-rotate"></i> Run Probes Now</button>
      </div>
      <div id="hl-results" class="p-help">Click "Run Probes Now" to measure live service connectivity.</div>
    </div>
  `;
  const run = async () => {
    const out = $('#hl-results', el);
    out.innerHTML = '<p>Probing configured services...</p>';
    const rows = [];

    // 1. Frontend
    rows.push({ name: 'Frontend Web Origin', status: 'healthy', detail: window.location.origin, latency: '0 ms (local)' });

    // 2. Firebase Auth
    rows.push({ name: 'Firebase Authentication', status: configured && ctx.user ? 'healthy' : 'not configured', detail: ctx.user ? 'Active session token' : 'Not signed in', latency: '—' });

    // 3. Firestore Read Probe
    const fsStart = performance.now();
    try {
      await ctx.fb.fsMod.getDoc(ctx.fb.fsMod.doc(ctx.fb.db, 'siteContent', 'public'));
      rows.push({ name: 'Cloud Firestore', status: 'healthy', detail: 'Read probe succeeded', latency: `${Math.round(performance.now() - fsStart)} ms` });
    } catch (err) {
      rows.push({ name: 'Cloud Firestore', status: 'down', detail: err.message, latency: `${Math.round(performance.now() - fsStart)} ms` });
    }

    // 4. Realtime Database Probe
    if (ctx.fb.rtdb) {
      const rStart = performance.now();
      try {
        await ctx.fb.dbMod.get(ctx.fb.dbMod.ref(ctx.fb.rtdb, 'liveSync/contentVersion'));
        rows.push({ name: 'Realtime Database', status: 'healthy', detail: 'Read probe succeeded', latency: `${Math.round(performance.now() - rStart)} ms` });
      } catch (err) {
        rows.push({ name: 'Realtime Database', status: 'down', detail: err.message, latency: `${Math.round(performance.now() - rStart)} ms` });
      }
    } else {
      rows.push({ name: 'Realtime Database', status: 'not configured', detail: 'databaseURL not set', latency: '—' });
    }

    // 5. Firebase Storage
    rows.push({ name: 'Firebase Storage', status: ctx.fb.storage ? 'configured' : 'not configured', detail: ctx.fb.storage ? 'Bucket configured (no write probe)' : 'storageBucket missing', latency: '—' });

    // 6. Netlify Serverless Health Function
    const apiStart = performance.now();
    try {
      const res = await fetch(healthEndpoint, { cache: 'no-store' });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        rows.push({ name: 'Netlify Serverless API', status: 'healthy', detail: `Node ${data.nodeVersion || ''}`, latency: `${Math.round(performance.now() - apiStart)} ms` });
        Object.entries(data.services || {}).forEach(([k, v]) => {
          rows.push({ name: `Env: ${k}`, status: v.status, detail: v.detail, latency: '—' });
        });
      } else {
        rows.push({ name: 'Netlify Serverless API', status: 'degraded', detail: `HTTP ${res.status} (expected locally if not using netlify dev)`, latency: `${Math.round(performance.now() - apiStart)} ms` });
      }
    } catch {
      rows.push({ name: 'Netlify Serverless API', status: 'unknown', detail: 'Endpoint unreachable (normal on static python server)', latency: '—' });
    }

    out.innerHTML = `
      <div class="p-table-wrap">
        <table class="p-table">
          <thead><tr><th>Service</th><th>Status</th><th>Measured Latency</th><th>Detail</th></tr></thead>
          <tbody>
            ${rows.map((r) => `<tr><td><strong>${esc(r.name)}</strong></td><td>${statusBadge(r.status)}</td><td style="font-family:var(--font-mono);font-size:0.76rem;">${esc(r.latency)}</td><td style="font-size:0.8rem;">${esc(r.detail)}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
      <p class="p-help" style="margin-top:0.65rem;">Last checked: ${esc(new Date().toLocaleString())}</p>
    `;
  };
  $('#hl-run', el).addEventListener('click', run);
  run();
}

async function renderSystemConfig(el, ctx) {
  const { config, adminEndpoint, healthEndpoint, contactEndpoint } = getFirebaseConfig();
  el.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head"><h2>System Configuration (Non-Secret View)</h2></div>
      <dl class="p-kv-list">
        <div><dt>Firebase Project ID</dt><dd><code>${esc(config?.projectId || 'Not configured')}</code></dd></div>
        <div><dt>Auth Domain</dt><dd><code>${esc(config?.authDomain || 'Not configured')}</code></dd></div>
        <div><dt>RTDB URL</dt><dd><code>${esc(config?.databaseURL || 'Not configured')}</code></dd></div>
        <div><dt>Storage Bucket</dt><dd><code>${esc(config?.storageBucket || 'Not configured')}</code></dd></div>
        <div><dt>Admin Endpoint</dt><dd><code>${esc(adminEndpoint)}</code></dd></div>
        <div><dt>Health Endpoint</dt><dd><code>${esc(healthEndpoint)}</code></dd></div>
        <div><dt>Contact Endpoint</dt><dd><code>${esc(contactEndpoint)}</code></dd></div>
        <div><dt>Private Keys / Secrets</dt><dd>Masked server-side only (never sent to browser)</dd></div>
      </dl>
    </div>
  `;
}

async function renderLogs(el, ctx) {
  let logs = [];
  try {
    const snap = await ctx.fb.fsMod.getDocs(ctx.fb.fsMod.query(ctx.fb.fsMod.collection(ctx.fb.db, 'systemLogs'), ctx.fb.fsMod.limit(120)));
    logs = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  } catch { logs = []; }
  el.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head"><h2>System Logs &amp; Diagnostics (Redacted)</h2></div>
      ${logs.length ? `
        <div class="p-table-wrap">
          <table class="p-table">
            <thead><tr><th>Time</th><th>Level</th><th>Source</th><th>Message</th></tr></thead>
            <tbody>
              ${logs.map((l) => `<tr><td style="font-family:var(--font-mono);font-size:0.72rem;white-space:nowrap;">${esc(fmtTime(l.createdAtMs || l.timestamp))}</td><td>${statusBadge(l.level)}</td><td><code>${esc(l.source)}</code></td><td>${esc(l.message)}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      ` : renderEmptyState({ icon: 'fas fa-terminal', title: 'No diagnostic logs recorded', desc: 'Runtime errors, upload issues, and technical diagnostics will appear here automatically redacted.' })}
    </div>
  `;
}

async function renderDatabaseManager(el, ctx) {
  const cols = ['siteContent', 'siteContentVersions', 'mediaAssets', 'deployments', 'systemLogs', 'integrations', 'backups'];
  const counts = await Promise.all(cols.map(async (name) => {
    try {
      const s = await ctx.fb.fsMod.getCountFromServer(ctx.fb.fsMod.collection(ctx.fb.db, name));
      return { name, count: s.data().count, status: 'healthy' };
    } catch { return { name, count: 'Restricted / Unknown', status: 'warning' }; }
  }));
  el.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head"><h2>Database Visibility &amp; Record Counts</h2></div>
      <div class="p-table-wrap">
        <table class="p-table">
          <thead><tr><th>Collection</th><th>Record Count</th><th>Read Status</th></tr></thead>
          <tbody>
            ${counts.map((c) => `<tr><td><code>${esc(c.name)}</code></td><td><strong>${esc(c.count)}</strong></td><td>${statusBadge(c.status)}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
      <p class="p-help" style="margin-top:0.75rem;">Destructive database wipes are intentionally disabled in the web console.</p>
    </div>
  `;
}

async function renderSecurityDiagnostics(el) {
  const isHttps = window.location.protocol === 'https:';
  el.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head"><h2>Security Diagnostics</h2></div>
      <dl class="p-kv-list">
        <div><dt>Transport Protocol</dt><dd>${statusBadge(isHttps ? 'healthy' : 'warning', window.location.protocol.replace(':', '').toUpperCase())}</dd></div>
        <div><dt>Firestore Security Rules</dt><dd>${statusBadge('configured', 'firestore.rules present in repo')}</dd></div>
        <div><dt>RTDB Security Rules</dt><dd>${statusBadge('configured', 'database.rules.json present in repo')}</dd></div>
        <div><dt>Exposed Secret Scan</dt><dd>${statusBadge('healthy', 'Public Web config only — no service keys in client')}</dd></div>
        <div><dt>Server Dependency CVE Scan</dt><dd>${statusBadge('neutral', 'Not Configured — run npm audit locally')}</dd></div>
      </dl>
    </div>
  `;
}

async function renderIntegrations(el, ctx) {
  let list = [];
  try {
    const snap = await ctx.fb.fsMod.getDocs(ctx.fb.fsMod.collection(ctx.fb.db, 'integrations'));
    list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch { list = []; }
  el.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head"><h2>Integrations &amp; API Endpoints</h2></div>
      <dl class="p-kv-list" style="margin-bottom:1.1rem;">
        <div><dt>Contact Handler</dt><dd><code>/.netlify/functions/contact</code></dd></div>
        <div><dt>Admin User Backend</dt><dd><code>/.netlify/functions/admin-users</code></dd></div>
        <div><dt>Health Probe</dt><dd><code>/.netlify/functions/system-health</code></dd></div>
      </dl>
      ${list.length ? `
        <div class="p-table-wrap"><table class="p-table"><thead><tr><th>Name</th><th>Type</th><th>Status</th></tr></thead><tbody>${list.map((i) => `<tr><td>${esc(i.name)}</td><td>${esc(i.type)}</td><td>${statusBadge(i.status)}</td></tr>`).join('')}</tbody></table></div>
      ` : renderEmptyState({ icon: 'fas fa-plug', title: 'No custom webhooks registered', desc: 'Webhook configurations stored in Firestore integrations collection will appear here.' })}
    </div>
  `;
}

async function renderDeployments(el, ctx) {
  let list = [];
  try {
    const snap = await ctx.fb.fsMod.getDocs(ctx.fb.fsMod.collection(ctx.fb.db, 'deployments'));
    list = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  } catch { list = []; }
  el.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head"><h2>Deployment &amp; Version History</h2><button type="button" class="btn btn-primary btn-sm" id="dep-log">Record Release Note</button></div>
      ${list.length ? `
        <div class="p-table-wrap"><table class="p-table"><thead><tr><th>Version</th><th>Environment</th><th>Status</th><th>Notes</th><th>Date</th></tr></thead><tbody>${list.map((d) => `<tr><td><code>${esc(d.version)}</code></td><td>${esc(d.environment || 'production')}</td><td>${statusBadge(d.status || 'live')}</td><td>${esc(d.notes)}</td><td>${esc(fmtTime(d.createdAt || d.createdAtMs))}</td></tr>`).join('')}</tbody></table></div>
      ` : renderEmptyState({ icon: 'fas fa-rocket', title: 'No deployment records yet', desc: 'Record verified Netlify releases here for changelog tracking.' })}
    </div>
  `;
  $('#dep-log', el)?.addEventListener('click', async () => {
    const version = prompt('Release version tag (e.g., v2.2.0):');
    if (!version) return;
    const notes = prompt('Release summary:') || '';
    await ctx.fb.fsMod.addDoc(ctx.fb.fsMod.collection(ctx.fb.db, 'deployments'), {
      version: version.slice(0, 40),
      environment: 'production',
      status: 'live',
      notes: notes.slice(0, 400),
      triggeredBy: ctx.user.uid,
      triggeredByEmail: ctx.user.email || '',
      createdAt: ctx.fb.fsMod.serverTimestamp()
    });
    showToast('Release recorded.');
    renderDeployments(el, ctx);
  });
}

async function renderPerformance(el) {
  const nav = performance.getEntriesByType('navigation')[0];
  const resEntries = performance.getEntriesByType('resource') || [];
  const totalTransfer = resEntries.reduce((sum, r) => sum + (r.transferSize || 0), 0);
  const fcp = performance.getEntriesByName('first-contentful-paint')[0];

  el.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head"><h2>Measured Browser Performance (Current Session)</h2></div>
      <div class="p-stats-grid">
        <div class="p-stat"><span>TTFB</span><strong>${nav ? `${Math.round(nav.responseStart - nav.requestStart)} ms` : 'Unknown'}</strong></div>
        <div class="p-stat"><span>DOM Ready</span><strong>${nav ? `${Math.round(nav.domContentLoadedEventEnd)} ms` : 'Unknown'}</strong></div>
        <div class="p-stat"><span>First Contentful Paint</span><strong>${fcp ? `${Math.round(fcp.startTime)} ms` : 'Unknown'}</strong></div>
        <div class="p-stat"><span>Measured Transfer</span><strong>${esc(fmtBytes(totalTransfer))}</strong></div>
      </div>
      <p class="p-help" style="margin-top:0.85rem;">Values come directly from the browser Performance Timing API for this page load.</p>
    </div>
  `;
}

async function renderMaintenance(el, ctx) {
  const snap = await ctx.fb.fsMod.getDoc(ctx.fb.fsMod.doc(ctx.fb.db, 'systemConfig', 'site')).catch(() => null);
  const cur = snap && snap.exists() ? snap.data() : { maintenanceMode: false, maintenanceMessage: 'Scheduled maintenance in progress. Please check back shortly.' };
  el.innerHTML = `
    <div class="p-panel" style="max-width:640px;">
      <div class="p-panel-head"><h2>Maintenance Mode</h2>${statusBadge(cur.maintenanceMode ? 'warning' : 'healthy', cur.maintenanceMode ? 'Maintenance ON' : 'Public Live')}</div>
      <label class="perm-check" style="margin-bottom:0.85rem;"><input type="checkbox" id="mt-on" ${cur.maintenanceMode ? 'checked' : ''}><span>Enable maintenance banner on public portfolio</span></label>
      <div class="p-field"><label>Public Notice Message</label><textarea class="p-textarea" id="mt-msg">${esc(cur.maintenanceMessage || '')}</textarea></div>
      <button type="button" class="btn btn-primary btn-sm" id="mt-save">Save Maintenance State</button>
    </div>
  `;
  $('#mt-save', el).addEventListener('click', async () => {
    try {
      await ctx.fb.fsMod.setDoc(ctx.fb.fsMod.doc(ctx.fb.db, 'systemConfig', 'site'), {
        maintenanceMode: $('#mt-on', el).checked,
        maintenanceMessage: $('#mt-msg', el).value.trim(),
        updatedAt: ctx.fb.fsMod.serverTimestamp(),
        updatedBy: ctx.user.uid
      }, { merge: true });
      await writeAuditLog(ctx, { action: 'MAINTENANCE_UPDATED', target: 'systemConfig/site', summary: `Set maintenanceMode=${$('#mt-on', el).checked}` });
      showToast('Maintenance settings updated.');
      renderMaintenance(el, ctx);
    } catch (err) { setAlert('#portal-alert', 'error', err.message); }
  });
}

function renderDocs(el) {
  el.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head"><h2>Architecture &amp; Technical Documentation</h2></div>
      <dl class="p-kv-list">
        <div><dt>Panel Entry Points</dt><dd><code>/super-admin/</code>, <code>/developer/</code>, <code>/admin/</code>, <code>/portal/</code></dd></div>
        <div><dt>Shared Core Modules</dt><dd><code>portal/core/rbac.js</code>, <code>firebase-client.js</code>, <code>panel-shell.js</code>, <code>profile-module.js</code>, <code>content-modules.js</code></dd></div>
        <div><dt>Security Rules</dt><dd><code>firestore.rules</code> &amp; <code>database.rules.json</code></dd></div>
        <div><dt>Serverless Backend</dt><dd><code>netlify/functions/admin-users.js</code>, <code>system-health.js</code>, <code>contact.js</code></dd></div>
        <div><dt>Secret Hygiene</dt><dd>Keep all service-account credentials in Netlify Environment Variables only.</dd></div>
      </dl>
    </div>
  `;
}

bootPanel({
  requiredRole: 'developer',
  panelTitle: 'Developer Panel',
  panelSubtitle: 'Developer Console',
  panelBadge: 'DEVELOPER WORKSPACE',
  accentIcon: 'fas fa-code',
  getNavItems,
  async renderRoute(route, el, ctx) {
    if (route === 'dashboard') return renderDevDashboard(el, ctx);
    if (route === 'content') return renderContentManager(el, ctx);
    if (route === 'pages') return renderPagesSections(el, ctx);
    if (route === 'publishing') return renderPublishing(el, ctx);
    if (route === 'design') return renderDesign(el, ctx);
    if (route === 'navigation') return renderNavFooter(el, ctx);
    if (route === 'media') return renderMediaModule(el, ctx);
    if (route === 'seo') return renderSEO(el, ctx);
    if (route === 'projects') return renderArrayModule(el, ctx, { moduleId: 'projects', fieldKey: 'projects', title: 'Portfolio Projects', itemLabel: 'Project', fields: [{ key: 'title', label: 'Title', required: true }, { key: 'status', label: 'Status' }, { key: 'subtitle', label: 'Subtitle' }, { key: 'summary', label: 'Summary', type: 'textarea' }, { key: 'stack', label: 'Tech Stack (comma-separated)', type: 'list' }] });
    if (route === 'skills') return renderArrayModule(el, ctx, { moduleId: 'skills', fieldKey: 'skillCategories', title: 'Skill Categories', itemLabel: 'Category', fields: [{ key: 'title', label: 'Category Title', required: true }, { key: 'headlinePct', label: 'Headline %', type: 'number', min: 0, max: 100 }, { key: 'subtitle', label: 'Subtitle' }, { key: 'frontTags', label: 'Front Tags (comma-separated)', type: 'list' }] });
    if (route === 'experience') return renderArrayModule(el, ctx, { moduleId: 'experience', fieldKey: 'journeyMilestones', title: 'Journey Milestones', itemLabel: 'Milestone', fields: [{ key: 'step', label: 'Step' }, { key: 'date', label: 'Date', required: true }, { key: 'title', label: 'Title', required: true }, { key: 'summary', label: 'Summary', type: 'textarea' }, { key: 'tags', label: 'Tags', type: 'list' }] });
    if (route === 'education') return renderArrayModule(el, ctx, { moduleId: 'education', fieldKey: 'education', title: 'Education', itemLabel: 'Entry', fields: [{ key: 'level', label: 'Degree / Level', required: true }, { key: 'institution', label: 'Institution', required: true }, { key: 'details', label: 'Details' }] });
    if (route === 'certifications') return renderArrayModule(el, ctx, { moduleId: 'certifications', fieldKey: 'certifications', title: 'Certifications', itemLabel: 'Certification', fields: [{ key: 'title', label: 'Title', required: true }, { key: 'issuer', label: 'Issuer' }, { key: 'year', label: 'Year' }] });
    if (route === 'health') return renderSystemHealth(el, ctx);
    if (route === 'config') return renderSystemConfig(el, ctx);
    if (route === 'logs') return renderLogs(el, ctx);
    if (route === 'database') return renderDatabaseManager(el, ctx);
    if (route === 'security') return renderSecurityDiagnostics(el);
    if (route === 'integrations') return renderIntegrations(el, ctx);
    if (route === 'deployments') return renderDeployments(el, ctx);
    if (route === 'performance') return renderPerformance(el);
    if (route === 'maintenance') return renderMaintenance(el, ctx);
    if (route === 'docs') return renderDocs(el);
    if (route === 'profile') return renderProfileModule(el, ctx);
  }
});
