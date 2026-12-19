/* Import reviewed repository archives through the standard, scanner-backed upload API. */
((root) => {
  'use strict';
  const manifestPath = '/admin/repo-test-games.json';
  const receiptPrefix = 'jarcade.repo-intake.v1.';
  const maxEntries = 50;

  function parse(data) {
    if (data?.version !== 1 || !Array.isArray(data.games) || data.games.length > maxEntries) {
      throw new Error('Invalid repository intake list (maximum 50 games).');
    }
    const ids = new Set(), hashes = new Set();
    return data.games.map(entry => {
      if (!entry || typeof entry.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,70}$/.test(entry.id) || ids.has(entry.id) ||
          typeof entry.name !== 'string' || !entry.name.trim() || new TextEncoder().encode(entry.name.trim()).length > 60 ||
          typeof entry.jar !== 'string' || !/^\/admin\/test-jars\/[a-z0-9][a-z0-9._-]{0,110}\.jar$/.test(entry.jar) ||
          typeof entry.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(entry.sha256) || hashes.has(entry.sha256) ||
          !['480x800', '800x480'].includes(entry.canvasSize) || entry.touch !== true) {
        throw new Error('Invalid or duplicate repository game.');
      }
      ids.add(entry.id);
      hashes.add(entry.sha256);
      return { ...entry, name: entry.name.trim(), canvasSize: 'size-' + entry.canvasSize,
        fileName: 'repo-' + entry.sha256 + '.jar' };
    });
  }

  async function archive(entry, maxBytes) {
    const response = await fetch(entry.jar, { redirect: 'error', signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error('The repository JAR could not load.');
    const reader = response.body?.getReader();
    if (!reader) throw new Error('The repository JAR is empty.');
    const chunks = [];
    let bytes = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        void reader.cancel().catch(() => {});
        throw new Error('The repository JAR exceeds the upload size limit.');
      }
      chunks.push(value);
    }
    const file = new File(chunks, entry.fileName, { type: 'application/java-archive' });
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    const checksum = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    if (checksum !== entry.sha256) throw new Error('The repository JAR does not match its recorded checksum.');
    return file;
  }

  async function sync({ listUploads, importJar, uploading, canImport, maxBytes = 15 * 1024 * 1024 }) {
    const response = await fetch(manifestPath, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error('Repository intake list could not load. Refresh to retry.');
    const games = parse(await response.json());
    const result = { imported: 0, failed: [] };
    if (!games.length) return result;
    if (!navigator.locks?.request) throw new Error('This browser cannot safely import repository games. Open Test Lab in a current browser.');
    return navigator.locks.request('jarcade-repo-intake-v1', async () => {
      if (!canImport()) return result;
      const { games: uploads } = await listUploads();
      if (!Array.isArray(uploads)) throw new Error('Could not check existing uploads; nothing was imported.');
      const existing = new Set(uploads.map(game => game.fileName || game.file_name));
      for (const entry of games) {
        if (!canImport()) break;
        const key = receiptPrefix + entry.sha256;
        const receipt = localStorage.getItem(key);
        if (existing.has(entry.fileName) || receipt === 'imported') {
          localStorage.setItem(key, 'imported');
          continue;
        }
        if (receipt === 'submitted') {
          result.failed.push(entry.name + ': previous upload was not confirmed. Check the upload queue before resubmitting.');
          continue;
        }
        try {
          uploading(entry.name);
          const file = await archive(entry, maxBytes);
          localStorage.setItem(key, 'submitted');
          try {
            await importJar(entry, file);
          } catch (error) {
            if (!/could not confirm/i.test(error.message)) localStorage.removeItem(key);
            throw error;
          }
          localStorage.setItem(key, 'imported');
          existing.add(entry.fileName);
          result.imported++;
        } catch (error) {
          result.failed.push(entry.name + ': ' + (error.message || 'Import failed.'));
          if (/sign in|authorization|could not confirm/i.test(error.message)) break;
        }
      }
      return result;
    });
  }

  root.JarcadeRepoIntake = { sync };
})(window);
