/**
 * JARCADE display profiles — source of truth for emulator launch settings.
 *
 * File: jarcade/display-profiles.js
 * Used by: main.js, test.html, uploads.js, java/main.html, java/mobile.html
 *
 * HOW TO ADD A NEW DIMENSION (for other agents)
 * ---------------------------------------------
 * 1. Play a representative game of that size on laptop AND phone until it looks correct.
 * 2. Copy the working settings into PROFILES below, keyed as "WIDTHxHEIGHT".
 * 3. Fields:
 *      canvasSize     — emulator canvas token, e.g. "size-320x240"
 *      desktopRotate  — 90 | 270 | null  (laptop / java/main.html)
 *      mobileRotate   — 90 | 270 | null  (phone / java/mobile.html)
 *      gameresize     — usually "resize-1"
 * 4. Do not change other keys unless you re-tested those sizes.
 *
 * How a game is matched (any one is enough — filename is NOT required):
 *   1. Live canvas size after the game starts (480×800 canvas → this profile)
 *   2. Launch canvasSize token (size-480x800)
 *   3. Size written inside the JAR (META-INF/MANIFEST.MF)
 *   4. WxH in the .jar filename (foo_480x800.jar)
 *   5. Per-game overrides in GAME_OVERRIDES (jar filename patterns)
 *
 * Verified:
 *   480x800 — Spider-Man Ultimate Power + Gangstar Rio City of Saints
 *             canvas size-480x800, rotate 270 on mobile AND laptop
 *   480x800 — Assassin's Creed (assassins_creed_258756 etc.) — no rotation (renders upright)
 *   480x800 — Assassin's Creed Brotherhood (assassins_creed_br_*) — rotate 270 (landscape buffer)
 *   480x800 — Lego Batman The Mobile Game (lego_batman_the_mob_*)
 *             filename has no WxH; force size-480x800 + rotate 270 (same as Spider-Man)
 *   480x800 — Real Football Manager 2013 (real_football_manage_*260632)
 *             filename has no WxH; force the standard rotated 480x800 profile
 *   480x800 — Real Football 2010 (real_football_2010_*260231)
 *             manifest declares 480x800; Test Lab needs a filename override
 *   480x800 — Gangstar 3: Miami Vindication (gangstar_3_miami_vi_*260740)
 *             filename has no WxH; force the standard rotated 480x800 profile
 *   240x320 — The Sims 2 for 1 Pack (the_sims_2_for_1_pac_*)
 *             filename has no WxH; force size-240x320, no rotate; fit centers in viewport
 *   240x320 — centered and scaled to fill the viewport, no rotation
 *
 * Top-left / uncentered portrait games:
 *   Usually missing canvasSize (opens as ?localjar= only). Emulator then uses a
 *   full-window canvas and the MIDlet draws at native size in the corner.
 *   Fix: add a GAME_OVERRIDES entry with sizeKey + canvasSize (and rotate null).
 *   ensureLaunchProfile() rewrites the URL before config/urlparams.js reads it.
 */
