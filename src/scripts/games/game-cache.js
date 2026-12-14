/**
 * JARCADE — Game Cache (IndexedDB)
 * 
 * Downloads JAR files from Cloudflare R2 on first play.
 * On subsequent plays the cached binary is served from IndexedDB
 * so no network request is needed.
 *
 * API:
 *   JarcadeGameCache.load(jarKey, progressCallback) → Promise<Blob>
 *   JarcadeGameCache.get(jarKey)                    → Promise<Blob|null>
 *   JarcadeGameCache.has(jarKey)                    → Promise<boolean>
 *   JarcadeGameCache.remove(jarKey)                 → Promise<void>
 *   JarcadeGameCache.clear()                        → Promise<void>
 *   JarcadeGameCache.list()                         → Promise<string[]>
 */
(function () {
  'use strict';

  const DB_NAME = 'jarcade-game-cache';
  const DB_VERSION = 1;
  const STORE_JARS = 'jars';
  const STORE_META = 'meta';

  let _db = null;

  function openDB() {
    if (_db) return Promise.resolve(_db);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_JARS)) {
          db.createObjectStore(STORE_JARS);
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META);
        }
      };
      req.onsuccess = (e) => { _db = e.target.result; resolve(_db); };
      req.onerror = () => reject(req.error);
    });
  }

  function dbGet(storeName, key) {
    return openDB().then(db => new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
  }

  function dbPut(storeName, key, value) {
    return openDB().then(db => new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    }));
  }

  function dbDelete(storeName, key) {
    return openDB().then(db => new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    }));
  }

  function dbKeys(storeName) {
    return openDB().then(db => new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAllKeys();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    }));
  }

  function apiBase() {
    return (window.JarcadeAuth?.API_BASE || window.JARCADE_API_URL || 'https://jarcade-backend.onrender.com/api')
      .replace(/\/$/, '');
  }

  /** Fastest reachable URL for a public game/thumbnail object. */
  async function resolveDownloadUrl(r2Key) {
    const storage = window.JarcadeStorage;
    const publicUrl = storage?.fileUrl?.(r2Key) || '';
    if (publicUrl && !/\/api\/storage\/file\?/i.test(publicUrl)) {
      return publicUrl;
    }
    try {
      if (storage?.signedUrl) {
        const signed = await storage.signedUrl(r2Key, 3600);
        if (signed && /^https?:\/\//i.test(signed) && !/\/api\/storage\/file\?/i.test(signed)) {
          return signed;
        }
      }
    } catch {
      /* fall through to API proxy */
    }
    return `${apiBase()}/storage/file?key=${encodeURIComponent(r2Key)}`;
  }

  async function fetchBlob(url, onProgress, withAuth) {
    const headers = { Accept: 'application/octet-stream' };
    if (withAuth) {
      const token = window.JarcadeAuth?.getToken?.() || '';
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(url, { headers: withAuth ? headers : { Accept: 'application/octet-stream' } });
    if (!res.ok) {
      throw new Error(`Cloud download failed: ${res.status} ${res.statusText}`);
    }

    const total = parseInt(res.headers.get('Content-Length') || '0', 10);
    if (!res.body || !res.body.getReader) {
      const blob = await res.blob();
      if (onProgress) onProgress(blob.size, blob.size || total);
      return blob;
    }

    const reader = res.body.getReader();
    const chunks = [];
    let loaded = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.length;
      if (onProgress) onProgress(loaded, total || loaded);
    }

    return new Blob(chunks, { type: 'application/java-archive' });
  }

  /** 
   * Download JAR from R2 (signed/public URL first, API proxy as fallback).
   * @param {string} r2Key  e.g. "games/mobile/gangstar_rio_city_touch_480x800.jar"
   * @param {function(number,number)} onProgress  called with (loaded, total) bytes
   * @returns {Promise<Blob>}
   */
  async function downloadFromCloud(r2Key, onProgress) {
    const url = await resolveDownloadUrl(r2Key);
    const viaProxy = /\/api\/storage\/file\?/i.test(url);
    try {
      return await fetchBlob(url, onProgress, viaProxy);
    } catch (err) {
      if (viaProxy) throw err;
      const fallback = `${apiBase()}/storage/file?key=${encodeURIComponent(r2Key)}`;
      return fetchBlob(fallback, onProgress, true);
    }
  }

  async function get(jarKey) {
    const blob = await dbGet(STORE_JARS, jarKey);
    if (!(blob instanceof Blob) || blob.size < 4) return null;
    const signature = new DataView(await blob.slice(0, 4).arrayBuffer());
    return signature.getUint32(0) === 0x504b0304 ? blob : null;
  }

  /**
   * Load a JAR — from cache if available, otherwise download from cloud.
   * @param {string} jarKey   Unique key (e.g. R2 key or jar filename)
   * @param {function(number,number,string)} onProgress  (loaded, total, phase)
   * @returns {Promise<Blob>}
   */
  async function load(jarKey, onProgress) {
    // 1. Try IndexedDB cache first
    const cached = await get(jarKey).catch(() => null);
    if (cached) {
      if (onProgress) onProgress(cached.size, cached.size, 'cached');
      return cached;
    }

    // 2. Download from cloud
    if (onProgress) onProgress(0, 0, 'downloading');
    const blob = await downloadFromCloud(jarKey, (loaded, total) => {
      if (onProgress) onProgress(loaded, total, 'downloading');
    });

    // Commit the JAR before the launcher navigates to the player.
    await dbPut(STORE_JARS, jarKey, blob);
    try {
      await dbPut(STORE_META, jarKey, { key: jarKey, size: blob.size, cachedAt: Date.now() });
    } catch (e) {
      console.warn('JarcadeGameCache: could not record JAR metadata', e);
    }

    return blob;
  }

  async function has(jarKey) {
    const v = await dbGet(STORE_JARS, jarKey).catch(() => null);
    return v instanceof Blob && v.size > 0;
  }

  async function remove(jarKey) {
    await dbDelete(STORE_JARS, jarKey);
    await dbDelete(STORE_META, jarKey);
  }

  async function clear() {
    const keys = await dbKeys(STORE_JARS);
    for (const k of keys) {
      await dbDelete(STORE_JARS, k);
      await dbDelete(STORE_META, k).catch(() => {});
    }
  }

  async function list() {
    return dbKeys(STORE_JARS);
  }

  window.JarcadeGameCache = { load, get, has, remove, clear, list };

})();
