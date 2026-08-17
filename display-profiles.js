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
 *
 * Verified:
 *   480x800 — Spider-Man Ultimate Power + Gangstar Rio City of Saints
 *             canvas size-480x800, rotate 270 on mobile AND laptop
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
  };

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

  function currentPlatform() {
    return /mobile\.html/i.test(window.location.pathname) ? 'mobile' : 'desktop';
  }

  function resolve({ canvasSize, jar, manifest, platform } = {}) {
    const sizeKey = parseSize(canvasSize, jar) || parseSizeFromManifest(manifest);
    const named = sizeKey ? PROFILES[sizeKey] : null;
    const base = named || DEFAULT;
    const isMobile = platform === 'mobile';
    const rotate = isMobile ? base.mobileRotate : base.desktopRotate;
    return {
      sizeKey: sizeKey || '',
      canvasSize: (named && named.canvasSize) || canvasSize || 'size-no',
      rotate: rotate == null || rotate === '' ? null : Number(rotate),
      gameresize: base.gameresize || 'resize-1',
      named: !!named,
    };
  }

  /** Apply rotate only when the live canvas matches a profile; otherwise strip it. */
  function syncLiveCanvas(canvas, platform) {
    if (!canvas) return null;
    const w = canvas.width;
    const h = canvas.height;
    if (!w || !h || w === 300) return null;

    const named = PROFILES[`${w}x${h}`];
    const isMobile = (platform || currentPlatform()) === 'mobile';
    const wanted = named
      ? (isMobile ? named.mobileRotate : named.desktopRotate)
      : null;
    const next = wanted == null || wanted === '' ? null : String(wanted);

    const url = new URL(window.location.href);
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

  window.JarcadeDisplayProfiles = {
    PROFILES,
    DEFAULT,
    parseSize,
    parseSizeFromManifest,
    getProfile,
    resolve,
    syncLiveCanvas,
    currentPlatform,
  };
})();
