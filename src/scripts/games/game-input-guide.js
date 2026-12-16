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

    // Lead with the first thing to do, then show the equivalent keyboard inputs.
    const primary = el('div', 'info-control-primary');
    const illustration = el('div', 'info-control-illustration ' + (touchscreen ? 'is-touch' : 'is-keypad'));
    illustration.setAttribute('aria-hidden', 'true');
    if (touchscreen) {
      const screen = el('span', 'info-control-screen');
      screen.append(el('span', 'info-control-target'), el('i', 'fa-solid fa-hand-pointer info-control-hand'));
      illustration.append(screen);
    } else {
      for (const [position, glyph] of [['up','↑'], ['left','←'], ['ok','OK'], ['right','→'], ['down','↓']]) {
        illustration.append(el('span', 'info-dpad-key dpad-' + position, glyph));
      }
    }

    const copy = el('div', 'info-control-copy');
    const mode = touchscreen ? 'Native touch' : input.touch === false ? 'Keypad game' : 'Recommended start';
    const title = touchscreen ? (phone ? 'Tap the game screen' : 'Click the game screen') : 'Use the on-screen keypad';
    const instruction = touchscreen
      ? (phone ? 'Tap or swipe directly on the game, not the buttons around it. On desktop, use your mouse.' : 'Click or drag directly on the game. On a phone, tap or swipe.')
      : 'Use the arrows to move or navigate and OK to select. L and R match the actions shown at the bottom of the game.';
    copy.append(el('span', 'info-control-mode', mode), el('h4', 'info-control-title', title), el('p', 'info-control-instruction', instruction));
    if (input.touch === null) copy.append(el('p', 'info-control-caveat', 'Touch support hasn’t been verified for this build.'));
    primary.append(illustration, copy);
    grid.append(primary);

    if (input.gameTip) {
      const tip = el('p', 'info-control-tip');
      tip.append(el('strong', '', 'For this game: '), document.createTextNode(input.gameTip));
      grid.append(tip);
    }

    const keyboard = el('div', 'info-control-keyboard');
    keyboard.append(el('h4', 'info-control-keyboard-title', 'Playing with a keyboard?'));
    const keys = el('ul', 'info-control-key-list');
    for (const [key, action] of [['↑ ↓ ← →','Move'], ['Enter','Select'], ['L / R','Soft keys'], ['0–9 · * #','Number and symbol keys']]) {
      const li = el('li', '');
      li.append(el('kbd', '', key), el('span', '', action));
      keys.append(li);
    }
    keyboard.append(keys);
    if (touchscreen && !input.acceptsKeys) {
      keyboard.append(el('p', 'info-control-caveat', 'These keys work only if the game supports them. Use the screen for touch-only actions.'));
    }
    grid.append(keyboard);

    if (note) {
      note.hidden = false;
      note.textContent = phone ? 'While playing, find the keypad under Menu → Keypad.' : 'While playing, select Keypad to show the on-screen buttons.';
    }
  }
  root.JarcadeGameInput = { details: gameInputDetails, render: renderGameInput };
})(window);
