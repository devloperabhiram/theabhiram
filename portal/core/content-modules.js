/* ==========================================================================
   CANONICAL REUSABLE CONTENT & DATA MODULES
   Single authoritative implementation shared by Developer Panel and
   permission-scoped Admin Panel (zero duplicate CRUD modules!).
   Every button/action is strictly gated by can(profile, moduleId, action).
   ========================================================================== */

import { $, $$, esc, fmtTime, fmtBytes, showToast, setAlert, renderEmptyState, statusBadge, openModal, confirmDialog, downloadCSV, downloadJSON } from './ui.js';
import { writeAuditLog, writeSystemLog } from './firebase-client.js';
import { can } from './rbac.js';

export function getPublicDefaults() {
  const d = (window.ABPortfolio && window.ABPortfolio.DATA) || {};
  return {
    hero: {
      hi: 'Hi, I am',
      firstName: 'Abhiram',
      lastName: 'Behera',
      copy: 'Founder of AYTIN · Bargarh, Odisha · Top 30 Odisha Cohort. Building practical full-stack web applications, modular software systems, database architectures, and workflow automations.',
      locationBadge: 'Bargarh, IN',
      roles: [...(d.heroRoles || [])],
      ctaPrimaryLabel: 'View Projects',
      ctaPrimaryHref: '#projects',
      ctaSecondaryLabel: 'Contact Me',
      ctaSecondaryHref: '#contact'
    },
    about: {
      founderTitle: 'Founder of AYTIN',
      founderDesc: 'Launched in 2026 to deliver modern web engineering, custom software solutions, workflow automation, and practical technology strategy for startups and growing businesses.',
      location: d.config?.location || 'Bargarh, Odisha, India',
      languages: (d.config?.languages || ['English', 'Hindi', 'Odia']).join(', '),
      storyP1: 'I am Abhiram Behera, a developer and technology entrepreneur from Bargarh, Odisha. My work sits at the intersection of structured software engineering, web product development, database systems, and business-minded problem solving.',
      storyP2: 'I began learning programming in 2023 with HTML, CSS, and JavaScript, then expanded into backend engineering, PHP/MySQL, Python, Java, C/C++, relational and real-time data modeling, Firebase Console services, and workflow automation with tools like n8n.'
    },
    education: [
      { id: 'bca', level: 'BCA (Pursuing)', institution: 'Vedic Degree College, Sambalpur', details: 'Bachelor of Computer Applications' },
      { id: 'chse', level: 'Higher Secondary (+2 Science — PCM with IT)', institution: 'Panchayat Higher Secondary School, Bargarh', details: 'CHSE Odisha' }
    ],
    contact: {
      email: d.config?.email || 'devloperabhiram@gmail.com',
      phone: d.config?.phone || '+91 6372545510',
      location: d.config?.location || 'Bargarh, Odisha, India',
      footerQuote: '"Building the future, one line of code at a time."'
    },
    navigation: structuredClone(d.nav || []),
    socials: structuredClone(d.config?.socials || []),
    skillCategories: structuredClone(d.skillCategories || []),
    projects: structuredClone(d.projects || []),
    journeyMilestones: structuredClone(d.journeyMilestones || []),
    services: structuredClone(d.services || []),
    achievements: structuredClone(d.achievements || []),
    certifications: [],
    pages: [
      { id: 'home', title: 'Abhiram Behera — Portfolio', slug: '/', visible: true, description: 'Main public engineering portfolio.' }
    ],
    sections: [
      { id: 'hero', label: 'Hero', visible: true, order: 1 },
      { id: 'about', label: 'About', visible: true, order: 2 },
      { id: 'journey', label: 'Journey', visible: true, order: 3 },
      { id: 'skills', label: 'Skills', visible: true, order: 4 },
      { id: 'projects', label: 'Projects', visible: true, order: 5 },
      { id: 'services', label: 'Services', visible: true, order: 6 },
      { id: 'achievements', label: 'Recognition', visible: true, order: 7 },
      { id: 'contact', label: 'Contact', visible: true, order: 8 }
    ],
    design: {
      defaultTheme: 'light',
      accent: '#0E76B4',
      accentBright: '#55D6FF',
      radiusCard: '20px',
      glassBlur: '16px',
      animationsEnabled: true
    },
    seo: {
      title: 'Abhiram Behera | Founder of AYTIN · Software Developer & Technology Entrepreneur',
      description: 'Official engineering portfolio of Abhiram Behera — Founder of AYTIN, Developer & Technology Entrepreneur from Bargarh, Odisha.',
      canonical: 'https://abhirambehera.netlify.app/',
      ogImage: 'https://abhirambehera.netlify.app/assets/profile.jpg',
      robots: 'index, follow'
    }
  };
}

