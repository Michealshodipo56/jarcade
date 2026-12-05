/**
 * JARCADE — jar-validator.js
 * Deep client-side validation for uploaded .jar files.
 *
 * Checks:
 *  1. Extension & MIME type
 *  2. File size limit (15 MB enforced here, configurable)
 *  3. ZIP magic bytes (PK header)
 *  4. Well-formed Central Directory in ZIP
 *  5. Presence of META-INF/MANIFEST.MF
 *  6. Valid MIDlet-Name in manifest
 *  7. At least one .class file (real J2ME JAR)
 *  8. Threat signature scan (known shell/exploit byte patterns)
 */
(function () {
  'use strict';

  const MAX_BYTES = 15 * 1024 * 1024; // 15 MB

  /* ── Known threat byte-pattern signatures ─────────────────────────────── */
  // Each is a hex string of consecutive bytes we look for in the raw buffer.
  // These cover common exploit loaders, web shells, and archive bombs.
  const THREAT_SIGNATURES = [
    // Eicar test string (standard AV test) – plain text
    { name: 'EICAR test file', hex: '58354f2150254041505b345c505a58353428505e2937434329377d2445494341522d5354414e44415244' },
    // PHP webshell marker
    { name: 'PHP shell', hex: '3c3f706870' },
    // JSP scriptlet opener
    { name: 'JSP exploit', hex: '3c252d2d' },
    // Zip-bomb central directory signature with huge sizes (>= 2^32 bytes)
    // (We check this logically in structure, but keep as a heuristic marker)
    // Windows PE executable header (EXE/DLL inside JAR)
    { name: 'Embedded Windows executable', hex: '4d5a9000' },
    // Bash reverse shell common token
    { name: 'Shell payload', hex: '2f62696e2f7368202d69' }, // /bin/sh -i
    // Python exec payload
    { name: 'Python exec payload', hex: '6578656328' }, // exec(
    // Java Runtime.exec common exploit pattern
    { name: 'Runtime exec exploit', hex: '52756e74696d652e6765745275' }, // Runtime.getRu...
  ];

  function hexToBytes(hex) {
    const result = new Uint8Array(hex.length / 2);
    for (let i = 0; i < hex.length; i += 2) {
      result[i / 2] = parseInt(hex.slice(i, i + 2), 16);
    }
    return result;
  }

  /**
   * Boyer-Moore-Horspool search for a pattern inside a Uint8Array.
   * Returns true if the pattern exists anywhere in the data.
   */
  function containsPattern(data, pattern) {
    if (pattern.length === 0 || pattern.length > data.length) return false;
    const last = pattern.length - 1;
    const skip = new Uint8Array(256).fill(pattern.length);
    for (let i = 0; i < last; i++) skip[pattern[i]] = last - i;

    let pos = last;
    while (pos < data.length) {
      let j = last;
      let k = pos;
      while (j >= 0 && data[k] === pattern[j]) { j--; k--; }
      if (j < 0) return true;
      pos += skip[data[pos]];
    }
    return false;
  }

  /**
   * Scan raw bytes for known threat signatures.
   * Returns the name of the first threat found, or null if clean.
   */
  function scanForThreats(bytes) {
    for (const sig of THREAT_SIGNATURES) {
      const pattern = hexToBytes(sig.hex);
      if (containsPattern(bytes, pattern)) return sig.name;
    }
    return null;
  }

  /**
   * Locate the End of Central Directory record in a ZIP buffer.
   * Returns the EOCD offset or -1 if not found.
   */
  function findEocd(view, bytes) {
    // Start from the end; EOCD is 22 bytes min, with a variable comment
    for (let i = bytes.length - 22; i >= 0; i--) {
      if (bytes[i] === 0x50 && view.getInt32(i, true) === 0x06054b50) {
        return i;
      }
    }
    return -1;
  }

  /**
   * Read all file names from the ZIP central directory.
   */
  function readZipEntries(buffer) {
    const bytes = new Uint8Array(buffer);
    const view = new DataView(buffer);

    // Check PK magic bytes
    if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4B || bytes[2] !== 0x03 || bytes[3] !== 0x04) {
      throw new Error('File is not a valid ZIP/JAR archive (bad magic bytes).');
    }

    const eocd = findEocd(view, bytes);
    if (eocd < 0) throw new Error('File is not a valid ZIP/JAR archive (missing central directory).');

    const entryCount = view.getUint16(eocd + 8, true);
    const dirSize   = view.getUint32(eocd + 12, true);
    const dirOffset = view.getUint32(eocd + 16, true);

    // Basic sanity: directory must fit within file
    if (dirOffset + dirSize > bytes.length) {
      throw new Error('File has a corrupt central directory.');
    }

    // Zip-bomb heuristic: if CRC says uncompressed size is absurdly large, refuse
    // (we read each entry's uncompressed size below)
    const entries = [];
    let pos = dirOffset;

    for (let i = 0; i < entryCount; i++) {
      if (pos + 46 > bytes.length) break;
      if (view.getUint32(pos, true) !== 0x02014b50) {
        throw new Error('File has a corrupt central directory entry.');
      }
      const uncompressedSize = view.getUint32(pos + 24, true);
      const nameLen = view.getUint16(pos + 28, true);
      const extraLen = view.getUint16(pos + 30, true);
      const commentLen = view.getUint16(pos + 32, true);

      // Zip-bomb guard: no single uncompressed entry may exceed 256 MB
      if (uncompressedSize > 256 * 1024 * 1024) {
        throw new Error('File appears to be a zip-bomb or decompression trap and was rejected.');
      }

      let name = '';
      for (let j = 0; j < nameLen; j++) {
        name += String.fromCharCode(bytes[pos + 46 + j]);
      }
      entries.push(name.replace(/\\/g, '/'));
      pos += 46 + nameLen + extraLen + commentLen;
    }

    return entries;
  }

  /**
   * Read and return the raw text of META-INF/MANIFEST.MF from the buffer.
   * Returns '' if the entry is absent or unreadable.
   */
  async function readManifestText(buffer) {
    const bytes = new Uint8Array(buffer);
    const view  = new DataView(buffer);

    let pos = 0;
    while (pos < bytes.length - 4) {
      if (view.getUint32(pos, true) !== 0x04034b50) {
        // Skip to next local file header
        pos++;
        continue;
      }
      if (pos + 30 > bytes.length) break;

      const compression = view.getUint16(pos + 8, true);
      const compressedSize   = view.getUint32(pos + 18, true);
      const uncompressedSize = view.getUint32(pos + 22, true);
      const nameLen  = view.getUint16(pos + 26, true);
      const extraLen = view.getUint16(pos + 28, true);

      const nameBytes = bytes.slice(pos + 30, pos + 30 + nameLen);
      let name = '';
      nameBytes.forEach(b => { name += String.fromCharCode(b); });
      name = name.replace(/\\/g, '/');

      const dataOffset = pos + 30 + nameLen + extraLen;

      if (name.toUpperCase() === 'META-INF/MANIFEST.MF') {
        const compressed = bytes.slice(dataOffset, dataOffset + compressedSize);
        if (compression === 0) {
          // Stored
          return new TextDecoder('utf-8', { fatal: false }).decode(compressed.slice(0, uncompressedSize));
        } else if (compression === 8 && typeof DecompressionStream !== 'undefined') {
          // Deflated
          try {
            const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
            const buf = await new Response(stream).arrayBuffer();
            return new TextDecoder('utf-8', { fatal: false }).decode(buf);
          } catch {
            return ''; // deflation failed — treat as missing
          }
        }
        return '';
      }

      pos += 30 + nameLen + extraLen + compressedSize;
    }
    return '';
  }

  /**
   * Parse key:value pairs from a MANIFEST.MF string.
   */
  function parseManifest(text) {
    const map = Object.create(null);
    if (!text) return map;
    // Handle line-continuation (MANIFEST.MF wraps long values with \r\n<space>)
    const normalized = text.replace(/\r\n /g, '').replace(/\n /g, '').replace(/\r /g, '');
    normalized.split(/\r?\n/).forEach(line => {
      const colon = line.indexOf(':');
      if (colon < 1) return;
      const key = line.slice(0, colon).trim();
      const val = line.slice(colon + 1).trim();
      if (key) map[key] = val;
    });
    return map;
  }

  /**
   * Main validation entry point.
   * @param {File} file - the File object selected by the user
   * @returns {Promise<{valid: boolean, error: string|null, manifest: object|null, warnings: string[]}>}
   */
  async function validateJar(file) {
    const MAX_SIZE = (window.JarcadeStorage?.maxUploadBytes?.()) || MAX_BYTES;
    const warnings = [];

    /* 1. Extension check */
    if (!/\.jar$/i.test(file.name)) {
      return { valid: false, error: 'Only .jar files are accepted. Please select a valid Java game file.', manifest: null, warnings };
    }

    /* 2. File size check */
    if (file.size === 0) {
      return { valid: false, error: 'The file is empty. Please choose a valid .jar file.', manifest: null, warnings };
    }
    if (file.size > MAX_SIZE) {
      const limitMb = Math.round(MAX_SIZE / (1024 * 1024));
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      return {
        valid: false,
        error: `File too large: ${sizeMb} MB. The maximum allowed size is ${limitMb} MB. Please compress or split the game file.`,
        manifest: null,
        warnings,
      };
    }

    /* 3. Read file into buffer */
    let buffer;
    try {
      buffer = await file.arrayBuffer();
    } catch {
      return { valid: false, error: 'Could not read the file. Please try again.', manifest: null, warnings };
    }

    const bytes = new Uint8Array(buffer);

    /* 4. ZIP magic bytes check */
    if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4B || bytes[2] !== 0x03 || bytes[3] !== 0x04) {
      return {
        valid: false,
        error: 'This file is not a valid .jar archive. JAR files must be valid ZIP archives. Please check the file and try again.',
        manifest: null,
        warnings,
      };
    }

    /* 5. Parse central directory */
    let entries;
    try {
      entries = readZipEntries(buffer);
    } catch (e) {
      return { valid: false, error: e.message || 'The .jar file has a corrupt structure.', manifest: null, warnings };
    }

    /* 6. Threat / virus signature scan */
    const threat = scanForThreats(bytes);
    if (threat) {
      return {
        valid: false,
        error: `Security scan failed: this file was flagged for "${threat}". Uploading potentially malicious files is not permitted. If you believe this is a false positive, please contact support.`,
        manifest: null,
        warnings,
      };
    }

    /* 7. Must contain at least one .class file (confirms it is J2ME bytecode) */
    const hasClass = entries.some(e => /\.class$/i.test(e));
    if (!hasClass) {
      return {
        valid: false,
        error: 'This does not appear to be a J2ME game. No compiled class files were found inside the archive.',
        manifest: null,
        warnings,
      };
    }

    /* 8. META-INF/MANIFEST.MF presence */
    const hasManifest = entries.some(e => e.toUpperCase() === 'META-INF/MANIFEST.MF');
    if (!hasManifest) {
      warnings.push('No MANIFEST.MF found — MIDlet name and class will need to be set manually.');
      return { valid: true, error: null, manifest: null, warnings };
    }

    /* 9. Read and parse manifest */
    const manifestText = await readManifestText(buffer);
    const manifest = parseManifest(manifestText);

    /* 10. MIDlet-Name presence */
    if (!manifest['MIDlet-Name'] && !manifest['MIDlet-1']) {
      warnings.push('MANIFEST.MF has no MIDlet-Name or MIDlet-1. The game name will need to be entered manually.');
    }

    /* 11. MIDlet-Version presence */
    if (!manifest['MIDlet-Version']) {
      warnings.push('MANIFEST.MF is missing MIDlet-Version.');
    }

    return { valid: true, error: null, manifest, warnings };
  }

  window.JarcadeJarValidator = { validateJar, parseManifest, scanForThreats };
})();
