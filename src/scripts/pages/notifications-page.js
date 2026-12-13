(function () {
  'use strict';

  var filter = 'all';
  var snapshot = null;

  function viewerName() {
    try {
      var u = window.JarcadeAuth && window.JarcadeAuth.getUser
        ? window.JarcadeAuth.getUser()
        : JSON.parse(localStorage.getItem('jarcadeUser') || 'null');
      if (u && (u.display || u.displayName)) return u.display || u.displayName;
    } catch (e) { /* ignore */ }
    return 'Player';
  }

  function isSignedIn() {
    return !!(window.JarcadeAuth && window.JarcadeAuth.getToken && window.JarcadeAuth.getToken());
  }

  function inbox() {
    return window.JarcadeNotifInbox;
  }

  function matchesFilter(n, f) {
    if (f === 'all') return true;
    var meta = inbox().getTypeMeta(n.type);
    return meta.category === f;
  }

  function sortNotifications(items) {
    return items.slice().sort(function (a, b) {
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
  }

  function renderRow(n) {
    var api = inbox();
    var meta = api.getTypeMeta(n.type);
    var msg = api.buildMessage(n, viewerName());
    var classes = ['notif-row'];
    if (!n.read) classes.push('is-unread');
    if (n.pinned) classes.push('is-pinned');
    classes.push('notif-type-' + n.type);

    var avatarHtml;
    if (meta.system) {
      avatarHtml =
        '<div class="notif-avatar is-system" aria-hidden="true">' +
        '<img src="images/icon.webp" alt="jarcade">' +
        '</div>';
    } else {
      var initials = (n.actor && n.actor.initials) || '?';
      avatarHtml =
        '<div class="notif-avatar" aria-hidden="true"><span>' +
        api.escapeHtml(initials) +
        '</span></div>';
    }

    var thumbHtml = '';
    if (n.game && n.game.thumb) {
      thumbHtml =
        '<div class="notif-thumb" aria-hidden="true">' +
        '<img src="' +
        api.escapeHtml(n.game.thumb) +
        '" alt="">' +
        '</div>';
    }

    return (
      '<button type="button" class="' +
      api.escapeHtml(classes.join(' ')) +
      '" data-id="' +
      api.escapeHtml(n.id) +
      '" data-href="' +
      api.escapeHtml(n.href || '') +
      '">' +
      avatarHtml +
      '<div class="notif-body">' +
      '<p class="notif-text">' +
      msg.html +
      '</p>' +
      '<div class="notif-meta">' +
      '<i class="fa-solid ' +
      meta.icon +
      ' notif-type-icon" aria-hidden="true"></i>' +
      '<span>' +
      api.escapeHtml(api.formatRelativeTime(n.createdAt)) +
      '</span>' +
      '</div>' +
      '</div>' +
      thumbHtml +
      '</button>'
    );
  }

  function render() {
    var api = inbox();
    if (!api) return;

    var source = snapshot || api.getItems();
    var filtered = sortNotifications(source.filter(function (n) {
      return matchesFilter(n, filter);
    }));

    var groupsEl = document.getElementById('notifGroups');
    var emptyEl = document.getElementById('notifEmpty');
    var feedEl = document.getElementById('notifFeed');
    var markBtn = document.getElementById('notifMarkAll');

    var buckets = { today: [], yesterday: [], earlier: [] };
    filtered.forEach(function (n) {
      if (n.pinned) {
        buckets.today.push(n);
        return;
      }
      buckets[api.dayBucket(n.createdAt)].push(n);
    });

    // Avoid duplicating pinned into wrong visual group if dayBucket isn't today
    // Pinned already forced into today above; remove from other buckets if somehow present
    ['yesterday', 'earlier'].forEach(function (key) {
      buckets[key] = buckets[key].filter(function (n) { return !n.pinned; });
    });

    var labels = {
      today: 'Today',
      yesterday: 'Yesterday',
      earlier: 'Earlier'
    };

    var html = '';
    ['today', 'yesterday', 'earlier'].forEach(function (key) {
      var list = buckets[key];
      if (!list.length) return;
      html +=
        '<section class="notif-group" aria-label="' +
        labels[key] +
        '">' +
        '<h2 class="notif-group-label">' +
        labels[key] +
        '</h2>' +
        '<div class="notif-list">' +
        list.map(renderRow).join('') +
        '</div>' +
        '</section>';
    });

    groupsEl.innerHTML = html;
    var isEmpty = filtered.length === 0;
    feedEl.setAttribute('data-empty', isEmpty ? 'true' : 'false');
    emptyEl.classList.toggle('is-visible', isEmpty);
    var emptyText = document.getElementById('notifEmptyText');
    if (emptyText) {
      emptyText.textContent = isSignedIn()
        ? 'No notifications yet — follow some players to see their uploads here'
        : 'Sign in to see your notifications and welcome message';
    }

    var visualSource = snapshot || api.getItems();
    markBtn.disabled = !visualSource.some(function (n) { return !n.read; });
  }

  function wire() {
    document.querySelectorAll('.notif-filter').forEach(function (btn) {
      btn.addEventListener('click', function () {
        filter = btn.getAttribute('data-filter') || 'all';
        document.querySelectorAll('.notif-filter').forEach(function (b) {
          var on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        render();
      });
    });

    document.getElementById('notifMarkAll').addEventListener('click', async function (event) {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        snapshot = await inbox().markAllRead();
        render();
      } catch {
        button.disabled = false;
        window.showNotification?.('Could not mark notifications as read. Try again.', 'error');
      }
    });

    document.getElementById('notifGroups').addEventListener('click', function (e) {
      var row = e.target.closest('.notif-row');
      if (!row) return;
      var id = row.getAttribute('data-id');
      var href = new URL(row.getAttribute('data-href') || 'dashboard.html', location.href);
      if (href.origin !== location.origin) href = new URL('dashboard.html', location.href);
      inbox().markRead(id);
      if (snapshot) {
        snapshot = snapshot.map(function (n) {
          return n.id === id ? Object.assign({}, n, { read: true }) : n;
        });
      }
      if (window.JarcadeUI && typeof window.JarcadeUI.navigateWithLoader === 'function') {
        window.JarcadeUI.navigateWithLoader(href, 'Loading…');
      } else {
        window.location.href = href;
      }
    });
  }

  function boot() {
    var api = inbox();
    if (!api) {
      setTimeout(boot, 30);
      return;
    }

    function finish(items) {
      snapshot = (items || api.getItems()).slice();
      wire();
      render();
    }

    var ready = window.JarcadeAuth && window.JarcadeAuth.whenReady
      ? window.JarcadeAuth.whenReady()
      : Promise.resolve();

    ready.then(function () {
      if (typeof api.syncFromServer === 'function') {
        return api.syncFromServer();
      }
      return api.getItems();
    }).then(finish).catch(function () {
      finish([]);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
