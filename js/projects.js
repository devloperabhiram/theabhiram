/* ==========================================================================
   PROJECTS & CASE STUDIES — Verified Builds, Category Filters, Live Search
   & Accessible Case Study Modal with Previous / Next Navigation
   ========================================================================== */

window.ABPortfolio = window.ABPortfolio || {};

(function (app) {
  app.initProjects = function () {
    const filterBar = document.getElementById('project-filters');
    const searchInput = document.getElementById('project-search');
    const grid = document.getElementById('projects-grid');
    const modal = document.getElementById('case-study-modal');
    const modalBody = document.getElementById('case-study-body');
    if (!filterBar || !grid || !app.DATA.projects) return;

    const projects = app.DATA.projects;
    let activeFilter = 'all';
    let query = '';
    let activeProjectIdx = -1;
    let lastFocused = null;

    function renderFilters() {
      filterBar.innerHTML = app.DATA.projectFilters.map((f) => `
        <button type="button" class="filter-pill ${f.id === activeFilter ? 'active' : ''}" data-filter="${f.id}">
          ${f.label}
        </button>
      `).join('');

      filterBar.querySelectorAll('[data-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeFilter = btn.getAttribute('data-filter');
          renderFilters();
          applyFilter();
        });
      });
    }

    function renderCards() {
      grid.innerHTML = projects.map((p, idx) => `
        <button type="button" class="project-card glass-panel glass-panel-hover spotlight"
                data-project-id="${p.id}" data-project-idx="${idx}"
                data-cats="${p.categories.join(' ')}"
                data-search="${(`${p.title} ${p.subtitle} ${p.summary} ${p.stack.join(' ')}`).toLowerCase()}">
          <div class="project-visual" style="background:${p.accent};">
            <div class="proj-icon-lg" style="color:${p.iconColor};" aria-hidden="true">
              <i class="${p.icon}"></i>
            </div>
            <span class="status-badge ${p.statusTone}"><span class="status-dot"></span>${p.status}</span>
          </div>
          <div class="project-body">
            <span class="project-subtitle">${p.source} · ${p.subtitle}</span>
            <h3>${p.title}</h3>
            <p>${p.summary}</p>
            <div class="project-stack">
              ${p.stack.slice(0, 4).map((t) => `<span class="pill pill-mono">${t}</span>`).join('')}
            </div>
            <div class="project-foot">
              <span>Inspect Case Study</span>
              <i class="fas fa-arrow-right" aria-hidden="true"></i>
            </div>
          </div>
        </button>
      `).join('') + `<div class="project-empty" id="project-empty" style="display:none;">No projects match your current filter or search.</div>`;

      grid.querySelectorAll('[data-project-id]').forEach((card) => {
        card.addEventListener('click', () => {
          const idx = Number(card.getAttribute('data-project-idx'));
          openModal(idx, card);
        });
      });
    }

    function applyFilter() {
      let shown = 0;
      const q = query.trim().toLowerCase();
      grid.querySelectorAll('[data-project-id]').forEach((card) => {
        const cats = card.getAttribute('data-cats').split(' ');
        const hay = card.getAttribute('data-search') || '';
        const matchCat = activeFilter === 'all' || cats.includes(activeFilter);
        const matchQ = !q || hay.includes(q);
        const show = matchCat && matchQ;
        card.classList.toggle('is-hidden', !show);
        if (show) shown++;
      });
      const empty = grid.querySelector('#project-empty');
      if (empty) empty.style.display = shown === 0 ? 'block' : 'none';
    }

    function openModal(idx, triggerEl) {
      if (!modal || !modalBody) return;
      if (triggerEl) lastFocused = triggerEl;
      activeProjectIdx = (idx + projects.length) % projects.length;
      const proj = projects[activeProjectIdx];

      const linksHTML = proj.links && proj.links.length
        ? `<div style="display:flex;flex-wrap:wrap;gap:0.55rem;margin-top:1.1rem;">
            ${proj.links.map((l) => `<a href="${l.href}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm"><i class="fas fa-arrow-up-right-from-square" aria-hidden="true"></i>${l.label}</a>`).join('')}
           </div>`
        : ``;

      modalBody.innerHTML = `
        <div class="modal-head">
          <div>
            <div style="display:flex;flex-wrap:wrap;gap:0.45rem;align-items:center;margin-bottom:0.35rem;">
              <span class="status-badge ${proj.statusTone}"><span class="status-dot"></span>${proj.status}</span>
              <span class="pill pill-mono">${proj.source}</span>
              <span class="pill pill-mono">${activeProjectIdx + 1} / ${projects.length}</span>
            </div>
            <h2 id="case-study-title" style="font-size:var(--text-2xl);letter-spacing:-0.025em;margin:0;">${proj.title}</h2>
            <p style="color:var(--accent);font-family:var(--font-mono);font-size:0.75rem;margin:0.18rem 0 0;">${proj.subtitle}</p>
          </div>
          <button type="button" class="icon-btn" id="case-study-inner-close" aria-label="Close case study modal">
            <i class="fas fa-xmark" aria-hidden="true"></i>
          </button>
        </div>

        <p style="color:var(--ink-secondary);line-height:1.65;font-size:0.93rem;margin:0;">${proj.summary}</p>
        <div class="modal-section-title">Problem / Purpose</div>
        <p style="color:var(--ink-secondary);font-size:0.89rem;margin:0;">${proj.problem}</p>
        <div class="modal-section-title">Role</div>
        <p style="color:var(--ink-primary);font-weight:600;font-size:0.89rem;margin:0;">${proj.role}</p>

        <div class="modal-grid">
          <div class="modal-info-box"><span>Frontend</span><strong>${proj.architecture.frontend}</strong></div>
          <div class="modal-info-box"><span>Backend</span><strong>${proj.architecture.backend}</strong></div>
          <div class="modal-info-box"><span>Database / State</span><strong>${proj.architecture.database}</strong></div>
        </div>

        <div class="modal-section-title">Key Capabilities</div>
        <ul class="modal-list">${proj.features.map((f) => `<li>${f}</li>`).join('')}</ul>

        <div class="modal-section-title">Technologies</div>
        <div style="display:flex;flex-wrap:wrap;gap:0.35rem;">${proj.stack.map((t) => `<span class="pill pill-mono">${t}</span>`).join('')}</div>

        <div class="modal-section-title">Technical Learning</div>
        <p style="color:var(--ink-secondary);font-size:0.87rem;margin:0;">${proj.learnings}</p>

        ${linksHTML}

        <div class="modal-nav-foot">
          <button type="button" class="btn btn-secondary btn-sm" id="modal-prev"><i class="fas fa-arrow-left" aria-hidden="true"></i> Previous</button>
          <span style="font-family:var(--font-mono);font-size:0.68rem;color:var(--ink-tertiary);">Use ← / → or Esc</span>
          <button type="button" class="btn btn-secondary btn-sm" id="modal-next">Next <i class="fas fa-arrow-right" aria-hidden="true"></i></button>
        </div>
      `;

      modal.classList.add('open');
      modal.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';

      const innerClose = modalBody.querySelector('#case-study-inner-close');
      if (innerClose) { innerClose.addEventListener('click', closeModal); innerClose.focus(); }
      const prevBtn = modalBody.querySelector('#modal-prev');
      const nextBtn = modalBody.querySelector('#modal-next');
      if (prevBtn) prevBtn.addEventListener('click', () => openModal(activeProjectIdx - 1));
      if (nextBtn) nextBtn.addEventListener('click', () => openModal(activeProjectIdx + 1));
    }

    function closeModal() {
      if (!modal) return;
      modal.classList.remove('open');
      modal.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
    }

    if (searchInput) {
      searchInput.addEventListener('input', () => {
        query = searchInput.value;
        applyFilter();
      });
    }
    if (modal) {
      modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
    }
    document.addEventListener('keydown', (e) => {
      if (!modal || !modal.classList.contains('open')) return;
      if (e.key === 'Escape') closeModal();
      else if (e.key === 'ArrowLeft') openModal(activeProjectIdx - 1);
      else if (e.key === 'ArrowRight') openModal(activeProjectIdx + 1);
    });

    renderFilters();
    renderCards();
  };
})(window.ABPortfolio);
