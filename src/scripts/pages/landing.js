/**
 * JARCADE landing — cinematic intro + ambient motion + stacked deck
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

    requestAnimationFrame(() => {
      document.body.classList.add('is-ready');
      document.body.classList.remove('landing-boot');
    });

    const timeline = [
      { at: 90,   sel: '[data-anim="header"]' },
      { at: 220,  sel: '[data-anim="title1"]' },
      { at: 380,  sel: '[data-anim="title2"]' },
      { at: 440,  sel: '[data-anim="dots"]' },
      {
        at: 900,
        run() {
          const dots = document.querySelector('[data-anim="dots"]');
          if (dots) dots.classList.add('is-out');
        },
      },
      { at: 570,  sel: '[data-anim="actions"]' },
      { at: 680,  sel: '[data-anim="deck"]' },
      { at: 830,  sel: '[data-anim="scroll"]' },
      { at: 900,  sel: '[data-anim="stores"]' },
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

  /* ── Stacked card deck (click-only, physical bring-to-front) ─ */
  function initDeck() {
    const deck = document.getElementById('cardDeck');
    if (!deck) return;

    const cards = Array.from(deck.querySelectorAll('.deck-card'));
    if (cards.length !== 5) return;

    // order[0] = front, order[4] = furthest back
    let order = cards.slice();
    let busy = false;

    const STACK_TRANSFORMS = {
      0: 'translate3d(0, 0, 0) rotate(0deg) scale(1)',
      1: 'translate3d(28px, 10px, -20px) rotate(5deg) scale(0.97)',
      2: 'translate3d(54px, 18px, -40px) rotate(9deg) scale(0.94)',
      3: 'translate3d(78px, 26px, -60px) rotate(13deg) scale(0.91)',
      4: 'translate3d(100px, 34px, -80px) rotate(17deg) scale(0.88)',
    };

    const controls = document.getElementById('deckControls');
    const picks = cards.map((card) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', card.getAttribute('aria-label'));
      button.addEventListener('click', () => bringToFront(card));
      return button;
    });
    controls.append(...picks);
    controls.hidden = false;

    function applyStack() {
      order.forEach((card, stackIndex) => {
        card.dataset.stack = String(stackIndex);
        card.style.zIndex = String(5 - stackIndex);
        card.setAttribute('aria-pressed', String(stackIndex === 0));
        picks[cards.indexOf(card)].setAttribute('aria-pressed', String(stackIndex === 0));
      });
    }

    applyStack();

    function liftPath(fromStack) {
      const x = 28 + fromStack * 24 + 70;
      const y = -48 - fromStack * 4;
      const rot = 8 + fromStack * 2;
      return `translate3d(${x}px, ${y}px, 40px) rotate(${rot}deg) scale(1.06)`;
    }

    function bringToFront(clicked) {
      const fromIndex = order.indexOf(clicked);
      if (fromIndex <= 0 || busy) return;

      busy = true;
      deck.classList.add('is-busy');

      const oldFront = order[0];

      // clicked → front; previous front → bottom; middle keeps relative order
      order.splice(fromIndex, 1);
      order.shift();
      order.unshift(clicked);
      order.push(oldFront);

      if (prefersReduced) {
        order.forEach((card) => {
          card.style.transform = '';
        });
        applyStack();
        busy = false;
        deck.classList.remove('is-busy');
        return;
      }

      // Phase 1 — lift clicked card out of the deck
      clicked.classList.add('is-lifting');
      oldFront.classList.add('is-retreating');
      clicked.style.zIndex = '30';
      clicked.style.transition = 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.22s ease';
      clicked.style.transform = liftPath(fromIndex);

      // Phase 2 — settle into new stack positions
      window.setTimeout(() => {
        applyStack();

        clicked.style.transition =
          'transform 0.65s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.45s ease, border-color 0.35s ease, opacity 0.45s ease';
        oldFront.style.transition =
          'transform 0.65s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.45s ease, border-color 0.35s ease, opacity 0.45s ease';

        // Clear inline transform so data-stack CSS drives the settle
        clicked.style.transform = '';
        oldFront.style.transform = '';
        order.forEach((card) => {
          if (card !== clicked && card !== oldFront) card.style.transform = '';
        });

        window.setTimeout(() => {
          clicked.classList.remove('is-lifting');
          oldFront.classList.remove('is-retreating');
          order.forEach((card) => {
            card.style.transition = '';
            card.style.transform = '';
          });
          applyStack();
          busy = false;
          deck.classList.remove('is-busy');
        }, 680);
      }, 220);
    }

    cards.forEach((card) => {
      card.addEventListener('click', () => bringToFront(card));
    });
  }

  function init() {
    runIntro();
    initParticles();
    initParallax();
    initScrollRing();
    initDeck();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
