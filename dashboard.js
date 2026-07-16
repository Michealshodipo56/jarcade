/**
 * JARCADE dashboard — particles + soft hero slideshow
 */
(function () {
  'use strict';

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isCoarse = window.matchMedia('(pointer: coarse)').matches;

  const SLIDE_META = [
    { title: 'God of War', sub: 'Epic Norse action — classic J2ME betrayal awaits.', badge: 'Trending' },
    { title: 'Gangstar Rio', sub: 'Open-world crime in the city of saints.', badge: 'Classic' },
    { title: 'Dark Knight', sub: 'Save Gotham in this mobile legend.', badge: 'Action' },
    { title: 'Featured Hit', sub: 'Rediscover the golden age of Java gaming.', badge: 'Featured' },
    { title: 'PES 2020', sub: 'Pro Evolution Soccer — mobile football glory.', badge: 'Sports' },
    { title: 'Asphalt 6', sub: 'Adrenaline racing, rebuilt for the browser.', badge: 'Racing' },
    { title: 'Arcade Classic', sub: 'Pure nostalgia, zero installs.', badge: 'Arcade' },
    { title: 'Strategy Pick', sub: 'Think fast. Play forever.', badge: 'Strategy' },
    { title: 'Adventure', sub: 'Stories that defined an era of mobile.', badge: 'Adventure' },
    { title: 'Call of Duty 2', sub: 'WWII mobile warfare, in your browser.', badge: 'Shooter' },
  ];

  function initParticles() {
    const canvas = document.getElementById('dashParticleCanvas');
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

  function ensureOverlay(slide, index) {
    if (slide.querySelector('.slide-overlay')) return;

    const meta = SLIDE_META[index] || SLIDE_META[0];
    const overlay = document.createElement('div');
    overlay.className = 'slide-overlay';
    overlay.innerHTML = `
      <span class="slide-badge">${meta.badge}</span>
      <h2 class="slide-title">${meta.title}</h2>
      <p class="slide-sub">${meta.sub}</p>
      <button type="button" class="slide-cta" data-slide-cta>
        <i class="fa-solid fa-play" aria-hidden="true"></i>
        Play Now
      </button>
    `;
    slide.appendChild(overlay);

    const cta = overlay.querySelector('[data-slide-cta]');
    if (cta) {
      cta.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const trending = document.getElementById('trending');
        if (trending) {
          trending.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
        }
      });
    }
  }

  function initHeroSlideshow() {
    const container = document.querySelector('.slideshow-container');
    if (!container) return;

    const slides = Array.from(container.querySelectorAll('.mySlides'));
    const bars = Array.from(container.querySelectorAll('.slide-bar'));
    if (!slides.length) return;

    slides.forEach((slide, i) => ensureOverlay(slide, i));

    let index = 0;
    let timer = 0;
    const DURATION = prefersReduced ? 6000 : 4000;

    function show(i) {
      slides.forEach((slide, n) => {
        slide.classList.toggle('is-active', n === i);
        slide.style.display = '';
      });
      bars.forEach((bar, n) => {
        bar.classList.remove('active');
        const fill = bar.querySelector('.slide-bar-fill');
        if (fill) {
          fill.style.animation = 'none';
          // force reflow so animation can restart
          void fill.offsetWidth;
          fill.style.animation = '';
        }
        if (n === i) bar.classList.add('active');
      });
      index = i;
    }

    function next() {
      show((index + 1) % slides.length);
      timer = window.setTimeout(next, DURATION);
    }

    // Override legacy slideshow.js interval by freezing its display toggles
    // after we take over with crossfade classes.
    show(0);
    timer = window.setTimeout(next, DURATION);

    container.addEventListener('mouseenter', () => {
      if (timer) {
        clearTimeout(timer);
        timer = 0;
      }
    });

    container.addEventListener('mouseleave', () => {
      if (!timer) timer = window.setTimeout(next, DURATION);
    });
  }

  function softReady() {
    requestAnimationFrame(() => {
      document.body.classList.add('is-ready');
    });
  }

  function initPopularNav() {
    const track = document.getElementById('popularScroll');
    const prev = document.getElementById('prevPopularBtn');
    const next = document.getElementById('nextPopularBtn');
    if (!track) return;

    const step = () => Math.min(320, Math.max(180, track.clientWidth * 0.7));

    if (prev) {
      prev.addEventListener('click', () => {
        track.scrollBy({ left: -step(), behavior: prefersReduced ? 'auto' : 'smooth' });
      });
    }
    if (next) {
      next.addEventListener('click', () => {
        track.scrollBy({ left: step(), behavior: prefersReduced ? 'auto' : 'smooth' });
      });
    }
  }

  function initTabs() {
    const tabs = document.querySelectorAll('.dash-tab');
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        tabs.forEach((t) => t.classList.remove('is-active'));
        tab.classList.add('is-active');
      });
    });
  }

  function init() {
    softReady();
    initParticles();
    initPopularNav();
    initTabs();
    window.setTimeout(initHeroSlideshow, 80);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
