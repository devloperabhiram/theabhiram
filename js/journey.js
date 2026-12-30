/* ==========================================================================
   SIGNATURE ONE-WAY JOURNEY — Pipe & Staircase Animation State Machine
   Strict invariant: progress is monotonically non-decreasing.
   Scrolling upward NEVER reverses the sphere, pipe fill, or revealed content.
   Uses GSAP ScrollTrigger (once: true) when available, with native fallback.
   ========================================================================== */

window.ABPortfolio = window.ABPortfolio || {};

(function (app) {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  app.initJourney = function () {
    const container = document.getElementById('journey-steps');
    const stage = document.getElementById('journey-conduit-wrap') || document.getElementById('journey-stage');
    const ball = document.getElementById('journey-ball');
    const pipeFill = document.getElementById('journey-pipe-fill');
    const pipeTrack = document.getElementById('journey-pipe-track');
    const hole = document.getElementById('journey-hole');
    const finale = document.getElementById('journey-finale');
    const statusLabel = document.getElementById('journey-status-label');
    const dotsWrap = document.getElementById('journey-progress-dots');

    if (!container || !stage || !app.DATA.journeyMilestones) return;

    const milestones = app.DATA.journeyMilestones;

    // Render milestone nodes & cards dynamically from centralized data
    container.innerHTML = milestones.map((m, idx) => {
      const side = idx % 2 === 0 ? 'left' : 'right';
      return `
        <article class="journey-step" data-index="${idx}" data-side="${side}" id="journey-step-${idx}">
          <div class="journey-node-wrap">
            <div class="journey-node" aria-hidden="true">
              <span>${m.step}</span>
            </div>
          </div>
          <div class="journey-card glass-panel spotlight">
            <div class="journey-card-top">
              <span class="journey-date">${m.date}</span>
              <span class="journey-phase">${m.phase}</span>
            </div>
            <h3>${m.title}</h3>
            <p>${m.summary}</p>
            <div class="journey-tags">
              ${m.tags.map((t) => `<span class="pill pill-mono">${t}</span>`).join('')}
            </div>
          </div>
        </article>
      `;
    }).join('');

    if (dotsWrap) {
      dotsWrap.innerHTML = milestones.map((m, idx) =>
        `<span data-dot="${idx}" title="Stage ${m.step}: ${m.title}"></span>`
      ).join('');
    }

    const stepEls = Array.from(container.querySelectorAll('.journey-step'));
    const dotEls = dotsWrap ? Array.from(dotsWrap.querySelectorAll('[data-dot]')) : [];

    // Monotonic one-way state machine
    const state = {
      currentStep: -1,
      completed: new Set(),
      finalTriggered: false,
      queue: [],
      animating: false
    };

    function getNodeCenterY(el) {
      const stageRect = stage.getBoundingClientRect();
      const node = el.querySelector('.journey-node');
      const nodeRect = node.getBoundingClientRect();
      return (nodeRect.top - stageRect.top) + nodeRect.height / 2;
    }

    function getHoleCenterY() {
      const stageRect = stage.getBoundingClientRect();
      const holeRect = hole.getBoundingClientRect();
      return (holeRect.top - stageRect.top) + holeRect.height / 2;
    }

    function updateStatusUI() {
      const count = Math.min(milestones.length, state.currentStep + 1);
      if (statusLabel) {
        if (state.finalTriggered) {
          statusLabel.innerHTML = `<i class="fas fa-lock" aria-hidden="true"></i> <strong>Journey Complete</strong> · All ${milestones.length} stages unlocked (one-way)`;
        } else if (count === 0) {
          statusLabel.innerHTML = `<i class="fas fa-circle-arrow-down" aria-hidden="true"></i> Scroll downward to descend through <strong>${milestones.length} milestones</strong>`;
        } else {
          statusLabel.innerHTML = `<i class="fas fa-lock" aria-hidden="true"></i> Stage <strong>${count} of ${milestones.length}</strong> · One-way progress locked`;
        }
      }
      dotEls.forEach((dot, i) => {
        dot.classList.toggle('done', state.completed.has(i));
        dot.classList.toggle('active', i === state.currentStep && !state.finalTriggered);
      });
    }

    function applyGeometryForCurrentState() {
      if (!ball || !pipeFill || !pipeTrack) return;
      const trackHeight = pipeTrack.offsetHeight || 1;
      if (state.finalTriggered) {
        pipeFill.style.height = '100%';
        const targetY = getHoleCenterY() - 12;
        ball.style.top = `${targetY}px`;
        return;
      }
      if (state.currentStep >= 0 && stepEls[state.currentStep]) {
        const y = getNodeCenterY(stepEls[state.currentStep]);
        const pct = Math.max(0, Math.min(100, (y / trackHeight) * 100));
        pipeFill.style.height = `${pct}%`;
        ball.style.top = `${y - 12}px`;
      }
    }

    // Strict one-way step advance (never goes backward)
    function advanceToStep(targetIndex) {
      if (targetIndex <= state.currentStep) return;

      // Mark every intermediate step up to targetIndex so fast scrolling never skips stages
      for (let i = state.currentStep + 1; i <= targetIndex; i++) {
        if (i > 0) {
          state.completed.add(i - 1);
          const prevEl = stepEls[i - 1];
          prevEl.classList.remove('is-active');
          prevEl.classList.add('is-completed', 'is-revealed');
        }
        const el = stepEls[i];
        el.classList.add('is-revealed', 'is-active');
        state.currentStep = i;
      }

      applyGeometryForCurrentState();
      updateStatusUI();
    }

    // Final sequence: sphere drops into opening, disappears, then hole smoothly closes
    function triggerFinale() {
      if (state.finalTriggered) return;
      // Ensure every prior milestone is completed cleanly first
      advanceToStep(milestones.length - 1);
      state.finalTriggered = true;

      stepEls.forEach((el, idx) => {
        state.completed.add(idx);
        el.classList.remove('is-active');
        el.classList.add('is-completed', 'is-revealed');
      });

      if (prefersReducedMotion) {
        if (ball) ball.classList.add('absorbed');
        if (hole) hole.classList.add('closed');
        if (finale) finale.classList.add('visible');
        if (pipeFill) pipeFill.style.height = '100%';
        updateStatusUI();
        return;
      }

      applyGeometryForCurrentState();
      // Step 1: Sphere descends to bottom aperture
      setTimeout(() => {
        if (ball) ball.classList.add('absorbed');
      }, 650);
      // Step 2: Aperture smoothly closes after sphere vanishes inside
      setTimeout(() => {
        if (hole) hole.classList.add('closed');
      }, 1150);
      // Step 3: Reveal closing message
      setTimeout(() => {
        if (finale) finale.classList.add('visible');
        updateStatusUI();
      }, 1550);
    }

    // Reduced motion: display all stages cleanly without hiding content
    if (prefersReducedMotion) {
      advanceToStep(milestones.length - 1);
      triggerFinale();
      return;
    }

    // Prefer GSAP ScrollTrigger with one-time triggers if CDN script loaded
    const hasGSAP = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
    if (hasGSAP) {
      window.gsap.registerPlugin(window.ScrollTrigger);

      stepEls.forEach((el, idx) => {
        window.ScrollTrigger.create({
          trigger: el,
          start: 'top 74%',
          once: true,
          onEnter: () => advanceToStep(idx)
        });
      });

      if (hole) {
        window.ScrollTrigger.create({
          trigger: hole,
          start: 'top 86%',
          once: true,
          onEnter: () => triggerFinale()
        });
      }
    } else if ('IntersectionObserver' in window) {
      // Rock-solid native fallback when offline / CDN blocked
      const stepObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute('data-index'));
            advanceToStep(idx);
            stepObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.25, rootMargin: '0px 0px -18% 0px' });

      stepEls.forEach((el) => stepObserver.observe(el));

      if (hole) {
        const holeObserver = new IntersectionObserver((entries) => {
          if (entries[0].isIntersecting) {
            triggerFinale();
            holeObserver.unobserve(hole);
          }
        }, { threshold: 0.2, rootMargin: '0px 0px -10% 0px' });
        holeObserver.observe(hole);
      }
    } else {
      advanceToStep(milestones.length - 1);
      triggerFinale();
    }

    // Keep ball/pipe aligned on resize without ever reversing state
    window.addEventListener('resize', () => {
      applyGeometryForCurrentState();
    }, { passive: true });

    updateStatusUI();
  };
})(window.ABPortfolio);
