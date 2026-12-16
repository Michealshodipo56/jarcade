/**
 * JARCADE — Cloudflare R2 helpers (frontend)
 *
 * Talks to the Go API. Secrets stay on the server — never in this file.
 */
(function () {
  'use strict';

  const DEFAULT_API = 'https://jarcade-backend.onrender.com/api';
  const configuredPublicUrl = String(window.JARCADE_R2_PUBLIC_URL || '').replace(/\/$/, '');
  let config = {
    enabled: false,
    fallback: false,
    publicUrl: configuredPublicUrl,
    publicEnabled: false,
    maxUploadMB: 15,
    ready: false,
  };
  let manifest = null;

  function apiBase() {
    return String(window.JarcadeAuth?.API_BASE || window.JARCADE_API_URL || DEFAULT_API).replace(/\/$/, '');
  }

  function apiOrigin() {
    return apiBase().replace(/\/api\/?$/, '');
  }

  function token() {
    return window.JarcadeAuth?.getToken?.() || '';
  }

  function headers(extra) {
    const out = { Accept: 'application/json', ...(extra || {}) };
    const t = token();
    if (t) out.Authorization = `Bearer ${t}`;
    return out;
  }

  function resolveUrl(url) {
    if (!url) return '';
    if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url;
    if (url.startsWith('/api/')) return apiBase() + url.slice(4);
    if (url.startsWith('/')) return apiOrigin() + url;
    return `${apiBase()}/${url.replace(/^\//, '')}`;
  }

  function gameIdFromJar(jar) {
    return String(jar || '')
      .replace(/^.*\//, '')
      .replace(/\.jar$/i, '');
  }

  function publicObjectUrl(key) {
    if (!config.publicEnabled || !config.publicUrl) return '';
    return `${config.publicUrl.replace(/\/$/, '')}/${String(key).replace(/^\//, '')}`;
  }

  function fileUrl(key) {
    if (!key) return '';
    if (/^https?:\/\//i.test(key)) return key;
    const publicUrl = publicObjectUrl(key);
    if (publicUrl) return publicUrl;
    return resolveUrl(`/api/storage/file?key=${encodeURIComponent(key)}`);
  }

  function gameKey(jar, platform) {
    const id = gameIdFromJar(jar);
    if (!id) return '';
    const folder = platform === 'mobile' ? 'games/mobile' : 'games/desktop';
    return `${folder}/${id}.jar`;
  }

  function thumbnailKey(jar, ext) {
    const id = gameIdFromJar(jar);
    if (!id) return '';
    return `thumbnails/${id}.${ext || 'png'}`;
  }

  function gameUrl(jar, platform) {
    return manifestUrl(jar, platform);
  }

  function objectUrl(value) {
    if (!value) return '';
    if (/^https?:\/\//i.test(value) || value.startsWith('data:')) return value;
    if (value.startsWith('/api/')) return resolveUrl(value);
    if (value.startsWith('/')) return resolveUrl(value);
    return fileUrl(value);
  }

  function thumbnailUrl(jar, name) {
    const id = gameIdFromJar(jar || name);
    if (manifest?.thumbnails?.[id]) return objectUrl(manifest.thumbnails[id]);
    return publicObjectUrl(thumbnailKey(jar || name, 'png'))
      || publicObjectUrl(thumbnailKey(jar || name, 'webp'));
  }

  function placeholderThumb(name) {
    const initials = String(name || 'JA')
      .replace(/[^a-zA-Z0-9]+/g, ' ')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || 'JA';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
      <rect width="240" height="240" rx="28" fill="#141820"/>
      <rect x="8" y="8" width="224" height="224" rx="22" fill="none" stroke="#2ee6a6" stroke-width="3" opacity="0.45"/>
      <text x="120" y="138" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-size="72" fill="#2ee6a6">${initials}</text>
    </svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  function thumbSrc(game) {
    const jar = game?.jar || game?.fileName || (Array.isArray(game?.playArgs) ? game.playArgs[0] : '');
    const published = window.JarcadePublished?.find?.(jar);
    if (published?.thumb) return published.thumb;
    if (jar) {
      const fromIndex = thumbnailUrl(jar, game?.name);
      if (fromIndex && manifest?.thumbnails?.[gameIdFromJar(jar)]) return fromIndex;
    }
    const url = game?.thumbnail || game?.thumb || game?.img || '';
    if (url && !/images\/icon\.webp$/i.test(url) && !/placeholder/i.test(url)) return resolveUrl(url);
    if (jar) {
      const r2 = thumbnailUrl(jar, game?.name);
      if (r2) return r2;
    }
    return placeholderThumb(game?.name || game?.n || 'Game');
  }

  async function loadConfig() {
    try {
      const res = await fetch(`${apiBase()}/storage/config`, { headers: headers() });
      if (res.ok) {
        const data = await res.json();
        config = { ...config, ...data, ready: true };
        if (data.publicUrl && !window.JARCADE_R2_PUBLIC_URL) {
          window.JARCADE_R2_PUBLIC_URL = data.publicUrl;
        }
      }
    } catch {
      config.ready = true;
    }
    return config;
  }

  async function loadManifest() {
    if (manifest) return manifest;
    try {
      const res = await fetch(`/games/r2_index.json?t=${Date.now()}`);
      if (res.ok) manifest = await res.json();
    } catch {
      manifest = { games: {}, thumbnails: {} };
    }
    return manifest;
  }

  function manifestUrl(jar, platform) {
    const id = gameIdFromJar(jar);
    const entry = manifest?.games?.[id] || manifest?.games?.[jar];
    if (!entry) return '';
    if (platform === 'mobile' && entry.mobile) return objectUrl(entry.mobile);
    return objectUrl(entry.desktop || entry.url || entry.mobile || '');
  }

  function hasGame(jar, platform) {
    if (!jar) return false;
    const id = gameIdFromJar(jar);
    const entry = manifest?.games?.[id] || manifest?.games?.[jar];
    if (!entry) return false;
    if (platform === 'mobile') return !!(entry.mobile || entry.url);
    return !!(entry.desktop || entry.url || entry.mobile);
  }

  async function fetchJar(url, { timeoutMs = 0 } = {}) {
    const resolved = new URL(resolveUrl(url), location.href);
    const isAPI = resolved.origin === new URL(apiBase(), location.href).origin;
    if (location.hostname === 'jarcade.vercel.app' && isAPI && resolved.pathname === '/api/storage/file') {
      resolved.host = location.host;
      resolved.protocol = location.protocol;
      resolved.pathname = '/api/oracle/storage/file';
    }
    const controller = timeoutMs ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : undefined;
    try {
      const res = await fetch(resolved.href, { headers: isAPI ? headers() : undefined, signal: controller?.signal });
      if (!res.ok) throw new Error('Could not download that game file.');
      const buffer = await res.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4B) {
        throw new Error('That file is not a valid .jar.');
      }
      return buffer;
    } catch (error) {
      if (controller?.signal.aborted) throw new Error('The game download timed out. Tap Play to try again.');
      throw error;
    } finally { clearTimeout(timer); }
  }

  async function listUploads(status) {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    const res = await fetch(`${apiBase()}/uploads${query}`, { headers: headers() });
    if (!res.ok) return [];
    const data = await res.json();
    return data.games || [];
  }

  async function signedUrl(key, expiresIn) {
    const params = new URLSearchParams({ key });
    if (expiresIn) params.set('expiresIn', String(expiresIn));
    const res = await fetch(`${apiBase()}/storage/signed?${params}`, { headers: headers() });
    if (!res.ok) throw new Error('Could not create a download link.');
    const data = await res.json();
    return data.url;
  }

  async function uploadAvatar(file) {
    const body = new FormData();
    body.append('file', file, file.name || 'avatar.jpg');
    const res = await fetch(`${apiBase()}/storage/avatar`, {
      method: 'POST',
      headers: headers(),
      body,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not save your profile picture.');
    return data;
  }

  async function stats() {
    const res = await fetch(`${apiBase()}/storage/stats`, { headers: headers() });
    if (!res.ok) return null;
    return res.json();
  }

  async function listFiles(prefix) {
    const res = await fetch(`${apiBase()}/storage/list?prefix=${encodeURIComponent(prefix || '')}`, {
      headers: headers(),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.files || [];
  }

  async function deleteFile(key) {
    const res = await fetch(`${apiBase()}/storage/file?key=${encodeURIComponent(key)}`, {
      method: 'DELETE',
      headers: headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ key }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not delete that file.');
    return data;
  }

  async function uploadAsset(key, file) {
    const form = new FormData();
    form.append('key', key);
    form.append('file', file, file.name || key.split('/').pop() || 'asset');
    const res = await fetch(`${apiBase()}/storage/asset`, {
      method: 'POST',
      headers: headers(),
      body: form,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not upload to cloud storage.');
    return data;
  }

  async function uploadCatalogGame({ jarUrl, jarName, thumbUrl, thumbName }) {
    const id = gameIdFromJar(jarName);
    if (!id) throw new Error('Invalid jar file name.');
    const jarRes = await fetch(jarUrl);
    if (!jarRes.ok) throw new Error(`Could not read ${jarName}.`);
    const jarBlob = await jarRes.blob();
    const jarFile = new File([jarBlob], jarName, { type: 'application/java-archive' });

    const out = {
      jar: jarName,
      uploads: [],
    };

    out.uploads.push(await uploadAsset(`games/mobile/${id}.jar`, jarFile));
    out.uploads.push(await uploadAsset(`games/desktop/${id}.jar`, jarFile));

    if (thumbUrl) {
      const thumbRes = await fetch(thumbUrl);
      if (thumbRes.ok) {
        const thumbBlob = await thumbRes.blob();
        const ext = (thumbName || 'cover.webp').split('.').pop() || 'webp';
        const thumbFile = new File([thumbBlob], thumbName || `cover.${ext}`, { type: thumbBlob.type || 'image/webp' });
        out.uploads.push(await uploadAsset(`thumbnails/${id}.${ext}`, thumbFile));
      }
    }

    return out;
  }

  async function approveUpload(id, platform) {
    const res = await fetch(`${apiBase()}/uploads/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      headers: headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ platform: platform || '' }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not approve that game.');
    return data.game;
  }

  async function rejectUpload(id, reason) {
    const res = await fetch(`${apiBase()}/uploads/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      headers: headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not reject that game.');
    return data.game;
  }

  function onThumbError(img, name) {
    if (!img || img.dataset.fallbackApplied) return;
    img.dataset.fallbackApplied = '1';
    img.src = placeholderThumb(name || img.alt || 'Game');
  }

  async function init() {
    await Promise.all([loadConfig(), loadManifest()]);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { init().catch(() => {}); });
  } else {
    init().catch(() => {});
  }

  window.JarcadeStorage = {
    init,
    config: () => config,
    resolveUrl,
    fileUrl,
    gameUrl,
    gameKey,
    thumbnailUrl,
    thumbnailKey,
    placeholderThumb,
    thumbSrc,
    onThumbError,
    hasGame,
    fetchJar,
    signedUrl,
    uploadAvatar,
    stats,
    listFiles,
    deleteFile,
    uploadAsset,
    uploadCatalogGame,
    approveUpload,
    rejectUpload,
    listUploads,
    gameIdFromJar,
    maxUploadBytes() {
      return (Number(config.maxUploadMB) || 15) * 1024 * 1024;
    },
  };
})();
