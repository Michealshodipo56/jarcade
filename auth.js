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

  function isLoggedIn() {
    return !!getToken() && document.body.getAttribute('data-logged-in') === 'true';
  }

  function applyAuthUI(user) {
    const loggedIn = !!user;
    document.body.setAttribute('data-logged-in', loggedIn ? 'true' : 'false');

    const avatar = document.getElementById('headerAvatar');
    if (avatar) {
      const span = avatar.querySelector('span');
      if (span) span.textContent = user?.initials || 'JA';
      avatar.title = 'Account';
    }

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
    const next = { ...(user || {}) };
    if (!next.joinedAt) {
      next.joinedAt = existing?.joinedAt || new Date().toISOString();
    }
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(next));
    applyAuthUI(next);
    if (typeof window.syncFavouritesFromServer === 'function') {
      await window.syncFavouritesFromServer();
    }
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

  async function signup({ email, password, confirmPassword }) {
    const data = await api('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password, confirmPassword }),
    });
    await setSession(data.user, data.token);
    return data.user;
  }

  async function login({ email, password }) {
    const data = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    await setSession(data.user, data.token);
    return data.user;
  }

  /** Temporary local sign-in until real auth is wired up. */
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

    // Prefer server delete when available; always wipe local session afterward
    if (!isDevSession(token)) {
      try {
        await api('/auth/account', { method: 'DELETE' });
      } catch (err) {
        // If the API route is not deployed yet, still allow local wipe for mock/dev UX
        const msg = String(err?.message || '');
        if (!/404|not found|failed to fetch|network/i.test(msg)) {
          throw err;
        }
      }
    }

    clearLocalAccountData();
    clearSession();
  }

  async function restoreSession() {
    const token = getToken();
    if (!token) {
      applyAuthUI(null);
      return null;
    }

    const cached = getUser();
    if (cached) applyAuthUI(cached);

    // Keep temporary mock sessions without hitting the API
    if (isDevSession(token)) {
      return cached || getUser();
    }

    try {
      const data = await api('/auth/me');
      await setSession(data.user, token);
      return data.user;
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
    mockSignIn,
    loginWithGoogle,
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
