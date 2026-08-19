/**
 * JARCADE — Admin Test Lab (file-backed queue)
 *
 * Source of truth: admin/test-queue.json + admin/test-jars/*.jar in the repo.
 * When the API is running with JARCADE_DATA_DIR, saves write back to those files.
 */
(function () {
  'use strict';

  const QUEUE_FILE = 'test-queue.json';
  const JARS_DIR = 'test-jars/';
  let games = [];
  let ready = null;

  function apiBase() {
    const base = String(window.JARCADE_API_URL || '').replace(/\/$/, '');
    return base || '';
  }

  function slugId(name) {
    return String(name || 'game')
      .replace(/\.jar$/i, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `game-${Date.now()}`;
  }

  function prettyName(fileName) {
    return String(fileName || 'Untitled Game')
      .replace(/\.jar$/i, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeGame(game) {
    const issues = game.issues || {};
    return {
      id: game.id,
      name: game.name || prettyName(game.jarFile || game.fileName),
      jarFile: game.jarFile || game.fileName || '',
      fileName: game.fileName || game.jarFile || '',
      thumb: game.thumb || game.thumbnail || '../images/icon.webp',
      category: game.category || 'Test',
      publisher: game.publisher || 'Test Lab',
      uploader: game.uploader || 'Admin',
      size: game.size || '',
      dateSent: game.dateSent || game.uploadedAt || '',
      source: game.source || 'queue',
      issues: {
        blank: !!issues.blank,
        lag: !!issues.lag,
        orientation: !!issues.orientation,
      },
      device: game.device || '',
      working: !!game.working,
      hadIssues: !!game.hadIssues,
    };
  }

  function payload() {
    return {
      version: 1,
      updatedAt: new Date().toISOString(),
      games: games.map(normalizeGame),
    };
  }

  function downloadQueueFile() {
    const blob = new Blob([JSON.stringify(payload(), null, 2) + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'test-queue.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function loadFromStatic() {
    const res = await fetch(`${QUEUE_FILE}?t=${Date.now()}`);
    if (!res.ok) throw new Error('Could not load test-queue.json');
    const data = await res.json();
    games = (data.games || []).map(normalizeGame);
  }

  async function loadFromApi() {
    const res = await fetch(`${apiBase()}/admin/test-queue`);
    if (!res.ok) throw new Error('API test queue unavailable');
    const data = await res.json();
    games = (data.games || []).map(normalizeGame);
  }

  async function init() {
    if (ready) return ready;
    ready = (async () => {
      try {
        if (apiBase()) await loadFromApi();
        else throw new Error('no api');
      } catch {
        await loadFromStatic();
      }
      window.dispatchEvent(new CustomEvent('jarcade:test-queue-changed'));
      return games;
    })();
    return ready;
  }

  function getAll() {
    return games.map(normalizeGame);
  }

  async function persist() {
    const body = JSON.stringify(payload());
    if (apiBase()) {
      try {
        const res = await fetch(`${apiBase()}/admin/test-queue`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body,
        });
        if (res.ok) {
          window.dispatchEvent(new CustomEvent('jarcade:test-queue-changed'));
          return { saved: true, mode: 'api' };
        }
      } catch {
        /* fall through */
      }
    }
    downloadQueueFile();
    window.dispatchEvent(new CustomEvent('jarcade:test-queue-changed'));
    return {
      saved: false,
      mode: 'download',
      message: 'Saved a copy of test-queue.json — replace admin/test-queue.json in the project and commit it.',
    };
  }

  async function upsert(entry) {
    await init();
    const next = normalizeGame(entry);
    const index = games.findIndex((g) => g.id === next.id);
    if (index >= 0) games[index] = { ...games[index], ...next };
    else games.unshift(next);
    return persist();
  }

  async function patch(id, patchData) {
    await init();
    const index = games.findIndex((g) => g.id === id);
    if (index < 0) return { game: null, save: null };
    games[index] = normalizeGame({ ...games[index], ...patchData });
    const save = await persist();
    return { game: games[index], save };
  }

  async function remove(id) {
    await init();
    games = games.filter((g) => g.id !== id);
    return persist();
  }

  function jarUrl(jarFile) {
    return `${JARS_DIR}${encodeURIComponent(jarFile)}`;
  }

  async function uploadJar(file) {
    if (!file || !/\.jar$/i.test(file.name)) {
      throw new Error('Please choose a .jar file.');
    }

    // Deep validation: size, ZIP structure, threat scan, manifest
    if (window.JarcadeJarValidator?.validateJar) {
      const result = await window.JarcadeJarValidator.validateJar(file);
      if (!result.valid) {
        throw new Error(result.error);
      }
      if (result.warnings?.length) {
        result.warnings.forEach(w => console.warn('[TestLab]', w));
      }
    }

    const jarFile = file.name;
    const id = slugId(jarFile);

    let thumb = '../images/icon.webp';
    try {
      if (window.JarcadeUploads?.extractIconFromJar) {
        const extracted = await JarcadeUploads.extractIconFromJar(await file.arrayBuffer());
        if (extracted) thumb = extracted;
      }
    } catch {
      /* fallback to default */
    }

    if (apiBase()) {
      try {
        const form = new FormData();
        form.append('jar', file, jarFile);
        const res = await fetch(`${apiBase()}/admin/test-queue/jars`, {
          method: 'POST',
          body: form,
        });
        if (!res.ok) throw new Error('API jar upload failed');
      } catch {
        /* continue — jar may already exist in repo folder */
      }
    }

    if (window.JarcadeUploads?.saveJarBlob) {
      await JarcadeUploads.saveJarBlob(id, file);
    }

    const saveResult = await upsert({
      id,
      name: prettyName(jarFile),
      jarFile,
      fileName: jarFile,
      thumb,
      uploader: 'Admin',
      publisher: 'Test Lab',
      category: 'Test',
      size: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
      dateSent: 'Just now',
      source: 'test-page',
      issues: { blank: false, lag: false, orientation: false },
      device: '',
      working: false,
      hadIssues: false,
    });

    return { id, jarFile, saveResult };
  }

  async function fetchJarBuffer(game) {
    const jarFile = game.jarFile || game.fileName;
    if (!jarFile) throw new Error('This game has no jar file name.');

    const res = await fetch(jarUrl(jarFile));
    if (res.ok) return { buffer: await res.arrayBuffer(), jarFile };

    if (window.JarcadeUploads?.getJarBlob) {
      const blob = await JarcadeUploads.getJarBlob(game.id);
      if (blob) return { buffer: await blob.arrayBuffer(), jarFile };
    }

    throw new Error(`Missing ${jarFile}. Put it in jarcade/admin/test-jars/ and commit it.`);
  }

  async function play(game, platform = 'desktop') {
    if (!window.JarcadeUploads?.play) {
      throw new Error('Game player is not available.');
    }
    const { buffer, jarFile } = await fetchJarBuffer(game);
    await JarcadeUploads.play(game.id, {
      platform,
      skipChoice: true,
      jarName: jarFile,
      jarBuffer: buffer,
      name: game.name,
      fileName: jarFile,
      canvasSize: game.canvasSize || '',
      game: { ...game, fileName: jarFile },
    });
  }

  window.JarcadeTestLab = {
    init,
    getAll,
    upsert,
    patch,
    remove,
    uploadJar,
    play,
    jarUrl,
    prettyName,
    normalizeGame,
    persist,
  };
})();
