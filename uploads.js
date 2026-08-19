/**
 * JARCADE — community game uploads
 *
 * Merges server-backed uploads (when API + migration are available) with
 * localStorage for guests and offline fallback.
 */
(function () {
  'use strict';

  const STORE_KEY = 'jarcadeUploadedGames';
  const ADMIN_UPLOADS_KEY = 'jarcade_admin_uploads';
  const ADMIN_TEST_QUEUE_KEY = 'jarcade_admin_test_queue';
  const JAR_DB_NAME = 'jarcadeUploadJars';
  const JAR_STORE = 'jars';
  const EMU_DB_NAME = 'JARStore';
  const EMU_DB_VERSION = 2;
  const EMU_STORE = 'files_v2';
  let serverGames = [];
  let jarDbPromise = null;

  const CATEGORIES = [
    { key: 'action', label: 'Action' },
    { key: 'adventure', label: 'Adventure' },
    { key: 'arcade', label: 'Arcade' },
    { key: 'casual', label: 'Casual' },
    { key: 'horror', label: 'Horror' },
    { key: 'puzzle', label: 'Puzzle' },
    { key: 'racing', label: 'Racing' },
    { key: 'rpg', label: 'RPG' },
    { key: 'shooting', label: 'Shooting' },
    { key: 'simulation', label: 'Simulation' },
    { key: 'sports', label: 'Sports' },
    { key: 'strategy', label: 'Strategy' },
    { key: 'general', label: 'Other / General' },
  ];

  function apiBase() {
    return window.JarcadeAuth?.API_BASE || 'https://jarcade-backend.onrender.com/api';
  }

  function currentOwner() {
    const user = window.JarcadeAuth?.getUser?.();
    return user?.id ? `user-${user.id}` : 'guest';
  }

  function openJarDb() {
    if (jarDbPromise) return jarDbPromise;
    jarDbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(JAR_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(JAR_STORE)) {
          db.createObjectStore(JAR_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Could not open upload storage'));
    });
    return jarDbPromise;
  }

  function idbRequest(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function saveJarBlob(id, file) {
    const db = await openJarDb();
    const tx = db.transaction(JAR_STORE, 'readwrite');
    tx.objectStore(JAR_STORE).put(file, id);
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Upload storage quota exceeded'));
    });
  }

  async function getJarBlob(id) {
    try {
      const db = await openJarDb();
      return await idbRequest(db.transaction(JAR_STORE, 'readonly').objectStore(JAR_STORE).get(id));
    } catch {
      return null;
    }
  }

  async function deleteJarBlob(id) {
    try {
      const db = await openJarDb();
      const tx = db.transaction(JAR_STORE, 'readwrite');
      tx.objectStore(JAR_STORE).delete(id);
      await new Promise((resolve) => {
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
    } catch {
      /* ignore */
    }
  }

  function parseZipDirectory(buffer) {
    const bytes = new Uint8Array(buffer);
    const view = new DataView(buffer);
    if (view.getInt32(0, true) !== 67324752) {
      throw new Error('Not a valid .jar file');
    }
    let eocd = bytes.length - 22;
    while (eocd >= 0) {
      if (bytes[eocd] === 80 && view.getInt32(eocd, true) === 101010256) break;
      eocd -= 1;
    }
    if (eocd < 0) throw new Error('Not a valid .jar file');

    const directory = Object.create(null);
    let entries = view.getInt16(eocd + 8, true);
    let pos = view.getInt32(eocd + 16, true);
    while (entries--) {
      if (view.getInt32(pos, true) !== 33639248) {
        throw new Error('Not a valid .jar file');
      }
      const compression_method = view.getInt16(pos + 10, true);
      const compressed_len = view.getInt32(pos + 20, true);
      const uncompressed_len = view.getInt32(pos + 24, true);
      const filename_len = view.getInt16(pos + 28, true);
      const extra_len = view.getInt16(pos + 30, true);
      const comment_len = view.getInt16(pos + 32, true);
      const local_header_offset = view.getInt32(pos + 42, true);
      pos += 46;
      let filename = '';
      for (let n = 0; n < filename_len; n += 1) {
        filename += String.fromCharCode(bytes[pos + n]);
      }
      pos += filename_len;
      const local_extra_len = view.getInt16(local_header_offset + 28, true);
      const data_offset = local_header_offset + 30 + filename_len + local_extra_len;
      const compressed_data = new Uint8Array(compressed_len);
      compressed_data.set(new Uint8Array(buffer, data_offset, compressed_len));
      directory[filename] = { compression_method, compressed_data, uncompressed_len };
      pos += extra_len + comment_len;
    }
    return directory;
  }

  async function inflateRaw(bytes) {
    if (typeof DecompressionStream === 'undefined') return null;
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function zipEntryText(entry) {
    if (!entry) return '';
    let data = entry.compressed_data;
    if (entry.compression_method === 8) {
      data = await inflateRaw(data);
      if (!data) return '';
    } else if (entry.compression_method !== 0) {
      return '';
    }
    return new TextDecoder('utf-8').decode(data);
  }

  function manifestEntry(directory) {
    const keys = Object.keys(directory || {});
    return keys.find((k) => k.replace(/\\/g, '/').toUpperCase() === 'META-INF/MANIFEST.MF')
      || keys.find((k) => /MANIFEST\.MF$/i.test(k));
  }

  async function detectJarDisplaySize(buffer, fileName) {
    const fromName = window.JarcadeDisplayProfiles?.parseSize(fileName);
    if (fromName) return fromName;
    try {
      const directory = parseZipDirectory(buffer);
      const key = manifestEntry(directory);
      const text = await zipEntryText(directory[key]);
      return window.JarcadeDisplayProfiles?.parseSizeFromManifest(text) || '';
    } catch {
      return '';
    }
  }

  async function extractIconFromJar(buffer) {
    try {
      const directory = parseZipDirectory(buffer);
      const keys = Object.keys(directory || {});
      if (!keys.length) return '';

      let iconPath = '';
      const manifestKey = manifestEntry(directory);
      if (manifestKey) {
        const text = await zipEntryText(directory[manifestKey]);
        const match = text.match(/MIDlet-(?:Icon|1):\s*([^,\r\n]+)/i);
        if (match && match[1]) {
          let raw = match[1].trim();
          if (raw.includes(',')) {
            const parts = raw.split(',');
            if (parts[1]) raw = parts[1].trim();
          }
          iconPath = raw.replace(/^\/+/, '');
        }
      }

      let targetKey = '';
      if (iconPath) {
        targetKey = keys.find(
          (k) => k.replace(/\\/g, '/').toLowerCase() === iconPath.toLowerCase() || k.toLowerCase().endsWith(iconPath.toLowerCase())
        );
      }

      if (!targetKey) {
        targetKey = keys.find((k) => /\b(icon|logo|i)\.(png|jpg|jpeg|gif)$/i.test(k))
          || keys.find((k) => /\.(png|jpg|jpeg)$/i.test(k));
      }

      if (!targetKey || !directory[targetKey]) return '';

      const entry = directory[targetKey];
      let data = entry.compressed_data;
      if (entry.compression_method === 8) {
        data = await inflateRaw(data);
        if (!data) return '';
      } else if (entry.compression_method !== 0) {
        return '';
      }

      const mime = /\.jpe?g$/i.test(targetKey) ? 'image/jpeg' : /\.gif$/i.test(targetKey) ? 'image/gif' : 'image/png';
      const blob = new Blob([data], { type: mime });
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => resolve('');
        reader.readAsDataURL(blob);
      });
    } catch {
      return '';
    }
  }

  function openEmuDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(EMU_DB_NAME, EMU_DB_VERSION);
      req.onupgradeneeded = (event) => {
        const db = req.result;
        const tx = req.transaction;
        let version = event.oldVersion || 0;
        if (version < 1) {
          db.createObjectStore('files', { keyPath: 'jarName' });
          version = 1;
        }
        if (version < 2) {
          if (db.objectStoreNames.contains('files')) {
            db.deleteObjectStore('files');
          }
          if (!db.objectStoreNames.contains(EMU_STORE)) {
            db.createObjectStore(EMU_STORE, { keyPath: 'jarName' });
          }
        }
        tx.onerror = () => reject(tx.error);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Could not open emulator storage'));
    });
  }

  async function installIntoEmulator(jarName, buffer) {
    const directory = parseZipDirectory(buffer);
    const db = await openEmuDb();
    const tx = db.transaction(EMU_STORE, 'readwrite');
    tx.objectStore(EMU_STORE).put({ jarName, jar: directory, jad: null });
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  }

  async function uninstallFromEmulator(jarName) {
    try {
      const db = await openEmuDb();
      if (!db.objectStoreNames.contains(EMU_STORE)) return;
      const tx = db.transaction(EMU_STORE, 'readwrite');
      tx.objectStore(EMU_STORE).delete(jarName);
      await new Promise((resolve) => {
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
    } catch {
      /* ignore */
    }
  }

  function jarStoreName(id) {
    return `upload-${String(id).replace(/[^a-z0-9_-]/gi, '')}.jar`;
  }

  function normalizeStatus(value) {
    const raw = String(value || 'pending').toLowerCase();
    if (raw === 'approved' || raw === 'active') return 'Approved';
    if (raw === 'rejected') return 'Rejected';
    if (raw === 'under review' || raw === 'review') return 'Under Review';
    return 'Pending';
  }

  function mapApiGame(g) {
    if (!g) return null;
    const userId = g.userId || g.user_id || '';
    return {
      id: g.id,
      name: g.name,
      category: g.category,
      description: g.description || '',
      fileName: g.fileName || g.file_name || '',
      fileSize: g.fileSize ?? g.file_size ?? 0,
      thumbnail: g.thumbnail || '',
      thumbnailKey: g.thumbnailKey || g.thumbnail_key || '',
      canvasSize: g.canvasSize || g.canvas_size || '',
      storageKey: g.storageKey || g.storage_key || '',
      storageUrl: g.storageUrl || g.storage_url || '',
      status: normalizeStatus(g.status || 'pending'),
      platform: g.platform || '',
      rejectionReason: g.rejectionReason || g.rejection_reason || '',
      owner: userId ? `user-${userId}` : 'guest',
      userId,
      createdAt: g.createdAt || g.created_at || new Date().toISOString(),
    };
  }

  async function apiFetch(path, options = {}) {
    const headers = { Accept: 'application/json', ...(options.headers || {}) };
    const token = window.JarcadeAuth?.getToken?.();
    if (token) headers.Authorization = `Bearer ${token}`;
    const isForm = typeof FormData !== 'undefined' && options.body instanceof FormData;
    if (options.body && !isForm && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (isForm) {
      delete headers['Content-Type'];
    }
    const res = await fetch(`${apiBase()}${path}`, { ...options, headers });
    return res;
  }

  function readLocal() {
    try {
      const list = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  function writeLocal(list) {
    localStorage.setItem(STORE_KEY, JSON.stringify(list));
  }

  function notifyChanged() {
    window.dispatchEvent(new CustomEvent('jarcade:uploads-changed'));
  }

  function removeFromAdminStores(id) {
    try {
      const adminQueue = JSON.parse(localStorage.getItem(ADMIN_UPLOADS_KEY) || '[]');
      const nextQueue = adminQueue.filter((u) => u.id !== id);
      if (nextQueue.length !== adminQueue.length) {
        localStorage.setItem(ADMIN_UPLOADS_KEY, JSON.stringify(nextQueue));
      }

      const testQueue = JSON.parse(localStorage.getItem(ADMIN_TEST_QUEUE_KEY) || '[]');
      const nextTestQueue = testQueue.filter((u) => u.id !== id);
      if (nextTestQueue.length !== testQueue.length) {
        localStorage.setItem(ADMIN_TEST_QUEUE_KEY, JSON.stringify(nextTestQueue));
      }
    } catch {
      /* admin panel not initialized yet */
    }
  }

  function readAll() {
    const serverIds = new Set(serverGames.map((g) => g.id));
    const localOnly = readLocal().filter((g) => !serverIds.has(g.id));
    return [...serverGames, ...localOnly].sort(byNewest);
  }

  function byNewest(a, b) {
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  }

  async function syncFromServer() {
    try {
      const res = await apiFetch('/uploads');
      if (!res.ok) return;
      const data = await res.json();
      const byId = new Map();
      (data.games || []).map(mapApiGame).filter(Boolean).forEach((game) => byId.set(game.id, game));

      const token = window.JarcadeAuth?.getToken?.();
      if (token) {
        const mine = await apiFetch('/uploads/mine');
        if (mine.ok) {
          const mineData = await mine.json();
          (mineData.games || []).map(mapApiGame).filter(Boolean).forEach((game) => byId.set(game.id, game));
        }
      }

      serverGames = [...byId.values()].sort(byNewest);
      notifyChanged();
    } catch {
      /* API unavailable — localStorage still works */
    }
  }

  function privacySettings() {
    try {
      return JSON.parse(localStorage.getItem('jarcadeSettings') || '{}') || {};
    } catch {
      return {};
    }
  }

  function isPrivateUploadsEnabled() {
    return !!privacySettings().privateUploads;
  }

  function publicVisible(list) {
    if (!isPrivateUploadsEnabled()) return list;
    const me = currentOwner();
    return list.filter((g) => g.owner !== me);
  }

  function isApproved(game) {
    return String(game?.status || '').toLowerCase() === 'approved';
  }

    function getByUser(userId) {
      const id = String(userId || '').trim();
      if (!id) return [];
      return publicVisible(readAll().filter((g) => {
        const uid = g.userId || (String(g.owner || '').startsWith('user-') ? String(g.owner).slice(5) : '');
        return uid === id && isApproved(g);
      })).sort(byNewest);
    }

    function getAll() {
    return publicVisible(readAll().filter(isApproved));
  }

  function getMine() {
    const me = currentOwner();
    return readAll().filter((g) => g.owner === me).sort(byNewest);
  }

  function getByCategory(key) {
    return publicVisible(readAll().filter((g) => g.category === key && isApproved(g))).sort(byNewest);
  }

  async function addUpload(game, file) {
    let canvasSize = game.canvasSize || '';
    let thumbnail = game.thumbnail || '';

    if (file) {
      /* ── Deep JAR validation (extension, size, ZIP structure, threats, manifest) */
      if (window.JarcadeJarValidator?.validateJar) {
        const result = await window.JarcadeJarValidator.validateJar(file);
        if (!result.valid) {
          throw new Error(result.error);
        }

        // Warn in console about any soft issues
        if (result.warnings?.length) {
          result.warnings.forEach(w => console.warn('[JarcadeUpload]', w));
        }

        // Auto-fill canvas size from manifest if not already set
        if (!canvasSize && result.manifest) {
          const m = result.manifest;
          const midlet1 = m['MIDlet-1'] || '';
          // MIDlet-1 format: "Name, Icon, ClassName"
          const parts = midlet1.split(',');
          const jarFileName = game.fileName || file.name;
          const fromName = window.JarcadeDisplayProfiles?.parseSize?.(jarFileName);
          if (fromName) canvasSize = `size-${fromName}`;
        }

        // Auto-fill game name from manifest if blank
        if (!game.name && result.manifest?.['MIDlet-Name']) {
          game.name = result.manifest['MIDlet-Name'];
        }
      } else {
        // Fallback: basic size + magic bytes checks if validator not loaded
        const limit = (window.JarcadeStorage?.maxUploadBytes?.()) || (15 * 1024 * 1024);
        if (file.size > limit) {
          throw new Error(`File too large: ${(file.size / (1024 * 1024)).toFixed(1)} MB. Maximum allowed is ${Math.round(limit / (1024 * 1024))} MB.`);
        }
        const buf4 = await file.slice(0, 4).arrayBuffer();
        const b = new Uint8Array(buf4);
        if (b[0] !== 0x50 || b[1] !== 0x4B || b[2] !== 0x03 || b[3] !== 0x04) {
          throw new Error('This file is not a valid .jar archive.');
        }
      }

      /* ── Read full buffer for canvas-size detection and icon extraction ── */
      try {
        const buffer = await file.arrayBuffer();
        if (!canvasSize) {
          const sizeKey = await detectJarDisplaySize(buffer, game.fileName || file.name);
          if (sizeKey) canvasSize = `size-${sizeKey}`;
        }
        if (!thumbnail) {
          thumbnail = await extractIconFromJar(buffer);
        }
      } catch {
        /* non-fatal: canvas size will be auto or left blank */
      }
    }

    const payload = {
      name: String(game.name || 'Untitled Game').trim(),
      category: game.category || 'general',
      description: String(game.description || '').trim(),
      fileName: game.fileName || file?.name || '',
      fileSize: game.fileSize || file?.size || 0,
      thumbnail: thumbnail || '',
      canvasSize,
      platform: game.platform || '',
    };

    const token = window.JarcadeAuth?.getToken?.();
    if (token) {
      try {
        const body = new FormData();
        Object.entries(payload).forEach(([key, value]) => body.append(key, value == null ? '' : String(value)));
        if (file) body.append('jar', file, file.name || payload.fileName || 'game.jar');
        const res = await apiFetch('/uploads', { method: 'POST', body, headers: {} });
        if (res.ok) {
          const data = await res.json();
          const entry = mapApiGame(data.game);
          if (entry) {
            if (file) await saveJarBlob(entry.id, file);
            serverGames = [entry, ...serverGames.filter((g) => g.id !== entry.id)];
            notifyChanged();
            window.JarcadeSocial?.notifyFriendsOfUpload?.(entry);
            return entry;
          }
        }
      } catch {
        /* fall through to local storage */
      }
    }

    const list = readLocal();
    const entry = {
      id: `up-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      ...payload,
      publisher: game.publisher || 'Community',
      status: 'Pending',
      uploader: currentOwner() === 'guest' ? 'guest_user' : (window.JarcadeAuth?.getUser?.()?.username || currentOwner()),
      uploadedAt: 'Just now',
      size: (payload.fileSize ? (payload.fileSize / (1024 * 1024)).toFixed(1) + ' MB' : '2.5 MB'),
      owner: currentOwner(),
      userId: window.JarcadeAuth?.getUser?.()?.id || '',
      createdAt: new Date().toISOString(),
    };
    if (file) await saveJarBlob(entry.id, file);
    list.push(entry);
    writeLocal(list);

    // Sync to admin pending queue
    try {
      const adminQueue = JSON.parse(localStorage.getItem(ADMIN_UPLOADS_KEY) || '[]');
      adminQueue.unshift({
        id: entry.id,
        name: entry.name,
        publisher: entry.publisher,
        uploader: entry.uploader,
        category: entry.category,
        uploadedAt: entry.uploadedAt,
        size: entry.size,
        status: entry.status || 'Pending',
        storageKey: entry.storageKey || '',
        storageUrl: entry.storageUrl || '',
        thumb: entry.thumbnail || 'https://images.igdb.com/igdb/image/upload/t_cover_big/co294o.jpg'
      });
      localStorage.setItem(ADMIN_UPLOADS_KEY, JSON.stringify(adminQueue));
    } catch(e){}

    notifyChanged();
    window.JarcadeSocial?.notifyFriendsOfUpload?.(entry);
    return entry;
  }

  async function removeUpload(id) {
    const token = window.JarcadeAuth?.getToken?.();
    const onServer = serverGames.some((g) => g.id === id);

    if (token && onServer) {
      try {
        const res = await apiFetch(`/uploads/${encodeURIComponent(id)}`, { method: 'DELETE' });
        if (res.ok) {
          serverGames = serverGames.filter((g) => g.id !== id);
          await deleteJarBlob(id);
          await uninstallFromEmulator(jarStoreName(id));
          removeFromAdminStores(id);
          notifyChanged();
          return;
        }
      } catch {
        /* try local removal below */
      }
    }

    writeLocal(readLocal().filter((g) => g.id !== id));
    serverGames = serverGames.filter((g) => g.id !== id);
    await deleteJarBlob(id);
    await uninstallFromEmulator(jarStoreName(id));
    removeFromAdminStores(id);
    notifyChanged();
  }

  function categoryLabel(key) {
    return CATEGORIES.find((c) => c.key === key)?.label || 'Other';
  }

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDate(iso) {
    try {
      return new Date(iso).toLocaleDateString(undefined, {
        year: 'numeric', month: 'short', day: 'numeric',
      });
    } catch {
      return '';
    }
  }

  function buildGameCard(game) {
    const card = document.createElement('div');
    card.className = 'game upload-game';
    card.dataset.uploadId = game.id;

    const thumb = game.thumbnail
      ? `<img loading="lazy" src="${escapeHtml(window.JarcadeStorage?.resolveUrl(game.thumbnail) || game.thumbnail)}" alt="${escapeHtml(game.name)}" onerror="window.JarcadeStorage?.onThumbError(this, '${escapeHtml(game.name)}')">`
      : `<div class="upload-thumb-fallback"><i class="fa-solid fa-gamepad"></i></div>`;

    const uploaderId = game.userId || (String(game.owner || '').startsWith('user-') ? String(game.owner).slice(5) : '') || 'jarcade';
    const metaHtml = window.JarcadeSocial?.metaActionsHTML
      ? window.JarcadeSocial.metaActionsHTML({ userId: uploaderId })
      : `<div class="card-meta-actions">
          <a class="card-meta-btn card-uploader" href="profile.html?user=${escapeHtml(uploaderId)}" title="Uploader profile" aria-label="Uploader profile"><i class="fa-solid fa-user"></i></a>
          <button type="button" class="card-meta-btn card-report" title="Report this game" aria-label="Report this game"><i class="fa-solid fa-flag"></i></button>
        </div>`;

    card.dataset.userId = uploaderId;
    card.innerHTML = `
      <div class="game-img-div">
        ${thumb}
        <div class="play-overlay" onclick="JarcadeUploads.play('${escapeHtml(game.id)}'); event.stopPropagation();">
          <i class="fa-solid fa-gamepad"></i>
        </div>
        <span class="upload-card-badge">NEW</span>
        <div class="card-rating" onclick="incrementVote(this); event.stopPropagation();">
          <i class="fa-regular fa-star"></i>
          <span class="count">New</span>
        </div>
      </div>
      <div class="game-text">
        <div class="name">${escapeHtml(game.name)}</div>
        ${escapeHtml(game.description || 'A community-uploaded J2ME game.')}
        <div class="star">
          ${metaHtml}
          <i class="fa-regular fa-heart favourite-icon" onclick="toggleFavourite(this); event.stopPropagation();"></i>
        </div>
      </div>`;
    return card;
  }

  function renderInto(container, opts = {}) {
    if (!container) return 0;
    const { limit = 0, category = 'all', emptyState = true, seeMoreHref = 'upload.html' } = opts;

    let games = category === 'all' ? getAll() : getByCategory(category);
    if (limit > 0) games = games.slice(0, limit);

    container.querySelectorAll('.upload-game, .upload-empty-card').forEach((n) => n.remove());

    if (!games.length && emptyState) {
      const empty = document.createElement('a');
      empty.href = seeMoreHref;
      empty.className = 'see-more-card upload-empty-card';
      empty.innerHTML = `
        <div class="see-more-icon"><i class="fa-solid fa-cloud-arrow-up"></i></div>
        <span>Upload a game</span>`;
      container.prepend(empty);
      return 0;
    }

    const anchor = container.querySelector('.see-more-card');
    const frag = document.createDocumentFragment();
    games.forEach((g) => frag.appendChild(buildGameCard(g)));
    if (anchor) container.insertBefore(frag, anchor);
    else container.appendChild(frag);

    if (window.JarcadeAnimations) window.JarcadeAnimations.refresh(container);
    if (typeof window.initializeGameVotes === 'function') window.initializeGameVotes(container);
    return games.length;
  }

  function playerPageUrl(platform) {
    const page = platform === 'mobile' ? 'mobile.html' : 'main.html';
    const inAdmin = /\/admin(?:\/|$)/i.test(window.location.pathname || '');
    return `${inAdmin ? '../' : ''}java/${page}`;
  }

  function notifyPlayError(message) {
    if (typeof window.showNotification === 'function') {
      window.showNotification(message, 'error');
      return;
    }
    if (window.JarcadeAdmin?.showToast) {
      JarcadeAdmin.showToast(message, 'danger');
    }
  }

  async function play(id, options = {}) {
    const platform = options.platform === 'mobile' ? 'mobile' : 'desktop';
    const skipChoice = options.skipChoice === true || options.platform === 'mobile' || options.platform === 'desktop';
    const game = readAll().find((g) => g.id === id) || options.game || null;
    const name = game?.name || options.name || 'This game';
    const jarName = options.jarName || (id ? jarStoreName(id) : '');
    let blob = options.jarBuffer ? new Blob([options.jarBuffer]) : null;
    if (!blob) blob = await getJarBlob(id);
    if (!blob && (game?.storageUrl || game?.storageKey)) {
      try {
        const url = game.storageUrl
          ? window.JarcadeStorage?.resolveUrl(game.storageUrl)
          : window.JarcadeStorage?.fileUrl(game.storageKey);
        const buffer = await window.JarcadeStorage.fetchJar(url);
        blob = new Blob([buffer]);
        if (id) await saveJarBlob(id, blob);
      } catch {
        blob = null;
      }
    }
    if (!blob && options.jarName) {
      const msg = `${name} can’t be played — put ${options.jarName} in admin/test-jars/ and commit it.`;
      if (typeof window.showNotification === 'function') {
        window.showNotification(msg, 'info');
      } else if (window.JarcadeAdmin?.showToast) {
        JarcadeAdmin.showToast(msg, 'info');
      }
      return;
    }
    if (!blob) {
      const msg = `${name} can’t be played — the .jar file isn’t stored here. Upload it on this page to test.`;
      if (typeof window.showNotification === 'function') {
        window.showNotification(msg, 'info');
      } else if (window.JarcadeAdmin?.showToast) {
        JarcadeAdmin.showToast(msg, 'info');
      }
      return;
    }

    const overlay = document.getElementById('game-loader-overlay');
    if (overlay) {
      overlay.classList.add('active');
      overlay.setAttribute('aria-hidden', 'false');
    }

    try {
      const buffer = await blob.arrayBuffer();
      const resolvedJarName = options.jarName || jarStoreName(id);
      const sizeKey = await detectJarDisplaySize(buffer, game?.fileName || options.fileName || resolvedJarName);
      const canvasSize = sizeKey ? `size-${sizeKey}` : (game?.canvasSize || options.canvasSize || '');
      await installIntoEmulator(resolvedJarName, buffer);
      if (overlay) {
        overlay.classList.remove('active');
        overlay.setAttribute('aria-hidden', 'true');
      }
      if (!skipChoice && typeof window.openUploadedGame === 'function') {
        window.openUploadedGame({
          jarName: resolvedJarName,
          uploadId: id,
          name,
          fileName: game?.fileName || options.fileName || '',
          description: game?.description,
          thumbnail: game?.thumbnail,
          category: categoryLabel(game?.category),
          canvasSize,
          storageUrl: game?.storageUrl || '',
          storageKey: game?.storageKey || '',
        });
        return;
      }
      const fallback = window.JarcadeDisplayProfiles?.resolve({
        jar: game?.fileName || options.fileName || resolvedJarName,
        canvasSize,
        platform,
      }) || { canvasSize: canvasSize || 'size-no', gameresize: 'resize-1', rotate: null };
      let playUrl = `${playerPageUrl(platform)}?localjar=${encodeURIComponent(resolvedJarName)}&gamepad=1&canvasSize=${encodeURIComponent(fallback.canvasSize)}&gameresize=${encodeURIComponent(fallback.gameresize)}`;
      if (fallback.rotate) playUrl += `&rotate=${encodeURIComponent(fallback.rotate)}`;
      window.location.assign(playUrl);
    } catch (err) {
      if (overlay) {
        overlay.classList.remove('active');
        overlay.setAttribute('aria-hidden', 'true');
      }
      notifyPlayError(err?.message || 'Could not load that .jar. Try uploading it again.');
    }
  }

  function renderFeeds() {
    document.querySelectorAll('[data-uploads-feed]').forEach((el) => {
      renderInto(el, {
        category: el.dataset.uploadsFeed || 'all',
        limit: Number(el.dataset.uploadsLimit) || 12,
        emptyState: el.dataset.uploadsEmpty !== 'false',
        seeMoreHref: el.dataset.uploadsHref || 'upload.html',
      });
    });
  }

  async function init() {
    if (window.JarcadeAuth?.whenReady) {
      await JarcadeAuth.whenReady().catch(() => {});
    }
    await syncFromServer();
    renderFeeds();
    window.addEventListener('jarcade:uploads-changed', renderFeeds);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { init().catch(() => {}); });
  } else {
    init().catch(() => {});
  }

  window.JarcadeUploads = {
    CATEGORIES,
    getAll,
    getMine,
    getByUser,
    getByCategory,
    addUpload,
    removeUpload,
    syncFromServer,
    categoryLabel,
    formatDate,
    escapeHtml,
    buildGameCard,
    renderInto,
    renderFeeds,
    play,
    currentOwner,
    getJarBlob,
    saveJarBlob,
    installJarBuffer: installIntoEmulator,
    extractIconFromJar,
  };
})();