export async function loadWorkingSiteContent(ctx, preferDraft = true) {
  const { db, fsMod } = ctx.fb;
  const pubSnap = await fsMod.getDoc(fsMod.doc(db, 'siteContent', 'public')).catch(() => null);
  const draftSnap = preferDraft ? await fsMod.getDoc(fsMod.doc(db, 'siteContent', 'draft')).catch(() => null) : null;
  const base = getPublicDefaults();
  const pub = pubSnap && pubSnap.exists() ? pubSnap.data() : null;
  const draft = draftSnap && draftSnap.exists() ? draftSnap.data() : null;
  const source = (preferDraft && draft) ? { ...base, ...draft } : (pub ? { ...base, ...pub } : base);
  return { content: source, hasPublished: Boolean(pub), hasDraft: Boolean(draft), publishedMeta: pub, draftMeta: draft };
}

export async function saveDraft(ctx, data, sectionLabel) {
  const { db, fsMod } = ctx.fb;
  await fsMod.setDoc(fsMod.doc(db, 'siteContent', 'draft'), {
    ...data,
    status: 'draft',
    published: false,
    updatedAt: fsMod.serverTimestamp(),
    updatedAtMs: Date.now(),
    updatedBy: ctx.user.uid,
    updatedByEmail: ctx.user.email || ''
  });
  await writeAuditLog(ctx, { action: 'DRAFT_SAVED', target: `siteContent/draft (${sectionLabel})`, summary: `Saved draft changes for ${sectionLabel}` });
}

export async function publishLive(ctx, data, sectionLabel = 'all', note = '') {
  const { db, rtdb, fsMod, dbMod } = ctx.fb;
  const curPub = await fsMod.getDoc(fsMod.doc(db, 'siteContent', 'public')).catch(() => null);
  const nextVer = (curPub && curPub.exists() ? Number(curPub.data().version) || 0 : 0) + 1;

  const payload = {
    ...data,
    status: 'published',
    published: true,
    version: nextVer,
    note: String(note || '').slice(0, 400),
    updatedAt: fsMod.serverTimestamp(),
    updatedAtMs: Date.now(),
    updatedBy: ctx.user.uid,
    updatedByEmail: ctx.user.email || ''
  };
  await fsMod.setDoc(fsMod.doc(db, 'siteContent', 'public'), payload);
  await fsMod.addDoc(fsMod.collection(db, 'siteContentVersions'), {
    version: nextVer,
    snapshot: data,
    note: String(note || `Published ${sectionLabel}`).slice(0, 400),
    publishedBy: ctx.user.uid,
    publishedByEmail: ctx.user.email || '',
    publishedAt: fsMod.serverTimestamp(),
    createdAtMs: Date.now()
  });
  if (rtdb) {
    await dbMod.set(dbMod.ref(rtdb, 'liveSync/contentVersion'), {
      version: nextVer, updatedAt: Date.now(), updatedBy: ctx.user.email || ctx.user.uid, section: sectionLabel
    }).catch(() => {});
  }
  await writeAuditLog(ctx, { action: 'CONTENT_PUBLISHED', target: `siteContent/public v${nextVer}`, summary: `Published v${nextVer} (${sectionLabel}) to live website` });
  return nextVer;
}

