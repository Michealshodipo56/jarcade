/**
 * JARCADE landing — cinematic intro + ambient motion
 * Style matched to the Froze Verse-style reference reel:
 * focus-pull open → staggered UI reveal → particles / bloom / parallax
 */
(function () {
  'use strict';

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isCoarse = window.matchMedia('(pointer: coarse)').matches;

  function reveal(selector) {
    const el = document.querySelector(selector);
    if (el) el.classList.add('is-in');
    return el;
  }

  function runIntro() {
    if (prefersReduced) {
      document.body.classList.remove('landing-boot');
      document.body.classList.add('is-ready');
      document.querySelectorAll('.anim-el').forEach((el) => el.classList.add('is-in'));
      const dots = document.querySelector('[data-anim="dots"]');
      if (dots) dots.classList.add('is-out');
      return;
    }

    // Focus pull: blur clears, bloom softens
    requestAnimationFrame(() => {
      document.body.classList.add('is-ready');
      document.body.classList.remove('landing-boot');
    });

    const timeline = [
      { at: 550,  sel: '[data-anim="header"]' },
      { at: 900,  sel: '[data-anim="title1"]' },
      { at: 1180, sel: '[data-anim="title2"]' },
      { at: 1450, sel: '[data-anim="dots"]' },
      {
        at: 2100,
        run() {
          const dots = document.querySelector('[data-anim="dots"]');
          if (dots) dots.classList.add('is-out');
        },
      },
      { at: 2300, sel: '[data-anim="actions"]' },
      { at: 2650, sel: '[data-anim="scroll"]' },
      { at: 2800, sel: '[data-anim="stores"]' },
    ];

    timeline.forEach((step) => {
      setTimeout(() => {
        if (step.sel) reveal(step.sel);
        if (typeof step.run === 'function') step.run();
      }, step.at);
    });
  }

  /* ── Floating dust / ember particles ───────────────────── */
  function initParticles() {
    const canvas = document.getElementById('particleCanvas');
    if (!canvas || prefersReduced) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let raf = 0;
    const count = isCoarse ? 42 : 78;
    const particles = [];

    function resize() {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    }

    function spawn(p, fromTop) {
      p.x = Math.random() * w;
      p.y = fromTop ? Math.random() * h : h + Math.random() * 40;
      p.r = Math.random() * 1.8 + 0.4;
      p.vx = (Math.random() - 0.5) * 0.25;
      p.vy = -(Math.random() * 0.35 + 0.08);
      p.alpha = Math.random() * 0.45 + 0.15;
      p.warm = Math.random() > 0.62;
      p.twinkle = Math.random() * Math.PI * 2;
    }

    for (let i = 0; i < count; i++) {
      const p = {};
      spawn(p, true);
      particles.push(p);
    }

    function tick() {
      raf = requestAnimationFrame(tick);
      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.twinkle += 0.03;

        if (p.y < -10 || p.x < -20 || p.x > w + 20) spawn(p, false);

        const a = p.alpha * (0.65 + 0.35 * Math.sin(p.twinkle));
        ctx.beginPath();
        ctx.fillStyle = p.warm
          ? `rgba(255, 204, 0, ${a})`
          : `rgba(125, 211, 252, ${a})`;
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();

        if (p.r > 1.2) {
          ctx.beginPath();
          ctx.fillStyle = p.warm
            ? `rgba(255, 204, 0, ${a * 0.25})`
            : `rgba(56, 189, 248, ${a * 0.28})`;
          ctx.arc(p.x, p.y, p.r * 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    resize();
    window.addEventListener('resize', resize, { passive: true });
    raf = requestAnimationFrame(tick);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else if (!raf) {
        raf = requestAnimationFrame(tick);
      }
    });
  }

  /* ── Mouse parallax on background ──────────────────────── */
  function initParallax() {
    if (prefersReduced || isCoarse) return;

    let tx = 0;
    let ty = 0;
    let cx = 0;
    let cy = 0;
    let raf = 0;

    function apply() {
      raf = 0;
      cx += (tx - cx) * 0.06;
      cy += (ty - cy) * 0.06;
      document.documentElement.style.setProperty('--parallax-x', `${cx.toFixed(2)}px`);
      document.documentElement.style.setProperty('--parallax-y', `${cy.toFixed(2)}px`);
      if (Math.abs(tx - cx) > 0.05 || Math.abs(ty - cy) > 0.05) {
        raf = requestAnimationFrame(apply);
      }
    }

    window.addEventListener(
      'mousemove',
      (e) => {
        const nx = (e.clientX / window.innerWidth - 0.5) * 2;
        const ny = (e.clientY / window.innerHeight - 0.5) * 2;
        tx = nx * -18;
        ty = ny * -12;
        if (!raf) raf = requestAnimationFrame(apply);
      },
      { passive: true }
    );
  }

  function initScrollRing() {
    const ring = document.querySelector('.scroll-ring');
    if (!ring) return;
    ring.addEventListener('click', (e) => {
      e.preventDefault();
      document.getElementById('more')?.scrollIntoView({ behavior: 'smooth' });
    });
  }

  function init() {
    runIntro();
    initParticles();
    initParallax();
    initScrollRing();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
