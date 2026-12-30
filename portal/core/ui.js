/* ==========================================================================
   SHARED UI UTILITIES — Accessible Modals, Toasts, Empty/Error States,
   Secret Redaction & Safe Escaping (zero fake data).
   ========================================================================== */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fmtTime(val) {
  if (!val) return '—';
  let ms = null;
  if (typeof val === 'number') ms = val;
  else if (typeof val === 'string') {
    const p = Date.parse(val);
    ms = Number.isNaN(p) ? null : p;
  } else if (typeof val.toMillis === 'function') ms = val.toMillis();
  else if (typeof val.seconds === 'number') ms = val.seconds * 1000;
  if (!ms) return '—';
  return new Date(ms).toLocaleString();
}

export function fmtBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return 'Unknown';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

/* Automatically redact passwords, tokens & private keys from logs/diagnostics */
const SECRET_KEYS = /pass(word)?|token|secret|apikey|api_key|private.?key|authorization|bearer|credential|cookie|service.?account/i;

export function redactValue(input, depth = 0) {
  if (depth > 5) return '[truncated]';
  if (input === null || input === undefined) return input;
  if (typeof input === 'string') {
    return input
      .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
      .replace(/re_[A-Za-z0-9_]{12,}/g, 're_[REDACTED]')
      .replace(/AIza[0-9A-Za-z_-]{20,}/g, 'AIza[REDACTED]')
      .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[PRIVATE_KEY_REDACTED]');
  }
  if (Array.isArray(input)) return input.slice(0, 50).map((item) => redactValue(item, depth + 1));
  if (typeof input === 'object') {
    const out = {};
    Object.keys(input).slice(0, 50).forEach((k) => {
      out[k] = SECRET_KEYS.test(k) ? '[REDACTED]' : redactValue(input[k], depth + 1);
    });
    return out;
  }
  return input;
}

export function showToast(msg, icon = 'fas fa-circle-check', tone = '') {
  const t = $('#toast');
  if (!t) return;
  t.className = `toast ${tone ? `toast-${tone}` : ''}`;
  t.innerHTML = `<i class="${esc(icon)}" aria-hidden="true"></i><span></span>`;
  t.querySelector('span').textContent = String(msg || '');
  requestAnimationFrame(() => t.classList.add('show'));
  clearTimeout(t._tm);
  t._tm = setTimeout(() => t.classList.remove('show'), 3800);
}

/* Never leak backend, config, SDK, database, or code terms in user alerts */
const INTERNAL_LEAK_RE = /firebase|firestore|rtdb|realtime database|admin.?sdk|vite|netlify|resend|service.?account|env\s+var|environment\s+variable|private.?key|permission.?denied|missing or insufficient|auth\/[a-z-]+|firebase-config|firestore\.rules|database\.rules|stack\s*trace|referenceerror|typeerror|syntaxerror|sql\b|mongo\b|node_modules/i;

export function toPublicError(msg, fallback = 'Something went wrong. Please try again after some time.') {
  const s = String(msg?.message ?? msg ?? '').trim();
  if (!s) return fallback;
  if (/unconfigured|not configured|config|internal/i.test(s) && INTERNAL_LEAK_RE.test(s)) {
    return 'Internal error. Please try again later.';
  }
  if (INTERNAL_LEAK_RE.test(s)) {
    return 'Internal error. Please try again later.';
  }
  return s;
}

export function setAlert(elOrSel, type, msg) {
  const el = typeof elOrSel === 'string' ? $(elOrSel) : elOrSel;
  if (!el) return;
  if (!msg) {
    el.className = 'p-alert';
    el.textContent = '';
    return;
  }
  el.className = `p-alert show ${type}`;
  el.textContent = type === 'error' ? toPublicError(msg) : String(msg);
}

export function renderEmptyState({ icon = 'fas fa-inbox', title = 'No records yet', desc = 'Real records from Firebase will appear here once created.', actionHtml = '' }) {
  return `
    <div class="p-empty">
      <div class="p-empty-icon" aria-hidden="true"><i class="${esc(icon)}"></i></div>
      <h3>${esc(title)}</h3>
      <p>${esc(desc)}</p>
      ${actionHtml ? `<div class="p-empty-actions">${actionHtml}</div>` : ''}
    </div>
  `;
}

export function renderSkeleton(rows = 3) {
  return `<div class="p-skeleton-wrap" aria-busy="true" aria-label="Loading">
    ${Array.from({ length: rows }).map(() => `<div class="p-skeleton-line"></div>`).join('')}
  </div>`;
}

