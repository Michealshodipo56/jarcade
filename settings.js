/**
 * JARCADE — Settings page
 * Preference toggles sync via GET/PUT /api/settings (profile bio uses existing auth API).
 */
(function () {
  'use strict';

  const DEFAULTS = (window.JarcadeSettings && window.JarcadeSettings.defaults) || {
    sound: true,
    gamepad: true,
    autoResize: true,
    particles: true,
    reduceMotion: false,
    activityAlerts: true,
    privateUploads: false,
    privatePlayHistory: false,
  };

  let saveTimer = null;

  function $(id) {
    return document.getElementById(id);
  }

  function ready(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn);
    } else {
      fn();
    }
  }

  function notify(message, type) {
    if (typeof window.showNotification === 'function') {
      window.showNotification(message, type);
      return;
    }
    console.log(message);
  }

  function isLoggedIn() {
    return !!(window.JarcadeAuth?.getToken?.() && window.JarcadeAuth?.getUser?.()?.id);
  }

  function loadSettings() {
    return window.JarcadeAuth?.getClientSettings?.() || window.JarcadeSettings?.get?.() || { ...DEFAULTS };
  }

  async function syncFromServer() {
    if (window.JarcadeAuth?.syncSettingsFromServer) {
      return window.JarcadeAuth.syncSettingsFromServer();
    }
    if (window.JarcadeSettings?.syncFromServer) {
      return window.JarcadeSettings.syncFromServer();
    }
    return loadSettings();
  }

  function saveSettings(next) {
    const merged = { ...DEFAULTS, ...next };
    window.dispatchEvent(new CustomEvent('jarcade:settings-changed', { detail: merged }));
    if (!isLoggedIn()) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      window.JarcadeAuth.saveSettings(merged).catch(() => {
        notify('Could not sync settings — please try again', 'error');
      });
    }, 250);
  }

  function flashSaved() {
    const hint = $('settingsSaveHint');
    if (!hint) return;
    hint.textContent = 'Saved';
    hint.classList.add('is-saved');
    clearTimeout(flashSaved._t);
    flashSaved._t = setTimeout(() => {
      hint.textContent = 'Changes save automatically';
      hint.classList.remove('is-saved');
    }, 1400);
  }

  function applyExperience(settings) {
    document.body.classList.toggle('reduce-motion', !!settings.reduceMotion);
    const canvas = $('dashParticleCanvas');
    const vignette = document.querySelector('.dash-vignette');
    if (!settings.particles) {
      if (canvas) canvas.style.display = 'none';
      if (vignette) vignette.style.display = 'none';
      return;
    }
    if (canvas) canvas.style.display = '';
    if (vignette) vignette.style.display = '';
    if (window.JarcadeDashParticles && canvas && !canvas.dataset.particlesOn) {
      window.JarcadeDashParticles.init('dashParticleCanvas');
      canvas.dataset.particlesOn = '1';
    }
  }

  function syncToggles(settings) {
    document.querySelectorAll('.settings-toggle[data-key]').forEach((input) => {
      const key = input.dataset.key;
      input.checked = !!settings[key];
    });
  }

  function wireToggles() {
    document.querySelectorAll('.settings-toggle[data-key]').forEach((input) => {
      input.addEventListener('change', () => {
        if (!isLoggedIn()) {
          input.checked = !!loadSettings()[input.dataset.key];
          notify('Sign in to save settings', 'info');
          return;
        }
        const settings = loadSettings();
        settings[input.dataset.key] = input.checked;
        saveSettings(settings);
        applyExperience(settings);
        if (input.dataset.key === 'privateUploads') {
          window.dispatchEvent(new CustomEvent('jarcade:uploads-changed'));
        }
        if (input.dataset.key === 'activityAlerts') {
          window.JarcadeNotifInbox?.syncBadge?.();
        }
        flashSaved();
      });
    });
  }

  function displayName(user) {
    return user?.display || user?.email?.split('@')[0] || 'Player';
  }

  function applyPhoto(el, user) {
    if (!el) return;
    const span = el.querySelector('span');
    if (user?.avatarUrl) {
      el.style.backgroundImage = `url("${user.avatarUrl}")`;
      el.classList.add('has-photo');
      if (span) span.hidden = true;
    } else {
      el.style.backgroundImage = '';
      el.classList.remove('has-photo');
      if (span) {
        span.hidden = false;
        span.textContent = loggedInInitials(user);
      }
    }
  }

  function loggedInInitials(user) {
    if (!user) return 'JA';
    return user.initials || displayName(user).replace(/[^a-zA-Z0-9]/g, '').slice(0, 2).toUpperCase() || 'JA';
  }

  function syncAccount() {
    const user = window.JarcadeAuth?.getUser?.() || null;
    const loggedIn = !!window.JarcadeAuth?.getToken?.() && !!user;
    const nameEl = $('settingsAccountName');
    const statusEl = $('settingsAccountStatus');
    const avatarEl = $('settingsAccountAvatar');
    const authBtn = $('settingsAuthBtn');
    const deleteWrap = $('settingsDeleteWrap');
    const profilePanel = $('settingsProfilePanel');
    const profileForm = $('settingsProfileForm');

    if (nameEl) nameEl.textContent = loggedIn ? displayName(user) : 'Guest';
    if (statusEl) {
      statusEl.textContent = loggedIn
        ? (user?.email || user?.role || 'Signed in')
        : 'Not signed in — sign in to sync settings across devices';
    }
    applyPhoto(avatarEl, loggedIn ? user : null);
    if (!loggedIn && avatarEl) {
      const span = avatarEl.querySelector('span');
      if (span) {
        span.hidden = false;
        span.textContent = 'JA';
      }
    }
    if (deleteWrap) deleteWrap.hidden = !loggedIn;
    if (profilePanel) profilePanel.hidden = !loggedIn;
    if (profileForm) {
      const nameInput = $('settingsDisplayName');
      const bioInput = $('settingsBio');
      if (nameInput && loggedIn) nameInput.value = displayName(user);
      if (bioInput && loggedIn) bioInput.value = user?.bio || '';
      applyPhoto($('settingsProfileAvatar'), loggedIn ? user : null);
      const count = $('settingsBioCount');
      if (count) count.textContent = String((bioInput?.value || '').length);
      const clearBtn = $('settingsAvatarClear');
      if (clearBtn) clearBtn.hidden = !(loggedIn && user?.avatarUrl);
    }
    if (authBtn) {
      if (loggedIn) {
        authBtn.textContent = 'Sign out';
        authBtn.href = '#';
        authBtn.onclick = (e) => {
          e.preventDefault();
          if (typeof window.toggleLogin === 'function') window.toggleLogin();
          else window.JarcadeAuth?.logout?.();
          syncAccount();
          notify('Signed out.', 'success');
        };
      } else {
        authBtn.textContent = 'Sign in';
        authBtn.href = 'login.html';
        authBtn.onclick = null;
      }
    }
  }

  function wireProfileForm() {
    const form = $('settingsProfileForm');
    if (!form) return;
    const fileInput = $('settingsAvatarFile');
    const bioInput = $('settingsBio');
    const clearBtn = $('settingsAvatarClear');
    const saveBtn = $('settingsProfileSave');
    let pendingAvatar;
    let openedWithAvatar = '';

    function currentUser() {
      return window.JarcadeAuth?.getUser?.() || {};
    }

    function syncFromUser() {
      const user = currentUser();
      pendingAvatar = user.avatarUrl || '';
      openedWithAvatar = pendingAvatar;
    }

    syncFromUser();
    document.addEventListener('jarcade:auth-changed', syncFromUser);

    bioInput?.addEventListener('input', () => {
      const count = $('settingsBioCount');
      if (count) count.textContent = String(bioInput.value.length);
    });

    $('settingsAvatarBtn')?.addEventListener('click', () => fileInput?.click());

    fileInput?.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      fileInput.value = '';
      if (!file) return;
      try {
        pendingAvatar = file;
        applyPhoto($('settingsProfileAvatar'), { avatarUrl: URL.createObjectURL(file), initials: loggedInInitials(currentUser()) });
        if (clearBtn) clearBtn.hidden = false;
      } catch (err) {
        notify(err.message || 'Could not use that image.', 'error');
      }
    });

    clearBtn?.addEventListener('click', () => {
      pendingAvatar = '';
      applyPhoto($('settingsProfileAvatar'), { initials: loggedInInitials(currentUser()) });
      clearBtn.hidden = true;
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!window.JarcadeAuth?.getToken?.()) {
        notify('Sign in to edit your profile.', 'error');
        return;
      }
      const display = $('settingsDisplayName')?.value.trim();
      const bio = $('settingsBio')?.value.trim() || '';
      if (!display) {
        notify('Enter a display name.', 'error');
        return;
      }
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.classList.add('is-loading');
      }
      try {
        const avatarFile = pendingAvatar instanceof File ? pendingAvatar : null;
        const removeAvatar = !avatarFile && pendingAvatar === '' && openedWithAvatar;
        await window.JarcadeAuth.saveProfile({
          display,
          bio,
          avatarFile,
          removeAvatar,
        });
        syncFromUser();
        syncAccount();
        flashSaved();
        notify('Profile updated.', 'success');
      } catch (err) {
        notify(err.message || 'Could not save profile.', 'error');
      } finally {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.classList.remove('is-loading');
        }
      }
    });
  }

  async function confirmAction({ title, message, confirmText, danger }) {
    if (window.JarcadeUI?.showConfirm) {
      return window.JarcadeUI.showConfirm({
        title,
        message,
        confirmText: confirmText || 'Confirm',
        cancelText: 'Cancel',
        danger: !!danger,
      });
    }
    return window.confirm(message || title);
  }

  function wireDataActions() {
    $('clearFavouritesBtn')?.addEventListener('click', async () => {
      if (!isLoggedIn()) {
        notify('Sign in to manage favourites.', 'info');
        return;
      }
      const ok = await confirmAction({
        title: 'Clear favourites?',
        message: 'All hearted games on your account will be removed.',
        confirmText: 'Clear',
        danger: true,
      });
      if (!ok) return;
      try {
        const games = typeof window.getFavourites === 'function'
          ? window.getFavourites()
          : await window.JarcadeAuth.fetchFavourites();
        await Promise.all(
          (games || []).map((g) => window.JarcadeAuth.removeFavourite(g.gameId || g.id))
        );
        if (typeof window.syncFavouritesFromServer === 'function') {
          await window.syncFavouritesFromServer();
        } else if (typeof window.clearFavouritesCache === 'function') {
          window.clearFavouritesCache();
        }
        notify('Favourites cleared.', 'success');
      } catch {
        notify('Could not clear favourites — please try again', 'error');
      }
    });

    $('clearRecentBtn')?.addEventListener('click', async () => {
      if (!isLoggedIn()) {
        notify('Sign in to clear recent plays.', 'info');
        return;
      }
      const ok = await confirmAction({
        title: 'Clear recent plays?',
        message: 'Your recent play history will be wiped from your account.',
        confirmText: 'Clear',
        danger: true,
      });
      if (!ok) return;
      try {
        await window.JarcadeAuth.clearRecentPlays();
        if (typeof window.clearRecentPlaysCache === 'function') {
          window.clearRecentPlaysCache();
        }
        if (typeof window.syncRecentPlaysFromServer === 'function') {
          await window.syncRecentPlaysFromServer();
        }
        notify('Recent plays cleared.', 'success');
      } catch {
        notify('Could not clear recent plays — please try again', 'error');
      }
    });

    $('clearNotifsBtn')?.addEventListener('click', async () => {
      if (!isLoggedIn()) {
        notify('Sign in to clear notifications.', 'info');
        return;
      }
      const ok = await confirmAction({
        title: 'Clear notifications?',
        message: 'Your activity inbox will be emptied.',
        confirmText: 'Clear',
        danger: true,
      });
      if (!ok) return;
      try {
        await window.JarcadeNotifInbox?.clearAll?.();
        window.JarcadeNotifInbox?.syncBadge?.();
        notify('Notifications cleared.', 'success');
      } catch {
        notify('Could not clear notifications — please try again', 'error');
      }
    });

    $('resetSettingsBtn')?.addEventListener('click', async () => {
      if (!isLoggedIn()) {
        notify('Sign in to reset settings.', 'info');
        return;
      }
      const ok = await confirmAction({
        title: 'Reset preferences?',
        message: 'Playback, experience, privacy, and notification toggles return to defaults.',
        confirmText: 'Reset',
        danger: true,
      });
      if (!ok) return;
      saveSettings({ ...DEFAULTS });
      syncToggles(DEFAULTS);
      applyExperience(DEFAULTS);
      flashSaved();
      notify('Preferences reset.', 'success');
    });

    $('deleteAccountBtn')?.addEventListener('click', async () => {
      if (!isLoggedIn()) {
        notify('Sign in to delete your account.', 'error');
        return;
      }
      const ok = await confirmAction({
        title: 'Delete account?',
        message: 'This signs you out and removes your account. This cannot be undone.',
        confirmText: 'Delete account',
        danger: true,
      });
      if (!ok) return;

      const btn = $('deleteAccountBtn');
      if (btn) {
        btn.disabled = true;
        btn.classList.add('is-loading');
      }
      try {
        if (typeof window.JarcadeAuth?.deleteAccount === 'function') {
          await window.JarcadeAuth.deleteAccount();
        } else {
          await window.JarcadeAuth?.logout?.();
        }
        notify('Account deleted.', 'success');
        window.setTimeout(() => {
          window.location.href = 'index.html';
        }, 600);
      } catch (err) {
        notify(err?.message || 'Could not delete account. Try again.', 'error');
        if (btn) {
          btn.disabled = false;
          btn.classList.remove('is-loading');
        }
      }
    });
  }

  function wireSidebar() {
    const sidebar = document.getElementById('sidebar');
    document.getElementById('menuBtn')?.addEventListener('click', () => sidebar?.classList.add('visible'));
    document.getElementById('removeBtn')?.addEventListener('click', () => sidebar?.classList.remove('visible'));
  }

  ready(async () => {
    wireSidebar();
    wireToggles();
    wireDataActions();
    wireProfileForm();
    syncAccount();

    const apply = (settings) => {
      syncToggles(settings);
      applyExperience(settings);
      if (settings.particles && window.JarcadeDashParticles) {
        window.JarcadeDashParticles.init('dashParticleCanvas');
        const canvas = $('dashParticleCanvas');
        if (canvas) canvas.dataset.particlesOn = '1';
      }
    };

    const bootSettings = async () => {
      const settings = await syncFromServer();
      apply(settings);
    };

    if (window.JarcadeAuth?.whenReady) {
      await window.JarcadeAuth.whenReady().catch(() => {});
    }
    await bootSettings();
    syncAccount();

    document.addEventListener('jarcade:auth-changed', () => {
      syncAccount();
      bootSettings();
    });
    document.body.classList.add('is-ready');
  });

  window.JarcadeSettings = {
    get: loadSettings,
    syncFromServer,
    clearCache: () => window.JarcadeAuth?.clearSettingsCache?.(),
    defaults: { ...DEFAULTS },
  };
})();
