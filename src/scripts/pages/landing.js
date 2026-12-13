/**
 * Pointer motion and featured game covers on the Jarcade landing page.
 */
(function () {
  'use strict';

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function initArtworkMotion() {
    const hero = document.getElementById('landing');
    const artwork = hero?.querySelector('.landing-artwork');
    if (!artwork) return;

    const canMove = window.matchMedia(
      '(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)'
    );
    let frame = 0;
    let pointerX = 0;
    let pointerY = 0;

    function moveArtwork() {
      frame = 0;
      const bounds = hero.getBoundingClientRect();
      const x = (0.5 - (pointerX - bounds.left) / bounds.width) * 36;
      const y = (0.5 - (pointerY - bounds.top) / bounds.height) * 24;
      artwork.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
    }

    function centerArtwork() {
      cancelAnimationFrame(frame);
      frame = 0;
      artwork.style.removeProperty('transform');
    }

    hero.addEventListener('pointermove', (event) => {
      if (!canMove.matches || event.pointerType !== 'mouse') return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (!frame) frame = requestAnimationFrame(moveArtwork);
    }, { passive: true });
    hero.addEventListener('pointerleave', centerArtwork);
    window.addEventListener('blur', centerArtwork);
    canMove.addEventListener('change', centerArtwork);
  }

  function initDeck() {
    const deck = document.getElementById('cardDeck');
    if (!deck) return;

    const cards = Array.from(deck.querySelectorAll('.deck-card'));
    if (cards.length !== 5) return;

    // order[0] = front, order[4] = furthest back
    let order = cards.slice();
    let busy = false;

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

      const oldFront = order[0];

      // clicked → front; previous front → bottom; middle keeps relative order
      order.splice(fromIndex, 1);
      order.shift();
      order.unshift(clicked);
      order.push(oldFront);

      if (reducedMotion.matches) {
        applyStack();
        return;
      }

      busy = true;
      deck.classList.add('is-busy');
      clicked.classList.add('is-lifting');
      clicked.style.transform = liftPath(fromIndex);

      window.setTimeout(() => {
        applyStack();
        clicked.classList.remove('is-lifting');
        clicked.style.transform = '';

        window.setTimeout(() => {
          busy = false;
          deck.classList.remove('is-busy');
        }, 380);
      }, 160);
    }

    cards.forEach((card) => {
      card.addEventListener('click', () => bringToFront(card));
    });
  }

  function init() {
    initArtworkMotion();
    initDeck();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
