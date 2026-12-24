/**
 * JARCADE — client auth module
 * Talks to the Go API and keeps session in localStorage.
 */
(function () {
  'use strict';

  const TOKEN_KEY = 'jarcadeAuthToken';
  const USER_KEY = 'jarcadeUser';
  const DEV_TOKEN_PREFIX = 'dev-mock-';
  const OAUTH_PASS_PREFIX = 'jarcadeOAuthPass:';
  const OAUTH_INTENT_KEY = 'jarcadeOAuthIntent';

  const PROD_API_URL = 'https://jarcade-fallback.hostless.app/api';
  const PROD_API_FALLBACK_URL = ''; // Retired hosting endpoints must not receive current sessions.
  const PROD_SUPABASE_URL = 'https://azcprgisbnudnajkbqvs.supabase.co';
  const PROD_SUPABASE_KEY = '';
  const MIN_PASSWORD_LENGTH = 6;
  const ACTIVE_API_KEY = 'jarcadeActiveApiBase';
  const NEON_SESSION_KEY = 'jarcadeNeonSession';
  const AUTH_SCRIPT_URL = document.currentScript?.src || new URL('auth.js', document.baseURI).href;
  let neonClientPromise;

  function neonEnabled() {
    return window.JARCADE_USE_NEON_AUTH === true && !!window.JARCADE_NEON_AUTH_URL;
  }

  async function neonClient() {
    if (window.JarcadeNeonAuth) return window.JarcadeNeonAuth;
    if (!neonClientPromise) {
      neonClientPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = new URL('neon-auth-client.js', AUTH_SCRIPT_URL).href;
        script.onload = () => window.JarcadeNeonAuth ? resolve(window.JarcadeNeonAuth) : reject(new Error('Neon Auth did not load.'));
        script.onerror = () => reject(new Error('Neon Auth could not load.'));
        document.head.appendChild(script);
      });
    }
    return neonClientPromise;
  }

  async function exchangeNeonSession(name) {
    const client = await neonClient();
    const result = await apiRequest('/auth/neon', {
      method: 'POST', auth: false, body: JSON.stringify({ token: await client.token() }),
    });
    if (!result.ok || !result.data?.token) throw new Error(errorFromResult(result, 'Could not complete Neon sign-in.'));
    await persistSession(result.data.user, result.data.token, { display: name });
    localStorage.setItem(NEON_SESSION_KEY, '1');
    await syncNeonAvatar(result.data.user).catch(() => {});
    return getUser();
  }

  async function syncNeonAvatar(user) {
    if (localStorage.getItem(NEON_SESSION_KEY) !== '1' || user?.avatarUrl || !user?.email) return;
    const identity = await (await neonClient()).profile();
    if (identity?.email?.toLowerCase() !== user.email.toLowerCase()) return;
    const image = String(identity.image || '').trim();
    if (!image || image.length > 2048) return;
    const url = new URL(image);
    if (url.protocol !== 'https:' || url.username || url.password) return;
    const result = await apiRequest('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ display: user.display || user.displayName || user.name, bio: user.bio || '', avatarUrl: url.href }),
    });
    if (result.ok && result.data?.user) await setSession(result.data.user, getToken());
  }

  async function startNeonSocialSignIn(provider) {
    if (!window.JARCADE_NEON_AUTH_URL) throw new Error('Neon Auth is not configured.');
    if (provider !== 'google' && provider !== 'github') throw new Error('Unsupported sign-in provider.');
    const callback = new URL(window.location.pathname, window.location.origin);
    if (new URLSearchParams(window.location.search).get('redirect') === 'admin') callback.searchParams.set('redirect', 'admin');
    callback.searchParams.set('oauth_return', '1');
    const callbackURL = callback.href;
    return (await neonClient()).signInSocial(provider, callbackURL);
  }

  async function completeNeonSocialSignIn() {
    if (!window.JARCADE_NEON_AUTH_URL) throw new Error('Neon Auth is not configured.');
    return exchangeNeonSession();
  }

  function normalizeApiBase(url) {
    return String(url || '').trim().replace(/\/$/, '');
  }

  /** Primary stays fixed — never overwritten when we temporarily use the fallback. */
  function detectPrimaryApiBase() {
    const fromConfig = normalizeApiBase(window.JARCADE_API_URL);
    // Ignore if config was overwritten mid-session with the fallback URL
    const fallbackCfg = normalizeApiBase(window.JARCADE_API_FALLBACK_URL) || PROD_API_FALLBACK_URL;
    if (fromConfig && fromConfig !== fallbackCfg) {
      return fromConfig;
    }

    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://localhost:8080/api';
    }

    return PROD_API_URL;
  }

  function detectFallbackApiBase(primary) {
    const configured = typeof window.JARCADE_API_FALLBACK_URL === 'string'
      ? normalizeApiBase(window.JARCADE_API_FALLBACK_URL) : PROD_API_FALLBACK_URL;
    if (!configured || configured === primary) return '';
    return configured;
  }

  const API_PRIMARY = detectPrimaryApiBase();
  const API_FALLBACK = detectFallbackApiBase(API_PRIMARY);
  let API_BASE = API_PRIMARY;

  function setActiveApi(base, { persist = true } = {}) {
    const next = normalizeApiBase(base) || API_PRIMARY;
    API_BASE = next;
    // Keep config primary intact; only expose the live base via JarcadeAuth.API_BASE
    try {
      if (persist) localStorage.setItem(ACTIVE_API_KEY, next);
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new CustomEvent('jarcade:api-base-changed', { detail: { apiBase: next } }));
  }

  function restoreRememberedApi() {
    try {
      const remembered = normalizeApiBase(localStorage.getItem(ACTIVE_API_KEY));
      // Only restore fallback from memory — primary is always preferred after health check
      if (API_FALLBACK && remembered === API_FALLBACK) {
        API_BASE = remembered;
      }
    } catch {
      /* ignore */
    }
  }

  restoreRememberedApi();

  async function probeApi(base, timeoutMs = 8000) {
    if (!base) return false;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => controller?.abort?.(), timeoutMs);
    try {
      const res = await fetch(`${base}/health`, {
        method: 'GET',
        signal: controller?.signal,
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Always prefer the primary backend. Use fallback only when primary is down.
   * When primary recovers, switch back automatically.
   */
  async function selectHealthyApi() {
    if (!API_FALLBACK) return API_BASE;
    if (await probeApi(API_PRIMARY, 4000)) {
      if (API_BASE !== API_PRIMARY) {
        console.info('[JarcadeAuth] Primary API is back — switching from fallback');
      }
      setActiveApi(API_PRIMARY);
      return API_BASE;
    }

    if (API_FALLBACK && await probeApi(API_FALLBACK, 4500)) {
      setActiveApi(API_FALLBACK);
      console.warn('[JarcadeAuth] Primary API down — using fallback:', API_FALLBACK);
      return API_BASE;
    }

    // Neither healthy; keep whatever we have (usually primary for retries)
    setActiveApi(API_BASE || API_PRIMARY, { persist: false });
    return API_BASE;
  }

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function getUser() {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY));
    } catch {
      return null;
    }
  }

  function displayName(user) {
    return user?.display
      || user?.displayName
      || user?.display_name
      || user?.email?.split('@')[0]
      || 'Player';
  }

  function initialsFrom(user) {
    const source = displayName(user).replace(/[^a-zA-Z0-9]/g, '');
    return (user?.initials || source.slice(0, 2) || 'JA').toUpperCase();
  }

  function normalizeUser(user) {
    if (!user) return null;
    const display = displayName(user);
    const avatarUrl = user.avatarUrl || user.avatar_url || '';
    const joined = user.joinedAt || user.createdAt || user.created_at || null;
    return {
      ...user,
      id: user.id || user.userId || user.user_id || '',
      email: user.email || '',
      display,
      initials: initialsFrom({ ...user, display }),
      role: user.role || 'Player',
      bio: typeof user.bio === 'string' ? user.bio : '',
      avatarUrl,
      joinedAt: joined || new Date().toISOString(),
      createdAt: joined || user.createdAt || new Date().toISOString(),
    };
  }

  function applyAvatar(el, user) {
    if (!el) return;
    const span = el.querySelector('span');
    const raw = user?.avatarUrl || '';
    const photo = raw && window.JarcadeStorage?.resolveUrl ? window.JarcadeStorage.resolveUrl(raw) : raw;
    if (photo) {
      el.style.backgroundImage = `url("${photo}")`;
      el.classList.add('has-photo');
      if (span) span.hidden = true;
    } else {
      el.style.backgroundImage = '';
      el.classList.remove('has-photo');
      if (span) {
        span.hidden = false;
        span.textContent = initialsFrom(user);
      }
    }
  }

  function isLoggedIn() {
    return !!getToken() && !!getUser();
  }

  function applyAuthUI(user) {
    const loggedIn = !!user;
    document.body.setAttribute('data-logged-in', loggedIn ? 'true' : 'false');

    applyAvatar(document.getElementById('headerAvatar'), user);

    const nameEl = document.getElementById('headerProfileName');
    if (nameEl) nameEl.textContent = displayName(user) || 'Player';

    const roleEl = document.getElementById('headerProfileRole');
    if (roleEl) roleEl.textContent = user?.role || 'Player';

    const profile = document.getElementById('headerProfile');
    if (profile) {
      profile.title = displayName(user) || 'Account';
      profile.setAttribute('aria-label', displayName(user) || 'Account');
    }

    const favBtn = document.getElementById('headerFavBtn');
    if (favBtn) {
      favBtn.setAttribute('aria-hidden', loggedIn ? 'false' : 'true');
    }

    const sidebarLogin = document.querySelector('.sidebar-login-link span');
    if (sidebarLogin) {
      sidebarLogin.textContent = loggedIn ? displayName(user) : 'Login';
    }

    document.dispatchEvent(new CustomEvent('jarcade:auth-changed', { detail: { user, loggedIn } }));
  }

  function notify(message, type) {
    if (typeof window.showNotification === 'function') {
      window.showNotification(message, type);
      return;
    }
    if (type === 'error') alert(message);
  }

  function errorFromResult(result, fallback) {
    const data = result?.data || {};
    return String(data.error || data.message || fallback || `Request failed (${result?.status || 0})`);
  }

  async function api(path, options = {}) {
    const result = await apiRequest(path, options);
    if (!result.ok) {
      throw new Error(errorFromResult(result, `Request failed (${result.status})`));
    }
    return result.data;
  }

  async function apiRequest(path, options = {}, attempt = 0) {
    const headers = new Headers(options.headers || {});
    if (options.body != null && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    const retryable = ['GET', 'HEAD'].includes(String(options.method || 'GET').toUpperCase()) && !options.signal;
    const token = getToken();
    if (token && options.auth !== false) headers.set('Authorization', `Bearer ${token}`);

    let res;
    try {
      const signal = options.signal || (retryable && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(8500) : undefined);
      res = await fetch(`${API_BASE}${path}`, { ...options, headers, signal });
    } catch (err) {
      // Primary (or current) unreachable → try fallback once
      if (retryable && API_FALLBACK && API_BASE !== API_FALLBACK && attempt < 1) {
        setActiveApi(API_FALLBACK);
        console.warn('[JarcadeAuth] Request failed on primary — switching to fallback');
        return apiRequest(path, options, attempt + 1);
      }
      if (retryable && API_FALLBACK && attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
        return apiRequest(path, options, attempt + 1);
      }

      throw new Error('Could not reach the Jarcade server. Check your connection and try again.');
    }

    let data = {};
    try {
      data = await res.json();
    } catch {
      data = {};
    }

    // Gateway / cold-start style failures → try fallback, then retry
    if (res.status >= 502) {
      if (retryable && API_FALLBACK && API_BASE !== API_FALLBACK && attempt < 1) {
        setActiveApi(API_FALLBACK);
        console.warn('[JarcadeAuth] Primary returned', res.status, '— switching to fallback');
        return apiRequest(path, options, attempt + 1);
      }
      if (retryable && API_FALLBACK && attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
        return apiRequest(path, options, attempt + 1);
      }
    }

    return { ok: res.ok, status: res.status, data };
  }

  function decodeBase64Url(value) {
    const normalized = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    return atob(padded);
  }

  function profileFromSupabaseToken(accessToken) {
    const parts = String(accessToken || '').split('.');
    if (parts.length !== 3) {
      throw new Error('Could not read your social sign-in details.');
    }

    let payload;
    try {
      payload = JSON.parse(decodeBase64Url(parts[1]));
    } catch {
      throw new Error('Could not read your social sign-in details.');
    }

    const meta = payload.user_metadata || {};
    const email = String(payload.email || meta.email || '').trim();
    if (!email) {
      throw new Error('Your social account did not share an email address.');
    }

    const name = String(
      meta.full_name
      || meta.name
      || meta.user_name
      || meta.preferred_username
      || email.split('@')[0]
    ).trim();

    const avatarUrl = String(meta.avatar_url || meta.picture || '').trim();

    return { email, name, avatarUrl };
  }

  function oauthPasswordStorageKey(email) {
    return `${OAUTH_PASS_PREFIX}${String(email || '').trim().toLowerCase()}`;
  }

  function rememberOAuthPassword(email, password) {
    if (!email || !password) return;
    localStorage.setItem(oauthPasswordStorageKey(email), password);
  }

  function readOAuthPassword(email) {
    return localStorage.getItem(oauthPasswordStorageKey(email));
  }

  function createOAuthPassword() {
    if (window.crypto?.randomUUID) {
      return `${window.crypto.randomUUID()}${window.crypto.randomUUID()}`;
    }
    return `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
  }

  function mergeSessionProfile(user, profile = {}) {
    if (!user) return user;
    const next = { ...user };
    const display = String(profile.display || profile.name || '').trim();
    if (display) {
      next.display = display;
      next.displayName = display;
    }
    if (profile.avatarUrl) next.avatarUrl = profile.avatarUrl;
    return normalizeUser(next);
  }

  async function persistSession(user, token, profile = {}) {
    const merged = mergeSessionProfile(user, profile);
    await setSession(merged, token);
    return getUser();
  }

  async function setSession(user, token) {
    const existing = getUser();
    const next = normalizeUser({ ...(existing || {}), ...(user || {}) });
    if (!next.joinedAt) {
      next.joinedAt = existing?.joinedAt || new Date().toISOString();
    }
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(next));

    applyAuthUI(next);
    await Promise.allSettled([
      Promise.resolve().then(() => window.syncFavouritesFromServer?.()),
      Promise.resolve().then(() => window.syncRecentPlaysFromServer?.()),
      syncSettingsFromServer(),
      Promise.resolve().then(() => window.JarcadeNotifInbox?.syncFromServer?.()),
    ]);
    return next;
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(NEON_SESSION_KEY);
    applyAuthUI(null);
    if (typeof window.clearFavouritesCache === 'function') {
      window.clearFavouritesCache();
    }
    if (typeof window.JarcadeSocial?.clearFriendsCache === 'function') {
      window.JarcadeSocial.clearFriendsCache();
    }
    if (typeof window.JarcadeNotifInbox?.clearCache === 'function') {
      window.JarcadeNotifInbox.clearCache();
    }
    if (typeof window.clearRecentPlaysCache === 'function') {
      window.clearRecentPlaysCache();
    }
    if (typeof window.JarcadeSettings?.clearCache === 'function') {
      window.JarcadeSettings.clearCache();
    } else {
      clearSettingsCache();
    }
  }

  async function loginWithGoogle(idToken) {
    const data = await api('/auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
    await setSession(data.user, data.token);
    return data.user;
  }

  async function forgotPassword(email) {
    if (neonEnabled()) {
      await (await neonClient()).requestPasswordReset(String(email || '').trim());
      return { neonOtp: true, message: 'Check your email for a password reset code.' };
    }
    await wakeUpApi();
    return api('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: String(email || '').trim() }),
    });
  }

  async function resetStatus(pendingId) {
    return api('/auth/reset-status?pendingId=' + encodeURIComponent(String(pendingId || '')));
  }

  async function resetPassword({ token, password, confirmPassword }) {
    await wakeUpApi();
    return api('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, password, confirmPassword }),
    });
  }

  async function signup({ email, password, confirmPassword, display, username }) {
    await wakeUpApi();
    const name = String(display || username || '').trim();
    if (neonEnabled()) {
      if (password !== confirmPassword) throw new Error('Passwords do not match.');
      await (await neonClient()).signup({ email, password, name: name || email.split('@')[0] });
      return { pendingVerification: true, email };
    }
    const payload = { email, password, confirmPassword };
    if (name) {
      payload.display = name;
      payload.username = name;
    }

    const result = await apiRequest('/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    if (!result.ok) {
      throw new Error(errorFromResult(result, 'Could not create account.'));
    }
    if (!result.data?.token) {
      throw new Error('Could not create account.');
    }

    await persistSession(result.data.user, result.data.token, { display: name });
    return getUser();
  }

  async function login({ email, password }) {
    await wakeUpApi();
    const identifier = String(email || '').trim();
    if (neonEnabled()) {
      if (!identifier.includes('@')) throw new Error('Sign in with your email address.');
      await (await neonClient()).login({ email: identifier, password });
      return exchangeNeonSession();
    }
    const result = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: identifier, login: identifier, password }),
    });
    if (!result.ok) {
      if (result.status === 401) {
        throw new Error('Invalid email or password.');
      }
      if (result.status === 429) {
        throw new Error(errorFromResult(result, 'Too many login attempts. Try again later.'));
      }
      throw new Error(errorFromResult(result, 'Could not sign in.'));
    }
    if (!result.data?.token) {
      throw new Error('Could not sign in.');
    }
    await setSession(result.data.user, result.data.token);
    return getUser();
  }

  async function verifyNeonEmail({ email, otp }) {
    if (!neonEnabled()) throw new Error('Neon Auth is not enabled.');
    await (await neonClient()).verifyEmail({ email, otp });
    return exchangeNeonSession();
  }

  async function resendNeonVerification(email) {
    if (!neonEnabled()) throw new Error('Neon Auth is not enabled.');
    return (await neonClient()).resendVerification(email);
  }

  async function resetNeonPassword({ email, otp, password, confirmPassword }) {
    if (!neonEnabled()) throw new Error('Neon Auth is not enabled.');
    if (password !== confirmPassword) throw new Error('Passwords do not match.');
    return (await neonClient()).resetPasswordWithOtp({ email, otp, password });
  }

  async function updateProfile({ display, bio, avatarUrl }) {
    const body = { display, bio };
    if (avatarUrl !== undefined) body.avatarUrl = avatarUrl;
    const result = await apiRequest('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    if (!result.ok) {
      const msg = result.data?.error || `Request failed (${result.status})`;
      if (result.status === 404) {
        throw new Error('Profile updates are not available yet — the API needs a redeploy with profile support.');
      }
      throw new Error(msg);
    }
    const token = getToken();
    await setSession(result.data.user, token);
    return getUser();
  }

  async function saveProfile({ display, bio, avatarFile, removeAvatar = false }) {
    const token = getToken();
    if (!token) throw new Error('Sign in to save your profile.');

    const payload = {
      display: String(display || '').trim(),
      bio: String(bio || '').trim(),
    };
    if (!payload.display) {
      throw new Error('Enter a display name.');
    }

    if (avatarFile instanceof File) {
      payload.avatarUrl = await compressAvatar(avatarFile, 200);
    } else if (removeAvatar) {
      payload.avatarUrl = '';
    }

    const user = await updateProfile(payload);

    if (avatarFile instanceof File && window.JarcadeStorage?.uploadAvatar) {
      try {
        const result = await window.JarcadeStorage.uploadAvatar(avatarFile);
        if (result?.user) {
          await setSession(result.user, token);
        }
      } catch {
        /* data-url avatar was already saved via PATCH */
      }
    }

    return getUser() || user;
  }

  function compressAvatar(file, size = 200) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        reject(new Error('Choose an image file.'));
        return;
      }
      if (file.size > 8 * 1024 * 1024) {
        reject(new Error('Image must be smaller than 8 MB.'));
        return;
      }
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        URL.revokeObjectURL(objectUrl);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Could not read that image.'));
      };
      img.src = objectUrl;
    });
  }

  /** @deprecated Temporary local sign-in — kept only for old sessions. */
  async function mockSignIn({ email, username, display } = {}) {
    const name = String(username || display || email?.split('@')[0] || 'Player').trim() || 'Player';
    const mail = String(email || `${name.toLowerCase().replace(/\s+/g, '')}@jarcade.local`).trim();
    const initials = name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 2).toUpperCase() || 'JA';
    const existing = getUser();
    const sameAccount = existing?.email && existing.email.toLowerCase() === mail.toLowerCase();
    const user = {
      id: existing?.id || 'dev-user',
      email: mail,
      display: name,
      initials,
      role: 'Player',
      joinedAt: sameAccount && existing?.joinedAt ? existing.joinedAt : new Date().toISOString(),
    };
    await setSession(user, `${DEV_TOKEN_PREFIX}${Date.now()}`);
    return user;
  }

  function isDevSession(token = getToken()) {
    return !!token && String(token).startsWith(DEV_TOKEN_PREFIX);
  }

  async function logout() {
    if (localStorage.getItem(NEON_SESSION_KEY) === '1') {
      try { await (await neonClient()).logout(); } catch (err) { console.warn('Neon sign-out failed:', err); }
    }
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      /* clear locally even if API unreachable */
    }
    clearSession();
  }

  function clearLocalAccountData() {
    const user = getUser();
    const userId = user?.id || '';
    const email = String(user?.email || '').trim().toLowerCase();

    if (email) {
      localStorage.removeItem(oauthPasswordStorageKey(email));
    }

    if (userId) {
      localStorage.removeItem(`jarcadeFriendUploadSeen:${userId}`);
    }

    localStorage.removeItem('jarcadeRecentPlays');
    localStorage.removeItem('jarcadeNotifications');
    localStorage.removeItem('jarcadePendingNotifs');
    localStorage.removeItem('jarcadeSettings');
    localStorage.removeItem('jarcade_all_users');
    localStorage.removeItem('jarcade_admin_users');
    localStorage.removeItem('jarcadeFriends');
    localStorage.removeItem('jarcadeUploadedGames');
    localStorage.removeItem('jarcade_admin_uploads');
    localStorage.removeItem('jarcade_admin_reports');
    localStorage.removeItem('jarcade_admin_activity');
    localStorage.removeItem('jarcade_admin_settings');
    window.JarcadeUI?.clearRememberedLoginEmail?.();
  }

  async function deleteAccount() {
    const token = getToken();
    if (!token) {
      throw new Error('You must be signed in to delete your account.');
    }

    if (!isDevSession(token)) {
      await api('/auth/account', { method: 'DELETE' });
    }

    clearLocalAccountData();
    clearSession();
  }

  async function wakeUpApi() {
    await selectHealthyApi();
    if (await probeApi(API_BASE, 8000)) return true;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const res = await fetch(`${API_BASE}/health`, { method: 'GET' });
        if (res.ok) return true;
      } catch {
        /* retry while Render cold-starts */
      }
      await new Promise((resolve) => setTimeout(resolve, 2000 * (attempt + 1)));
    }
    return false;
  }

  function oauthIntentFrom(value) {
    return String(value || '').trim().toLowerCase() === 'signup' ? 'signup' : 'login';
  }

  function rememberOAuthIntent(intent) {
    try {
      sessionStorage.setItem(OAUTH_INTENT_KEY, oauthIntentFrom(intent));
    } catch {
      /* ignore */
    }
  }

  function consumeOAuthIntent() {
    let stored = '';
    try {
      stored = sessionStorage.getItem(OAUTH_INTENT_KEY) || '';
      sessionStorage.removeItem(OAUTH_INTENT_KEY);
    } catch {
      stored = '';
    }
    const params = new URLSearchParams(window.location.search);
    return oauthIntentFrom(params.get('oauth_intent') || stored || 'login');
  }

  async function completeSocialSignIn(accessToken) {
    const profile = profileFromSupabaseToken(accessToken);
    const intent = consumeOAuthIntent();
    await wakeUpApi();
    const result = await apiRequest('/auth/oauth', {
      method: 'POST',
      body: JSON.stringify({ accessToken, intent }),
    });
    if (result.ok && result.data?.token) {
      return persistSession(result.data.user, result.data.token, profile);
    }
    throw new Error(errorFromResult(result, intent === 'signup'
      ? 'Could not create your account.'
      : 'No JARCADE account for this email. Sign up first.'));
  }

  async function consumeOAuthRedirect() {
    const params = new URLSearchParams(window.location.search);
    // Neon Auth uses its own callback and session cookie, not Supabase tokens.
    if (params.get('oauth_return') === '1') return;
    const hash = new URLSearchParams(String(window.location.hash || '').replace(/^#/, ''));
    const error = params.get('oauth_error')
      || params.get('error_description')
      || params.get('error')
      || hash.get('error_description')
      || hash.get('error');
    const token = params.get('oauth_token');
    const accessToken = hash.get('access_token') || params.get('access_token');
    const authCode = params.get('code') || hash.get('code');
    const intentHint = params.get('oauth_intent');

    if (!error && !token && !accessToken && !authCode) return;

    if (intentHint) rememberOAuthIntent(intentHint);

    const googleBtn = document.querySelector('.social-btn[aria-label="Continue with Google"]');
    const githubBtn = document.querySelector('.social-btn[aria-label="Continue with GitHub"]');
    setButtonLoading(googleBtn, true, 'Signing you in…');
    setButtonLoading(githubBtn, true, 'Signing you in…');
    notify('Finishing Google / GitHub sign-in…', 'info');

    const clean = new URL(window.location.href);
    ['oauth_error', 'oauth_token', 'oauth_intent', 'error', 'error_description', 'error_code', 'code', 'access_token'].forEach((key) => {
      clean.searchParams.delete(key);
    });
    history.replaceState({}, '', clean.pathname + clean.search);

    const fail = (message) => {
      clearSession();
      setButtonLoading(googleBtn, false);
      setButtonLoading(githubBtn, false);
      notify(message, 'error');
    };

    if (error) {
      fail(String(error).replace(/\+/g, ' '));
      return;
    }

    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
      try {
        const data = await api('/auth/me');
        await setSession(data.user, token);
        redirectAfterAuth('Welcome back!');
      } catch {
        fail('Could not complete sign-in. Try again.');
      }
      return;
    }

    if (!accessToken && authCode) {
      try {
        const supabaseUrl = String(window.JARCADE_SUPABASE_URL || PROD_SUPABASE_URL).replace(/\/$/, '');
        const apiKey = window.JARCADE_SUPABASE_ANON_KEY || PROD_SUPABASE_KEY;
        const res = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=pkce`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'apikey': apiKey },
          body: JSON.stringify({ auth_code: authCode }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.access_token) {
            await completeSocialSignIn(data.access_token);
            redirectAfterAuth('Welcome back!');
            return;
          }
        }
      } catch {
        /* continue to error message */
      }
      fail('Google sent a login code this page could not finish. In Supabase → Authentication, add this site under Redirect URLs, then try Google again.');
      return;
    }

    try {
      await completeSocialSignIn(accessToken);
      redirectAfterAuth('Welcome back!');
    } catch (err) {
      fail(err.message || 'Could not complete sign-in. Try again.');
    }
  }

  function isLoginPage() {
    const path = String(window.location.pathname || '').toLowerCase();
    return path.endsWith('/login.html')
      || path.endsWith('/login')
      || path === '/login';
  }

  function redirectAfterAuth(message) {
    if (!isLoginPage() || !getToken()) return;

    if (message) notify(message, 'success');

    const destination = new URLSearchParams(window.location.search).get('redirect') === 'admin'
      ? 'admin/' : 'dashboard.html';
    const go = () => {
      if (window.JarcadeUI?.navigateWithLoader) {
        window.JarcadeUI.navigateWithLoader(destination, 'Welcome back…');
        return;
      }
      window.location.replace(destination);
    };

    window.setTimeout(go, message ? 350 : 0);
  }

  function oauthStartUrl(provider, intent) {
    const resolved = oauthIntentFrom(intent);
    rememberOAuthIntent(resolved);
    const returnTo = `${window.location.origin}${window.location.pathname}`;
    const supabaseUrl = String(window.JARCADE_SUPABASE_URL || PROD_SUPABASE_URL).replace(/\/$/, '');
    const q = new URLSearchParams({
      provider,
      redirect_to: returnTo,
      scopes: 'email profile',
    });
    return `${supabaseUrl}/auth/v1/authorize?${q.toString()}`;
  }

  async function refreshUser() {
    const token = getToken();
    if (!token) {
      applyAuthUI(null);
      return null;
    }
    if (isDevSession(token)) {
      clearSession();
      return null;
    }
    try {
      const result = await apiRequest('/auth/me');
      if (getToken() !== token) return getUser();
      if (result.status === 401) {
        clearSession();
        return null;
      }
      if (!result.ok) {
        const cached = getUser();
        if (cached) {
          applyAuthUI(cached);
          return cached;
        }
        return null;
      }
      await setSession(result.data.user, token);
      await syncNeonAvatar(result.data.user).catch(() => {});
      return getUser();
    } catch {
      const cached = getUser();
      if (cached) {
        applyAuthUI(cached);
        return cached;
      }
      return null;
    }
  }

  async function restoreSession() {
    await consumeOAuthRedirect();

    const token = getToken();
    if (!token) {
      applyAuthUI(null);
      return null;
    }

    const cached = getUser();
    if (cached) applyAuthUI(cached);

    if (isDevSession(token)) {
      clearSession();
      return null;
    }

    return refreshUser();
  }

  async function fetchFavourites() {
    const data = await api('/favourites');
    return Array.isArray(data.games) ? data.games : [];
  }

  async function addFavourite({ gameId, name, img, onclick, playArgs }) {
    const id = String(gameId || '').trim();
    if (!id) throw new Error('Game id is required.');
    await api(`/favourites/${encodeURIComponent(id)}`, {
      method: 'POST',
      body: JSON.stringify({
        name: name || '',
        img: img || '',
        onclick: onclick || '',
        playArgs: Array.isArray(playArgs) ? playArgs : [],
      }),
    });
    return true;
  }

  async function removeFavourite(gameId) {
    const id = String(gameId || '').trim();
    if (!id) throw new Error('Game id is required.');
    await api(`/favourites/${encodeURIComponent(id)}`, { method: 'DELETE' });
    return false;
  }

  async function favouriteStatus(gameId) {
    const id = String(gameId || '').trim();
    if (!id) return false;
    const data = await api(`/favourites/${encodeURIComponent(id)}/status`);
    return !!data.favourited;
  }

  async function fetchRecentPlays() {
    const data = await api('/recent-plays');
    return Array.isArray(data.games) ? data.games : [];
  }

  async function addRecentPlay(entry) {
    await api('/recent-plays', {
      method: 'POST',
      body: JSON.stringify({
        gameId: entry?.gameId || entry?.name || '',
        name: entry?.name || '',
        img: entry?.img || '',
        jar: entry?.jar || '',
        className: entry?.className || '',
        canvasSize: entry?.canvasSize || '',
        play: entry?.play || '',
      }),
    });
    return true;
  }

  async function clearRecentPlays() {
    await api('/recent-plays', { method: 'DELETE' });
    return true;
  }

  const SETTINGS_DEFAULTS = {
    sound: true,
    gamepad: true,
    autoResize: true,
    particles: true,
    reduceMotion: false,
    activityAlerts: true,
    privateUploads: false,
    privatePlayHistory: false,
  };

  let settingsCache = { ...SETTINGS_DEFAULTS };

  async function fetchSettings() {
    const data = await api('/settings');
    return data.settings || {};
  }

  async function saveSettings(settings) {
    const data = await api('/settings', {
      method: 'PUT',
      body: JSON.stringify(settings || {}),
    });
    const next = data.settings || settings || {};
    settingsCache = { ...SETTINGS_DEFAULTS, ...next };
    return settingsCache;
  }

  function getClientSettings() {
    return { ...SETTINGS_DEFAULTS, ...settingsCache };
  }

  function clearSettingsCache() {
    settingsCache = { ...SETTINGS_DEFAULTS };
  }

  async function syncSettingsFromServer() {
    if (!getToken() || !getUser()?.id) {
      clearSettingsCache();
      return getClientSettings();
    }
    const token = getToken();
    try {
      const remote = await fetchSettings();
      if (getToken() !== token) return getClientSettings();
      settingsCache = { ...SETTINGS_DEFAULTS, ...(remote || {}) };
    } catch {
      /* keep defaults */
    }
    try {
      document.body.classList.toggle('reduce-motion', !!settingsCache.reduceMotion);
      document.body.classList.toggle('arc-ambient', !!settingsCache.particles);
    } catch {
      /* ignore */
    }
    return getClientSettings();
  }

  function setButtonLoading(btn, loading, label) {
    if (!btn) return;
    if (loading) {
      if (!btn.dataset.originalHtml) btn.dataset.originalHtml = btn.innerHTML;
      btn.disabled = true;
      btn.classList.add('is-loading');
      const content = btn.querySelector('.btn-content span:last-child');
      if (content) {
        content.textContent = label || 'Loading…';
      } else {
        btn.textContent = label || 'Loading…';
      }
    } else {
      btn.disabled = false;
      btn.classList.remove('is-loading');
      if (btn.dataset.originalHtml) {
        btn.innerHTML = btn.dataset.originalHtml;
        delete btn.dataset.originalHtml;
      }
    }
  }

  function showAuthBanner(message, type) {
    const banner = document.getElementById('authBanner');
    if (!banner) return;
    const text = String(message || '').trim();
    banner.hidden = !text;
    banner.textContent = text;
    banner.classList.remove('is-error', 'is-success');
    if (text) banner.classList.add(type === 'success' ? 'is-success' : 'is-error');
  }

  function showAuthError(message) {
    showAuthBanner(message, 'error');
    notify(message, 'error');
  }

  function showAuthSuccess(message) {
    showAuthBanner(message, 'success');
    notify(message, 'success');
  }

  function clearAuthBanner() {
    showAuthBanner('');
  }

  window.JarcadeAuth = {
    get API_BASE() {
      return API_BASE;
    },
    get API_PRIMARY() {
      return API_PRIMARY;
    },
    get API_FALLBACK() {
      return API_FALLBACK;
    },
    selectHealthyApi,
    getToken,
    getUser,
    isLoggedIn,
    signup,
    login,
    verifyNeonEmail,
    resendNeonVerification,
    resetNeonPassword,
    updateProfile,
    saveProfile,
    compressAvatar,
    loginWithGoogle,
    startNeonSocialSignIn,
    completeNeonSocialSignIn,
    oauthStartUrl,
    redirectAfterAuth,
    logout,
    deleteAccount,
    forgotPassword,
    resetStatus,
    resetPassword,
    restoreSession,
    refreshUser,
    applyAuthUI,
    fetchFavourites,
    addFavourite,
    removeFavourite,
    favouriteStatus,
    fetchRecentPlays,
    addRecentPlay,
    clearRecentPlays,
    fetchSettings,
    saveSettings,
    syncSettingsFromServer,
    getClientSettings,
    clearSettingsCache,
    setButtonLoading,
    showAuthError,
    showAuthSuccess,
    clearAuthBanner,
    MIN_PASSWORD_LENGTH,
    api,
    apiRequest,
    whenReady: null,
  };

  // Back-compat alias for login page
  JarcadeAuth.register = JarcadeAuth.signup;

  window.JarcadeSettings = {
    get: getClientSettings,
    syncFromServer: syncSettingsFromServer,
    clearCache: clearSettingsCache,
    defaults: { ...SETTINGS_DEFAULTS },
  };

  const authReady = (async () => {
    if (document.readyState === 'loading') {
      await new Promise((resolve) => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
    }
    // The cached account can render straight away; /auth/me still verifies it.
    await restoreSession();
    redirectAfterAuth();
  })();

  JarcadeAuth.whenReady = () => authReady;
})();
