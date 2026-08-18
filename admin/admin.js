/* ==========================================================================
   JARCADE ADMIN PANEL — SHARED LOGIC & DATA STORE (admin.js)
   ========================================================================== */

(function () {
  'use strict';

  /* ── Store Keys ── */
  const KEYS = {
    GAMES: 'jarcade_admin_games',
    UPLOADS: 'jarcade_admin_uploads',
    USERS: 'jarcade_admin_users',
    REPORTS: 'jarcade_admin_reports',
    TEST_QUEUE: 'jarcade_admin_test_queue',
    ACTIVITY: 'jarcade_admin_activity',
    SETTINGS: 'jarcade_admin_settings'
  };

  /* ── Initial Seed Data ── */
  const SEED_GAMES = [
    { id: 'g1', name: 'Asphalt 4: Elite 3D', publisher: 'Gameloft', category: 'Racing', size: '4.2 MB', platform: 'Mobile', plays: 12400, status: 'Active', thumb: 'https://images.igdb.com/igdb/image/upload/t_cover_big/co294o.jpg' },
    { id: 'g2', name: 'God of War: Betrayal', publisher: 'Sony / WayForward', category: 'Action', size: '3.1 MB', platform: 'Mobile', plays: 9700, status: 'Active', thumb: 'https://i.ytimg.com/vi/Lu4tU-phRtQ/hq720.jpg?sqp=-oaymwEhCK4FEIIDSFryq4qpAxMIARUAAAAAGAElAADIQj0AgKJD&rs=AOn4CLAOKftHsKRXybQ4JtWlNtNbmCffTA' },
    { id: 'g3', name: 'Prince of Persia: Forgotten Sands', publisher: 'Gameloft', category: 'Action', size: '2.8 MB', platform: 'Both', plays: 7800, status: 'Active', thumb: 'https://m.media-amazon.com/images/I/91e-uBynkTL._AC_UF894,1000_QL80_.jpg' },
    { id: 'g4', name: 'Need for Speed: Shift', publisher: 'EA Mobile', category: 'Racing', size: '3.5 MB', platform: 'Both', plays: 6300, status: 'Active', thumb: 'https://upload.wikimedia.org/wikipedia/en/7/75/Gangstar_Rio_City_of_Saints.png' },
    { id: 'g5', name: 'Fruit Ninja', publisher: 'Halfbrick', category: 'Arcade', size: '1.8 MB', platform: 'Mobile', plays: 5200, status: 'Active', thumb: 'https://townsquare.media/site/442/files/2012/05/tdk-poster-1.jpg?w=780&q=75' },
    { id: 'g6', name: 'Tekken 3 Mobile', publisher: 'Namco', category: 'Action', size: '4.8 MB', platform: 'Desktop', plays: 4900, status: 'Active', thumb: 'https://upload.wikimedia.org/wikipedia/en/8/8a/The_Avengers_%282012_film%29_poster.jpg' },
    { id: 'g7', name: 'FIFA 07 Mobile', publisher: 'EA Sports', category: 'Sports', size: '3.2 MB', platform: 'Both', plays: 4300, status: 'Active', thumb: 'https://upload.wikimedia.org/wikipedia/en/b/be/Super_Bomberman_box_front.jpg' },
    { id: 'g8', name: 'Bounce Tales', publisher: 'Nokia / Crescive', category: 'Arcade', size: '1.1 MB', platform: 'Mobile', plays: 8900, status: 'Active', thumb: 'https://ps2media.ign.com/ps2/image/object/757/757154/MafiaWarsScarlotti.jpg' },
    { id: 'g9', name: 'Metal Slug 3', publisher: 'SNK Playmore', category: 'Action', size: '5.6 MB', platform: 'Both', plays: 6700, status: 'Active', thumb: 'https://m.media-amazon.com/images/I/81xU+cQ65QL._AC_UF1000,1000_QL80_.jpg' },
    { id: 'g10', name: 'Gangstar Rio: City of Saints', publisher: 'Gameloft', category: 'Action', size: '4.5 MB', platform: 'Both', plays: 11200, status: 'Active', thumb: 'https://upload.wikimedia.org/wikipedia/en/7/75/Gangstar_Rio_City_of_Saints.png' }
  ];

  const SEED_UPLOADS = [
    { id: 'u1', name: 'Modern Combat 4: Zero Hour', publisher: 'Gameloft', uploader: 'retro_gamer', category: 'Action', uploadedAt: '12 min ago', size: '4.8 MB', status: 'Pending', thumb: 'https://images.igdb.com/igdb/image/upload/t_cover_big/co294o.jpg' },
    { id: 'u2', name: 'FIFA 07 Mobile Edition', publisher: 'EA Mobile', uploader: 'game_lover91', category: 'Sports', uploadedAt: '45 min ago', size: '3.2 MB', status: 'Pending', thumb: 'https://upload.wikimedia.org/wikipedia/en/b/be/Super_Bomberman_box_front.jpg' },
    { id: 'u3', name: 'Bounce Tales Redux', publisher: 'Crescive', uploader: 'oldschool_nokia', category: 'Arcade', uploadedAt: '1 hour ago', size: '1.1 MB', status: 'Pending', thumb: 'https://ps2media.ign.com/ps2/image/object/757/757154/MafiaWarsScarlotti.jpg' },
    { id: 'u4', name: 'Metal Slug 3 Arcade HD', publisher: 'SNK Playmore', uploader: 'jar_master', category: 'Action', uploadedAt: '2 hours ago', size: '5.6 MB', status: 'Pending', thumb: 'https://m.media-amazon.com/images/I/81xU+cQ65QL._AC_UF1000,1000_QL80_.jpg' },
    { id: 'u5', name: 'Street Fighter Alpha 3', publisher: 'Capcom', uploader: 'pixel_puncher', category: 'Action', uploadedAt: '4 hours ago', size: '4.1 MB', status: 'Under Review', thumb: 'https://i.ytimg.com/vi/Lu4tU-phRtQ/hq720.jpg?sqp=-oaymwEhCK4FEIIDSFryq4qpAxMIARUAAAAAGAElAADIQj0AgKJD&rs=AOn4CLAOKftHsKRXybQ4JtWlNtNbmCffTA' },
    { id: 'u6', name: 'Tetris Mania 3D', publisher: 'EA Mobile', uploader: 'block_master', category: 'Puzzle', uploadedAt: '5 hours ago', size: '1.4 MB', status: 'Pending', thumb: 'https://townsquare.media/site/442/files/2012/05/tdk-poster-1.jpg?w=780&q=75' }
  ];

  const SEED_USERS = [
    { id: 'usr1', username: 'retro_gamer', email: 'retro@jarcade.com', role: 'User', dateJoined: '2026-01-15', lastActive: '5 min ago', gamesPlayed: 142, playTimeHours: 68.5, gamesUploaded: 12, status: 'Active', avatar: 'RG' },
    { id: 'usr2', username: 'game_lover91', email: 'gamelover91@gmail.com', role: 'User', dateJoined: '2026-02-01', lastActive: '22 min ago', gamesPlayed: 98, playTimeHours: 42.1, gamesUploaded: 5, status: 'Active', avatar: 'GL' },
    { id: 'usr3', username: 'oldschool_nokia', email: 'nokia_fan@yahoo.com', role: 'User', dateJoined: '2025-11-20', lastActive: '1 hour ago', gamesPlayed: 310, playTimeHours: 124.0, gamesUploaded: 28, status: 'Active', avatar: 'ON' },
    { id: 'usr4', username: 'jar_master', email: 'jarmaster@jarcade.com', role: 'Moderator', dateJoined: '2025-08-10', lastActive: '3 hours ago', gamesPlayed: 520, playTimeHours: 215.3, gamesUploaded: 45, status: 'Active', avatar: 'JM' },
    { id: 'usr5', username: 'fighting_fan', email: 'tekken_king@outlook.com', role: 'User', dateJoined: '2026-03-12', lastActive: '10 min ago', gamesPlayed: 64, playTimeHours: 23.4, gamesUploaded: 3, status: 'Active', avatar: 'FF' },
    { id: 'usr6', username: 'player_one', email: 'playerone@proton.me', role: 'User', dateJoined: '2026-04-05', lastActive: '4 min ago', gamesPlayed: 18, playTimeHours: 6.2, gamesUploaded: 0, status: 'Active', avatar: 'P1' },
    { id: 'usr7', username: 'spammer_99', email: 'bot99@spam.xyz', role: 'User', dateJoined: '2026-05-18', lastActive: '2 days ago', gamesPlayed: 1, playTimeHours: 0.1, gamesUploaded: 2, status: 'Suspended', avatar: 'SP' },
    { id: 'usr8', username: 'Admin', email: 'admin@jarcade.com', role: 'Super Admin', dateJoined: '2025-01-01', lastActive: 'Just now', gamesPlayed: 1040, playTimeHours: 450.0, gamesUploaded: 120, status: 'Active', avatar: 'AD' }
  ];

  const SEED_REPORTS = [
    { id: 'rep1', gameId: 'g1', gameName: 'Asphalt 4: Elite 3D', reportedBy: 'speed_demon', complaint: 'Controls freeze during drift race on Nokia 5800 profile. Black screen when launching stage 3.', category: 'Bug / Not working', dateReported: '8 min ago', status: 'Open', notes: 'Need to test canvas profile size.' },
    { id: 'rep2', gameId: 'g6', gameName: 'Tekken 3 Mobile', reportedBy: 'combo_master', complaint: 'Game resolution is stretched out in landscape orientation.', category: 'Bug / Not working', dateReported: '1 hour ago', status: 'Open', notes: '' },
    { id: 'rep3', gameId: 'g8', gameName: 'Bounce Tales', reportedBy: 'casual_guy', complaint: 'Category lists this as Action instead of Arcade.', category: 'Wrong category', dateReported: '3 hours ago', status: 'Under Review', notes: 'Category should be updated to Arcade.' },
    { id: 'rep4', gameId: 'g3', gameName: 'Prince of Persia', reportedBy: 'old_gamer', complaint: 'Duplicate file listing of existing Prince of Persia 2008 build.', category: 'Duplicate', dateReported: '1 day ago', status: 'Open', notes: '' },
    { id: 'rep5', gameId: 'g7', gameName: 'FIFA 07 Mobile', reportedBy: 'soccer_fan', complaint: 'Sound cuts out after 2 minutes of playing commentary.', category: 'Bug / Not working', dateReported: '2 days ago', status: 'Resolved', notes: 'Fixed audio buffer configuration.' }
  ];

  const SEED_ACTIVITY = [
    { id: 'act1', icon: 'fa-solid fa-cloud-arrow-up', iconBg: 'var(--accent-soft)', iconColor: 'var(--accent)', desc: 'New game uploaded: <strong>Tekken 3</strong> by <em>fighting_fan</em>', user: 'fighting_fan', time: '2 min ago', category: 'Game' },
    { id: 'act2', icon: 'fa-solid fa-user-plus', iconBg: 'var(--purple-soft)', iconColor: 'var(--purple)', desc: 'New user registered: <strong>player_one</strong>', user: 'player_one', time: '4 min ago', category: 'User' },
    { id: 'act3', icon: 'fa-solid fa-flag', iconBg: 'var(--red-soft)', iconColor: 'var(--red)', desc: 'Report submitted for <strong>Asphalt 4</strong>', user: 'speed_demon', time: '8 min ago', category: 'Report' },
    { id: 'act4', icon: 'fa-solid fa-check', iconBg: 'var(--green-soft)', iconColor: 'var(--green)', desc: 'Game approved: <strong>Contra</strong> by Admin', user: 'Admin', time: '15 min ago', category: 'Admin' },
    { id: 'act5', icon: 'fa-solid fa-trash-can', iconBg: 'var(--red-soft)', iconColor: 'var(--red)', desc: 'Game removed: <strong>Fake GTA</strong> by Admin', user: 'Admin', time: '20 min ago', category: 'Admin' },
    { id: 'act6', icon: 'fa-solid fa-user-shield', iconBg: 'var(--gold-soft)', iconColor: 'var(--gold)', desc: 'User role changed: <strong>jar_master</strong> upgraded to Moderator', user: 'Admin', time: '1 hour ago', category: 'Admin' },
    { id: 'act7', icon: 'fa-solid fa-ban', iconBg: 'var(--red-soft)', iconColor: 'var(--red)', desc: 'User suspended: <strong>spammer_99</strong> due to repeated spam uploads', user: 'Admin', time: '3 hours ago', category: 'User' },
    { id: 'act8', icon: 'fa-solid fa-gear', iconBg: 'var(--accent-soft)', iconColor: 'var(--accent)', desc: 'System settings updated: Maintenance mode turned OFF', user: 'Admin', time: '5 hours ago', category: 'System' }
  ];

  const SEED_SETTINGS = {
    general: { siteName: 'JARCADE', tagline: 'The Ultimate Retro J2ME Mobile Arcade', contactEmail: 'admin@jarcade.com', maintenanceMode: false },
    upload: { maxFileSizeMB: 15, allowedFileTypes: '.jar', autoApprove: false, requireApproval: true },
    user: { allowRegistrations: true, requireEmailVerification: false, defaultRole: 'User' },
    notification: { emailNewUploads: true, emailNewReports: true, notificationEmail: 'alerts@jarcade.com' },
    admins: [
      { id: 'adm1', name: 'Admin', email: 'admin@jarcade.com', role: 'Super Administrator', lastLogin: 'Just now' },
      { id: 'adm2', name: 'Alex Vance', email: 'alex@jarcade.com', role: 'System Admin', lastLogin: 'Yesterday' }
    ]
  };

  /* ── Store Management Helpers ── */
  function getStore(key, defaultData) {
    try {
      const data = localStorage.getItem(key);
      return data ? JSON.parse(data) : defaultData;
    } catch (e) {
      return defaultData;
    }
  }

  function setStore(key, data) {
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch (e) {}
  }

  function initStore() {
    if (!localStorage.getItem(KEYS.GAMES)) setStore(KEYS.GAMES, SEED_GAMES);
    if (!localStorage.getItem(KEYS.UPLOADS)) setStore(KEYS.UPLOADS, SEED_UPLOADS);
    if (!localStorage.getItem(KEYS.USERS)) setStore(KEYS.USERS, SEED_USERS);
    if (!localStorage.getItem(KEYS.REPORTS)) setStore(KEYS.REPORTS, SEED_REPORTS);
    if (!localStorage.getItem(KEYS.ACTIVITY)) setStore(KEYS.ACTIVITY, SEED_ACTIVITY);
    if (!localStorage.getItem(KEYS.SETTINGS)) setStore(KEYS.SETTINGS, SEED_SETTINGS);
    if (!localStorage.getItem(KEYS.TEST_QUEUE)) setStore(KEYS.TEST_QUEUE, []);
  }

  /* ── Global API Methods ── */
  window.JarcadeAdmin = {
    KEYS,
    getStore,
    setStore,
    
    // Quick Data Accessors
    getGames() { return getStore(KEYS.GAMES, SEED_GAMES); },
    getUploads() { return getStore(KEYS.UPLOADS, SEED_UPLOADS); },
    getUsers() { return getStore(KEYS.USERS, SEED_USERS); },
    getReports() { return getStore(KEYS.REPORTS, SEED_REPORTS); },
    getActivity() { return getStore(KEYS.ACTIVITY, SEED_ACTIVITY); },
    getSettings() { return getStore(KEYS.SETTINGS, SEED_SETTINGS); },
    getTestQueue() {
      if (window.JarcadeTestLab?.getAll) return JarcadeTestLab.getAll();
      return getStore(KEYS.TEST_QUEUE, []);
    },

    removeUploadEntry(id) {
      const uploads = this.getUploads().filter((u) => u.id !== id);
      this.setStore(KEYS.UPLOADS, uploads);
      const testQueue = this.getTestQueue().filter((u) => u.id !== id);
      this.setStore(KEYS.TEST_QUEUE, testQueue);
      this.updateBadges();
    },

    refreshUploadViews() {
      this.updateBadges();
      if (typeof window.renderUploadsTable === 'function') window.renderUploadsTable();
      if (typeof window.renderPendingTable === 'function') window.renderPendingTable();
      if (typeof window.renderTestLab === 'function') window.renderTestLab();
    },

    upsertTestGame(entry) {
      if (window.JarcadeTestLab?.upsert) {
        return JarcadeTestLab.upsert(entry);
      }
      const queue = this.getTestQueue();
      const next = {
        issues: { blank: false, lag: false, orientation: false },
        device: '',
        working: false,
        hadIssues: false,
        ...entry,
      };
      const index = queue.findIndex((g) => g.id === next.id);
      if (index >= 0) queue[index] = { ...queue[index], ...next };
      else queue.unshift(next);
      this.setStore(KEYS.TEST_QUEUE, queue);
      return Promise.resolve(next);
    },

    patchTestGame(id, patch) {
      if (window.JarcadeTestLab?.patch) {
        return JarcadeTestLab.patch(id, patch);
      }
      const queue = this.getTestQueue();
      const index = queue.findIndex((g) => g.id === id);
      if (index < 0) return Promise.resolve(null);
      queue[index] = { ...queue[index], ...patch };
      this.setStore(KEYS.TEST_QUEUE, queue);
      return Promise.resolve(queue[index]);
    },

    // Activity Logger
    logActivity(icon, desc, user = 'Admin', category = 'Admin') {
      const logs = this.getActivity();
      const newLog = {
        id: 'act_' + Date.now(),
        icon,
        iconBg: category === 'Game' ? 'var(--accent-soft)' : category === 'User' ? 'var(--purple-soft)' : category === 'Report' ? 'var(--red-soft)' : 'var(--gold-soft)',
        iconColor: category === 'Game' ? 'var(--accent)' : category === 'User' ? 'var(--purple)' : category === 'Report' ? 'var(--red)' : 'var(--gold)',
        desc,
        user,
        time: 'Just now',
        category
      };
      logs.unshift(newLog);
      setStore(KEYS.ACTIVITY, logs);
      this.updateBadges();
    },

    // Dynamic Sidebar Badges Update
    updateBadges() {
      const uploads = this.getUploads().filter(u => u.status === 'Pending');
      const reports = this.getReports().filter(r => r.status === 'Open');

      const uploadBadge = document.getElementById('sidebarUploadsBadge');
      if (uploadBadge) {
        uploadBadge.textContent = uploads.length;
        uploadBadge.style.display = uploads.length > 0 ? 'inline-block' : 'none';
      }

      const reportBadge = document.getElementById('sidebarReportsBadge');
      if (reportBadge) {
        reportBadge.textContent = reports.length;
        reportBadge.style.display = reports.length > 0 ? 'inline-block' : 'none';
      }
    },

    // Toast Popup
    showToast(message, type = 'info') {
      let container = document.querySelector('.toast-container');
      if (!container) {
        container = document.createElement('div');
        container.className = 'toast-container';
        document.body.appendChild(container);
      }

      const toast = document.createElement('div');
      toast.className = `toast toast-${type}`;
      const icon = type === 'success' ? 'fa-circle-check' : type === 'danger' ? 'fa-circle-xmark' : 'fa-circle-info';
      toast.innerHTML = `<i class="fa-solid ${icon}"></i> <span>${message}</span>`;
      container.appendChild(toast);

      setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(10px)';
        setTimeout(() => toast.remove(), 300);
      }, 3000);
    },

    // Confirmation Modal Helper
    confirmModal({ title, message, confirmText = 'CONFIRM', onConfirm }) {
      const existing = document.getElementById('confirmModalOverlay');
      if (existing) existing.remove();

      const overlay = document.createElement('div');
      overlay.className = 'modal-overlay active';
      overlay.id = 'confirmModalOverlay';

      overlay.innerHTML = `
        <div class="admin-modal">
          <div class="modal-header">
            <h3 class="modal-title">${title}</h3>
            <button type="button" class="modal-close-btn">&times;</button>
          </div>
          <div class="modal-body">
            <p>${message}</p>
            ${confirmText === 'CONFIRM' ? `
              <div class="form-group" style="margin-top: 10px;">
                <label>Type "CONFIRM" to proceed:</label>
                <input type="text" class="form-control" id="confirmInput" placeholder="CONFIRM">
              </div>
            ` : ''}
          </div>
          <div class="modal-footer">
            <button type="button" class="btn-ghost modal-cancel-btn">Cancel</button>
            <button type="button" class="btn-cta btn-danger" id="confirmSubmitBtn">Proceed</button>
          </div>
        </div>
      `;

      document.body.appendChild(overlay);

      const close = () => overlay.remove();
      overlay.querySelector('.modal-close-btn').onclick = close;
      overlay.querySelector('.modal-cancel-btn').onclick = close;

      const submitBtn = overlay.querySelector('#confirmSubmitBtn');
      const input = overlay.querySelector('#confirmInput');

      submitBtn.onclick = () => {
        if (confirmText === 'CONFIRM') {
          if (!input || input.value.trim() !== 'CONFIRM') {
            JarcadeAdmin.showToast('Please type "CONFIRM" exactly to proceed', 'danger');
            return;
          }
        }
        close();
        if (typeof onConfirm === 'function') onConfirm();
      };
    },

    // "+ Add Game" Modal Handler
    openAddGameModal() {
      const overlay = document.createElement('div');
      overlay.className = 'modal-overlay active';
      overlay.innerHTML = `
        <div class="admin-modal" style="width: min(600px, 100%);">
          <div class="modal-header">
            <h3 class="modal-title"><i class="fa-solid fa-plus" style="color:var(--accent);"></i> Add New Game</h3>
            <button type="button" class="modal-close-btn">&times;</button>
          </div>
          <form id="addGameForm">
            <div class="modal-body">
              <div class="form-group">
                <label>Game Title *</label>
                <input type="text" class="form-control" name="name" required placeholder="e.g. Tekken 3 Mobile">
              </div>
              <div class="form-group">
                <label>Publisher / Studio</label>
                <input type="text" class="form-control" name="publisher" placeholder="e.g. Gameloft, EA Mobile">
              </div>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px;">
                <div class="form-group">
                  <label>Category</label>
                  <select class="form-control" name="category">
                    <option value="Action">Action</option>
                    <option value="Racing">Racing</option>
                    <option value="Sports">Sports</option>
                    <option value="Arcade">Arcade</option>
                    <option value="Puzzle">Puzzle</option>
                    <option value="RPG">RPG</option>
                  </select>
                </div>
                <div class="form-group">
                  <label>Target Platform</label>
                  <select class="form-control" name="platform">
                    <option value="Both">Both Mobile & Desktop</option>
                    <option value="Mobile">Mobile Touch</option>
                    <option value="Desktop">Desktop Keyboard</option>
                  </select>
                </div>
              </div>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px;">
                <div class="form-group">
                  <label>File Size (MB)</label>
                  <input type="text" class="form-control" name="size" placeholder="e.g. 3.4 MB" value="3.5 MB">
                </div>
                <div class="form-group">
                  <label>Thumbnail Image URL</label>
                  <input type="url" class="form-control" name="thumb" placeholder="https://...">
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn-ghost modal-cancel-btn">Cancel</button>
              <button type="submit" class="btn-cta">Save Game</button>
            </div>
          </form>
        </div>
      `;

      document.body.appendChild(overlay);

      const close = () => overlay.remove();
      overlay.querySelector('.modal-close-btn').onclick = close;
      overlay.querySelector('.modal-cancel-btn').onclick = close;

      overlay.querySelector('#addGameForm').onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const newGame = {
          id: 'g_' + Date.now(),
          name: fd.get('name').trim(),
          publisher: fd.get('publisher').trim() || 'Community',
          category: fd.get('category'),
          platform: fd.get('platform'),
          size: fd.get('size').trim() || '2.0 MB',
          plays: 0,
          status: 'Active',
          thumb: fd.get('thumb').trim() || 'https://images.igdb.com/igdb/image/upload/t_cover_big/co294o.jpg'
        };

        const games = JarcadeAdmin.getGames();
        games.unshift(newGame);
        JarcadeAdmin.setStore(KEYS.GAMES, games);
        JarcadeAdmin.logActivity('fa-solid fa-plus', `New game added: <strong>${newGame.name}</strong> by Admin`, 'Admin', 'Game');
        JarcadeAdmin.showToast(`Game "${newGame.name}" added successfully!`, 'success');
        close();
        if (window.location.pathname.includes('games.html') && typeof window.renderGamesGrid === 'function') {
          window.renderGamesGrid();
        }
      };
    }
  };

  /* ── Initialize Store on Load ── */
  initStore();

  /* ── Setup Sidebar & UI Event Listeners ── */
  document.addEventListener('DOMContentLoaded', () => {
    // Update sidebar badges
    JarcadeAdmin.updateBadges();

    // Sidebar Toggle — desktop collapse / mobile slide-in
    const shell = document.querySelector('.admin-shell');
    const toggleBtn = document.getElementById('sidebarToggleBtn');

    if (toggleBtn && shell) {
      const isMobile = () => window.innerWidth <= 768;

      const savedState = localStorage.getItem('jarcade_admin_sidebar_collapsed');
      if (savedState === 'true' && !isMobile()) {
        shell.classList.add('sidebar-collapsed');
      }

      toggleBtn.addEventListener('click', () => {
        if (isMobile()) {
          shell.classList.toggle('mobile-open');
        } else {
          shell.classList.toggle('sidebar-collapsed');
          localStorage.setItem('jarcade_admin_sidebar_collapsed', shell.classList.contains('sidebar-collapsed'));
        }
      });

      // Close mobile sidebar when clicking the backdrop overlay
      shell.addEventListener('click', (e) => {
        if (isMobile() && shell.classList.contains('mobile-open')) {
          const sidebar = document.querySelector('.admin-sidebar');
          if (sidebar && !sidebar.contains(e.target) && e.target !== toggleBtn && !toggleBtn.contains(e.target)) {
            shell.classList.remove('mobile-open');
          }
        }
      });
    }

    // Ctrl+K Shortcut for Search
    const searchInput = document.getElementById('adminHeaderSearch');
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (searchInput) searchInput.focus();
      }
    });

    // Add Game Top Nav Button
    const addGameBtn = document.getElementById('headerAddGameBtn');
    if (addGameBtn) {
      addGameBtn.addEventListener('click', () => {
        JarcadeAdmin.openAddGameModal();
      });
    }

    window.addEventListener('jarcade:uploads-changed', () => {
      JarcadeAdmin.refreshUploadViews();
    });

    window.addEventListener('storage', (e) => {
      if (e.key === KEYS.UPLOADS || e.key === KEYS.TEST_QUEUE) {
        JarcadeAdmin.refreshUploadViews();
      }
    });
  });

})();
