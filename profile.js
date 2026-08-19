/**
 * JARCADE — Profile page
 */
(function () {
  'use strict';

  function esc(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/"/g, '&quot;');
  }

  function displayName(user) {
    return user?.display || user?.email?.split('@')[0] || 'Player';
  }

  function readFavourites() {
    try {
      return JSON.parse(localStorage.getItem('favourites') || '[]');
    } catch {
      return [];
    }
  }

  function readRecentPlays() {
    try {
      const settings = JSON.parse(localStorage.getItem('jarcadeSettings') || '{}');
      if (settings.privatePlayHistory) return [];
      const list = JSON.parse(localStorage.getItem('jarcadeRecentPlays') || '[]');
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  function readUploadsCount() {
    try {
      if (typeof window.JarcadeUploads?.getMine === 'function') {
        return (window.JarcadeUploads.getMine() || []).length;
      }
      if (typeof window.JarcadeUploads?.getAll === 'function') {
        const all = window.JarcadeUploads.getAll() || [];
        const owner = window.JarcadeAuth?.getUser?.()?.id
          ? `user-${window.JarcadeAuth.getUser().id}`
          : 'guest';
        return all.filter((g) => !g.owner || g.owner === owner).length;
      }
      const local = JSON.parse(localStorage.getItem('jarcadeUploadedGames') || '[]');
      return Array.isArray(local) ? local.length : 0;
    } catch {
      return 0;
    }
  }

  function formatJoinDate(iso) {
    if (!iso) return '—';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  function cardHTML(game) {
    const name = esc(game.name || game.n || 'Game');
    const img = esc(game.img || 'images/images (7).jfif');
    let play = game.play || game.onclick || '';
    if (!play && game.jar && game.className && game.canvasSize) {
      play = `openChoiceModal('${game.jar}', '${game.className}', '${game.canvasSize}')`;
    }
    const href = play ? '#' : 'games.html';
    const onClick = play
      ? `onclick="event.preventDefault(); ${play}; return false;"`
      : '';
    return `
      <a class="profile-card" href="${href}" ${onClick}>
        <div class="profile-card-thumb">
          <img loading="lazy" src="${img}" alt="${name}">
        </div>
        <h3 class="profile-card-title">${name}</h3>
      </a>`;
  }

  function fillGrid(id, games) {
    const grid = document.getElementById(id);
    if (!grid) return;
    grid.innerHTML = games.map(cardHTML).join('');
  }

  function resolveAvatar(url) {
    if (!url) return '';
    return window.JarcadeStorage?.resolveUrl?.(url) || url;
  }

  function applyAvatar(user) {
    const wrap = document.getElementById('profileAvatar');
    const img = document.getElementById('profileAvatarImg');
    const initialsEl = document.getElementById('profileAvatarInitials');
    const name = displayName(user);
    const initials = user?.initials || name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 2).toUpperCase() || 'JA';
    const photo = resolveAvatar(user?.avatarUrl);
    if (photo) {
      if (img) {
        img.src = photo;
        img.hidden = false;
        img.onerror = () => {
          img.hidden = true;
          wrap?.classList.remove('has-photo');
          if (initialsEl) {
            initialsEl.hidden = false;
            initialsEl.textContent = initials;
          }
        };
      }
      wrap?.classList.add('has-photo');
      if (initialsEl) initialsEl.hidden = true;
    } else {
      if (img) {
        img.removeAttribute('src');
        img.hidden = true;
      }
      wrap?.classList.remove('has-photo');
      if (initialsEl) {
        initialsEl.hidden = false;
        initialsEl.textContent = initials;
      }
    }
    return initials;
  }

  function fillProfile(user) {
    const name = displayName(user);
    const initials = applyAvatar(user);
    const email = user?.email || '';
    const role = user?.role || 'Player';
    const favs = readFavourites();
    const recent = readRecentPlays();
    const uploads = readUploadsCount();
    const bio = (user?.bio || '').trim();

    const setText = (id, value) => {
      const el = document.getElementById(id);
      if (el) el.textContent = value;
    };

    setText('profileAvatarInitials', initials);
    setText('profileDisplayName', name);
    setText('profileBio', bio || 'No bio yet — tell the arcade a little about you.');
    setText('profileStatPlayed', String(recent.length || 0));
    setText('profileStatUploads', String(uploads));
    setText('profileStatRank', favs.length ? `${favs.length} saved` : 'New player');
    setText('profileEmail', email || '—');
    setText('profileRoleAbout', role);
    setText('profileAboutText', bio || `${name} is playing classic J2ME games on JARCADE.`);
    setText('profileJoined', formatJoinDate(user?.joinedAt || user?.createdAt));

    setText('profileStatSessions', String(recent.length || 0));
    setText('profileStatHours', recent.length ? (recent.length * 0.4).toFixed(1) : '0');
    setText('profileStatHighScores', String(favs.length || 0));
    setText('profileStatUploadsPanel', String(uploads));

    fillGrid('profileGamesGrid', recent);
    fillGrid('profileFavGrid', favs.length ? favs : []);

    const gamesEmpty = document.getElementById('profileGamesEmpty');
    if (gamesEmpty) {
      try {
        const settings = JSON.parse(localStorage.getItem('jarcadeSettings') || '{}');
        if (settings.privatePlayHistory) {
          gamesEmpty.textContent = 'Play history is private — change this in Settings.';
          gamesEmpty.hidden = false;
        } else {
          gamesEmpty.textContent = 'No recent plays yet — jump into a game from the arcade.';
          gamesEmpty.hidden = recent.length > 0;
        }
      } catch {
        gamesEmpty.hidden = recent.length > 0;
      }
    }

    const favEmpty = document.getElementById('profileFavEmpty');
    if (favEmpty) favEmpty.hidden = favs.length > 0;

    const uploadsCard = document.querySelector('#panel-uploads .profile-empty-card p');
    if (uploadsCard) {
      try {
        const settings = JSON.parse(localStorage.getItem('jarcadeSettings') || '{}');
        uploadsCard.textContent = settings.privateUploads
          ? 'Your uploads are private — they stay off the public arcade feed. Manage this in Settings.'
          : 'Upload your favourite J2ME jars and grow the arcade.';
      } catch {
        /* keep default copy */
      }
    }
  }

  function initTabs() {
    const tabs = document.querySelectorAll('.profile-tab');
    const panels = {
      games: document.getElementById('panel-games'),
      favourites: document.getElementById('panel-favourites'),
      uploads: document.getElementById('panel-uploads'),
      stats: document.getElementById('panel-stats'),
      about: document.getElementById('panel-about'),
    };

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const key = tab.dataset.tab;
        tabs.forEach((t) => {
          t.classList.toggle('is-active', t === tab);
          t.setAttribute('aria-selected', t === tab ? 'true' : 'false');
        });
        Object.entries(panels).forEach(([id, panel]) => {
          if (!panel) return;
          const active = id === key;
          panel.classList.toggle('is-active', active);
          panel.hidden = !active;
        });
      });
    });
  }

  function setPreviewAvatar(el, initialsEl, avatarUrl, initials) {
    if (!el) return;
    if (avatarUrl) {
      el.style.backgroundImage = `url("${avatarUrl}")`;
      el.classList.add('has-photo');
      if (initialsEl) initialsEl.hidden = true;
    } else {
      el.style.backgroundImage = '';
      el.classList.remove('has-photo');
      if (initialsEl) {
        initialsEl.hidden = false;
        initialsEl.textContent = initials;
      }
    }
  }

  function initEditProfile() {
    const modal = document.getElementById('editProfileModal');
    const form = document.getElementById('editProfileForm');
    const nameInput = document.getElementById('editDisplayName');
    const bioInput = document.getElementById('editBio');
    const bioCount = document.getElementById('editBioCount');
    const fileInput = document.getElementById('editAvatarFile');
    const preview = document.getElementById('editAvatarPreview');
    const previewInitials = document.getElementById('editAvatarInitials');
    const clearBtn = document.getElementById('editAvatarClear');
    const saveBtn = document.getElementById('editProfileSave');
    let pendingAvatar;
    let openedWithAvatar = '';

    function syncCount() {
      if (bioCount) bioCount.textContent = String((bioInput?.value || '').length);
    }

    function closeModal() {
      modal?.classList.remove('show');
      modal?.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('modal-open');
    }

    function openModal() {
      const user = window.JarcadeAuth?.getUser?.() || {};
      const name = displayName(user);
      const initials = user.initials || name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 2).toUpperCase() || 'JA';
      if (nameInput) nameInput.value = name;
      if (bioInput) bioInput.value = user.bio || '';
      pendingAvatar = user.avatarUrl || '';
      openedWithAvatar = pendingAvatar;
      setPreviewAvatar(preview, previewInitials, resolveAvatar(pendingAvatar), initials);
      if (clearBtn) clearBtn.hidden = !pendingAvatar;
      syncCount();
      modal?.classList.add('show');
      modal?.setAttribute('aria-hidden', 'false');
      document.body.classList.add('modal-open');
      nameInput?.focus();
    }

    document.getElementById('profileEditBtn')?.addEventListener('click', openModal);
    modal?.querySelectorAll('[data-edit-close]').forEach((el) => {
      el.addEventListener('click', closeModal);
    });
    document.getElementById('editAvatarBtn')?.addEventListener('click', () => fileInput?.click());
    bioInput?.addEventListener('input', syncCount);

    fileInput?.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      fileInput.value = '';
      if (!file) return;
      try {
        pendingAvatar = file;
        const previewUrl = URL.createObjectURL(file);
        const initials = previewInitials?.textContent || 'JA';
        setPreviewAvatar(preview, previewInitials, previewUrl, initials);
        if (clearBtn) clearBtn.hidden = false;
      } catch (err) {
        window.JarcadeAuth?.showAuthError?.(err.message || 'Could not use that image.');
      }
    });

    clearBtn?.addEventListener('click', () => {
      pendingAvatar = '';
      const user = window.JarcadeAuth?.getUser?.() || {};
      const initials = user.initials || displayName(user).slice(0, 2).toUpperCase();
      setPreviewAvatar(preview, previewInitials, '', initials);
      clearBtn.hidden = true;
    });

    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const display = nameInput?.value.trim();
      const bio = bioInput?.value.trim();
      if (!display) {
        window.JarcadeAuth?.showAuthError?.('Enter a display name.');
        return;
      }
      window.JarcadeAuth?.setButtonLoading?.(saveBtn, true, 'Saving…');
      try {
        const avatarFile = pendingAvatar instanceof File ? pendingAvatar : null;
        const removeAvatar = !avatarFile && pendingAvatar === '' && openedWithAvatar;
        const user = await window.JarcadeAuth.saveProfile({
          display,
          bio,
          avatarFile,
          removeAvatar,
        });
        fillProfile(user);
        window.JarcadeAuth?.showAuthSuccess?.('Profile updated.');
        closeModal();
      } catch (err) {
        window.JarcadeAuth?.showAuthError?.(err.message || 'Could not save profile.');
      } finally {
        window.JarcadeAuth?.setButtonLoading?.(saveBtn, false);
      }
    });
  }

  function initActions() {
    initEditProfile();
  }

  function initSidebar() {
    const menuBtn = document.getElementById('menuBtn');
    const sidebar = document.getElementById('sidebar');
    const removeBtn = document.getElementById('removeBtn');
    if (menuBtn && sidebar) {
      menuBtn.addEventListener('click', () => sidebar.classList.add('visible'));
    }
    if (removeBtn && sidebar) {
      removeBtn.addEventListener('click', () => sidebar.classList.remove('visible'));
    }
  }

  async function boot() {
    if (window.JarcadeAuth?.whenReady) {
      await window.JarcadeAuth.whenReady().catch(() => {});
    }

    const token = window.JarcadeAuth?.getToken?.();
    if (!token) {
      window.location.replace('login.html');
      return;
    }

    let user = null;
    try {
      user = window.JarcadeAuth.refreshUser
        ? await window.JarcadeAuth.refreshUser()
        : await window.JarcadeAuth.restoreSession?.();
    } catch {
      user = window.JarcadeAuth?.getUser?.();
    }

    if (!user?.email) {
      window.location.replace('login.html');
      return;
    }

    if (window.JarcadeUploads?.syncFromServer) {
      await window.JarcadeUploads.syncFromServer().catch(() => {});
    }

    fillProfile(user);
    initTabs();
    initActions();
    initSidebar();

    document.addEventListener('jarcade:auth-changed', (event) => {
      if (event.detail?.user) fillProfile(event.detail.user);
    });

    if (window.JarcadeDashParticles) {
      window.JarcadeDashParticles.init('dashParticleCanvas');
    }
    document.body.classList.add('is-ready');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
