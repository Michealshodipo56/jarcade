/**
 * JARCADE — btest.js
 * Game Test Lab (public-facing) — full functionality script.
 *
 * Discovers games in java/test_games/, with manifest.json as an offline fallback.
 * Syncs reports to the backend report file, with localStorage and portable
 * report links/files retained as offline fallbacks.
 */
(function () {
  'use strict';

  /* ── Constants ── */
  const MANIFEST_URL = 'java/test_games/manifest.json';
  const JAR_BASE    = 'java/test_games/';
  const GITHUB_FOLDER_API = 'https://api.github.com/repos/michealshodipo56/jarcade/contents/java/test_games?ref=main';
  const LS_REPORTS  = 'btest_reports';
  const LS_ICONS    = 'btest_icons';          // icon data-URL cache
  const LS_REPORTER = 'btest_reporter_id';
  const SHARE_HASH  = '#btest-report=';
  const RELOAD_MS   = 5000;                   // poll interval for new files
  const REMOTE_SYNC_MS = 30000;
  const BTEST_DEFAULT_PROFILE = {
    sizeKey: '480x800',
    canvasSize: 'size-480x800',
    gameresize: 'resize-1',
    rotate: 270,
  };

  /* ── State ── */
  let allGames     = [];           // { jar, name, size, thumb, status, reports[] }
  let selectedGame = null;
  let filterTab    = 'all';
  let searchQuery  = '';
  let iconCache    = {};           // jar → data-URL
  let pollTimer    = null;
  let githubFolderCache = null;
  let githubFolderCacheUntil = 0;
  let lastRemoteSync = 0;

  /* ── DOM refs ── */
  const gList       = () => document.getElementById('btest-game-list');
  const gForm       = () => document.getElementById('btest-report-form');
  const gSelected   = () => document.getElementById('btest-selected-card');
  const gStats      = () => document.getElementById('btest-stats-row');
  const gSearch     = () => document.getElementById('btest-search');
  const gTabs       = () => document.getElementById('btest-tabs');
  const gEmptyState = () => document.getElementById('btest-empty');

  /* ────────────────────────────────────────────────────────────────
     HELPERS
  ──────────────────────────────────────────────────────────────── */
  function prettyName(fileName) {
    return String(fileName || '')
      .replace(/\.jar$/i, '')
      .replace(/[_\-]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim()
      .replace(/\b\w/g, c => c.toUpperCase());
  }

  function prettySize(bytes) {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / 1048576).toFixed(1)} MB`;
  }

  function slugify(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function loadReports() {
    try { return JSON.parse(localStorage.getItem(LS_REPORTS) || '{}'); }
    catch { return {}; }
  }

  function saveReports(data) {
    try { localStorage.setItem(LS_REPORTS, JSON.stringify(data)); }
    catch { /* quota exceeded */ }
  }

  function reportApiBases() {
    return [window.JARCADE_API_URL, window.JARCADE_API_FALLBACK_URL]
      .map(value => String(value || '').replace(/\/$/, ''))
      .filter((value, index, values) => value && values.indexOf(value) === index);
  }

  async function syncReportsFromBackend(force = false) {
    if (!force && Date.now() - lastRemoteSync < REMOTE_SYNC_MS) return false;
    lastRemoteSync = Date.now();
    for (const base of reportApiBases()) {
      try {
        const response = await fetch(`${base}/test-reports/`, {
          headers: { Accept: 'application/json' },
          cache: 'no-store',
        });
        if (!response.ok) continue;
        const packet = await response.json();
        mergeReports(packageReports(packet));
        return true;
      } catch {
        /* Try the fallback API, then continue with local reports. */
      }
    }
    return false;
  }

  async function saveReportToBackend(report) {
    for (const base of reportApiBases()) {
      try {
        const response = await fetch(`${base}/test-reports/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(report),
        });
        if (response.ok) return true;
      } catch {
        /* Try the fallback API, then retain the local/export copy. */
      }
    }
    return false;
  }

  function reporterId() {
    let id = localStorage.getItem(LS_REPORTER);
    if (!id) {
      id = typeof crypto?.randomUUID === 'function'
        ? crypto.randomUUID()
        : `device-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(LS_REPORTER, id);
    }
    return id;
  }

  function reportId() {
    return typeof crypto?.randomUUID === 'function'
      ? crypto.randomUUID()
      : `report-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function reportFingerprint(jar, report) {
    return report.id || [jar, report.ts, report.reporterId, report.device, (report.issues || []).join(','), report.details].join('|');
  }

  function mergeReports(incoming) {
    const current = loadReports();
    let added = 0;

    Object.entries(incoming || {}).forEach(([jar, entries]) => {
      if (!jar || !Array.isArray(entries)) return;
      const existing = Array.isArray(current[jar]) ? current[jar] : [];
      const known = new Set(existing.map(report => reportFingerprint(jar, report)));
      entries.forEach(report => {
        if (!report || typeof report !== 'object') return;
        const fingerprint = reportFingerprint(jar, report);
        if (known.has(fingerprint)) return;
        existing.push(report);
        known.add(fingerprint);
        added += 1;
      });
      existing.sort((a, b) => String(a.ts || '').localeCompare(String(b.ts || '')));
      current[jar] = existing;
    });

    saveReports(current);
    return added;
  }

  function encodePortableReport(data) {
    const bytes = new TextEncoder().encode(JSON.stringify(data));
    let binary = '';
    bytes.forEach(byte => { binary += String.fromCharCode(byte); });
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function decodePortableReport(value) {
    const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function portablePackage(reports, source = 'Jarcade Test Lab') {
    return {
      type: 'jarcade-btest-reports',
      version: 1,
      source,
      exportedAt: new Date().toISOString(),
      reports,
    };
  }

  function packageReports(data) {
    if (data?.type === 'jarcade-btest-reports' && data.reports) return data.reports;
    if (data?.reports && typeof data.reports === 'object') return data.reports;
    return data && typeof data === 'object' ? data : {};
  }

  function importSharedReportFromUrl() {
    if (!location.hash.startsWith(SHARE_HASH)) return 0;
    try {
      const packet = decodePortableReport(location.hash.slice(SHARE_HASH.length));
      const added = mergeReports(packageReports(packet));
      history.replaceState(null, '', `${location.pathname}${location.search}`);
      return added;
    } catch (error) {
      console.warn('[btest] Could not import shared report:', error);
      return -1;
    }
  }

  async function shareSingleReport(jar, gameName, report) {
    const packet = portablePackage({ [jar]: [report] }, gameName);
    const base = `${location.origin}${location.pathname}${location.search}`;
    const url = `${base}${SHARE_HASH}${encodePortableReport(packet)}`;
    const shareData = {
      title: `Jarcade report: ${gameName}`,
      text: `Game test report for ${gameName}. Open this link on the Jarcade Test Lab device to import it.`,
      url,
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
        return true;
      } catch (error) {
        if (error?.name === 'AbortError') return false;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      showToast('Report link copied. Send it to the admin to import.', 'success');
      return true;
    } catch {
      window.prompt('Copy this report link and send it to the admin:', url);
      return true;
    }
  }

  function exportAllReports() {
    const blob = new Blob([JSON.stringify(portablePackage(loadReports()), null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `jarcade-test-reports-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  async function importReportFile(file) {
    const data = JSON.parse(await file.text());
    return mergeReports(packageReports(data));
  }

  function loadIconCache() {
    try { iconCache = JSON.parse(localStorage.getItem(LS_ICONS) || '{}'); }
    catch { iconCache = {}; }
  }

  function saveIconCache() {
    try { localStorage.setItem(LS_ICONS, JSON.stringify(iconCache)); }
    catch { /* quota */ }
  }

  function gameStatus(jar) {
    const reports = loadReports();
    const gameReports = reports[jar] || [];
    if (!gameReports.length) return 'untested';
    const last = gameReports[gameReports.length - 1];
    const issues = last.issues || [];
    if (issues.includes('no_issues')) return 'working';
    if (issues.length > 0) return 'issues';
    return 'untested';
  }

  /* ────────────────────────────────────────────────────────────────
     ICON EXTRACTION FROM JAR
  ──────────────────────────────────────────────────────────────── */
  async function tryExtractIcon(jar) {
    if (iconCache[jar]) return iconCache[jar];

    try {
      const url = JAR_BASE + encodeURIComponent(jar) + '?t=' + Date.now();
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) return null;
      const buffer = await res.arrayBuffer();

      // Parse ZIP
      const bytes   = new Uint8Array(buffer);
      const view    = new DataView(buffer);
      if (view.getInt32(0, true) !== 0x04034B50) return null;

      // Find EOCD
      let eocd = bytes.length - 22;
      while (eocd >= 0) {
        if (view.getInt32(eocd, true) === 0x06054B50) break;
        eocd--;
      }
      if (eocd < 0) return null;

      const cdSize   = view.getInt32(eocd + 12, true);
      const cdOffset = view.getInt32(eocd + 16, true);

      // Read central directory
      const entries = {};
      let pos = cdOffset;
      while (pos < cdOffset + cdSize) {
        if (view.getInt32(pos, true) !== 0x02014B50) break;
        const compMethod   = view.getInt16(pos + 10, true);
        const compLen      = view.getInt32(pos + 20, true);
        const fnLen        = view.getInt16(pos + 28, true);
        const extraLen     = view.getInt16(pos + 30, true);
        const commentLen   = view.getInt16(pos + 32, true);
        const localOffset  = view.getInt32(pos + 42, true);
        let fname = '';
        for (let i = 0; i < fnLen; i++) fname += String.fromCharCode(bytes[pos + 46 + i]);
        const localFnLen    = view.getInt16(localOffset + 26, true);
        const localExtraLen = view.getInt16(localOffset + 28, true);
        const dataOffset    = localOffset + 30 + localFnLen + localExtraLen;
        entries[fname] = { compMethod, compLen, dataOffset };
        pos += 46 + fnLen + extraLen + commentLen;
      }

      // Find manifest to get icon path
      const mfKey = Object.keys(entries).find(k => /META-INF\/MANIFEST\.MF/i.test(k));
      let iconPath = '';
      if (mfKey) {
        const e   = entries[mfKey];
        const raw = new Uint8Array(buffer, e.dataOffset, e.compLen);
        let text  = '';
        if (e.compMethod === 0) {
          text = new TextDecoder().decode(raw);
        } else if (e.compMethod === 8 && typeof DecompressionStream !== 'undefined') {
          const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
          text = new TextDecoder().decode(await new Response(stream).arrayBuffer());
        }
        const m = text.match(/MIDlet-(?:Icon|1)\s*:\s*([^\r\n,]+)/i);
        if (m) {
          let raw2 = m[1].trim();
          if (raw2.includes(',')) raw2 = raw2.split(',').map(s => s.trim()).filter(Boolean)[1] || raw2;
          iconPath = raw2.replace(/^\/+/, '');
        }
      }

      // Try icon hit, then fall through to any PNG/GIF
      const candidates = iconPath
        ? [iconPath, ...Object.keys(entries).filter(k => /\.(png|gif|jpg|jpeg|bmp)$/i.test(k))]
        : Object.keys(entries).filter(k => /\.(png|gif|jpg|jpeg|bmp)$/i.test(k));

      for (const candidate of candidates) {
        const entry = entries[candidate];
        if (!entry) continue;
        const raw   = new Uint8Array(buffer, entry.dataOffset, entry.compLen);
        let imgBytes = raw;
        if (entry.compMethod === 8 && typeof DecompressionStream !== 'undefined') {
          try {
            const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
            imgBytes = new Uint8Array(await new Response(stream).arrayBuffer());
          } catch { continue; }
        }
        const ext   = (candidate.match(/\.(\w+)$/) || ['', 'png'])[1];
        const mime  = ext.toLowerCase() === 'gif' ? 'image/gif' : ext.toLowerCase() === 'jpg' || ext.toLowerCase() === 'jpeg' ? 'image/jpeg' : 'image/png';
        const b64   = btoa(Array.from(imgBytes).map(b => String.fromCharCode(b)).join(''));
        const dataUrl = `data:${mime};base64,${b64}`;

        iconCache[jar] = dataUrl;
        saveIconCache();
        return dataUrl;
      }
    } catch (err) {
      console.warn('[btest] icon extract failed for', jar, err);
    }
    return null;
  }

  /* ────────────────────────────────────────────────────────────────
     GAME DISCOVERY
  ──────────────────────────────────────────────────────────────── */
  async function loadDirectoryIndex() {
    const res = await fetch(JAR_BASE + '?t=' + Date.now(), { cache: 'no-cache' });
    if (!res.ok) return null;

    const html = await res.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const jars = Array.from(doc.querySelectorAll('a[href]'))
      .map(link => {
        try {
          const url = new URL(link.getAttribute('href'), new URL(JAR_BASE, location.href));
          return decodeURIComponent(url.pathname.split('/').pop() || '');
        } catch {
          return '';
        }
      })
      .filter(name => /\.jar$/i.test(name));

    return jars.length ? [...new Set(jars)].sort() : null;
  }

  async function loadGithubFolder() {
    if (githubFolderCache && Date.now() < githubFolderCacheUntil) return githubFolderCache;

    const res = await fetch(GITHUB_FOLDER_API, {
      cache: 'no-cache',
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) return null;

    const files = await res.json();
    if (!Array.isArray(files)) return null;
    const jars = files
      .filter(file => file?.type === 'file' && /\.jar$/i.test(file.name || ''))
      .map(file => file.name)
      .sort();

    githubFolderCache = jars;
    githubFolderCacheUntil = Date.now() + 60000;
    return jars;
  }

  async function loadManifestFallback() {
    const res = await fetch(MANIFEST_URL + '?t=' + Date.now(), { cache: 'no-cache' });
    if (!res.ok) return null;
    const manifest = await res.json();
    return Array.isArray(manifest.jars) ? manifest.jars : null;
  }

  async function loadManifest() {
    for (const loader of [loadDirectoryIndex, loadGithubFolder, loadManifestFallback]) {
      try {
        const jars = await loader();
        if (jars) return { jars };
      } catch {
        /* Try the next discovery source. */
      }
    }
    throw new Error('Could not discover games in java/test_games/.');
  }

  async function syncGames() {
    let manifest;
    try { manifest = await loadManifest(); }
    catch { return; }

    const jarList  = manifest.jars || [];
    const reports  = loadReports();
    const existing = new Map(allGames.map(g => [g.jar, g]));
    const newList  = [];

    for (const jar of jarList) {
      if (existing.has(jar)) {
        const g = existing.get(jar);
        g.status = gameStatus(jar);
        g.reports = reports[jar] || [];
        newList.push(g);
      } else {
        const g = {
          jar,
          name:    prettyName(jar),
          size:    '',
          thumb:   null,
          status:  gameStatus(jar),
          reports: reports[jar] || [],
        };
        newList.push(g);
        // Async icon + size fetch (non-blocking)
        fetchGameMeta(g);
      }
    }

    allGames = newList;
    renderList();
    renderStats();
    renderReportInbox();
    renderTestedGamesSection();

    // Update selected card stats if still valid
    if (selectedGame) {
      const still = allGames.find(g => g.jar === selectedGame.jar);
      if (still) { selectedGame = still; updateSelectedCard(); }
    }
  }

  async function fetchGameMeta(game) {
    try {
      const url = JAR_BASE + encodeURIComponent(game.jar);
      const head = await fetch(url, { method: 'HEAD', cache: 'no-cache' });
      if (head.ok) {
        const cl = head.headers.get('Content-Length');
        if (cl) game.size = prettySize(parseInt(cl, 10));
      }
    } catch { /* size stays empty */ }

    const icon = await tryExtractIcon(game.jar);
    if (icon) {
      game.thumb = icon;
      // Re-render this specific card
      const el = document.querySelector(`[data-jar="${CSS.escape(game.jar)}"]`);
      if (el) {
        const img = el.querySelector('.testlab-game-thumb');
        if (img) img.src = icon;
      }
      // Update selected card thumb if applicable
      if (selectedGame?.jar === game.jar) {
        const selImg = document.getElementById('btest-selected-thumb');
        if (selImg) selImg.src = icon;
      }
      // Update tested games summary section thumbs
      renderTestedGamesSection();
    }
  }

  /* ────────────────────────────────────────────────────────────────
     STATS BLOCK
  ──────────────────────────────────────────────────────────────── */
  function renderStats() {
    const total    = allGames.length;
    const untested = allGames.filter(g => g.status === 'untested').length;
    const issues   = allGames.filter(g => g.status === 'issues').length;
    const working  = allGames.filter(g => g.status === 'working').length;
    const tested   = allGames.filter(g => g.status !== 'untested').length;

    const s = gStats();
    if (!s) return;
    s.innerHTML = `
      <div class="lab-stat-card">
        <div class="lab-stat-icon blue"><i class="fa-regular fa-hourglass-half"></i></div>
        <div class="lab-stat-info">
          <span class="lab-stat-value">${untested}</span>
          <span class="lab-stat-label">Need Testing</span>
        </div>
      </div>
      <div class="lab-stat-card">
        <div class="lab-stat-icon orange"><i class="fa-solid fa-triangle-exclamation"></i></div>
        <div class="lab-stat-info">
          <span class="lab-stat-value">${issues}</span>
          <span class="lab-stat-label">Has Issues</span>
        </div>
      </div>
      <div class="lab-stat-card">
        <div class="lab-stat-icon green"><i class="fa-solid fa-check"></i></div>
        <div class="lab-stat-info">
          <span class="lab-stat-value">${working}</span>
          <span class="lab-stat-label">Working</span>
        </div>
      </div>
      <div class="lab-stat-card">
        <div class="lab-stat-icon purple"><i class="fa-solid fa-users"></i></div>
        <div class="lab-stat-info">
          <span class="lab-stat-value">${tested} / ${total}</span>
          <span class="lab-stat-label">Total Tested</span>
        </div>
      </div>
    `;
  }

  function renderReportInbox() {
    const container = document.getElementById('btest-report-inbox');
    const count = document.getElementById('btest-report-count');
    if (!container) return;

    const issueLabels = {
      black_screen: 'Black/white screen', crashes: 'Crashes/freezes',
      orientation: 'Wrong orientation', screen_size: 'Wrong screen size',
      wont_start: "Doesn't start", no_issues: 'No issues', other: 'Other issue',
    };
    const rows = Object.entries(loadReports())
      .flatMap(([jar, reports]) => (Array.isArray(reports) ? reports : []).map(report => ({ jar, ...report })))
      .sort((a, b) => String(b.ts || '').localeCompare(String(a.ts || '')));

    if (count) count.textContent = `${rows.length} report${rows.length === 1 ? '' : 's'}`;
    if (!rows.length) {
      container.innerHTML = `<div class="report-inbox-empty"><i class="fa-regular fa-inbox"></i><strong>No reports received yet</strong><span>Submitted reports and imported report links will appear here.</span></div>`;
      return;
    }

    container.innerHTML = rows.map(report => {
      const gameName = report.game || prettyName(report.jar);
      const time = report.ts ? new Date(report.ts).toLocaleString() : 'Unknown time';
      const issues = (report.issues || []).map(issue => issueLabels[issue] || issue);
      return `<article class="report-inbox-row">
        <div><strong>${escapeHtml(gameName)}</strong><span>${escapeHtml(report.jar)}</span></div>
        <div><strong>${escapeHtml(report.reporter || 'Anonymous tester')}</strong><span>${escapeHtml(report.reporterId ? `Device ${String(report.reporterId).slice(0, 8)}` : 'Legacy report')}</span></div>
        <div class="report-inbox-issues">${issues.map(issue => `<span>${escapeHtml(issue)}</span>`).join('') || '<span>Not specified</span>'}</div>
        <div><strong>${escapeHtml(report.device ? String(report.device).replace(/^./, c => c.toUpperCase()) : 'Not specified')}</strong><span title="${escapeAttr(time)}">${escapeHtml(time)}</span></div>
        <p>${escapeHtml(report.details || 'No additional notes provided.')}</p>
      </article>`;
    }).join('');
  }

  /* ────────────────────────────────────────────────────────────────
     CATEGORIZED TESTED GAMES SECTION (WORKING vs HAS ISSUES)
  ──────────────────────────────────────────────────────────────── */
  function renderTestedGamesSection() {
    const workingGames = allGames.filter(g => g.status === 'working');
    const issueGames   = allGames.filter(g => g.status === 'issues');

    // Counts
    const countWorkingEl = document.getElementById('btest-count-working');
    const countIssuesEl  = document.getElementById('btest-count-issues');
    const pWorkingCount  = document.getElementById('btest-panel-working-count');
    const pIssuesCount   = document.getElementById('btest-panel-issues-count');

    if (countWorkingEl) countWorkingEl.textContent = `${workingGames.length} Working`;
    if (countIssuesEl)  countIssuesEl.textContent  = `${issueGames.length} Has Issues`;
    if (pWorkingCount)  pWorkingCount.textContent  = workingGames.length;
    if (pIssuesCount)   pIssuesCount.textContent   = issueGames.length;

    // Working games cards container
    const workingContainer = document.getElementById('btest-working-cards');
    if (workingContainer) {
      if (!workingGames.length) {
        workingContainer.innerHTML = `
          <div style="text-align:center; padding:30px 10px; color:var(--text-dim); font-size:0.8rem;">
            <i class="fa-regular fa-folder-open" style="font-size:1.5rem; margin-bottom:8px; display:block; opacity:0.5;"></i>
            No working games tested yet.
          </div>
        `;
      } else {
        workingContainer.innerHTML = workingGames.map(g => {
          const lastReport = g.reports?.[g.reports.length - 1] || {};
          const deviceLabel = lastReport.device ? (lastReport.device === 'both' ? 'Mobile & Desktop' : lastReport.device.toUpperCase()) : 'Tested';
          return `
            <div class="tested-game-card">
              <img src="${g.thumb || 'images/icon.webp'}" alt="${escapeAttr(g.name)}" class="tested-card-thumb" onerror="this.src='images/icon.webp'">
              <div class="tested-card-main">
                <div class="tested-card-title">${escapeHtml(g.name)}</div>
                <div class="tested-card-jar">${escapeHtml(g.jar)}</div>
                <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                  <span class="device-pill"><i class="fa-solid fa-check"></i> ${escapeHtml(deviceLabel)}</span>
                  <span style="font-size:0.7rem; color:var(--text-dim);">${g.reports?.length || 1} report${(g.reports?.length || 1) > 1 ? 's' : ''}</span>
                </div>
                ${lastReport.details ? `<div class="tested-card-details">"${escapeHtml(lastReport.details)}"</div>` : ''}
              </div>
              <div class="tested-card-actions">
                <button class="btn-retest btest-retest-btn" data-jar="${escapeAttr(g.jar)}" type="button">
                  <i class="fa-solid fa-rotate-right"></i> Re-test
                </button>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    // Issue games cards container
    const issuesContainer = document.getElementById('btest-issues-cards');
    if (issuesContainer) {
      if (!issueGames.length) {
        issuesContainer.innerHTML = `
          <div style="text-align:center; padding:30px 10px; color:var(--text-dim); font-size:0.8rem;">
            <i class="fa-regular fa-folder-open" style="font-size:1.5rem; margin-bottom:8px; display:block; opacity:0.5;"></i>
            No games reported with issues yet.
          </div>
        `;
      } else {
        const issueLabelMap = {
          black_screen: 'Black/White Screen',
          crashes: 'Crashes/Freezes',
          orientation: 'Wrong Orientation',
          screen_size: 'Wrong Screen Size',
          wont_start: "Doesn't Start",
          other: 'Other Issue',
        };

        issuesContainer.innerHTML = issueGames.map(g => {
          const lastReport = g.reports?.[g.reports.length - 1] || {};
          const issuesList = (lastReport.issues || []).map(iss => issueLabelMap[iss] || iss);
          const deviceLabel = lastReport.device ? lastReport.device.toUpperCase() : 'Tested';

          return `
            <div class="tested-game-card">
              <img src="${g.thumb || 'images/icon.webp'}" alt="${escapeAttr(g.name)}" class="tested-card-thumb" onerror="this.src='images/icon.webp'">
              <div class="tested-card-main">
                <div class="tested-card-title">${escapeHtml(g.name)}</div>
                <div class="tested-card-jar">${escapeHtml(g.jar)}</div>
                <div class="tested-card-issues-list">
                  ${issuesList.map(iss => `<span class="issue-pill">${escapeHtml(iss)}</span>`).join('')}
                </div>
                <div style="font-size:0.7rem; color:var(--text-dim); margin-top:4px;">
                  Tested on ${escapeHtml(deviceLabel)} · ${g.reports?.length || 1} report${(g.reports?.length || 1) > 1 ? 's' : ''}
                </div>
                ${lastReport.details ? `<div class="tested-card-details">"${escapeHtml(lastReport.details)}"</div>` : ''}
              </div>
              <div class="tested-card-actions">
                <button class="btn-retest btest-retest-btn" data-jar="${escapeAttr(g.jar)}" type="button">
                  <i class="fa-solid fa-rotate-right"></i> Re-test
                </button>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    // Attach click listener for Re-test buttons in both panels
    document.querySelectorAll('.btest-retest-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const jar = btn.dataset.jar;
        selectGame(jar);
        document.querySelector('.admin-content')?.scrollTo({ top: 0, behavior: 'smooth' });
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
  }

  /* ────────────────────────────────────────────────────────────────
     TABS
  ──────────────────────────────────────────────────────────────── */
  function renderTabs() {
    const untested = allGames.filter(g => g.status === 'untested').length;
    const tabs = gTabs();
    if (!tabs) return;
    tabs.innerHTML = `
      <button class="selector-tab active" data-filter="untested">Games to Test (${untested})</button>
    `;

    tabs.querySelectorAll('.selector-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        filterTab = btn.dataset.filter;
        renderTabs();
        renderList();
      });
    });
  }

  /* ────────────────────────────────────────────────────────────────
     GAME LIST
  ──────────────────────────────────────────────────────────────── */
  function filteredGames() {
    return allGames.filter(g => {
      const q = searchQuery.toLowerCase();
      const matchSearch = !q || g.name.toLowerCase().includes(q) || g.jar.toLowerCase().includes(q);
      return matchSearch && g.status === 'untested';
    });
  }

  function statusBadgeHtml(status) {
    if (status === 'working')  return `<span class="testlab-status-badge badge-working">Working</span>`;
    if (status === 'issues')   return `<span class="testlab-status-badge badge-issues">Has Issues</span>`;
    return `<span class="testlab-status-badge badge-need">Need Testing</span>`;
  }

  function renderList() {
    const list = gList();
    if (!list) return;

    renderTabs();

    const games = filteredGames();
    const empty = gEmptyState();

    if (!games.length) {
      list.innerHTML = '';
      if (empty) empty.style.display = 'block';
      return;
    }
    if (empty) empty.style.display = 'none';

    list.innerHTML = games.map(g => `
      <div class="testlab-game-item ${selectedGame?.jar === g.jar ? 'active' : ''}"
           data-jar="${escapeAttr(g.jar)}"
           role="button" tabindex="0"
           aria-label="Select ${g.name}">
        <img src="${g.thumb || 'images/icon.webp'}" alt="${escapeAttr(g.name)}"
             class="testlab-game-thumb"
             onerror="this.src='images/icon.webp'">
        <div class="testlab-game-meta">
          <div class="testlab-game-title">${escapeHtml(g.name)}</div>
          <div class="testlab-game-vendor">Test Lab ${g.reports?.length ? `· <em style="color:var(--text-dim);font-size:0.7rem;">${g.reports.length} report${g.reports.length > 1 ? 's' : ''}</em>` : ''}</div>
          <div class="testlab-game-tags">
            <span class="testlab-tag">JAR</span>
            ${g.size ? `<span class="testlab-tag">${escapeHtml(g.size)}</span>` : ''}
          </div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;flex-shrink:0;">
          ${statusBadgeHtml(g.status)}
          <button class="testlab-test-btn btest-play-btn" data-jar="${escapeAttr(g.jar)}" type="button">
            <i class="fa-solid fa-play"></i> Test Game
          </button>
        </div>
      </div>
    `).join('');

    // Click events
    list.querySelectorAll('.testlab-game-item').forEach(el => {
      el.addEventListener('click', e => {
        if (e.target.closest('.btest-play-btn')) return; // handled below
        const jar = el.dataset.jar;
        selectGame(jar);
      });
      el.addEventListener('keydown', e => {
        if (e.key === 'Enter') { el.click(); }
      });
    });

    list.querySelectorAll('.btest-play-btn').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        selectGame(btn.dataset.jar);
        launchGame(btn.dataset.jar);
      });
    });
  }

  /* ────────────────────────────────────────────────────────────────
     SELECTED GAME CARD
  ──────────────────────────────────────────────────────────────── */
  function selectGame(jar) {
    selectedGame = allGames.find(g => g.jar === jar) || null;
    renderList();
    updateSelectedCard();
    updateFormVisibility();
  }

  function updateSelectedCard() {
    const card = gSelected();
    if (!card || !selectedGame) return;
    const g = selectedGame;
    card.innerHTML = `
      <div class="selected-game-left">
        <img id="btest-selected-thumb" src="${g.thumb || 'images/icon.webp'}" alt="${escapeAttr(g.name)}"
             class="selected-game-thumb" onerror="this.src='images/icon.webp'">
        <div class="selected-game-info">
          <h2>${escapeHtml(g.name)}</h2>
          <div class="selected-game-vendor">java/test_games/</div>
          <div class="selected-game-badges">
            <span class="testlab-tag">JAR</span>
            ${g.size ? `<span class="testlab-tag">${escapeHtml(g.size)}</span>` : ''}
          </div>
        </div>
      </div>
      <div style="text-align:right;">
        <button class="open-game-btn" id="btest-open-btn" type="button" data-jar="${escapeAttr(g.jar)}">
          <i class="fa-solid fa-play"></i> Test Game <i class="fa-solid fa-arrow-up-right-from-square" style="font-size:0.75rem;"></i>
        </button>
        <div style="font-size:0.7rem;color:var(--text-dim);margin-top:6px;max-width:240px;">
          The game will open in a new tab. After testing, return here to submit your report.
        </div>
      </div>
    `;

    document.getElementById('btest-open-btn')?.addEventListener('click', () => {
      launchGame(g.jar);
    });
  }

  function updateFormVisibility() {
    const form = gForm();
    if (!form) return;
    form.style.display = selectedGame ? 'flex' : 'none';
    // Reset form
    form.querySelectorAll('input[type="checkbox"]').forEach(cb => cb.checked = false);
    form.querySelectorAll('.device-card').forEach(c => c.classList.remove('selected'));
    const ta = form.querySelector('#btest-details');
    if (ta) ta.value = '';
    const cc = form.querySelector('#btest-char-count');
    if (cc) cc.textContent = '0/500';
  }

  let pendingLaunchJar = null;

  /* ────────────────────────────────────────────────────────────────
     LAUNCH GAME & PLATFORM SELECTION MODAL
  ──────────────────────────────────────────────────────────────── */
  function openPlatformModal(jar) {
    pendingLaunchJar = jar;
    const modal = document.getElementById('btestChoiceModal');
    if (modal) modal.classList.add('show');
  }

  function closePlatformModal() {
    pendingLaunchJar = null;
    const modal = document.getElementById('btestChoiceModal');
    if (modal) modal.classList.remove('show');
  }

  function launchPlatformGame(platform) {
    if (!pendingLaunchJar) return;
    const jar = pendingLaunchJar;
    closePlatformModal();

    const baseUrl = platform === 'mobile' ? 'java/mobile.html' : 'java/main.html';
    const params = new URLSearchParams();
    params.set('jars', `test_games/${jar}`);
    params.set('gamepad', '1');
    params.set('sourceJar', jar);

    const resolvedProfile = window.JarcadeDisplayProfiles?.resolve({ jar, platform });
    const profile = resolvedProfile?.named || resolvedProfile?.overridden
      ? resolvedProfile
      : BTEST_DEFAULT_PROFILE;
    const canvasSize = profile.canvasSize && profile.canvasSize !== 'size-no'
      ? profile.canvasSize
      : (profile.sizeKey ? `size-${profile.sizeKey}` : BTEST_DEFAULT_PROFILE.canvasSize);
    params.set('canvasSize', canvasSize);
    params.set('gameresize', profile.gameresize || 'resize-1');
    if (profile.rotate != null) params.set('rotate', String(profile.rotate));

    const url = baseUrl + '?' + params.toString();
    window.open(url, '_blank');
  }

  function launchGame(jar) {
    const game = allGames.find(g => g.jar === jar);
    if (!game) return;
    openPlatformModal(jar);
  }

  /* ────────────────────────────────────────────────────────────────
     REPORT SUBMISSION & FORM SECTIONS
  ──────────────────────────────────────────────────────────────── */
  function buildFormSection1() {
    const issues = [
      { value: 'no_issues',       label: 'No issues (works perfectly)',         sub: '' },
      { value: 'black_screen',    label: 'Black / white screen',                sub: 'Nothing shows or screen is blank' },
      { value: 'crashes',         label: 'Crashes / freezes',                   sub: 'Game stops or closes' },
      { value: 'orientation',     label: 'Wrong orientation',                   sub: 'Rotated or upside down' },
      { value: 'screen_size',     label: 'Wrong screen size',                   sub: 'Cropped or not full screen' },
      { value: 'wont_start',      label: "Game doesn't start",                  sub: 'Shows error or stays on loading' },
      { value: 'other',           label: 'Other issue',                         sub: '' },
    ];

    return `<div class="issues-checkbox-grid">
      ${issues.map(i => `
        <label class="issue-check-card">
          <input type="checkbox" name="btest-issue" value="${i.value}">
          <div class="issue-check-text">
            <span class="issue-check-title">${i.label}</span>
            ${i.sub ? `<span class="issue-check-sub">${i.sub}</span>` : ''}
          </div>
        </label>
      `).join('')}
    </div>`;
  }

  function buildFormSection2() {
    const devices = [
      { value: 'mobile',  icon: 'fa-mobile-screen-button', label: 'Mobile',  status: 'Works on mobile',   sub: 'Android / iOS (Phone / Tablet)' },
      { value: 'desktop', icon: 'fa-desktop',              label: 'Desktop', status: 'Works on desktop',  sub: 'Windows / macOS (Laptop / PC)' },
      { value: 'both',    icon: 'fa-mobile-retro',         label: 'Both',    status: 'Works on both',     sub: 'Tested and works on mobile and desktop' },
    ];
    return `<div class="device-cards-grid">
      ${devices.map(d => `
        <div class="device-card" data-device="${d.value}" role="button" tabindex="0">
          <div class="device-card-check"><i class="fa-solid fa-check"></i></div>
          <i class="fa-solid ${d.icon}"></i>
          <span class="device-card-title">${d.label}</span>
          <span class="device-card-status">${d.status}</span>
          <span class="device-card-sub">${d.sub}</span>
        </div>
      `).join('')}
    </div>`;
  }

  function injectForm() {
    const form = gForm();
    if (!form) return;

    form.innerHTML = `
      <!-- Section 1 -->
      <div class="test-form-section">
        <div class="section-header">
          <div class="section-title">1. Game Issues <span>(Select all that apply)</span></div>
          <span class="required-tag">Required</span>
        </div>
        ${buildFormSection1()}
      </div>

      <!-- Section 2 -->
      <div class="test-form-section">
        <div class="section-header">
          <div class="section-title">2. Which device(s) does this game work on? <span>(Optional)</span></div>
        </div>
        <p style="font-size:0.78rem;color:var(--text-dim);margin-bottom:12px;">
          Select a device only when you want to record where the game was tested.
        </p>
        ${buildFormSection2()}
      </div>

      <!-- Section 3 -->
      <div class="test-form-section">
        <div class="section-header">
          <div class="section-title">3. Additional details <span>(Optional)</span></div>
        </div>
        <p style="font-size:0.78rem;color:var(--text-dim);margin-bottom:10px;">
          Describe any specific issues, behaviour, or notes about the game. The more details, the better.
        </p>
        <textarea class="details-textarea" id="btest-details" maxlength="500"
          placeholder="e.g. Game freezes after the EA logo, audio not working, controls are unresponsive, etc..."></textarea>
        <div class="char-count" id="btest-char-count">0/500</div>
      </div>

      <!-- Footer -->
      <div class="form-footer-actions">
        <button class="btn-cancel" type="button" id="btest-cancel-btn">Cancel</button>
        <button class="btn-submit-report" type="button" id="btest-submit-btn">
          <i class="fa-solid fa-paper-plane"></i> Submit Test Report
        </button>
      </div>
    `;

    // Device card toggle
    form.querySelectorAll('.device-card').forEach(card => {
      card.addEventListener('click', () => {
        form.querySelectorAll('.device-card').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
      });
      card.addEventListener('keydown', e => { if (e.key === 'Enter') card.click(); });
    });

    // Char count
    const ta = form.querySelector('#btest-details');
    const cc = form.querySelector('#btest-char-count');
    ta?.addEventListener('input', () => { if (cc) cc.textContent = `${ta.value.length}/500`; });

    // "No issues" checkbox logic — deselects all others
    form.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.addEventListener('change', () => {
        if (cb.value === 'no_issues' && cb.checked) {
          form.querySelectorAll('input[type="checkbox"]').forEach(c => {
            if (c !== cb) c.checked = false;
          });
        } else if (cb.value !== 'no_issues') {
          const noIssues = form.querySelector('input[value="no_issues"]');
          if (noIssues) noIssues.checked = false;
        }
      });
    });

    // Cancel
    form.querySelector('#btest-cancel-btn')?.addEventListener('click', () => {
      selectedGame = null;
      renderList();
      const card = gSelected();
      if (card) card.innerHTML = selectAGameHtml();
      form.style.display = 'none';
    });

    // Submit
    form.querySelector('#btest-submit-btn')?.addEventListener('click', () => submitReport(form));
  }

  async function submitReport(form) {
    if (!selectedGame) return;

    const checked = Array.from(form.querySelectorAll('input[name="btest-issue"]:checked')).map(c => c.value);
    if (!checked.length) {
      showToast('Please select at least one issue option.', 'error');
      return;
    }

    const deviceCard = form.querySelector('.device-card.selected');

    const details = form.querySelector('#btest-details')?.value.trim() || '';
    const report  = {
      id:      reportId(),
      ts:      new Date().toISOString(),
      reporterId: reporterId(),
      reporter: JSON.parse(localStorage.getItem('jarcadeUser') || 'null')?.display || 'Anonymous tester',
      game:    selectedGame.name,
      jar:     selectedGame.jar,
      issues:  checked,
      device:  deviceCard?.dataset.device || '',
      details,
    };

    const reports = loadReports();
    if (!reports[selectedGame.jar]) reports[selectedGame.jar] = [];
    reports[selectedGame.jar].push(report);
    saveReports(reports);

    // Update in-memory status
    selectedGame.status = gameStatus(selectedGame.jar);
    selectedGame.reports = reports[selectedGame.jar];
    const idx = allGames.findIndex(g => g.jar === selectedGame.jar);
    if (idx >= 0) allGames[idx] = selectedGame;

    const submittedGame = { jar: selectedGame.jar, name: selectedGame.name };
    const savedRemotely = await saveReportToBackend(report);
    showToast(
      savedRemotely
        ? `Report saved for "${selectedGame.name}" and synced for the repair team.`
        : `Report saved locally for "${selectedGame.name}". Export it if backend sync remains unavailable.`,
      savedRemotely ? 'success' : 'error'
    );
    renderStats();
    renderTabs();
    renderList();
    renderReportInbox();
    renderTestedGamesSection();
    const selectedCard = gSelected();
    if (selectedCard) selectedCard.innerHTML = selectAGameHtml();
    form.style.display = 'none';
    selectedGame = null;
    if (!savedRemotely) {
      await shareSingleReport(submittedGame.jar, submittedGame.name, report);
    }
  }

  /* ────────────────────────────────────────────────────────────────
     UTILITIES
  ──────────────────────────────────────────────────────────────── */
  function escapeHtml(str) {
    return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  function escapeAttr(str) {
    return String(str || '').replace(/"/g, '&quot;');
  }

  function selectAGameHtml() {
    return `
      <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;
                  width:100%;padding:40px;color:var(--text-dim);gap:12px;text-align:center;">
        <i class="fa-solid fa-hand-pointer" style="font-size:2rem;color:var(--accent);opacity:0.5;"></i>
        <p style="font-size:0.9rem;">Select a game from the list to start testing.</p>
      </div>
    `;
  }

  function showToast(msg, type = 'info') {
    if (typeof window.showNotification === 'function') {
      window.showNotification(msg, type);
      return;
    }
    // Fallback inline toast
    let toast = document.getElementById('btest-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'btest-toast';
      toast.style.cssText = `position:fixed;top:80px;right:24px;z-index:9999;padding:12px 20px;
        border-radius:10px;font-size:0.85rem;font-weight:600;
        box-shadow:0 8px 24px rgba(0,0,0,0.4);transition:opacity 0.3s;`;
      document.body.appendChild(toast);
    }
    const colors = { success: '#22c55e', error: '#ef4444', info: '#38bdf8' };
    toast.style.background = colors[type] || colors.info;
    toast.style.color = '#000';
    toast.style.opacity = '1';
    toast.textContent = msg;
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => { toast.style.opacity = '0'; }, 3000);
  }

  /* ────────────────────────────────────────────────────────────────
     BOOT
  ──────────────────────────────────────────────────────────────── */
  async function boot() {
    loadIconCache();
    const importedFromLink = importSharedReportFromUrl();
    await syncReportsFromBackend(true);

    // Initial load
    await syncGames();

    if (importedFromLink > 0) showToast(`${importedFromLink} shared report${importedFromLink === 1 ? '' : 's'} imported.`, 'success');
    if (importedFromLink < 0) showToast('That report link is invalid or damaged.', 'error');

    // Select first game by default
    const firstUntestedGame = allGames.find(game => game.status === 'untested');
    if (firstUntestedGame && !selectedGame) {
      selectGame(firstUntestedGame.jar);
    } else {
      const card = gSelected();
      if (card) card.innerHTML = selectAGameHtml();
    }

    // Inject form HTML
    injectForm();
    updateFormVisibility();

    // Sidebar toggle
    const sidebarToggle = document.getElementById('btest-sidebar-toggle');
    const sidebar = document.getElementById('adminSidebar');
    if (sidebarToggle && sidebar) {
      sidebarToggle.addEventListener('click', () => sidebar.classList.toggle('collapsed'));
    }

    document.getElementById('btest-export-reports')?.addEventListener('click', exportAllReports);
    const importInput = document.getElementById('btest-import-file');
    document.getElementById('btest-import-reports')?.addEventListener('click', () => importInput?.click());
    importInput?.addEventListener('change', async () => {
      const file = importInput.files?.[0];
      if (!file) return;
      try {
        const added = await importReportFile(file);
        await syncGames();
        showToast(`${added} new report${added === 1 ? '' : 's'} imported.`, 'success');
      } catch {
        showToast('Could not import that report file.', 'error');
      } finally {
        importInput.value = '';
      }
    });

    // Search
    const search = gSearch();
    if (search) {
      search.addEventListener('input', () => {
        searchQuery = search.value;
        renderList();
      });
    }

    // Close modal on backdrop click
    const btestModal = document.getElementById('btestChoiceModal');
    if (btestModal) {
      btestModal.addEventListener('click', (e) => {
        if (e.target === btestModal) closePlatformModal();
      });
    }

    // Poll for newly copied files in test_games/.
    pollTimer = setInterval(async () => {
      await syncReportsFromBackend();
      await syncGames();
    }, RELOAD_MS);

    window.addEventListener('beforeunload', () => clearInterval(pollTimer));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  // Expose for debugging & modal handlers
  window.BTest = {
    reload: syncGames,
    getGames: () => allGames,
    getReports: loadReports,
    mergeReports,
    exportReports: exportAllReports,
    importReportFile,
    launchPlatform: launchPlatformGame,
    closeModal: closePlatformModal,
  };
})();
