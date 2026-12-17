/**
 * JARCADE — Cloud Game Launcher
 *
 * Intercepts game launch requests, shows a beautiful download progress screen 
 * when pulling from R2 (or instantly starts if already locally cached).
 *
 * Usage:
 *   await JarcadeLauncher.play({ jar, midlet, canvasSize, platform, name, thumbnail })
 *
 * The launcher:
 *   1. Checks IndexedDB for a cached copy
 *   2. If cached → shows "Loading from cache" → launches immediately
 *   3. If not cached → shows progress bar downloading from R2
 *   4. Creates a blob URL, navigates to the emulator with it
 */
(function () {
  'use strict';

  const R2_GAME_PREFIX_MOBILE  = 'games/mobile/';
  const R2_GAME_PREFIX_DESKTOP = 'games/desktop/';

  // ── Helpers ─────────────────────────────────────────────────────────────────

  function fmtBytes(b) {
    if (!b || b < 0) return '0 B';
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  }

  function jarFilenameToR2Key(jarFilename, platform) {
    const name = jarFilename.replace(/^.*[/\\]/, '').replace(/\.jar$/i, '');
    const prefix = (platform === 'desktop') ? R2_GAME_PREFIX_DESKTOP : R2_GAME_PREFIX_MOBILE;
    return prefix + name + '.jar';
  }

  // ── Download Screen Overlay ──────────────────────────────────────────────────

  function createDownloadScreen(gameName, thumbnail) {
    const el = document.createElement('div');
    el.id = 'jarcade-dl-screen';
    el.innerHTML = `
      <section class="jdl-card" aria-labelledby="jdl-title">
        <header class="jdl-banner"><span>JARCADE</span><span class="jdl-slot">PLAYER · 01</span></header>
        <div class="jdl-game">
          <div id="jdl-icon" aria-hidden="true"></div>
          <div><p class="jdl-label">Now loading</p><h2 id="jdl-title"></h2></div>
        </div>
        <p id="jdl-phase" role="status">Connecting…</p>
        <progress id="jdl-bar" aria-label="Game download progress" max="100"></progress>
        <div class="jdl-meta"><span id="jdl-bytes">Waiting for game data</span><span id="jdl-pct"></span></div>
        <p id="jdl-status">The game opens as soon as it’s ready.</p>
        <div id="jdl-error" hidden>
          <p id="jdl-error-msg" role="alert"></p>
          <button type="button" id="jdl-retry-btn">Try again</button>
        </div>
      </section>
      <style>
        #jarcade-dl-screen{position:fixed;inset:0;z-index:99999;display:grid;place-items:center;
          box-sizing:border-box;padding:clamp(12px,4vw,32px);overflow:auto;color:#fbebcc;
          font:500 14px system-ui,sans-serif;background:radial-gradient(ellipse at 50% 20%,#58351955,transparent 60%),#100d0b}
        .jdl-card{box-sizing:border-box;width:min(100%,480px);padding:clamp(16px,5vw,28px);
          border:1px solid #6a5034;border-radius:18px;background:#231a14;box-shadow:0 20px 85px #0008}
        .jdl-banner,.jdl-meta{display:flex;justify-content:space-between;gap:10px;align-items:center}
        .jdl-banner,.jdl-label,.jdl-slot{font-size:.7rem;letter-spacing:.15em;text-transform:uppercase}
        .jdl-banner,.jdl-label{color:#ffc16b;font-weight:800}.jdl-label{margin:0 0 6px}
        .jdl-slot,.jdl-meta,#jdl-status{color:#cdb79a}.jdl-game{display:flex;align-items:center;gap:16px;margin:24px 0}
        #jdl-icon{display:grid;place-items:center;flex:none;width:clamp(50px,18vw,76px);aspect-ratio:1;
          overflow:hidden;border-radius:12px;border:1px solid #8a663c;background:#3b291d;color:#ffc16b;font-size:24px}
        #jdl-title{margin:0;color:inherit;font-size:clamp(1.1rem,5vw,1.65rem);line-height:1.15;overflow-wrap:anywhere}
        #jdl-phase{margin:0 0 8px;color:#ffd9a1} #jdl-bar{display:block;width:100%;height:12px;accent-color:#ffc16b}
        .jdl-meta{font-size:.75rem;margin-top:7px;font-variant-numeric:tabular-nums}
        #jdl-status{font-size:.8rem;margin:14px 0 0} #jdl-error-msg{color:#ffae9c}
        #jdl-retry-btn{min-height:44px;padding:0 16px;border:0;border-radius:8px;color:#22170e;background:#ffc16b;font:inherit;cursor:pointer}
        #jdl-retry-btn:focus-visible{outline:2px solid #fff;outline-offset:4px}
      </style>
    `;
    el.querySelector('#jdl-title').textContent = gameName || 'Game';
    const icon = el.querySelector('#jdl-icon');
    const fallback = window.JarcadeStorage?.placeholderThumb?.(gameName) || '';
    const src = thumbnail || fallback;
    const image = document.createElement('img');
    image.alt = `${gameName || 'Game'} cover`;
    image.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;';
    image.onerror = () => {
      if (fallback && image.src !== fallback) {
        image.src = fallback;
        return;
      }
      image.remove();
      icon.textContent = String(gameName || 'JA').trim().slice(0, 2).toUpperCase();
    };
    if (src) image.src = src;
    if (src) icon.appendChild(image);
    else icon.textContent = String(gameName || 'JA').trim().slice(0, 2).toUpperCase();
    document.body.appendChild(el);
    return el;
  }

  function updateDownloadScreen(el, loaded, total, phase) {
    const bar   = el.querySelector('#jdl-bar');
    const bytes = el.querySelector('#jdl-bytes');
    const pct   = el.querySelector('#jdl-pct');
    const phase_el = el.querySelector('#jdl-phase');
    const status = el.querySelector('#jdl-status');

    if (phase === 'cached') {
      phase_el.textContent = 'Loaded from cache';
      bar.value = 100;
      pct.textContent = '100%';
      bytes.textContent = fmtBytes(loaded) + ' (cached)';
      status.textContent = 'Opening your saved copy…';
      return;
    }

    if (total > 0) {
      const fraction = Math.min(loaded / total, 1);
      const pctVal = Math.round(fraction * 100);
      bar.value = pctVal;
      pct.textContent  = `${pctVal}%`;
      bytes.textContent = `${fmtBytes(loaded)} / ${fmtBytes(total)}`;
      phase_el.textContent = 'Downloading game…';
      status.textContent = 'The game opens automatically when the download finishes.';
    } else {
      // No Content-Length header — indeterminate progress
      bar.removeAttribute('value');
      pct.textContent = '';
      bytes.textContent = `${fmtBytes(loaded)} downloaded`;
      phase_el.textContent = 'Downloading game…';
    }
  }

  function showError(el, msg, onRetry) {
    el.querySelector('#jdl-phase').textContent = 'Download failed';
    el.querySelector('#jdl-error-msg').textContent = msg;
    el.querySelector('#jdl-error').hidden = false;
    el.querySelector('#jdl-retry-btn').onclick = onRetry;
  }

  function emulatorPage(platform) {
    const page = platform === 'desktop' ? 'main.html' : 'mobile.html';
    const path = window.location.pathname || '';
    if (/\/java\//i.test(path)) return page;
    if (/\/admin\//i.test(path)) return `../java/${page}`;
    return `java/${page}`;
  }

  // Catalog, uploaded, and offline JARs enter the same player with the same
  // display profile. Only the way the emulator finds each JAR differs.
  function playerUrl(opts = {}) {
    const { platform = 'mobile', jar, canvasSize, midlet, jarPath, cachedJarKey, localJar, storageProfile } = opts;
    const sourceJar = String(opts.sourceJar || jar || '').replace(/^.*[/\\]/, '');
    const url = new URL(emulatorPage(platform), window.location.href);
    const params = url.searchParams;

    if (jarPath) params.set('jars', jarPath);
    if (cachedJarKey) params.set('cachedJarKey', cachedJarKey);
    if (localJar) params.set('localjar', localJar);
    if (sourceJar) params.set('sourceJar', sourceJar);
    if (opts.adaptive !== false) {
      params.set('adaptive', '1');
      if (opts.defaultRotation === true) params.set('defaultRotation', '1');
      if (typeof opts.touch === 'boolean') params.set('touch', opts.touch ? '1' : '0');
    }
    if (storageProfile) params.set('storageProfile', storageProfile);
    if (midlet && !localJar) params.set('midletClassName', midlet);
    params.set('gamepad', '1');
    const profiles = window.JarcadeDisplayProfiles;
    if (profiles?.applyLaunchParams) {
      profiles.applyLaunchParams(params, { canvasSize, jar: sourceJar, platform });
    } else {
      if (canvasSize) params.set('canvasSize', canvasSize);
      params.set('gameresize', 'resize-1');
    }
    if (localJar && opts.archiveProfile === true && opts.adaptive !== false) {
      params.set('archiveProfile', '1');
      if (/^[a-f0-9]{64}$/.test(opts.archiveFingerprint || '')) params.set('archiveFingerprint', opts.archiveFingerprint);
      params.delete('rotate');
      if ([0, 90, 180, 270].includes(opts.archiveRotation)) params.set('archiveRotation', String(opts.archiveRotation));
      if (/^size-\d+x\d+$/.test(canvasSize || '')) params.set('canvasSize', canvasSize);
      else params.delete('canvasSize');
    }
    profiles?.applyPlayerPreferences(params, platform);
    return url;
  }

  /**
   * @param {object} opts
   * @param {string}  opts.jar         JAR filename or R2 key (e.g. "gangstar_rio_city_touch_480x800.jar")
   * @param {string}  [opts.r2Key]     Explicit R2 object key (overrides auto-detect from jar)
   * @param {string}  [opts.midlet]    MIDlet class name
   * @param {string}  [opts.canvasSize]e.g. "size-480x800"
   * @param {string}  [opts.platform]  "mobile"|"desktop"
   * @param {string}  [opts.name]      Display name for loading screen
   * @param {string}  [opts.thumbnail] Game cover image for loading screen
   * @param {boolean} [opts.localFallback]  If true, fall back to local jar/ path on failure
   */
  async function play(opts = {}) {
    const { jar, name, localFallback } = opts;
    const platform = opts.platform || 'mobile';
    
    // Determine the R2 key
    const jarFilename = (jar || '').replace(/^.*[/\\]/, '') || jar;
    const r2Key = opts.r2Key || jarFilenameToR2Key(jarFilename, platform);

    const screen = createDownloadScreen(name || jarFilename, opts.thumbnail);

    const launch = (jarPath, cachedJarKey) => {
      screen.remove();
      window.location.href = playerUrl({ ...opts, jar: jarFilename, platform, jarPath, cachedJarKey }).href;
    };

    const attemptLoad = async () => {
      try {
        // Clear any error UI
        const errEl = screen.querySelector('#jdl-error');
        if (errEl) errEl.hidden = true;
        screen.querySelector('#jdl-phase').textContent = 'Connecting…';

        let lastPhase = 'downloading';
        await window.JarcadeGameCache.load(r2Key, (loaded, total, phase) => {
          lastPhase = phase;
          updateDownloadScreen(screen, loaded, total, phase);
        });

        const delay = lastPhase === 'cached' ? 80 : 120;
        setTimeout(() => launch(localFallback ? `jar/${jarFilename}` : '', r2Key), delay);
      } catch (err) {
        console.error('[JarcadeLauncher] Download failed:', err);
        if (localFallback) {
          launch(`jar/${jarFilename}`);
          return;
        }
        showError(screen, err.message || 'Could not reach cloud storage. Check your connection.', attemptLoad);
      }
    };

    await attemptLoad();
  }

  window.JarcadeLauncher = { play, playerUrl };

})();
