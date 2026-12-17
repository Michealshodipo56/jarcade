/* ZIP import only. Each extracted JAR still goes through the normal upload API. */
(function (scope) {
  'use strict';

  const MiB = 1024 * 1024;
  const maxZipBytes = 512 * MiB;
  const maxJarBytes = 20 * MiB;
  const maxExpandedBytes = 1024 * MiB;
  const maxEntries = 1200;
  const maxJars = 1000;
  const maxDirectoryBytes = 8 * MiB;
  const utf8 = new TextDecoder('utf-8', { fatal: true });
  const crcTable = Uint32Array.from({ length: 256 }, (_, number) => {
    for (let bit = 0; bit < 8; bit++) number = number & 1 ? (number >>> 1) ^ 0xEDB88320 : number >>> 1;
    return number >>> 0;
  });
  const view = buffer => new DataView(buffer);
  const invalid = () => new Error('This ZIP is damaged or uses an unsupported format.');

  function safeName(name) {
    return !/^[\\/]|^[a-z]:|[\\\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/i.test(name) &&
      !name.split('/').some(part => part === '..' || part === '.');
  }

  async function inspect(zip, jarLimit = maxJarBytes) {
    if (!/\.zip$/i.test(zip.name || '')) throw new Error('Choose a .zip file.');
    if (zip.size > maxZipBytes) throw new Error('This ZIP is over 512 MB. Split it into smaller batches.');
    if (zip.size < 22) throw invalid();

    const tailStart = Math.max(0, zip.size - 22 - 65535);
    const tail = view(await zip.slice(tailStart).arrayBuffer());
    let end = tail.byteLength - 22;
    while (end >= 0 && (tail.getUint32(end, true) !== 0x06054b50 ||
      end + 22 + tail.getUint16(end + 20, true) !== tail.byteLength)) end--;
    if (end < 0 || tail.getUint16(end + 4, true) || tail.getUint16(end + 6, true)) throw invalid();
    const count = tail.getUint16(end + 10, true);
    const directorySize = tail.getUint32(end + 12, true);
    const directoryStart = tail.getUint32(end + 16, true);
    if (tail.getUint16(end + 8, true) !== count || directoryStart + directorySize !== tailStart + end) throw invalid();
    if (count > maxEntries || directorySize > maxDirectoryBytes) throw new Error('Too many files in this ZIP. Split it into smaller batches.');

    const directory = view(await zip.slice(directoryStart, directoryStart + directorySize).arrayBuffer());
    const result = { entries: [], ignored: 0, rejected: [], directoryStart };
    let pos = 0, expanded = 0, jarCount = 0;
    for (let i = 0; i < count; i++) {
      if (pos + 46 > directorySize || directory.getUint32(pos, true) !== 0x02014b50) throw invalid();
      const length = directory.getUint16(pos + 28, true);
      const next = pos + 46 + length + directory.getUint16(pos + 30, true) + directory.getUint16(pos + 32, true);
      if (next > directorySize) throw invalid();
      const flags = directory.getUint16(pos + 8, true);
      const method = directory.getUint16(pos + 10, true);
      const checksum = directory.getUint32(pos + 16, true);
      const compressed = directory.getUint32(pos + 20, true);
      const size = directory.getUint32(pos + 24, true);
      const external = directory.getUint32(pos + 38, true);
      const disk = directory.getUint16(pos + 34, true);
      const offset = directory.getUint32(pos + 42, true);
      let name;
      try { name = utf8.decode(new Uint8Array(directory.buffer, pos + 46, length)); }
      catch { name = ''; }
      pos = next;
      if (!name || !/\.jar$/i.test(name) || name.startsWith('__MACOSX/') || name.split('/').pop().startsWith('._')) {
        result.ignored++;
        continue;
      }
      jarCount++;
      if (jarCount > maxJars) throw new Error('Import up to 1,000 JARs per ZIP.');
      const fileName = name.split('/').pop();
      const reject = reason => result.rejected.push({ name, reason });
      if (!safeName(name) || length > 512 || disk || ((external >>> 16) & 0xf000) === 0xa000) {
        reject('Unsupported archive entry.'); continue;
      }
      if ((flags & 0x2061) || ![0, 8].includes(method)) {
        reject('Encrypted or unsupported ZIP compression.'); continue;
      }
      if (size < 4 || size > Math.min(jarLimit, maxJarBytes) || compressed < 1 || compressed > maxJarBytes + MiB) {
        reject('JAR is empty or exceeds the upload size limit.'); continue;
      }
      if (offset + 30 > directoryStart || compressed > directoryStart - offset - 30 || (method === 0 && compressed !== size)) {
        reject('Invalid ZIP member size.'); continue;
      }
      expanded += size;
      if (expanded > maxExpandedBytes) throw new Error('Expanded JARs exceed 1 GB. Split the ZIP into smaller batches.');
      result.entries.push({ name, fileName, flags, method, checksum, compressed, size, offset });
    }
    if (pos !== directorySize) throw invalid();
    if (!jarCount) throw new Error('No JAR files were found in this ZIP.');
    return result;
  }

  async function extract(zip, item, directoryStart) {
    const header = view(await zip.slice(item.offset, item.offset + 30).arrayBuffer());
    if (header.byteLength !== 30 || header.getUint32(0, true) !== 0x04034b50 ||
      header.getUint16(6, true) !== item.flags || header.getUint16(8, true) !== item.method) throw invalid();
    const length = header.getUint16(26, true);
    if (length > 512) throw invalid();
    const dataStart = item.offset + 30 + length + header.getUint16(28, true);
    if (dataStart + item.compressed > directoryStart) throw invalid();
    if (utf8.decode(await zip.slice(item.offset + 30, item.offset + 30 + length).arrayBuffer()) !== item.name) throw invalid();

    const bytes = new Uint8Array(item.size);
    const payload = zip.slice(dataStart, dataStart + item.compressed);
    if (item.method === 0) bytes.set(new Uint8Array(await payload.arrayBuffer()));
    else {
      let stream;
      try { stream = payload.stream().pipeThrough(new DecompressionStream('deflate-raw')); }
      catch { throw new Error('This browser cannot read compressed ZIPs. Use an uncompressed ZIP or a newer browser.'); }
      const reader = stream.getReader();
      let size = 0;
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          if (size + value.length > item.size) {
            await reader.cancel();
            throw invalid();
          }
          bytes.set(value, size);
          size += value.length;
        }
        if (size !== item.size) throw invalid();
      } finally { reader.releaseLock(); }
    }
    let crc = 0xFFFFFFFF;
    for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
    if (((crc ^ 0xFFFFFFFF) >>> 0) !== item.checksum ||
      bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 3 || bytes[3] !== 4) throw invalid();
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    return {
      digest: Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join(''),
      file: new File([bytes], item.fileName, { type: 'application/java-archive' }),
    };
  }

  scope.JarcadeTestZip = Object.freeze({ inspect, extract });
})(globalThis);
