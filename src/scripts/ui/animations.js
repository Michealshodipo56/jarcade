/**
 * JARCADE — minimal motion (performance-safe)
 * Heavy effects disabled by default — they caused GPU freezes on many laptops.
 */
(function () {
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let revealObserver = null;

  function createRevealObserver() {
    return new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        });
      },
      { rootMargin: '0px 0px -4% 0px', threshold: 0.08 }
    );
  }

  function markForReveal(el, index = 0) {
    if (!el || el.dataset.revealObserved) return;
    el.classList.add('reveal-up');
    el.style.setProperty('--reveal-i', String(index % 8));
    el.dataset.revealObserved = '1';
    if (prefersReduced) {
      el.classList.add('is-visible');
      return;
    }
    // Show immediately when already on-screen (upload hero, first sections, etc.)
    const rect = el.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight;
    if (rect.top < vh * 0.98 && rect.bottom > 0) {
      el.classList.add('is-visible');
      return;
    }
    revealObserver.observe(el);
  }

  function observeReveals(root = document) {
    if (!revealObserver) revealObserver = createRevealObserver();

    const scope = root instanceof Element ? root : document;
    // Sections that already have .reveal-up in the markup (upload, help-adjacent layout, etc.)
    scope.querySelectorAll('.reveal-up').forEach((el, i) => markForReveal(el, i));
    scope.querySelectorAll('.type, .games-category-section, .slideshow-container').forEach((el) => markForReveal(el));
    scope.querySelectorAll('.scroll .game, .cards-grid .game').forEach((el, i) => {
      if (el.classList.contains('card-entering')) return;
      markForReveal(el, i);
    });
  }

  function init() {
    if (!revealObserver) revealObserver = createRevealObserver();
    // Observe before flipping body to jarcade-ready so above-the-fold
    // .reveal-up sections are not left invisible for a frame.
    observeReveals();
    document.body.classList.add('jarcade-ready');
  }

  window.JarcadeAnimations = {
    refresh: observeReveals,
    init,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
