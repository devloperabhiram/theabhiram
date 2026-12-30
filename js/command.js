/* ==========================================================================
   DETERMINISTIC COMMAND PALETTE (Ctrl+K / Cmd+K & Mobile Search Trigger)
   Fast local navigation across sections, skills, engines, projects & demos.
   NOT an AI chatbot, assistant, or conversational interface.
   ========================================================================== */

window.ABPortfolio = window.ABPortfolio || {};

(function (app) {
  function esc(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function buildIndex() {
    const items = [];
    const { nav, skillCategories, journeyMilestones, achievements, projects, services } = app.DATA;

    nav.forEach((n) => {
      items.push({ group: 'Sections', title: n.label, sub: `Jump to #${n.id}`, icon: 'fas fa-compass', href: `#${n.id}` });
    });
    projects.forEach((p) => {
      items.push({ group: 'Projects', title: p.title, sub: `${p.status} · ${p.subtitle}`, icon: p.icon, href: '#projects', projectId: p.id });
    });
    (journeyMilestones || []).forEach((m) => {
      items.push({ group: 'Journey', title: m.title, sub: `${m.date} · ${m.phase}`, icon: m.icon || 'fas fa-route', href: '#journey' });
    });
    (achievements || []).forEach((a) => {
      items.push({ group: 'Recognition', title: a.title, sub: a.desc, icon: a.icon || 'fas fa-award', href: '#achievements' });
    });
    skillCategories.forEach((c) => {
      items.push({ group: 'Skills', title: c.title, sub: c.frontTags.join(', '), icon: c.icon, href: '#skills' });
    });
    services.forEach((s) => {
      items.push({ group: 'Capabilities', title: s.title, sub: 'Services & Consulting', icon: s.icon, href: '#services' });
    });
    items.push({ group: 'Quick Actions', title: 'Download Resume (PDF)', sub: 'Abhiram_Behera_Resume.pdf', icon: 'fas fa-file-arrow-down', action: 'resume' });
    items.push({ group: 'Quick Actions', title: 'Copy Email Address', sub: app.DATA.config.email, icon: 'fas fa-copy', action: 'copy-email' });
    items.push({ group: 'Quick Actions', title: 'Toggle Light / Dark Theme', sub: 'Switch appearance mode', icon: 'fas fa-circle-half-stroke', action: 'theme' });
    return items;
  }

  app.initCommandPalette = function () {
    const modal = document.getElementById('cmd-modal');
    const input = document.getElementById('cmd-input');
    const list = document.getElementById('cmd-list');
    const triggers = document.querySelectorAll('[data-cmd-open]');
    const closeBtn = document.getElementById('cmd-close');
    if (!modal || !input || !list) return;

    const index = buildIndex();
    let filtered = index;
    let activeIdx = 0;
    let lastFocus = null;

    function open() {
      lastFocus = document.activeElement;
      modal.classList.add('open');
      modal.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      input.value = '';
      filtered = index;
      activeIdx = 0;
      render();
      setTimeout(() => input.focus(), 20);
    }

    function close() {
      modal.classList.remove('open');
      modal.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
    }

    function execute(item) {
      if (!item) return;
      close();
      if (item.action === 'resume') {
        const a = document.getElementById('resume-download');
        if (a) a.click();
        return;
      }
      if (item.action === 'copy-email') {
        app.copyText(app.DATA.config.email, 'Email address');
        return;
      }
      if (item.action === 'theme') {
        const t = document.querySelector('[data-theme-toggle]');
        if (t) t.click();
        return;
      }
      if (item.href) {
        const target = document.querySelector(item.href);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      if (item.projectId) {
        setTimeout(() => {
          const card = document.querySelector(`[data-project-id="${item.projectId}"]`);
          if (card) card.click();
        }, 320);
      }
    }

    function render() {
      if (!filtered.length) {
        list.innerHTML = `<div class="cmd-empty">No matching sections, projects, or skills found.</div>`;
        return;
      }
      let lastGroup = '';
      list.innerHTML = filtered.slice(0, 18).map((item, idx) => {
        const groupHeader = item.group !== lastGroup
          ? `<div class="cmd-group-label">${esc(item.group)}</div>`
          : '';
        lastGroup = item.group;
        return `
          ${groupHeader}
          <button type="button" role="option" aria-selected="${idx === activeIdx}"
                  class="cmd-item ${idx === activeIdx ? 'active' : ''}" data-cmd-idx="${idx}">
            <span class="cmd-item-icon" aria-hidden="true"><i class="${item.icon}"></i></span>
            <span class="cmd-item-text">
              <strong>${esc(item.title)}</strong>
              <small>${esc(item.sub)}</small>
            </span>
            <i class="fas fa-corner-down-left cmd-enter" aria-hidden="true"></i>
          </button>
        `;
      }).join('');

      list.querySelectorAll('[data-cmd-idx]').forEach((btn) => {
        btn.addEventListener('click', () => execute(filtered[Number(btn.getAttribute('data-cmd-idx'))]));
        btn.addEventListener('mousemove', () => {
          activeIdx = Number(btn.getAttribute('data-cmd-idx'));
          list.querySelectorAll('.cmd-item').forEach((b, i) => b.classList.toggle('active', i === activeIdx));
        });
      });
    }

    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      filtered = q
        ? index.filter((i) => `${i.title} ${i.sub} ${i.group}`.toLowerCase().includes(q))
        : index;
      activeIdx = 0;
      render();
    });

    input.addEventListener('keydown', (e) => {
      const visibleCount = Math.min(filtered.length, 18);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeIdx = visibleCount ? (activeIdx + 1) % visibleCount : 0;
        render();
        const el = list.querySelector(`[data-cmd-idx="${activeIdx}"]`);
        if (el) el.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        activeIdx = visibleCount ? (activeIdx - 1 + visibleCount) % visibleCount : 0;
        render();
        const el = list.querySelector(`[data-cmd-idx="${activeIdx}"]`);
        if (el) el.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter') {
        e.preventDefault();
        execute(filtered[activeIdx]);
      } else if (e.key === 'Escape') {
        close();
      }
    });

    triggers.forEach((btn) => btn.addEventListener('click', open));
    if (closeBtn) closeBtn.addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (modal.classList.contains('open')) close();
        else open();
      }
    });
  };
})(window.ABPortfolio);
