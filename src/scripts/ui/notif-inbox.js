/**
 * JARCADE — activity notifications (bell badge + inbox page)
 * Backed by GET/POST/DELETE /api/notifications (in-memory cache, no localStorage).
 */
(function (global) {
  'use strict';

  /** @type {Record<string, { category: string, icon: string, system?: boolean }>} */
  const TYPE_META = {
    welcome: { category: 'system', icon: 'fa-hand-sparkles', system: true },
    game_upload: { category: 'games', icon: 'fa-gamepad', system: false },
    upload_published: { category: 'games', icon: 'fa-circle-check', system: true },
    upload_rejected: { category: 'games', icon: 'fa-circle-xmark', system: true },
    report_dismissed: { category: 'games', icon: 'fa-flag', system: true },
    report_resolved: { category: 'games', icon: 'fa-circle-check', system: true },
    friend: { category: 'social', icon: 'fa-user-plus', system: false },
  };

  let itemsCache = [];
  let syncPromise = null;

  function isLoggedIn() {
    return !!(window.JarcadeAuth?.getToken?.() && window.JarcadeAuth?.getUser?.()?.id);
  }

  function api(path, options) {
    if (typeof window.JarcadeAuth?.api === 'function') {
      return window.JarcadeAuth.api(path, options);
    }
    throw new Error('Auth API unavailable');
  }

  function mapServerNotification(n) {
    const type = n.type || 'game_upload';
    const actorName = n.actorName || n.actor_name || '';
    return {
      id: n.id,
      type,
      pinned: type === 'welcome',
      read: !!n.read,
      createdAt: n.createdAt || n.created_at || new Date().toISOString(),
      actor: actorName
        ? { name: actorName, initials: String(actorName).replace(/[^a-zA-Z0-9]/g, '').slice(0, 2).toUpperCase() || 'JA' }
        : null,
      game: (n.gameId || n.game_id)
        ? { id: n.gameId || n.game_id, name: n.gameName || n.game_name || 'a game', thumb: '' }
        : null,
      href: n.href || (type === 'welcome' ? 'games.html' : 'games.html'),
      textParts: null,
    };
  }

  function clearCache() {
    itemsCache = [];
    syncPromise = null;
  }

  async function syncFromServer() {
    if (!isLoggedIn()) {
      clearCache();
      syncBadge();
      return [];
    }
    if (syncPromise) return syncPromise;

    syncPromise = (async () => {
      try {
        const data = await api('/notifications');
        const list = Array.isArray(data.notifications) ? data.notifications : [];
        itemsCache = list.map(mapServerNotification);
        syncBadge();
        return itemsCache.slice();
      } catch {
        itemsCache = [];
        syncBadge();
        return [];
      } finally {
        syncPromise = null;
      }
    })();

    return syncPromise;
  }

  function getItems() {
    return itemsCache.slice();
  }

  function hasUnread() {
    const alertsOn = window.JarcadeSettings?.get?.()?.activityAlerts !== false;
    if (!alertsOn) return false;
    return itemsCache.some((n) => !n.read);
  }

  function stampRead(n) {
    if (n.read && n.readAt) return n;
    return { ...n, read: true, readAt: n.readAt || new Date().toISOString() };
  }

  async function markAllRead() {
    if (isLoggedIn()) await api('/notifications/read', { method: 'POST', body: '{}' });
    itemsCache = itemsCache.map(stampRead);
    syncBadge();
    return itemsCache.slice();
  }

  function markRead(id) {
    itemsCache = itemsCache.map((n) => (n.id === id ? stampRead(n) : n));
    syncBadge();
    return itemsCache.slice();
  }

  function addItem(item) {
    if (!item || !item.id) return getItems();
    if (itemsCache.some((n) => n.id === item.id)) return getItems();
    itemsCache = [{
      pinned: false,
      read: false,
      createdAt: new Date().toISOString(),
      actor: null,
      game: null,
      href: 'games.html',
      textParts: null,
      ...item,
    }, ...itemsCache];
    syncBadge();
    return itemsCache.slice();
  }

  async function clearAll() {
    itemsCache = [];
    syncBadge();
    if (!isLoggedIn()) return [];
    try {
      await api('/notifications', { method: 'DELETE' });
    } catch {
      /* ignore */
    }
    return [];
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

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function buildMessage(n, viewerName) {
    if (n.type === 'welcome') {
      const who = viewerName || 'Player';
      return {
        html:
          'Welcome to <strong>JARCADE</strong>, <strong>' +
          escapeHtml(who) +
          '</strong>! Start by browsing games or uploading your first .jar file.',
        plain:
          'Welcome to JARCADE, ' +
          who +
          '! Start by browsing games or uploading your first .jar file.'
      };
    }
    if (n.type === 'upload_published' || n.type === 'upload_rejected') {
      const game = n.game?.name || 'Your submission';
      const published = n.type === 'upload_published';
      const message = published ? `Published on Jarcade: ${game}` : `Submission rejected: ${game}`;
      return { html: escapeHtml(message), plain: message };
    }
    if (n.type === 'report_dismissed' || n.type === 'report_resolved') {
      const game = n.game?.name || 'the game';
      const message = n.type === 'report_resolved'
        ? `We fixed the reported issue with ${game} and returned it to Jarcade. Thanks for your report.`
        : `We tested ${game} and couldn’t reproduce the issue. It’s available to play. Thanks for your report.`;
      return { html: escapeHtml(message), plain: message };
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

  const inboxApi = {
    TYPE_META,
    getItems,
    addItem,
    markAllRead,
    markRead,
    clearAll,
    hasUnread,
    getTypeMeta,
    formatRelativeTime,
    dayBucket,
    buildMessage,
    syncBadge,
    syncFromServer,
    clearCache,
    escapeHtml,
    ensureSeeded: syncFromServer,
    refreshBadge: syncBadge,
  };

  global.JarcadeNotifInbox = inboxApi;

  function bootBadge() {
    const run = () => {
      syncFromServer().catch(() => {});
    };
    if (window.JarcadeAuth?.whenReady) {
      window.JarcadeAuth.whenReady().then(run).catch(run);
    } else {
      run();
    }
    document.addEventListener('jarcade:auth-changed', run);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootBadge);
  } else {
    bootBadge();
  }
})(window);
