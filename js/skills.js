/* ==========================================================================
   INTERACTIVE 3D FLIP SKILL CARDS + FILLING & OVERFLOWING CODE RAIN
   - 6 categories (3-col desktop, 2-col tablet, 1-col mobile)
   - Hover lifts smoothly; click/tap/Enter/Space flips card in 3D
   - Lighter slate-grey code tokens fall ALL THE WAY down, physically stack
     and fill the entire card from bottom to top, briefly overflow at the top,
     then smoothly fade out while revealing the heading, skills & 0% bars
   - Reduced-motion safe & keyboard accessible
   ========================================================================== */

window.ABPortfolio = window.ABPortfolio || {};

(function (app) {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Falling → Bottom-to-Top Filling → Overflow → Smooth Fade-Out */
  function startCodeRain(canvas, tokens, onComplete) {
    const ctx = canvas.getContext('2d');
    if (!ctx || prefersReducedMotion) {
      onComplete();
      return () => {};
    }

    const parent = canvas.parentElement;
    const width = parent.clientWidth || 340;
    const height = parent.clientHeight || 416;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    canvas.classList.add('active');

    // Divide card into columns so falling tokens genuinely stack & fill the card
    const colWidth = 38;
    const cols = Math.max(6, Math.floor((width - 12) / colWidth));
    const xOffset = (width - cols * colWidth) / 2 + 4;
    const rowStep = 14;

    const colTopY = new Array(cols).fill(height - 10);
    const settled = []; // tokens resting permanently in the pile
    const falling = []; // actively descending tokens

    const maxRows = Math.ceil(height / rowStep) + 1;
    let phase = 'filling'; // 'filling' -> 'overflow' -> 'fading'
    let phaseStart = performance.now();
    let spawnAccum = 0;
    let cancelled = false;
    let rafId = 0;
    let lastTime = performance.now();

    function spawnDrop(allowOverflow) {
      // Pick among columns that still need filling (or any column during overflow)
      const candidates = [];
      for (let c = 0; c < cols; c++) {
        if (allowOverflow || colTopY[c] > -rowStep) candidates.push(c);
      }
      if (!candidates.length) return;
      const col = candidates[Math.floor(Math.random() * candidates.length)];
      const jitterX = (Math.random() - 0.5) * 6;
      falling.push({
        col,
        x: xOffset + col * colWidth + jitterX,
        y: -14 - Math.random() * 18,
        speed: 240 + Math.random() * 190, // px/sec — reaches bottom cleanly!
        size: 9 + Math.floor(Math.random() * 3),
        alpha: 0.24 + Math.random() * 0.22, // restrained lighter contrast
        gold: Math.random() < 0.38,
        token: tokens[Math.floor(Math.random() * tokens.length)]
      });
    }

    function allFilled() {
      let filledCount = 0;
      for (let c = 0; c < cols; c++) {
        if (colTopY[c] <= 8) filledCount++;
      }
      return filledCount >= cols - 1;
    }

    function drawToken(t, fade) {
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      // Restrained glacial slate-blue & soft ocean aqua code rain matching 404 theme
      const isAccent = t.gold;
      const baseRGB = isDark
        ? (isAccent ? '110, 218, 255' : '170, 204, 228')
        : (isAccent ? '14, 118, 180' : '106, 136, 160');
      ctx.font = `500 ${t.size}px "JetBrains Mono", monospace`;
      ctx.fillStyle = `rgba(${baseRGB}, ${(t.alpha * fade).toFixed(3)})`;
      ctx.fillText(t.token, t.x, t.y);
    }

    // Seed initial falling burst immediately
    for (let i = 0; i < cols * 2; i++) {
      spawnDrop(false);
    }

    function frame(now) {
      if (cancelled) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      let fade = 1;

      if (phase === 'filling') {
        spawnAccum += dt * 42; // steady rain filling the entire card
        while (spawnAccum >= 1) {
          spawnDrop(false);
          spawnAccum -= 1;
        }
        if (allFilled() || (now - phaseStart > 2600 && settled.length > cols * maxRows * 0.72)) {
          phase = 'overflow';
          phaseStart = now;
          for (let i = 0; i < cols * 2; i++) spawnDrop(true);
        }
      } else if (phase === 'overflow') {
        spawnAccum += dt * 36;
        while (spawnAccum >= 1) {
          spawnDrop(true);
          spawnAccum -= 1;
        }
        if (now - phaseStart > 560) {
          phase = 'fading';
          phaseStart = now;
        }
      } else if (phase === 'fading') {
        const fadeT = (now - phaseStart) / 680;
        fade = Math.max(0, 1 - fadeT);
        if (fadeT >= 1) {
          ctx.clearRect(0, 0, width, height);
          canvas.classList.remove('active');
          onComplete();
          return;
        }
      }

      // Advance falling drops & stack them from the bottom upward
      for (let i = falling.length - 1; i >= 0; i--) {
        const d = falling[i];
        d.y += d.speed * dt;
        const targetY = colTopY[d.col];
        if (d.y >= targetY) {
          if (targetY > -rowStep * 1.5) {
            settled.push({ x: d.x, y: targetY, size: d.size, alpha: d.alpha, gold: d.gold, token: d.token });
            colTopY[d.col] -= rowStep;
          }
          falling.splice(i, 1);
        } else if (d.y > height + 24) {
          falling.splice(i, 1);
        }
      }

      // Subtle rising tinted mist as card fills up near overflow
      ctx.clearRect(0, 0, width, height);
      ctx.textBaseline = 'top';
      for (let i = 0; i < settled.length; i++) drawToken(settled[i], fade);
      for (let i = 0; i < falling.length; i++) drawToken(falling[i], fade);

      rafId = requestAnimationFrame(frame);
    }

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, width, height);
      canvas.classList.remove('active');
    };
  }

  app.initSkills = function () {
    const grid = document.getElementById('skills-grid');
    if (!grid || !app.DATA.skillCategories) return;

    grid.innerHTML = app.DATA.skillCategories.map((cat) => {
      const pctVal = typeof cat.headlinePct === 'number' ? cat.headlinePct : 0;
      return `
        <div class="skill-flip-card reveal" data-skill-id="${cat.id}" tabindex="0" role="button" aria-pressed="false" aria-label="${cat.title} — click or press Enter to flip and inspect details">
          <div class="skill-flip-inner">
            <!-- FRONT FACE -->
            <div class="skill-face skill-face-front spotlight">
              <div class="skill-front-head">
                <div class="skill-icon-box" aria-hidden="true">
                  <i class="${cat.icon}"></i>
                </div>
                <span class="skill-pct-pill muted">${pctVal}%</span>
              </div>
              <h3>${cat.title}</h3>
              <p class="skill-sub">${cat.subtitle}</p>
              <div class="skill-summary-track">
                <div class="skill-track-meta">
                  <span>${cat.headlineNote}</span>
                  <span>${pctVal}%</span>
                </div>
                <div class="skill-track-bar">
                  <div class="skill-track-fill" data-width="${pctVal}"></div>
                </div>
              </div>
              <div class="skill-tag-cloud">
                ${cat.frontTags.map((t) => `<span class="pill pill-mono">${t}</span>`).join('')}
              </div>
              <div class="skill-flip-cta">
                <span>${cat.skills.length} skills</span>
                <span><i class="fas fa-rotate" aria-hidden="true"></i> Flip card</span>
              </div>
            </div>

            <!-- REVERSE FACE -->
            <div class="skill-face skill-face-back">
              <canvas class="code-rain-canvas" aria-hidden="true"></canvas>
              <div class="skill-back-content">
                <div class="skill-back-head">
                  <h4>${cat.title}</h4>
                  <button type="button" class="skill-back-close" aria-label="Flip back to summary">
                    <i class="fas fa-rotate-left" aria-hidden="true"></i> Back
                  </button>
                </div>
                <div class="skill-detail-list">
                  ${cat.skills.map((s) => {
                    const v = typeof s.pct === 'number' ? s.pct : 0;
                    return `
                      <div class="skill-detail-row">
                        <div class="skill-detail-top">
                          <span class="skill-detail-name">${s.name}</span>
                          <span class="skill-detail-val">${v}%</span>
                        </div>
                        <div class="skill-detail-bar">
                          <div class="skill-detail-fill" data-detail-width="${v}"></div>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
                <p class="skill-back-note">Click Back or press Esc to return to summary.</p>
              </div>
            </div>
          </div>
        </div>
      `;
    }).join('');

    // Animate front bars when scrolled into view
    const frontBars = grid.querySelectorAll('.skill-track-fill[data-width]');
    if ('IntersectionObserver' in window && !prefersReducedMotion) {
      const obs = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const bar = entry.target;
            bar.style.width = `${bar.getAttribute('data-width')}%`;
            obs.unobserve(bar);
          }
        });
      }, { threshold: 0.25 });
      frontBars.forEach((b) => obs.observe(b));
    } else {
      frontBars.forEach((b) => { b.style.width = `${b.getAttribute('data-width')}%`; });
    }

    // Wire 3D Flip + Code Fill/Overflow/Fade-In per card
    const cards = Array.from(grid.querySelectorAll('.skill-flip-card'));
    cards.forEach((card) => {
      const id = card.getAttribute('data-skill-id');
      const cat = app.DATA.skillCategories.find((c) => c.id === id);
      const canvas = card.querySelector('.code-rain-canvas');
      const backContent = card.querySelector('.skill-back-content');
      const backBtn = card.querySelector('.skill-back-close');
      const detailFills = Array.from(card.querySelectorAll('.skill-detail-fill'));

      let cancelRain = null;
      let revealTimer = null;

      function revealBackDetails() {
        backContent.classList.add('revealed');
        detailFills.forEach((fill) => {
          fill.style.width = `${Number(fill.getAttribute('data-detail-width'))}%`;
        });
      }

      function setFlipped(next) {
        if (cancelRain) { cancelRain(); cancelRain = null; }
        if (revealTimer) { clearTimeout(revealTimer); revealTimer = null; }

        card.classList.toggle('is-flipped', next);
        card.setAttribute('aria-pressed', String(next));

        if (next) {
          if (prefersReducedMotion) {
            revealBackDetails();
            return;
          }
          backContent.classList.remove('revealed');
          detailFills.forEach((fill) => { fill.style.width = '0%'; });

          revealTimer = setTimeout(() => {
            cancelRain = startCodeRain(canvas, cat.rainTokens, () => {
              revealBackDetails();
            });
          }, 240);
        } else {
          backContent.classList.remove('revealed');
          detailFills.forEach((fill) => { fill.style.width = '0%'; });
        }
      }

      card.addEventListener('click', (e) => {
        if (e.target.closest('.skill-back-close')) return;
        setFlipped(!card.classList.contains('is-flipped'));
      });

      if (backBtn) {
        backBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          setFlipped(false);
          card.focus();
        });
      }

      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setFlipped(!card.classList.contains('is-flipped'));
        } else if (e.key === 'Escape' && card.classList.contains('is-flipped')) {
          setFlipped(false);
        }
      });
    });

    // Re-observe newly created .reveal cards
    if ('IntersectionObserver' in window && !prefersReducedMotion) {
      const rObs = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) { e.target.classList.add('visible'); rObs.unobserve(e.target); }
        });
      }, { threshold: 0.1 });
      cards.forEach((c) => rObs.observe(c));
    } else {
      cards.forEach((c) => c.classList.add('visible'));
    }
  };
})(window.ABPortfolio);
