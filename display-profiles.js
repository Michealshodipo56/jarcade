/**
 * JARCADE display profiles — source of truth for emulator launch settings.
 *
 * File: jarcade/display-profiles.js
 * Used by: main.js (site play), test.html, uploads.js
 *
 * HOW TO ADD A NEW DIMENSION (for other agents)
 * ---------------------------------------------
 * 1. Play a representative game of that size on laptop AND phone until it looks correct.
 * 2. Copy the working settings into PROFILES below, keyed as "WIDTHxHEIGHT"
 *    (same numbers as size-WIDTHxHEIGHT and the WxH in the .jar filename).
 * 3. Fields:
 *      canvasSize     — emulator canvas token, e.g. "size-320x240"
 *      desktopRotate  — 90 | 270 | null  (laptop / java/main.html)
 *      mobileRotate   — 90 | 270 | null  (phone / java/mobile.html)
 *      gameresize     — usually "resize-1"
 * 4. Do not change other keys unless you re-tested those sizes.
 * 5. Uploads and catalog games pick this up automatically when the JAR name
 *    or canvasSize contains that WxH (e.g. foo_480x800.jar).
 * 6. If WxH is found but not listed in PROFILES, resolve still uses
 *    canvasSize "size-WIDTHxHEIGHT" (emulator parses W/H from that token).
 * 7. Unnamed sizes pick rotate from orientation:
 *      landscape (W > H) → mobile rotate 270 (same idea as many touch ports)
 *      portrait  (H >= W) → no rotate (forced 270 caused black screens, e.g. GoW 360x640)
 *    Verified PROFILES always win over this heuristic.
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

  /** Fallback when the size is not in PROFILES yet (and no WxH to infer). */
  const DEFAULT = {
    canvasSize: null,
    desktopRotate: null,
    mobileRotate: 270,
    gameresize: 'resize-1',
  };

  function parseSize(...hints) {
    for (const hint of hints) {
      const text = String(hint || '');
      const fromToken = text.match(/size-(\d+)x(\d+)/i);
      if (fromToken) return `${fromToken[1]}x${fromToken[2]}`;
      const fromName = text.match(/(\d{3,4})\s*[xX]\s*(\d{3,4})/);
      if (fromName) return `${fromName[1]}x${fromName[2]}`;
    }
    return '';
  }

  function orientationDefaults(sizeKey) {
    const m = String(sizeKey || '').match(/^(\d+)x(\d+)$/);
    if (!m) return null;
    const w = Number(m[1]);
    const h = Number(m[2]);
    const landscape = w > h;
    return {
      canvasSize: `size-${sizeKey}`,
      desktopRotate: null,
      // Portrait buffers must not inherit DEFAULT's mobileRotate 270.
      mobileRotate: landscape ? 270 : null,
      gameresize: 'resize-1',
    };
  }

  function getProfile(sizeKey) {
    return PROFILES[sizeKey] || null;
  }

  function resolve({ canvasSize, jar, platform } = {}) {
    const sizeKey = parseSize(canvasSize, jar);
    const named = sizeKey ? PROFILES[sizeKey] : null;
    const inferred = !named && sizeKey ? orientationDefaults(sizeKey) : null;
    const base = named || inferred || DEFAULT;
    const isMobile = platform === 'mobile';
    const rotate = isMobile ? base.mobileRotate : base.desktopRotate;
    return {
      sizeKey: sizeKey || '',
      canvasSize: base.canvasSize || canvasSize || 'size-no',
      rotate: rotate == null || rotate === '' ? null : Number(rotate),
      gameresize: base.gameresize || 'resize-1',
      named: !!named,
    };
  }

  window.JarcadeDisplayProfiles = {
    PROFILES,
    DEFAULT,
    parseSize,
    getProfile,
    resolve,
  };
})();
