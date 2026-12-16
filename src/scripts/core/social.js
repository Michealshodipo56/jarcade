/**
 * JARCADE — uploader profiles, friends, and game reports
 */
(function (global) {
  'use strict';

  const OFFICIAL_ID = 'jarcade';
  const SEEN_UPLOADS_KEY = 'jarcadeFriendUploadSeen';
  const CARD_SELECTOR = '.game, .catalog-card, .upload-game';
  let reportHistory = null;
  let reportSyncVersion = 0;
  let reportWithdrawal = false;

  // In-memory friends from GET /api/friends (not localStorage)
  let friendsCache = [];
  let friendsSyncPromise = null;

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

  function clearFriendsCache() {
    friendsCache = [];
    friendsSyncPromise = null;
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
    if (!isLoggedIn()) {
      clearFriendsCache();
      return [];
    }
    if (friendsSyncPromise) return friendsSyncPromise;

    friendsSyncPromise = (async () => {
      try {
        const data = await api('/friends');
        friendsCache = Array.isArray(data.friends) ? data.friends : [];
        return friendsCache.slice();
      } catch {
        friendsCache = [];
        return [];
      } finally {
        friendsSyncPromise = null;
      }
    })();

    return friendsSyncPromise;
  }

  function isFriendLocal(userId) {
    const id = String(userId || '').trim();
    return friendsCache.some((f) => f.id === id);
  }

  async function isFriend(userId) {
    const friends = await listFriends();
    return friends.some((f) => f.id === userId);
  }

  async function addFriend(userId, profile) {
    if (!isLoggedIn()) {
      notify('Sign in to add friends', 'info');
      window.location.href = 'login.html';
      return false;
    }
    const id = String(userId || '').trim();
    if (!id || id === OFFICIAL_ID) throw new Error('You cannot add this account as a friend.');
    if (id.toLowerCase() === String(currentUserId() || '').toLowerCase()) {
      throw new Error('You cannot add yourself.');
    }

    await api('/friends', {
      method: 'POST',
      body: JSON.stringify({ userId: id }),
    });

    const next = friendsCache.filter((f) => f.id !== id);
    next.unshift({
      id,
      display: profile?.display || profile?.displayName || 'Player',
      avatarUrl: profile?.avatarUrl || '',
      initials: profile?.initials || 'JA',
      addedAt: new Date().toISOString(),
    });
    friendsCache = next;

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
    if (!isLoggedIn()) {
      notify('Sign in to manage friends', 'info');
      window.location.href = 'login.html';
      return;
    }
    const id = String(userId || '').trim();
    await api(`/friends/${encodeURIComponent(id)}`, { method: 'DELETE' });
    friendsCache = friendsCache.filter((f) => f.id !== id);
  }

  function gameFromCard(card) {
    if (!card) return { name: 'this game', id: '', userId: OFFICIAL_ID };
    const name = card.querySelector('.name')?.textContent?.trim() || 'this game';
    const userId = card.dataset.userId || card.dataset.uploaderId || OFFICIAL_ID;
    const uploadId = card.dataset.uploadId;
    const id = uploadId || card.dataset.reportGameId || card.dataset.gameId || card.dataset.gameName || name;
    return { name, id: String(id), userId };
  }

  function activeReportIds(userId, game) {
    if (!userId || !game.id || reportHistory?.userId !== userId) return [];
    const ids = new Set();
    if (reportHistory.ids.has(game.id)) ids.add(game.id);
    const legacy = reportHistory.legacy.get(JSON.stringify([game.userId || OFFICIAL_ID, game.name]));
    if (legacy) ids.add(legacy);
    return [...ids];
  }

  function updateReportFlags(root = document) {
    const userId = isLoggedIn() ? String(currentUserId()) : '';
    root.querySelectorAll('.card-report').forEach((button) => {
      const game = gameFromCard(button.closest(CARD_SELECTOR));
      const reported = activeReportIds(userId, game).length > 0;
      button.classList.toggle('is-reported', reported);
      button.title = (reported ? 'Manage report for ' : 'Report ') + game.name;
      button.setAttribute('aria-label', button.title);
      if (reported) button.setAttribute('aria-description', 'You have an active report for this game.');
      else button.removeAttribute('aria-description');
    });
  }

  async function syncReportFlags() {
    if (reportWithdrawal) return;
    const version = ++reportSyncVersion;
    const userId = isLoggedIn() ? String(currentUserId()) : '';
    updateReportFlags();
    if (!userId) {
      reportHistory = null;
      return;
    }
    try {
      const { games, withdrawAvailable } = await api('/reports', { cache: 'no-store' });
      if (version !== reportSyncVersion || String(currentUserId()) !== userId || !Array.isArray(games)) return;
      reportHistory = { userId, withdrawAvailable: withdrawAvailable === true, ids: new Set(), legacy: new Map() };
      for (const game of games) {
        if (game.status && !['open', 'under review', 'testing'].includes(String(game.status).toLowerCase())) continue;
        const id = String(game.gameId || '');
        if (!id) continue;
        reportHistory.ids.add(id);
        if (game.gameId === game.gameName) {
          reportHistory.legacy.set(JSON.stringify([game.uploaderId || OFFICIAL_ID, game.gameName]), id);
        }
      }
      updateReportFlags();
    } catch {
      // Keep the last confirmed state if the older API or the network is unavailable.
    }
  }

  async function submitReport({ gameId, gameName, uploaderId, reason, details }) {
    const reasonMeta = REPORT_REASONS.find((r) => r.id === reason) || REPORT_REASONS[4];
    if (!isLoggedIn()) {
      notify('Sign in to report a game', 'info');
      window.location.href = 'login.html';
      return false;
    }
    const reporter = String(currentUserId());
    await api('/reports', {
      method: 'POST',
      body: JSON.stringify({
        gameId: gameId || gameName,
        gameName,
        uploaderId,
        reason: reasonMeta.id,
        details,
      }),
    });
    if (String(currentUserId()) === reporter) {
      if (reportHistory?.userId !== reporter) reportHistory = { userId: reporter, ids: new Set(), legacy: new Map() };
      reportHistory.ids.add(String(gameId || gameName));
      updateReportFlags();
    }
    syncReportFlags();
    return true;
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
        <p class="report-modal__lead"><span class="report-modal__game" id="reportGameName">This game</span></p>
        <div id="activeReportActions" hidden>
          <p class="report-modal__lead">You have an active report. Withdrawing it won’t affect anyone else’s report.</p>
          <p id="reportWithdrawError" class="report-modal__lead" role="status" hidden></p>
          <div class="report-modal__actions">
            <button type="button" class="confirm-modal__btn confirm-modal__btn--ghost" data-report-close>Close</button>
            <button type="button" class="confirm-modal__btn confirm-modal__btn--ghost" id="reportAnotherIssue">Report another issue</button>
            <button type="button" class="confirm-modal__btn confirm-modal__btn--danger" id="reportGameWithdraw">Withdraw report</button>
          </div>
        </div>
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

    let trigger = null;
    modal.rememberTrigger = (button) => { trigger = button; };
    const close = () => {
      if (reportWithdrawal) return;
      modal.classList.remove('show');
      modal.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('modal-open');
      if (trigger?.isConnected) trigger.focus();
      trigger = null;
    };

    modal.querySelectorAll('[data-report-close]').forEach((el) => {
      el.addEventListener('click', close);
    });

    modal.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); close(); }
    });
    modal.querySelector('#reportAnotherIssue').addEventListener('click', () => {
      if (reportWithdrawal) return;
      modal.querySelector('#activeReportActions').hidden = true;
      modal.querySelector('#reportGameTitle').textContent = 'Report another issue';
      const form = modal.querySelector('#reportGameForm');
      form.hidden = false;
      form.querySelector('input:checked')?.focus();
    });

    modal.querySelector('#reportGameWithdraw').addEventListener('click', async (event) => {
      if (reportWithdrawal || !isLoggedIn()) return;
      const button = event.currentTarget;
      const userId = String(currentUserId());
      const game = { id: modal.dataset.gameId, name: modal.dataset.gameName, userId: modal.dataset.uploaderId };
      const ids = activeReportIds(userId, game);
      if (!ids.length || reportHistory?.withdrawAvailable !== true) return;
      const error = modal.querySelector('#reportWithdrawError');
      error.hidden = true;
      reportWithdrawal = true;
      ++reportSyncVersion;
      button.disabled = true;
      button.textContent = 'Withdrawing…';
      let withdrawn = false;
      try {
        for (const id of ids) {
          await api('/reports/' + encodeURIComponent(id), { method: 'DELETE' });
          if (reportHistory?.userId === userId) {
            reportHistory.ids.delete(id);
            for (const [key, legacyId] of reportHistory.legacy) {
              if (legacyId === id) reportHistory.legacy.delete(key);
            }
          }
        }
        withdrawn = true;
      } catch (err) {
        error.textContent = err.message || 'Could not withdraw the report. Try again.';
        error.hidden = false;
      } finally {
        reportWithdrawal = false;
        button.disabled = false;
        button.textContent = 'Withdraw report';
        updateReportFlags();
        if (withdrawn && String(currentUserId()) === userId) {
          notify('Report withdrawn.', 'success');
          close();
        }
        void syncReportFlags();
      }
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
        const sent = await submitReport({
          gameId: modal.dataset.gameId || '',
          gameName: modal.dataset.gameName || 'Unknown game',
          uploaderId: modal.dataset.uploaderId || '',
          reason,
          details,
        });
        if (!sent) return;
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

  function openReportModal(game, button) {
    const modal = ensureReportModal();
    if (modal.dataset.gameId !== String(game.id || '')) modal.querySelector('#reportGameForm').reset();
    modal.dataset.gameId = game.id || '';
    modal.dataset.gameName = game.name || 'this game';
    modal.dataset.uploaderId = game.userId || '';
    const userId = isLoggedIn() ? String(currentUserId()) : '';
    const manage = activeReportIds(userId, game).length > 0 && reportHistory?.withdrawAvailable === true;
    modal.rememberTrigger(button);
    modal.querySelector('#reportGameTitle').textContent = manage ? 'Manage your report' : 'Report game';
    modal.querySelector('#activeReportActions').hidden = !manage;
    modal.querySelector('#reportWithdrawError').hidden = true;
    modal.querySelector('#reportGameForm').hidden = manage;
    const nameEl = modal.querySelector('#reportGameName');
    if (nameEl) nameEl.textContent = game.name || 'this game';
    modal.classList.add('show');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
    modal.querySelector(manage ? '#activeReportActions [data-report-close]' : '#reportGameForm input:checked')?.focus();
  }

  function bindCardActions() {
    if (document.body.dataset.socialBound === 'true') return;
    document.body.dataset.socialBound = 'true';
    document.addEventListener('click', (event) => {
      const reportBtn = event.target.closest('.card-report');
      if (reportBtn) {
        event.preventDefault();
        event.stopPropagation();
        const card = reportBtn.closest(CARD_SELECTOR);
        openReportModal(gameFromCard(card), reportBtn);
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
    if (typeof window.JarcadeNotifInbox?.syncFromServer === 'function') {
      await window.JarcadeNotifInbox.syncFromServer();
      return;
    }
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
      /* ignore */
    }
  }

  // Friend upload alerts are created by the backend (NotifyFriendsOfUpload).
  function notifyFriendsOfUpload() {
    /* no-op — server notifies followers via /api/notifications */
  }

  function boot() {
    bindCardActions();
    ensureReportModal();
    syncReportFlags();
    document.addEventListener('jarcade:auth-changed', syncReportFlags);
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) syncReportFlags();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) syncReportFlags();
    });
    window.addEventListener('focus', syncReportFlags);
    const run = () => {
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
    clearFriendsCache,
    openReportModal,
    updateReportFlags,
    notifyFriendsOfUpload,
    officialProfile,
  };
})(window);
