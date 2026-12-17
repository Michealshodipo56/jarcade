/* Inspect Java ME archive bytes, never run uploaded code to detect settings. */
(() => {
  'use strict';

  // Measured profiles are keyed by the full original archive, not a filename,
  // title or class name. The same MIDlet can have multiple screen-size builds.
  const verified = new Map([
    ['a350852f1cd07f1497ec96bf5797b4b786c84274c15ac9bce7114d334e365b55', ['480x800', 270, true]], // Immortals, touch and orientation tested
    ['c71e3a858a27550c45ca9a3d6016b4a6eb1b6ab23fbf826d8305e1331df52fde', ['480x800', 270, true]], // Zombie Infection 2, touch and orientation tested
    ['38bb2eda397d5f62b5dfb394d495ff3fc7deb691e186275c51e4779ecc105ec0', ['480x800', 270, true]], // Kingdoms & Lords, touch and orientation tested
    ['a694b756c13a853aa9ab5693eda9d4fd3bdf4049d342971f0906334dd3ae974a', ['480x800', 0, true]], // Danger Dash, touch and orientation tested
    ['86f9bc9df15d6bbd315ae151666bcfa980ca5d47b44890998d2f64aa0d861afd', ['480x800', 0, true]], // Crash Test Dummies 2, touch and orientation tested
    ['17fe076be26ca50b55ff7fb10a8ff9a162263dee410c46bb9826aa1145172dcc', ['480x800', 270, true]], // The Avengers, touch menu verified
    ['7c60d4b7f7bf9444565f72611e0212a6f3c376c25a9184a2d968bc760f1ee096', ['480x800', 270, true]], // LEGO Batman, touch menu verified
    ['4a27f4d8a228805c5bdecd0fa6b584e5ffa35874307cbc4d7c586eed0e104bcb', ['480x800', 270, true]], // Asphalt 6, touch menu verified
    ['30b65910ec53479b480088e6fc4bed445512533cd34cee284eca70b7a1977d35', ['480x800', 270, true]], // Die Hard 5, GT-S8000
    ['3db6f95968de65d0cc61ab3a67d9979dfef4f8af9cfcdc59c5723aab9231bdd3', ['480x800', 270, true]], // Cars: Hotshot Racing
    ['441cdd8eb8c932b89d81891a0dedcf9993fb6f2e2762e9c6465ca5f0a75c7f2e', ['480x800', 270, true]], // Modern Combat 2
    ['5d8486931d00a911a58fb2c952b5c9b1b92142212e4a232a70c54778cb7c59c4', ['480x800', 270, true]], // Modern Combat 4
    ['995e96001854250161dfdb3e2281a5906806ad98617db0a6683ee54158e00305', ['480x800', 270, true]], // Real Football 2013
    ['9efaaf2f0c2adc5e325b83783feb79e8587c07c265db5b61652ab18aed49e285', ['480x800', 270, true]], // Wonder Zoo
    ['97a20fda7b3df3d85d5b73f93b4933eaf688f59ecc3a8772d7b4354ee20fa148', ['480x800', 270, true]], // Gangstar Rio, tested imported build
    ['9c16b7275d66cf5b1c148a2aea04c7b9dbcc1b77e52e8d6e3482f7c0f746d8c0', ['480x800', 270, true]], // Amazing Spider-Man 2, tested imported build
  ]);
  const validRotation = value => [0, 90, 180, 270].includes(value);
  function sizeKey(value) {
    const parts = String(value || '').trim().match(/^(?:size-)?(\d+)\s*[x,×]\s*(\d+)$/i)?.slice(1).map(Number);
    return parts?.every(n => n >= 64 && n <= 2048) ? parts.join('x') : '';
  }
  function parseAttributes(text) {
    const fields = Object.create(null);
    for (const row of String(text || '').replace(/\r\n|\r/g, '\n').replace(/\n /g, '').split('\n')) {
      const colon = row.indexOf(':');
      if (colon !== -1) fields[row.slice(0, colon).trim()] = row.slice(colon + 1).trim();
    }
    return fields;
  }

  // Require a concrete implementation of a Java ME touch callback. A filename,
  // a class's symbol strings, or a reference to a pointer callback aren't enough.
  function hasTouchCallback(bytes) {
    try {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      if (view.getUint32(0) !== 0xcafebabe) return false;
      let p = 8;
      const u1 = () => view.getUint8(p++);
      const u2 = () => { const v = view.getUint16(p); p += 2; return v; };
      const u4 = () => { const v = view.getUint32(p); p += 4; return v; };
      const utf = [];
      const count = u2();
      const decoder = new TextDecoder();
      for (let i = 1; i < count; i++) {
        const tag = u1();
        if (tag === 1) {
          const n = u2();
          utf[i] = decoder.decode(bytes.subarray(p, p + n));
          p += n;
        } else if (tag === 5 || tag === 6) { p += 8; i++; }
        else if ([3, 4, 9, 10, 11, 12, 17, 18].includes(tag)) p += 4;
        else if ([7, 8, 16, 19, 20].includes(tag)) p += 2;
        else if (tag === 15) p += 3;
        else return false;
      }
      p += 6;
      const interfaceCount = u2(); p += interfaceCount * 2;
      const readMember = inspect => {
        const flags = u2(), name = utf[u2()], type = utf[u2()], n = u2();
        const callback = inspect && !(flags & (0x0100 | 0x0400 | 0x0008))
          && type === '(II)V' && /^(pointerPressed|pointerReleased|pointerDragged)$/.test(name);
        for (let i = 0; i < n; i++) {
          const attr = utf[u2()], len = u4();
          if (p + len > bytes.length) throw new RangeError('Invalid class attribute');
          if (callback && attr === 'Code' && len >= 13) {
            const codeLength = view.getUint32(p + 4);
            if (codeLength >= 5 && codeLength <= len - 12) return true;
          }
          p += len;
        }
        return false;
      };
      const fields = u2();
      for (let i = 0; i < fields; i++) readMember(false);
      const methods = u2();
      for (let i = 0; i < methods; i++) if (readMember(true)) return true;
    } catch { /* Truncated or unfamiliar class bytecode is inconclusive. */ }
    return false;
  }

  function bool(value) {
    if (/^(true|1|yes)$/i.test(value || '')) return true;
    if (/^(false|0|no)$/i.test(value || '')) return false;
    return null;
  }

  function declaredDisplay(tags) {
    const pair = (w, h) => (tags.get(w) && tags.get(h)) ? sizeKey(tags.get(w) + 'x' + tags.get(h)) : '';
    const get = name => sizeKey(tags.get(name));
    // A developer's original drawing size takes precedence over the handset's
    // scaled target. Screen dimensions do not determine whether art is rotated.
    const size = get('nokia-midlet-original-display-size')
      || get('lge-midlet-display-original-size')
      || pair('mf-screen-width', 'mf-screen-height')
      || get('semc-screen-size')
      || get('midlet-screen-size')
      || get('samsung-midlet-screen-size')
      || pair('lge-midlet-targetlcd-width', 'lge-midlet-targetlcd-height')
      || pair('lge-midlet-width', 'lge-midlet-height')
      || pair('lge-targetlcd-width', 'lge-targetlcd-height')
      || get('nokia-midlet-target-display-size');
    const orientation = ['nokia-midlet-app-orientation', 'lge-midlet-display-mode', 'midlet-screen-mode', 'midlet-screenmode', 'screenmode']
      .map(k => String(tags.get(k) || '').toLowerCase()).find(v => v === 'landscape' || v === 'portrait') || '';
    // Orientation is a fallback shape, not evidence for a 90° vs 270° turn.
    return { size, orientation };
  }

  async function detect(buffer, directory, readEntry) {
    const fileNames = Object.keys(directory || {});
    const manifestFile = fileNames.find(k => /^META-INF\/MANIFEST\.MF$/i.test(k));
    let manifest = Object.create(null);
    if (manifestFile) {
      try { manifest = parseAttributes(new TextDecoder().decode(await readEntry(directory[manifestFile], 65536))); } catch { /* Metadata is optional. */ }
    }
    const tags = new Map(Object.entries(manifest).map(([name, value]) => [name.toLowerCase(), value]));
    const midlet = tags.get('midlet-1')?.match(/,\s*([\w$]+(?:\.[\w$]+)*)\s*$/)?.[1] || '';
    let exact;
    let fingerprint = '';
    try {
      if (buffer.byteLength <= 25 * 1024 * 1024) {
        const digest = await crypto.subtle.digest('SHA-256', buffer);
        const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
        fingerprint = hex;
        exact = verified.get(hex);
      }
    } catch { /* A secure-context digest is an enhancement. */ }
    if (exact) return { manifest, midlet, sizeKey: exact[0], rotation: exact[1], touch: exact[2], fingerprint, sizeSource: 'Verified JAR build' };

    const { size, orientation } = declaredDisplay(tags);
    const declaredTouch = bool(tags.get('midlet-touch-support')) ?? bool(tags.get('touchscreen'));
    let touch = declaredTouch;
    if (touch === null && midlet) {
      const className = midlet.replace(/\./g, '/') + '.class';
      const candidates = fileNames.filter(k => k.endsWith('.class') && directory[k].uncompressed_len <= 256 * 1024)
        .sort((a, b) => a === className ? -1 : b === className ? 1 : directory[b].uncompressed_len - directory[a].uncompressed_len)
        .slice(0, 48);
      let budget = 2 * 1024 * 1024;
      for (const k of candidates) {
        const entry = directory[k];
        if (entry.uncompressed_len > budget) continue;
        budget -= entry.uncompressed_len;
        try {
          if (hasTouchCallback(await readEntry(entry, 256 * 1024))) { touch = true; break; }
        } catch { /* One unreadable class doesn't invalidate the archive. */ }
      }
    }
    // Dimensions describe the LCD, not which way the game paints into it.
    // Only honor a directional rotation when the exact archive was verified.
    return { manifest, midlet, sizeKey: size, rotation: null, orientation, fingerprint, touch, sizeSource: size ? 'Declared in the JAR' : 'Automatic · verify in preview' };
  }

  window.JarcadeUploadPlayback = { detect, parseAttributes, sizeKey, validRotation, hasTouchCallback };
})();
