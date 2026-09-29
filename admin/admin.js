/* ==========================================================================
   JARCADE ADMIN PANEL — SHARED LOGIC & DATA STORE (admin.js)
   ========================================================================== */

(function () {
  'use strict';

  /* ── Security: Enforce Admin Access ── */
  function enforceAdminAccess() {
    // TODO: Re-enable auth guard when ready.
    // Auth is temporarily disabled for development access.
    return true;

    /* --- Original auth guard (disabled) ---
    const currentPage = String(window.location.pathname || '').toLowerCase();
    const isTestPage = currentPage.includes('/admin/test.html') || currentPage.endsWith('/test.html');
    if (isTestPage) return true;

    try {
      const user = JSON.parse(localStorage.getItem('jarcadeUser') || 'null');
      const token = localStorage.getItem('jarcadeAuthToken');
      if (!token || !user) {
        window.location.replace('../login.html?redirect=admin');
        return false;
      }
      const role = String(user.role || '').toLowerCase();
      const isAdmin = role === 'admin' || role === 'super admin' || role === 'moderator' || role === 'super administrator';
      const email = String(user.email || '').toLowerCase();
      const defaultAdmins = ['admin@jarcade.com', 'michealshodipo56@gmail.com', 'alex@jarcade.com'];
      if (!isAdmin && !defaultAdmins.includes(email)) {
        window.location.replace('../dashboard.html');
        return false;
      }
    } catch (e) {
      window.location.replace('../login.html');
      return false;
    }
    return true;
    --- */
  }

  if (!enforceAdminAccess()) return;

  /* ── Store Keys ── */
  const KEYS = {
    GAMES: 'jarcade_admin_games',
    UPLOADS: 'jarcade_admin_uploads',
    REPORTS: 'jarcade_admin_reports',
    TEST_QUEUE: 'jarcade_admin_test_queue',
    ACTIVITY: 'jarcade_admin_activity',
    SETTINGS: 'jarcade_admin_settings',
  };

  /* ── Initial Seed Data ── */
  const SEED_GAMES = [];
  const SEED_UPLOADS = [];
  const SEED_REPORTS = [];
  const SEED_ACTIVITY = [];

  // In-memory caches from admin APIs (not localStorage)
  let usersCache = [];
  let uploadsCache = [];
  let reportsCache = [];
  let activityCache = [];
  let platformSettingsCache = {};

  const DEFAULT_PLATFORM_SETTINGS = {
    siteName: 'JARCADE',
    defaultLang: 'en',
    siteDesc: 'Play classic J2ME Java mobile games online directly in your browser. Relive retro mobile gaming memories with full emulator support.',
    maintenanceMode: false,
    maxUploadSizeMB: 25,
    allowedExts: '.jar, .zip',
    autoApprove: false,
    requireThumb: true,
    defaultResolution: '240x320',
    virtualKeyStyle: 'numpad',
    audioEnabled: true,
    fpsLimiter: true,
    adminEmail: 'admin@jarcade.com',
    twoFactorEnabled: true,
  };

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

  const DEFAULT_PLATFORM_GAMES = [
    { id: 'g1', name: 'God of War', publisher: 'Gameloft / Sony', category: 'Action', size: '1.2 MB', platform: 'Both', plays: 1240, status: 'Active', thumb: 'https://i.ytimg.com/vi/Lu4tU-phRtQ/hq720.jpg?sqp=-oaymwEhCK4FEIIDSFryq4qpAxMIARUAAAAAGAElAADIQj0AgKJD&rs=AOn4CLAOKftHsKRXybQ4JtWlNtNbmCffTA', jar: 'godofwar2.jar', canvasSize: 'size-240x320' },
    { id: 'g2', name: 'Gangstar Rio: City of Saints', publisher: 'Gameloft', category: 'Action', size: '2.8 MB', platform: 'Mobile', plays: 850, status: 'Active', thumb: 'https://upload.wikimedia.org/wikipedia/en/7/75/Gangstar_Rio_City_of_Saints.png', jar: 'gangstar_rio_city_touch_480x800.jar', canvasSize: 'size-480x800' },
    { id: 'g3', name: 'The Dark Knight Rises', publisher: 'Gameloft', category: 'Action', size: '1.5 MB', platform: 'Both', plays: 2100, status: 'Active', thumb: 'https://townsquare.media/site/442/files/2012/05/tdk-poster-1.jpg?w=780&q=75', jar: 'batmannoki_8Qi8Psx7.jar', canvasSize: 'size-240x320' },
    { id: 'g4', name: 'PES 2020 Real Football', publisher: 'EA Mobile / Konami', category: 'Sports', size: '1.1 MB', platform: 'Both', plays: 1400, status: 'Active', thumb: '../images/images (5).jfif', jar: 'pes2020.jar', canvasSize: 'size-240x320' },
    { id: 'g5', name: 'Asphalt 6: Adrenaline', publisher: 'Gameloft', category: 'Racing', size: '3.4 MB', platform: 'Both', plays: 5500, status: 'Active', thumb: '../images/images (6).jfif', jar: 'asphalt_6_adrenalin_480x800_260848.jar', canvasSize: 'size-480x800' },
    { id: 'g6', name: 'Bounce Tales', publisher: 'Nokia', category: 'Arcade', size: '0.8 MB', platform: 'Both', plays: 4300, status: 'Active', thumb: '../images/icon.webp', jar: 'BounceTales_both.jar', canvasSize: 'size-240x320' },
    { id: 'g7', name: 'Plants vs Zombies', publisher: 'PopCap Games', category: 'Puzzle', size: '2.1 MB', platform: 'Both', plays: 3200, status: 'Active', thumb: '../images/icon.webp', jar: 'pvz.jar', canvasSize: 'size-240x320' },
    { id: 'g8', name: "Assassin's Creed", publisher: 'Gameloft', category: 'Action', size: '2.5 MB', platform: 'Both', plays: 1800, status: 'Active', thumb: "../images/Assassin's_Creed.webp", jar: 'assassins_creed_258756.jar', canvasSize: 'size-480x800' }
  ];

  /* ── Store Management Helpers ── */
  function setStore(key, data) {
    if (key === 'jarcade_admin_uploads' || key === KEYS.UPLOADS) {
      uploadsCache = Array.isArray(data) ? data.slice() : [];
      return;
    }
    if (key === 'jarcade_admin_reports' || key === KEYS.REPORTS) {
      reportsCache = Array.isArray(data) ? data.slice() : [];
      return;
    }
    if (key === 'jarcade_admin_activity' || key === KEYS.ACTIVITY) {
      activityCache = Array.isArray(data) ? data.slice() : [];
      return;
    }
    if (key === 'jarcade_admin_settings' || key === KEYS.SETTINGS) {
      platformSettingsCache = data && typeof data === 'object' ? data : {};
      return;
    }
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch (e) {}
  }

  function getStore(key, defaultData) {
    if (key === 'jarcade_admin_uploads' || key === KEYS.UPLOADS) {
      return Array.isArray(uploadsCache) ? uploadsCache.slice() : (defaultData || []);
    }
    if (key === 'jarcade_admin_reports' || key === KEYS.REPORTS) {
      return Array.isArray(reportsCache) ? reportsCache.slice() : (defaultData || []);
    }
    if (key === 'jarcade_admin_activity' || key === KEYS.ACTIVITY) {
      return Array.isArray(activityCache) ? activityCache.slice() : (defaultData || []);
    }
    if (key === 'jarcade_admin_settings' || key === KEYS.SETTINGS) {
      return { ...DEFAULT_PLATFORM_SETTINGS, ...platformSettingsCache };
    }
    try {
      const data = localStorage.getItem(key);
      return data ? JSON.parse(data) : defaultData;
    } catch (e) {
      return defaultData;
    }
  }

  function adminApiBase() {
    return (window.JarcadeAuth?.API_BASE || window.JARCADE_API_URL || 'https://jarcade-backend.onrender.com/api').replace(/\/$/, '');
  }

  function adminAuthHeaders(extra) {
    return {
      Authorization: `Bearer ${localStorage.getItem('jarcadeAuthToken') || ''}`,
      Accept: 'application/json',
      ...(extra || {}),
    };
  }

  function initStore() {
    // Only initialize local test queue defaults. Uploads/reports/users/activity/settings come from the API.
    if (!localStorage.getItem(KEYS.TEST_QUEUE)) setStore(KEYS.TEST_QUEUE, []);
  }

  /* ── Global API Methods ── */
  window.JarcadeAdmin = {
    KEYS,
    getStore,
    setStore,
    
    // Quick Data Accessors
    getGames() {
      const customStore = getStore(KEYS.GAMES, null);
      if (customStore && Array.isArray(customStore) && customStore.length > 0) {
        return customStore;
      }
      const uploads = this.getUploads();
      const approved = uploads.filter(u => u.status === 'Approved').map(u => ({
        id: u.id,
        name: u.name,
        publisher: u.publisher || 'Community',
        category: u.category || 'Arcade',
        size: u.size || '3.0 MB',
        platform: u.platform === 'mobile' ? 'Mobile' : (u.platform === 'desktop' ? 'Desktop' : 'Both'),
        plays: u.plays || 0,
        status: 'Active',
        thumb: u.thumb || '../images/icon.webp',
        jar: u.fileName || '',
        canvasSize: u.canvasSize || 'size-240x320'
      }));

      // Combine platform defaults with approved uploads, avoiding duplicate IDs
      const combined = [...DEFAULT_PLATFORM_GAMES];
      approved.forEach(app => {
        if (!combined.some(g => g.id === app.id)) {
          combined.push(app);
        }
      });
      return combined;
    },

    getUploads() {
      return Array.isArray(uploadsCache) ? uploadsCache.slice() : [];
    },

    async loadServerUploads() {
      try {
        const games = window.JarcadeStorage?.listUploads
          ? await window.JarcadeStorage.listUploads('all')
          : [];
        const mapped = (games || []).map((g) => ({
          id: g.id,
          name: g.name,
          publisher: g.publisher || 'Community',
          uploader: g.userId || g.user_id || 'User',
          category: g.category || 'Arcade',
          uploadedAt: g.createdAt ? new Date(g.createdAt).toLocaleDateString() : 'Recently',
          size: g.fileSize || g.file_size
            ? ((g.fileSize || g.file_size) / (1024 * 1024)).toFixed(1) + ' MB'
            : '2.5 MB',
          fileSize: g.fileSize || g.file_size || 0,
          status: g.status === 'approved' ? 'Approved' : (g.status === 'rejected' ? 'Rejected' : 'Pending'),
          thumb: g.thumbnail || '../images/icon.webp',
          fileName: g.fileName || g.file_name || '',
          storageKey: g.storageKey || g.storage_key || '',
          storageUrl: g.storageUrl || g.storage_url || '',
          platform: g.platform || '',
          canvasSize: g.canvasSize || g.canvas_size || '',
          touch: typeof g.touch === 'boolean' ? g.touch : null,
          controls: Array.isArray(g.controls) ? g.controls : [],
          rejectionReason: g.rejectionReason || g.rejection_reason || '',
        }));
        uploadsCache = mapped;
        this.refreshUploadViews();
      } catch (e) {
        console.error('loadServerUploads error:', e);
      }
    },

    getUsers() {
      return Array.isArray(usersCache) ? usersCache.slice() : [];
    },

    async loadServerUsers() {
      try {
        const apiBase = (window.JarcadeAuth?.API_BASE || window.JARCADE_API_URL || 'https://jarcade-backend.onrender.com/api').replace(/\/$/, '');
        const res = await fetch(`${apiBase}/admin/users`, {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('jarcadeAuthToken') || ''}`,
            'Accept': 'application/json',
          }
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          this.showToast?.(err.error || 'Could not load users from the server', 'danger');
          return;
        }
        const data = await res.json();
        if (Array.isArray(data.users)) {
          usersCache = data.users.map(u => ({
            id: u.id,
            username: u.display || (u.email ? u.email.split('@')[0] : 'User'),
            email: u.email,
            role: u.role || 'User',
            dateJoined: u.joinedAt ? new Date(u.joinedAt).toLocaleDateString() : 'Recently',
            lastActive: u.lastActive || 'Just now',
            gamesPlayed: u.gamesPlayed || 0,
            playTimeHours: u.playTimeHours || 0.0,
            gamesUploaded: u.gamesUploaded || 0,
            status: u.status || 'Active',
            avatar: u.initials || 'JA',
            friends: Array.isArray(u.friends) ? u.friends : [],
            friendsCount: typeof u.friendsCount === 'number' ? u.friendsCount : (Array.isArray(u.friends) ? u.friends.length : 0),
          }));
          if (typeof window.renderUsersTable === 'function') window.renderUsersTable();
          if (typeof window.renderAdminDashboardStats === 'function') window.renderAdminDashboardStats();
          this.updateBadges();
        }
      } catch (e) {
        console.error('loadServerUsers error:', e);
        this.showToast?.('Could not load users from the server', 'danger');
      }
    },

    getReports() {
      return Array.isArray(reportsCache) ? reportsCache.slice() : [];
    },

    async loadServerReports() {
      try {
        const res = await fetch(`${adminApiBase()}/admin/reports`, {
          headers: adminAuthHeaders()
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.reports)) {
            reportsCache = data.reports.map(r => ({
              id: r.id,
              gameId: r.gameId,
              gameName: r.gameName || 'Unknown Game',
              reportedBy: r.userId || 'User',
              complaint: r.details || 'No details provided.',
              category: r.reason || 'Other',
              dateReported: r.createdAt ? new Date(r.createdAt).toLocaleDateString() : 'Recently',
              status: r.status === 'under review' ? 'Under Review' : (String(r.status || 'open')[0].toUpperCase() + String(r.status || 'open').slice(1))
            }));
            this.updateBadges();
            if (typeof window.renderReportsTable === 'function') window.renderReportsTable();
          }
        }
      } catch (e) {
        console.error('loadServerReports error:', e);
      }
    },

    async updateReportStatus(id, status) {
      try {
        const dbStatus = String(status).toLowerCase();
        const res = await fetch(`${window.JARCADE_API_URL || 'https://jarcade-backend.onrender.com/api'}/admin/reports/${id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('jarcadeAuthToken') || ''}`
          },
          body: JSON.stringify({ status: dbStatus })
        });
        if (res.ok) {
          this.showToast(`Report status updated to ${status}`, 'success');
          await this.loadServerReports();
        } else {
          const err = await res.json().catch(() => ({}));
          this.showToast(err.error || 'Failed to update report status', 'danger');
        }
      } catch (e) {
        this.showToast('Network error updating report', 'danger');
      }
    },

    async changeUserRole(id, role) {
      try {
        const res = await fetch(`${window.JARCADE_API_URL || 'https://jarcade-backend.onrender.com/api'}/admin/users/${id}/role`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('jarcadeAuthToken') || ''}`
          },
          body: JSON.stringify({ role })
        });
        if (res.ok) {
          this.showToast(`Updated role for user`, 'success');
          await this.loadServerUsers();
        } else {
          const err = await res.json().catch(() => ({}));
          this.showToast(err.error || 'Failed to update user role', 'danger');
        }
      } catch (e) {
        this.showToast('Network error updating user role', 'danger');
      }
    },

    async changeUserStatus(id, status) {
      try {
        const res = await fetch(`${window.JARCADE_API_URL || 'https://jarcade-backend.onrender.com/api'}/admin/users/${id}/status`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('jarcadeAuthToken') || ''}`
          },
          body: JSON.stringify({ status })
        });
        if (res.ok) {
          this.showToast(`User status updated to ${status}`, status === 'Active' ? 'success' : 'danger');
          await this.loadServerUsers();
        } else {
          const err = await res.json().catch(() => ({}));
          this.showToast(err.error || 'Failed to update user status', 'danger');
        }
      } catch (e) {
        this.showToast('Network error updating user status', 'danger');
      }
    },

    async apiDeleteUser(id) {
      try {
        const res = await fetch(`${window.JARCADE_API_URL || 'https://jarcade-backend.onrender.com/api'}/admin/users/${id}`, {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('jarcadeAuthToken') || ''}`
          }
        });
        if (res.ok) {
          this.showToast(`User account deleted`, 'danger');
          await this.loadServerUsers();
        } else {
          const err = await res.json().catch(() => ({}));
          this.showToast(err.error || 'Failed to delete user account', 'danger');
        }
      } catch (e) {
        this.showToast('Network error deleting user account', 'danger');
      }
    },

    getActivity() {
      return Array.isArray(activityCache) ? activityCache.slice() : [];
    },

    getSettings() {
      return { ...SEED_SETTINGS, platform: { ...DEFAULT_PLATFORM_SETTINGS, ...platformSettingsCache } };
    },

    getPlatformSettings() {
      return { ...DEFAULT_PLATFORM_SETTINGS, ...platformSettingsCache };
    },

    async loadServerActivity() {
      try {
        const res = await fetch(`${adminApiBase()}/admin/activity`, { headers: adminAuthHeaders() });
        if (!res.ok) return;
        const data = await res.json();
        activityCache = Array.isArray(data.activity) ? data.activity : [];
        if (typeof window.renderActivityTable === 'function') window.renderActivityTable();
        if (typeof window.renderAdminDashboardActivity === 'function') window.renderAdminDashboardActivity();
      } catch (e) {
        console.error('loadServerActivity error:', e);
      }
    },

    async loadServerSettings() {
      try {
        const res = await fetch(`${adminApiBase()}/admin/settings`, { headers: adminAuthHeaders() });
        if (!res.ok) return;
        const data = await res.json();
        platformSettingsCache = data.settings && typeof data.settings === 'object' ? data.settings : {};
        if (typeof window.applyAdminSettingsForm === 'function') window.applyAdminSettingsForm();
      } catch (e) {
        console.error('loadServerSettings error:', e);
      }
    },

    async savePlatformSettings(prefs) {
      const next = { ...DEFAULT_PLATFORM_SETTINGS, ...platformSettingsCache, ...(prefs || {}) };
      const res = await fetch(`${adminApiBase()}/admin/settings`, {
        method: 'PUT',
        headers: adminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(next),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Could not save settings');
      }
      platformSettingsCache = next;
      return next;
    },

    getTestQueue() {
      if (window.JarcadeTestLab?.getAll) return JarcadeTestLab.getAll();
      return getStore(KEYS.TEST_QUEUE, []);
    },

    recordPlay(gameId) {
      const games = this.getGames();
      const g = games.find(x => x.id === gameId);
      if (g) {
        g.plays = (g.plays || 0) + 1;
        this.setStore(KEYS.GAMES, games);
        this.logActivity('fa-solid fa-play', `Game played: <strong>${g.name}</strong>`, 'Admin', 'Game');
      }
    },

    async clearActivity() {
      try {
        const res = await fetch(`${adminApiBase()}/admin/activity`, {
          method: 'DELETE',
          headers: adminAuthHeaders(),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          this.showToast(err.error || 'Could not clear activity', 'danger');
          return;
        }
        activityCache = [];
        this.showToast('Activity log cleared', 'success');
        this.updateBadges();
        if (typeof window.renderActivityTable === 'function') window.renderActivityTable();
      } catch (e) {
        this.showToast('Network error clearing activity', 'danger');
      }
    },

    removeUploadEntry(id) {
      uploadsCache = this.getUploads().filter((u) => u.id !== id);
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
      activityCache = [newLog, ...activityCache];
      this.updateBadges();
      fetch(`${adminApiBase()}/admin/activity`, {
        method: 'POST',
        headers: adminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          icon: newLog.icon,
          iconBg: newLog.iconBg,
          iconColor: newLog.iconColor,
          desc: newLog.desc,
          user: newLog.user,
          category: newLog.category,
        }),
      }).then((res) => res.ok ? res.json() : null).then((data) => {
        if (data?.activity?.id) {
          activityCache = activityCache.map((l) => (l.id === newLog.id ? { ...l, id: data.activity.id, time: data.activity.time || l.time } : l));
        }
      }).catch(() => {});
      if (typeof window.renderActivityTable === 'function') window.renderActivityTable();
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

    async publishGameToPlatform(gameId, customMeta = {}) {
      const adminUploads = this.getUploads();
      const uploadItem = adminUploads.find(u => u.id === gameId);
      const testQueue = this.getTestQueue();
      const testItem = testQueue.find(t => t.id === gameId);
      const item = testItem || uploadItem || {};
      const name = customMeta.name || item.name || 'Published Game';

      try {
        if (window.JarcadeStorage?.approveUpload) {
          await window.JarcadeStorage.approveUpload(gameId, customMeta.platform || item.platform || '');
        } else {
          const res = await fetch(`${adminApiBase()}/uploads/${encodeURIComponent(gameId)}/approve`, {
            method: 'POST',
            headers: adminAuthHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ platform: customMeta.platform || item.platform || '' }),
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Could not approve upload');
          }
        }
        await this.loadServerUploads();
        const platform = customMeta.platform || item.platform || 'Both';
        const platformKey = String(platform).toLowerCase();
        const devices = platformKey === 'both'
          ? ['mobile', 'desktop']
          : [platformKey === 'mobile' ? 'mobile' : 'desktop'];
        const canvasSize = customMeta.canvasSize || item.canvasSize || 'size-no';
        const sizeMatch = String(canvasSize).match(/(\d+)x(\d+)/);
        const touch = typeof customMeta.touch === 'boolean'
          ? customMeta.touch
          : (typeof item.touch === 'boolean' ? item.touch : platformKey === 'mobile');
        const catalogRecord = {
          id: customMeta.id || item.id || gameId,
          name,
          jar: customMeta.fileName || item.fileName || '',
          className: customMeta.className || item.className || '',
          canvasSize,
          resolution: sizeMatch ? { width: Number(sizeMatch[1]), height: Number(sizeMatch[2]) } : null,
          fileSizeBytes: Number(customMeta.fileSize || item.fileSize || 0),
          touch,
          controls: touch ? ['touch', 'mouse'] : ['keyboard', 'gamepad', 'virtual-keypad'],
          devices,
          status: 'active',
          launchBehavior: devices.length > 1 ? 'auto-device' : 'device-picker',
          category: customMeta.category || item.category || 'general',
          publisher: customMeta.publisher || item.publisher || 'Community',
          thumb: customMeta.thumbnail || item.thumb || item.thumbnail || '../images/icon.webp',
          desc: customMeta.description || item.description || 'Community-published J2ME game.',
          publishedAt: new Date().toISOString(),
        };
        try {
          const key = 'jarcade_published_catalog_records';
          const records = JSON.parse(localStorage.getItem(key) || '[]');
          const next = Array.isArray(records) ? records.filter((record) => record.id !== catalogRecord.id && record.jar !== catalogRecord.jar) : [];
          next.push(catalogRecord);
          localStorage.setItem(key, JSON.stringify(next));
        } catch (_) {}
        this.logActivity('fa-solid fa-rocket', `Game published to main platform: <strong>${name}</strong>`, 'Admin', 'Game');
        this.showToast(`"${name}" is live on main platform!`, 'success');
        window.dispatchEvent(new CustomEvent('jarcade:uploads-changed'));
        this.refreshUploadViews();
        return { id: gameId, name, status: 'Approved' };
      } catch (e) {
        this.showToast(e.message || 'Could not publish game', 'danger');
        return null;
      }
    },

    async unpublishGameFromPlatform(gameId) {
      const found = this.getUploads().find(u => u.id === gameId);
      const name = found?.name || gameId;
      this.showToast('To remove a live upload, use Reject on the Uploads page (keeps the audit trail).', 'info');
      this.logActivity('fa-solid fa-eye-slash', `Unpublish requested for <strong>${name}</strong>`, 'Admin', 'Game');
    },

    openPublishGameModal() {
      const existing = document.getElementById('publishGameModalOverlay');
      if (existing) existing.remove();

      const overlay = document.createElement('div');
      overlay.className = 'modal-overlay active';
      overlay.id = 'publishGameModalOverlay';
      overlay.innerHTML = `
        <div class="admin-modal publish-modal-container">
          <div class="modal-header">
            <h3 class="modal-title"><i class="fa-solid fa-rocket" style="color:var(--accent);"></i> Publish Game to Main Platform</h3>
            <button type="button" class="modal-close-btn">&times;</button>
          </div>
          
          <div class="publish-tabs" role="tablist">
            <button type="button" class="publish-tab active" data-tab="working"><i class="fa-solid fa-gamepad"></i> Tested & Working Games</button>
            <button type="button" class="publish-tab" data-tab="upload"><i class="fa-solid fa-cloud-arrow-up"></i> Direct JAR Upload & Publish</button>
          </div>

          <div class="modal-body" style="padding-top:16px;">
            <!-- TAB 1: WORKING GAMES LIST -->
            <div id="publishTabWorking" class="publish-tab-content">
              <div class="publish-search-bar">
                <i class="fa-solid fa-magnifying-glass" style="color:var(--text-dim);"></i>
                <input type="search" id="publishSearchInput" placeholder="Filter working games by name or category...">
              </div>
              <div class="publish-game-list" id="publishGameList"></div>
            </div>

            <!-- TAB 2: UPLOAD & PUBLISH -->
            <div id="publishTabUpload" class="publish-tab-content" style="display:none;">
              <form id="publishDirectForm">
                <div class="form-group">
                  <label>Select .JAR File *</label>
                  <input type="file" id="publishFile" accept=".jar" class="form-control" required>
                  <small id="publishScanStatus" style="display:block; margin-top:6px; color:var(--accent); font-size:0.8rem;"></small>
                </div>
                <div class="form-group">
                  <label>Game Title *</label>
                  <input type="text" class="form-control" name="name" id="publishName" required placeholder="e.g. Asphalt 6: Adrenaline">
                </div>
                <div class="form-group">
                  <label>Publisher / Developer</label>
                  <input type="text" class="form-control" name="publisher" placeholder="e.g. Gameloft, EA Mobile">
                </div>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px;">
                  <div class="form-group">
                    <label>Category</label>
                    <select class="form-control" name="category" id="publishCategory">
                      <option value="action">Action</option>
                      <option value="racing">Racing</option>
                      <option value="sports">Sports</option>
                      <option value="arcade">Arcade</option>
                      <option value="puzzle">Puzzle</option>
                      <option value="rpg">RPG</option>
                      <option value="shooting">Shooting</option>
                      <option value="adventure">Adventure</option>
                      <option value="strategy">Strategy</option>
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
                <div class="form-group">
                  <label>Control Type</label>
                  <select class="form-control" name="touch">
                    <option value="true">Touch game</option>
                    <option value="false">Non-touch / keypad game</option>
                  </select>
                </div>
                <div class="form-group">
                  <label>Description</label>
                  <textarea class="form-control" name="description" rows="2" placeholder="Brief description of the game..."></textarea>
                </div>
                <div class="modal-footer" style="padding-left:0; padding-right:0; padding-bottom:0;">
                  <button type="button" class="btn-ghost modal-cancel-btn">Cancel</button>
                  <button type="submit" class="btn-cta" id="publishSubmitBtn"><i class="fa-solid fa-rocket"></i> Publish to Main Platform</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      `;

      document.body.appendChild(overlay);

      const close = () => overlay.remove();
      overlay.querySelector('.modal-close-btn').onclick = close;
      overlay.querySelectorAll('.modal-cancel-btn').forEach(btn => btn.onclick = close);

      const tabs = overlay.querySelectorAll('.publish-tab');
      const tabWorking = overlay.querySelector('#publishTabWorking');
      const tabUpload = overlay.querySelector('#publishTabUpload');

      tabs.forEach(t => {
        t.addEventListener('click', () => {
          tabs.forEach(tab => tab.classList.remove('active'));
          t.classList.add('active');
          const target = t.dataset.tab;
          if (target === 'working') {
            tabWorking.style.display = 'block';
            tabUpload.style.display = 'none';
          } else {
            tabWorking.style.display = 'none';
            tabUpload.style.display = 'block';
          }
        });
      });

      const renderWorkingList = () => {
        const query = (overlay.querySelector('#publishSearchInput')?.value || '').toLowerCase().trim();
        const listEl = overlay.querySelector('#publishGameList');
        
        let allGames = JarcadeAdmin.getUploads().map((au) => ({
          id: au.id,
          name: au.name,
          publisher: au.publisher,
          category: au.category,
          size: au.size,
          status: au.status,
          fileName: au.fileName,
          fileSize: au.fileSize,
          platform: au.platform,
          canvasSize: au.canvasSize,
          touch: au.touch,
          thumbnail: au.thumb || au.thumbnail || '../images/icon.webp'
        }));

        const testQueue = JarcadeAdmin.getTestQueue();
        testQueue.forEach((t) => {
          if (!allGames.some((g) => g.id === t.id)) {
            allGames.push({
              id: t.id,
              name: t.name,
              publisher: t.publisher || 'Community',
              category: t.category || 'arcade',
              size: t.size || '',
              status: t.working ? 'Approved' : 'Pending',
              fileName: t.fileName || t.jarFile || '',
              fileSize: t.fileSize || 0,
              platform: t.platform || 'Both',
              canvasSize: t.canvasSize || '',
              touch: typeof t.touch === 'boolean' ? t.touch : null,
              thumbnail: t.thumb || '../images/icon.webp',
            });
          }
        });
        const seedGames = JarcadeAdmin.getGames();
        seedGames.forEach(sg => {
          if (!allGames.some(g => g.id === sg.id || g.name === sg.name)) {
            allGames.push({
              id: sg.id,
              name: sg.name,
              publisher: sg.publisher,
              category: sg.category,
              size: sg.size,
              status: 'Approved',
              thumbnail: sg.thumb
            });
          }
        });

        if (query) {
          allGames = allGames.filter(g => (g.name || '').toLowerCase().includes(query) || (g.category || '').toLowerCase().includes(query));
        }

        if (!allGames.length) {
          listEl.innerHTML = `<div style="text-align:center; padding:30px; color:var(--text-dim);">No matching games found.</div>`;
          return;
        }

        listEl.innerHTML = allGames.map(g => {
          const isPub = String(g.status || '').toLowerCase() === 'approved';
          const thumb = g.thumbnail || g.thumb || '../images/icon.webp';
          return `
            <div class="publish-game-row">
              <img src="${thumb}" alt="" class="publish-game-thumb" onerror="this.src='../images/icon.webp'">
              <div class="publish-game-info">
                <div class="publish-game-title">${g.name || 'Untitled Game'}</div>
                <div class="publish-game-sub">
                  <span>${g.publisher || 'Community'}</span> · 
                  <span class="badge badge-blue">${g.category || 'Arcade'}</span> · 
                  <span>${g.size || '3.0 MB'}</span>
                </div>
              </div>
              <div class="publish-game-actions">
                ${isPub 
                  ? `<span class="status-pill status-active"><i class="fa-solid fa-circle-check"></i> Published</span>
                     <button type="button" class="btn-sm btn-danger" onclick="JarcadeAdmin.unpublishGameFromPlatform('${g.id}'); JarcadeAdmin.openPublishGameModal();"><i class="fa-solid fa-ban"></i> Unpublish</button>`
                  : `<span class="status-pill status-ready"><i class="fa-solid fa-circle-play"></i> Tested</span>
                     <button type="button" class="btn-sm btn-cta" onclick="JarcadeAdmin.publishGameToPlatform('${g.id}'); JarcadeAdmin.openPublishGameModal();"><i class="fa-solid fa-rocket"></i> Publish</button>`
                }
                ${window.JarcadeUploads?.play ? `<button type="button" class="btn-sm btn-ghost" onclick="JarcadeUploads.play('${g.id}')"><i class="fa-solid fa-play"></i> Test</button>` : ''}
              </div>
            </div>
          `;
        }).join('');
      };

      renderWorkingList();

      const searchInput = overlay.querySelector('#publishSearchInput');
      if (searchInput) searchInput.addEventListener('input', renderWorkingList);

      const fileInput = overlay.querySelector('#publishFile');
      const scanStatus = overlay.querySelector('#publishScanStatus');
      let validatedFile = null;

      fileInput.addEventListener('change', async () => {
        const file = fileInput.files[0];
        if (!file) return;

        scanStatus.style.color = 'var(--accent)';
        scanStatus.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Scanning JAR for virus signatures & validating...';

        if (window.JarcadeJarValidator?.validateJar) {
          const res = await window.JarcadeJarValidator.validateJar(file);
          if (!res.valid) {
            scanStatus.style.color = 'var(--red)';
            scanStatus.innerHTML = `<i class="fa-solid fa-circle-xmark"></i> ${res.error}`;
            validatedFile = null;
            return;
          }
          scanStatus.style.color = 'var(--green)';
          scanStatus.innerHTML = `<i class="fa-solid fa-shield-halved"></i> Security Scan Passed! File is clean & safe.`;
          validatedFile = file;

          if (res.manifest) {
            if (res.manifest['MIDlet-Name']) {
              overlay.querySelector('#publishName').value = res.manifest['MIDlet-Name'];
            }
          }
        } else {
          scanStatus.style.color = 'var(--green)';
          scanStatus.innerHTML = `<i class="fa-solid fa-circle-check"></i> File loaded successfully (${(file.size / (1024*1024)).toFixed(1)} MB)`;
          validatedFile = file;
        }
      });

      overlay.querySelector('#publishDirectForm').onsubmit = async (e) => {
        e.preventDefault();
        const file = fileInput.files[0] || validatedFile;
        if (!file) {
          JarcadeAdmin.showToast('Please select a valid .jar file', 'danger');
          return;
        }

        const fd = new FormData(e.target);
        const gameData = {
          name: fd.get('name').trim(),
          publisher: fd.get('publisher').trim() || 'Admin Published',
          category: fd.get('category'),
          platform: fd.get('platform'),
          touch: fd.get('touch') === 'true',
          description: fd.get('description').trim() || 'Working J2ME game published by Admin.',
          fileName: file.name,
          fileSize: file.size,
          status: 'Approved'
        };

        const submitBtn = overlay.querySelector('#publishSubmitBtn');
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Publishing...';

        try {
          if (window.JarcadeUploads?.addUpload) {
            const entry = await window.JarcadeUploads.addUpload(gameData, file);
            await JarcadeAdmin.publishGameToPlatform(entry.id, { ...gameData, ...entry });
          } else {
            const newId = 'up-' + Date.now();
            await JarcadeAdmin.publishGameToPlatform(newId, { ...gameData, id: newId });
          }
          close();
        } catch(err) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = '<i class="fa-solid fa-rocket"></i> Publish to Main Platform';
          JarcadeAdmin.showToast(err.message || 'Could not publish game', 'danger');
        }
      };
    },

    // "+ Add Game" backward compatibility fallback
    openAddGameModal() {
      this.openPublishGameModal();
    }
  };

  /* ── Initialize Store on Load ── */
  initStore();

  /* ── Setup Sidebar & UI Event Listeners ── */
  document.addEventListener('DOMContentLoaded', () => {
    // Clear legacy localStorage caches; live data is loaded from the API
    localStorage.removeItem(KEYS.REPORTS);
    localStorage.removeItem(KEYS.UPLOADS);
    localStorage.removeItem(KEYS.ACTIVITY);
    localStorage.removeItem(KEYS.SETTINGS);
    localStorage.removeItem('jarcade_all_users');
    localStorage.removeItem('jarcade_admin_users');
    localStorage.removeItem('jarcadeUploadedGames');
    usersCache = [];
    uploadsCache = [];
    reportsCache = [];
    activityCache = [];
    platformSettingsCache = {};

    // Update sidebar badges
    JarcadeAdmin.updateBadges();
    JarcadeAdmin.loadServerUploads();
    JarcadeAdmin.loadServerUsers();
    JarcadeAdmin.loadServerReports();
    JarcadeAdmin.loadServerActivity();
    JarcadeAdmin.loadServerSettings();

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

    // Publish Game Top Nav Button
    const addGameBtn = document.getElementById('headerAddGameBtn');
    if (addGameBtn) {
      addGameBtn.addEventListener('click', () => {
        JarcadeAdmin.openPublishGameModal();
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
