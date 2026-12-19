/* Inspect Java ME archive bytes, never run uploaded code to detect settings. */
(() => {
  'use strict';

  // Measured profiles are keyed by the full original archive, not a filename,
  // title or class name. The same MIDlet can have multiple screen-size builds.
  const verified = new Map([
    ['7c1c1d5ee9bfceb583586649e7a5e26c83d0850fe0d0404ba1e13c3c4e7d3f29', ['480x800', 270, true]], // The Amazing Spider-Man, exact WVGA test archive
    ['ae40438aa5f93965462748de0ea5fa079e6bcb9a467ff7a132d3b4becf3ea0db', ['480x800', 270, true]], // Men in Black 3, exact WVGA test archive
    ['99b12335971a6bc55e2eaf7a7e90b81dd834cda6ed657a97eb56ece6813dc347', ['480x800', 270, true]], // Total Conquest, exact WVGA test archive
    ['7bce3d01f0d8130c5465eb1555c56eec7ec060769c48c15857d8c1242c6c3602', ['480x800', 270, true]], // Ferrari GT 2 Revolution, exact WVGA test archive
    ['c6e5fe1b2570ddded5ec9cc3c32d8835b1562d70d8fd72da0c13dcc009275a2c', ['480x800', 270, true]], // Driver: San Francisco, verified landscape WVGA build
    ['54c8413e22bb1fe547ab77b670fcf05b2bb81617c89014a2d0ad5c5a63f3decb', ['800x480', 0, true]], // Assassin's Creed II, native landscape, native touch verified
    ['6e0afe6104a629568aa5f41f8bfd19217143e9573c2beb56143da2db8d25a116', ['480x800', 270, true]], // Assassin's Creed III, rotated landscape with native touch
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
    ['9aa511267ad7dc4e7683e1dca317725b72b75a128d0a3fe562415345be493acf', ['480x800', 270, true]], // Gangstar Rio, verified repository QA build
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
  function inspectClass(bytes, votes = null) {
    try {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      if (view.getUint32(0) !== 0xcafebabe) return false;
      let p = 8;
      const u1 = () => view.getUint8(p++);
      const u2 = () => { const v = view.getUint16(p); p += 2; return v; };
      const u4 = () => { const v = view.getUint32(p); p += 4; return v; };
      const utf = [], refs = [];
      let touch = false;
      const count = u2();
      const decoder = new TextDecoder();
      for (let i = 1; i < count; i++) {
        const tag = u1();
        if (tag === 1) {
          const n = u2();
          utf[i] = decoder.decode(bytes.subarray(p, p + n));
          p += n;
        } else if (tag === 5 || tag === 6) { p += 8; i++; }
        else if ([10, 12].includes(tag)) refs[i] = [u2(), u2()];
        else if (tag === 7) refs[i] = [u2()];
        else if ([3, 4, 9, 11, 17, 18].includes(tag)) p += 4;
        else if ([8, 16, 19, 20].includes(tag)) p += 2;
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
          if (inspect && attr === 'Code' && len >= 13) {
            const codeLength = view.getUint32(p + 4);
            if (codeLength >= 5 && codeLength <= len - 12) {
              if (callback) touch = true;
              if (votes) screenOperations(view, p + 8, p + 8 + codeLength, utf, refs, votes);
            }
          }
          p += len;
        }
        return false;
      };
      const fields = u2();
      for (let i = 0; i < fields; i++) readMember(false);
      const methods = u2();
      for (let i = 0; i < methods; i++) readMember(true);
      return touch;
    } catch { /* Truncated or unfamiliar class bytecode is inconclusive. */ }
    return false;
  }

  const hasTouchCallback = bytes => inspectClass(bytes);
  const wvgaSizes = new Set(['480x800', '800x480']);

  // Count screen-sized drawing operations, not arbitrary numbers, embedded
  // screenshots or filenames. Only inspect bytecode; never run the JAR here.
  function screenOperations(view, start, end, utf, refs, votes) {
    const at = i => view.getUint8(i);
    let previous = [];
    for (let i = start; i < end;) {
      const op = at(i);
      let length = 1;
      if (op === 0xaa || op === 0xab) {
        const aligned = i + 1 + ((4 - ((i + 1 - start) % 4)) % 4);
        const header = op === 0xaa ? 12 : 8;
        if (aligned + header > end) return;
        const count = op === 0xaa ? view.getInt32(aligned + 8) - view.getInt32(aligned + 4) + 1 : view.getInt32(aligned + 4);
        if (count < 0 || count > (end - aligned - header) / (op === 0xaa ? 4 : 8)) return;
        length = aligned - i + header + count * (op === 0xaa ? 4 : 8);
      } else if (op === 0xc4) {
        if (i + 1 >= end) return;
        length = at(i + 1) === 0x84 ? 6 : 4;
      } else if ([0xb9, 0xba, 0xc8, 0xc9].includes(op)) length = 5;
      else if (op === 0xc5) length = 4;
      else if (op === 0x11 || op === 0x13 || op === 0x14 || op === 0x84 || (op >= 0x99 && op <= 0xa8) ||
        (op >= 0xb2 && op <= 0xb8) || [0xbb, 0xbd, 0xc0, 0xc1, 0xc6, 0xc7].includes(op)) length = 3;
      else if ([0x10, 0x12, 0xa9, 0xbc].includes(op) || (op >= 0x15 && op <= 0x19) || (op >= 0x36 && op <= 0x3a)) length = 2;
      if (i + length > end || op > 0xc9) return;

      // Some WVGA ports paint a logical 800×480 scene into a 480×800
      // canvas. Corroborate that case with an actual portrait canvas clip.
      if (op === 0x11 && previous.at(-1) === 800 && view.getInt16(i + 1) === 480) {
        const wide = votes.get('800x480') || { clips: 0, surfaces: 0 };
        wide.logicalPairs = (wide.logicalPairs || 0) + 1;
        votes.set('800x480', wide);
      }

      if (op === 0xb6 || op === 0xb8) {
        const [owner, member] = refs[view.getUint16(i + 1)] || [];
        const [name, descriptor] = refs[member] || [];
        const klass = utf[refs[owner]?.[0]];
        const [x, y, w, h] = [...Array(4 - previous.length), ...previous];
        const key = sizeKey(w + 'x' + h);
        const clip = op === 0xb6 && klass === 'javax/microedition/lcdui/Graphics' &&
          utf[name] === 'setClip' && utf[descriptor] === '(IIII)V' && x === 0 && y === 0;
        const surface = op === 0xb8 && klass === 'javax/microedition/lcdui/Image' &&
          utf[name] === 'createImage' && utf[descriptor] === '(II)Ljavax/microedition/lcdui/Image;';
        if (key && (clip || surface)) {
          const sample = votes.get(key) || { clips: 0, surfaces: 0 };
          if (clip) sample.clips++;
          else sample.surfaces++;
          votes.set(key, sample);
        }
      }
      const constant = op === 0x11 ? view.getInt16(i + 1) : op === 0x10 ? view.getInt8(i + 1) : op >= 0x02 && op <= 0x08 ? op - 3 : undefined;
      previous.push(constant);
      if (previous.length > 4) previous.shift();
      i += length;
    }
  }

  function estimateDisplay(votes) {
    const ranked = Array.from(votes, ([size, v]) => ({ size, score: 2 * v.clips + v.surfaces, clips: v.clips }))
      .sort((a, b) => b.score - a.score);
    const [first, second] = ranked;
    if (first && wvgaSizes.has(first.size) && first.clips >= 2 && first.score >= 6 &&
      first.score >= 3 * (second?.score || 0)) return first.size;
    const wide = votes.get('800x480');
    const portrait = votes.get('480x800');
    const conflicting = ranked.find(v => !wvgaSizes.has(v.size));
    if (portrait?.clips >= 1 && wide?.logicalPairs >= 12 && wide.clips <= 1 &&
      (conflicting?.score || 0) < 3) return '480x800';
    return '';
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
      || get('midlet-display-size') || get('midlet-original-display-size')
      || pair('midlet-screen-width', 'midlet-screen-height')
      || pair('samsung-midlet-screen-width', 'samsung-midlet-screen-height')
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
    const { size, orientation } = declaredDisplay(tags);
    const declaredTouch = bool(tags.get('midlet-touch-support')) ?? bool(tags.get('touchscreen'));
    let touch = exact?.[2] ?? declaredTouch;
    const votes = !exact && !size ? new Map() : null;
    if ((votes || touch === null) && midlet) {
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
          if (inspectClass(await readEntry(entry, 256 * 1024), votes) && touch === null) touch = true;
          if (!votes && touch !== null) break;
        } catch { /* One unreadable class doesn't invalidate the archive. */ }
      }
    }
    // Dimensions describe the LCD, not which way the game paints into it.
    // Only honor a directional rotation when the exact archive was verified.
    const estimated = votes ? estimateDisplay(votes) : '';
    return { manifest, midlet, sizeKey: exact?.[0] || size || estimated, rotation: exact?.[1] ?? null,
      orientation, fingerprint, touch, estimated: !!estimated,
      sizeSource: exact ? 'Verified JAR build' : size ? 'Declared in the JAR' :
        estimated ? 'Estimated from game code · confirm in preview' : 'Not identified · choose a size if the preview is cropped' };
  }

  function exactDisplayProfile(fingerprint) {
    const known = verified.get(fingerprint);
    if (!known) return null;
    const [sizeKey, rotation, touch] = known;
    return { sizeKey, rotation, touch };
  }

  window.JarcadeUploadPlayback = { detect, parseAttributes, sizeKey, validRotation, hasTouchCallback, exactDisplayProfile };
})();
