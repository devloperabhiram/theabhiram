/* ==========================================================================
   MOTION, NAVIGATION, THEME, HERO CANVAS & CORE INTERACTIONS
   Preserves original light/dark toggle, smooth scrolling & toast helper.
   ========================================================================== */

window.ABPortfolio = window.ABPortfolio || {};

(function (app) {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* Toast Notification */
  app.showToast = function (msg, iconClass) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.innerHTML = `<i class="${iconClass || 'fas fa-circle-check'}" aria-hidden="true"></i><span></span>`;
    toast.querySelector('span').textContent = msg;
    toast.classList.add('show');
    if (toast._timer) clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.remove('show'), 3600);
  };

  /* Copy Helper */
  app.copyText = async function (text, label) {
    try {
      await navigator.clipboard.writeText(text);
      app.showToast(`${label || 'Copied'} to clipboard`, 'fas fa-check');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        app.showToast(`${label || 'Copied'} to clipboard`, 'fas fa-check');
      } catch {
        app.showToast('Copy unavailable in this browser', 'fas fa-circle-info');
      }
      ta.remove();
    }
  };

  /* Theme Toggle — Default Cool Glacial Ocean Light Mode (matches 404.html) */
  function initTheme() {
    const html = document.documentElement;
    const saved = localStorage.getItem('ab_theme_v4') || 'light';
    html.setAttribute('data-theme', saved);

    const buttons = document.querySelectorAll('[data-theme-toggle]');
    const syncIcons = (theme) => {
      buttons.forEach((btn) => {
        const icon = btn.querySelector('i');
        if (icon) icon.className = theme === 'light' ? 'fas fa-moon' : 'fas fa-sun';
        btn.setAttribute('aria-label', theme === 'light' ? 'Switch to dark ocean mode' : 'Switch to light ocean mode');
      });
    };
    syncIcons(saved);

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = html.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
        html.setAttribute('data-theme', next);
        localStorage.setItem('ab_theme_v4', next);
        syncIcons(next);
      });
    });
  }

  /* Navigation, Scroll Progress, Active Section & Mobile Drawer */
  function initNavigation() {
    const header = document.getElementById('site-header');
    const progressBar = document.getElementById('scroll-progress');
    const backToTop = document.getElementById('back-to-top');
    const openBtn = document.getElementById('mobile-nav-open');
    const closeBtn = document.getElementById('mobile-nav-close');
    const drawer = document.getElementById('mobile-drawer');
    const overlay = document.getElementById('drawer-overlay');

    const navLinks = document.querySelectorAll('.nav-links a, .mobile-nav-list a');
    const desktopLinks = Array.from(document.querySelectorAll('.nav-links a'));
    const navPill = document.getElementById('nav-active-pill');
    const sections = Array.from(document.querySelectorAll('main section[id]'));

    function moveNavPill(activeLink) {
      if (!navPill || !activeLink || window.innerWidth <= 1024) return;
      const parent = navPill.parentElement;
      if (!parent) return;
      const pRect = parent.getBoundingClientRect();
      const lRect = activeLink.getBoundingClientRect();
      navPill.style.width = `${lRect.width}px`;
      navPill.style.transform = `translateX(${lRect.left - pRect.left}px)`;
      navPill.style.opacity = '1';
    }

    function setDrawer(open) {
      if (!drawer || !overlay) return;
      drawer.classList.toggle('open', open);
      overlay.classList.toggle('open', open);
      drawer.setAttribute('aria-hidden', String(!open));
      if (openBtn) openBtn.setAttribute('aria-expanded', String(open));
      document.body.style.overflow = open ? 'hidden' : '';
    }

    if (openBtn) openBtn.addEventListener('click', () => setDrawer(true));
    if (closeBtn) closeBtn.addEventListener('click', () => setDrawer(false));
    if (overlay) overlay.addEventListener('click', () => setDrawer(false));
    document.querySelectorAll('.mobile-nav-list a').forEach((link) => {
      link.addEventListener('click', () => setDrawer(false));
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && drawer && drawer.classList.contains('open')) setDrawer(false);
    });

    // Smooth anchor navigation
    document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
      anchor.addEventListener('click', (e) => {
        const href = anchor.getAttribute('href');
        if (!href || href === '#') return;
        const target = document.querySelector(href);
        if (target) {
          e.preventDefault();
          target.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'start' });
        }
      });
    });

    if (backToTop) {
      backToTop.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
      });
    }

    let ticking = false;
    function updateScrollUI() {
      const y = window.scrollY;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      if (progressBar) progressBar.style.width = `${Math.min(100, (y / maxScroll) * 100)}%`;
      if (header) header.classList.toggle('scrolled', y > 24);
      if (backToTop) backToTop.classList.toggle('show', y > 520);

      let activeId = sections[0] ? sections[0].id : 'hero';
      const offset = 150;
      for (const sec of sections) {
        if (y >= sec.offsetTop - offset) activeId = sec.id;
      }
      let activeDesktopLink = null;
      navLinks.forEach((link) => {
        const isActive = link.getAttribute('href') === `#${activeId}`;
        link.classList.toggle('active', isActive);
        if (isActive) {
          link.setAttribute('aria-current', 'page');
          if (desktopLinks.includes(link)) activeDesktopLink = link;
        } else {
          link.removeAttribute('aria-current');
        }
      });
      moveNavPill(activeDesktopLink);
      ticking = false;
    }

    window.addEventListener('resize', () => {
      const currentActive = desktopLinks.find((l) => l.classList.contains('active'));
      if (currentActive) moveNavPill(currentActive);
    }, { passive: true });

    window.addEventListener('scroll', () => {
      if (!ticking) {
        requestAnimationFrame(updateScrollUI);
        ticking = true;
      }
    }, { passive: true });
    updateScrollUI();
  }

  /* Reveal Observer */
  function initReveals() {
    const els = document.querySelectorAll('.reveal');
    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('visible'));
      return;
    }
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -30px 0px' });
    els.forEach((el) => obs.observe(el));
  }

  /* Subtle Ambient Floating Gold Motes inside Hero */
  function initHeroCanvas() {
    const canvas = document.getElementById('hero-canvas');
    if (!canvas || prefersReducedMotion) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0, height = 0;
    const count = window.innerWidth < 768 ? 16 : 32;
    const motes = [];

    function resize() {
      const hero = canvas.parentElement;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = hero.offsetWidth;
      height = hero.offsetHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    window.addEventListener('resize', resize, { passive: true });

    for (let i = 0; i < count; i++) {
      motes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.24,
        vy: -0.08 - Math.random() * 0.18,
        r: Math.random() * 1.8 + 0.6,
        a: 0.16 + Math.random() * 0.36
      });
    }

    let rafId = 0;
    let visible = true;
    const heroObs = new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      if (visible && !rafId) rafId = requestAnimationFrame(loop);
    });
    heroObs.observe(canvas.parentElement);

    function loop() {
      if (!visible) { rafId = 0; return; }
      ctx.clearRect(0, 0, width, height);
      const isLight = document.documentElement.getAttribute('data-theme') !== 'dark';

      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        m.x += m.vx;
        m.y += m.vy;
        if (m.y < -10) { m.y = height + 10; m.x = Math.random() * width; }
        if (m.x < -10) m.x = width + 10;
        if (m.x > width + 10) m.x = -10;

        // Soft glacial aqua bubbles on right ocean panel, faint mist on left
        const onRight = width > 780 ? m.x > width * 0.52 : m.y < 360;
        const rgb = onRight ? '145, 232, 255' : (isLight ? '14, 118, 180' : '85, 214, 255');
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r * (onRight ? 1.25 : 0.9), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${(m.a * (onRight ? 0.95 : 0.25)).toFixed(3)})`;
        ctx.fill();
      }
      rafId = requestAnimationFrame(loop);
    }
    rafId = requestAnimationFrame(loop);
  }

  /* Hero Role Rotator (Typing Effect) */
  function initRoleTyping() {
    const el = document.getElementById('hero-typed-role');
    const roles = app.DATA.heroRoles;
    if (!el || !roles || !roles.length) return;
    if (prefersReducedMotion) {
      el.textContent = roles[0];
      return;
    }

    let rIdx = 0;
    let cIdx = 0;
    let deleting = false;

    function tick() {
      const word = roles[rIdx];
      el.textContent = word.slice(0, cIdx);
      let delay = deleting ? 36 : 68;

      if (!deleting && cIdx === word.length) {
        deleting = true;
        delay = 1900;
      } else if (deleting && cIdx === 0) {
        deleting = false;
        rIdx = (rIdx + 1) % roles.length;
        delay = 360;
      } else {
        cIdx += deleting ? -1 : 1;
      }
      setTimeout(tick, delay);
    }
    tick();
  }

  /* Subtle Magnetic CTAs & Cursor Spotlight (Desktop fine pointer only) */
  function initPointerPolish() {
    if (!isFinePointer || prefersReducedMotion) return;

    document.querySelectorAll('.magnetic').forEach((btn) => {
      btn.addEventListener('mousemove', (e) => {
        const rect = btn.getBoundingClientRect();
        const x = (e.clientX - rect.left - rect.width / 2) * 0.14;
        const y = (e.clientY - rect.top - rect.height / 2) * 0.18;
        btn.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      });
      btn.addEventListener('mouseleave', () => {
        btn.style.transform = '';
      });
    });

    document.addEventListener('mousemove', (e) => {
      const surface = e.target.closest('.spotlight');
      if (!surface) return;
      const rect = surface.getBoundingClientRect();
      surface.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
      surface.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
    }, { passive: true });
  }

  /* Resume Download Toast */
  function initResumeAction() {
    const resumeBtn = document.getElementById('resume-download');
    if (resumeBtn) {
      resumeBtn.addEventListener('click', () => {
        app.showToast('Downloading Abhiram_Behera_Resume.pdf', 'fas fa-file-arrow-down');
      });
    }
  }

  app.initMotion = function () {
    initTheme();
    initNavigation();
    initReveals();
    initHeroCanvas();
    initRoleTyping();
    initPointerPolish();
    initResumeAction();
  };
})(window.ABPortfolio);
