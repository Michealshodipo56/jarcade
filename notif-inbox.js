/**
 * JARCADE — activity notifications store (bell badge + inbox page)
 * Extensible via type registry; persisted in localStorage.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'jarcadeNotifications';
  const READ_TTL_MS = 7 * 24 * 60 * 60 * 1000;

  /** @type {Record<string, { category: string, icon: string, system?: boolean }>} */
  const TYPE_META = {
    welcome: { category: 'system', icon: 'fa-hand-sparkles', system: true },
    game_upload: { category: 'games', icon: 'fa-gamepad', system: false },
    friend: { category: 'social', icon: 'fa-user-plus', system: false },
  };

  function hoursAgo(h) {
    return new Date(Date.now() - h * 3600 * 1000).toISOString();
  }

  function daysAgo(d) {
    return new Date(Date.now() - d * 86400000).toISOString();
  }

  function defaultSeed(displayName) {
    const name = displayName || 'Player';
    return [
      {
        id: 'welcome-1',
        type: 'welcome',
        pinned: true,
        read: false,
        createdAt: hoursAgo(1),
        actor: null,
        textParts: null,
        href: 'games.html',
        game: null
      },
      {
        id: 'upload-1',
        type: 'game_upload',
        pinned: false,
        read: false,
        createdAt: hoursAgo(3),
        actor: { name: 'NeonPulse', initials: 'NP' },
        game: {
          id: 'asphalt',
          name: 'Asphalt 4',
          thumb: 'images/game5.jpg'
        },
        href: 'games.html',
        textParts: null
      },
      {
        id: 'upload-2',
        type: 'game_upload',
        pinned: false,
        read: false,
        createdAt: new Date(Date.now() - 26 * 3600 * 1000).toISOString(),
        actor: { name: 'JarKnight', initials: 'JK' },
        game: {
          id: 'doom-rpg',
          name: 'Doom RPG',
          thumb: 'images/game2.png'
        },
        href: 'games.html',
        textParts: null
      },
      {
        id: 'upload-3',
        type: 'game_upload',
        pinned: false,
        read: true,
        readAt: daysAgo(4),
        createdAt: daysAgo(4),
        actor: { name: 'PixelForge', initials: 'PF' },
        game: {
          id: 'sonic',
          name: 'Sonic Jump',
          thumb: 'images/game7.jpg'
        },
        href: 'games.html',
        textParts: null
      }
    ];
  }

  function readTimestamp(n) {
    if (n.readAt) return new Date(n.readAt).getTime();
    if (n.read && n.createdAt) return new Date(n.createdAt).getTime();
    return 0;
  }

  function isExpiredRead(n) {
    if (!n.read) return false;
    const t = readTimestamp(n);
    if (!t) return false;
    return Date.now() - t >= READ_TTL_MS;
  }

  function pruneExpired(items) {
    return items.filter((n) => !isExpiredRead(n));
  }

  function loadRaw() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function save(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function ensureSeeded() {
    let state = loadRaw();
    if (state && state.version === 2 && Array.isArray(state.items)) {
      const pruned = pruneExpired(state.items);
      if (pruned.length !== state.items.length) {
        state.items = pruned;
        save(state);
      }
      if (state.items.length) return state;
    }
    let display = 'Player';
    try {
      const u = JSON.parse(localStorage.getItem('jarcadeUser') || 'null');
      if (u && u.display) display = u.display;
    } catch { /* ignore */ }
    // Only seed demo data on first visit (no prior store)
    if (!state) {
      state = { version: 2, items: defaultSeed(display) };
      save(state);
      return state;
    }
    state.version = 2;
    state.items = pruneExpired(state.items || []);
    save(state);
    return state;
  }

  function getItems() {
    return ensureSeeded().items.slice();
  }

  function updateItems(mutator) {
    const state = ensureSeeded();
    state.items = pruneExpired(mutator(state.items.slice()));
    save(state);
    syncBadge();
    return state.items;
  }

  function hasUnread() {
    return getItems().some((n) => !n.read);
  }

  function stampRead(n) {
    if (n.read && n.readAt) return n;
    return { ...n, read: true, readAt: n.readAt || new Date().toISOString() };
  }

  function markAllRead() {
    return updateItems((items) => items.map(stampRead));
  }

  function markRead(id) {
    return updateItems((items) =>
      items.map((n) => (n.id === id ? stampRead(n) : n))
    );
  }

  function addItem(item) {
    if (!item || !item.id) return getItems();
    return updateItems((items) => {
      if (items.some((n) => n.id === item.id)) return items;
      return [{
        pinned: false,
        read: false,
        createdAt: new Date().toISOString(),
        actor: null,
        game: null,
        href: 'games.html',
        textParts: null,
        ...item,
      }, ...items];
    });
  }

  function getTypeMeta(type) {
    return TYPE_META[type] || { category: 'system', icon: 'fa-bell', system: true };
  }

  function formatRelativeTime(iso) {
    const then = new Date(iso).getTime();
    const now = Date.now();
    const diffMs = Math.max(0, now - then);
    const mins = Math.floor(diffMs / 60000);
    const hours = Math.floor(diffMs / 3600000);
    const days = Math.floor(diffMs / 86400000);

    if (mins < 1) return 'Just now';
    if (mins < 60) return mins === 1 ? '1 minute ago' : mins + ' minutes ago';
    if (hours < 24) return hours === 1 ? '1 hour ago' : hours + ' hours ago';
    if (days === 1) return 'Yesterday';
    if (days < 7) return days + ' days ago';
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric'
    });
  }

  function dayBucket(iso) {
    const d = new Date(iso);
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startYday = startToday - 86400000;
    const t = d.getTime();
    if (t >= startToday) return 'today';
    if (t >= startYday) return 'yesterday';
    return 'earlier';
  }

  function buildMessage(n, viewerName) {
    if (n.type === 'welcome') {
      const who = viewerName || 'Player';
      return {
        html:
          'Welcome to jarcade, <strong>' +
          escapeHtml(who) +
          '</strong>! Start by browsing games or uploading your first .jar file.',
        plain:
          'Welcome to jarcade, ' +
          who +
          '! Start by browsing games or uploading your first .jar file.'
      };
    }
    if (n.type === 'game_upload') {
      const user = (n.actor && n.actor.name) || 'Someone';
      const game = (n.game && n.game.name) || 'a game';
      return {
        html:
          '<strong>' +
          escapeHtml(user) +
          '</strong> uploaded a new game: <strong>' +
          escapeHtml(game) +
          '</strong>',
        plain: user + ' uploaded a new game: ' + game
      };
    }
    return { html: escapeHtml(n.message || 'Notification'), plain: n.message || 'Notification' };
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function syncBadge() {
    const unread = hasUnread();
    document.querySelectorAll('.header-notif-btn').forEach((btn) => {
      btn.classList.toggle('has-unread', unread);
      const badge = btn.querySelector('.notif-badge');
      if (badge) {
        badge.hidden = !unread;
        badge.setAttribute('aria-hidden', unread ? 'false' : 'true');
      }
    });
  }

  const api = {
    TYPE_META,
    getItems,
    addItem,
    markAllRead,
    markRead,
    hasUnread,
    getTypeMeta,
    formatRelativeTime,
    dayBucket,
    buildMessage,
    syncBadge,
    ensureSeeded,
    escapeHtml
  };

  global.JarcadeNotifInbox = api;

  function bootBadge() {
    ensureSeeded();
    syncBadge();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootBadge);
  } else {
    bootBadge();
  }
})(window);