(function () {
  'use strict';

  const PROFILES = {
    '480x800': {
      canvasSize: 'size-480x800',
      desktopRotate: 270,
      mobileRotate: 270,
      gameresize: 'resize-1',
    },
    '240x320': {
      canvasSize: 'size-240x320',
      desktopRotate: null,
      mobileRotate: null,
      gameresize: 'resize-1',
    },
    '320x240': {
      canvasSize: 'size-320x240',
      desktopRotate: null,
      mobileRotate: null,
      gameresize: 'resize-1',
    },
    '352x416': {
      canvasSize: 'size-352x416',
      desktopRotate: null,
      mobileRotate: null,
      gameresize: 'resize-1',
    },
    '360x640': {
      canvasSize: 'size-360x640',
      desktopRotate: null,
      mobileRotate: null,
      gameresize: 'resize-1',
    },
    '480x640': {
      canvasSize: 'size-480x640',
      desktopRotate: null,
      mobileRotate: null,
      gameresize: 'resize-1',
    },
  };

  /** Per-game overrides — matched against jar filename hints (case-insensitive). */
  const GAME_OVERRIDES = [
    {
      // This Art of War 2 build paints upright; the shared 480x800 rotation turns it sideways.
      test: /art[_-]?of[_-]?war[_-]?2[_-]?global.*260793/i,
      sizeKey: '480x800',
      canvasSize: 'size-480x800',
      desktopRotate: null,
      mobileRotate: null,
    },
    {
      // This Monsters vs. Aliens build also paints upright in its native LCD coordinates.
      test: /monsters[_-]?vs[_-]?aliens.*239371/i,
      sizeKey: '480x800',
      canvasSize: 'size-480x800',
      desktopRotate: null,
      mobileRotate: null,
    },
    {
      // The bundled Asphalt 6 build was verified upright at 270° on the live player.
      test: /(?:^|[\/])asphalt_6_adrenalin_480x800_260848\.jar(?:$|[?#])/i,
      sizeKey: '480x800',
      canvasSize: 'size-480x800',
      desktopRotate: 270,
      mobileRotate: 270,
    },
    {
      // Exact Avengers build has a landscape drawing stored in a portrait LCD.
      test: /(?:^|[\/])the_avengers_touch_480x800_259321\.jar(?:$|[?#])/i,
      sizeKey: '480x800',
      canvasSize: 'size-480x800',
      desktopRotate: 270,
      mobileRotate: 270,
    },
    {
      // Preserve the proven legacy orientation for exact Ready/public touch builds.
      test: /(?:^|[\/])(?:gangstar_rio_city_touch_480x800|spider-man_ultimate_480x800_193868|high_school_hook_ups_480x800_touch_258928|world_at_arms_wage_480x800_192992)\.jar(?:$|[?#])/i,
      sizeKey: '480x800',
      canvasSize: 'size-480x800',
      desktopRotate: 270,
      mobileRotate: 270,
    },
    {
      // Asphalt Nitro uses the standard 480x800 landscape framebuffer.
      test: /asphalt[_-]?nitro.*259440/i,
      sizeKey: '480x800',
      canvasSize: 'size-480x800',
      desktopRotate: 270,
      mobileRotate: 270,
    },
    {
      // NOVA 3 test build uses the standard 480x800 landscape framebuffer.
      test: /nova[_-]?3.*261193/i,
      sizeKey: '480x800',
      canvasSize: 'size-480x800',
      desktopRotate: 270,
      mobileRotate: 270,
    },
    {
      // The Dark Knight Rises test build uses the standard 480x800 landscape framebuffer.
      test: /the[_-]?dark[_-]?knight[_-]?rise.*261191/i,
      sizeKey: '480x800',
      canvasSize: 'size-480x800',
      desktopRotate: 270,
      mobileRotate: 270,
    },
    {
      // Real Football Manager 2013 has no size token but uses a 480x800 landscape buffer.
      test: /real[_-]?football[_-]?manage.*260632/i,
      sizeKey: '480x800',
      canvasSize: 'size-480x800',
      desktopRotate: 270,
      mobileRotate: 270,
    },
    {
      // Real Football 2010 renders its landscape frame inside the declared 480x800 LCD.
      // Keep that LCD size but do not apply the shared CSS rotation a second time.
      test: /real[_-]?football[_-]?2010.*260231/i,
      sizeKey: '480x800',
      canvasSize: 'size-480x800',
      desktopRotate: null,
      mobileRotate: null,
    },
    {
      // Gangstar 3: Miami Vindication uses the standard 480x800 landscape framebuffer.
      test: /gangstar[_-]?3[_-]?miami[_-]?vi.*260740/i,
      sizeKey: '480x800',
      canvasSize: 'size-480x800',
      desktopRotate: 270,
      mobileRotate: 270,
    },
    {
      // BTest verified these builds use the same rotated 480x800 framebuffer.
      test: /army[_-]?men[_-]?mobile[_-]?ops.*259672/i,
      sizeKey: '480x800',
      canvasSize: 'size-480x800',
      desktopRotate: 270,
      mobileRotate: 270,
    },
    {
      test: /shrek[_-]?forever[_-]?after.*258802/i,
      sizeKey: '480x800',
      canvasSize: 'size-480x800',
      desktopRotate: 270,
      mobileRotate: 270,
    },
    {
      test: /the[_-]?amazing[_-]?spider[_-]?m.*261162/i,
      sizeKey: '480x800',
      canvasSize: 'size-480x800',
      desktopRotate: 270,
      mobileRotate: 270,
    },
    {
      test: /ice[_-]?age[_-]?4[_-]?continent.*258320/i,
      sizeKey: '480x800',
      canvasSize: 'size-480x800',
      desktopRotate: 270,
      mobileRotate: 270,
    },
    {
      test: /iron[_-]?man[_-]?3.*258791/i,
      sizeKey: '480x800',
      canvasSize: 'size-480x800',
      desktopRotate: 270,
      mobileRotate: 270,
    },
    {
      test: /james[_-]?camerons[_-]?avat.*260889/i,
      sizeKey: '480x800',
      canvasSize: 'size-480x800',
      desktopRotate: 270,
      mobileRotate: 270,
    },
    {
      test: /sid[_-]?meiers[_-]?civiliza.*260146/i,
      sizeKey: '480x800',
      canvasSize: 'size-480x800',
      desktopRotate: 270,
      mobileRotate: 270,
    },
    {
      // Brotherhood uses the standard 480x800 landscape buffer (must be before the no-rotate rule).
      test: /assassins?_creed_br/i,
      sizeKey: '480x800',
      canvasSize: 'size-480x800',
      desktopRotate: 270,
      mobileRotate: 270,
    },
    {
      // Older Assassin's Creed builds render upright without CSS rotate.
      test: /assassins?_creed|assasin_s_creed|GloftAS/i,
      desktopRotate: null,
      mobileRotate: null,
    },
    {
      // Filename has no 480x800 token — force the working Spider-Man landscape profile.
      test: /lego_batman_the_mob/i,
      sizeKey: '480x800',
      canvasSize: 'size-480x800',
      desktopRotate: 270,
      mobileRotate: 270,
    },
    {
      // Filename has no WxH — force portrait LCD so fit can center/scale (not top-left).
      test: /the_sims_2_for_1_pac|sims2for1pack|sims_2_for_1/i,
      sizeKey: '240x320',
      canvasSize: 'size-240x320',
      desktopRotate: null,
      mobileRotate: null,
    },
  ];

  /** Fallback when the size is not in PROFILES yet — no rotation. */
  const DEFAULT = {
    canvasSize: null,
    desktopRotate: null,
    mobileRotate: null,
    gameresize: 'resize-1',
  };

  function parseSize(...hints) {
    for (const hint of hints) {
      const text = String(hint || '');
      const fromToken = text.match(/size-(\d+)x(\d+)/i);
      if (fromToken) return `${fromToken[1]}x${fromToken[2]}`;
      const fromName = text.match(/(\d{3,4})\s*[xX]\s*(\d{3,4})/);
      if (fromName) return `${fromName[1]}x${fromName[2]}`;
      const fromComma = text.match(/(\d{3,4})\s*,\s*(\d{3,4})/);
      if (fromComma) return `${fromComma[1]}x${fromComma[2]}`;
    }
    return '';
  }

  function parseSizeFromManifest(text) {
    const raw = String(text || '');
    const tagged = raw.match(
      /(?:Nokia-MIDlet-(?:Original|Target)-Display-Size)\s*:\s*([^\r\n]+)/i
    );
    if (tagged) {
      const size = parseSize(tagged[1]);
      if (size) return size;
    }

    const width = raw.match(/LGE-MIDlet-TargetLCD-Width\s*:\s*(\d+)/i);
    const height = raw.match(/LGE-MIDlet-TargetLCD-Height\s*:\s*(\d+)/i);
    if (width && height) return `${width[1]}x${height[1]}`;

    return parseSize(raw);
  }

  function getProfile(sizeKey) {
    return PROFILES[sizeKey] || null;
  }

  function jarHintsFromLocation() {
    if (typeof window === 'undefined' || !window.location) return [];
    const params = new URLSearchParams(window.location.search);
    return ['sourceJar', 'localjar', 'jars']
      .map((key) => params.get(key))
      .filter(Boolean);
  }

  function allJarHints(jar) {
    const hints = [];
    const add = (value) => {
      const text = String(value || '').trim();
      if (text && !hints.includes(text)) hints.push(text);
    };
    if (Array.isArray(jar)) jar.forEach(add);
    else add(jar);
    jarHintsFromLocation().forEach(add);
    return hints;
  }

  function matchGameOverride(jar) {
    for (const name of allJarHints(jar)) {
      const lower = name.toLowerCase();
      for (const rule of GAME_OVERRIDES) {
        if (rule.test.test(lower)) return rule;
      }
    }
    return null;
  }

  function applyGameOverride(base, jar, platform) {
    const override = matchGameOverride(jar);
    if (!override) return base;
    const next = { ...base };
    if (override.canvasSize) next.canvasSize = override.canvasSize;
    if (override.gameresize) next.gameresize = override.gameresize;
    if (override.maxScale) next.maxScale = override.maxScale;
    if (override.viewportPadding) next.viewportPadding = override.viewportPadding;
    const isMobile = platform === 'mobile';
    const rotateKey = isMobile ? 'mobileRotate' : 'desktopRotate';
    if (Object.prototype.hasOwnProperty.call(override, rotateKey)) {
      next[rotateKey] = override[rotateKey];
    }
    return next;
  }

  function currentPlatform() {
    return /mobile\.html/i.test(window.location.pathname) ? 'mobile' : 'desktop';
  }

  function resolve({ canvasSize, jar, manifest, platform } = {}) {
    const override = matchGameOverride(jar);
    const sizeKey = (override && override.sizeKey)
      || parseSize(canvasSize, jar)
      || parseSizeFromManifest(manifest)
      || (override && override.canvasSize ? parseSize(override.canvasSize) : '');
    const named = sizeKey ? PROFILES[sizeKey] : null;
    const base = applyGameOverride(named || DEFAULT, jar, platform);
    const isMobile = platform === 'mobile';
    const rotate = isMobile ? base.mobileRotate : base.desktopRotate;
    return {
      sizeKey: sizeKey || '',
      canvasSize: base.canvasSize || (named && named.canvasSize) || canvasSize || 'size-no',
      rotate: rotate == null || rotate === '' ? null : Number(rotate),
      gameresize: base.gameresize || 'resize-1',
      maxScale: Number(base.maxScale) || null,
      viewportPadding: Number(base.viewportPadding) || 0,
      named: !!named,
      overridden: !!override,
    };
  }

  /** Apply canvasSize / gameresize / rotate to emulator launch params. */
  function applyLaunchParams(params, { canvasSize, jar, manifest, platform } = {}) {
    const next = params instanceof URLSearchParams ? params : new URLSearchParams(params || '');
    const profile = resolve({ canvasSize, jar, manifest, platform });
    if (profile.canvasSize) next.set('canvasSize', profile.canvasSize);
    if (profile.gameresize) next.set('gameresize', profile.gameresize);
    if (profile.rotate != null) next.set('rotate', String(profile.rotate));
    else next.delete('rotate');
    return next;
  }

  function applyPlayerPreferences(params, platform) {
    const settings = window.JarcadeAuth?.getClientSettings?.() || {};
    if (platform === 'mobile' && settings.gamepad === false) params.set('gamepad', '0');
    if (settings.sound === false) params.set('sound', '0');
    if (settings.autoResize === false) params.set('fit', '0');
    return params;
  }

  function profileKeyForCanvas(canvas, canvasSizeParam) {
    const w = canvas?.width;
    const h = canvas?.height;
    const liveSize = w && h && w !== 300 ? `${w}x${h}` : '';
    const paramSize = parseSize(canvasSizeParam);

    if (liveSize && PROFILES[liveSize]) return liveSize;
    if (paramSize && PROFILES[paramSize]) return paramSize;

    if (liveSize) {
      const [a, b] = liveSize.split('x');
      const swapped = `${b}x${a}`;
      if (PROFILES[swapped]) return swapped;
    }
    return liveSize || paramSize || '';
  }

  /**
   * Rewrite launch URL (canvasSize / gameresize / rotate) from the resolved profile.
   * Must run BEFORE config/urlparams.js so the emulator picks up the correct LCD size.
   * Safe to call again on window.load.
   */
  function ensureLaunchProfile(platform) {
    if (typeof window === 'undefined' || !window.location) return null;
    if (!/mobile\.html|main\.html/i.test(window.location.pathname || '')) return null;

    const url = new URL(window.location.href);
    const params = url.searchParams;
    if (!params.get('jars') && !params.get('localjar') && !params.get('sourceJar')) return null;
    if (params.get('localjar') && params.get('adaptive') === '1' && params.get('archiveProfile') === '1') return null;

    const jar = params.get('sourceJar') || params.get('localjar') || params.get('jars') || '';
    const profile = resolve({
      canvasSize: params.get('canvasSize'),
      jar,
      platform: platform || currentPlatform(),
    });

    let changed = false;

    if (profile.canvasSize && profile.canvasSize !== 'size-no') {
      if (params.get('canvasSize') !== profile.canvasSize) {
        params.set('canvasSize', profile.canvasSize);
        changed = true;
      }
    }

    if (profile.gameresize && params.get('gameresize') !== profile.gameresize) {
      params.set('gameresize', profile.gameresize);
      changed = true;
    }

    const nextRotate = profile.rotate == null ? null : String(profile.rotate);
    const existingRotate = params.get('rotate');
    if (nextRotate) {
      if (existingRotate !== nextRotate) {
        params.set('rotate', nextRotate);
        changed = true;
      }
    } else if (existingRotate) {
      params.delete('rotate');
      changed = true;
    }

    if (changed) {
      const qs = params.toString();
      history.replaceState({}, '', qs ? `${url.pathname}?${qs}` : url.pathname);
    }

    // Keep a late-loaded config object in sync when this runs again after urlparams.js.
    try {
      if (typeof config !== 'undefined' && config) {
        if (profile.canvasSize) config.canvasSize = profile.canvasSize;
        if (profile.gameresize) config.gameresize = profile.gameresize;
      }
    } catch (_) { /* config may be undeclared */ }

    return profile;
  }

  /** @deprecated Use ensureLaunchProfile — kept for existing mobile.html / main.html calls. */
  function ensureLaunchRotate(platform) {
    return ensureLaunchProfile(platform);
  }

  /** Apply rotate when the live canvas matches a profile; otherwise strip it. */
  function syncLiveCanvas(canvas, platform) {
    if (!canvas) return null;
    const url = new URL(window.location.href);
    const profile = resolve({
      canvasSize: url.searchParams.get('canvasSize'),
      jar: url.searchParams.get('sourceJar')
        || url.searchParams.get('localjar')
        || url.searchParams.get('jars')
        || '',
      platform: platform || currentPlatform(),
    });
    const next = profile.rotate == null ? null : String(profile.rotate);
    const existing = url.searchParams.get('rotate');

    if (next) {
      if (existing !== next) {
        url.searchParams.set('rotate', next);
        history.replaceState({}, '', url);
      }
      return next;
    }

    if (existing) {
      url.searchParams.delete('rotate');
      history.replaceState({}, '', url);
    }
    return null;
  }

  function fitCanvasToViewport(display, canvas, platform) {
    if (!display || !canvas) return;
    const gameW = canvas.width;
    const gameH = canvas.height;
    if (!gameW || !gameH) return;
    if (gameW === 300 && gameH === 150) return;

    syncLiveCanvas(canvas, platform);

    const params = new URLSearchParams(window.location.search);
    const rotate = params.get('rotate');
    const rotateRight = rotate === '90';
    const rotateLeft = rotate === '270' || rotate === '-90';
    const isRotated = rotateRight || rotateLeft;

    // Emulator may set canvas top/width via inline styles — keep bitmap size, pin to container.
    canvas.style.setProperty('position', 'relative', 'important');
    canvas.style.setProperty('top', '0', 'important');
    canvas.style.setProperty('left', '0', 'important');
    canvas.style.setProperty('margin', '0', 'important');

    display.style.width = gameW + 'px';
    display.style.height = gameH + 'px';

    const visualW = isRotated ? gameH : gameW;
    const visualH = isRotated ? gameW : gameH;
    const profile = resolve({
      canvasSize: params.get('canvasSize'),
      jar: params.get('sourceJar') || params.get('localjar') || params.get('jars') || '',
      platform: platform || currentPlatform(),
    });
    const padding = profile.viewportPadding || 0;
    const header = document.getElementById('playerHeader');
    const topInset = header ? header.offsetHeight + 8 : 0;
    const availableHeight = window.innerHeight - topInset;
    let scale = Math.min(
      Math.max(1, window.innerWidth - padding * 2) / visualW,
      Math.max(1, availableHeight - padding * 2) / visualH
    );
    const fillScreen = document.fullscreenElement || document.documentElement?.dataset.playerFit === '1';
    if (profile.maxScale && !fillScreen) scale = Math.min(scale, profile.maxScale);
    if (params.get('fit') === '0' && !fillScreen) scale = Math.min(1, scale);

    const left = (window.innerWidth - visualW * scale) / 2;
    const top = topInset + (availableHeight - visualH * scale) / 2;

    display.style.position = 'absolute';
    display.style.setProperty('left', left + 'px', 'important');
    display.style.setProperty('top', top + 'px', 'important');
    display.style.margin = '0';
    display.style.float = 'none';
    display.style.transformOrigin = 'top left';
    let transform = `scale(${scale})`;
    if (rotateRight) {
      transform = `scale(${scale}) rotate(90deg) translate(0, -${gameH}px)`;
    } else if (rotateLeft) {
      transform = `scale(${scale}) rotate(-90deg) translate(-${gameW}px, 0)`;
    }
    display.style.setProperty('transform', transform, 'important');
  }

  function startViewportFitLoop(platform) {
    const tick = () => {
      if (document.hidden) return;
      fitCanvasToViewport(
        document.getElementById('display-container'),
        document.getElementById('canvas'),
        platform
      );
    };
    tick();
    setInterval(tick, 200);
    window.addEventListener('resize', tick);
    document.addEventListener('fullscreenchange', () => requestAnimationFrame(tick));
    window.addEventListener('jarcade:player-fit', () => requestAnimationFrame(tick));
    window.addEventListener('orientationchange', () => setTimeout(tick, 100));
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) requestAnimationFrame(tick);
    });
    document.getElementById('canvas')?.addEventListener('canvasresize', tick);
  }

  window.JarcadeDisplayProfiles = {
    PROFILES,
    GAME_OVERRIDES,
    DEFAULT,
    parseSize,
    parseSizeFromManifest,
    getProfile,
    resolve,
    applyLaunchParams,
    applyPlayerPreferences,
    ensureLaunchProfile,
    ensureLaunchRotate,
    profileKeyForCanvas,
    syncLiveCanvas,
    currentPlatform,
    fitCanvasToViewport,
    startViewportFitLoop,
  };

  // Run immediately so history.replaceState lands before deferred config/urlparams.js.
  try {
    ensureLaunchProfile(currentPlatform());
  } catch (_) { /* ignore */ }
})();
