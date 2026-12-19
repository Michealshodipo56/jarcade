(function () {
  'use strict';

  const params = new URLSearchParams(window.location.search);
  const enabled = params.get('adaptive') === '1';
  const archiveLaunch = params.has('localjar') && params.get('archiveProfile') === '1';
  const archiveRotation = params.has('archiveRotation') ? Number(params.get('archiveRotation')) : null;
  const rotations = [0, 90, 180, 270];
  const sharedKeys = {
    ArrowUp: -1, ArrowDown: -2, ArrowLeft: -3, ArrowRight: -4, Enter: -5,
    l: -6, q: -6, SoftLeft: -6, r: -7, e: -7, SoftRight: -7, Backspace: -7,
    '*': 42, '#': 35,
  };
  const fingerprint = params.get('archiveFingerprint') || '';
  const storageId = (archiveLaunch && /^[a-f0-9]{64}$/.test(fingerprint) ? 'sha256:' + fingerprint : '') || params.get('localjar') || params.get('cachedJarKey') || params.get('sourceJar') || params.get('jars');
  // A previously opened launcher may not know a newly reviewed JAR yet.
  // Resolve its display defaults here, and do not reuse overrides saved before
  // this exact archive profile existed. New manual settings still persist.
  const knownArchive = archiveLaunch
    ? window.JarcadeUploadPlayback?.exactDisplayProfile?.(fingerprint) : null;
  const profileRevision = knownArchive
    ? ':verified-' + [knownArchive.sizeKey, knownArchive.rotation, knownArchive.touch].join('-') : '';
  const storageKey = 'jarcade:adaptive-player:' + storageId + profileRevision;
  let saved = {};
  if (enabled && storageId) {
    try { saved = JSON.parse(localStorage.getItem(storageKey)) || {}; } catch { /* Storage is optional. */ }
  }

  function sizeToken(...hints) {
    const profiles = window.JarcadeDisplayProfiles;
    for (const hint of hints) {
      const key = profiles.parseSize(hint);
      const dimensions = key.split('x').map(Number);
      if (dimensions.length === 2 && dimensions.every(value => value >= 64 && value <= 2048)) {
        return 'size-' + key;
      }
    }
    return null;
  }

  function resolve(manifest = {}) {
    const jar = params.get('sourceJar') || params.get('jars') || params.get('localjar');
    const profile = archiveLaunch ? {} : window.JarcadeDisplayProfiles.resolve({ jar, platform: window.JarcadeDisplayProfiles.currentPlatform() });
    const tags = new Map(Object.entries(manifest).map(([name, value]) => [name.toLowerCase(), value]));
    const lcdWidth = tags.get('lge-midlet-targetlcd-width');
    const lcdHeight = tags.get('lge-midlet-targetlcd-height');
    const profileSize = sizeToken(
      knownArchive?.sizeKey,
      profile.overridden && profile.canvasSize,
      params.get('canvasSize'),
      tags.get('nokia-midlet-original-display-size'),
      lcdWidth && lcdHeight && lcdWidth + 'x' + lcdHeight,
      tags.get('nokia-midlet-target-display-size'),
      !archiveLaunch && jar,
    );
    const selectedSize = profileSize || (tags.get('nokia-midlet-app-orientation')?.toLowerCase() === 'landscape' ? 'size-320x240' : 'size-240x320');
    const touch = typeof knownArchive?.touch === 'boolean'
      ? (knownArchive.touch ? '1' : '0')
      : params.get('touch') ?? (tags.get('midlet-touch-support')?.toLowerCase() === 'true' ? '1' : '0');
    return {
      canvasSize: (archiveLaunch && saved.archiveProfile === 1 && sizeToken(saved.canvasSize)) || selectedSize,
      profileSize: selectedSize,
      fallbackSize: !profileSize,
      rotation: knownArchive?.rotation ?? (archiveLaunch && rotations.includes(archiveRotation)
        ? archiveRotation : profile.overridden ? profile.rotate || 0 : 0),
      mode: touch === '1' ? 'touch' : 'keypad',
    };
  }

  function fit(width, height, rotation, bounds, limit = Infinity) {
    const quarterTurn = rotation === 90 || rotation === 270;
    const visualWidth = quarterTurn ? height : width;
    const visualHeight = quarterTurn ? width : height;
    const scale = Math.min(bounds.width / visualWidth, bounds.height / visualHeight, limit);
    const [offsetX, offsetY] = { 0: [0, 0], 90: [height, 0], 180: [width, height], 270: [0, width] }[rotation];
    return {
      left: bounds.left + (bounds.width - visualWidth * scale) / 2,
      top: bounds.top + (bounds.height - visualHeight * scale) / 2,
      transform: `scale(${scale}) translate(${offsetX}px, ${offsetY}px) rotate(${rotation}deg)`,
    };
  }

  function point(clientX, clientY, rect, width, height, rotation) {
    const u = Math.max(0, Math.min(1, (clientX - rect.left) / (rect.width || 1)));
    const v = Math.max(0, Math.min(1, (clientY - rect.top) / (rect.height || 1)));
    const [x, y] = { 0: [u, v], 90: [v, 1 - u], 180: [1 - u, 1 - v], 270: [1 - v, u] }[rotation];
    return { x: Math.min(width - 1, Math.floor(x * width)), y: Math.min(height - 1, Math.floor(y * height)) };
  }

  const inputJar = params.get('sourceJar') || params.get('jars') || params.get('localjar') || '';
  // The catalog Diamond Rush build polls keypad state: a quick down/up can land
  // between two polls. Keep a tap visible briefly without changing longer holds.
  const minimumKeypressMs = /(?:^|[\/])Diamond_Rush\.jar(?:$|[?#])/i.test(inputJar) ? 120 : 0;
  const legacyNumericDpad = /(?:^|[\/])ultimate_street_foot_320x240_187329\.jar(?:$|[?#])/i
    .test(inputJar);
  const numericDpad = { '-1': 50, '-2': 56, '-3': 52, '-4': 54, '-5': 53 };
  const gameCode = code => legacyNumericDpad ? (numericDpad[code] ?? code) : code;
  let mode;
  let rotation = 0;
  let keypad;
  let toggle;
  let screenSize;
  let baseSize;
  let fallbackSize;
  const held = new Map();

  function updateFit() {
    const canvas = document.getElementById('canvas');
    if (!canvas.width || !canvas.height) return;
    const display = document.getElementById('display-container');
    const panel = keypad.hidden ? null : keypad.getBoundingClientRect();
    const beside = keypad.dataset.layout === 'side';
    const headerHeight = document.getElementById('playerHeader')?.offsetHeight || 52;
    const top = headerHeight + 8;
    const bounds = {
      left: 8, top,
      width: Math.max(1, (panel && beside ? panel.left : window.innerWidth) - 16),
      height: Math.max(1, (panel && !beside ? panel.top : window.innerHeight) - top - 8),
    };
    const placement = fit(canvas.width, canvas.height, rotation, bounds, params.get('fit') === '0' && !document.fullscreenElement && document.documentElement?.dataset.playerFit !== '1' ? 1 : Infinity);
    Object.assign(display.style, { position: 'absolute', width: canvas.width + 'px', height: canvas.height + 'px', transformOrigin: 'top left' });
    display.style.setProperty('left', placement.left + 'px', 'important');
    display.style.setProperty('top', placement.top + 'px', 'important');
    display.style.setProperty('transform', placement.transform, 'important');
  }

  function startingRotation(profileRotation) {
    // A specific QA launch can show the default instead of a previous manual setting.
    return (archiveLaunch && saved.archiveProfile !== 1 ? false : params.get('defaultRotation') !== '1') && rotations.includes(saved.rotation)
      ? saved.rotation
      : profileRotation;
  }

  function configure(manifest) {
    if (!enabled) return;
    const profile = resolve(manifest);
    rotation = startingRotation(profile.rotation);
    baseSize = profile.profileSize;
    fallbackSize = profile.fallbackSize;
    mode = (!archiveLaunch || saved.archiveProfile === 1) && ['touch', 'keypad'].includes(saved.mode) ? saved.mode : params.get('gamepad') === '0' ? 'touch' : profile.mode;
    document.body.dataset.adaptivePlayer = '1';
    if (!keypad) mount();
    if (screenSize) screenSize.value = saved.archiveProfile === 1 && sizeToken(saved.canvasSize) || '';
    render();
    return profile.canvasSize;
  }

  function render() {
    releaseAll();
    keypad.hidden = mode === 'touch';
    keypad.dataset.layout = window.innerWidth >= 520 && window.innerHeight < 560 ? 'side' : 'bottom';
    toggle.setAttribute('aria-pressed', String(!keypad.hidden));
    document.body.dataset.inputMode = mode;
    updateFit();
  }

  function save(preference, value) {
    if (archiveLaunch && saved.archiveProfile !== 1) saved = { archiveProfile: 1 };
    saved[preference] = value;
    if (storageId) {
      try { localStorage.setItem(storageKey, JSON.stringify(saved)); } catch { /* Storage is optional. */ }
    }
    render();
  }

  function press(source, code) {
    if (!window.MIDP) return;
    const active = held.get(source);
    if (active) {
      if (active.timer === undefined) return;
      if (active.code === code) {
        clearTimeout(active.timer);
        active.timer = undefined;
        active.startedAt = performance.now();
        return;
      }
      release(source, true);
    }
    if (![...held.values()].some(key => key.code === code)) window.MIDP.sendKeyPress(code);
    held.set(source, { code, startedAt: performance.now(), timer: undefined });
  }

  function release(source, immediate = false) {
    const active = held.get(source);
    if (!active) return;
    const remaining = minimumKeypressMs - (performance.now() - active.startedAt);
    if (!immediate && remaining > 0) {
      if (active.timer === undefined) active.timer = setTimeout(() => release(source, true), remaining);
      return;
    }
    clearTimeout(active.timer);
    held.delete(source);
    if (![...held.values()].some(key => key.code === active.code)) window.MIDP.sendKeyRelease(active.code);
  }

  function releaseAll() {
    for (const source of held.keys()) release(source, true);
  }

  function mount() {
    const actions = document.createElement('div');
    const mobileActions = document.getElementById('mobilePlayerActions');
    const playerMenu = mobileActions?.closest('details');
    actions.className = mobileActions ? 'adaptive-menu-controls' : 'adaptive-actions';
    actions.innerHTML = `
      <button type="button" aria-pressed="false">Keypad</button>
      <button type="button" aria-label="Rotate display clockwise" title="Rotate display clockwise">Rotate</button>`;
    toggle = actions.children[0];
    toggle.onclick = event => {
      mode = mode === 'touch' ? 'keypad' : 'touch';
      if (event.detail) toggle.blur();
      save('mode', mode);
    };
    actions.children[1].onclick = event => {
      rotation = (rotation + 90) % 360;
      if (event.detail) event.currentTarget.blur();
      save('rotation', rotation);
    };
    if (archiveLaunch) {
      const label = document.createElement('label');
      label.className = 'adaptive-screen-size';
      label.textContent = 'Game size';
      screenSize = document.createElement('select');
      screenSize.setAttribute('aria-label', 'Game size (restarts game)');
      screenSize.title = 'Changing the game size restarts playback';
      screenSize.add(new Option((fallbackSize ? 'Fallback · ' : 'Auto · ') + baseSize.replace('size-', '').replace('x', '×'), ''));
      const knownSizes = ['128x128','128x160','176x208','176x220','208x208','240x320','320x240','240x400','400x240','320x480','480x320','352x416','360x640','640x360','480x800','800x480'];
      const savedSize = sizeToken(saved.canvasSize);
      if (savedSize && !knownSizes.includes(savedSize.slice(5))) knownSizes.push(savedSize.slice(5));
      for (const size of knownSizes) screenSize.add(new Option(size.replace('x', '×'), 'size-' + size));
      screenSize.onchange = () => {
        const requested = sizeToken(screenSize.value);
        if (!requested && screenSize.value) return;
        if (saved.archiveProfile !== 1) saved = { archiveProfile: 1 };
        if (requested) saved.canvasSize = requested;
        else delete saved.canvasSize;
        try { localStorage.setItem(storageKey, JSON.stringify(saved)); }
        catch { screenSize.value = ''; return; }
        window.location.reload();
      };
      label.append(screenSize);
      actions.append(label);
    }
    keypad = document.createElement('section');
    keypad.className = 'adaptive-keypad';
    keypad.setAttribute('aria-label', 'Virtual phone keypad');
    keypad.innerHTML = `
      <div class="adaptive-dpad">
        <button type="button" data-code="-6" aria-label="Left soft key">L</button>
        <button type="button" data-code="-1" aria-label="Up">▲</button>
        <button type="button" data-code="-7" aria-label="Right soft key">R</button>
        <button type="button" data-code="-3" aria-label="Left">◀</button>
        <button type="button" data-code="-5" aria-label="Select">OK</button>
        <button type="button" data-code="-4" aria-label="Right">▶</button>
        <button type="button" data-code="-2" aria-label="Down">▼</button>
      </div>
      <div class="adaptive-numbers">${[...'123456789*0#'].map(key => `<button type="button" data-code="${key.charCodeAt(0)}">${key}</button>`).join('')}</div>`;
    (mobileActions || document.getElementById('desktopPlayerActions') || document.body).append(actions);
    document.body.append(keypad);
    playerMenu?.addEventListener('toggle', () => { if (playerMenu.open) releaseAll(); });

    for (const button of keypad.querySelectorAll('button')) {
      const code = gameCode(Number(button.dataset.code));
      button.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        press('pointer:' + event.pointerId, code);
      });
      button.addEventListener('pointerup', event => release('pointer:' + event.pointerId));
      button.addEventListener('pointercancel', event => release('pointer:' + event.pointerId, true));
      button.addEventListener('lostpointercapture', event => {
        const source = 'pointer:' + event.pointerId;
        if (held.get(source)?.timer === undefined) release(source, true);
      });
      button.addEventListener('click', event => {
        if (event.detail !== 0 || event.pointerType) return;
        press(button, code);
        setTimeout(() => release(button), 80);
      });
    }
    window.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest?.('button, summary, select, input, textarea, [contenteditable="true"]') ||
        playerMenu?.open ||
        document.querySelector('#igHelpModal.show')) return;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      const code = /^\d$/.test(key) ? key.charCodeAt(0) : sharedKeys[key];
      if (code === undefined) return;
      event.preventDefault();
      press(event.code || event.key, gameCode(code));
    });
    window.addEventListener('keyup', event => release(event.code || event.key));
    window.addEventListener('jarcade:help-open', releaseAll);
    window.addEventListener('blur', releaseAll);
    window.addEventListener('pagehide', releaseAll);
    document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
    window.addEventListener('resize', render);
    document.addEventListener('fullscreenchange', () => requestAnimationFrame(render));
    window.addEventListener('jarcade:player-fit', () => requestAnimationFrame(updateFit));
    document.getElementById('canvas').addEventListener('canvasresize', updateFit);
  }

  window.JarcadeAdaptivePlayer = { enabled, configure, resolve, fit, point, gameCode, startingRotation, rotation: () => rotation };
})();