export function statusBadge(status, labelOverride = '') {
  const s = String(status || 'unknown').toLowerCase();
  let tone = 'neutral';
  if (['active', 'healthy', 'published', 'approved', 'online', 'success', 'verified', 'configured'].includes(s)) tone = 'success';
  else if (['pending', 'degraded', 'draft', 'warning', 'expiring', 'not configured', 'unverified'].includes(s)) tone = 'warning';
  else if (['suspended', 'inactive', 'down', 'rejected', 'revoked', 'error', 'failed', 'offline', 'locked'].includes(s)) tone = 'danger';
  const label = labelOverride || (s ? s.replace(/_/g, ' ') : 'Unknown');
  return `<span class="status-badge ${tone}"><span class="status-dot"></span>${esc(label)}</span>`;
}

/* Shared Accessible Modal with Esc handling & focus return */
let lastFocus = null;
export function openModal({ title, html, width = '580px', onMount }) {
  const backdrop = $('#portal-modal');
  const body = $('#portal-modal-body');
  if (!backdrop || !body) return () => {};
  lastFocus = document.activeElement;
  body.style.width = `min(${width}, 100%)`;
  body.innerHTML = `
    <div class="modal-head">
      <h2 id="portal-modal-title">${esc(title)}</h2>
      <button type="button" class="icon-btn" data-modal-close aria-label="Close dialog"><i class="fas fa-xmark" aria-hidden="true"></i></button>
    </div>
    <div class="p-alert" id="modal-alert" role="alert"></div>
    <div class="modal-content" id="modal-content">${html}</div>
  `;
  backdrop.classList.add('open');
  backdrop.setAttribute('aria-hidden', 'false');

  const close = () => {
    backdrop.classList.remove('open');
    backdrop.setAttribute('aria-hidden', 'true');
    document.removeEventListener('keydown', onKey);
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  $('[data-modal-close]', body)?.addEventListener('click', close);
  backdrop.onclick = (e) => { if (e.target === backdrop) close(); };
  if (typeof onMount === 'function') onMount(body, close);
  const firstInput = body.querySelector('input:not([type=hidden]), select, textarea, button.btn-primary');
  if (firstInput) setTimeout(() => firstInput.focus(), 40);
  return close;
}

export function confirmDialog({ title = 'Confirm Action', message, confirmLabel = 'Confirm', danger = false, requireText = '' }) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok) => { if (!settled) { settled = true; resolve(ok); } };
    const close = openModal({
      title,
      width: '440px',
      html: `
        <p style="font-size:0.88rem;color:var(--ink-secondary);line-height:1.55;margin:0 0 1rem;">${esc(message)}</p>
        ${requireText ? `
          <div class="p-field">
            <label for="confirm-type-input">Type <code>${esc(requireText)}</code> to confirm</label>
            <input class="p-input" id="confirm-type-input" autocomplete="off" placeholder="${esc(requireText)}">
          </div>
        ` : ''}
        <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:1.1rem;">
          <button type="button" class="btn btn-secondary btn-sm" id="confirm-cancel">Cancel</button>
          <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'} btn-sm" id="confirm-ok" ${requireText ? 'disabled' : ''}>${esc(confirmLabel)}</button>
        </div>
      `,
      onMount(body, closeFn) {
        const inp = $('#confirm-type-input', body);
        const okBtn = $('#confirm-ok', body);
        if (inp) {
          inp.addEventListener('input', () => {
            okBtn.disabled = inp.value.trim() !== requireText;
          });
        }
        $('#confirm-cancel', body).addEventListener('click', () => { closeFn(); finish(false); });
        okBtn.addEventListener('click', () => { closeFn(); finish(true); });
        $('[data-modal-close]', body)?.addEventListener('click', () => finish(false));
      }
    });
    void close;
  });
}

/* CSV / JSON Export Helpers (formula-injection safe!) */
function csvCell(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function downloadJSON(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadCSV(filename, headers, rows) {
  const lines = [headers.map(csvCell).join(',')];
  rows.forEach((r) => lines.push(r.map(csvCell).join(',')));
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function initTheme(buttonSelectors = []) {
  const saved = localStorage.getItem('ab_theme_v4') || 'light';
  document.documentElement.setAttribute('data-theme', saved);
  const buttons = buttonSelectors.map((s) => (typeof s === 'string' ? $(s) : s)).filter(Boolean);
  const sync = (t) => buttons.forEach((b) => {
    const i = b.querySelector('i');
    if (i) i.className = t === 'light' ? 'fas fa-moon' : 'fas fa-sun';
    b.setAttribute('aria-label', t === 'light' ? 'Switch to dark theme' : 'Switch to light theme');
  });
  sync(saved);
  buttons.forEach((b) => b.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('ab_theme_v4', next);
    sync(next);
  }));
}

export function debounce(fn, ms = 220) {
  let tm;
  return (...args) => { clearTimeout(tm); tm = setTimeout(() => fn(...args), ms); };
}

export function slugify(str) {
  return String(str || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
}
