/**
 * JARCADE — Admin Test Lab
 *
 * Persistence: API (when JARCADE_DATA_DIR is set) + browser localStorage.
 * Repo files for agents: admin/test-queue.json, admin/game-issues.json, admin/test-jars/*.jar
 */
(function () {
  'use strict';

  const QUEUE_FILE = 'test-queue.json';
  const JARS_DIR = 'test-jars/';
  const LS_QUEUE_KEY = 'jarcade-admin-test-queue';
  const LS_ISSUES_KEY = 'jarcade-admin-game-issues';

  const ISSUE_LABELS = {
    blank: 'Black / white screen — nothing showing',
    lag: 'Lag, freeze, or crashes the site',
    orientation: 'Sideways, wrong size, or wrong orientation',
  };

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

  function hasIssues(issues) {
    return !!(issues && (issues.blank || issues.lag || issues.orientation));
  }

  function testStatus(game) {
    if (game.working && game.hadIssues) return 'Fixed';
    if (game.working) return 'Working';
    if (hasIssues(game.issues)) return 'Not working';
    return 'Untested';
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

  function buildIssuesPayload() {
    const flagged = games
      .map(normalizeGame)
      .filter((g) => hasIssues(g.issues) || g.hadIssues)
      .map((g) => {
        const labels = Object.entries(g.issues)
          .filter(([, on]) => on)
          .map(([key]) => ISSUE_LABELS[key] || key);
        return {
          id: g.id,
          name: g.name,
          jarFile: g.jarFile,
          status: testStatus(g),
          issues: g.issues,
          issueLabels: labels,
          device: g.device,
          working: g.working,
          hadIssues: g.hadIssues,
        };
      });

    return {
      version: 1,
      updatedAt: new Date().toISOString(),
      description: 'Games with reported issues from the Admin Test Lab. Agents: read this file when fixing broken games.',
      games: flagged,
    };
  }

  function mergeGameLists(...lists) {
    const byId = new Map();
    lists.forEach((list) => {
      (list || []).forEach((raw) => {
        const next = normalizeGame(raw);
        if (!next.id) return;
        const prev = byId.get(next.id);
        byId.set(next.id, prev ? normalizeGame({ ...prev, ...next }) : next);
      });
    });
    return Array.from(byId.values());
  }

  function saveToLocalStorage() {
    try {
      localStorage.setItem(LS_QUEUE_KEY, JSON.stringify(payload()));
      localStorage.setItem(LS_ISSUES_KEY, JSON.stringify(buildIssuesPayload()));
    } catch (err) {
      console.warn('[TestLab] Could not save to localStorage:', err);
    }
  }

  function loadFromLocalStorage() {
    const raw = localStorage.getItem(LS_QUEUE_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw);
    return (data.games || []).map(normalizeGame);
  }

  async function loadFromStatic() {
    const res = await fetch(`${QUEUE_FILE}?t=${Date.now()}`);
    if (!res.ok) throw new Error('Could not load test-queue.json');
    const data = await res.json();
    return (data.games || []).map(normalizeGame);
  }

  async function loadFromApi() {
    const res = await fetch(`${apiBase()}/admin/test-queue`);
    if (!res.ok) throw new Error('API test queue unavailable');
    const data = await res.json();
    return (data.games || []).map(normalizeGame);
  }

  async function init() {
    if (ready) return ready;
    ready = (async () => {
      let staticGames = [];
      let apiGames = [];
      let localGames = [];

      try {
        staticGames = await loadFromStatic();
      } catch {
        /* optional repo file */
      }

      try {
        localGames = loadFromLocalStorage();
      } catch {
        /* corrupted localStorage */
      }

      if (apiBase()) {
        try {
          apiGames = await loadFromApi();
        } catch {
          /* API unavailable — localStorage + static still work */
        }
      }

      games = mergeGameLists(staticGames, apiGames, localGames);

      if (games.length) {
        saveToLocalStorage();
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
    saveToLocalStorage();

    if (apiBase()) {
      try {
        const res = await fetch(`${apiBase()}/admin/test-queue`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(payload()),
        });
        if (res.ok) {
          window.dispatchEvent(new CustomEvent('jarcade:test-queue-changed'));
          return { saved: true, mode: 'api' };
        }
      } catch {
        /* fall through to local-only save */
      }
    }

    window.dispatchEvent(new CustomEvent('jarcade:test-queue-changed'));
    return { saved: true, mode: 'local' };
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

    if (window.JarcadeJarValidator?.validateJar) {
      const result = await window.JarcadeJarValidator.validateJar(file);
      if (!result.valid) {
        throw new Error(result.error);
      }
      if (result.warnings?.length) {
        result.warnings.forEach((w) => console.warn('[TestLab]', w));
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

    if (window.JarcadeUploads?.getJarBlob) {
      const blob = await JarcadeUploads.getJarBlob(game.id);
      if (blob) return { buffer: await blob.arrayBuffer(), jarFile };
    }

    const res = await fetch(jarUrl(jarFile));
    if (res.ok) return { buffer: await res.arrayBuffer(), jarFile };

    throw new Error(`Missing ${jarFile}. Upload it again on this page, or put it in jarcade/admin/test-jars/.`);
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
    buildIssuesPayload,
  };
})();
