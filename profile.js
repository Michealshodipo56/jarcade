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

  function fillProfile(user) {
    const name = displayName(user);
    const initials = user?.initials || name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 2).toUpperCase() || 'JA';
    const email = user?.email || 'player@jarcade.local';
    const role = user?.role || 'Player';
    const favs = readFavourites();
    const recent = readRecentPlays();
    const uploads = readUploadsCount();

    const setText = (id, value) => {
      const el = document.getElementById(id);
      if (el) el.textContent = value;
    };

    setText('profileAvatarInitials', initials);
    setText('profileDisplayName', name);
    setText('profileBio', `${role} · Classic J2ME collector · Arcade explorer`);
    setText('profileStatPlayed', String(recent.length || 0));
    setText('profileStatUploads', String(uploads));
    setText('profileEmail', email);
    setText('profileRoleAbout', role);
    setText('profileAboutText', `${name} is rediscovering the golden age of Java mobile games on JARCADE.`);
    setText('profileJoined', formatJoinDate(user?.joinedAt));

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

  function initActions() {
    const editBtn = document.getElementById('profileEditBtn');
    if (editBtn) {
      editBtn.addEventListener('click', () => {
        window.JarcadeAuth?.showAuthSuccess?.('Profile editing is coming soon.');
      });
    }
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
      await window.JarcadeAuth.whenReady();
    }

    const user = window.JarcadeAuth?.getUser?.();
    const loggedIn = !!window.JarcadeAuth?.getToken?.();

    if (!loggedIn) {
      window.location.replace('login.html');
      return;
    }

    // Backfill join date for older mock sessions
    if (user && !user.joinedAt) {
      user.joinedAt = new Date().toISOString();
      localStorage.setItem('jarcadeUser', JSON.stringify(user));
    }

    fillProfile(user || { display: 'Player', initials: 'PL', role: 'Player', joinedAt: new Date().toISOString() });
    initTabs();
    initActions();
    initSidebar();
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
