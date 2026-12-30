/* ==========================================================================
   REAL-TIME PUBLIC SITE SYNC (Firestore onSnapshot + RTDB liveSync)
   - Only activates when js/firebase-config.js has real Firebase keys.
   - Zero error / zero delay when unconfigured: public site renders js/data.js.
   - When Super Admin / Developer publishes from /portal, open visitors see
     updated text, hero, about, contact, skills, projects, etc. in REAL TIME!
   ========================================================================== */

const appNS = window.ABPortfolio || {};
const escapeHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
if (typeof appNS.isFirebaseConfigured === 'function' && appNS.isFirebaseConfigured()) {
  (async () => {
    try {
      const [{ initializeApp }, fsMod] = await Promise.all([
        import('https://www.gstatic.com/firebasejs/11.1.0/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js')
      ]);

      const fbApp = initializeApp(appNS.FIREBASE_CONFIG, 'public-live-sync');
      const db = fsMod.getFirestore(fbApp, appNS.FIRESTORE_DATABASE_ID || 'default');

      // Maintenance banner listener (non-secret systemConfig/site)
      fsMod.onSnapshot(fsMod.doc(db, 'systemConfig', 'site'), (mSnap) => {
        const existing = document.getElementById('ab-maint-banner');
        const data = mSnap.exists() ? mSnap.data() : null;
        if (data && data.maintenanceMode === true) {
          if (!existing) {
            const bar = document.createElement('div');
            bar.id = 'ab-maint-banner';
            bar.setAttribute('role', 'status');
            bar.style.cssText = 'position:fixed;bottom:0;left:0;right:0;z-index:999;background:#0C253A;color:#fff;padding:0.65rem 1rem;text-align:center;font-size:0.84rem;box-shadow:0 -4px 16px rgba(0,0,0,0.2);';
            bar.textContent = data.maintenanceMessage || 'Scheduled maintenance in progress. Please check back shortly.';
            document.body.appendChild(bar);
          } else {
            existing.textContent = data.maintenanceMessage || 'Scheduled maintenance in progress.';
          }
        } else if (existing) {
          existing.remove();
        }
      });

      fsMod.onSnapshot(fsMod.doc(db, 'siteContent', 'public'), (snap) => {
        if (!snap.exists()) return;
        const live = snap.data();

        // Patch Design tokens
        if (live.design) {
          const r = document.documentElement;
          if (live.design.accent) r.style.setProperty('--accent', live.design.accent);
          if (live.design.accentBright) r.style.setProperty('--accent-bright', live.design.accentBright);
          if (live.design.radiusCard) r.style.setProperty('--radius-xl', live.design.radiusCard);
        }

        // Patch SEO Metadata
        if (live.seo) {
          if (live.seo.title) document.title = live.seo.title;
          if (live.seo.description) {
            const md = document.querySelector('meta[name="description"]');
            if (md) md.setAttribute('content', live.seo.description);
          }
          if (live.seo.robots) {
            let rb = document.querySelector('meta[name="robots"]');
            if (!rb) { rb = document.createElement('meta'); rb.name = 'robots'; document.head.appendChild(rb); }
            rb.setAttribute('content', live.seo.robots);
          }
        }

        // Patch Section visibility
        if (Array.isArray(live.sections)) {
          live.sections.forEach((sec) => {
            const el = document.getElementById(sec.id);
            if (el) el.style.display = sec.visible === false ? 'none' : '';
          });
        }

        // Patch Hero
        if (live.hero) {
          const hi = document.querySelector('.hero-hi');
          if (hi && live.hero.hi) hi.textContent = live.hero.hi;
          const words = document.querySelectorAll('.hero-title .hero-word');
          if (words[0] && live.hero.firstName) words[0].textContent = live.hero.firstName;
          if (words[1] && live.hero.lastName) words[1].textContent = live.hero.lastName;
          const copy = document.querySelector('.hero-copy');
          if (copy && live.hero.copy) copy.textContent = live.hero.copy;
          const badge = document.querySelector('.cutout-badge span');
          if (badge && live.hero.locationBadge) badge.textContent = live.hero.locationBadge;
          const ctas = document.querySelectorAll('.hero-actions a');
          if (ctas[0] && live.hero.ctaPrimaryLabel) {
            const s = ctas[0].querySelector('span');
            if (s) s.textContent = live.hero.ctaPrimaryLabel;
            if (live.hero.ctaPrimaryHref) ctas[0].href = live.hero.ctaPrimaryHref;
          }
          if (ctas[1] && live.hero.ctaSecondaryLabel) {
            const s = ctas[1].querySelector('span');
            if (s) s.textContent = live.hero.ctaSecondaryLabel;
            if (live.hero.ctaSecondaryHref) ctas[1].href = live.hero.ctaSecondaryHref;
          }
          if (Array.isArray(live.hero.roles) && live.hero.roles.length) {
            appNS.DATA.heroRoles = live.hero.roles;
          }
        }

        // Patch About founder card, meta rows & story paragraphs
        if (live.about) {
          const ft = document.querySelector('.about-founder-card h3');
          if (ft && live.about.founderTitle) ft.textContent = live.about.founderTitle;
          const fd = document.querySelector('.about-founder-card > div > p');
          if (fd && live.about.founderDesc) fd.textContent = live.about.founderDesc;
          const storyPs = document.querySelectorAll('.about-story-card p');
          if (storyPs[0] && live.about.storyP1) storyPs[0].textContent = live.about.storyP1;
          if (storyPs[1] && live.about.storyP2) storyPs[1].textContent = live.about.storyP2;
          const metaRows = document.querySelectorAll('.about-meta-row > div');
          if (metaRows[0] && live.about.location) {
            metaRows[0].innerHTML = `<strong>Location:</strong> ${escapeHtml(live.about.location)}`;
          }
          if (metaRows[2] && (live.about.educationCurrent || live.about.educationPrev)) {
            const cur = escapeHtml(live.about.educationCurrent || 'BCA (Pursuing) — Vedic Degree College, Sambalpur');
            const prev = escapeHtml(live.about.educationPrev || 'Higher Secondary (+2 Science — PCM with IT), Panchayat Higher Secondary School, Bargarh (CHSE Odisha)');
            metaRows[2].innerHTML = `<strong>Education:</strong> ${cur}<br><span style="color:var(--ink-tertiary);font-size:0.79rem;">${prev}</span>`;
          }
        }

        // Patch Contact & Footer quote
        if (live.contact) {
          const q = document.querySelector('.footer-quote');
          if (q && live.contact.footerQuote) q.textContent = live.contact.footerQuote;
          if (live.contact.email) {
            document.querySelectorAll('a[href^="mailto:"]').forEach((a) => {
              a.href = `mailto:${live.contact.email}`;
              if (a.classList.contains('contact-row-val')) a.textContent = live.contact.email;
            });
          }
          if (live.contact.phone) {
            const cleaned = live.contact.phone.replace(/\s+/g, '');
            document.querySelectorAll('a[href^="tel:"]').forEach((a) => {
              a.href = `tel:${cleaned}`;
              if (a.classList.contains('contact-row-val')) a.textContent = live.contact.phone;
            });
          }
          if (live.contact.location) {
            const locVals = document.querySelectorAll('.contact-row-val');
            locVals.forEach((el) => {
              if (el.tagName === 'SPAN' && /Odisha|India|Bargarh/i.test(el.textContent)) {
                el.textContent = live.contact.location;
              }
            });
          }
        }

        // Re-hydrate dynamic sections if arrays published
        if (Array.isArray(live.skillCategories)) {
          appNS.DATA.skillCategories = live.skillCategories;
          if (typeof appNS.initSkills === 'function') appNS.initSkills();
        }
        if (Array.isArray(live.projects)) {
          appNS.DATA.projects = live.projects;
          if (typeof appNS.initProjects === 'function') appNS.initProjects();
        }
        if (Array.isArray(live.journeyMilestones)) {
          appNS.DATA.journeyMilestones = live.journeyMilestones;
          if (typeof appNS.initJourney === 'function') appNS.initJourney();
        }
        if (Array.isArray(live.services)) {
          appNS.DATA.services = live.services;
          const servicesEl = document.getElementById('services-grid');
          if (servicesEl) {
            servicesEl.innerHTML = live.services.map((s, i) => `
              <article class="service-card glass-panel glass-panel-hover spotlight reveal revealed reveal-delay-${(i % 4) + 1}">
                <div class="service-icon" aria-hidden="true"><i class="${escapeHtml(s.icon || 'fas fa-code')}"></i></div>
                <h3>${escapeHtml(s.title)}</h3>
                <p>${escapeHtml(s.desc)}</p>
              </article>
            `).join('');
          }
        }
        if (Array.isArray(live.achievements)) {
          appNS.DATA.achievements = live.achievements;
          const achEl = document.getElementById('achievements-grid');
          if (achEl) {
            achEl.innerHTML = live.achievements.map((a, i) => `
              <article class="achievement-card glass-panel glass-panel-hover spotlight reveal revealed reveal-delay-${(i % 3) + 1}">
                <div class="ach-top">
                  <div class="ach-icon" aria-hidden="true"><i class="${escapeHtml(a.icon || 'fas fa-award')}"></i></div>
                  <span class="pill pill-accent pill-mono">${escapeHtml(a.badge)}</span>
                </div>
                <h3>${escapeHtml(a.title)}</h3>
                <p>${escapeHtml(a.desc)}</p>
              </article>
            `).join('');
          }
        }
      });
    } catch {
      /* Suppress internal errors from public browser console */
    }
  })();
}
