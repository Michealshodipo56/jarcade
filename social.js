/**
 * JARCADE — uploader profiles, friends, and game reports
 */
(function (global) {
  'use strict';

  const OFFICIAL_ID = 'jarcade';
  const FRIENDS_KEY = 'jarcadeFriends';
  const REPORTS_KEY = 'jarcade_admin_reports';
  const SEEN_UPLOADS_KEY = 'jarcadeFriendUploadSeen';
  const PENDING_NOTIFS_KEY = 'jarcadePendingNotifs';

  const REPORT_REASONS = [
    { id: 'wrong_orientation', label: 'Wrong orientation', category: 'Wrong orientation' },
    { id: 'not_showing', label: 'Not showing anything', category: 'Not showing anything' },
    { id: 'not_touching', label: 'Not touching', category: 'Not touching' },
    { id: 'crashes', label: 'Crashes the site', category: 'Crashes the site' },
    { id: 'other', label: 'Other', category: 'Other' },
  ];

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function apiBase() {
    return (window.JarcadeAuth?.API_BASE || window.JARCADE_API_URL || '').replace(/\/$/, '');
  }

  function currentUser() {
    return window.JarcadeAuth?.getUser?.() || null;
  }

  function currentUserId() {
    return currentUser()?.id || '';
  }

  function isLoggedIn() {
    return !!(window.JarcadeAuth?.getToken?.() && currentUserId());
  }

  function notify(message, type) {
    if (typeof window.showNotification === 'function') {
      window.showNotification(message, type);
      return;
    }
    window.JarcadeAuth?.showAuthError?.(message);
  }

  async function api(path, options = {}) {
    if (typeof window.JarcadeAuth?.api === 'function') {
      return window.JarcadeAuth.api(path, options);
    }
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    const token = window.JarcadeAuth?.getToken?.();
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${apiBase()}${path}`, { ...options, headers });
    let data = {};
    try { data = await res.json(); } catch { /* ignore */ }
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  function readFriendsStore() {
    try {
      const raw = JSON.parse(localStorage.getItem(FRIENDS_KEY) || '{}');
      return raw && typeof raw === 'object' ? raw : {};
    } catch {
      return {};
    }
  }

  function writeFriendsStore(store) {
    localStorage.setItem(FRIENDS_KEY, JSON.stringify(store));
  }

  function localFriends() {
    const id = currentUserId();
    if (!id) return [];
    const store = readFriendsStore();
    return Array.isArray(store[id]) ? store[id] : [];
  }

  function setLocalFriends(list) {
    const id = currentUserId();
    if (!id) return;
    const store = readFriendsStore();
    store[id] = list;
    writeFriendsStore(store);
  }

  function uploaderIdFrom(game) {
    if (!game) return OFFICIAL_ID;
    if (game.userId) return String(game.userId);
    if (game.user_id) return String(game.user_id);
    const owner = String(game.owner || '');
    if (owner.startsWith('user-')) return owner.slice(5);
    return OFFICIAL_ID;
  }

  function metaActionsHTML(opts = {}) {
    const userId = encodeURIComponent(opts.userId || OFFICIAL_ID);
    return `
      <div class="card-meta-actions">
        <a class="card-meta-btn card-uploader" href="profile.html?user=${userId}" title="Uploader profile" aria-label="Uploader profile">
          <i class="fa-solid fa-user"></i>
        </a>
        <button type="button" class="card-meta-btn card-report" title="Report this game" aria-label="Report this game">
          <i class="fa-solid fa-flag"></i>
        </button>
      </div>`;
  }

  function officialProfile() {
    return {
      id: OFFICIAL_ID,
      display: 'JARCADE',
      initials: 'JA',
      bio: 'Official JARCADE catalog — classic J2ME games restored for the browser.',
      avatarUrl: 'images/icon.webp',
      role: 'Official',
      joinedAt: '2025-01-01T00:00:00.000Z',
      official: true,
      uploadsCount: 0,
    };
  }

  async function getPublicProfile(userId) {
    const id = String(userId || '').trim();
    if (!id || id === OFFICIAL_ID) return officialProfile();
    try {
      const data = await api(`/users/${encodeURIComponent(id)}`);
      return data.user || data;
    } catch {
      const me = currentUser();
      if (me?.id && String(me.id).toLowerCase() === id.toLowerCase()) return me;
      throw new Error('That player could not be found.');
    }
  }

  async function listFriends() {
    if (!isLoggedIn()) return [];
    try {
      const data = await api('/friends');
      const friends = Array.isArray(data.friends) ? data.friends : [];
      setLocalFriends(friends);
      return friends;
    } catch {
      return localFriends();
    }
  }

  function isFriendLocal(userId) {
    return localFriends().some((f) => f.id === userId);
  }

  async function isFriend(userId) {
    const friends = await listFriends();
    return friends.some((f) => f.id === userId);
  }

  async function addFriend(userId, profile) {
    if (!isLoggedIn()) {
      window.location.href = 'login.html';
      return false;
    }
    const id = String(userId || '').trim();
    if (!id || id === OFFICIAL_ID) throw new Error('You cannot add this account as a friend.');
    if (id.toLowerCase() === String(currentUserId() || '').toLowerCase()) {
      throw new Error('You cannot add yourself.');
    }

    try {
      await api('/friends', {
        method: 'POST',
        body: JSON.stringify({ userId: id }),
      });
    } catch (err) {
      const msg = String(err.message || '');
      if (!/already|friend/i.test(msg) && !/not found|404|could not reach/i.test(msg)) {
        /* still save locally so the feature works before the API is deployed */
      }
    }

    const next = localFriends().filter((f) => f.id !== id);
    next.unshift({
      id,
      display: profile?.display || profile?.displayName || 'Player',
      avatarUrl: profile?.avatarUrl || '',
      initials: profile?.initials || 'JA',
      addedAt: new Date().toISOString(),
    });
    setLocalFriends(next);
    try {
      const seen = readSeenIds();
      (window.JarcadeUploads?.getByUser?.(id) || []).forEach((g) => seen.add(g.id));
      writeSeenIds(seen);
    } catch {
      /* ignore */
    }
    return true;
  }

  async function removeFriend(userId) {
    const id = String(userId || '').trim();
    try {
      await api(`/friends/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch {
      /* local fallback */
    }
    setLocalFriends(localFriends().filter((f) => f.id !== id));
  }

  function gameFromCard(card) {
    if (!card) return { name: 'this game', id: '', userId: OFFICIAL_ID };
    const name = card.querySelector('.name')?.textContent?.trim() || 'this game';
    const userId = card.dataset.userId || card.dataset.uploaderId || OFFICIAL_ID;
    const id = card.dataset.uploadId || card.dataset.gameId || card.dataset.gameName || name;
    return { name, id, userId };
  }

  function saveAdminReport(report) {
    try {
      const list = JSON.parse(localStorage.getItem(REPORTS_KEY) || '[]');
      const next = Array.isArray(list) ? list : [];
      next.unshift(report);
      localStorage.setItem(REPORTS_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }

  async function submitReport({ gameId, gameName, uploaderId, reason, details }) {
    const reasonMeta = REPORT_REASONS.find((r) => r.id === reason) || REPORT_REASONS[4];
    const user = currentUser();
    const payload = {
      id: `rep-${Date.now()}`,
      gameId: gameId || gameName,
      gameName,
      uploaderId: uploaderId || '',
      reportedBy: user?.display || user?.email || 'Guest',
      category: reasonMeta.category,
      reason: reasonMeta.id,
      complaint: details,
      details,
      dateReported: new Date().toISOString().slice(0, 10),
      status: 'Open',
      notes: '',
    };

    saveAdminReport(payload);

    if (isLoggedIn()) {
      try {
        await api('/reports', {
          method: 'POST',
          body: JSON.stringify({
            gameId: payload.gameId,
            gameName,
            uploaderId,
            reason: reasonMeta.id,
            details,
          }),
        });
      } catch {
        /* local copy is enough until the API is deployed */
      }
    }
  }

  function ensureReportModal() {
    if (document.getElementById('reportGameModal')) {
      return document.getElementById('reportGameModal');
    }
    const modal = document.createElement('div');
    modal.id = 'reportGameModal';
    modal.className = 'report-modal';
    modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML = `
      <div class="report-modal__backdrop" data-report-close></div>
      <div class="report-modal__panel" role="dialog" aria-modal="true" aria-labelledby="reportGameTitle">
        <h3 class="report-modal__title" id="reportGameTitle">Report game</h3>
        <p class="report-modal__lead">Tell us what is wrong with <span class="report-modal__game" id="reportGameName">this game</span>.</p>
        <form id="reportGameForm">
          <div class="report-reasons">
            ${REPORT_REASONS.map((reason, i) => `
              <label class="report-reason">
                <input type="radio" name="reportReason" value="${reason.id}" ${i === 0 ? 'checked' : ''}>
                <span>${escapeHtml(reason.label)}</span>
              </label>
            `).join('')}
          </div>
          <textarea id="reportGameDetails" maxlength="500" placeholder="Describe the issue (optional, required for Other)"></textarea>
          <div class="report-modal__actions">
            <button type="button" class="confirm-modal__btn confirm-modal__btn--ghost" data-report-close>Cancel</button>
            <button type="submit" class="confirm-modal__btn confirm-modal__btn--danger" id="reportGameSubmit">
              Submit report
            </button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(modal);

    const close = () => {
      modal.classList.remove('show');
      modal.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('modal-open');
    };

    modal.querySelectorAll('[data-report-close]').forEach((el) => {
      el.addEventListener('click', close);
    });

    modal.querySelector('#reportGameForm')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const reason = modal.querySelector('input[name="reportReason"]:checked')?.value || 'other';
      const details = modal.querySelector('#reportGameDetails')?.value.trim() || '';
      if (reason === 'other' && details.length < 4) {
        notify('Please describe what is wrong.', 'error');
        return;
      }
      const submitBtn = modal.querySelector('#reportGameSubmit');
      window.JarcadeAuth?.setButtonLoading?.(submitBtn, true, 'Sending…');
      try {
        await submitReport({
          gameId: modal.dataset.gameId || '',
          gameName: modal.dataset.gameName || 'Unknown game',
          uploaderId: modal.dataset.uploaderId || '',
          reason,
          details,
        });
        notify('Report sent. Thanks for helping keep the arcade working.', 'success');
        close();
        modal.querySelector('#reportGameDetails').value = '';
      } catch (err) {
        notify(err.message || 'Could not send that report.', 'error');
      } finally {
        window.JarcadeAuth?.setButtonLoading?.(submitBtn, false);
      }
    });

    return modal;
  }

  function openReportModal(game) {
    const modal = ensureReportModal();
    modal.dataset.gameId = game.id || '';
    modal.dataset.gameName = game.name || 'this game';
    modal.dataset.uploaderId = game.userId || '';
    const nameEl = modal.querySelector('#reportGameName');
    if (nameEl) nameEl.textContent = game.name || 'this game';
    modal.classList.add('show');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
  }

  function bindCardActions() {
    if (document.body.dataset.socialBound === 'true') return;
    document.body.dataset.socialBound = 'true';
    document.addEventListener('click', (event) => {
      const reportBtn = event.target.closest('.card-report');
      if (reportBtn) {
        event.preventDefault();
        event.stopPropagation();
        const card = reportBtn.closest('.game, .catalog-card, .upload-game');
        openReportModal(gameFromCard(card));
        return;
      }
      const uploader = event.target.closest('.card-uploader');
      if (uploader) {
        event.stopPropagation();
      }
    }, true);
  }

  function seenKey() {
    return `${SEEN_UPLOADS_KEY}:${currentUserId() || 'guest'}`;
  }

  function readSeenIds() {
    try {
      const list = JSON.parse(localStorage.getItem(seenKey()) || '[]');
      return new Set(Array.isArray(list) ? list : []);
    } catch {
      return new Set();
    }
  }

  function writeSeenIds(ids) {
    localStorage.setItem(seenKey(), JSON.stringify([...ids].slice(-400)));
  }

  function notifyFriendUpload(game, actor) {
    const inbox = window.JarcadeNotifInbox;
    if (!inbox?.addItem) return;
    inbox.addItem({
      id: `friend-upload-${game.id}`,
      type: 'game_upload',
      pinned: false,
      read: false,
      createdAt: game.createdAt || new Date().toISOString(),
      actor: {
        name: actor?.display || actor?.name || 'A friend',
        initials: actor?.initials || 'JA',
      },
      game: {
        id: game.id,
        name: game.name,
        thumb: game.thumbnail || game.img || '',
      },
      href: 'games.html',
    });
  }

  async function syncFriendUploadNotifications() {
    if (!isLoggedIn()) return;
    try {
      const data = await api('/notifications');
      const items = Array.isArray(data.notifications) ? data.notifications : [];
      items.forEach((n) => {
        if (n.type !== 'game_upload') return;
        window.JarcadeNotifInbox?.addItem?.({
          id: n.id || `friend-upload-${n.gameId}`,
          type: 'game_upload',
          read: !!n.read,
          createdAt: n.createdAt,
          actor: { name: n.actorName || 'A friend', initials: (n.actorName || 'JA').slice(0, 2).toUpperCase() },
          game: { id: n.gameId, name: n.gameName, thumb: '' },
          href: n.href || 'games.html',
        });
      });
    } catch {
      /* local scan below */
    }
    const friends = await listFriends();
    if (!friends.length) return;
    const friendMap = new Map(friends.map((f) => [f.id, f]));
    const games = window.JarcadeUploads?.getAll?.() || [];
    const seen = readSeenIds();
    if (!seen.size) {
      games.forEach((game) => {
        const uid = uploaderIdFrom(game);
        if (friendMap.has(uid)) seen.add(game.id);
      });
      writeSeenIds(seen);
      return;
    }
    let added = false;
    games.forEach((game) => {
      const uid = uploaderIdFrom(game);
      if (!friendMap.has(uid) || seen.has(game.id) || uid === currentUserId()) return;
      seen.add(game.id);
      added = true;
      notifyFriendUpload(game, friendMap.get(uid));
    });
    if (added) writeSeenIds(seen);
  }

  function notifyFriendsOfUpload(game) {
    const actor = currentUser();
    if (!actor?.id || !game) return;
    const item = {
      id: `friend-upload-${game.id}`,
      type: 'game_upload',
      pinned: false,
      read: false,
      createdAt: game.createdAt || new Date().toISOString(),
      actor: {
        name: actor.display || 'A friend',
        initials: actor.initials || 'JA',
      },
      game: {
        id: game.id,
        name: game.name,
        thumb: game.thumbnail || game.img || '',
      },
      href: 'games.html',
    };
    try {
      const store = readFriendsStore();
      const pending = JSON.parse(localStorage.getItem(PENDING_NOTIFS_KEY) || '{}');
      Object.entries(store).forEach(([followerId, list]) => {
        if (followerId === actor.id) return;
        if (!Array.isArray(list) || !list.some((f) => f.id === actor.id)) return;
        pending[followerId] = Array.isArray(pending[followerId]) ? pending[followerId] : [];
        if (!pending[followerId].some((n) => n.id === item.id)) {
          pending[followerId].unshift(item);
        }
      });
      localStorage.setItem(PENDING_NOTIFS_KEY, JSON.stringify(pending));
    } catch {
      /* ignore */
    }
  }

  function drainPendingNotifications() {
    const me = currentUserId();
    if (!me || !window.JarcadeNotifInbox?.addItem) return;
    try {
      const pending = JSON.parse(localStorage.getItem(PENDING_NOTIFS_KEY) || '{}');
      const items = Array.isArray(pending[me]) ? pending[me] : [];
      items.forEach((item) => window.JarcadeNotifInbox.addItem(item));
      if (items.length) {
        delete pending[me];
        localStorage.setItem(PENDING_NOTIFS_KEY, JSON.stringify(pending));
      }
    } catch {
      /* ignore */
    }
  }

  function boot() {
    bindCardActions();
    ensureReportModal();
    const run = () => {
      drainPendingNotifications();
      syncFriendUploadNotifications().catch(() => {});
    };
    if (window.JarcadeAuth?.whenReady) {
      window.JarcadeAuth.whenReady().then(run).catch(run);
    } else {
      run();
    }
    window.addEventListener('jarcade:uploads-changed', run);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  global.JarcadeSocial = {
    OFFICIAL_ID,
    REPORT_REASONS,
    metaActionsHTML,
    uploaderIdFrom,
    getPublicProfile,
    listFriends,
    isFriend,
    isFriendLocal,
    addFriend,
    removeFriend,
    openReportModal,
    notifyFriendsOfUpload,
    officialProfile,
  };
})(window);
