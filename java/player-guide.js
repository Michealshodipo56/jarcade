(() => {
  'use strict';

  const guide = document.getElementById('igHelpModal');
  const trigger = document.getElementById('playerHelp');
  const menu = document.getElementById('playerMenu');
  const label = document.getElementById('playerGuideMode');
  const intro = document.getElementById('playerGuideIntro');
  const keys = document.getElementById('playerGuideKeys');
  const tip = document.getElementById('playerGuideTip');
  const toggleHint = document.getElementById('playerGuideSwitch');
  const params = new URLSearchParams(location.search);
  const pointer = params.get('touch') === '1';
  const jar = params.get('sourceJar') || params.get('jars') || '';
  const diamondRush = /(?:^|[/])diamond[_ -]?rush\.jar(?:$|[?#])/i.test(jar);
  let returnToControls = false;

  function row(key, meaning) {
    const heading = document.createElement('dt');
    const badge = document.createElement('kbd');
    badge.textContent = key;
    heading.append(badge);
    const detail = document.createElement('dd');
    detail.textContent = meaning;
    return [heading, detail];
  }

  function fill() {
    const adaptive = Boolean(window.JarcadeAdaptivePlayer?.enabled);
    const mode = document.body.dataset.inputMode || (pointer ? 'touch' : 'keypad');
    const touch = mode === 'touch';
    label.textContent = touch ? 'Touchscreen' : 'Phone keypad';
    let rows;
    if (touch) {
      intro.textContent = menu ? 'Use the controls drawn inside the game screen.' : 'Click or drag the controls drawn inside the game screen.';
      rows = [
        [menu ? 'Tap' : 'Click', 'Choose menus and use on-screen buttons.'],
        ['Hold or drag', 'Use the game’s on-screen joystick or aiming controls, if it has them.'],
      ];
    } else {
      intro.textContent = menu ? 'Use Jarcade’s buttons around the screen. Tapping the game itself won’t control keypad-only titles.' : 'Play with your keyboard or click the on-screen keypad.';
      rows = [
        [menu ? 'D-pad' : 'Arrow keys', 'Move or highlight a menu option.'],
        [menu ? 'OK' : 'Enter', 'Select or use the main action.'],
        [menu ? 'L / R' : adaptive ? 'L / R' : 'Q / E', 'Use the commands printed in the bottom corners of the game.'],
        [menu ? '0–9, ✱, #' : '0–9, * and #', 'Use number or special keys when the game asks for one.'],
      ];
    }
    keys.replaceChildren(...rows.flatMap(([key, meaning]) => row(key, meaning)));
    tip.hidden = !diamondRush;
    tip.textContent = diamondRush ? 'Diamond Rush: At the sound prompt, use the up and down arrows to choose, then press OK or Enter.' : '';
    toggleHint.hidden = !adaptive || (!touch && !menu);
    toggleHint.textContent = touch
      ? (menu ? 'No response? Open Menu → Keypad to bring up the phone buttons.' : 'No response? Select Keypad to show the phone buttons.')
      : 'Using a Bluetooth keyboard? Try the arrows and Enter.';
  }

  trigger.addEventListener('click', event => {
    if (guide.open) return;
    returnToControls = event.detail === 0;
    fill();
    if (menu) menu.open = false;
    // Preserve the marker read by the existing adaptive keyboard router.
    guide.classList.add('show');
    window.dispatchEvent(new Event('jarcade:help-open'));
    guide.showModal();
    guide.querySelector('.player-guide-body').scrollTop = 0;
    guide.querySelector('[autofocus]').focus({ preventScroll: true });
  });

  guide.addEventListener('close', () => {
    guide.classList.remove('show');
    const target = returnToControls ? menu?.querySelector('summary') || trigger : document.getElementById('canvas');
    if (target) {
      if (!returnToControls) target.tabIndex = -1;
      target.focus({ preventScroll: true });
    }
  });
  // Native dialog owns Escape. Wrap Tab within these two actions so a player
  // cannot accidentally land in browser chrome while reading the guide.
  guide.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const [first, last] = guide.querySelectorAll('[data-guide-close]');
    if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  });
  // Keys must not reach the emulator.
  for (const type of ['keydown', 'keyup']) {
    guide.addEventListener(type, event => event.stopPropagation());
  }
  guide.querySelectorAll('[data-guide-close]').forEach(button => button.addEventListener('click', () => guide.close()));
  let pressedBackdrop = false;
  const onBackdrop = event => {
    const box = guide.getBoundingClientRect();
    return event.target === guide && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom);
  };
  guide.addEventListener('pointerdown', event => { pressedBackdrop = onBackdrop(event); });
  guide.addEventListener('click', event => { if (pressedBackdrop && onBackdrop(event)) guide.close(); pressedBackdrop = false; });
})();
