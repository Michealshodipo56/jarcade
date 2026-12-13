/* Share spatial navigation between arrow keys and standard-mapped controllers. */
(() => {
  'use strict';

  const selector = 'a[href], button, input, select, textarea, [tabindex]';
  const search = document.getElementById('headerSearchInput');
  const drawer = document.getElementById('arc-drawer');
  const menu = document.getElementById('arc-menu-button');
  const hint = document.getElementById('arc-input-hint');
  const frame = document.querySelector('.arc-frame');
  const sidebar = document.querySelector('.arc-sidebar');
  const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const modals = new Set([document.getElementById('choiceModal'), document.getElementById('infoModal'), document.getElementById('editProfileModal')].filter(Boolean));
  let modal = null;
  let returnFocus = null;
  let spatialFocus = null;
  let showingPadHint = false;

  const isTextInput = (element) => element?.matches('input, textarea, select, [contenteditable="true"]');

  function focusable(root = document) {
    return Array.from(root.querySelectorAll(selector)).filter((element) => (
      element.tabIndex >= 0 && !element.disabled &&
      !element.closest('[inert], [aria-hidden="true"], .is-unavailable, [aria-disabled="true"]') &&
      element.getClientRects().length && getComputedStyle(element).visibility === 'visible'
    ));
  }

  function focusSpatial(element) {
    spatialFocus?.classList.remove('arc-input-focus');
    spatialFocus = element;
    element.classList.add('arc-input-focus');
    element.focus({ preventScroll: true });
    element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function move(direction) {
    const candidates = focusable(drawer.open ? drawer : modal || document);
    const focused = document.activeElement;
    if (!candidates.length) return;
    if (!candidates.includes(focused)) {
      const first = candidates.find((item) => item.id === 'arc-feature-play') || candidates[0];
      focusSpatial(first);
      return;
    }

    const origin = focused.getBoundingClientRect();
    const [x, y] = directions[direction];
    let best;
    let bestScore = Infinity;
    for (const element of candidates) {
      if (element === focused) continue;
      const box = element.getBoundingClientRect();
      const dx = (box.left + box.right - origin.left - origin.right) / 2;
      const dy = (box.top + box.bottom - origin.top - origin.bottom) / 2;
      const forward = dx * x + dy * y;
      if (forward < 5) continue;
      const cross = Math.abs(dx * y + dy * x);
      const overlaps = x
        ? box.bottom > origin.top && box.top < origin.bottom
        : box.right > origin.left && box.left < origin.right;
      const score = Math.hypot(forward, cross * (overlaps ? 1 : 2.3)) + (overlaps ? 0 : 25);
      if (score < bestScore) {
        bestScore = score;
        best = element;
      }
    }
    if (best) focusSpatial(best);
  }

  function syncModal() {
    const next = Array.from(modals).find((item) => item.matches('.show, .profile-edit-modal.is-open')) || null;
    if (modal === next) return;
    if (!modal && next) returnFocus = document.activeElement;
    modal = next;
    frame.inert = !!modal;
    sidebar.inert = !!modal;
    if (modal) {
      if (!modal.contains(document.activeElement)) {
        const first = modal.querySelector('.info-play-btn, #editDisplayName') || focusable(modal)[0];
        first?.focus();
      }
    } else {
      if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
      returnFocus = null;
    }
  }

  function goBack() {
    if (drawer.open) drawer.close();
    else if (modal?.id === 'infoModal') window.closeInfoModal();
    else if (modal?.id === 'choiceModal') window.closeChoiceModal();
    else if (modal) modal.querySelector('button[data-report-close], [data-confirm-cancel], button[data-edit-close]')?.click();
    else if (search?.value) {
      search.value = '';
      search.dispatchEvent(new Event('input', { bubbles: true }));
      search.focus();
    } else {
      window.scrollTo(0, 0);
      const first = focusable(frame)[0];
      if (first) focusSpatial(first);
    }
  }

  const classObserver = new MutationObserver(syncModal);
  function observeModal(element) {
    if (!element) return;
    modals.add(element);
    classObserver.observe(element, { attributes: true, attributeFilter: ['class'] });
  }
  modals.forEach(observeModal);
  observeModal(document.getElementById('reportGameModal'));
  observeModal(document.getElementById('confirmModal'));
  new MutationObserver((records) => {
    for (const record of records) {
      for (const element of record.addedNodes) {
        if (element instanceof Element && element.matches('.report-modal, .confirm-modal')) observeModal(element);
      }
    }
    syncModal();
  }).observe(document.body, { childList: true });

  menu.addEventListener('click', () => drawer.showModal());
  drawer.addEventListener('close', () => {
    if (!modal) menu.focus();
  });
  document.getElementById('arc-drawer-signout').addEventListener('click', () => {
    drawer.close();
    menu.focus();
    window.toggleLogin();
  });
  drawer.addEventListener('click', (event) => {
    const bounds = drawer.getBoundingClientRect();
    if (event.target === drawer && event.clientX > bounds.right) drawer.close();
  });
  window.matchMedia('(min-width: 821px)').addEventListener('change', (event) => {
    if (event.matches && drawer.open) drawer.close();
  });

  document.addEventListener('focusin', (event) => {
    if (spatialFocus && event.target !== spatialFocus) {
      spatialFocus.classList.remove('arc-input-focus');
      spatialFocus = null;
    }
  });
  document.addEventListener('pointerdown', () => {
    spatialFocus?.classList.remove('arc-input-focus');
    spatialFocus = null;
  });

  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Tab' && modal && !drawer.open) {
      const items = focusable(modal);
      const index = items.indexOf(document.activeElement);
      if (items.length && (index < 0 || (event.shiftKey ? index === 0 : index === items.length - 1))) {
        event.preventDefault();
        (event.shiftKey ? items.at(-1) : items[0]).focus();
      }
    }
    if (event.key === 'Escape' && modal && !drawer.open) {
      event.preventDefault();
      goBack();
    }
    if (isTextInput(event.target)) return;
    if (event.key === '/' && search && !modal && !drawer.open) {
      event.preventDefault();
      search.focus();
    }
    if (directions[event.key] && !event.target.closest('[role=tablist]')) {
      event.preventDefault();
      move(event.key);
    }
  });

  const PAD_INTERVAL = 65;
  const STICK_DEADZONE = .63;
  const PAD_REPEAT = 185;
  const PAD_INITIAL_REPEAT = 300;
  let padTimer;
  let lastDirection = '';
  let repeatAt = 0;
  let lastConfirm = false;
  let lastBack = false;

  function standardPad() {
    return Array.from(navigator.getGamepads?.() || []).find((pad) => pad?.connected && pad.mapping === 'standard');
  }

  function padDirection(pad) {
    const dpad = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].find((_, index) => pad.buttons[12 + index]?.pressed);
    if (dpad) return dpad;
    const [x = 0, y = 0] = pad.axes;
    if (Math.max(Math.abs(x), Math.abs(y)) < STICK_DEADZONE) return '';
    if (Math.abs(x) > Math.abs(y)) return x < 0 ? 'ArrowLeft' : 'ArrowRight';
    return y < 0 ? 'ArrowUp' : 'ArrowDown';
  }

  function updatePadHint(connected) {
    if (showingPadHint === connected) return;
    showingPadHint = connected;
    hint.innerHTML = connected
      ? '<kbd>D-pad</kbd> Navigate <kbd>A</kbd> Select <kbd>B</kbd> Back'
      : '<kbd>↑ ↓ ← →</kbd> Navigate <kbd>↵</kbd> Select';
  }

  function stopPad() {
    window.clearInterval(padTimer);
    padTimer = undefined;
    lastDirection = '';
    lastConfirm = false;
    lastBack = false;
    updatePadHint(false);
  }

  function pollPad() {
    const pad = standardPad();
    if (!pad || document.hidden) {
      stopPad();
      return;
    }
    const direction = padDirection(pad);
    const now = performance.now();
    const changed = direction !== lastDirection;
    if (direction && (changed || now >= repeatAt)) {
      move(direction);
      repeatAt = now + (changed ? PAD_INITIAL_REPEAT : PAD_REPEAT);
    }
    lastDirection = direction;

    const confirm = !!pad.buttons[0]?.pressed;
    const back = !!pad.buttons[1]?.pressed;
    if (back && !lastBack) goBack();
    else if (confirm && !lastConfirm) {
      const active = document.activeElement;
      const scope = drawer.open ? drawer : modal || document;
      if (focusable(scope).includes(active)) active.click();
      else move('ArrowDown');
    }
    lastConfirm = confirm;
    lastBack = back;
  }

  function startPad() {
    if (padTimer || document.hidden || !standardPad()) return;
    updatePadHint(true);
    padTimer = window.setInterval(pollPad, PAD_INTERVAL);
  }

  window.addEventListener('gamepadconnected', startPad);
  window.addEventListener('gamepaddisconnected', pollPad);
  window.addEventListener('pageshow', startPad);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopPad();
    else startPad();
  });
  startPad();
})();
