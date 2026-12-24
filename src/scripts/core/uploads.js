/**
 * JARCADE — community game uploads
 *
 * Server-backed uploads via /api/uploads. JAR blobs stay in IndexedDB for local play.
 */
(function () {
  'use strict';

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
    return window.JarcadeAuth?.API_BASE || window.JARCADE_API_URL || 'https://jarcade-backend.onrender.com/api';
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
    const minEOCD = Math.max(0, bytes.length - 65557);
    let eocd = bytes.length - 22;
    while (eocd >= minEOCD) {
      if (bytes[eocd] === 80 && view.getUint32(eocd, true) === 101010256 && eocd + 22 + view.getUint16(eocd + 20, true) === bytes.length) break;
      eocd -= 1;
    }
    if (eocd < minEOCD) throw new Error('Not a valid .jar file');

    const directory = Object.create(null);
    let entries = view.getUint16(eocd + 10, true);
    let pos = view.getUint32(eocd + 16, true);
    if (entries > 12000 || pos > eocd) throw new Error('Archive directory exceeds inspection limits.');
    while (entries--) {
      if (view.getInt32(pos, true) !== 33639248) {
        throw new Error('Not a valid .jar file');
      }
      const compression_method = view.getUint16(pos + 10, true);
      const compressed_len = view.getUint32(pos + 20, true);
      const uncompressed_len = view.getUint32(pos + 24, true);
      const filename_len = view.getUint16(pos + 28, true);
      const extra_len = view.getUint16(pos + 30, true);
      const comment_len = view.getUint16(pos + 32, true);
      const local_header_offset = view.getUint32(pos + 42, true);
      pos += 46;
      let filename = '';
      for (let n = 0; n < filename_len; n += 1) {
        filename += String.fromCharCode(bytes[pos + n]);
      }
      pos += filename_len;
      if (view.getUint32(local_header_offset, true) !== 67324752) throw new Error('Not a valid .jar entry.');
      const local_extra_len = view.getUint16(local_header_offset + 28, true);
      const local_name_len = view.getUint16(local_header_offset + 26, true);
      const data_offset = local_header_offset + 30 + local_name_len + local_extra_len;
      if (data_offset + compressed_len > eocd) throw new Error('Archive entry extends beyond its data.');
      const compressed_data = new Uint8Array(buffer, data_offset, compressed_len);
      directory[filename] = { compression_method, compressed_data, uncompressed_len };
      pos += extra_len + comment_len;
    }
    return directory;
  }

  function manifestEntry(directory) {
    const keys = Object.keys(directory || {});
    return keys.find((k) => k.replace(/\\/g, '/').toUpperCase() === 'META-INF/MANIFEST.MF')
      || keys.find((k) => /MANIFEST\.MF$/i.test(k));
  }

  async function boundedZipEntry(entry, limit) {
    if (!entry || entry.uncompressed_len < 0 || entry.uncompressed_len > limit) throw new Error('Entry exceeds inspection limits.');
    if (entry.compression_method === 0) {
      if (entry.compressed_data.length !== entry.uncompressed_len) throw new Error('Invalid archive entry length.');
      return entry.compressed_data;
    }
    if (entry.compression_method !== 8 || typeof DecompressionStream === 'undefined') throw new Error('Entry cannot be inspected.');
    const reader = new Blob([entry.compressed_data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const bytes = new Uint8Array(entry.uncompressed_len);
    let offset = 0;
    let complete = false;
    try {
      for (;;) {
        const {done, value} = await reader.read();
        if (done) { complete = true; break; }
        if (offset + value.length > bytes.length) throw new Error('Invalid inflated entry length.');
        bytes.set(value, offset);
        offset += value.length;
      }
    } finally {
      if (!complete) await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
    if (offset !== bytes.length) throw new Error('Truncated archive entry.');
    return bytes;
  }

  const playbackInspection = new WeakMap();
  function inspectPlayback(file, archive) {
    if (playbackInspection.has(file)) return playbackInspection.get(file);
    const result = (async () => {
      const buffer = archive || await file.arrayBuffer();
      return window.JarcadeUploadPlayback.detect(buffer, parseZipDirectory(buffer), boundedZipEntry);
    })();
    playbackInspection.set(file, result);
    return result;
  }

  function uploadTouch(detected, stored) {
    // A verified build or the original archive wins over stale upload metadata.
    return typeof detected === 'boolean' ? detected : typeof stored === 'boolean' ? stored : null;
  }

  async function extractIconFromJar(buffer) {
    try {
      const directory = parseZipDirectory(buffer);
      const keys = Object.keys(directory || {});
      if (!keys.length) return '';

      let iconPath = '';
      const manifestKey = manifestEntry(directory);
      if (manifestKey) {
        const text = new TextDecoder().decode(await boundedZipEntry(directory[manifestKey], 65536));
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

      const data = await boundedZipEntry(directory[targetKey], 2 * 1024 * 1024);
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
      req.onblocked = () => reject(new Error('Game storage is busy. Close other Jarcade player tabs and try again.'));
    });
  }

  async function installIntoEmulator(jarName, buffer, directory = parseZipDirectory(buffer)) {
    const manifestKey = manifestEntry(directory);
    if (manifestKey && !directory['META-INF/MANIFEST.MF']) {
      directory['META-INF/MANIFEST.MF'] = directory[manifestKey];
    }
    const db = await openEmuDb();
    try {
      // Do not serialize views into the original multi-megabyte JAR buffer.
      // IDB/Chromium quota accounting can charge that backing buffer per view.
      const packed = Object.create(null);
      for (const [name, entry] of Object.entries(directory)) {
        packed[name] = { ...entry, compressed_data: entry.compressed_data.slice() };
      }
      const tx = db.transaction(EMU_STORE, 'readwrite');
      tx.objectStore(EMU_STORE).put({ jarName, jar: packed, jad: null });
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('Game storage was interrupted.'));
      });
    } catch (error) {
      if (error?.name !== 'QuotaExceededError') throw error;
      // Reuse an installed game only if all its compressed entries match the
      // exact bytes being inspected. Never delete saves or other cached games.
      const cached = await idbRequest(db.transaction(EMU_STORE, 'readonly').objectStore(EMU_STORE).get(jarName)).catch(() => null);
      const oldDirectory = cached?.jar;
      if (oldDirectory && Object.keys(oldDirectory).length === Object.keys(directory).length
        && Object.entries(directory).every(([name, entry]) => {
          const old = oldDirectory[name], bytes = entry.compressed_data;
          return old?.compression_method === entry.compression_method && old?.uncompressed_len === entry.uncompressed_len
            && old.compressed_data.length === bytes.length && bytes.every((byte, i) => byte === old.compressed_data[i]);
        })) return;
      const full = new Error('The browser has no space left for this game. Free some device storage, then try Play again.');
      full.code = 'JAR_CACHE_FULL';
      throw full;
    } finally { db.close(); }
  }

  // Moderation can still open a small, already authorized archive when the
  // persistent JAR cache is full. Keep one temporary copy in this tab only.
  function stageTemporaryPreview(jarName, buffer) {
    if (buffer.byteLength > 3584 * 1024) return '';
    const bytes = new Uint8Array(buffer);
    try {
      const ticket = crypto.randomUUID();
      let binary = '';
      for (let offset = 0; offset < bytes.length; offset += 16384) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 16384));
      }
      sessionStorage.setItem('jarcade:temporaryPreview', JSON.stringify({
        ticket, jarName, expiresAt: Date.now() + 10 * 60 * 1000, data: btoa(binary),
      }));
      return ticket;
    } catch { return ''; }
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
    if (raw === 'scan_pending') return 'Awaiting safety scan';
    if (raw === 'issues') return 'Needs review';
    if (raw === 'ready') return 'Ready to publish';
    if (raw === 'under review' || raw === 'review') return 'Under Review';
    return 'Pending';
  }

  function mapApiGame(g) {
    if (!g) return null;
    const userId = g.userId || g.user_id || '';
    const edition = window.JarcadeGameArt?.editionLabel?.(g.id);
    const name = edition && !g.name?.endsWith(' (' + edition + ')') ? g.name + ' (' + edition + ')' : g.name;
    return {
      id: g.id,
      name,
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
      devices: g.platform === 'both' ? ['mobile', 'desktop'] : g.platform === 'desktop' ? ['desktop'] : Array.isArray(g.devices) ? g.devices : [],
      touch: typeof g.touch === 'boolean' ? g.touch : null,
      developer: g.developer || '',
      controls: Array.isArray(g.controls) ? g.controls : [],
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
    // Use the production edge as a transport to the same Oracle API, not a
    // Vercel Function (games can be as large as 15 MiB). Preview keeps its
    // existing /api/preview routes; local development keeps its configured API.
    const liveUploadRoute = window.location.origin === 'https://jarcade.vercel.app'
      && (path === '/uploads' || path === '/uploads/mine' || path === '/uploads/scan');
    const base = liveUploadRoute ? '/api/oracle' : apiBase();
    const res = await fetch(`${base}${path}`, { cache: 'no-store', credentials: 'omit', ...options, headers });
    return res;
  }

  async function scanUpload(file, signal) {
    if (!window.JarcadeAuth?.getToken?.()) throw new Error('Sign in to scan a game.');
    const body = new FormData();
    body.append('jar', file, file.name || 'game.jar');
    const response = await apiFetch('/uploads/scan', { method: 'POST', body, signal });
    const result = await response.json().catch(() => ({}));
    if (response.ok && result.ok === true && result.scan === 'clean') return { state: 'clean' };
    if (response.status === 202 && result.scan === 'pending') return { state: 'pending', message: 'Scanner offline. You can submit the file privately; playback is available after a clean scan.' };
    if (response.status === 404 || response.status === 405) return { state: 'offline', legacy: true };
    if (response.status === 422 || response.status === 413 || response.status === 400) {
      return { state: 'rejected', message: result.error || 'This file did not pass the upload safety checks.' };
    }
    if (response.status === 401) return { state: 'offline', message: 'Sign in again to scan this file.' };
    return { state: 'offline', message: result.error || 'The scanner did not respond. Try the scan again.' };
  }

  function readLocal() {
    return [];
  }

  function writeLocal() {
    /* metadata is server-backed — no localStorage */
  }

  function notifyChanged() {
    window.dispatchEvent(new CustomEvent('jarcade:uploads-changed'));
  }

  function removeFromAdminStores(id) {
    try {
      window.JarcadeAdmin?.removeUploadEntry?.(id);
    } catch {
      /* admin panel not initialized yet */
    }
  }

  function readAll() {
    return serverGames.slice().sort(byNewest);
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
      /* API unavailable */
    }
  }

  function privacySettings() {
    return window.JarcadeSettings?.get?.() || window.JarcadeAuth?.getClientSettings?.() || {};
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
    let touch = typeof game.touch === 'boolean' ? game.touch : null;
    let thumbnail = game.thumbnail || '';
    let inferredTitle = '';
    let cacheCopy = null;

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
        cacheCopy = new Blob([buffer]);
        const metadata = await inspectPlayback(file, buffer);
        if (metadata.sizeKey && (!metadata.estimated || !window.JarcadeUploadPlayback.sizeKey(canvasSize))) canvasSize = 'size-' + metadata.sizeKey;
        touch = uploadTouch(metadata.touch, touch);
        const tags = new Map(Object.entries(metadata.manifest || {}).map(([key, value]) => [key.toLowerCase(), value]));
        inferredTitle = tags.get('midlet-name') || tags.get('midlet-1')?.split(',')[0] || '';

        if (!thumbnail) {
          thumbnail = await extractIconFromJar(buffer);
        }
      } catch {
        /* non-fatal: canvas size will be auto or left blank */
      }
    }

    let title = String(game.name || inferredTitle || file?.name.replace(/\.jar$/i, '').replace(/\s*\(\d{2,4}\s*[x×]\s*\d{2,4}\)/ig, '').replace(/\b\d{2,4}\s*[x×]\s*\d{2,4}\b/ig, '') || 'Untitled Game')
      .replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim() || 'Untitled Game';
    if (!game.name) {
      const encoder = new TextEncoder();
      while (encoder.encode(title).length > 60) title = Array.from(title).slice(0, -1).join('');
    }
    const payload = {
      name: title,
      category: game.category || 'general',
      description: String(game.description || '').trim(),
      fileName: game.fileName || file?.name || '',
      fileSize: game.fileSize || file?.size || 0,
      thumbnail: thumbnail || '',
      canvasSize,
      platform: game.platform || '',
      touch,
      controls: Array.isArray(game.controls) ? game.controls.join(',') : '',
    };

    const token = window.JarcadeAuth?.getToken?.();
    if (!token) {
      throw new Error('Sign in to upload games.');
    }

    const body = new FormData();
    Object.entries(payload).forEach(([key, value]) => {
      if (key === 'thumbnail' && String(value || '').startsWith('data:')) return;
      if (key === 'touch' && value === null) return;
      body.append(key, value == null ? '' : String(value));
    });
    if (file) body.append('jar', file, file.name || payload.fileName || 'game.jar');
    const coverMatch = payload.thumbnail.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/i);
    if (coverMatch) {
      try {
        const [, mime, encoded] = coverMatch;
        const bytes = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
        const cover = new Blob([bytes], { type: mime });
        body.append('thumbnail', cover, `cover.${mime.split('/')[1]}`);
      } catch {
        throw new Error('Could not prepare that cover. Remove it or choose a new image.');
      }
    }
    const unconfirmed = 'Could not confirm the upload. Check Your Uploads before trying again.';
    let res;
    try {
      // Never retry a submitted write automatically: the server may have saved
      // it before the connection dropped.
      res = await apiFetch('/uploads', { method: 'POST', body });
    } catch {
      throw new Error(unconfirmed);
    }
    if (res.status === 401) throw new Error('Your session expired. Sign in again to submit your game.');
    if (res.status === 413) throw new Error('The file is too large for the upload service. Try a smaller JAR or cover.');
    if ([502, 503, 504].includes(res.status)) throw new Error(unconfirmed);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not upload that game.');
    }
    const entry = mapApiGame(data.game);
    if (!entry) throw new Error(unconfirmed);
    if (cacheCopy && entry.status !== "Awaiting safety scan") void saveJarBlob(entry.id, cacheCopy).catch(() => {
      // The server already saved the upload. Playback can download it when needed.
    });
    serverGames = [entry, ...serverGames.filter((g) => g.id !== entry.id)];
    notifyChanged();
    return entry;
  }

  async function removeUpload(id) {
    const token = window.JarcadeAuth?.getToken?.();
    const onServer = serverGames.some((g) => g.id === id);
    if (onServer) {
      if (!token) throw new Error('Sign in to remove this submission.');
      const res = await apiFetch(`/uploads/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Could not remove this submission.');
      }
    }

    serverGames = serverGames.filter((g) => g.id !== id);
    await deleteJarBlob(id).catch(() => {});
    await uninstallFromEmulator(jarStoreName(id)).catch(() => {});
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
          <span class="count">0</span>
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
    window.JarcadeSocial?.updateReportFlags?.(card);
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

  async function withDeadline(promise, message, ms) {
    let timer;
    try {
      return await Promise.race([promise, new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), ms);
      })]);
    } finally { clearTimeout(timer); }
  }

  async function play(id, options = {}) {
    const queued = readAll().find(item => item.id === id);
    if (queued?.status === 'Awaiting safety scan' || queued?.storageKey?.startsWith('uploads/pending/_scan_pending/')) {
      throw new Error('This game is awaiting a safety scan and cannot be played yet.');
    }
    const { userAgent, userAgentData, platform: devicePlatform, maxTouchPoints } = navigator;
    const smallOrTouch = userAgentData?.mobile === true || userAgentData?.platform === 'Android'
      || /Android|iPhone|iPad|iPod/i.test(userAgent) || (devicePlatform === 'MacIntel' && maxTouchPoints > 1)
      || window.matchMedia?.('(pointer: coarse)')?.matches || window.innerWidth <= 820;
    const platform = options.platform === 'mobile' || options.platform === 'desktop'
      ? options.platform : (smallOrTouch ? 'mobile' : 'desktop');
    const skipChoice = options.skipChoice === true || options.platform === 'mobile' || options.platform === 'desktop';
    const game = options.game || readAll().find((g) => g.id === id) || null;
    const name = game?.name || options.name || 'This game';
    let buffer = options.jarBuffer
      ? (options.jarBuffer instanceof ArrayBuffer ? options.jarBuffer : await new Blob([options.jarBuffer]).arrayBuffer())
      : null;
    if (!buffer) {
      options.onProgress?.('Checking saved copy…');
      const cached = await withDeadline(getJarBlob(id), 'Local archive lookup timed out.', 4500).catch(() => null);
      if (cached) {
        // A file-backed cache entry can outlive the browser's access to the
        // original file. Treat a failed read as a miss, then use the server copy.
        buffer = await withDeadline(cached.arrayBuffer(), 'Saved copy could not be read.', 4500).catch(() => null);
      }
    }
    if (!buffer && (game?.storageUrl || game?.storageKey)) {
      try {
        const url = game.storageUrl
          ? window.JarcadeStorage?.resolveUrl(game.storageUrl)
          : window.JarcadeStorage?.fileUrl(game.storageKey);
        options.onProgress?.('Downloading the game…');
        buffer = await window.JarcadeStorage.fetchJar(url, { timeoutMs: 16000 });
        if (id) void saveJarBlob(id, new Blob([buffer])).catch(() => {});
      } catch (error) {
        if (options.reportErrors) throw new Error(error?.message || 'The game could not be read from storage.');
      }
    }
    if (!buffer && options.reportErrors) throw new Error(`Could not load the JAR for ${name}.`);
    if (!buffer && options.jarName) {
      const msg = `${name} can’t be played — put ${options.jarName} in admin/test-jars/ and commit it.`;
      if (typeof window.showNotification === 'function') {
        window.showNotification(msg, 'info');
      } else if (window.JarcadeAdmin?.showToast) {
        JarcadeAdmin.showToast(msg, 'info');
      }
      return;
    }
    if (!buffer) {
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
      const resolvedJarName = options.jarName || jarStoreName(id);
      const sourceJar = game?.fileName || options.fileName || resolvedJarName;
      const directory = parseZipDirectory(buffer);
      options.onProgress?.('Reading the screen and controls…');
      const metadata = await withDeadline(window.JarcadeUploadPlayback.detect(buffer, directory, boundedZipEntry), 'Could not read the game settings in time. Try again.', 8000);
      // This existing Test Lab upload was verified upright by its stored upload ID.
      // Other editions sharing its title or MIDlet class don't inherit the fix.
      const reviewedDieHard = id === '054cedd1-c50b-400c-aa42-de2556dcbe58' && metadata.midlet === 'GloftDIH5';
      const sizeKey = window.JarcadeUploadPlayback.sizeKey(options.canvasSize)
        || (metadata.estimated && window.JarcadeUploadPlayback.sizeKey(game?.canvasSize))
        || (reviewedDieHard ? '480x800' : metadata.sizeKey) || window.JarcadeUploadPlayback.sizeKey(game?.canvasSize);
      const canvasSize = sizeKey ? 'size-' + sizeKey : metadata.orientation === 'landscape' ? 'size-320x240' : '';
      const touch = uploadTouch(metadata.touch, game?.touch);
      const archiveRotation = reviewedDieHard ? 270 : metadata.rotation;
      options.onProgress?.('Starting the player…');
      let previewTicket = '';
      try {
        await withDeadline(installIntoEmulator(resolvedJarName, buffer, directory), 'Game storage is busy. Close any other Jarcade game tabs and try again.', 8500);
      } catch (error) {
        const reviewedEdition = !!window.JarcadeGameArt?.editionLabel?.(id);
        if (error?.code !== 'JAR_CACHE_FULL' || (!reviewedEdition && !(skipChoice && options.reportErrors === true))) throw error;
        previewTicket = stageTemporaryPreview(resolvedJarName, buffer);
        if (!previewTicket) throw error;
      }
      if (overlay) {
        overlay.classList.remove('active');
        overlay.setAttribute('aria-hidden', 'true');
      }
      if (!skipChoice && typeof window.openUploadedGame === 'function') {
        window.openUploadedGame({
          jarName: resolvedJarName,
          previewTicket,
          uploadId: id,
          name,
          fileName: sourceJar,
          description: game?.description,
          thumbnail: game?.thumbnail,
          category: categoryLabel(game?.category),
          canvasSize, archiveProfile: true, archiveRotation, archiveFingerprint: metadata.fingerprint,
          platform: game?.platform || '',
          devices: game?.devices || null,
          touch,
          controls: Array.isArray(game?.controls) ? game.controls : [],
          developer: game?.developer || '',
          storageUrl: game?.storageUrl || '',
          storageKey: game?.storageKey || '',
        });
        return;
      }
      const sharedLaunch = window.JarcadeLauncher?.playerUrl?.({
        platform, localJar: resolvedJarName, sourceJar, canvasSize, touch, archiveProfile: true, archiveRotation, archiveFingerprint: metadata.fingerprint, adaptive: options.adaptive,
      });
      if (sharedLaunch) {
        if (previewTicket) sharedLaunch.searchParams.set('previewTicket', previewTicket);
        window.location.assign(sharedLaunch.href);
        return;
      }
      // Standalone test pages without the full catalog launcher.
      const fallback = window.JarcadeDisplayProfiles?.resolve({
        jar: sourceJar,
        canvasSize,
        platform,
      }) || { canvasSize: canvasSize || 'size-no', gameresize: 'resize-1', rotate: null };
      let playUrl = `${playerPageUrl(platform)}?localjar=${encodeURIComponent(resolvedJarName)}&gamepad=1&canvasSize=${encodeURIComponent(fallback.canvasSize)}&gameresize=${encodeURIComponent(fallback.gameresize)}&sourceJar=${encodeURIComponent(sourceJar)}`;
      if (fallback.rotate) playUrl += `&rotate=${encodeURIComponent(fallback.rotate)}`;
      if (options.adaptive !== false) {
        playUrl += '&adaptive=1';
        playUrl += '&archiveProfile=1';
        if (/^[a-f0-9]{64}$/.test(metadata.fingerprint || '')) playUrl += '&archiveFingerprint=' + metadata.fingerprint;
        if ([0, 90, 180, 270].includes(archiveRotation)) playUrl += '&archiveRotation=' + archiveRotation;
        if (typeof touch === 'boolean') playUrl += touch ? '&touch=1' : '&touch=0';
      }
      const launchUrl = new URL(playUrl, window.location.href);
      if (previewTicket) launchUrl.searchParams.set('previewTicket', previewTicket);
      window.JarcadeDisplayProfiles?.applyPlayerPreferences(launchUrl.searchParams, platform);
      window.location.assign(launchUrl.href);
    } catch (err) {
      if (overlay) {
        overlay.classList.remove('active');
        overlay.setAttribute('aria-hidden', 'true');
      }
      if (options.reportErrors) throw err;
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
    scanUpload,
    inspectPlayback,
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
    removeInstalledJar: uninstallFromEmulator,
    extractIconFromJar,
  };
})();
