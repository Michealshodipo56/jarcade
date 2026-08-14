/**
 * JARCADE — client auth module
 * Talks to the Go API and keeps session in localStorage.
 */
(function () {
  'use strict';

  const TOKEN_KEY = 'jarcadeAuthToken';
  const USER_KEY = 'jarcadeUser';
  const LOCAL_FAV_KEY = 'favourites';
  const DEV_TOKEN_PREFIX = 'dev-mock-';

  const PROD_API_URL = 'https://jarcade-backend.onrender.com/api';
  const PROD_SUPABASE_URL = 'https://azcprgisbnudnajkbqvs.supabase.co';

  function detectApiBase() {
    if (window.JARCADE_API_URL) {
      return String(window.JARCADE_API_URL).replace(/\/$/, '');
    }

    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://localhost:8080/api';
    }

    // Deployed site without config.js — use production API
    return PROD_API_URL;
  }

  const API_BASE = detectApiBase();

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
    return user?.display || user?.email?.split('@')[0] || 'Player';
  }

  function initialsFrom(user) {
    const source = displayName(user).replace(/[^a-zA-Z0-9]/g, '');
    return (user?.initials || source.slice(0, 2) || 'JA').toUpperCase();
  }

  function normalizeUser(user) {
    if (!user) return null;
    const display = displayName(user);
    return {
      ...user,
      display,
      initials: initialsFrom({ ...user, display }),
      role: user.role || 'Player',
      bio: typeof user.bio === 'string' ? user.bio : '',
      avatarUrl: user.avatarUrl || '',
      joinedAt: user.joinedAt || user.createdAt || new Date().toISOString(),
    };
  }

  function applyAvatar(el, user) {
    if (!el) return;
    const span = el.querySelector('span');
    const photo = user?.avatarUrl;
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
    return !!getToken() && document.body.getAttribute('data-logged-in') === 'true';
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

  async function api(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    let res;
    try {
      res = await fetch(`${API_BASE}${path}`, { ...options, headers });
    } catch {
      const origin = window.location.origin && window.location.origin !== 'null'
        ? window.location.origin
        : 'your site URL';
      throw new Error(
        `Cannot reach the API (${API_BASE}). Add "${origin}" to CORS_ORIGIN on Render, then redeploy the backend.`
      );
    }

    let data = {};
    try {
      data = await res.json();
    } catch {
      data = {};
    }

    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  function readLocalFavourites() {
    try {
      return JSON.parse(localStorage.getItem(LOCAL_FAV_KEY) || '[]');
    } catch {
      return [];
    }
  }

  function writeLocalFavourites(list) {
    localStorage.setItem(LOCAL_FAV_KEY, JSON.stringify(list));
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
    if (typeof window.syncFavouritesFromServer === 'function') {
      await window.syncFavouritesFromServer();
    }
    return next;
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    applyAuthUI(null);
    if (typeof window.clearFavouritesCache === 'function') {
      window.clearFavouritesCache();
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
    return api('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  async function resetPassword({ token, password, confirmPassword }) {
    return api('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, password, confirmPassword }),
    });
  }

  async function signup({ email, password, confirmPassword, display, username }) {
    const data = await api('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password, confirmPassword }),
    });
    await setSession(data.user, data.token);

    const name = String(display || username || '').trim();
    if (name) {
      try {
        await updateProfile({ display: name });
      } catch {
        /* profile API unavailable until backend is redeployed */
      }
    }

    return getUser();
  }

  async function login({ email, password }) {
    const data = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    await setSession(data.user, data.token);
    return getUser();
  }

  async function updateProfile({ display, bio, avatarUrl }) {
    const body = { display, bio };
    if (avatarUrl !== undefined) body.avatarUrl = avatarUrl;
    const data = await api('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    const token = getToken();
    await setSession(data.user, token);
    return getUser();
  }

  function compressAvatar(file, size = 256) {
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
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      /* clear locally even if API unreachable */
    }
    clearSession();
  }

  function clearLocalAccountData() {
    try {
      const owner = getUser()?.id ? `user-${getUser().id}` : 'guest';
      const uploads = JSON.parse(localStorage.getItem('jarcadeUploadedGames') || '[]');
      if (Array.isArray(uploads)) {
        localStorage.setItem(
          'jarcadeUploadedGames',
          JSON.stringify(uploads.filter((g) => g?.owner && g.owner !== owner))
        );
      }
    } catch {
      /* ignore */
    }
    localStorage.removeItem('jarcadeRecentPlays');
    localStorage.removeItem('favourites');
    localStorage.removeItem('jarcadeNotifications');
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

  async function consumeOAuthRedirect() {
    const params = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(String(window.location.hash || '').replace(/^#/, ''));
    const error = params.get('oauth_error')
      || params.get('error_description')
      || params.get('error')
      || hash.get('error_description')
      || hash.get('error');
    const token = params.get('oauth_token');
    const accessToken = hash.get('access_token');

    if (!error && !token && !accessToken) return;

    const clean = new URL(window.location.href);
    clean.searchParams.delete('oauth_error');
    clean.searchParams.delete('oauth_token');
    clean.searchParams.delete('error');
    clean.searchParams.delete('error_description');
    clean.searchParams.delete('error_code');
    history.replaceState({}, '', clean.pathname + clean.search);

    if (error) {
      notify(String(error).replace(/\+/g, ' '), 'error');
      return;
    }

    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
      try {
        const data = await api('/auth/me');
        await setSession(data.user, token);
      } catch {
        clearSession();
        notify('Could not complete sign-in. Try again.', 'error');
      }
      return;
    }

    try {
      const data = await api('/auth/oauth', {
        method: 'POST',
        body: JSON.stringify({ accessToken }),
      });
      await setSession(data.user, data.token);
    } catch (err) {
      clearSession();
      notify(err.message || 'Could not complete sign-in. Try again.', 'error');
    }
  }

  function oauthStartUrl(provider) {
    const returnTo = `${window.location.origin}${window.location.pathname}`;
    const supabaseUrl = String(window.JARCADE_SUPABASE_URL || PROD_SUPABASE_URL).replace(/\/$/, '');
    const q = new URLSearchParams({ provider, redirect_to: returnTo });
    return `${supabaseUrl}/auth/v1/authorize?${q.toString()}`;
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

    try {
      const data = await api('/auth/me');
      await setSession(data.user, token);
      return getUser();
    } catch {
      clearSession();
      return null;
    }
  }

  async function fetchFavourites() {
    return readLocalFavourites();
  }

  async function addFavourite({ name, img, onclick, playArgs }) {
    const list = readLocalFavourites();
    const idx = list.findIndex((f) => f.name === name);
    const item = { name, img: img || '', onclick: onclick || '' };
    if (Array.isArray(playArgs) && playArgs.length) item.playArgs = playArgs;
    if (idx >= 0) list[idx] = item;
    else list.push(item);
    writeLocalFavourites(list);
  }

  async function removeFavourite(name) {
    writeLocalFavourites(readLocalFavourites().filter((f) => f.name !== name));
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

  function showAuthError(message) {
    notify(message, 'error');
  }

  function showAuthSuccess(message) {
    notify(message, 'success');
  }

  window.JarcadeAuth = {
    API_BASE,
    getToken,
    getUser,
    isLoggedIn,
    signup,
    login,
    updateProfile,
    compressAvatar,
    loginWithGoogle,
    oauthStartUrl,
    logout,
    deleteAccount,
    forgotPassword,
    resetPassword,
    restoreSession,
    applyAuthUI,
    fetchFavourites,
    addFavourite,
    removeFavourite,
    setButtonLoading,
    showAuthError,
    showAuthSuccess,
    whenReady: null,
  };

  // Back-compat alias for login page
  JarcadeAuth.register = JarcadeAuth.signup;

  const authReady = (async () => {
    if (document.readyState === 'loading') {
      await new Promise((resolve) => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
    }
    await restoreSession();
    if (window.location.pathname.endsWith('login.html') && getToken()) {
      window.location.replace('dashboard.html');
    }
  })();

  JarcadeAuth.whenReady = () => authReady;
})();
