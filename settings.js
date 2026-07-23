/**
 * JARCADE — Settings page
 */
(function () {
  'use strict';

  const STORE_KEY = 'jarcadeSettings';
  const DEFAULTS = {
    sound: true,
    gamepad: true,
    autoResize: true,
    particles: true,
    reduceMotion: false,
    activityAlerts: true,
    privateUploads: false,
    privatePlayHistory: false,
  };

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

  function loadSettings() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      return { ...DEFAULTS, ...raw };
    } catch {
      return { ...DEFAULTS };
    }
  }

  function saveSettings(next) {
    localStorage.setItem(STORE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('jarcade:settings-changed', { detail: next }));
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
        const settings = loadSettings();
        settings[input.dataset.key] = input.checked;
        saveSettings(settings);
        applyExperience(settings);
        if (input.dataset.key === 'privateUploads') {
          window.dispatchEvent(new CustomEvent('jarcade:uploads-changed'));
        }
        flashSaved();
      });
    });
  }

  function displayName(user) {
    return user?.display || user?.email?.split('@')[0] || 'Player';
  }

  function syncAccount() {
    const user = window.JarcadeAuth?.getUser?.() || null;
    const loggedIn = !!window.JarcadeAuth?.getToken?.() && !!user;
    const nameEl = $('settingsAccountName');
    const statusEl = $('settingsAccountStatus');
    const avatarEl = $('settingsAccountAvatar');
    const authBtn = $('settingsAuthBtn');
    const deleteWrap = $('settingsDeleteWrap');

    if (nameEl) nameEl.textContent = loggedIn ? displayName(user) : 'Guest';
    if (statusEl) {
      statusEl.textContent = loggedIn
        ? (user?.email || user?.role || 'Signed in')
        : 'Not signed in — favourites stay on this device';
    }
    if (avatarEl) {
      const span = avatarEl.querySelector('span');
      if (span) span.textContent = loggedIn ? (user?.initials || displayName(user).slice(0, 2).toUpperCase()) : 'JA';
    }
    if (deleteWrap) deleteWrap.hidden = !loggedIn;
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
      const ok = await confirmAction({
        title: 'Clear favourites?',
        message: 'All hearted games on this device will be removed.',
        confirmText: 'Clear',
        danger: true,
      });
      if (!ok) return;
      localStorage.setItem('favourites', '[]');
      notify('Favourites cleared.', 'success');
    });

    $('clearRecentBtn')?.addEventListener('click', async () => {
      const ok = await confirmAction({
        title: 'Clear recent plays?',
        message: 'Your recent play history on this device will be wiped.',
        confirmText: 'Clear',
        danger: true,
      });
      if (!ok) return;
      localStorage.removeItem('jarcadeRecentPlays');
      notify('Recent plays cleared.', 'success');
    });

    $('clearNotifsBtn')?.addEventListener('click', async () => {
      const ok = await confirmAction({
        title: 'Clear notifications?',
        message: 'The activity inbox on this device will be emptied.',
        confirmText: 'Clear',
        danger: true,
      });
      if (!ok) return;
      localStorage.removeItem('jarcadeNotifications');
      if (window.JarcadeNotifInbox?.refreshBadge) window.JarcadeNotifInbox.refreshBadge();
      notify('Notifications cleared.', 'success');
    });

    $('resetSettingsBtn')?.addEventListener('click', async () => {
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
      const loggedIn = !!window.JarcadeAuth?.getToken?.();
      if (!loggedIn) {
        notify('Sign in to delete your account.', 'error');
        return;
      }
      const ok = await confirmAction({
        title: 'Delete account?',
        message: 'This signs you out and removes your account data from this device. This cannot be undone.',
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
          localStorage.removeItem('jarcadeRecentPlays');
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

  ready(() => {
    wireSidebar();
    const settings = loadSettings();
    syncToggles(settings);
    wireToggles();
    wireDataActions();
    syncAccount();
    applyExperience(settings);
    if (settings.particles && window.JarcadeDashParticles) {
      window.JarcadeDashParticles.init('dashParticleCanvas');
      const canvas = $('dashParticleCanvas');
      if (canvas) canvas.dataset.particlesOn = '1';
    }
    document.body.classList.add('is-ready');
  });

  window.JarcadeSettings = {
    get: loadSettings,
    defaults: { ...DEFAULTS },
  };
})();
