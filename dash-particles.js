/**
 * JARCADE — shared floating particle canvas (dashboard / profile / notifications)
 */
(function (global) {
  'use strict';

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isCoarse = window.matchMedia('(pointer: coarse)').matches;

  function init(canvasId) {
    const canvas = document.getElementById(canvasId || 'dashParticleCanvas');
    if (!canvas || prefersReduced) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let raf = 0;
    const count = isCoarse ? 36 : 64;
    const particles = [];

    function resize() {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    }

    function spawn(p, fromTop) {
      p.x = Math.random() * w;
      p.y = fromTop ? Math.random() * h : h + Math.random() * 40;
      p.r = Math.random() * 1.7 + 0.35;
      p.vx = (Math.random() - 0.5) * 0.22;
      p.vy = -(Math.random() * 0.32 + 0.06);
      p.alpha = Math.random() * 0.4 + 0.12;
      p.warm = Math.random() > 0.68;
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
        p.twinkle += 0.028;

        if (p.y < -10 || p.x < -20 || p.x > w + 20) spawn(p, false);

        const a = p.alpha * (0.65 + 0.35 * Math.sin(p.twinkle));
        ctx.beginPath();
        ctx.fillStyle = p.warm
          ? `rgba(255, 204, 0, ${a})`
          : `rgba(125, 211, 252, ${a})`;
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();

        if (p.r > 1.15) {
          ctx.beginPath();
          ctx.fillStyle = p.warm
            ? `rgba(255, 204, 0, ${a * 0.22})`
            : `rgba(56, 189, 248, ${a * 0.26})`;
          ctx.arc(p.x, p.y, p.r * 3, 0, Math.PI * 2);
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

  global.JarcadeDashParticles = { init };
})(window);