/* ---- Generic Collection CRUD (projects/skills/experience/education/certifications) ---- */
export async function renderArrayModule(container, ctx, { moduleId, fieldKey, title, itemLabel, fields }) {
  const canEdit = can(ctx.profile, moduleId, 'edit');
  const canCreate = can(ctx.profile, moduleId, 'create');
  const canDelete = can(ctx.profile, moduleId, 'delete');
  const canPublish = can(ctx.profile, moduleId, 'publish');
  const canExport = can(ctx.profile, moduleId, 'export');

  const { content, hasDraft } = await loadWorkingSiteContent(ctx, true);
  const items = Array.isArray(content[fieldKey]) ? content[fieldKey] : [];

  container.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head">
        <div>
          <h2>${esc(title)} ${hasDraft ? statusBadge('draft', 'Draft Active') : statusBadge('published', 'Live Synced')}</h2>
          <p class="p-help" style="margin:0.2rem 0 0;">${canEdit || canCreate ? 'Save Draft to stage safely, or Publish Live when permitted.' : 'Read-only view based on your assigned permissions.'}</p>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:0.45rem;">
          ${canExport ? `<button type="button" class="btn btn-secondary btn-sm" id="arr-export"><i class="fas fa-download"></i> Export JSON</button>` : ''}
          ${canCreate ? `<button type="button" class="btn btn-secondary btn-sm" id="arr-add"><i class="fas fa-plus"></i> Add ${esc(itemLabel)}</button>` : ''}
          ${canPublish ? `<button type="button" class="btn btn-primary btn-sm" id="arr-publish"><i class="fas fa-cloud-arrow-up"></i> Publish Live</button>` : ''}
        </div>
      </div>

      ${items.length ? `
        <div class="p-table-wrap">
          <table class="p-table">
            <thead>
              <tr>
                ${fields.slice(0, 3).map((f) => `<th>${esc(f.label)}</th>`).join('')}
                ${(canEdit || canDelete) ? '<th>Actions</th>' : ''}
              </tr>
            </thead>
            <tbody>
              ${items.map((it, idx) => `
                <tr>
                  ${fields.slice(0, 3).map((f) => `<td>${esc(Array.isArray(it[f.key]) ? it[f.key].join(', ') : (it[f.key] ?? '—'))}</td>`).join('')}
                  ${(canEdit || canDelete) ? `
                    <td style="white-space:nowrap;">
                      ${canEdit ? `<button type="button" class="btn btn-secondary btn-sm" data-arr-edit="${idx}">Edit</button>` : ''}
                      ${canDelete ? `<button type="button" class="btn btn-ghost btn-sm" style="color:var(--status-danger);" data-arr-del="${idx}" aria-label="Delete"><i class="fas fa-trash"></i></button>` : ''}
                    </td>
                  ` : ''}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : renderEmptyState({ icon: 'fas fa-folder-open', title: `No ${title.toLowerCase()} yet`, desc: canCreate ? `Click "Add ${itemLabel}" to create your first real entry.` : 'No records are stored yet.' })}
    </div>
  `;

  const openEditor = (idx) => {
    const existing = idx !== null ? items[idx] : {};
    openModal({
      title: idx !== null ? `Edit ${itemLabel}` : `Add ${itemLabel}`,
      html: `
        <form id="arr-form">
          ${fields.map((f) => {
            const val = Array.isArray(existing[f.key]) ? existing[f.key].join(', ') : (existing[f.key] ?? '');
            if (f.type === 'textarea') return `<div class="p-field"><label>${esc(f.label)}${f.required ? ' *' : ''}</label><textarea class="p-textarea" name="${f.key}" ${f.required ? 'required' : ''}>${esc(val)}</textarea></div>`;
            if (f.type === 'number') return `<div class="p-field"><label>${esc(f.label)}</label><input class="p-input" type="number" name="${f.key}" min="${f.min ?? 0}" max="${f.max ?? 100}" value="${esc(val || 0)}"></div>`;
            return `<div class="p-field"><label>${esc(f.label)}${f.required ? ' *' : ''}</label><input class="p-input" name="${f.key}" ${f.required ? 'required' : ''} placeholder="${esc(f.placeholder || '')}" value="${esc(val)}"></div>`;
          }).join('')}
          <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:1rem;">
            <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Cancel</button>
            <button type="submit" class="btn btn-primary btn-sm">Save to Draft</button>
          </div>
        </form>
      `,
      onMount(body, close) {
        $('#arr-form', body).addEventListener('submit', async (e) => {
          e.preventDefault();
          const entry = { ...existing };
          fields.forEach((f) => {
            const raw = body.querySelector(`[name="${f.key}"]`).value;
            if (f.type === 'list') entry[f.key] = raw.split(',').map((s) => s.trim()).filter(Boolean);
            else if (f.type === 'number') entry[f.key] = Math.max(f.min ?? 0, Math.min(f.max ?? 100, Number(raw) || 0));
            else entry[f.key] = raw.trim();
          });
          if (!entry.id) entry.id = `${fieldKey}_${Date.now()}`;
          const next = [...items];
          if (idx !== null) next[idx] = entry; else next.push(entry);
          try {
            await saveDraft(ctx, { ...content, [fieldKey]: next }, fieldKey);
            showToast(`${itemLabel} saved to draft.`);
            close();
            renderArrayModule(container, ctx, { moduleId, fieldKey, title, itemLabel, fields });
          } catch (err) { setAlert($('#modal-alert', body), 'error', err.message); }
        });
      }
    });
  };

  $('#arr-export', container)?.addEventListener('click', () => {
    downloadJSON(`${fieldKey}-${Date.now()}.json`, items);
    writeAuditLog(ctx, { action: 'DATA_EXPORTED', target: fieldKey, summary: `Exported ${items.length} ${fieldKey} records as JSON` });
  });
  $('#arr-add', container)?.addEventListener('click', () => openEditor(null));
  $$('[data-arr-edit]', container).forEach((b) => b.addEventListener('click', () => openEditor(Number(b.getAttribute('data-arr-edit')))));
  $$('[data-arr-del]', container).forEach((b) => b.addEventListener('click', async () => {
    const idx = Number(b.getAttribute('data-arr-del'));
    const ok = await confirmDialog({ title: `Remove ${itemLabel}`, message: 'Remove this record from the draft? Publish to apply on the live website.', confirmLabel: 'Remove', danger: true });
    if (!ok) return;
    try {
      const next = items.filter((_, i) => i !== idx);
      await saveDraft(ctx, { ...content, [fieldKey]: next }, fieldKey);
      showToast(`${itemLabel} removed from draft.`);
      renderArrayModule(container, ctx, { moduleId, fieldKey, title, itemLabel, fields });
    } catch (err) { setAlert('#portal-alert', 'error', err.message); }
  }));
  $('#arr-publish', container)?.addEventListener('click', async () => {
    try {
      const v = await publishLive(ctx, content, fieldKey, `Published ${title}`);
      showToast(`Published v${v} live!`);
      renderArrayModule(container, ctx, { moduleId, fieldKey, title, itemLabel, fields });
    } catch (err) { setAlert('#portal-alert', 'error', err.message); }
  });
}

/* ---- Contact Inquiries Module (real Firestore records) ---- */
export async function renderInquiriesModule(container, ctx) {
  const { db, fsMod } = ctx.fb;
  const canEdit = can(ctx.profile, 'contact_inquiries', 'edit');
  const canDelete = can(ctx.profile, 'contact_inquiries', 'delete');
  const canExport = can(ctx.profile, 'contact_inquiries', 'export');

  let rows = [];
  try {
    const snap = await fsMod.getDocs(fsMod.collection(db, 'contactInquiries'));
    rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  } catch (err) {
    container.innerHTML = renderEmptyState({ icon: 'fas fa-lock', title: 'Could not load inquiries', desc: err.message });
    return;
  }

  container.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head">
        <h2>Contact Inquiries (${rows.length})</h2>
        ${canExport && rows.length ? `<button type="button" class="btn btn-secondary btn-sm" id="inq-csv"><i class="fas fa-download"></i> Export CSV</button>` : ''}
      </div>
      ${rows.length ? `
        <div class="p-table-wrap">
          <table class="p-table">
            <thead><tr><th>Sender</th><th>Topic</th><th>Message</th><th>Status</th><th>Received</th>${(canEdit || canDelete) ? '<th>Actions</th>' : ''}</tr></thead>
            <tbody>
              ${rows.map((r) => `
                <tr>
                  <td><strong>${esc(r.name)}</strong><div style="font-size:0.74rem;color:var(--ink-tertiary);">${esc(r.email)}</div></td>
                  <td>${esc(r.topic || 'General')}</td>
                  <td style="max-width:280px;font-size:0.8rem;">${esc(r.message)}</td>
                  <td>${statusBadge(r.status || 'new')}</td>
                  <td style="font-family:var(--font-mono);font-size:0.74rem;white-space:nowrap;">${esc(fmtTime(r.createdAtMs || r.createdAt))}</td>
                  ${(canEdit || canDelete) ? `
                    <td style="white-space:nowrap;">
                      ${canEdit ? `<button type="button" class="btn btn-secondary btn-sm" data-inq-resolve="${esc(r.id)}">${r.status === 'resolved' ? 'Reopen' : 'Resolve'}</button>` : ''}
                      ${canDelete ? `<button type="button" class="btn btn-ghost btn-sm" style="color:var(--status-danger);" data-inq-del="${esc(r.id)}"><i class="fas fa-trash"></i></button>` : ''}
                    </td>
                  ` : ''}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : renderEmptyState({ icon: 'fas fa-inbox', title: 'No contact inquiries yet', desc: 'Submissions saved via netlify/functions/contact.js (when Firebase Admin SDK is configured) appear here.' })}
    </div>
  `;

  $('#inq-csv', container)?.addEventListener('click', () => {
    downloadCSV(`inquiries-${Date.now()}.csv`, ['Name', 'Email', 'Topic', 'Message', 'Status', 'Received'],
      rows.map((r) => [r.name, r.email, r.topic, r.message, r.status, fmtTime(r.createdAtMs || r.createdAt)]));
  });
  $$('[data-inq-resolve]', container).forEach((b) => b.addEventListener('click', async () => {
    const id = b.getAttribute('data-inq-resolve');
    const cur = rows.find((x) => x.id === id);
    const nextStatus = cur?.status === 'resolved' ? 'new' : 'resolved';
    await fsMod.updateDoc(fsMod.doc(db, 'contactInquiries', id), { status: nextStatus, updatedAt: fsMod.serverTimestamp() });
    showToast(`Marked inquiry ${nextStatus}.`);
    renderInquiriesModule(container, ctx);
  }));
  $$('[data-inq-del]', container).forEach((b) => b.addEventListener('click', async () => {
    const id = b.getAttribute('data-inq-del');
    if (!(await confirmDialog({ title: 'Delete Inquiry', message: 'Permanently delete this contact inquiry?', confirmLabel: 'Delete', danger: true }))) return;
    await fsMod.deleteDoc(fsMod.doc(db, 'contactInquiries', id));
    await writeAuditLog(ctx, { action: 'INQUIRY_DELETED', target: id, summary: 'Deleted contact inquiry' });
    showToast('Inquiry deleted.');
    renderInquiriesModule(container, ctx);
  }));
}

/* ---- Media & Asset Manager (real Firebase Storage, honest empty state) ---- */
export async function renderMediaModule(container, ctx) {
  const { db, fsMod, storage, stMod } = ctx.fb;
  const canCreate = can(ctx.profile, 'media', 'create');
  const canDelete = can(ctx.profile, 'media', 'delete');

  let assets = [];
  try {
    const snap = await fsMod.getDocs(fsMod.collection(db, 'mediaAssets'));
    assets = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  } catch { assets = []; }

  container.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head">
        <div>
          <h2>Media &amp; Asset Manager</h2>
          <p class="p-help" style="margin:0.15rem 0 0;">Storage status: ${storage ? statusBadge('configured', 'Firebase Storage Ready') : statusBadge('not configured', 'Storage Not Configured')}</p>
        </div>
        ${canCreate && storage ? `<button type="button" class="btn btn-primary btn-sm" id="med-upload-btn"><i class="fas fa-upload"></i> Upload File</button>` : ''}
      </div>

      ${assets.length ? `
        <div class="media-grid">
          ${assets.map((a) => `
            <article class="media-card">
              <div class="media-thumb">
                ${/^image\//.test(a.contentType || '') ? `<img src="${esc(a.url)}" alt="${esc(a.alt || a.name)}">` : `<i class="fas fa-file" style="font-size:2rem;color:var(--accent);"></i>`}
              </div>
              <div class="media-meta">
                <strong title="${esc(a.name)}">${esc(a.name)}</strong>
                <span>${esc(a.contentType || 'file')} · ${esc(fmtBytes(a.size))}</span>
                <span style="font-size:0.72rem;color:var(--ink-tertiary);">Alt: ${esc(a.alt || '—')}</span>
                <div style="display:flex;gap:0.35rem;margin-top:0.5rem;">
                  <a href="${esc(a.url)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">Open</a>
                  ${canDelete ? `<button type="button" class="btn btn-ghost btn-sm" style="color:var(--status-danger);" data-med-del="${esc(a.id)}"><i class="fas fa-trash"></i></button>` : ''}
                </div>
              </div>
            </article>
          `).join('')}
        </div>
      ` : renderEmptyState({ icon: 'fas fa-images', title: 'No uploaded assets yet', desc: storage ? 'Upload real images or PDFs to Firebase Storage.' : 'Enable Firebase Storage and configure storageBucket in js/firebase-config.js to upload media.' })}
    </div>
  `;

  $('#med-upload-btn', container)?.addEventListener('click', () => {
    openModal({
      title: 'Upload Media Asset',
      html: `
        <form id="med-form">
          <div class="p-field"><label>File (PNG, JPEG, WebP, SVG, PDF · max 8 MB) *</label><input class="p-input" type="file" id="med-file" accept="image/png,image/jpeg,image/webp,application/pdf" required></div>
          <div class="p-field"><label>Alt Text / Description</label><input class="p-input" id="med-alt" placeholder="Describe the asset for accessibility"></div>
          <div class="p-field"><label>Usage Note</label><input class="p-input" id="med-usage" placeholder="e.g., Hero, Project Card, Resume"></div>
          <div style="display:flex;justify-content:flex-end;gap:0.5rem;">
            <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Cancel</button>
            <button type="submit" class="btn btn-primary btn-sm" id="med-go">Upload</button>
          </div>
        </form>
      `,
      onMount(body, close) {
        $('#med-form', body).addEventListener('submit', async (e) => {
          e.preventDefault();
          const btn = $('#med-go', body);
          btn.disabled = true;
          try {
            const file = $('#med-file', body).files?.[0];
            if (!file) throw new Error('Select a file first.');
            if (file.size > 8 * 1024 * 1024) throw new Error('File exceeds 8 MB limit.');
            const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
            const path = `media/${Date.now()}_${safeName}`;
            const fileRef = stMod.ref(storage, path);
            await stMod.uploadBytes(fileRef, file, { contentType: file.type });
            const url = await stMod.getDownloadURL(fileRef);
            await fsMod.addDoc(fsMod.collection(db, 'mediaAssets'), {
              name: file.name,
              storagePath: path,
              url,
              size: file.size,
              contentType: file.type,
              alt: $('#med-alt', body).value.trim(),
              usage: $('#med-usage', body).value.trim(),
              uploadedBy: ctx.user.uid,
              uploadedByEmail: ctx.user.email || '',
              createdAt: fsMod.serverTimestamp()
            });
            await writeAuditLog(ctx, { action: 'MEDIA_UPLOADED', target: file.name, summary: `Uploaded ${file.name} (${fmtBytes(file.size)})` });
            showToast('Asset uploaded.');
            close();
            renderMediaModule(container, ctx);
          } catch (err) {
            await writeSystemLog(ctx, { level: 'error', source: 'media', message: err.message });
            setAlert($('#modal-alert', body), 'error', err.message);
          } finally { btn.disabled = false; }
        });
      }
    });
  });

  $$('[data-med-del]', container).forEach((b) => b.addEventListener('click', async () => {
    const id = b.getAttribute('data-med-del');
    const item = assets.find((a) => a.id === id);
    if (!item || !(await confirmDialog({ title: 'Delete Media Asset', message: `Delete "${item.name}" from Storage and records?`, confirmLabel: 'Delete', danger: true }))) return;
    try {
      if (storage && (item.storagePath || item.path)) await stMod.deleteObject(stMod.ref(storage, item.storagePath || item.path)).catch(() => {});
      await fsMod.deleteDoc(fsMod.doc(db, 'mediaAssets', id));
      await writeAuditLog(ctx, { action: 'MEDIA_DELETED', target: item.name, summary: `Deleted media asset ${item.name}` });
      showToast('Asset deleted.');
      renderMediaModule(container, ctx);
    } catch (err) { setAlert('#portal-alert', 'error', err.message); }
  }));
}

/* ---- Notifications Module (real Firestore records + read/unread) ---- */
export async function renderNotificationsModule(container, ctx) {
  const { db, fsMod } = ctx.fb;
  const canManage = ctx.profile.role === 'super_admin' || can(ctx.profile, 'notifications', 'manage');
  let list = [];
  try {
    const snap = await fsMod.getDocs(fsMod.collection(db, 'notifications'));
    list = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  } catch { list = []; }

  container.innerHTML = `
    <div class="p-panel">
      <div class="p-panel-head">
        <h2>Notifications (${list.filter((n) => !n.read).length} unread)</h2>
        ${canManage ? `<button type="button" class="btn btn-primary btn-sm" id="ntf-new"><i class="fas fa-bullhorn"></i> Send Announcement</button>` : ''}
      </div>
      ${list.length ? `
        <div class="p-list">
          ${list.map((n) => `
            <div class="p-list-item ${n.read ? '' : 'unread'}">
              <div>
                <strong>${esc(n.title)}</strong> ${statusBadge(n.severity || 'info', n.audience || 'all')}
                <p style="font-size:0.83rem;color:var(--ink-secondary);margin:0.25rem 0 0;">${esc(n.message)}</p>
                <span style="font-size:0.72rem;font-family:var(--font-mono);color:var(--ink-tertiary);">${esc(fmtTime(n.createdAtMs || n.createdAt))}</span>
              </div>
              <div style="display:flex;gap:0.35rem;">
                ${!n.read ? `<button type="button" class="btn btn-secondary btn-sm" data-ntf-read="${esc(n.id)}">Mark Read</button>` : ''}
              </div>
            </div>
          `).join('')}
        </div>
      ` : renderEmptyState({ icon: 'fas fa-bell', title: 'No notifications', desc: 'Real system alerts, invitations, approvals, and announcements appear here.' })}
    </div>
  `;

  $('#ntf-new', container)?.addEventListener('click', () => {
    openModal({
      title: 'Send Announcement',
      html: `
        <form id="ntf-form">
          <div class="p-field"><label>Title *</label><input class="p-input" id="nf-t" required maxlength="120"></div>
          <div class="p-field"><label>Audience</label><select class="p-select" id="nf-a"><option value="all">All Panel Users</option><option value="admin">Admins Only</option><option value="developer">Developers Only</option></select></div>
          <div class="p-field"><label>Severity</label><select class="p-select" id="nf-s"><option value="info">Info</option><option value="warning">Warning</option><option value="critical">Critical</option></select></div>
          <div class="p-field"><label>Message *</label><textarea class="p-textarea" id="nf-m" required maxlength="600"></textarea></div>
          <div style="display:flex;justify-content:flex-end;gap:0.5rem;">
            <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Cancel</button>
            <button type="submit" class="btn btn-primary btn-sm">Send</button>
          </div>
        </form>
      `,
      onMount(body, close) {
        $('#ntf-form', body).addEventListener('submit', async (e) => {
          e.preventDefault();
          await fsMod.addDoc(fsMod.collection(db, 'notifications'), {
            title: $('#nf-t', body).value.trim(),
            audience: $('#nf-a', body).value,
            severity: $('#nf-s', body).value,
            message: $('#nf-m', body).value.trim(),
            read: false,
            createdBy: ctx.user.uid,
            createdAt: fsMod.serverTimestamp(),
            createdAtMs: Date.now()
          });
          showToast('Notification published.');
          close();
          renderNotificationsModule(container, ctx);
        });
      }
    });
  });

  $$('[data-ntf-read]', container).forEach((b) => b.addEventListener('click', async () => {
    const id = b.getAttribute('data-ntf-read');
    await fsMod.updateDoc(fsMod.doc(db, 'notifications', id), { read: true, readAt: fsMod.serverTimestamp(), readBy: ctx.user.uid });
    renderNotificationsModule(container, ctx);
  }));
}
