/**
 * Featured game cover deck on the Jarcade landing page.
 */
(function () {
  'use strict';

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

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

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDeck);
  } else {
    initDeck();
  }
})();
