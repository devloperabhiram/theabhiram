/* ==========================================================================
   APP BOOTSTRAP — Hydrates shared UI from centralized DATA & boots modules
   ========================================================================== */

(function (app) {
  function hydrateStaticSections() {
    const { config, nav, heroTechPreview, services, achievements } = app.DATA;

    // Desktop & Mobile Navigation
    const navList = document.getElementById('nav-links');
    const mobileNavList = document.getElementById('mobile-nav-list');
    if (navList) {
      navList.innerHTML = nav.map((item, idx) =>
        `<li><a href="#${item.id}" class="${idx === 0 ? 'active' : ''}">${item.label}</a></li>`
      ).join('');
    }
    if (mobileNavList) {
      mobileNavList.innerHTML = nav.map((item, idx) =>
        `<li><a href="#${item.id}" class="${idx === 0 ? 'active' : ''}"><span>${item.label}</span><i class="fas fa-arrow-right" style="font-size:0.72rem;opacity:0.45;" aria-hidden="true"></i></a></li>`
      ).join('');
    }

    // Hero Socials
    const heroSocials = document.getElementById('hero-socials');
    if (heroSocials) {
      heroSocials.innerHTML = config.socials.map((s) => {
        const external = s.id === 'email' ? '' : 'target="_blank" rel="noopener noreferrer"';
        return `<a href="${s.href}" ${external} class="social-chip" aria-label="${s.label}" title="${s.label}"><i class="${s.icon}" aria-hidden="true"></i></a>`;
      }).join('');
    }

    // Hero Tech Preview Strip (icon-badged dark glass pills)
    const techStrip = document.getElementById('hero-tech-strip');
    if (techStrip) {
      techStrip.innerHTML = `<span class="strip-label">Core Stack</span>` +
        heroTechPreview.map((t) => {
          if (typeof t === 'string') return `<span class="tech-pill">${t}</span>`;
          return `<span class="tech-pill"><i class="${t.icon}" style="color:${t.color};" aria-hidden="true"></i><span>${t.name}</span></span>`;
        }).join('');
    }

    // Services Grid
    const servicesEl = document.getElementById('services-grid');
    if (servicesEl) {
      servicesEl.innerHTML = services.map((s, i) => `
        <article class="service-card glass-panel glass-panel-hover spotlight reveal reveal-delay-${(i % 4) + 1}">
          <div class="service-icon" aria-hidden="true"><i class="${s.icon}"></i></div>
          <h3>${s.title}</h3>
          <p>${s.desc}</p>
        </article>
      `).join('');
    }

    // Achievements Grid
    const achEl = document.getElementById('achievements-grid');
    if (achEl) {
      achEl.innerHTML = achievements.map((a, i) => `
        <article class="achievement-card glass-panel glass-panel-hover spotlight reveal reveal-delay-${(i % 3) + 1}">
          <div class="ach-top">
            <div class="ach-icon" aria-hidden="true"><i class="${a.icon}"></i></div>
            <span class="pill pill-accent pill-mono">${a.badge}</span>
          </div>
          <h3>${a.title}</h3>
          <p>${a.desc}</p>
        </article>
      `).join('');
    }

    // Contact Social Links
    const contactSocials = document.getElementById('contact-socials');
    if (contactSocials) {
      contactSocials.innerHTML = config.socials.filter((s) => s.id !== 'email').map((s) =>
        `<a href="${s.href}" target="_blank" rel="noopener noreferrer" class="social-chip" aria-label="${s.label}" title="${s.label}"><i class="${s.icon}" aria-hidden="true"></i></a>`
      ).join('');
    }

    // Footer Socials & Copyright Year
    const footerSocials = document.getElementById('footer-socials');
    if (footerSocials) {
      footerSocials.innerHTML = config.socials.map((s) => {
        const external = s.id === 'email' ? '' : 'target="_blank" rel="noopener noreferrer"';
        return `<li><a href="${s.href}" ${external}>${s.label}</a></li>`;
      }).join('');
    }
    const yearEl = document.getElementById('footer-year');
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());
  }

  document.addEventListener('DOMContentLoaded', () => {
    hydrateStaticSections();
    // One-click copy contact buttons
    document.querySelectorAll('[data-copy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-copy');
        const label = btn.getAttribute('data-copy-label') || 'Value';
        app.copyText(val, label);
      });
    });

    if (app.initJourney) app.initJourney();
    if (app.initSkills) app.initSkills();
    if (app.initProjects) app.initProjects();
    if (app.initContact) app.initContact();
    if (app.initCommandPalette) app.initCommandPalette();
    if (app.initMotion) app.initMotion();
  });
})(window.ABPortfolio);
