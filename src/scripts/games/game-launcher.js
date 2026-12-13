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
    el.style.cssText = `
      position: fixed; inset: 0; z-index: 99999;
      background: radial-gradient(ellipse at 30% 20%, rgba(56,189,248,0.12) 0%, transparent 60%),
                  linear-gradient(180deg, #080c14 0%, #030508 100%);
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      font-family: 'Outfit', 'Segoe UI', Arial, sans-serif;
      color: #fff; padding: 24px;
    `;
    el.innerHTML = `
      <div style="max-width: 480px; width: 100%; text-align: center;">

        <!-- Logo -->
        <div style="font-size: 1.1rem; font-weight: 900; letter-spacing: 3px; color: #38bdf8;
                    text-transform: uppercase; margin-bottom: 32px; opacity: 0.8;">
          JARCADE
        </div>

        <!-- Game Cover Pulse -->
        <div id="jdl-icon" style="
          width: 88px; height: 88px; border-radius: 20px;
          background: linear-gradient(135deg, rgba(56,189,248,0.2), rgba(6,182,212,0.1));
          border: 1px solid rgba(56,189,248,0.3);
          display: flex; align-items: center; justify-content: center; overflow: hidden;
          margin: 0 auto 24px; font-size: 1.6rem; font-weight: 900; color: #38bdf8;
          box-shadow: 0 0 40px rgba(56,189,248,0.15);
          animation: jdl-pulse 2s ease-in-out infinite;
        "></div>

        <!-- Game Title -->
        <h2 id="jdl-title" style="
          margin: 0 0 8px; font-size: 1.5rem; font-weight: 800; color: #fff;
          text-shadow: 0 0 20px rgba(56,189,248,0.4);
        ">${gameName || 'Loading Game...'}</h2>

        <!-- Phase label -->
        <p id="jdl-phase" style="
          margin: 0 0 28px; font-size: 0.85rem; color: rgba(56,189,248,0.75);
          font-weight: 600; letter-spacing: 1px; text-transform: uppercase;
        ">Connecting to cloud...</p>

        <!-- Progress Bar Track -->
        <div style="
          background: rgba(255,255,255,0.07); border-radius: 999px;
          height: 10px; overflow: hidden; margin-bottom: 12px;
          border: 1px solid rgba(255,255,255,0.06);
        ">
          <div id="jdl-bar" style="
            height: 100%; width: 0%; border-radius: 999px;
            background: linear-gradient(90deg, #38bdf8, #06b6d4, #818cf8);
            transition: width 0.15s ease;
            box-shadow: 0 0 12px rgba(56,189,248,0.5);
          "></div>
        </div>

        <!-- Byte counter + pct -->
        <div style="display: flex; justify-content: space-between; font-size: 0.75rem; color: rgba(255,255,255,0.4);">
          <span id="jdl-bytes">0 B / —</span>
          <span id="jdl-pct">0%</span>
        </div>

        <!-- Status message -->
        <p id="jdl-status" style="
          margin: 24px 0 0; font-size: 0.78rem; color: rgba(255,255,255,0.28);
          line-height: 1.6;
        ">First play — downloading from Cloudflare R2.</p>

        <!-- Error state (hidden initially) -->
        <div id="jdl-error" style="display: none; margin-top: 20px;">
          <p id="jdl-error-msg" style="color: #f87171; font-size: 0.88rem; margin-bottom: 12px;"></p>
          <button id="jdl-retry-btn" style="
            padding: 10px 24px; background: rgba(248,113,113,0.12);
            border: 1px solid rgba(248,113,113,0.4); border-radius: 10px;
            color: #f87171; font-size: 0.85rem; font-weight: 700; cursor: pointer;
            transition: all 0.2s; text-transform: uppercase; letter-spacing: 1px;
          ">Retry</button>
        </div>
      </div>

      <style>
        @keyframes jdl-pulse {
          0%, 100% { box-shadow: 0 0 40px rgba(56,189,248,0.15); }
          50%       { box-shadow: 0 0 60px rgba(56,189,248,0.4); }
        }
      </style>
    `;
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
      bar.style.width = '100%';
      pct.textContent = '100%';
      bytes.textContent = fmtBytes(loaded) + ' (cached)';
      status.textContent = 'You played this before — loading instantly.';
      return;
    }

    if (total > 0) {
      const fraction = Math.min(loaded / total, 1);
      const pctVal = Math.round(fraction * 100);
      bar.style.width = `${pctVal}%`;
      pct.textContent  = `${pctVal}%`;
      bytes.textContent = `${fmtBytes(loaded)} / ${fmtBytes(total)}`;
      phase_el.textContent = 'Downloading from cloud...';
      status.textContent = 'This game will launch instantly next time.';
    } else {
      // No Content-Length header — indeterminate progress
      const approxPct = Math.min(Math.round((loaded / (3 * 1024 * 1024)) * 100), 90);
      bar.style.width = `${approxPct}%`;
      pct.textContent = '...';
      bytes.textContent = `${fmtBytes(loaded)} downloaded`;
      phase_el.textContent = 'Downloading from cloud...';
    }
  }

  function showError(el, msg, onRetry) {
    el.querySelector('#jdl-phase').textContent = 'Download failed';
    el.querySelector('#jdl-error-msg').textContent = msg;
    el.querySelector('#jdl-error').style.display = 'block';
    el.querySelector('#jdl-retry-btn').onclick = onRetry;
  }

  function emulatorPage(platform) {
    const page = platform === 'desktop' ? 'main.html' : 'mobile.html';
    const path = window.location.pathname || '';
    if (/\/java\//i.test(path)) return page;
    if (/\/admin\//i.test(path)) return `../java/${page}`;
    return `java/${page}`;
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
    const { jar, midlet, canvasSize, name, localFallback } = opts;
    const platform = opts.platform || 'mobile';
    
    // Determine the R2 key
    const jarFilename = (jar || '').replace(/^.*[/\\]/, '') || jar;
    const r2Key = opts.r2Key || jarFilenameToR2Key(jarFilename, platform);

    const screen = createDownloadScreen(name || jarFilename, opts.thumbnail);

    const launch = (blobUrl) => {
      screen.remove();
      const params = new URLSearchParams();
      params.set('jars', blobUrl);
      if (midlet) params.set('midletClassName', midlet);
      params.set('gamepad', '1');
      if (window.JarcadeDisplayProfiles?.applyLaunchParams) {
        JarcadeDisplayProfiles.applyLaunchParams(params, { canvasSize, jar: jarFilename, platform });
        params.set('sourceJar', jarFilename);
      } else {
        if (canvasSize) params.set('canvasSize', canvasSize);
        params.set('gameresize', 'resize-1');
      }
      window.JarcadeDisplayProfiles?.applyPlayerPreferences(params, platform);
      const emulatorPageHref = emulatorPage(platform);
      window.location.href = emulatorPageHref + '?' + params.toString();
    };

    const attemptLoad = async () => {
      try {
        // Clear any error UI
        const errEl = screen.querySelector('#jdl-error');
        if (errEl) errEl.style.display = 'none';

        let lastPhase = 'downloading';
        const blob = await window.JarcadeGameCache.load(r2Key, (loaded, total, phase) => {
          lastPhase = phase;
          updateDownloadScreen(screen, loaded, total, phase);
        });

        const blobUrl = URL.createObjectURL(blob);
        const delay = lastPhase === 'cached' ? 80 : 120;
        setTimeout(() => launch(blobUrl), delay);
      } catch (err) {
        console.error('[JarcadeLauncher] Download failed:', err);
        if (localFallback) {
          // Fall back to local jar path
          screen.remove();
          const params = new URLSearchParams();
          params.set('jars', `jar/${jarFilename}`);
          if (midlet) params.set('midletClassName', midlet);
          params.set('gamepad', '1');
          if (window.JarcadeDisplayProfiles?.applyLaunchParams) {
            JarcadeDisplayProfiles.applyLaunchParams(params, { canvasSize, jar: jarFilename, platform });
            params.set('sourceJar', jarFilename);
          } else {
            if (canvasSize) params.set('canvasSize', canvasSize);
            params.set('gameresize', 'resize-1');
          }
          window.JarcadeDisplayProfiles?.applyPlayerPreferences(params, platform);
          window.location.href = emulatorPage(platform)
            + '?' + params.toString();
          return;
        }
        showError(screen, err.message || 'Could not reach cloud storage. Check your connection.', attemptLoad);
      }
    };

    await attemptLoad();
  }

  window.JarcadeLauncher = { play };

})();
