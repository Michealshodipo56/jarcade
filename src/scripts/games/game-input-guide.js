(function (root) {
  'use strict';
  function gameInputDetails(game) {
    const controls = new Set((game.controls || []).map(value => String(value).toLowerCase()));
    const reportedTouch = typeof game.touch === 'boolean' ? game.touch : null;
    const acceptsKeys = ['keyboard', 'gamepad', 'virtual-keypad', 'keypad'].some(item => controls.has(item));
    // Device availability does not establish native touch support.
    const touch = reportedTouch ?? (controls.has('touch') ? true : null);
    return {
      touch,
      acceptsKeys,
      status: touch === true ? 'yes' : touch === false ? 'no' : 'unknown',
      icon: touch === true ? 'fa-hand-pointer' : touch === false ? 'fa-keyboard' : 'fa-circle-question',
      label: touch === true ? 'Native touch' : touch === false ? 'Keypad controls' : 'Not verified',
      gameTip: typeof game.controlHint === 'string' ? game.controlHint : '',
    };
  }

  function renderGameInput(input, platform, grid, note) {
    if (!grid) return;
    grid.replaceChildren();

    const el = (tag, className, value) => {
      const node = document.createElement(tag);
      node.className = className;
      if (value) node.textContent = value;
      return node;
    };
    const phone = platform === 'mobile';
    const touchscreen = input.touch === true;

    const primary = el('div', 'info-control-primary');
    const copy = el('div', 'info-control-copy');
    const title = touchscreen
      ? (phone ? 'Play by touching the screen' : 'Play with your mouse')
      : (phone ? 'Play with the on-screen keypad' : 'Play with your keyboard');
    const instruction = touchscreen
      ? (phone ? 'Tap the game itself. Swipe when the game asks you to.' : 'Click inside the game. Drag to perform a swipe.')
      : (phone ? 'Use the arrows to move and OK to select.' : 'Use the arrow keys to move and Enter to select.');

    copy.append(el('h4', 'info-control-title', title), el('p', 'info-control-instruction', instruction));
    if (input.touch === null) {
      copy.append(el('p', 'info-control-caveat', 'Touch support for this version is unverified.'));
    }
    primary.append(copy);
    grid.append(primary);

    if (input.gameTip) {
      const tip = el('div', 'info-control-tip');
      tip.append(el('h5', 'info-control-tip-title', 'For this game'), el('p', '', input.gameTip));
      grid.append(tip);
    }

    const keyboard = el('details', 'info-control-keyboard');
    const summary = el('summary', 'info-control-keyboard-title');
    summary.append(el('span', '', 'Desktop keyboard'), el('span', 'info-control-keyboard-action', 'Show keys'));
    keyboard.append(summary);
    keyboard.addEventListener('toggle', () => {
      summary.lastElementChild.textContent = keyboard.open ? 'Hide keys' : 'Show keys';
    });

    const keyBody = el('div', 'info-control-keyboard-body');
    const keys = el('ul', 'info-control-key-list');
    for (const [key, action] of [['↑ ↓ ← →', 'Move or navigate'], ['Enter', 'Select / OK'], ['L / R', 'Left / right menu actions'], ['0–9 · * #', 'Number pad when the game uses it']]) {
      const li = el('li', '');
      li.append(el('kbd', '', key), el('span', '', action));
      keys.append(li);
    }
    keyBody.append(keys);
    if (touchscreen) {
      keyBody.append(el('p', 'info-control-caveat', 'Keys work only for actions this game maps to a keypad. Touch-only actions use the screen or mouse.'));
    }
    keyboard.append(keyBody);
    grid.append(keyboard);

    if (note) {
      note.hidden = false;
      note.textContent = touchscreen
        ? (phone ? 'On desktop, use your mouse for touch controls.' : 'On phones, tap or swipe directly on the game.')
        : (phone ? 'Missing the keypad? Open Menu, then choose Keypad.' : 'Prefer on-screen buttons? Choose Keypad while playing.');
    }
  }
  root.JarcadeGameInput = { details: gameInputDetails, render: renderGameInput };
})(window);
